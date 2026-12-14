const mongoose = require('mongoose');

const DEFAULT_NOTE_COLOUR = '#FFFFFF';

/**
 * Schema representing a single note in NoteNest.
 * Automatic timestamps maintain createdAt and updatedAt fields.
 */
const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      validate: {
        validator: (value) => typeof value === 'string' && value.trim().length > 0,
        message: 'Title cannot be empty',
      },
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    content: {
      type: String,
      default: '',
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          validate: {
            validator: (tag) => typeof tag === 'string' && tag.trim().length > 0,
            message: 'Each tag must be a non-empty string',
          },
        },
      ],
      default: [],
    },
    colour: {
      type: String,
      trim: true,
      default: DEFAULT_NOTE_COLOUR,
      validate: {
        validator: (value) => typeof value === 'string' && value.trim().length > 0,
        message: 'Colour cannot be empty',
      },
    },
    pinned: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Index supports default retrieval order: pinned notes first, then newest first.
noteSchema.index({ pinned: -1, createdAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
