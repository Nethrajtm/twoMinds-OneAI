const mongoose = require('mongoose');
const Note = require('../models/Note');
const { AppError } = require('../middleware/errorMiddleware');
const { NOTE_EVENTS, emitNoteEvent } = require('../config/socket');

const UPDATABLE_FIELDS = ['title', 'content', 'tags', 'colour', 'pinned'];
const HEX_COLOUR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const NAMED_COLOUR_REGEX = /^[a-zA-Z]{3,20}$/;
const MAX_TAGS_PER_NOTE = 20;
const MAX_TAG_LENGTH = 50;

/**
 * Wraps async controller handlers so rejected promises always flow
 * directly to the centralized Express error handler.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 */
const validateNoteId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid note ID: ${id}`, 400);
  }
};

/**
 * Validates whether a colour value is a valid hex code or alphabetic CSS colour name.
 */
const isValidColour = (value) =>
  HEX_COLOUR_REGEX.test(value) || NAMED_COLOUR_REGEX.test(value);

/**
 * Validates, trims, and case-insensitively deduplicates an array of string tags.
 */
const validateAndNormalizeTags = (tags) => {
  if (!Array.isArray(tags)) {
    throw new AppError('Tags must be an array of non-empty strings', 400);
  }

  if (tags.length > MAX_TAGS_PER_NOTE) {
    throw new AppError(`A note cannot have more than ${MAX_TAGS_PER_NOTE} tags`, 400);
  }

  const seen = new Set();
  const normalized = [];

  for (const tag of tags) {
    if (typeof tag !== 'string' || tag.trim().length === 0) {
      throw new AppError('Each tag must be a non-empty string', 400);
    }
    const trimmed = tag.trim();
    if (trimmed.length > MAX_TAG_LENGTH) {
      throw new AppError(`Each tag cannot exceed ${MAX_TAG_LENGTH} characters`, 400);
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      normalized.push(trimmed);
    }
  }

  return normalized;
};

const FIELD_VALIDATORS = {
  title: (value) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new AppError(
        'Title must be a non-empty string and cannot contain only spaces',
        400
      );
    }
    const trimmed = value.trim();
    if (trimmed.length > 200) {
      throw new AppError('Title cannot exceed 200 characters', 400);
    }
    return trimmed;
  },
  content: (value) => {
    if (typeof value !== 'string') {
      throw new AppError('Content must be a string', 400);
    }
    return value;
  },
  tags: (value) => validateAndNormalizeTags(value),
  colour: (value) => {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new AppError('Colour must be a non-empty string', 400);
    }
    const trimmed = value.trim();
    if (!isValidColour(trimmed)) {
      throw new AppError(
        'Colour must be a valid hex code (e.g., #FFF2CC) or colour name',
        400
      );
    }
    return trimmed;
  },
  pinned: (value) => {
    if (typeof value !== 'boolean') {
      throw new AppError('Pinned must be a boolean', 400);
    }
    return value;
  },
};

/**
 * Extracts and validates allowed note fields from a request payload.
 */
const parseNotePayload = (payload, { requireTitle = false } = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Request body must be a JSON object', 400);
  }

  if (
    requireTitle &&
    (!Object.prototype.hasOwnProperty.call(payload, 'title') || payload.title === undefined)
  ) {
    throw new AppError('Title is required', 400);
  }

  const sanitized = {};

  for (const field of UPDATABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(payload, field) && payload[field] !== undefined) {
      sanitized[field] = FIELD_VALIDATORS[field](payload[field]);
    }
  }

  if (!requireTitle && Object.keys(sanitized).length === 0) {
    throw new AppError(
      'Provide at least one valid field to update (title, content, tags, colour, pinned)',
      400
    );
  }

  return sanitized;
};

/**
 * @desc    Retrieve all notes (pinned first, then most recently created)
 * @route   GET /api/notes
 */
const getNotes = asyncHandler(async (req, res) => {
  const notes = await Note.find().sort({ pinned: -1, createdAt: -1 });

  res.status(200).json({
    success: true,
    count: notes.length,
    data: notes,
  });
});

/**
 * @desc    Retrieve a single note by ID
 * @route   GET /api/notes/:id
 */
const getNoteById = asyncHandler(async (req, res) => {
  validateNoteId(req.params.id);

  const note = await Note.findById(req.params.id);

  if (!note) {
    throw new AppError('Note not found', 404);
  }

  res.status(200).json({
    success: true,
    data: note,
  });
});

/**
 * @desc    Create and save a new note
 * @route   POST /api/notes
 */
const createNote = asyncHandler(async (req, res) => {
  const noteData = parseNotePayload(req.body, { requireTitle: true });
  const note = await Note.create(noteData);

  // Broadcast only after MongoDB save succeeds.
  emitNoteEvent(NOTE_EVENTS.CREATED, note);

  res.status(201).json({
    success: true,
    data: note,
  });
});

/**
 * @desc    Update an existing note by ID (with optional optimistic concurrency check)
 * @route   PUT /api/notes/:id
 */
const updateNote = asyncHandler(async (req, res) => {
  validateNoteId(req.params.id);
  const updates = parseNotePayload(req.body, { requireTitle: false });

  const expectedUpdatedAtRaw = req.body?.expectedUpdatedAt;
  if (expectedUpdatedAtRaw !== undefined && expectedUpdatedAtRaw !== null) {
    const expectedTimestamp = new Date(expectedUpdatedAtRaw).getTime();
    if (Number.isNaN(expectedTimestamp)) {
      throw new AppError('Invalid expectedUpdatedAt timestamp', 400);
    }

    const existing = await Note.findById(req.params.id);
    if (!existing) {
      throw new AppError('Note not found', 404);
    }

    const currentTimestamp = new Date(existing.updatedAt).getTime();
    if (currentTimestamp !== expectedTimestamp) {
      return res.status(409).json({
        success: false,
        message:
          'This note was updated elsewhere while you were editing. Reload the latest version or overwrite with your changes.',
        latestNote: existing,
      });
    }
  }

  const note = await Note.findByIdAndUpdate(req.params.id, updates, {
    returnDocument: 'after',
    runValidators: true,
  });

  if (!note) {
    throw new AppError('Note not found', 404);
  }

  // Broadcast only after MongoDB update succeeds.
  emitNoteEvent(NOTE_EVENTS.UPDATED, note);

  return res.status(200).json({
    success: true,
    data: note,
  });
});

/**
 * @desc    Delete a note by ID
 * @route   DELETE /api/notes/:id
 */
const deleteNote = asyncHandler(async (req, res) => {
  validateNoteId(req.params.id);

  const note = await Note.findByIdAndDelete(req.params.id);

  if (!note) {
    throw new AppError('Note not found or already deleted', 404);
  }

  // Broadcast deleted note ID only after MongoDB deletion succeeds.
  emitNoteEvent(NOTE_EVENTS.DELETED, { _id: note._id.toString() });

  res.status(200).json({
    success: true,
    message: 'Note deleted successfully',
  });
});

module.exports = {
  getNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
};
