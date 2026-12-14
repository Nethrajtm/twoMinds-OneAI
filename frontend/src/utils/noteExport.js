import { sortNotesByPinnedAndDate } from './noteFilters.js';

export const PDF_EXPORT_FILENAME = 'NoteNest_Export.pdf';
export const MARKDOWN_EXPORT_FILENAME = 'NoteNest_Export.md';

/**
 * Formats ISO timestamps cleanly for exported documents.
 */
export const formatExportDate = (isoString) => {
  if (!isoString) return 'Unknown date';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
};

/**
 * Validates that real saved notes exist before generating an export file
 * and orders them with pinned notes first.
 */
export const validateExportableNotes = (notes) => {
  if (!Array.isArray(notes) || notes.length === 0) {
    throw new Error('No saved notes available to export. Create a note first.');
  }

  return sortNotesByPinnedAndDate(notes);
};

/**
 * Builds a combined Markdown document containing all saved notes,
 * metadata (creation dates, tags, pinned flag), and original Markdown content.
 */
export const buildMarkdownExportContent = (notes) => {
  const orderedNotes = validateExportableNotes(notes);
  const exportedAt = formatExportDate(new Date().toISOString());

  const header = [
    '# NoteNest Export',
    '',
    `Exported ${orderedNotes.length} ${orderedNotes.length === 1 ? 'note' : 'notes'} on ${exportedAt}`,
  ].join('\n');

  const sections = orderedNotes.map((note) => {
    const title = (note.title || 'Untitled Note').trim();
    const tags =
      Array.isArray(note.tags) && note.tags.length > 0
        ? note.tags.map((tag) => `#${tag}`).join(', ')
        : 'None';
    const createdAt = formatExportDate(note.createdAt);
    const body =
      typeof note.content === 'string' && note.content.trim().length > 0
        ? note.content
        : '_No content_';

    return [
      `## ${title}${note.pinned ? ' [Pinned]' : ''}`,
      '',
      `- **Created:** ${createdAt}`,
      `- **Tags:** ${tags}`,
      `- **Pinned:** ${note.pinned ? 'Yes' : 'No'}`,
      '',
      body,
    ].join('\n');
  });

  return `${header}\n\n---\n\n${sections.join('\n\n---\n\n')}\n`;
};

const triggerBrowserDownload = (blob, filename) => {
  if (!blob || blob.size === 0) {
    throw new Error('Generated export file was empty.');
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Exports all saved notes into a single downloadable Markdown (.md) file.
 */
export const exportNotesToMarkdown = (
  notes,
  filename = MARKDOWN_EXPORT_FILENAME
) => {
  const orderedNotes = validateExportableNotes(notes);
  const markdown = buildMarkdownExportContent(orderedNotes);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  triggerBrowserDownload(blob, filename);

  return {
    filename,
    count: orderedNotes.length,
    content: markdown,
  };
};

const normalizePdfText = (text) =>
  String(text || '')
    .replace(/\u2014/g, '--')
    .replace(/\u2013/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    // Strip unsupported non-Latin-1 glyphs (e.g., multi-byte emoji) so jsPDF WinAnsi never garbles bytes.
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '');

const stripInlineMarkdownForPdf = (line) =>
  normalizePdfText(
    line
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
  );

/**
 * Generates a formatted A4 jsPDF document containing all saved notes,
 * preserving headings, lists, code blocks, margins, and multi-page breaks.
 */
export const buildNotesPdfDocument = async (notes) => {
  const orderedNotes = validateExportableNotes(notes);
  const { jsPDF } = await import('jspdf');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const marginTop = 20;
  const marginBottom = 20;
  const contentWidth = pageWidth - marginX * 2;
  const maxY = pageHeight - marginBottom;
  let cursorY = marginTop;

  const ensureSpace = (neededHeight) => {
    if (cursorY + neededHeight > maxY) {
      doc.addPage();
      cursorY = marginTop;
    }
  };

  const writeLines = (
    text,
    {
      font = 'helvetica',
      style = 'normal',
      size = 10.5,
      color = [30, 27, 24],
      lineHeight = 5.4,
      indent = 0,
    } = {}
  ) => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    doc.setTextColor(...color);

    const safeWidth = Math.max(contentWidth - indent, 40);
    const wrapped = doc.splitTextToSize(normalizePdfText(text), safeWidth);

    for (const line of wrapped) {
      ensureSpace(lineHeight);
      doc.text(line, marginX + indent, cursorY);
      cursorY += lineHeight;
    }
  };

  // Document header banner
  writeLines('NoteNest - Notes Export', {
    style: 'bold',
    size: 18,
    color: [31, 77, 66],
    lineHeight: 7.5,
  });
  writeLines(
    `${orderedNotes.length} ${orderedNotes.length === 1 ? 'note' : 'notes'}  |  Exported ${formatExportDate(
      new Date().toISOString()
    )}`,
    {
      size: 9.5,
      color: [103, 97, 88],
      lineHeight: 5,
    }
  );

  cursorY += 2;
  doc.setDrawColor(220, 214, 200);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 8;

  orderedNotes.forEach((note, index) => {
    // Keep note title and metadata together at page boundaries.
    ensureSpace(24);

    const title = (note.title || 'Untitled Note').trim();
    const titlePrefix = note.pinned ? '[Pinned] ' : '';
    writeLines(`${titlePrefix}${title}`, {
      style: 'bold',
      size: 13.5,
      color: note.pinned ? [196, 87, 45] : [30, 27, 24],
      lineHeight: 6.2,
    });

    const tagsLabel =
      Array.isArray(note.tags) && note.tags.length > 0
        ? note.tags.map((tag) => `#${tag}`).join(', ')
        : 'No tags';

    writeLines(`Created: ${formatExportDate(note.createdAt)}   |   Tags: ${tagsLabel}`, {
      size: 9,
      color: [103, 97, 88],
      lineHeight: 4.8,
    });

    cursorY += 2;

    const rawContent = typeof note.content === 'string' ? note.content : '';
    if (!rawContent.trim()) {
      writeLines('No content added.', {
        style: 'italic',
        size: 10,
        color: [132, 125, 114],
        lineHeight: 5.2,
      });
    } else {
      const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
      let inCodeBlock = false;

      for (const line of lines) {
        const trimmed = line.trim();

        if (trimmed.startsWith('```')) {
          inCodeBlock = !inCodeBlock;
          cursorY += 1.5;
          continue;
        }

        if (inCodeBlock) {
          writeLines(line || ' ', {
            font: 'courier',
            size: 9.5,
            color: [43, 39, 35],
            lineHeight: 4.8,
            indent: 4,
          });
          continue;
        }

        if (!trimmed) {
          cursorY += 2.6;
          continue;
        }

        if (trimmed.startsWith('### ')) {
          writeLines(stripInlineMarkdownForPdf(trimmed.slice(4)), {
            style: 'bold',
            size: 10.8,
            lineHeight: 5.4,
          });
        } else if (trimmed.startsWith('## ')) {
          writeLines(stripInlineMarkdownForPdf(trimmed.slice(3)), {
            style: 'bold',
            size: 11.5,
            lineHeight: 5.8,
          });
        } else if (trimmed.startsWith('# ')) {
          writeLines(stripInlineMarkdownForPdf(trimmed.slice(2)), {
            style: 'bold',
            size: 12.5,
            lineHeight: 6.2,
          });
        } else if (/^[-*]\s+/.test(trimmed)) {
          writeLines(`-  ${stripInlineMarkdownForPdf(trimmed.replace(/^[-*]\s+/, ''))}`, {
            size: 10,
            lineHeight: 5.2,
            indent: 4,
          });
        } else if (/^\d+\.\s+/.test(trimmed)) {
          writeLines(stripInlineMarkdownForPdf(trimmed), {
            size: 10,
            lineHeight: 5.2,
            indent: 4,
          });
        } else {
          writeLines(stripInlineMarkdownForPdf(line), {
            size: 10,
            lineHeight: 5.2,
          });
        }
      }
    }

    if (index < orderedNotes.length - 1) {
      cursorY += 4;
      ensureSpace(8);
      doc.setDrawColor(226, 221, 210);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      cursorY += 7;
    }
  });

  // Add subtle page numbering footer on every page.
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(118, 112, 102);
    doc.text('NoteNest Export', marginX, pageHeight - 10);
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - marginX, pageHeight - 10, {
      align: 'right',
    });
  }

  return doc;
};

/**
 * Generates and downloads a formatted PDF file containing all saved notes.
 */
export const exportNotesToPdf = async (notes, filename = PDF_EXPORT_FILENAME) => {
  const orderedNotes = validateExportableNotes(notes);
  const doc = await buildNotesPdfDocument(orderedNotes);
  doc.save(filename);

  return {
    filename,
    count: orderedNotes.length,
    pages: doc.getNumberOfPages(),
  };
};
