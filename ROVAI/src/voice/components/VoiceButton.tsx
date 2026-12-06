import React from 'react';
import type { VoiceState } from '../ipc';
import { WaveformVisualizer } from './WaveformVisualizer';

export interface VoiceButtonProps {
  state?: VoiceState;
  onToggle?: () => void;
  /** Push-to-talk: called on press/release instead of toggle. */
  onPressStart?: () => void;
  onPressEnd?: () => void;
  pushToTalk?: boolean;
  stream?: MediaStream | null;
  disabled?: boolean;
}

export const VoiceButton: React.FC<VoiceButtonProps> = ({
  state = 'idle',
  onToggle,
  onPressStart,
  onPressEnd,
  pushToTalk = false,
  stream = null,
  disabled = false,
}) => {
  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';

  const getButtonTitle = () => {
    if (pushToTalk) {
      return isListening ? 'Release to send' : 'Hold to talk';
    }
    switch (state) {
      case 'listening':
        return 'Listening... Click to stop';
      case 'speaking':
        return 'Speaking response... Click to stop';
      case 'thinking':
        return 'Thinking...';
      default:
        return 'Start voice input';
    }
  };

  return (
    <div
      className={`voice-button-wrapper voice-state-${state}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
    >
      <button
        type="button"
        id="btn-voice-input"
        className={`icon-button voice-interactive-btn ${isListening ? 'listening active' : ''} ${isSpeaking ? 'speaking' : ''}`}
        onClick={pushToTalk ? undefined : onToggle}
        onPointerDown={
          pushToTalk
            ? (e) => {
                e.preventDefault();
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                onPressStart?.();
              }
            : undefined
        }
        onPointerUp={pushToTalk ? () => onPressEnd?.() : undefined}
        onPointerCancel={pushToTalk ? () => onPressEnd?.() : undefined}
        disabled={disabled || isThinking}
        title={getButtonTitle()}
        aria-label={getButtonTitle()}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '50%',
          width: '32px',
          height: '32px',
          background: isListening
            ? 'rgba(239, 68, 68, 0.2)'
            : isSpeaking
            ? 'rgba(99, 102, 241, 0.2)'
            : 'transparent',
          color: isListening ? '#ef4444' : isSpeaking ? 'var(--accent, #FF4F01)' : 'inherit',
          border: isListening ? '1px solid #ef4444' : '1px solid transparent',
          transition: 'all 0.2s ease',
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        {isListening && (
          // Pulsing microphone icon
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="23" stroke="currentColor" strokeWidth="2" />
            <line x1="8" y1="23" x2="16" y2="23" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}

        {isSpeaking && (
          // Speaker wave / stop icon
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
        )}

        {isThinking && (
          // Spinner
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="animate-spin">
            <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
          </svg>
        )}

        {!isListening && !isSpeaking && !isThinking && (
          // Idle mic icon
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="23" />
            <line x1="8" y1="23" x2="16" y2="23" />
          </svg>
        )}
      </button>

      {(isListening || isSpeaking) && (
        <WaveformVisualizer
          stream={stream}
          isActive={isListening || isSpeaking}
          color={isListening ? '#ef4444' : '#FF4F01'}
          width={80}
          height={20}
        />
      )}
    </div>
  );
};
