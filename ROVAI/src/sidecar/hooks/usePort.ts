import { useEffect, useRef, useCallback } from 'react';

export interface UsePortReturn {
  send: (msg: unknown) => void;
  isConnected: () => boolean;
}

export function usePort(name: string, onMessage?: (msg: unknown) => void): UsePortReturn {
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const onMessageRef = useRef(onMessage);
  const pendingQueueRef = useRef<unknown[]>([]);
  const isConnectingRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef<number>(0);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  const connect = useCallback(() => {
    if (unmountedRef.current) return null;
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.connect) {
      return null;
    }
    if (portRef.current) return portRef.current;
    if (isConnectingRef.current) return null;

    isConnectingRef.current = true;
    try {
      const port = chrome.runtime.connect({ name });
      portRef.current = port;
      reconnectAttemptRef.current = 0;

      const messageListener = (msg: unknown) => {
        onMessageRef.current?.(msg);
      };

      port.onMessage.addListener(messageListener);

      port.onDisconnect.addListener(() => {
        portRef.current = null;
        isConnectingRef.current = false;
        if (unmountedRef.current) return;
        // MV3 service worker idle recycles sever long-lived ports; auto-reconnect
        // with bounded backoff so active/subsequent streams never hang silently.
        const delay = Math.min(250 * Math.pow(2, reconnectAttemptRef.current), 2000);
        reconnectAttemptRef.current += 1;
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          connect();
        }, delay);
      });

      // Flush any queued messages
      if (pendingQueueRef.current.length > 0) {
        const queue = [...pendingQueueRef.current];
        pendingQueueRef.current = [];
        for (const queuedMsg of queue) {
          try {
            port.postMessage(queuedMsg);
          } catch {
            // ignore
          }
        }
      }

      isConnectingRef.current = false;
      return port;
    } catch {
      isConnectingRef.current = false;
      return null;
    }
  }, [name]);

  useEffect(() => {
    unmountedRef.current = false;
    const port = connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (portRef.current || port) {
        try {
          (portRef.current ?? port)?.disconnect();
        } catch {
          /* port may already be disconnected */
        }
        portRef.current = null;
      }
    };
  }, [connect]);

  const send = useCallback((msg: unknown) => {
    if (portRef.current) {
      try {
        portRef.current.postMessage(msg);
        return;
      } catch {
        portRef.current = null;
      }
    }

    // Attempt on-demand reconnect and immediate dispatch
    const reconnected = connect();
    if (reconnected) {
      try {
        reconnected.postMessage(msg);
        return;
      } catch {
        // queue fallback
      }
    }

    // Queue for when port is ready
    pendingQueueRef.current.push(msg);
  }, [connect]);

  const isConnected = useCallback(() => {
    return portRef.current !== null;
  }, []);

  return { send, isConnected };
}
