import React, { useEffect, useState, useCallback } from 'react';
import type { OverlayClickFeedbackPayload } from '../ipc';
import { MSG } from '../../shared/ipc/types';

export interface RippleItem {
  id: string;
  x: number;
  y: number;
}

export interface ClickFeedbackProps {
  onTrigger?: (callback: (payload: OverlayClickFeedbackPayload) => void) => void;
}

export function ClickFeedback({ onTrigger }: ClickFeedbackProps): React.JSX.Element {
  const [ripples, setRipples] = useState<RippleItem[]>([]);

  const addRipple = useCallback((coords: OverlayClickFeedbackPayload) => {
    const id = `ripple-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setRipples((prev) => [...prev, { id, x: coords.x, y: coords.y }]);

    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 600);
  }, []);

  useEffect(() => {
    if (onTrigger) {
      onTrigger(addRipple);
    }

    const handleMessage = (msg: unknown) => {
      const typedMsg = msg as { type?: string; payload?: { x?: number; y?: number } } | undefined;
      if (typedMsg && (typedMsg.type === MSG.OVERLAY_CLICK_FEEDBACK || typedMsg.type === 'OVERLAY_CLICK_FEEDBACK')) {
        if (typedMsg.payload && typeof typedMsg.payload.x === 'number' && typeof typedMsg.payload.y === 'number') {
          addRipple({ x: typedMsg.payload.x, y: typedMsg.payload.y });
        }
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(handleMessage);
    }

    const handleCustom = (e: Event) => {
      const custom = e as CustomEvent<OverlayClickFeedbackPayload>;
      if (custom.detail && typeof custom.detail.x === 'number' && typeof custom.detail.y === 'number') {
        addRipple(custom.detail);
      }
    };

    window.addEventListener('cc-click-feedback', handleCustom);

    return () => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.removeListener(handleMessage);
      }
      window.removeEventListener('cc-click-feedback', handleCustom);
    };
  }, [addRipple, onTrigger]);

  return (
    <div id="cc-click-feedback-container" aria-hidden="true">
      {ripples.map((ripple) => (
        <div
          key={ripple.id}
          className="cc-ripple"
          style={{
            left: `${ripple.x - 50}px`,
            top: `${ripple.y - 50}px`,
            width: '100px',
            height: '100px',
          }}
        />
      ))}
    </div>
  );
}
