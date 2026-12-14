const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io: createClient } = require('socket.io-client');

const { createServer } = require('../server');
const {
  NOTE_EVENTS,
  initSocket,
  emitNoteEvent,
  closeSocket,
} = require('../config/socket');

let httpServer;
let baseUrl;

const connectSocket = (extraHeaders = {}) =>
  new Promise((resolve, reject) => {
    const client = createClient(baseUrl, {
      transports: ['websocket'],
      extraHeaders,
      reconnection: false,
      timeout: 3000,
    });

    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });

describe('NoteNest Phase 3.1 Socket.IO Backend Tests', () => {
  before(async () => {
    httpServer = createServer();
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${httpServer.address().port}`;
  });

  after(async () => {
    await closeSocket();
  });

  it('accepts frontend CORS origin, handles connection and clean disconnection', async () => {
    const client = await connectSocket({ Origin: 'http://localhost:5173' });
    assert.equal(client.connected, true);
    assert.ok(client.id);

    const disconnected = new Promise((resolve) => {
      client.once('disconnect', (reason) => resolve(reason));
    });

    client.disconnect();
    const reason = await disconnected;
    assert.equal(client.connected, false);
    assert.ok(reason);
  });

  it('rejects disallowed origins via shared CORS policy', async () => {
    await assert.rejects(
      () => connectSocket({ Origin: 'http://unauthorized.example.com' }),
      (err) => Boolean(err)
    );
  });

  it('prevents duplicate Socket.IO initialization and duplicate event emissions', async () => {
    const firstIo = initSocket(httpServer);
    const secondIo = initSocket(httpServer);
    assert.strictEqual(firstIo, secondIo);

    const client = await connectSocket({ Origin: 'http://localhost:5173' });
    let receivedCount = 0;

    client.on(NOTE_EVENTS.CREATED, () => {
      receivedCount += 1;
    });

    const sampleNote = { _id: '507f1f77bcf86cd799439011', title: 'Single Emit Check' };
    emitNoteEvent(NOTE_EVENTS.CREATED, sampleNote);

    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(receivedCount, 1);

    client.disconnect();
  });

  it('emits NOTE_CREATED, NOTE_UPDATED, and NOTE_DELETED payloads to connected clients', async () => {
    const client = await connectSocket({ Origin: 'http://localhost:5173' });

    const createdPromise = new Promise((resolve) =>
      client.once(NOTE_EVENTS.CREATED, resolve)
    );
    const updatedPromise = new Promise((resolve) =>
      client.once(NOTE_EVENTS.UPDATED, resolve)
    );
    const deletedPromise = new Promise((resolve) =>
      client.once(NOTE_EVENTS.DELETED, resolve)
    );

    emitNoteEvent(NOTE_EVENTS.CREATED, { _id: 'note-1', title: 'First' });
    emitNoteEvent(NOTE_EVENTS.UPDATED, { _id: 'note-1', title: 'Updated', pinned: true });
    emitNoteEvent(NOTE_EVENTS.DELETED, { _id: 'note-1' });

    assert.deepEqual(await createdPromise, { _id: 'note-1', title: 'First' });
    assert.deepEqual(await updatedPromise, {
      _id: 'note-1',
      title: 'Updated',
      pinned: true,
    });
    assert.deepEqual(await deletedPromise, { _id: 'note-1' });

    assert.throws(() => emitNoteEvent('INVALID_EVENT', {}), /Unsupported/);
    client.disconnect();
  });

  it('does not broadcast any note events when REST validation fails', async () => {
    const client = await connectSocket({ Origin: 'http://localhost:5173' });
    const receivedEvents = [];

    for (const evt of Object.values(NOTE_EVENTS)) {
      client.on(evt, (payload) => receivedEvents.push({ evt, payload }));
    }

    const r1 = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(r1.status, 400);

    const r2 = await fetch(`${baseUrl}/api/notes/bad-id`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Invalid' }),
    });
    assert.equal(r2.status, 400);

    const r3 = await fetch(`${baseUrl}/api/notes/bad-id`, {
      method: 'DELETE',
    });
    assert.equal(r3.status, 400);

    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(receivedEvents, []);

    client.disconnect();
  });
});
