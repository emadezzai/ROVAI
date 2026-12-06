import React from 'react';

export interface ButtonBaseProps {
  onClick?: () => void;
  disabled?: boolean;
}

export const RawVoiceButton: React.FC<ButtonBaseProps> = ({ onClick, disabled }) => {
  return (
    <button
      type="button"
      className="icon-button voice-btn"
      title="Voice interaction"
      aria-label="Voice input"
      disabled={disabled}
      onClick={onClick}
      id="btn-voice"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    </button>
  );
};

export const RawFileUploadButton: React.FC<ButtonBaseProps> = ({ onClick, disabled }) => {
  return (
    <button
      type="button"
      className="icon-button file-upload-btn"
      title="Attach file or image"
      aria-label="Attach file"
      disabled={disabled}
      onClick={onClick}
      id="btn-file-upload"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
    </button>
  );
};

export const RawComputerTasksButton: React.FC<ButtonBaseProps> = ({ onClick, disabled }) => {
  return (
    <button
      type="button"
      className="icon-button computer-tasks-btn"
      title="Autonomous Computer Tasks"
      aria-label="Computer use"
      disabled={disabled}
      onClick={onClick}
      id="btn-computer-tasks"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    </button>
  );
};

// Open source: all action buttons (voice, file upload, computer use) are
// always available and never gated by a tier or subscription.
export const VoiceButton = RawVoiceButton;
export const FileUploadButton = RawFileUploadButton;
export const ComputerTasksButton = RawComputerTasksButton;
