import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer as createViteServer } from 'vite';
import { sanitizeMarkdownUrl } from '../src/utils/markdownSecurity.js';

const require = createRequire(import.meta.url);
const envPath = fileURLToPath(new URL('../../backend/.env', import.meta.url));
require('../../backend/node_modules/dotenv').config({ path: envPath, quiet: true });
const { configureTestDatabaseEnv, clearTestDatabase } = require('../../backend/tests/testDb.js');
configureTestDatabaseEnv('notenest_markdown_test');

const SAMPLE_MARKDOWN = [
  '# Heading 1',
  '## Heading 2',
  '',
  'Here is **Bold text** and *Italic text*.',
  '',
  '- Bullet lists',
  '',
  '1. Numbered lists',
  '',
  'Use `Inline code` in prose.',
  '',
  '```',
  'Code blocks',
  '```',
].join('\n');

describe('NoteNest Phase 4.1 & 4.2 Markdown Preview, Security & Persistence', () => {
  let vite;
  let MarkdownPreview;
  let MarkdownEditor;

  before(async () => {
    vite = await createViteServer({
      root: process.cwd(),
      server: { middlewareMode: true, ws: false },
      appType: 'custom',
      optimizeDeps: { noDiscovery: true },
    });

    ({ default: MarkdownPreview } = await vite.ssrLoadModule('/src/components/MarkdownPreview.jsx'));
    ({ default: MarkdownEditor } = await vite.ssrLoadModule('/src/components/MarkdownEditor.jsx'));
  });

  after(async () => {
    if (vite) {
      await vite.close();
    }
  });

  it('renders headings, bold, italic, lists, inline code, and code blocks in MarkdownPreview', () => {
    const html = renderToStaticMarkup(
      React.createElement(MarkdownPreview, { content: SAMPLE_MARKDOWN })
    );

    assert.match(html, /<h1[^>]*>Heading 1<\/h1>/);
    assert.match(html, /<h2[^>]*>Heading 2<\/h2>/);
    assert.match(html, /<strong[^>]*>Bold text<\/strong>/);
    assert.match(html, /<em[^>]*>Italic text<\/em>/);
    assert.match(html, /<ul[^>]*>.*<li[^>]*>Bullet lists<\/li>.*<\/ul>/s);
    assert.match(html, /<ol[^>]*>.*<li[^>]*>Numbered lists<\/li>.*<\/ol>/s);
    assert.match(html, /<code[^>]*>Inline code<\/code>/);
    assert.match(html, /<pre[^>]*><code[^>]*>Code blocks\n?<\/code><\/pre>/);
  });

  it('PHASE 4.2 TEST CASE 1: strips raw <script>alert("test")</script> without execution', () => {
    const html = renderToStaticMarkup(
      React.createElement(MarkdownPreview, {
        content: 'Safe paragraph\n\n<script>alert("test")</script>\n\n**Still bold**',
      })
    );

    assert.equal(/<script/i.test(html), false);
    assert.equal(html.includes('alert("test")'), false);
    assert.match(html, /<p[^>]*>Safe paragraph<\/p>/);
    assert.match(html, /<strong[^>]*>Still bold<\/strong>/);
  });

  it('PHASE 4.2 TEST CASE 2: blocks <img src=x onerror=alert(1)> and raw HTML event handlers', () => {
    const html = renderToStaticMarkup(
      React.createElement(MarkdownPreview, {
        content: [
          '<img src=x onerror=alert(1)>',
          '<svg onload=alert(1)>',
          '<iframe src="https://evil.example.com"></iframe>',
          '<a href="https://example.com" onclick="alert(1)">raw link</a>',
        ].join('\n\n'),
      })
    );

    assert.equal(/<img/i.test(html), false);
    assert.equal(/<svg/i.test(html), false);
    assert.equal(/<iframe/i.test(html), false);
    assert.equal(/onerror/i.test(html), false);
    assert.equal(/onload/i.test(html), false);
    assert.equal(/onclick/i.test(html), false);
  });

  it('PHASE 4.2 TEST CASE 3: blocks javascript:, data:, vbscript:, and protocol-relative URLs while preserving safe links and images', () => {
    assert.equal(sanitizeMarkdownUrl('javascript:alert(1)', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('  JAVASCRIPT:alert(1)', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('java\tscript:alert(1)', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('data:text/html,<script>alert(1)</script>', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('vbscript:msgbox(1)', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('//evil.example.com/phish', 'href'), '');
    assert.equal(sanitizeMarkdownUrl('data:image/svg+xml,<svg onload=alert(1)>', 'src'), '');
    assert.equal(sanitizeMarkdownUrl('mailto:test@example.com', 'src'), '');

    const html = renderToStaticMarkup(
      React.createElement(MarkdownPreview, {
        content: [
          'javascript:alert(1)',
          '[Bad Link](javascript:alert(1))',
          '<javascript:alert(1)>',
          '![Unsafe Image](javascript:alert(1))',
          '[Safe Link](https://example.com/docs)',
          '![Safe Image](https://example.com/diagram.png)',
        ].join('\n\n'),
      })
    );

    assert.equal(/href="javascript:/i.test(html), false);
    assert.equal(/<a[^>]*>Bad Link<\/a>/i.test(html), false);
    assert.equal(/<img[^>]*src="javascript:/i.test(html), false);
    assert.match(html, /Blocked unsafe image: Unsafe Image/);
    assert.match(
      html,
      /<a[^>]*href="https:\/\/example\.com\/docs"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>Safe Link<\/a>/
    );
    assert.match(
      html,
      /<img[^>]*src="https:\/\/example\.com\/diagram\.png"[^>]*alt="Safe Image"[^>]*loading="lazy"[^>]*referrerPolicy="no-referrer"[^>]*\/>/
    );
  });

  it('renders MarkdownEditor in Edit mode with Edit/Preview tabs and preserves raw Markdown text', () => {
    const html = renderToStaticMarkup(
      React.createElement(MarkdownEditor, {
        value: SAMPLE_MARKDOWN,
        onChange: () => {},
      })
    );

    assert.match(html, /role="tablist"/);
    assert.match(html, />Edit</);
    assert.match(html, />Preview</);
    assert.match(html, /<textarea[^>]*>.*# Heading 1/s);
    assert.ok(html.includes('**Bold text**'));
    assert.ok(html.includes('```'));
  });

  it('persists raw Markdown untouched via POST /api/notes and PUT /api/notes/:id', async () => {
    process.env.PORT = '0';
    const { startServer } = require('../../backend/server.js');
    const { disconnectDatabase } = require('../../backend/config/database.js');
    const { closeSocket } = require('../../backend/config/socket.js');
    const Note = require('../../backend/models/Note.js');

    const server = await startServer();
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    let createdId = null;

    try {
      const createRes = await fetch(`${baseUrl}/api/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Markdown Verification Note',
          content: '# Initial Heading',
          tags: ['College'],
        }),
      });
      assert.equal(createRes.status, 201);
      const created = await createRes.json();
      createdId = created.data._id;

      const updateRes = await fetch(`${baseUrl}/api/notes/${createdId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: SAMPLE_MARKDOWN,
        }),
      });
      assert.equal(updateRes.status, 200);
      const updated = await updateRes.json();
      assert.equal(updated.data.content, SAMPLE_MARKDOWN);

      const getRes = await fetch(`${baseUrl}/api/notes/${createdId}`);
      assert.equal(getRes.status, 200);
      const fetched = await getRes.json();
      assert.equal(fetched.data.content, SAMPLE_MARKDOWN);
      assert.equal(fetched.data.title, 'Markdown Verification Note');
    } finally {
      await clearTestDatabase();
      await closeSocket();
      await disconnectDatabase();
    }
  });
});
