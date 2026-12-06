import { useState, useCallback } from 'react';
import type { OverlayStatus } from '../ipc';

export function useStatus(initialStatus: OverlayStatus = 'idle') {
  const [status, setStatusState] = useState<OverlayStatus>(initialStatus);

  const setStatus = useCallback((newStatus: OverlayStatus) => {
    setStatusState(newStatus);
  }, []);

  const isThinking = status.toLowerCase() === 'thinking';
  const isIdle = status.toLowerCase() === 'idle';

  return {
    status,
    setStatus,
    isThinking,
    isIdle,
  };
}
