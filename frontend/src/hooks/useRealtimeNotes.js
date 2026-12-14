import { useEffect, useRef, useState } from 'react';
import { createNoteSocket, NOTE_EVENTS } from '../services/socketService';

/**
 * Subscribes the React workspace to live Socket.IO note events, tracks
 * connection/reconnection state, and tears down every listener on unmount
 * so StrictMode double-mounts or re-renders never leak duplicate handlers.
 */
export const useRealtimeNotes = ({
  onNoteCreated,
  onNoteUpdated,
  onNoteDeleted,
  onReconnectSync,
}) => {
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [socketError, setSocketError] = useState('');

  // Store latest callbacks in refs so the socket subscription effect stays stable
  // and never tears down/reconnects when parent state updates.
  const handlersRef = useRef({
    onNoteCreated,
    onNoteUpdated,
    onNoteDeleted,
    onReconnectSync,
  });

  useEffect(() => {
    handlersRef.current = {
      onNoteCreated,
      onNoteUpdated,
      onNoteDeleted,
      onReconnectSync,
    };
  }, [onNoteCreated, onNoteUpdated, onNoteDeleted, onReconnectSync]);

  useEffect(() => {
    const socket = createNoteSocket();
    let lostConnection = false;
    let unmounting = false;

    const handleConnect = () => {
      setSocketStatus('connected');
      setSocketError('');

      if (lostConnection) {
        lostConnection = false;
        handlersRef.current.onReconnectSync?.();
      }
    };

    const handleConnectError = (error) => {
      lostConnection = true;
      setSocketStatus('error');
      const detail = error?.message ? ` (${error.message})` : '';
      setSocketError(`Real-time sync connection failed${detail}. Retrying...`);
    };

    const handleDisconnect = (reason) => {
      if (unmounting) return;
      if (reason !== 'io client disconnect') {
        lostConnection = true;
      }
      setSocketStatus('disconnected');
    };

    const handleReconnectAttempt = () => {
      if (unmounting) return;
      setSocketStatus('reconnecting');
    };

    const handleCreated = (note) => {
      handlersRef.current.onNoteCreated?.(note);
    };

    const handleUpdated = (note) => {
      handlersRef.current.onNoteUpdated?.(note);
    };

    const handleDeleted = (payload) => {
      handlersRef.current.onNoteDeleted?.(payload);
    };

    socket.on('connect', handleConnect);
    socket.on('connect_error', handleConnectError);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on(NOTE_EVENTS.CREATED, handleCreated);
    socket.on(NOTE_EVENTS.UPDATED, handleUpdated);
    socket.on(NOTE_EVENTS.DELETED, handleDeleted);

    socket.connect();

    return () => {
      unmounting = true;
      socket.off('connect', handleConnect);
      socket.off('connect_error', handleConnectError);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off(NOTE_EVENTS.CREATED, handleCreated);
      socket.off(NOTE_EVENTS.UPDATED, handleUpdated);
      socket.off(NOTE_EVENTS.DELETED, handleDeleted);
      socket.disconnect();
    };
  }, []);

  return { socketStatus, socketError };
};
