import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileDown,
  Hash,
  Pin,
  RefreshCw,
  StickyNote,
  WifiOff,
  X,
} from 'lucide-react';
import Navbar from './Navbar';
import NoteGrid from './NoteGrid';
import NoteModal from './NoteModal';
import Sidebar from './Sidebar';
import { useRealtimeNotes } from '../hooks/useRealtimeNotes';
import {
  exportNotesToMarkdown,
  exportNotesToPdf,
} from '../utils/noteExport';
import {
  applyUpdatedNote,
  buildFilterTagChips,
  computeCollectionCounts,
  extractDeletedNoteId,
  extractTagsWithCounts,
  filterAndSortNotes,
  removeDeletedNote,
  sortNotesByPinnedAndDate,
  upsertCreatedNote,
} from '../utils/noteFilters';
import {
  checkApiHealth,
  createNote,
  deleteNote,
  extractApiError,
  fetchNotes,
  updateNote,
} from '../services/noteService';

/**
 * Primary NoteNest workspace coordinating real Express API state,
 * sidebar collections/tags, search filtering, and CRUD modal operations.
 */
function Dashboard() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [apiOnline, setApiOnline] = useState(null);

  const [activeFilter, setActiveFilter] = useState({ type: 'all' });
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [busyNoteId, setBusyNoteId] = useState(null);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((message) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timer = setTimeout(() => setToastMessage(''), 2800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setApiError('');

    try {
      const [fetchedNotes] = await Promise.all([
        fetchNotes(),
        checkApiHealth()
          .then(() => setApiOnline(true))
          .catch(() => setApiOnline(false)),
      ]);
      setNotes(sortNotesByPinnedAndDate(fetchedNotes));
      setApiOnline(true);
    } catch (error) {
      setApiOnline(false);
      setApiError(extractApiError(error, 'Failed to load notes from the backend.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleRealtimeCreated = useCallback((incomingNote) => {
    setNotes((prev) => upsertCreatedNote(prev, incomingNote));
  }, []);

  const handleRealtimeUpdated = useCallback((updatedNote) => {
    setNotes((prev) => applyUpdatedNote(prev, updatedNote));
  }, []);

  const handleRealtimeDeleted = useCallback(
    (payload) => {
      const deletedId = extractDeletedNoteId(payload);
      setNotes((prev) => removeDeletedNote(prev, payload));

      if (modalOpen && editingNote?._id === deletedId) {
        setModalOpen(false);
        setEditingNote(null);
        showToast('The note being edited was deleted in another tab');
      }
    },
    [modalOpen, editingNote, showToast]
  );

  const handleReconnectSync = useCallback(async () => {
    try {
      const fetchedNotes = await fetchNotes();
      setNotes(sortNotesByPinnedAndDate(fetchedNotes));
      setApiOnline(true);
      setApiError('');
      showToast('Live sync restored');
    } catch (error) {
      setApiOnline(false);
      setApiError(extractApiError(error, 'Failed to resync notes after reconnection.'));
    }
  }, [showToast]);

  const { socketStatus, socketError } = useRealtimeNotes({
    onNoteCreated: handleRealtimeCreated,
    onNoteUpdated: handleRealtimeUpdated,
    onNoteDeleted: handleRealtimeDeleted,
    onReconnectSync: handleReconnectSync,
  });

  // Derived workspace counts and tag summaries from persisted notes.
  const totalCount = notes.length;
  const pinnedCount = useMemo(
    () => notes.filter((note) => Boolean(note.pinned)).length,
    [notes]
  );

  const collectionCounts = useMemo(() => computeCollectionCounts(notes), [notes]);

  const tagsWithCounts = useMemo(() => extractTagsWithCounts(notes), [notes]);

  const filterTagChips = useMemo(() => buildFilterTagChips(notes), [notes]);

  const filteredNotes = useMemo(
    () => filterAndSortNotes(notes, activeFilter, searchQuery),
    [notes, activeFilter, searchQuery]
  );

  const handleTagFilterSelect = useCallback((tag) => {
    setActiveFilter((prev) =>
      prev.type === 'tag' && prev.value.toLowerCase() === tag.toLowerCase()
        ? { type: 'all' }
        : { type: 'tag', value: tag }
    );
  }, []);

  const clearAllFilters = useCallback(() => {
    setActiveFilter({ type: 'all' });
    setSearchQuery('');
  }, []);

  const handleExport = useCallback(
    async (format) => {
      setApiError('');
      setExportingFormat(format);

      try {
        const result =
          format === 'pdf'
            ? await exportNotesToPdf(notes)
            : exportNotesToMarkdown(notes);
        showToast(
          `Exported ${result.count} ${result.count === 1 ? 'note' : 'notes'} to ${result.filename}`
        );
      } catch (error) {
        setApiError(error?.message || 'Failed to export notes.');
      } finally {
        setExportingFormat(null);
      }
    },
    [notes, showToast]
  );

  const openCreateModal = () => {
    setEditingNote(null);
    setModalOpen(true);
  };

  const openEditModal = (note) => {
    setEditingNote(note);
    setModalOpen(true);
  };

  const handleSaveNote = async (payload) => {
    try {
      if (editingNote?._id) {
        const updated = await updateNote(editingNote._id, payload);
        setNotes((prev) => applyUpdatedNote(prev, updated));
        showToast('Note updated');
      } else {
        const created = await createNote(payload);
        setNotes((prev) => upsertCreatedNote(prev, created));
        showToast('Note created');
      }
      setApiOnline(true);
      setApiError('');
    } catch (error) {
      if (!error?.response) setApiOnline(false);
      if (editingNote?._id && error?.response?.status === 404) {
        setNotes((prev) => prev.filter((item) => item._id !== editingNote._id));
      }
      if (error?.response?.status === 409 && error?.response?.data?.latestNote) {
        const latestNote = error.response.data.latestNote;
        setNotes((prev) => applyUpdatedNote(prev, latestNote));
        throw {
          message: extractApiError(error, 'Conflict detected while saving.'),
          conflictNote: latestNote,
        };
      }
      throw extractApiError(error, 'Failed to save note.');
    }
  };

  const handleTogglePin = async (note) => {
    setBusyNoteId(note._id);
    setApiError('');

    try {
      const updated = await updateNote(note._id, { pinned: !note.pinned });
      setNotes((prev) => applyUpdatedNote(prev, updated));
      setApiOnline(true);
      showToast(updated.pinned ? 'Note pinned to top' : 'Note unpinned');
    } catch (error) {
      if (!error?.response) setApiOnline(false);
      if (error?.response?.status === 404) {
        setNotes((prev) => prev.filter((item) => item._id !== note._id));
      }
      setApiError(extractApiError(error, 'Failed to update pin status.'));
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleDeleteNote = async (note) => {
    setBusyNoteId(note._id);
    setApiError('');

    try {
      await deleteNote(note._id);
      setNotes((prev) => removeDeletedNote(prev, { _id: note._id }));
      setApiOnline(true);
      showToast('Note deleted');
    } catch (error) {
      if (!error?.response) setApiOnline(false);
      if (error?.response?.status === 404) {
        setNotes((prev) => prev.filter((item) => item._id !== note._id));
      }
      setApiError(extractApiError(error, 'Failed to delete note.'));
    } finally {
      setBusyNoteId(null);
    }
  };

  const activeHeading = useMemo(() => {
    if (activeFilter.type === 'pinned') return 'Pinned Notes';
    if (activeFilter.type === 'tag') return `#${activeFilter.value}`;
    return 'All Notes';
  }, [activeFilter]);

  const hasFilters = activeFilter.type !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="flex min-h-screen bg-[#F6F3EC] text-[#1E1B18]">
      <Sidebar
        activeFilter={activeFilter}
        onSelectFilter={setActiveFilter}
        totalCount={totalCount}
        pinnedCount={pinnedCount}
        collectionCounts={collectionCounts}
        tagsWithCounts={tagsWithCounts}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onAddNote={openCreateModal}
          onOpenSidebar={() => setSidebarOpen(true)}
          apiOnline={apiOnline}
          socketStatus={socketStatus}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* API error banner when Express / MongoDB cannot be reached */}
          {apiError && (
            <div
              role="alert"
              className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-[#ECC7BE] bg-[#FCECE8] px-4 py-3.5 text-sm text-[#7D2E20] sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={loadWorkspaceData}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-[#DDA79A] bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#7D2E20] hover:bg-white sm:self-auto"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Socket.IO connection error / reconnection notice */}
          {socketError && !apiError && (
            <div
              role="status"
              className="mb-6 flex items-center gap-2.5 rounded-2xl border border-[#E7D69A] bg-[#FFF4D4] px-4 py-3 text-sm text-[#5E4B14]"
            >
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{socketError}</span>
            </div>
          )}

          {/* Notes section summary bar */}
          <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#E2DDD2] pb-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#676158] uppercase">
                Workspace Overview
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h2
                  className="text-2xl font-semibold tracking-tight text-[#1E1B18] sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeHeading}
                </h2>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter({ type: 'all' });
                      setSearchQuery('');
                    }}
                    className="rounded-lg border border-[#DCD6C8] bg-[#FCFBF7] px-2.5 py-1 text-xs font-medium text-[#5C564D] hover:bg-[#EFECE4]"
                  >
                    Show all
                  </button>
                )}
              </div>
            </div>

            {/* Total notes count & Pinned notes count */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#E2DDD2] bg-[#FCFBF7] px-3.5 py-2 text-sm">
                <StickyNote className="h-4 w-4 text-[#1F4D42]" aria-hidden="true" />
                <span className="text-[#676158]">Total Notes</span>
                <span className="font-semibold tabular-nums text-[#1E1B18]">
                  {totalCount}
                </span>
              </div>

              <div className="inline-flex items-center gap-2 rounded-xl border border-[#E2DDD2] bg-[#FCFBF7] px-3.5 py-2 text-sm">
                <Pin className="h-4 w-4 text-[#C4572D]" aria-hidden="true" />
                <span className="text-[#676158]">Pinned</span>
                <span className="font-semibold tabular-nums text-[#1E1B18]">
                  {pinnedCount}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleExport('markdown')}
                disabled={loading || exportingFormat !== null}
                title="Download all saved notes as NoteNest_Export.md"
                className={`inline-flex items-center gap-1.5 rounded-xl border border-[#E2DDD2] bg-[#FCFBF7] px-3 py-2 text-sm font-medium text-[#3D3831] transition-colors hover:bg-[#EFECE4] hover:text-[#1E1B18] disabled:opacity-50 ${
                  notes.length === 0 ? 'opacity-65' : ''
                }`}
              >
                <FileDown className="h-4 w-4 text-[#1F4D42]" aria-hidden="true" />
                <span>
                  {exportingFormat === 'markdown' ? 'Exporting...' : 'Export Markdown'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleExport('pdf')}
                disabled={loading || exportingFormat !== null}
                title="Download all saved notes as NoteNest_Export.pdf"
                className={`inline-flex items-center gap-1.5 rounded-xl border border-[#E2DDD2] bg-[#FCFBF7] px-3 py-2 text-sm font-medium text-[#3D3831] transition-colors hover:bg-[#EFECE4] hover:text-[#1E1B18] disabled:opacity-50 ${
                  notes.length === 0 ? 'opacity-65' : ''
                }`}
              >
                <Download className="h-4 w-4 text-[#C4572D]" aria-hidden="true" />
                <span>{exportingFormat === 'pdf' ? 'Exporting...' : 'Export PDF'}</span>
              </button>

              <button
                type="button"
                onClick={loadWorkspaceData}
                disabled={loading}
                title="Refresh notes from server"
                aria-label="Refresh notes"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2DDD2] bg-[#FCFBF7] px-3 py-2 text-sm font-medium text-[#5C564D] transition-colors hover:bg-[#EFECE4] hover:text-[#1E1B18] disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            </div>
          </div>

          {/* Clickable Tag Filter Chips */}
          <section
            aria-label="Filter notes by tag"
            className="mb-6 flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setActiveFilter({ type: 'all' })}
              aria-pressed={activeFilter.type === 'all'}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeFilter.type === 'all'
                  ? 'border-[#1F4D42] bg-[#1F4D42] text-[#FCFBF7]'
                  : 'border-[#DDD7CA] bg-[#FCFBF7] text-[#4A443C] hover:bg-[#EFECE4]'
              }`}
            >
              All ({totalCount})
            </button>

            {filterTagChips.map(({ name, count }) => {
              const isSelected =
                activeFilter.type === 'tag' &&
                activeFilter.value.toLowerCase() === name.toLowerCase();

              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => handleTagFilterSelect(name)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[#1F4D42] bg-[#1F4D42] text-[#FCFBF7] shadow-2xs'
                      : 'border-[#DDD7CA] bg-[#FCFBF7] text-[#4A443C] hover:border-[#C9C2B3] hover:bg-[#EFECE4]'
                  }`}
                >
                  <Hash className="h-3 w-3 opacity-75" aria-hidden="true" />
                  <span>{name}</span>
                  <span
                    className={`ml-0.5 text-[11px] tabular-nums ${
                      isSelected ? 'text-[#FCFBF7]/80' : 'text-[#767066]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[#ECC7BE] bg-[#FCECE8] px-3 py-1.5 text-xs font-semibold text-[#8E3524] transition-colors hover:bg-[#F7DFD9]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Clear filters ({filteredNotes.length} shown)</span>
              </button>
            )}
          </section>

          <NoteGrid
            notes={filteredNotes}
            loading={loading}
            hasFilters={hasFilters}
            activeFilter={activeFilter}
            searchQuery={searchQuery}
            busyNoteId={busyNoteId}
            onTogglePin={handleTogglePin}
            onEdit={openEditModal}
            onDelete={handleDeleteNote}
            onTagClick={handleTagFilterSelect}
            onCreateClick={openCreateModal}
            onClearFilters={clearAllFilters}
          />
        </main>
      </div>

      <NoteModal
        isOpen={modalOpen}
        initialNote={editingNote}
        defaultTag={activeFilter.type === 'tag' ? activeFilter.value : ''}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveNote}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 rounded-xl bg-[#1E1B18] px-4 py-2.5 text-sm font-medium text-[#FCFBF7] shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default Dashboard;
