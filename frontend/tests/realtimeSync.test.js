import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { io as createClient } from 'socket.io-client';
import {
  applyUpdatedNote,
  removeDeletedNote,
  upsertCreatedNote,
} from '../src/utils/noteFilters.js';

const require = createRequire(import.meta.url);
const { createServer } = require('../../backend/server.js');
const {
  NOTE_EVENTS,
  emitNoteEvent,
  closeSocket,
} = require('../../backend/config/socket.js');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connectFrontendClient = (url) =>
  new Promise((resolve, reject) => {
    const client = createClient(url, {
      transports: ['websocket'],
      extraHeaders: { Origin: 'http://localhost:5173' },
      reconnection: true,
      reconnectionDelay: 100,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });

describe('NoteNest Phase 3.2 Live Frontend Synchronization', () => {
  let httpServer;
  let serverUrl;

  before(async () => {
    httpServer = createServer();
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    serverUrl = `http://127.0.0.1:${httpServer.address().port}`;
  });

  after(async () => {
    await closeSocket();
    if (httpServer.listening) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
  });

  it('reconciles NOTE_CREATED, NOTE_UPDATED, and NOTE_DELETED without duplicates', () => {
    const noteA = {
      _id: 'a1',
      title: 'First Note',
      content: 'Body',
      tags: ['Personal'],
      colour: '#FFFFFF',
      pinned: false,
      createdAt: '2026-12-10T10:00:00.000Z',
    };
    const noteB = {
      _id: 'b2',
      title: 'Second Note',
      content: 'Body',
      tags: ['Work'],
      colour: '#FFF2CC',
      pinned: false,
      createdAt: '2026-12-11T10:00:00.000Z',
    };

    // Tab A already inserted noteA from REST response; receiving NOTE_CREATED must not duplicate.
    let state = upsertCreatedNote([noteB, noteA], noteA);
    assert.equal(state.length, 2);
    assert.deepEqual(state.map((n) => n._id), ['b2', 'a1']);

    // Tab B did not have noteA yet; receiving NOTE_CREATED adds it cleanly.
    const tabBState = upsertCreatedNote([noteB], noteA);
    assert.equal(tabBState.length, 2);

    // Pinning older noteA via NOTE_UPDATED moves it to the top.
    state = applyUpdatedNote(state, { ...noteA, pinned: true, title: 'Pinned First' });
    assert.deepEqual(state.map((n) => n._id), ['a1', 'b2']);
    assert.equal(state[0].title, 'Pinned First');

    // NOTE_DELETED removes the matching note and preserves reference when already deleted.
    state = removeDeletedNote(state, { _id: 'a1' });
    assert.deepEqual(state.map((n) => n._id), ['b2']);
    const unchanged = removeDeletedNote(state, { _id: 'a1' });
    assert.strictEqual(unchanged, state);
  });

  it('synchronizes NOTE_CREATED, NOTE_UPDATED, and NOTE_DELETED across two connected clients and cleans up listeners', async () => {
    const tabA = await connectFrontendClient(serverUrl);
    const tabB = await connectFrontendClient(serverUrl);

    let tabANotes = [];
    let tabBNotes = [];

    const registerListeners = (socket, getNotes, setNotes) => {
      const onCreated = (note) => setNotes(upsertCreatedNote(getNotes(), note));
      const onUpdated = (note) => setNotes(applyUpdatedNote(getNotes(), note));
      const onDeleted = (payload) => setNotes(removeDeletedNote(getNotes(), payload));

      socket.on(NOTE_EVENTS.CREATED, onCreated);
      socket.on(NOTE_EVENTS.UPDATED, onUpdated);
      socket.on(NOTE_EVENTS.DELETED, onDeleted);

      return () => {
        socket.off(NOTE_EVENTS.CREATED, onCreated);
        socket.off(NOTE_EVENTS.UPDATED, onUpdated);
        socket.off(NOTE_EVENTS.DELETED, onDeleted);
      };
    };

    const cleanupA = registerListeners(tabA, () => tabANotes, (next) => {
      tabANotes = next;
    });
    const cleanupB = registerListeners(tabB, () => tabBNotes, (next) => {
      tabBNotes = next;
    });

    const older = {
      _id: 'note-older',
      title: 'Older Note',
      content: 'Initial',
      tags: ['College'],
      colour: '#FFFFFF',
      pinned: false,
      createdAt: '2026-12-10T09:00:00.000Z',
    };
    const newer = {
      _id: 'note-newer',
      title: 'Newer Note',
      content: 'Second',
      tags: ['Work'],
      colour: '#FFF2CC',
      pinned: false,
      createdAt: '2026-12-11T09:00:00.000Z',
    };

    // Simulate Tab A already adding `older` from its HTTP POST response before broadcast arrives.
    tabANotes = upsertCreatedNote(tabANotes, older);
    emitNoteEvent(NOTE_EVENTS.CREATED, older);
    emitNoteEvent(NOTE_EVENTS.CREATED, newer);
    await wait(80);

    // Simulate Tab A HTTP POST resolving AFTER WebSocket NOTE_CREATED already delivered `newer`.
    tabANotes = upsertCreatedNote(tabANotes, newer);

    assert.deepEqual(tabANotes.map((n) => n._id), ['note-newer', 'note-older']);
    assert.deepEqual(tabBNotes.map((n) => n._id), ['note-newer', 'note-older']);

    // TEST 2 & TEST 4: Update & pin `older` -> both tabs update details and place it at index 0.
    emitNoteEvent(NOTE_EVENTS.UPDATED, { ...older, title: 'Older Updated & Pinned', pinned: true });
    await wait(80);

    assert.deepEqual(tabANotes.map((n) => n._id), ['note-older', 'note-newer']);
    assert.deepEqual(tabBNotes.map((n) => n._id), ['note-older', 'note-newer']);
    assert.equal(tabBNotes[0].title, 'Older Updated & Pinned');

    // TEST 5: Multiple concurrent/sequential ops across both tabs remain synchronized.
    const third = {
      _id: 'note-third',
      title: 'Tab B Created Note',
      content: 'From Tab B',
      tags: ['Ideas'],
      colour: '#E6F0EA',
      pinned: false,
      createdAt: '2026-12-11T11:00:00.000Z',
    };
    tabBNotes = upsertCreatedNote(tabBNotes, third);
    emitNoteEvent(NOTE_EVENTS.CREATED, third);
    emitNoteEvent(NOTE_EVENTS.UPDATED, { ...newer, content: 'Updated from Tab A' });
    await wait(80);
    assert.deepEqual(tabANotes.map((n) => n._id), ['note-older', 'note-third', 'note-newer']);
    assert.deepEqual(tabBNotes.map((n) => n._id), ['note-older', 'note-third', 'note-newer']);
    assert.equal(tabBNotes[2].content, 'Updated from Tab A');

    // TEST 3: Delete `older` -> both tabs remove it and counts drop to 2.
    emitNoteEvent(NOTE_EVENTS.DELETED, { _id: 'note-older' });
    await wait(80);

    assert.deepEqual(tabANotes.map((n) => n._id), ['note-third', 'note-newer']);
    assert.deepEqual(tabBNotes.map((n) => n._id), ['note-third', 'note-newer']);

    // Verify listener cleanup removes all handlers.
    cleanupA();
    cleanupB();
    assert.equal(tabA.listeners(NOTE_EVENTS.CREATED).length, 0);
    assert.equal(tabB.listeners(NOTE_EVENTS.UPDATED).length, 0);

    tabA.disconnect();
    tabB.disconnect();
  });
});

describe('NoteNest Phase 3.2 Connection Error & Reconnection', () => {
  it('handles connection error and automatic reconnection cleanly', async () => {
    const unreachableUrl = 'http://127.0.0.1:1';
    const errorClient = createClient(unreachableUrl, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 500,
    });

    const connectErr = await new Promise((resolve) => {
      errorClient.once('connect_error', resolve);
    });
    assert.ok(connectErr);
    errorClient.close();

    // Test reconnection on a dedicated port when server restarts.
    const restartable = createServer();
    await new Promise((resolve) => restartable.listen(0, '127.0.0.1', resolve));
    const port = restartable.address().port;
    const url = `http://127.0.0.1:${port}`;

    const client = createClient(url, {
      transports: ['websocket'],
      extraHeaders: { Origin: 'http://localhost:5173' },
      reconnection: true,
      reconnectionDelay: 100,
    });

    try {
      await new Promise((resolve) => client.once('connect', resolve));
      assert.equal(client.connected, true);

      const disconnected = new Promise((resolve) => client.once('disconnect', resolve));
      await closeSocket();
      if (restartable.listening) {
        await new Promise((resolve) => restartable.close(resolve));
      }
      await disconnected;

      const reconnected = new Promise((resolve) => client.once('connect', resolve));
      const restarted = createServer();
      await new Promise((resolve) => restarted.listen(port, '127.0.0.1', resolve));
      await reconnected;
      assert.equal(client.connected, true);
    } finally {
      client.close();
      await closeSocket();
    }
  });
});
