import { io } from 'socket.io-client';
import { API_BASE_URL } from './noteService';

/**
 * Socket.IO server origin derived from VITE_SOCKET_URL or API_BASE_URL root
 * (stripping '/api' so Socket.IO connects to the default '/' namespace).
 */
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || API_BASE_URL.replace(/\/api\/?$/, '');

export const NOTE_EVENTS = Object.freeze({
  CREATED: 'NOTE_CREATED',
  UPDATED: 'NOTE_UPDATED',
  DELETED: 'NOTE_DELETED',
});

/**
 * Creates a configured Socket.IO client instance with autoConnect disabled
 * so listeners can be attached before initiating the handshake.
 */
export const createNoteSocket = () =>
  io(SOCKET_URL, {
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
