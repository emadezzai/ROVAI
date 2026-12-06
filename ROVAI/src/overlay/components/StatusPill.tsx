import React from 'react';
import type { OverlayStatus } from '../ipc';

function BrainIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-5.04z" />
      <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-5.04z" />
    </svg>
  );
}

function SearchIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function BookIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

function ArticleIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function ClickIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
      <path d="m13 13 6 6" />
    </svg>
  );
}

function KeyboardIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <line x1="6" y1="9" x2="6.01" y2="9" />
      <line x1="10" y1="9" x2="10.01" y2="9" />
      <line x1="14" y1="9" x2="14.01" y2="9" />
      <line x1="18" y1="9" x2="18.01" y2="9" />
      <line x1="8" y1="13" x2="16" y2="13" />
    </svg>
  );
}

function ArrowsIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="7 15 12 20 17 15" />
      <polyline points="7 9 12 4 17 9" />
    </svg>
  );
}

function BinocularIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="14" r="4" />
      <circle cx="18" cy="14" r="4" />
      <path d="M10 14h4" />
      <path d="M6 10V6a2 2 0 0 1 2-2h1a1 1 0 0 1 1 1v5" />
      <path d="M18 10V6a2 2 0 0 0-2-2h-1a1 1 0 0 0-1 1v5" />
    </svg>
  );
}

function CameraIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function MoveIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="5 9 2 12 5 15" />
      <polyline points="9 5 12 2 15 5" />
      <polyline points="15 19 12 22 9 19" />
      <polyline points="19 9 22 12 19 15" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <line x1="12" y1="2" x2="12" y2="22" />
    </svg>
  );
}

function BoltIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function ClockIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function CheckIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function HandIcon({ color }: { color: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0" />
      <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2" />
      <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 13" />
    </svg>
  );
}

export const STATUS_CONFIG: Record<
  string,
  { icon: (color: string) => React.JSX.Element; color: string; label: string }
> = {
  Thinking: { icon: (c) => <BrainIcon color={c} />, color: '#a78bfa', label: 'Thinking' },
  Searching: { icon: (c) => <SearchIcon color={c} />, color: '#34d399', label: 'Searching' },
  Reading: { icon: (c) => <BookIcon color={c} />, color: '#60a5fa', label: 'Reading' },
  Reading_page: { icon: (c) => <ArticleIcon color={c} />, color: '#60a5fa', label: 'Reading page' },
  'Reading page': { icon: (c) => <ArticleIcon color={c} />, color: '#60a5fa', label: 'Reading page' },
  Clicking: { icon: (c) => <ClickIcon color={c} />, color: '#f472b6', label: 'Clicking' },
  Typing: { icon: (c) => <KeyboardIcon color={c} />, color: '#fbbf24', label: 'Typing' },
  Scrolling: { icon: (c) => <ArrowsIcon color={c} />, color: '#a78bfa', label: 'Scrolling' },
  Finding_elements: { icon: (c) => <BinocularIcon color={c} />, color: '#34d399', label: 'Finding elements' },
  'Finding elements': { icon: (c) => <BinocularIcon color={c} />, color: '#34d399', label: 'Finding elements' },
  Taking_screenshot: { icon: (c) => <CameraIcon color={c} />, color: '#60a5fa', label: 'Taking screenshot' },
  'Taking screenshot': { icon: (c) => <CameraIcon color={c} />, color: '#60a5fa', label: 'Taking screenshot' },
  Dragging: { icon: (c) => <MoveIcon color={c} />, color: '#f472b6', label: 'Dragging' },
  Working: { icon: (c) => <BoltIcon color={c} />, color: '#fbbf24', label: 'Working' },
  Waiting: { icon: (c) => <ClockIcon color={c} />, color: '#94a3b8', label: 'Waiting' },
  Done: { icon: (c) => <CheckIcon color={c} />, color: '#34d399', label: 'Done' },
  Taking_control: { icon: (c) => <HandIcon color={c} />, color: '#f472b6', label: 'Taking control' },
  'Taking control': { icon: (c) => <HandIcon color={c} />, color: '#f472b6', label: 'Taking control' },
};

export interface StatusPillProps {
  status?: OverlayStatus;
  className?: string;
  hidden?: boolean;
}

export function StatusPill({
  status = 'idle',
  className = '',
  hidden = false,
}: StatusPillProps): React.JSX.Element {
  const normalizedKey =
    Object.keys(STATUS_CONFIG).find(
      (k) => k.toLowerCase() === (status || '').toLowerCase().replace(/\s+/g, '_') ||
             k.toLowerCase() === (status || '').toLowerCase()
    ) || 'Working';

  const config = STATUS_CONFIG[normalizedKey] || {
    icon: (c: string) => <BoltIcon color={c} />,
    color: '#fbbf24',
    label: status || 'Working',
  };

  const isThinking = (status || '').toLowerCase() === 'thinking';
  const isHidden = hidden || !status || status.toLowerCase() === 'idle';
  const displayText = config.label || status;

  return (
    <div
      id="cc-status-pill"
      className={`${className} ${isHidden ? 'hidden' : ''} ${isThinking ? 'cc-pulse' : ''}`.trim()}
      style={{
        border: `1px solid ${config.color}40`,
      }}
      role="status"
      aria-live="polite"
    >
      <span className="cc-status-icon">{config.icon(config.color)}</span>
      <span className="cc-status-text" style={{ color: config.color }}>
        {displayText}
      </span>
    </div>
  );
}
