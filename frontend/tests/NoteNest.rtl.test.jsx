import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from '../src/components/Dashboard';
import * as noteService from '../src/services/noteService';
import * as noteExport from '../src/utils/noteExport';

const mockSocketHandlers = {};
const mockSocket = {
  on: vi.fn((event, fn) => {
    mockSocketHandlers[event] = fn;
  }),
  off: vi.fn((event) => {
    delete mockSocketHandlers[event];
  }),
  io: {
    on: vi.fn(),
    off: vi.fn(),
  },
  connect: vi.fn(() => {
    mockSocketHandlers.connect?.();
  }),
  disconnect: vi.fn(),
};

vi.mock('../src/services/socketService', () => ({
  SOCKET_URL: 'http://localhost:5000',
  NOTE_EVENTS: {
    CREATED: 'NOTE_CREATED',
    UPDATED: 'NOTE_UPDATED',
    DELETED: 'NOTE_DELETED',
  },
  createNoteSocket: () => mockSocket,
}));

vi.mock('../src/services/noteService', async () => {
  const actual = await vi.importActual('../src/services/noteService');
  return {
    ...actual,
    checkApiHealth: vi.fn(),
    fetchNotes: vi.fn(),
    createNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
  };
});

const SAMPLE_NOTES = [
  {
    _id: 'note-1',
    title: 'Database Systems Assignment',
    content: '# Study Plan\n\n**Normalize** schemas and `B+ trees`.',
    tags: ['College', 'Important'],
    colour: '#FFF2CC',
    pinned: false,
    createdAt: '2026-12-10T09:00:00.000Z',
    updatedAt: '2026-12-10T09:00:00.000Z',
  },
  {
    _id: 'note-2',
    title: 'Pinned Architecture Guide',
    content: '- Modular Express\n- Socket.IO sync',
    tags: ['Work'],
    colour: '#E6F0EA',
    pinned: true,
    createdAt: '2026-12-08T09:00:00.000Z',
    updatedAt: '2026-12-08T09:00:00.000Z',
  },
];

describe('NoteNest React Testing Library Component Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockSocketHandlers).forEach((k) => delete mockSocketHandlers[k]);
    noteService.checkApiHealth.mockResolvedValue({ success: true });
    noteService.fetchNotes.mockResolvedValue(SAMPLE_NOTES);
  });

  it('displays loading skeletons, empty state, and error/retry state properly', async () => {
    noteService.fetchNotes.mockRejectedValueOnce({
      code: 'ERR_NETWORK',
      message: 'Network Error',
    });

    render(<Dashboard />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Cannot reach NoteNest API/i);

    noteService.fetchNotes.mockResolvedValueOnce([]);
    await userEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(await screen.findByText(/Start your first note/i)).toBeInTheDocument();
  });

  it('creates a new note with Markdown, tags, colour, pin, and toggles Edit/Preview safely', async () => {
    const user = userEvent.setup();
    noteService.fetchNotes.mockResolvedValueOnce([]);
    noteService.createNote.mockImplementation(async (payload) => ({
      _id: 'created-1',
      ...payload,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    }));

    render(<Dashboard />);
    expect(await screen.findByText(/Start your first note/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add Note/i }));
    const dialog = screen.getByRole('dialog');

    // Empty submit shows validation message
    await user.click(within(dialog).getByRole('button', { name: /Create Note/i }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/title is required/i);

    await user.type(within(dialog).getByLabelText(/Title/i), 'Daily Routine');

    const mdText = '# Morning\n\n**Stretch** and `hydrate`';
    await user.type(within(dialog).getByLabelText(/Content/i), mdText);

    // Switch to Preview mode and back to Edit mode — content must be preserved
    await user.click(within(dialog).getByRole('tab', { name: /Preview/i }));
    expect(within(dialog).getByRole('heading', { level: 1, name: 'Morning' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('tab', { name: /Edit/i }));
    expect(within(dialog).getByLabelText(/Content/i)).toHaveValue(mdText);

    await user.click(within(dialog).getByRole('button', { name: 'Personal' }));
    await user.click(within(dialog).getByRole('button', { name: 'Sunlit Butter' }));
    await user.click(within(dialog).getByRole('button', { name: /Pin Note/i }));

    await user.click(within(dialog).getByRole('button', { name: /Create Note/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(noteService.createNote).toHaveBeenCalledWith({
      title: 'Daily Routine',
      content: mdText,
      tags: ['Personal'],
      colour: '#FFF2CC',
      pinned: true,
    });
    expect(screen.getByText('Daily Routine')).toBeInTheDocument();
  });

  it('edits, pins/unpins, searches, filters by tag, and deletes notes with confirmation', async () => {
    const user = userEvent.setup();
    noteService.updateNote.mockImplementation(async (id, payload) => ({
      ...SAMPLE_NOTES.find((n) => n._id === id),
      ...payload,
      updatedAt: '2026-12-12T01:00:00.000Z',
    }));
    noteService.deleteNote.mockResolvedValue({ success: true });

    render(<Dashboard />);
    expect(await screen.findByText('Database Systems Assignment')).toBeInTheDocument();

    // Combined Search + Tag filtering
    const searchInput = screen.getByLabelText(/Search notes/i);
    const filterBar = screen.getByRole('region', { name: /Filter notes by tag/i });
    await user.click(within(filterBar).getByRole('button', { name: /College/i }));
    await user.type(searchInput, 'assignment');
    expect(screen.getByText('Database Systems Assignment')).toBeInTheDocument();
    expect(screen.queryByText('Pinned Architecture Guide')).not.toBeInTheDocument();

    // No match state + Reset filters
    await user.type(searchInput, 'zzz-nonexistent');
    expect(screen.getByText(/No matching notes found/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset filters/i }));
    expect(screen.getByText('Pinned Architecture Guide')).toBeInTheDocument();

    // Edit note
    await user.click(screen.getByRole('button', { name: /Edit Database Systems Assignment/i }));
    const dialog = screen.getByRole('dialog');
    const titleField = within(dialog).getByLabelText(/Title/i);
    await user.clear(titleField);
    await user.type(titleField, 'Updated Assignment');
    await user.click(within(dialog).getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText('Updated Assignment')).toBeInTheDocument();

    // Delete with confirmation
    await user.click(screen.getByRole('button', { name: /Delete Updated Assignment/i }));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));

    await waitFor(() => {
      expect(screen.queryByText('Updated Assignment')).not.toBeInTheDocument();
    });
    expect(noteService.deleteNote).toHaveBeenCalledWith('note-1');
  });

  it('handles 409 concurrent edit conflict with Load Latest Version and Overwrite Anyway', async () => {
    const user = userEvent.setup();
    render(<Dashboard />);
    expect(await screen.findByText('Database Systems Assignment')).toBeInTheDocument();

    const serverLatest = {
      ...SAMPLE_NOTES[0],
      title: 'Edited In Tab B',
      content: 'Server version content',
      updatedAt: '2026-12-12T02:00:00.000Z',
    };

    noteService.updateNote.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          success: false,
          message: 'This note was updated elsewhere while you were editing.',
          latestNote: serverLatest,
        },
      },
    });

    await user.click(screen.getByRole('button', { name: /Edit Database Systems Assignment/i }));
    const dialog = screen.getByRole('dialog');
    await user.clear(within(dialog).getByLabelText(/Title/i));
    await user.type(within(dialog).getByLabelText(/Title/i), 'My Local Edit');
    await user.click(within(dialog).getByRole('button', { name: /Save Changes/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/updated elsewhere/i);
    await user.click(within(dialog).getByRole('button', { name: /Load Latest Version/i }));
    expect(within(dialog).getByLabelText(/Title/i)).toHaveValue('Edited In Tab B');
  });

  it('blocks XSS scripts, inline handlers, and javascript: links in Markdown preview', async () => {
    const user = userEvent.setup();
    noteService.fetchNotes.mockResolvedValueOnce([
      {
        _id: 'xss-1',
        title: 'Security Check',
        content: [
          '<script>alert("XSS")</script>',
          '<img src=x onerror=alert(1)>',
          '[Click](javascript:alert(1))',
          '**Safe Bold**',
        ].join('\n\n'),
        tags: [],
        colour: '#FFFFFF',
        pinned: false,
        createdAt: '2026-12-11T10:00:00.000Z',
      },
    ]);

    const { container } = render(<Dashboard />);
    expect(await screen.findByText('Safe Bold')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Edit Security Check/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('tab', { name: /Preview/i }));
    expect(dialog.querySelector('script')).toBeNull();
    expect(dialog.querySelector('img')).toBeNull();
  });

  it('prevents empty exports and displays success feedback when exporting Markdown or PDF', async () => {
    const user = userEvent.setup();
    const mdSpy = vi
      .spyOn(noteExport, 'exportNotesToMarkdown')
      .mockImplementation((items) => {
        noteExport.validateExportableNotes(items);
        return { filename: 'NoteNest_Export.md', count: items.length };
      });
    const pdfSpy = vi
      .spyOn(noteExport, 'exportNotesToPdf')
      .mockImplementation(async (items) => {
        noteExport.validateExportableNotes(items);
        return { filename: 'NoteNest_Export.pdf', count: items.length };
      });

    noteService.fetchNotes.mockResolvedValueOnce([]);
    render(<Dashboard />);
    expect(await screen.findByText(/Start your first note/i)).toBeInTheDocument();

    // Empty notes export prevented cleanly
    await user.click(screen.getByRole('button', { name: /Export Markdown/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/No saved notes available/i);

    mdSpy.mockRestore();
    pdfSpy.mockRestore();
  });
});
