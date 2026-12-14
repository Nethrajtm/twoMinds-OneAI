import { useState } from 'react';
import { Calendar, Pencil, Pin, Trash2 } from 'lucide-react';
import { getColourTokens } from '../constants/notePalette';
import MarkdownPreview from './MarkdownPreview';

const formatCreationDate = (isoString) => {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Just now';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

/**
 * Displays a single note card with its colour tint, title, content, tags,
 * creation date, pin toggle, edit action, and inline delete confirmation.
 */
function NoteCard({
  note,
  index,
  onTogglePin,
  onEdit,
  onDelete,
  onTagClick,
  isBusy,
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const tokens = getColourTokens(note.colour);

  const handleDeleteClick = () => {
    setConfirmingDelete(true);
  };

  const handleConfirmDelete = async () => {
    await onDelete(note);
    setConfirmingDelete(false);
  };

  return (
    <article
      className="animate-card-reveal group relative flex flex-col justify-between rounded-2xl border p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
      style={{
        backgroundColor: tokens.surface,
        borderColor: tokens.border,
        animationDelay: `${Math.min(index, 8) * 35}ms`,
      }}
    >
      {/* Top row: title + pin icon */}
      <div>
        <div className="mb-2.5 flex items-start justify-between gap-3">
          <h2
            className="line-clamp-2 text-lg leading-snug font-semibold text-[#1E1B18]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {note.title}
          </h2>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onTogglePin(note)}
            aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
            aria-pressed={Boolean(note.pinned)}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 disabled:opacity-50 ${
              note.pinned
                ? 'bg-[#C4572D]/14 text-[#C4572D] hover:bg-[#C4572D]/22'
                : 'text-[#676158]/70 opacity-80 hover:bg-[#1E1B18]/8 hover:text-[#1E1B18] group-hover:opacity-100'
            }`}
          >
            <Pin
              className={`h-4 w-4 transition-transform duration-150 ${
                note.pinned ? 'fill-current -rotate-12' : ''
              }`}
            />
          </button>
        </div>

        {/* Body content rendered as compact Markdown */}
        <div className="mb-4 max-h-40 overflow-hidden">
          <MarkdownPreview
            content={note.content}
            compact
            emptyMessage="No content added."
          />
        </div>

        {/* Tags */}
        {Array.isArray(note.tags) && note.tags.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {note.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="rounded-md px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80"
                style={{
                  backgroundColor: tokens.chipBg,
                  color: tokens.chipText,
                }}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer: creation date + edit & delete actions */}
      <div
        className="mt-1 flex items-center justify-between gap-2 border-t pt-3"
        style={{ borderColor: tokens.border }}
      >
        <span
          title={note.createdAt ? new Date(note.createdAt).toLocaleString() : undefined}
          className="inline-flex items-center gap-1.5 text-xs text-[#676158]"
        >
          <Calendar className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <time dateTime={note.createdAt}>{formatCreationDate(note.createdAt)}</time>
        </span>

        {confirmingDelete ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleConfirmDelete}
              className="rounded-lg bg-[#B43C2E] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#962E22] disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmingDelete(false)}
              className="rounded-lg px-2 py-1 text-xs font-medium text-[#5C564D] hover:bg-[#1E1B18]/8"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setConfirmingDelete(false);
                onEdit(note);
              }}
              aria-label={`Edit ${note.title}`}
              title="Edit note"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#4A443C] transition-colors hover:bg-[#1E1B18]/8 hover:text-[#1E1B18] disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleDeleteClick}
              aria-label={`Delete ${note.title}`}
              title="Delete note"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#7A3A30] transition-colors hover:bg-[#B43C2E]/12 hover:text-[#B43C2E] disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export default NoteCard;
