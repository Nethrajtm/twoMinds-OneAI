import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFilterTagChips,
  computeCollectionCounts,
  extractTagsWithCounts,
  filterAndSortNotes,
} from '../src/utils/noteFilters.js';

const freezeNotes = (items) => Object.freeze(items.map((item) => Object.freeze({
  ...item,
  tags: Object.freeze([...(item.tags || [])]),
})));

const SAMPLE_NOTES = freezeNotes([
  {
    _id: '1',
    title: 'Database Systems Assignment',
    content: 'Complete ER diagram and normalization sheet.',
    tags: ['College', 'Important'],
    colour: '#FFF2CC',
    pinned: false,
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    _id: '2',
    title: 'Semester Project Ideas',
    content: 'NoteNest assignment tracker extension.',
    tags: ['College', 'Ideas'],
    colour: '#E6F0EA',
    pinned: true,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    _id: '3',
    title: 'Weekly Team Sync',
    content: 'Review sprint assignment and release checklist.',
    tags: ['Work'],
    colour: '#E8F0F8',
    pinned: false,
    createdAt: '2026-12-11T10:00:00.000Z',
  },
  {
    _id: '4',
    title: 'Morning Stretch',
    content: '20 minutes mobility and hydration.',
    tags: ['Personal', 'Routine'],
    colour: '#FFFFFF',
    pinned: false,
    createdAt: '2026-12-09T10:00:00.000Z',
  },
]);

describe('NoteNest Phase 2.3 Search & Tag Filtering', () => {
  it('searches case-insensitively across title, content, and tags', () => {
    const byTitle = filterAndSortNotes(SAMPLE_NOTES, { type: 'all' }, 'DATABASE');
    assert.deepEqual(byTitle.map((n) => n._id), ['1']);

    const byContent = filterAndSortNotes(SAMPLE_NOTES, { type: 'all' }, 'hydration');
    assert.deepEqual(byContent.map((n) => n._id), ['4']);

    const byTag = filterAndSortNotes(SAMPLE_NOTES, { type: 'all' }, 'routine');
    assert.deepEqual(byTag.map((n) => n._id), ['4']);
  });

  it('filters by selected tag and highlights/counts tags accurately', () => {
    const collegeOnly = filterAndSortNotes(SAMPLE_NOTES, { type: 'tag', value: 'college' }, '');
    assert.deepEqual(collegeOnly.map((n) => n._id), ['2', '1']);

    const counts = computeCollectionCounts(SAMPLE_NOTES);
    assert.deepEqual(counts, { personal: 1, college: 2, work: 1 });

    const tags = extractTagsWithCounts(SAMPLE_NOTES);
    assert.ok(tags.some((t) => t.name === 'Routine' && t.count === 1));

    const chips = buildFilterTagChips(SAMPLE_NOTES);
    assert.ok(chips.some((c) => c.name === 'Ideas' && c.count === 1));
    assert.ok(chips.some((c) => c.name === 'Important' && c.count === 1));
  });

  it('combines search query and tag filter (Search: Assignment + Tag: College)', () => {
    const combined = filterAndSortNotes(
      SAMPLE_NOTES,
      { type: 'tag', value: 'College' },
      'Assignment'
    );
    // Note 3 has "assignment" in content but is tagged Work, so it must be excluded.
    // Note 2 is pinned and has "assignment" in content + tag College, so it stays first!
    assert.deepEqual(combined.map((n) => n._id), ['2', '1']);
  });

  it('keeps pinned notes first across all filtered views', () => {
    const allSorted = filterAndSortNotes(SAMPLE_NOTES, { type: 'all' }, '');
    assert.equal(allSorted[0]._id, '2');
    assert.equal(allSorted[0].pinned, true);

    const searchAssignment = filterAndSortNotes(SAMPLE_NOTES, { type: 'all' }, 'assignment');
    assert.deepEqual(searchAssignment.map((n) => n._id), ['2', '3', '1']);
  });

  it('returns empty array when no notes match and never mutates original records', () => {
    const empty = filterAndSortNotes(SAMPLE_NOTES, { type: 'tag', value: 'College' }, 'nonexistent');
    assert.deepEqual(empty, []);
    assert.equal(SAMPLE_NOTES.length, 4);
  });
});
