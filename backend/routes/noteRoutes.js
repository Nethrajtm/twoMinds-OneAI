const express = require('express');
const {
  getNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
} = require('../controllers/noteController');

const router = express.Router();

// Collection routes for listing and creating notes
router.route('/').get(getNotes).post(createNote);

// Resource routes for retrieving, updating, and deleting an individual note
router.route('/:id').get(getNoteById).put(updateNote).delete(deleteNote);

module.exports = router;
