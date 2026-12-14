import { PRESET_COLLECTIONS, SUGGESTED_TAGS } from '../constants/notePalette.js';

/**
 * Sorts notes with pinned items first, followed by newest creation date.
 * Returns a new array and never mutates the input array or note objects.
 */
export const sortNotesByPinnedAndDate = (items = []) =>
  [...items].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

/**
 * Computes note counts for sidebar collections (Personal, College, Work).
 */
export const computeCollectionCounts = (notes = []) => {
  const counts = {};
  for (const collection of PRESET_COLLECTIONS) {
    counts[collection.toLowerCase()] = 0;
  }

  for (const note of notes) {
    const lowerTags = new Set((note.tags || []).map((tag) => tag.toLowerCase()));
    for (const collection of PRESET_COLLECTIONS) {
      const key = collection.toLowerCase();
      if (lowerTags.has(key)) {
        counts[key] += 1;
      }
    }
  }

  return counts;
};

/**
 * Aggregates unique tags present across saved notes with usage counts.
 */
export const extractTagsWithCounts = (notes = []) => {
  const map = new Map();

  for (const note of notes) {
    const seenInNote = new Set();
    for (const rawTag of note.tags || []) {
      const cleaned = typeof rawTag === 'string' ? rawTag.trim() : '';
      if (!cleaned) continue;

      const key = cleaned.toLowerCase();
      if (seenInNote.has(key)) continue;
      seenInNote.add(key);

      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { name: cleaned, count: 1 });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
};

/**
 * Builds the clickable filter chip list combining default tags
 * (Personal, College, Work, Ideas, Important) with all dynamic tags from notes.
 */
export const buildFilterTagChips = (notes = []) => {
  const dynamicTags = extractTagsWithCounts(notes);
  const byKey = new Map(dynamicTags.map((item) => [item.name.toLowerCase(), item]));

  const chips = [];
  for (const suggested of SUGGESTED_TAGS) {
    const key = suggested.toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      chips.push(existing);
      byKey.delete(key);
    } else {
      chips.push({ name: suggested, count: 0 });
    }
  }

  for (const remaining of byKey.values()) {
    chips.push(remaining);
  }

  return chips;
};

/**
 * Applies active sidebar/tag filters and case-insensitive search across
 * title, content, and tags without mutating original note records.
 * Keeps pinned notes at the top of the filtered result set.
 */
export const filterAndSortNotes = (
  notes = [],
  activeFilter = { type: 'all' },
  searchQuery = ''
) => {
  const query = searchQuery.trim().toLowerCase();

  const matched = notes.filter((note) => {
    if (activeFilter.type === 'pinned' && !note.pinned) {
      return false;
    }

    if (activeFilter.type === 'tag' && activeFilter.value) {
      const target = activeFilter.value.toLowerCase();
      const hasTag = (note.tags || []).some((tag) => tag.toLowerCase() === target);
      if (!hasTag) {
        return false;
      }
    }

    if (!query) {
      return true;
    }

    const inTitle = (note.title || '').toLowerCase().includes(query);
    const inContent = (note.content || '').toLowerCase().includes(query);
    const inTags = (note.tags || []).some((tag) => tag.toLowerCase().includes(query));

    return inTitle || inContent || inTags;
  });

  return sortNotesByPinnedAndDate(matched);
};

/**
 * Adds a newly created note from Socket.IO NOTE_CREATED without creating duplicates
 * if the note already exists from the originating REST call.
 */
export const upsertCreatedNote = (prevNotes = [], incomingNote) => {
  if (!incomingNote || !incomingNote._id) {
    return prevNotes;
  }

  const exists = prevNotes.some((note) => note._id === incomingNote._id);
  if (exists) {
    return sortNotesByPinnedAndDate(
      prevNotes.map((note) => (note._id === incomingNote._id ? incomingNote : note))
    );
  }

  return sortNotesByPinnedAndDate([incomingNote, ...prevNotes]);
};

/**
 * Replaces a matching note from Socket.IO NOTE_UPDATED and reapplies pinned-first sorting.
 */
export const applyUpdatedNote = (prevNotes = [], updatedNote) => {
  if (!updatedNote || !updatedNote._id) {
    return prevNotes;
  }

  let matched = false;
  const next = prevNotes.map((note) => {
    if (note._id === updatedNote._id) {
      matched = true;
      return updatedNote;
    }
    return note;
  });

  return matched ? sortNotesByPinnedAndDate(next) : prevNotes;
};

/**
 * Extracts a deleted note ID from Socket.IO NOTE_DELETED payloads and removes it.
 */
export const extractDeletedNoteId = (payload) =>
  typeof payload === 'string' ? payload : payload?._id || payload?.id || '';

export const removeDeletedNote = (prevNotes = [], payload) => {
  const deletedId = extractDeletedNoteId(payload);
  if (!deletedId) {
    return prevNotes;
  }

  const next = prevNotes.filter((note) => note._id !== deletedId);
  return next.length === prevNotes.length ? prevNotes : next;
};
