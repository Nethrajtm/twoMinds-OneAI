import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer as createViteServer } from 'vite';
import { io as createClient } from 'socket.io-client';
import {
  applyUpdatedNote,
  filterAndSortNotes,
  removeDeletedNote,
  sortNotesByPinnedAndDate,
  upsertCreatedNote,
} from '../src/utils/noteFilters.js';
import {
  buildMarkdownExportContent,
  buildNotesPdfDocument,
} from '../src/utils/noteExport.js';

const require = createRequire(import.meta.url);
const envPath = fileURLToPath(new URL('../../backend/.env', import.meta.url));
require('../../backend/node_modules/dotenv').config({ path: envPath, quiet: true });
const { configureTestDatabaseEnv, clearTestDatabase } = require('../../backend/tests/testDb.js');
configureTestDatabaseEnv('notenest_integration_test');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const apiCall = async (baseUrl, path, options = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  return { status: res.status, body: await res.json() };
};

describe('NoteNest Phase 4.4 Complete End-to-End Integration (TEST 1 - TEST 12)', () => {
  let server;
  let baseUrl;
  let vite;
  let MarkdownPreview;
  let MarkdownEditor;
  let Note;
  let disconnectDatabase;
  let closeSocket;
  let startServer;
  const createdIds = [];

  before(async () => {
    process.env.PORT = '0';
    ({ startServer } = require('../../backend/server.js'));
    ({ disconnectDatabase } = require('../../backend/config/database.js'));
    ({ closeSocket } = require('../../backend/config/socket.js'));
    Note = require('../../backend/models/Note.js');

    server = await startServer();
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    vite = await createViteServer({
      root: process.cwd(),
      server: { middlewareMode: true, ws: false },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    });
    ({ default: MarkdownPreview } = await vite.ssrLoadModule('/src/components/MarkdownPreview.jsx'));
    ({ default: MarkdownEditor } = await vite.ssrLoadModule('/src/components/MarkdownEditor.jsx'));
    await clearTestDatabase();
  });

  after(async () => {
    try {
      if (vite) await vite.close();
      await clearTestDatabase();
    } finally {
      await closeSocket();
      await disconnectDatabase();
    }
  });

  it('executes TEST 1 through TEST 12 end-to-end against live MongoDB, Socket.IO, Markdown, and Export', async () => {
    // Open two connected browser-tab clients (TEST 7 setup)
    const tabA = createClient(baseUrl, {
      transports: ['websocket'],
      extraHeaders: { Origin: 'http://localhost:5173' },
    });
    const tabB = createClient(baseUrl, {
      transports: ['websocket'],
      extraHeaders: { Origin: 'http://localhost:5173' },
    });

    await Promise.all([
      new Promise((resolve, reject) => {
        tabA.once('connect', resolve);
        tabA.once('connect_error', reject);
      }),
      new Promise((resolve, reject) => {
        tabB.once('connect', resolve);
        tabB.once('connect_error', reject);
      }),
    ]);

    let tabANotes = [];
    let tabBNotes = [];

    const bindListeners = (sock, get, set) => {
      sock.on('NOTE_CREATED', (n) => set(upsertCreatedNote(get(), n)));
      sock.on('NOTE_UPDATED', (n) => set(applyUpdatedNote(get(), n)));
      sock.on('NOTE_DELETED', (p) => set(removeDeletedNote(get(), p)));
    };
    bindListeners(tabA, () => tabANotes, (next) => {
      tabANotes = next;
    });
    bindListeners(tabB, () => tabBNotes, (next) => {
      tabBNotes = next;
    });

    try {
      // TEST 1: Create a note and verify database persistence + Tab B sync
      const mdContent = [
        '# Study Guide',
        '## Algorithms',
        '',
        '**Binary Search** runs in `O(log n)` time.',
        '- Review invariants',
        '1. Practice edge cases',
        '',
        '```',
        'const mid = (low + high) >> 1;',
        '```',
      ].join('\n');

      const c1 = await apiCall(baseUrl, '/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Algorithms Exam Prep',
          content: mdContent,
          tags: ['College', 'college', 'Important'],
          colour: '#FFF2CC',
          pinned: false,
        }),
      });
      assert.equal(c1.status, 201);
      // Verify backend deduplicated ['College', 'college'] cleanly
      assert.deepEqual(c1.body.data.tags, ['College', 'Important']);
      createdIds.push(c1.body.data._id);
      tabANotes = upsertCreatedNote(tabANotes, c1.body.data);
      await wait(120);

      assert.ok(await Note.findById(c1.body.data._id));
      assert.equal(tabANotes.filter((n) => n._id === c1.body.data._id).length, 1);
      assert.equal(tabBNotes.filter((n) => n._id === c1.body.data._id).length, 1);

      // TEST 2: Edit note and verify updated content in DB and Tab B
      const u1 = await apiCall(baseUrl, `/api/notes/${c1.body.data._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: 'Algorithms Final Prep',
          content: `${mdContent}\n\n*Updated syllabus note*`,
        }),
      });
      assert.equal(u1.status, 200);
      tabANotes = applyUpdatedNote(tabANotes, u1.body.data);
      await wait(120);
      assert.equal(
        tabBNotes.find((n) => n._id === c1.body.data._id).title,
        'Algorithms Final Prep'
      );

      // Create second & third notes for pin, search, tag filter, and delete tests
      await wait(25);
      const c2 = await apiCall(baseUrl, '/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Weekly Standup',
          content: 'Discuss deployment timeline and assignment tracker.',
          tags: ['Work'],
          colour: '#E8F0F8',
          pinned: false,
        }),
      });
      assert.equal(c2.status, 201);
      createdIds.push(c2.body.data._id);
      tabANotes = upsertCreatedNote(tabANotes, c2.body.data);

      await wait(25);
      const c3 = await apiCall(baseUrl, '/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Disposable Draft',
          content: 'Temporary note for delete verification.',
          tags: ['Personal'],
        }),
      });
      assert.equal(c3.status, 201);
      createdIds.push(c3.body.data._id);
      tabANotes = upsertCreatedNote(tabANotes, c3.body.data);
      await wait(120);

      // TEST 3: Delete a note and verify removal from DB and Tab B
      const delRes = await apiCall(baseUrl, `/api/notes/${c3.body.data._id}`, {
        method: 'DELETE',
      });
      assert.equal(delRes.status, 200);
      tabANotes = removeDeletedNote(tabANotes, { _id: c3.body.data._id });
      await wait(120);
      assert.equal(await Note.findById(c3.body.data._id), null);
      assert.equal(tabBNotes.some((n) => n._id === c3.body.data._id), false);

      // TEST 4: Pin and unpin notes (older note c1 pinned -> moves to top in Tab B, then unpinned)
      const pinRes = await apiCall(baseUrl, `/api/notes/${c1.body.data._id}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned: true }),
      });
      assert.equal(pinRes.status, 200);
      tabANotes = applyUpdatedNote(tabANotes, pinRes.body.data);
      await wait(120);
      assert.equal(tabBNotes[0]._id, c1.body.data._id);
      assert.equal(tabBNotes[0].pinned, true);

      const unpinRes = await apiCall(baseUrl, `/api/notes/${c1.body.data._id}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned: false }),
      });
      assert.equal(unpinRes.status, 200);
      tabANotes = applyUpdatedNote(tabANotes, unpinRes.body.data);
      await wait(120);
      assert.equal(
        tabBNotes.find((n) => n._id === c1.body.data._id).pinned,
        false
      );
      // Re-pin c1 for export & refresh verification
      const repinRes = await apiCall(baseUrl, `/api/notes/${c1.body.data._id}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned: true }),
      });
      tabANotes = applyUpdatedNote(tabANotes, repinRes.body.data);
      await wait(120);

      // TEST 5 & TEST 6: Search by title & content + filter by tags
      const searchByTitle = filterAndSortNotes(tabBNotes, { type: 'all' }, 'final prep');
      assert.deepEqual(searchByTitle.map((n) => n._id), [c1.body.data._id]);

      const searchByContent = filterAndSortNotes(tabBNotes, { type: 'all' }, 'assignment tracker');
      assert.deepEqual(searchByContent.map((n) => n._id), [c2.body.data._id]);

      const tagAndSearch = filterAndSortNotes(
        tabBNotes,
        { type: 'tag', value: 'College' },
        'Binary Search'
      );
      assert.deepEqual(tagAndSearch.map((n) => n._id), [c1.body.data._id]);

      // TEST 8: Markdown editor preserves syntax & preview formats Markdown
      const editorHtml = renderToStaticMarkup(
        React.createElement(MarkdownEditor, { value: mdContent, onChange: () => {} })
      );
      assert.ok(editorHtml.includes('# Study Guide'));
      const previewHtml = renderToStaticMarkup(
        React.createElement(MarkdownPreview, { content: mdContent })
      );
      assert.match(previewHtml, /<h1[^>]*>Study Guide<\/h1>/);
      assert.match(previewHtml, /<strong[^>]*>Binary Search<\/strong>/);
      assert.match(previewHtml, /<code[^>]*>O\(log n\)<\/code>/);

      // TEST 9: Unsafe HTML & javascript: URI protection
      const unsafeHtml = renderToStaticMarkup(
        React.createElement(MarkdownPreview, {
          content: '<script>alert("test")</script>\n<img src=x onerror=alert(1)>\n[x](javascript:alert(1))',
        })
      );
      assert.equal(/<script/i.test(unsafeHtml), false);
      assert.equal(/<img/i.test(unsafeHtml), false);
      assert.equal(/onerror/i.test(unsafeHtml), false);
      assert.equal(/href="javascript:/i.test(unsafeHtml), false);

      // TEST 10 & TEST 11: Export saved notes as PDF and Markdown
      const mdExport = buildMarkdownExportContent(tabBNotes);
      assert.ok(mdExport.includes('## Algorithms Final Prep [Pinned]'));
      assert.ok(mdExport.includes('# Study Guide'));

      const pdfDoc = await buildNotesPdfDocument(tabBNotes);
      const pdfBytes = new Uint8Array(pdfDoc.output('arraybuffer'));
      assert.equal(Buffer.from(pdfBytes.slice(0, 5)).toString('ascii'), '%PDF-');

      // TEST 12: Simulated browser refresh / server restart preserves persisted MongoDB notes
      tabA.disconnect();
      tabB.disconnect();
      const port = server.address().port;
      await closeSocket();
      process.env.PORT = String(port);
      server = await startServer();

      const freshFetch = await apiCall(baseUrl, '/api/notes');
      assert.equal(freshFetch.status, 200);
      const reloadedNotes = sortNotesByPinnedAndDate(freshFetch.body.data);
      const reloadedC1 = reloadedNotes.find((n) => n._id === c1.body.data._id);
      const reloadedC2 = reloadedNotes.find((n) => n._id === c2.body.data._id);
      assert.ok(reloadedC1 && reloadedC2);
      assert.equal(reloadedC1.title, 'Algorithms Final Prep');
      assert.equal(reloadedC1.pinned, true);
      assert.equal(reloadedNotes.some((n) => n._id === c3.body.data._id), false);
    } finally {
      tabA.close();
      tabB.close();
    }
  });
});
