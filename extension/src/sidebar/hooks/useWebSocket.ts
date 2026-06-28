import { useEffect, useRef, useState, useCallback } from 'react';
import type { ConnectionStatus } from '@/types';

const WS_URL = 'ws://localhost:3210';
const MAX_RECONNECT_DELAY = 5000;
const INITIAL_RECONNECT_DELAY = 1000;

interface UseWebSocketOptions {
  onMessage?: (data: unknown) => void;
  autoReconnect?: boolean;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const { onMessage, autoReconnect = true } = options;
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectDelay = useRef(INITIAL_RECONNECT_DELAY);
  const isUnmounting = useRef(false);

  const cleanup = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      const ws = wsRef.current;
      // Prevent reconnection on intentional close during cleanup
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.onopen = null;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      wsRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (isUnmounting.current) return;
    cleanup();

    setStatus('connecting');
    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      if (isUnmounting.current) return;
      setStatus('connected');
      reconnectDelay.current = INITIAL_RECONNECT_DELAY; // reset on success
    };

    ws.onmessage = (event) => {
      if (isUnmounting.current) return;
      try {
        const data = JSON.parse(event.data);
        onMessage?.(data);
      } catch {
        onMessage?.(event.data);
      }
    };

    ws.onerror = () => {
      if (isUnmounting.current) return;
      setStatus('error');
    };

    ws.onclose = () => {
      if (isUnmounting.current) return;
      setStatus('disconnected');
      if (autoReconnect) {
        reconnectTimerRef.current = setTimeout(() => {
          reconnectDelay.current = Math.min(
            reconnectDelay.current * 1.5,
            MAX_RECONNECT_DELAY
          );
          connect();
        }, reconnectDelay.current);
      }
    };
  }, [cleanup, autoReconnect, onMessage]);

  const disconnect = useCallback(() => {
    isUnmounting.current = true;
    cleanup();
    setStatus('disconnected');
  }, [cleanup]);

  const send = useCallback((data: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    isUnmounting.current = false;
    connect();
    return () => {
      isUnmounting.current = true;
      cleanup();
    };
  }, [connect, cleanup]);

  return { status, send, disconnect, connect };
}
