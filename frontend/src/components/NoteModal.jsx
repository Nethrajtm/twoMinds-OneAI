import { useEffect, useRef, useState } from 'react';
import { Check, Pin, Plus, X } from 'lucide-react';
import MarkdownEditor from './MarkdownEditor';
import {
  DEFAULT_NOTE_COLOUR,
  NOTE_COLOURS,
  SUGGESTED_TAGS,
} from '../constants/notePalette';

/**
 * Modal dialog for creating a new note or editing an existing note.
 * Submits structured note data directly to the Express REST API via Dashboard.
 */
function NoteModal({ isOpen, initialNote, defaultTag, onClose, onSave }) {
  const isEditing = Boolean(initialNote?._id);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [colour, setColour] = useState(DEFAULT_NOTE_COLOUR);
  const [pinned, setPinned] = useState(false);
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState(null);
  const [conflictNote, setConflictNote] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const titleInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    if (initialNote) {
      setTitle(initialNote.title || '');
      setContent(initialNote.content || '');
      setTags(Array.isArray(initialNote.tags) ? initialNote.tags : []);
      setColour(initialNote.colour || DEFAULT_NOTE_COLOUR);
      setPinned(Boolean(initialNote.pinned));
      setLoadedUpdatedAt(initialNote.updatedAt || null);
    } else {
      setTitle('');
      setContent('');
      setTags(defaultTag ? [defaultTag] : []);
      setColour(DEFAULT_NOTE_COLOUR);
      setPinned(false);
      setLoadedUpdatedAt(null);
    }

    setConflictNote(null);
    setTagInput('');
    setError('');
    setSubmitting(false);

    const timer = setTimeout(() => titleInputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [isOpen, initialNote, defaultTag]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleEscape = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) {
    return null;
  }

  const addTag = (rawTag) => {
    const cleaned = rawTag.trim();
    if (!cleaned) return;

    const exists = tags.some((tag) => tag.toLowerCase() === cleaned.toLowerCase());
    if (!exists) {
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput('');
  };

  const removeTag = (tagToRemove) => {
    setTags((prev) => prev.filter((tag) => tag !== tagToRemove));
  };

  const togglePresetTag = (preset) => {
    const existing = tags.find((tag) => tag.toLowerCase() === preset.toLowerCase());
    if (existing) {
      removeTag(existing);
    } else {
      setTags((prev) => [...prev, preset]);
    }
  };

  const handleTagKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTag(tagInput);
    }
  };

  const submitNotePayload = async ({ forceOverwrite = false } = {}) => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Note title is required and cannot contain only spaces.');
      titleInputRef.current?.focus();
      return;
    }

    // Include any unsubmitted tag sitting in the input box on save.
    let finalTags = [...tags];
    const pendingTag = tagInput.trim();
    if (
      pendingTag &&
      !finalTags.some((tag) => tag.toLowerCase() === pendingTag.toLowerCase())
    ) {
      finalTags = [...finalTags, pendingTag];
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        title: trimmedTitle,
        content,
        tags: finalTags,
        colour,
        pinned,
      };
      if (isEditing && loadedUpdatedAt && !forceOverwrite) {
        payload.expectedUpdatedAt = loadedUpdatedAt;
      }

      await onSave(payload);
      setConflictNote(null);
      onClose();
    } catch (apiError) {
      if (apiError && typeof apiError === 'object' && apiError.conflictNote) {
        setConflictNote(apiError.conflictNote);
        setError(apiError.message);
      } else {
        setError(
          typeof apiError === 'string'
            ? apiError
            : 'Unable to save note. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReloadConflict = () => {
    if (!conflictNote) return;
    setTitle(conflictNote.title || '');
    setContent(conflictNote.content || '');
    setTags(Array.isArray(conflictNote.tags) ? conflictNote.tags : []);
    setColour(conflictNote.colour || DEFAULT_NOTE_COLOUR);
    setPinned(Boolean(conflictNote.pinned));
    setLoadedUpdatedAt(conflictNote.updatedAt || null);
    setConflictNote(null);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    await submitNotePayload({ forceOverwrite: false });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B18]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DFD9CC] bg-[#FCFBF7] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E2D8] px-6 py-4">
          <h2
            id="note-modal-title"
            className="text-xl font-semibold text-[#1E1B18]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isEditing ? 'Edit Note' : 'New Note'}
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPinned((prev) => !prev)}
              aria-pressed={pinned}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                pinned
                  ? 'border-[#C4572D]/40 bg-[#C4572D]/12 text-[#C4572D]'
                  : 'border-[#DFD9CC] bg-[#F5F2EA] text-[#5C564D] hover:bg-[#EAE5DA]'
              }`}
            >
              <Pin className={`h-3.5 w-3.5 ${pinned ? 'fill-current' : ''}`} />
              <span>{pinned ? 'Pinned' : 'Pin Note'}</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-xl p-1.5 text-[#676158] hover:bg-[#EFECE4] hover:text-[#1E1B18]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="space-y-2.5 rounded-xl border border-[#ECC7BE] bg-[#FCECE8] px-4 py-3 text-sm font-medium text-[#8E3524]"
            >
              <p>{error}</p>
              {conflictNote && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleReloadConflict}
                    className="rounded-lg border border-[#DDA79A] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D2E20] hover:bg-[#FAF6F4]"
                  >
                    Load Latest Version
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitNotePayload({ forceOverwrite: true })}
                    className="rounded-lg bg-[#B43C2E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#962E22]"
                  >
                    Overwrite Anyway
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label
              htmlFor="note-title"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-[#5C564D] uppercase"
            >
              Title <span className="text-[#C4572D]">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="note-title"
              type="text"
              maxLength={200}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) setError('');
              }}
              placeholder="e.g., Daily Routine or Sprint Checklist"
              className="w-full rounded-xl border border-[#DFD9CC] bg-white px-4 py-2.5 text-base font-medium text-[#1E1B18] placeholder-[#948D82] focus:border-[#1F4D42] focus:outline-none"
            />
          </div>

          {/* Markdown Content Editor / Preview */}
          <MarkdownEditor
            key={initialNote?._id || 'new'}
            id="note-content"
            value={content}
            onChange={setContent}
            disabled={submitting}
          />

          {/* Tags */}
          <div>
            <label
              htmlFor="note-tag-input"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-[#5C564D] uppercase"
            >
              Tags
            </label>

            {/* Quick tags */}
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-[#726C62]">Quick tags:</span>
              {SUGGESTED_TAGS.map((preset) => {
                const active = tags.some(
                  (tag) => tag.toLowerCase() === preset.toLowerCase()
                );
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => togglePresetTag(preset)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#1F4D42] bg-[#1F4D42] text-[#FCFBF7]'
                        : 'border-[#DFD9CC] bg-[#F5F2EA] text-[#4A443C] hover:bg-[#EAE5DA]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                id="note-tag-input"
                type="text"
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="Add custom tag and press Enter"
                className="flex-1 rounded-xl border border-[#DFD9CC] bg-white px-3.5 py-2 text-sm text-[#1E1B18] placeholder-[#948D82] focus:border-[#1F4D42] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DFD9CC] bg-[#F5F2EA] px-3.5 py-2 text-sm font-medium text-[#1E1B18] hover:bg-[#EAE5DA]"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </div>

            {tags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#EAE5DA] px-2.5 py-1 text-xs font-medium text-[#2E2A24]"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="rounded p-0.5 text-[#676158] hover:text-[#1E1B18]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Colour picker */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-[#5C564D] uppercase">
                Card Colour
              </span>
              <span className="text-xs font-medium text-[#726C62]">
                {NOTE_COLOURS.find(
                  (c) => c.value.toUpperCase() === colour.toUpperCase()
                )?.label || colour}
              </span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {NOTE_COLOURS.map((swatch) => {
                const selected = colour.toUpperCase() === swatch.value.toUpperCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    onClick={() => setColour(swatch.value)}
                    title={swatch.label}
                    aria-label={swatch.label}
                    aria-pressed={selected}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                      selected ? 'ring-2 ring-[#1F4D42] ring-offset-2' : ''
                    }`}
                    style={{
                      backgroundColor: swatch.surface,
                      borderColor: swatch.border,
                    }}
                  >
                    {selected && <Check className="h-4 w-4 text-[#1E1B18]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#E7E2D8] pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-[#DFD9CC] bg-white px-4 py-2 text-sm font-medium text-[#4A443C] hover:bg-[#F3F0E8] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#1F4D42] px-5 py-2 text-sm font-semibold text-[#FCFBF7] shadow-xs transition-colors hover:bg-[#163A31] disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Note'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default NoteModal;
