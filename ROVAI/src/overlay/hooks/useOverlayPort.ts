import { useEffect, useRef, useState, useCallback } from 'react';
import type { OverlayMessage } from '../ipc';

export interface OverlayPortHook {
  port: chrome.runtime.Port | null;
  send: (msg: unknown) => void;
  connected: boolean;
}

export function useOverlayPort(onMessage?: (msg: OverlayMessage) => void): OverlayPortHook {
  const [connected, setConnected] = useState(false);
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.connect) {
      return;
    }

    try {
      const port = chrome.runtime.connect({ name: 'overlay' });
      portRef.current = port;
      setConnected(true);

      const messageListener = (msg: unknown) => {
        if (onMessageRef.current && typeof msg === 'object' && msg !== null) {
          onMessageRef.current(msg as OverlayMessage);
        }
      };

      const disconnectListener = () => {
        setConnected(false);
        portRef.current = null;
      };

      port.onMessage.addListener(messageListener);
      port.onDisconnect.addListener(disconnectListener);

      return () => {
        try {
          port.onMessage.removeListener(messageListener);
          port.onDisconnect.removeListener(disconnectListener);
          port.disconnect();
        } catch {
          /* already disconnected */
        }
        portRef.current = null;
        setConnected(false);
      };
    } catch {
      setConnected(false);
      portRef.current = null;
    }
  }, []);

  const send = useCallback((msg: unknown) => {
    if (portRef.current) {
      try {
        portRef.current.postMessage(msg);
        return;
      } catch {
        /* port might be closed */
      }
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(msg).catch(() => {});
    }
  }, []);

  return {
    port: portRef.current,
    send,
    connected,
  };
}
