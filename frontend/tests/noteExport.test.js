import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  MARKDOWN_EXPORT_FILENAME,
  PDF_EXPORT_FILENAME,
  buildMarkdownExportContent,
  buildNotesPdfDocument,
  exportNotesToMarkdown,
  exportNotesToPdf,
  validateExportableNotes,
} from '../src/utils/noteExport.js';

const require = createRequire(import.meta.url);
const envPath = fileURLToPath(new URL('../../backend/.env', import.meta.url));
require('../../backend/node_modules/dotenv').config({ path: envPath, quiet: true });
const { configureTestDatabaseEnv, clearTestDatabase } = require('../../backend/tests/testDb.js');
configureTestDatabaseEnv('notenest_export_test');

const SAMPLE_SAVED_NOTES = [
  {
    _id: 'n1',
    title: 'Sprint Plan',
    content: [
      '# Heading 1',
      '## Heading 2',
      '',
      '**Bold text** and *Italic text*',
      '- Bullet lists',
      '1. Numbered lists',
      'Use `Inline code` carefully.',
      '',
      '```',
      'Code blocks',
      '```',
    ].join('\n'),
    tags: ['Work', 'Important'],
    colour: '#FFF2CC',
    pinned: false,
    createdAt: '2026-12-10T09:00:00.000Z',
  },
  {
    _id: 'n2',
    title: 'Database Systems Notes',
    content: 'Review B+ tree indexing before exam.',
    tags: ['College'],
    colour: '#E6F0EA',
    pinned: true,
    createdAt: '2026-12-09T09:00:00.000Z',
  },
];

describe('NoteNest Phase 4.3 PDF & Markdown Export', () => {
  it('prevents empty or broken exports when no saved notes exist', async () => {
    assert.equal(PDF_EXPORT_FILENAME, 'NoteNest_Export.pdf');
    assert.equal(MARKDOWN_EXPORT_FILENAME, 'NoteNest_Export.md');

    for (const emptyInput of [[], null, undefined]) {
      assert.throws(() => validateExportableNotes(emptyInput), /No saved notes available/i);
      assert.throws(() => buildMarkdownExportContent(emptyInput), /No saved notes available/i);
      await assert.rejects(() => buildNotesPdfDocument(emptyInput), /No saved notes available/i);
      assert.throws(() => exportNotesToMarkdown(emptyInput), /No saved notes available/i);
      await assert.rejects(() => exportNotesToPdf(emptyInput), /No saved notes available/i);
    }
  });

  it('exports all notes into a single .md string preserving original Markdown and metadata', () => {
    const md = buildMarkdownExportContent(SAMPLE_SAVED_NOTES);

    assert.match(md, /^# NoteNest Export/);
    assert.match(md, /## Database Systems Notes \[Pinned\]/);
    assert.match(md, /## Sprint Plan/);
    assert.match(md, /\*\*Tags:\*\* #College/);
    assert.match(md, /\*\*Tags:\*\* #Work, #Important/);
    assert.match(md, /\*\*Created:\*\*/);
    assert.ok(md.includes('\n---\n'));

    // Pinned note must appear before unpinned note.
    assert.ok(md.indexOf('## Database Systems Notes') < md.indexOf('## Sprint Plan'));

    // Original Markdown syntax must remain verbatim.
    assert.ok(md.includes('# Heading 1'));
    assert.ok(md.includes('## Heading 2'));
    assert.ok(md.includes('**Bold text** and *Italic text*'));
    assert.ok(md.includes('- Bullet lists'));
    assert.ok(md.includes('1. Numbered lists'));
    assert.ok(md.includes('`Inline code`'));
    assert.ok(md.includes('```\nCode blocks\n```'));
  });

  it('builds a valid multi-page PDF handling long notes and page breaks', async () => {
    const longBody = Array.from(
      { length: 120 },
      (_, idx) => `${idx + 1}. Long note line number ${idx + 1} with detailed study notes.`
    ).join('\n');

    const notesWithLongNote = [
      ...SAMPLE_SAVED_NOTES,
      {
        _id: 'n3',
        title: 'Comprehensive Lecture Transcript',
        content: longBody,
        tags: ['College', 'Ideas'],
        pinned: false,
        createdAt: '2026-12-11T12:00:00.000Z',
      },
    ];

    const doc = await buildNotesPdfDocument(notesWithLongNote);
    assert.ok(doc.getNumberOfPages() >= 2, 'Long notes should automatically paginate');

    const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
    assert.ok(pdfBytes.byteLength > 1000, 'PDF byte buffer should be non-empty');
    const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
    assert.equal(header, '%PDF-');
  });

  it('exports real saved notes fetched from Express & MongoDB API', async () => {
    process.env.PORT = '0';
    const { startServer } = require('../../backend/server.js');
    const { disconnectDatabase } = require('../../backend/config/database.js');
    const { closeSocket } = require('../../backend/config/socket.js');
    const Note = require('../../backend/models/Note.js');

    const server = await startServer();
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const createdIds = [];

    try {
      const r1 = await fetch(`${baseUrl}/api/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Export DB Note',
          content: '# Exported Heading\n\n- Saved in MongoDB\n- **Bold** item',
          tags: ['Personal', 'Important'],
          pinned: true,
        }),
      });
      assert.equal(r1.status, 201);
      const created = await r1.json();
      createdIds.push(created.data._id);

      const listRes = await fetch(`${baseUrl}/api/notes`);
      assert.equal(listRes.status, 200);
      const listJson = await listRes.json();

      const exportedMd = buildMarkdownExportContent(listJson.data);
      assert.ok(exportedMd.includes('## Export DB Note [Pinned]'));
      assert.ok(exportedMd.includes('# Exported Heading'));
      assert.ok(exportedMd.includes('#Personal, #Important'));

      const exportedPdf = await buildNotesPdfDocument(listJson.data);
      const header = Buffer.from(
        new Uint8Array(exportedPdf.output('arraybuffer')).slice(0, 5)
      ).toString('ascii');
      assert.equal(header, '%PDF-');
    } finally {
      await clearTestDatabase();
      await closeSocket();
      await disconnectDatabase();
    }
  });
});
