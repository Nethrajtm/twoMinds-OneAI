import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);
const { configureTestDatabaseEnv, clearTestDatabase } = require('../../backend/tests/testDb.js');

const attachSafetyWatchers = (page, errors) => {
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('dialog', async (dialog) => {
    errors.push(`unexpected dialog: ${dialog.message()}`);
    await dialog.dismiss();
  });
};

test.describe('NoteNest Master E2E Suite (Real Chromium, Express, Socket.IO & MongoDB)', () => {
  let backendServer;
  let viteServer;
  let apiUrl;
  let frontendUrl;
  let startServer;
  let disconnectDatabase;
  let closeSocket;

  test.beforeAll(async () => {
    configureTestDatabaseEnv('notenest_e2e_test');
    process.env.PORT = '0';

    ({ startServer } = require('../../backend/server.js'));
    ({ disconnectDatabase } = require('../../backend/config/database.js'));
    ({ closeSocket } = require('../../backend/config/socket.js'));

    backendServer = await startServer();
    await clearTestDatabase();

    const backendPort = backendServer.address().port;
    const socketUrl = `http://127.0.0.1:${backendPort}`;
    apiUrl = `${socketUrl}/api`;

    process.env.VITE_API_URL = apiUrl;
    process.env.VITE_SOCKET_URL = socketUrl;

    viteServer = await createViteServer({
      root: process.cwd(),
      server: { host: '127.0.0.1', port: 0, strictPort: false },
      define: {
        'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
        'import.meta.env.VITE_SOCKET_URL': JSON.stringify(socketUrl),
      },
    });
    await viteServer.listen();
    const viteAddress = viteServer.httpServer.address();
    frontendUrl = `http://127.0.0.1:${viteAddress.port}`;
    process.env.CLIENT_URL = frontendUrl;
  });

  test.beforeEach(async () => {
    await clearTestDatabase();
  });

  test.afterAll(async () => {
    try {
      await clearTestDatabase();
    } finally {
      if (viteServer) {
        await viteServer.close();
      }
      if (closeSocket) {
        await closeSocket();
      }
      if (disconnectDatabase) {
        await disconnectDatabase();
      }
    }
  });

  test('executes full CRUD, 3-tab real-time sync, concurrent conflict, search/filter, Markdown XSS, downloads, reload & responsive checks', async ({
    browser,
  }) => {
    const context = await browser.newContext({ acceptDownloads: true });
    const tabA = await context.newPage();
    const tabB = await context.newPage();
    const tabC = await context.newPage();

    const runtimeErrors = [];
    [tabA, tabB, tabC].forEach((p) => attachSafetyWatchers(p, runtimeErrors));

    await Promise.all([
      tabA.goto(frontendUrl),
      tabB.goto(frontendUrl),
      tabC.goto(frontendUrl),
    ]);

    await expect(tabA.getByText('Start your first note')).toBeVisible();
    await expect(tabA.getByText('Live Sync')).toBeVisible();
    await expect(tabB.getByText('Live Sync')).toBeVisible();
    await expect(tabC.getByText('Live Sync')).toBeVisible();

    // 1. Create a Markdown note with tags & Sunlit Butter colour in Tab A -> appears in Tab B & Tab C
    await tabA.getByRole('button', { name: 'Add Note' }).click();
    const modalA = tabA.getByRole('dialog');
    await modalA.getByLabel(/Title/i).fill('Algorithms Guide');

    const mdBody = [
      '# Algorithms',
      '## Search',
      '',
      '**Binary Search** uses `O(log n)` time.',
      '- Divide interval',
      '1. Check midpoint',
      '',
      '```',
      'mid = (l + r) >> 1;',
      '```',
    ].join('\n');

    await modalA.getByLabel(/Content/i).fill(mdBody);
    await modalA.getByRole('tab', { name: 'Preview' }).click();
    await expect(modalA.getByRole('heading', { level: 1, name: 'Algorithms' })).toBeVisible();
    await modalA.getByRole('tab', { name: 'Edit' }).click();
    await expect(modalA.getByLabel(/Content/i)).toHaveValue(mdBody);

    await modalA.getByRole('button', { name: 'College' }).click();
    await modalA.getByRole('button', { name: 'Sunlit Butter' }).click();
    await modalA.getByRole('button', { name: 'Create Note' }).click();
    await expect(modalA).toBeHidden();

    for (const tab of [tabA, tabB, tabC]) {
      await expect(tab.getByRole('heading', { name: 'Algorithms Guide' })).toBeVisible();
      await expect(tab.locator('article')).toHaveCount(1);
    }

    // 2. Create a second note in Tab B (Work tag), then pin older note in Tab A -> moves to top in Tab B & Tab C
    await tabB.getByRole('button', { name: 'Add Note' }).click();
    const modalB = tabB.getByRole('dialog');
    await modalB.getByLabel(/Title/i).fill('Sprint Release Plan');
    await modalB.getByLabel(/Content/i).fill('Review assignment checklist with engineering.');
    await modalB.getByRole('button', { name: 'Work' }).click();
    await modalB.getByRole('button', { name: 'Create Note' }).click();

    await expect(tabA.locator('article')).toHaveCount(2);
    await tabA
      .locator('article', { hasText: 'Algorithms Guide' })
      .getByRole('button', { name: 'Pin note' })
      .click();

    for (const tab of [tabA, tabB, tabC]) {
      await expect(tab.locator('article').first()).toContainText('Algorithms Guide');
    }

    // 3. Edit note in Tab B -> updates in Tab A & Tab C
    await tabB.getByRole('button', { name: 'Edit Algorithms Guide' }).click();
    const editModalB = tabB.getByRole('dialog');
    await editModalB.getByLabel(/Title/i).fill('Algorithms Study Guide');
    await editModalB.getByRole('button', { name: 'Save Changes' }).click();
    await expect(tabC.getByRole('heading', { name: 'Algorithms Study Guide' })).toBeVisible();

    // 4. Concurrent Edit Conflict (409): Tab A and Tab C both open Edit on same note; Tab C saves first, Tab A gets conflict warning
    await tabA.getByRole('button', { name: 'Edit Algorithms Study Guide' }).click();
    await tabC.getByRole('button', { name: 'Edit Algorithms Study Guide' }).click();

    await tabC.getByRole('dialog').getByLabel(/Title/i).fill('Algorithms Concurrent Winner');
    await tabC.getByRole('dialog').getByRole('button', { name: 'Save Changes' }).click();
    await expect(tabC.getByRole('dialog')).toBeHidden();

    await tabA.getByRole('dialog').getByLabel(/Title/i).fill('Algorithms Stale Draft');
    await tabA.getByRole('dialog').getByRole('button', { name: 'Save Changes' }).click();
    await expect(tabA.getByRole('dialog').getByRole('alert')).toContainText(/updated elsewhere/i);
    await tabA.getByRole('dialog').getByRole('button', { name: 'Load Latest Version' }).click();
    await expect(tabA.getByRole('dialog').getByLabel(/Title/i)).toHaveValue(
      'Algorithms Concurrent Winner'
    );
    await tabA.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

    // 5. Search & combined tag filtering
    await tabA
      .getByRole('region', { name: 'Filter notes by tag' })
      .getByRole('button', { name: /Work/i })
      .click();
    await expect(tabA.locator('article')).toHaveCount(1);
    await expect(tabA.getByText('Sprint Release Plan')).toBeVisible();
    await tabA.getByLabel('Search notes').fill('checklist');
    await expect(tabA.locator('article')).toHaveCount(1);
    await tabA.getByLabel('Search notes').fill('no-such-match');
    await expect(tabA.getByText('No matching notes found')).toBeVisible();
    await tabA.getByRole('button', { name: 'Reset filters' }).click();
    await expect(tabA.locator('article')).toHaveCount(2);

    // 6. Security XSS check in real Chromium
    await tabA.getByRole('button', { name: 'Add Note' }).click();
    const xssModal = tabA.getByRole('dialog');
    await xssModal.getByLabel(/Title/i).fill('XSS Security Test');
    await xssModal
      .getByLabel(/Content/i)
      .fill(
        '<script>window.__xssRan=true;alert("XSS")</script>\n\n<img src=x onerror=alert(1)>\n\n[Click](javascript:alert(1))\n\n**Safe Text**'
      );
    await xssModal.getByRole('tab', { name: 'Preview' }).click();
    await expect(xssModal.getByText('Safe Text')).toBeVisible();
    expect(await tabA.evaluate(() => window.__xssRan)).toBeUndefined();
    expect(await xssModal.locator('script, img, a[href^="javascript:"]').count()).toBe(0);
    await xssModal.getByRole('button', { name: 'Create Note' }).click();
    await expect(tabB.getByRole('heading', { name: 'XSS Security Test' })).toBeVisible();

    // 7. Delete note in Tab C -> disappears in Tab A & Tab B
    await tabC.getByRole('button', { name: 'Delete XSS Security Test' }).click();
    await tabC.getByRole('button', { name: 'Confirm' }).click();
    await expect(tabA.getByRole('heading', { name: 'XSS Security Test' })).toBeHidden();
    await expect(tabB.locator('article')).toHaveCount(2);

    // 8. Export Markdown & PDF downloads in real browser
    const [mdDownload] = await Promise.all([
      tabA.waitForEvent('download'),
      tabA.getByRole('button', { name: 'Export Markdown' }).click(),
    ]);
    expect(mdDownload.suggestedFilename()).toBe('NoteNest_Export.md');
    const mdContent = fs.readFileSync(await mdDownload.path(), 'utf8');
    expect(mdContent).toContain('## Algorithms Concurrent Winner [Pinned]');
    expect(mdContent).toContain('# Algorithms');

    const [pdfDownload] = await Promise.all([
      tabA.waitForEvent('download'),
      tabA.getByRole('button', { name: 'Export PDF' }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toBe('NoteNest_Export.pdf');
    const pdfBytes = fs.readFileSync(await pdfDownload.path());
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBytes.length).toBeGreaterThan(1000);

    // 9. Browser refresh persistence check
    await tabA.reload();
    await expect(tabA.getByRole('heading', { name: 'Algorithms Concurrent Winner' })).toBeVisible();
    await expect(tabA.getByRole('heading', { name: 'Sprint Release Plan' })).toBeVisible();

    // 10. Offline & recovery check on Tab B
    await context.setOffline(true);
    await expect(tabB.getByText(/Sync Offline|Sync Paused|Reconnecting/i)).toBeVisible();
    const res = await fetch(`${apiUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Created While Tab Offline', tags: ['Personal'] }),
    });
    expect(res.status).toBe(201);
    await context.setOffline(false);
    await expect(tabB.getByRole('heading', { name: 'Created While Tab Offline' })).toBeVisible();

    // 11. Mobile responsive check (390x844)
    await tabA.setViewportSize({ width: 390, height: 844 });
    const hasHorizontalOverflow = await tabA.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasHorizontalOverflow).toBe(false);
    await tabA.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(tabA.getByRole('button', { name: 'Close sidebar' })).toBeVisible();
    await tabA.keyboard.press('Escape');
    await expect(tabA.getByRole('button', { name: 'Close sidebar' })).toBeHidden();

    expect(runtimeErrors).toEqual([]);
    await context.close();
  });
});
