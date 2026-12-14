const { Server } = require('socket.io');
const { validateCorsOrigin } = require('./cors');

/**
 * Canonical real-time note event names broadcast after MongoDB mutations succeed.
 */
const NOTE_EVENTS = Object.freeze({
  CREATED: 'NOTE_CREATED',
  UPDATED: 'NOTE_UPDATED',
  DELETED: 'NOTE_DELETED',
});

let ioInstance = null;

/**
 * Attaches Socket.IO to the provided Express HTTP server and registers
 * connection/disconnection lifecycle handlers. Guarded so calling this
 * multiple times on the same server never attaches duplicate listeners.
 */
const initSocket = (httpServer) => {
  if (ioInstance && ioInstance.httpServer === httpServer) {
    return ioInstance;
  }

  const io = new Server(httpServer, {
    cors: {
      origin: validateCorsOrigin,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    console.log(`Socket.IO client connected: ${socket.id}`);

    socket.on('disconnect', (reason) => {
      console.log(`Socket.IO client disconnected: ${socket.id} (${reason})`);
    });

    socket.on('error', (error) => {
      console.error(`Socket.IO client error (${socket.id}): ${error.message}`);
    });
  });

  httpServer.once('close', () => {
    if (ioInstance === io) {
      ioInstance = null;
    }
  });

  ioInstance = io;
  return ioInstance;
};

/**
 * Returns the active Socket.IO server instance, or null when uninitialized.
 */
const getIO = () => ioInstance;

/**
 * Broadcasts a note lifecycle event to all connected clients.
 * Must only be invoked after a MongoDB write/delete has succeeded.
 */
const emitNoteEvent = (eventName, payload) => {
  if (!ioInstance) {
    return false;
  }

  if (!Object.values(NOTE_EVENTS).includes(eventName)) {
    throw new Error(`Unsupported Socket.IO note event: ${eventName}`);
  }

  ioInstance.emit(eventName, payload);
  return true;
};

/**
 * Closes all active Socket.IO connections and clears the singleton reference.
 */
const closeSocket = async () => {
  if (!ioInstance) {
    return;
  }

  const currentIo = ioInstance;
  ioInstance = null;

  await new Promise((resolve) => {
    currentIo.close(() => resolve());
  });
};

module.exports = {
  NOTE_EVENTS,
  initSocket,
  getIO,
  emitNoteEvent,
  closeSocket,
};
