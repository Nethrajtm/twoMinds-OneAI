const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { io: createClient } = require('socket.io-client');

const { configureTestDatabaseEnv, clearTestDatabase } = require('./testDb');

configureTestDatabaseEnv('notenest_api_test');
process.env.PORT = '0';

const { startServer } = require('../server');
const { disconnectDatabase } = require('../config/database');
const { NOTE_EVENTS, closeSocket } = require('../config/socket');
const Note = require('../models/Note');

let server;
let baseUrl;
let socketClient;

const waitForSocketEvent = (eventName, timeoutMs = 2500) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socketClient.off(eventName, handler);
      reject(new Error(`Timed out waiting for Socket.IO event ${eventName}`));
    }, timeoutMs);

    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socketClient.once(eventName, handler);
  });

describe('NoteNest Backend Supertest, Validation, Concurrency & Socket.IO Suite', () => {
  before(async () => {
    server = await startServer();
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    await clearTestDatabase();

    socketClient = await new Promise((resolve, reject) => {
      const client = createClient(baseUrl, {
        transports: ['websocket'],
        extraHeaders: { Origin: 'http://localhost:5173' },
        reconnection: false,
      });
      client.once('connect', () => resolve(client));
      client.once('connect_error', reject);
    });
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  after(async () => {
    try {
      if (socketClient) socketClient.disconnect();
      await clearTestDatabase();
    } finally {
      await closeSocket();
      await disconnectDatabase();
    }
  });

  it('A1: Server health endpoint, security headers, CORS, and 404 handling work properly', async () => {
    const health = await request(server).get('/api/health').expect(200);
    assert.deepEqual(health.body, {
      success: true,
      message: 'NoteNest API is running',
    });
    assert.equal(health.headers['x-powered-by'], undefined);
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'DENY');

    const corsAllowed = await request(server)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    assert.equal(corsAllowed.headers['access-control-allow-origin'], 'http://localhost:5173');

    await request(server)
      .get('/api/health')
      .set('Origin', 'http://evil.example.com')
      .expect(403);

    const notFound = await request(server).get('/api/does-not-exist').expect(404);
    assert.equal(notFound.body.success, false);
    assert.match(notFound.body.message, /Route not found/i);

    const badJson = await request(server)
      .post('/api/notes')
      .set('Content-Type', 'application/json')
      .send('{broken-json')
      .expect(400);
    assert.equal(badJson.body.success, false);
    assert.match(badJson.body.message, /Invalid JSON payload/i);
  });

  it('B1: POST /api/notes creates valid note, strips unexpected fields, defaults missing content/tags, and broadcasts NOTE_CREATED', async () => {
    const eventPromise = waitForSocketEvent(NOTE_EVENTS.CREATED);

    const res = await request(server)
      .post('/api/notes')
      .send({
        title: '  Daily Routine  ',
        tags: ['Personal', 'personal', 'Routine'],
        colour: '#FFF2CC',
        pinned: false,
        unexpectedField: 'should-be-stripped',
        _id: '000000000000000000000000',
      })
      .expect(201);

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.title, 'Daily Routine');
    assert.equal(res.body.data.content, '');
    assert.deepEqual(res.body.data.tags, ['Personal', 'Routine']);
    assert.equal(res.body.data.colour, '#FFF2CC');
    assert.equal(res.body.data.pinned, false);
    assert.equal(res.body.data.unexpectedField, undefined);
    assert.notEqual(res.body.data._id, '000000000000000000000000');

    const broadcast = await eventPromise;
    assert.equal(broadcast._id, res.body.data._id);

    const dbDoc = await Note.findById(res.body.data._id).lean();
    assert.ok(dbDoc);
    assert.equal(dbDoc.unexpectedField, undefined);
  });

  it('B2: POST /api/notes rejects missing/empty/whitespace titles, invalid types, invalid colours, invalid tags without broadcasting', async () => {
    const received = [];
    const listener = (d) => received.push(d);
    socketClient.on(NOTE_EVENTS.CREATED, listener);

    try {
      const badPayloads = [
        {},
        { content: 'Missing title' },
        { title: '' },
        { title: '    ' },
        { title: 12345 },
        { title: 'A'.repeat(201) },
        { title: 'Ok', content: { nested: true } },
        { title: 'Ok', tags: 'not-an-array' },
        { title: 'Ok', tags: [''] },
        { title: 'Ok', tags: [42] },
        { title: 'Ok', colour: '' },
        { title: 'Ok', colour: '#GGGGGG' },
        { title: 'Ok', colour: '<script>alert(1)</script>' },
        { title: 'Ok', colour: 999 },
        { title: 'Ok', pinned: 'true' },
      ];

      for (const payload of badPayloads) {
        const res = await request(server).post('/api/notes').send(payload).expect(400);
        assert.equal(res.body.success, false);
        assert.ok(res.body.message);
      }

      await new Promise((r) => setTimeout(r, 80));
      assert.equal(received.length, 0);
    } finally {
      socketClient.off(NOTE_EVENTS.CREATED, listener);
    }
  });

  it('B3: GET /api/notes handles empty DB, multiple notes sorted pinned-first, and GET /:id emits no socket event', async () => {
    const emptyRes = await request(server).get('/api/notes').expect(200);
    assert.deepEqual(emptyRes.body, { success: true, count: 0, data: [] });

    const older = await request(server)
      .post('/api/notes')
      .send({ title: 'Older Pinned', pinned: true })
      .expect(201);
    await new Promise((r) => setTimeout(r, 20));
    const newer = await request(server)
      .post('/api/notes')
      .send({ title: 'Newer Unpinned', pinned: false })
      .expect(201);

    const listRes = await request(server).get('/api/notes').expect(200);
    assert.equal(listRes.body.count, 2);
    assert.deepEqual(
      listRes.body.data.map((n) => n._id),
      [older.body.data._id, newer.body.data._id]
    );

    const emittedOnGet = [];
    const listener = (p) => emittedOnGet.push(p);
    socketClient.on(NOTE_EVENTS.UPDATED, listener);

    try {
      const single = await request(server)
        .get(`/api/notes/${older.body.data._id}`)
        .expect(200);
      assert.equal(single.body.data.title, 'Older Pinned');

      await new Promise((r) => setTimeout(r, 80));
      assert.equal(emittedOnGet.length, 0, 'GET /:id must never broadcast NOTE_UPDATED');
    } finally {
      socketClient.off(NOTE_EVENTS.UPDATED, listener);
    }
  });

  it('B4: PUT /api/notes/:id handles partial updates, validation, 404, 409 concurrent conflict, and NOTE_UPDATED broadcast', async () => {
    const created = await request(server)
      .post('/api/notes')
      .send({ title: 'Initial', content: 'Body', tags: ['Work'], colour: '#FFFFFF', pinned: false })
      .expect(201);
    const id = created.body.data._id;
    const staleUpdatedAt = created.body.data.updatedAt;

    // Partial update of colour + pinned with matching expectedUpdatedAt succeeds.
    await new Promise((r) => setTimeout(r, 15));
    const evtPromise = waitForSocketEvent(NOTE_EVENTS.UPDATED);
    const updated1 = await request(server)
      .put(`/api/notes/${id}`)
      .send({ colour: '#E6F0EA', pinned: true, expectedUpdatedAt: staleUpdatedAt })
      .expect(200);
    assert.equal(updated1.body.data.colour, '#E6F0EA');
    assert.equal(updated1.body.data.pinned, true);
    assert.equal(updated1.body.data.title, 'Initial');
    assert.equal((await evtPromise)._id, id);

    // Stale expectedUpdatedAt returns 409 Conflict with latestNote and does NOT broadcast.
    const conflictEvents = [];
    const listener = (p) => conflictEvents.push(p);
    socketClient.on(NOTE_EVENTS.UPDATED, listener);
    try {
      const conflictRes = await request(server)
        .put(`/api/notes/${id}`)
        .send({ title: 'Stale Overwrite', expectedUpdatedAt: staleUpdatedAt })
        .expect(409);
      assert.equal(conflictRes.body.success, false);
      assert.equal(conflictRes.body.latestNote.colour, '#E6F0EA');

      await new Promise((r) => setTimeout(r, 60));
      assert.equal(conflictEvents.length, 0);
    } finally {
      socketClient.off(NOTE_EVENTS.UPDATED, listener);
    }

    // Invalid IDs, empty updates, invalid fields, and nonexistent IDs
    await request(server).put('/api/notes/bad-id').send({ title: 'X' }).expect(400);
    await request(server).put(`/api/notes/${id}`).send({}).expect(400);
    await request(server).put(`/api/notes/${id}`).send({ title: '   ' }).expect(400);
    await request(server).put(`/api/notes/${id}`).send({ colour: '#12' }).expect(400);

    const missingId = new mongoose.Types.ObjectId().toString();
    await request(server).put(`/api/notes/${missingId}`).send({ title: 'Missing' }).expect(404);
  });

  it('B5: DELETE /api/notes/:id deletes once, broadcasts NOTE_DELETED, and returns 404 on retry', async () => {
    const created = await request(server)
      .post('/api/notes')
      .send({ title: 'To Delete' })
      .expect(201);
    const id = created.body.data._id;

    const delEvent = waitForSocketEvent(NOTE_EVENTS.DELETED);
    const del1 = await request(server).delete(`/api/notes/${id}`).expect(200);
    assert.equal(del1.body.success, true);
    assert.equal((await delEvent)._id, id);

    await request(server).delete(`/api/notes/${id}`).expect(404);
    await request(server).delete('/api/notes/invalid-id').expect(400);
  });

  it('C1: Error middleware handles database failures safely and hides stack traces in production', async () => {
    const prevEnv = process.env.NODE_ENV;
    const origFind = Note.find;
    const origCreate = Note.create;
    const origUpdate = Note.findByIdAndUpdate;
    const origDelete = Note.findByIdAndDelete;

    process.env.NODE_ENV = 'production';
    Note.find = () => ({
      sort: async () => {
        throw new Error('Simulated sensitive Mongo connection detail');
      },
    });
    Note.create = async () => {
      throw new Error('Simulated DB write failure');
    };
    Note.findByIdAndUpdate = async () => {
      throw new Error('Simulated DB update failure');
    };
    Note.findByIdAndDelete = async () => {
      throw new Error('Simulated DB delete failure');
    };

    try {
      const validId = new mongoose.Types.ObjectId().toString();

      for (const reqPromise of [
        request(server).get('/api/notes'),
        request(server).post('/api/notes').send({ title: 'Valid' }),
        request(server).put(`/api/notes/${validId}`).send({ title: 'Valid' }),
        request(server).delete(`/api/notes/${validId}`),
      ]) {
        const res = await reqPromise.expect(500);
        assert.equal(res.body.success, false);
        assert.equal(res.body.message, 'Internal Server Error');
        assert.equal(res.body.stack, undefined);
      }

      // Server remains alive after DB failures
      await request(server).get('/api/health').expect(200);
    } finally {
      Note.find = origFind;
      Note.create = origCreate;
      Note.findByIdAndUpdate = origUpdate;
      Note.findByIdAndDelete = origDelete;
      process.env.NODE_ENV = prevEnv;
    }
  });
});
