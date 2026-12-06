import React, { useState, useEffect, useCallback } from 'react';
import { AnimatedBorder } from './components/AnimatedBorder';
import { PauseButton } from './components/PauseButton';
import { StatusPill } from './components/StatusPill';
import { ClickFeedback } from './components/ClickFeedback';
import { useOverlayPort } from './hooks/useOverlayPort';
import { MSG } from '../shared/ipc/types';
import type { OverlayStatus, OverlayMessage } from './ipc';

export interface AppProps {
  initialStatus?: OverlayStatus;
  initialPaused?: boolean;
}

export function App({
  initialStatus = 'idle',
  initialPaused = false,
}: AppProps): React.JSX.Element {
  const [status, setStatus] = useState<OverlayStatus>(initialStatus);
  const [paused, setPaused] = useState<boolean>(initialPaused);

  const handleMessage = useCallback((msg: OverlayMessage) => {
    if (!msg || typeof msg !== 'object') return;

    const payload =
      typeof msg.payload === 'object' && msg.payload !== null
        ? (msg.payload as Record<string, unknown>)
        : undefined;

    if (
      msg.type === MSG.OVERLAY_TASK_STATUS_UPDATE ||
      msg.type === 'OVERLAY_TASK_STATUS_UPDATE'
    ) {
      if (typeof payload?.status === 'string') {
        setStatus(payload.status);
      }
    }

    if (
      msg.type === MSG.OVERLAY_TASK_STOP ||
      msg.type === 'OVERLAY_TASK_STOP'
    ) {
      if (typeof payload?.is_paused === 'boolean') {
        setPaused(payload.is_paused);
      } else {
        setPaused(true);
      }
    }

    if (
      msg.type === MSG.BROWSER_TASK_PAUSE_RESUME ||
      msg.type === 'BROWSER_TASK_PAUSE_RESUME'
    ) {
      setPaused((prev) => !prev);
    }
  }, []);

  const port = useOverlayPort(handleMessage);

  useEffect(() => {
    const runtimeListener = (msg: unknown) => {
      if (msg && typeof msg === 'object') {
        handleMessage(msg as OverlayMessage);
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(runtimeListener);
    }

    return () => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.removeListener(runtimeListener);
      }
    };
  }, [handleMessage]);

  const handleToggle = useCallback(() => {
    const nextPaused = !paused;
    setPaused(nextPaused);

    const pauseMsg = {
      type: MSG.BROWSER_TASK_PAUSE_RESUME,
      payload: { isPaused: nextPaused },
    };

    port.send(pauseMsg);
  }, [paused, port]);

  return (
    <div id="cc-overlay-root">
      <AnimatedBorder active={status !== 'idle' || true} />
      <StatusPill status={status} />
      <PauseButton paused={paused} onToggle={handleToggle} />
      <ClickFeedback />
    </div>
  );
}
