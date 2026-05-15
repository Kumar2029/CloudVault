import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

const RealtimeContext = createContext(null);
export const useRealtime = () => useContext(RealtimeContext);

export function RealtimeProvider({ children }) {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const socket = io(window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    // Global event handlers
    socket.on('file:uploaded', (data) => toast.success(`New file: ${data.filename || 'uploaded'}`));
    socket.on('upload:complete', (data) => toast.success('Upload complete'));
    socket.on('file:shared', (data) => toast('File shared', { icon: '🔗' }));

    socketRef.current = socket;
    return () => { socket.disconnect(); socketRef.current = null; };
  }, []);

  const subscribe = useCallback((event, handler) => {
    socketRef.current?.on(event, handler);
    return () => socketRef.current?.off(event, handler);
  }, []);

  const joinWorkspace = useCallback((workspaceId) => {
    socketRef.current?.emit('join:workspace', workspaceId);
  }, []);

  const leaveWorkspace = useCallback((workspaceId) => {
    socketRef.current?.emit('leave:workspace', workspaceId);
  }, []);

  return (
    <RealtimeContext.Provider value={{ connected, subscribe, joinWorkspace, leaveWorkspace }}>
      {children}
    </RealtimeContext.Provider>
  );
}
