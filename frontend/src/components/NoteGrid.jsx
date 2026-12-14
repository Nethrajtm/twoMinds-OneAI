import { FileText, Pin, Plus, RotateCcw } from 'lucide-react';
import NoteCard from './NoteCard';

/**
 * Responsive grid rendering loading skeletons, instructive empty states,
 * or note cards grouped cleanly with pinned notes first.
 */
function NoteGrid({
  notes,
  loading,
  hasFilters,
  activeFilter,
  searchQuery,
  busyNoteId,
  onTogglePin,
  onEdit,
  onDelete,
  onTagClick,
  onCreateClick,
  onClearFilters,
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-52 animate-pulse rounded-2xl border border-[#E2DDD2] bg-[#FCFBF7] p-5"
          >
            <div className="mb-3 h-5 w-2/3 rounded-md bg-[#EAE5DA]" />
            <div className="mb-2 h-3.5 w-full rounded bg-[#EFECE4]" />
            <div className="mb-2 h-3.5 w-5/6 rounded bg-[#EFECE4]" />
            <div className="h-3.5 w-1/2 rounded bg-[#EFECE4]" />
          </div>
        ))}
      </div>
    );
  }

  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D8D2C5] bg-[#FCFBF7]/80 px-6 py-16 text-center">
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAE5DA] text-[#433E37]">
          <FileText className="h-6 w-6" aria-hidden="true" />
        </span>

        {hasFilters ? (
          <>
            <h3
              className="mb-1.5 text-xl font-semibold text-[#1E1B18]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              No matching notes found
            </h3>
            <p className="mb-5 max-w-md text-sm text-[#676158]">
              {searchQuery?.trim() && activeFilter?.type === 'tag'
                ? `No notes tagged #${activeFilter.value} match "${searchQuery.trim()}".`
                : searchQuery?.trim()
                  ? `No notes match "${searchQuery.trim()}" in titles, content, or tags.`
                  : activeFilter?.type === 'tag'
                    ? `No notes currently carry the #${activeFilter.value} tag.`
                    : activeFilter?.type === 'pinned'
                      ? 'No notes are currently pinned.'
                      : 'Try adjusting your search or clearing the active filter.'}
            </p>
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D8D2C5] bg-[#FCFBF7] px-4 py-2 text-sm font-semibold text-[#1E1B18] transition-colors hover:bg-[#EFECE4]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset filters</span>
            </button>
          </>
        ) : (
          <>
            <h3
              className="mb-1.5 text-xl font-semibold text-[#1E1B18]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Start your first note
            </h3>
            <p className="mb-5 max-w-md text-sm text-[#676158]">
              Organise coursework, personal routines, and work tasks with colour-coded notes and tags.
            </p>
            <button
              type="button"
              onClick={onCreateClick}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1F4D42] px-4 py-2.5 text-sm font-semibold text-[#FCFBF7] transition-colors hover:bg-[#163A31]"
            >
              <Plus className="h-4 w-4" />
              <span>Create Note</span>
            </button>
          </>
        )}
      </div>
    );
  }

  const pinnedNotes = notes.filter((note) => note.pinned);
  const regularNotes = notes.filter((note) => !note.pinned);
  const showSplitSections = pinnedNotes.length > 0 && regularNotes.length > 0;

  const renderGrid = (items, offset = 0) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3 2xl:grid-cols-4">
      {items.map((note, idx) => (
        <NoteCard
          key={note._id}
          note={note}
          index={offset + idx}
          isBusy={busyNoteId === note._id}
          onTogglePin={onTogglePin}
          onEdit={onEdit}
          onDelete={onDelete}
          onTagClick={onTagClick}
        />
      ))}
    </div>
  );

  if (!showSplitSections) {
    return renderGrid(notes);
  }

  return (
    <div className="space-y-8">
      <section aria-label="Pinned notes">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#676158] uppercase">
          <Pin className="h-3.5 w-3.5 text-[#C4572D]" aria-hidden="true" />
          <span>Pinned ({pinnedNotes.length})</span>
        </div>
        {renderGrid(pinnedNotes, 0)}
      </section>

      <section aria-label="Other notes">
        <div className="mb-3 text-xs font-semibold tracking-wider text-[#676158] uppercase">
          Others ({regularNotes.length})
        </div>
        {renderGrid(regularNotes, pinnedNotes.length)}
      </section>
    </div>
  );
}

export default NoteGrid;
