import { MSG } from '../shared/ipc/types';

export interface OverlayElements {
  border: HTMLElement | null;
  base: HTMLElement | null;
  stopButton: HTMLButtonElement | null;
  statusPill: HTMLElement | null;
}

let borderEl: HTMLElement | null = null;
let baseEl: HTMLElement | null = null;
let stopButtonEl: HTMLButtonElement | null = null;
let statusPillEl: HTMLElement | null = null;
let isPausedState = false;

const STATUS_ICONS: Record<string, string> = {
  Thinking: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-5.04z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-5.04z"/></svg>`,
  Searching: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  Reading: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  Clicking: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="m13 13 6 6"/></svg>`,
  Typing: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="6" y1="9" x2="6.01" y2="9"/><line x1="10" y1="9" x2="10.01" y2="9"/><line x1="14" y1="9" x2="14.01" y2="9"/><line x1="18" y1="9" x2="18.01" y2="9"/><line x1="8" y1="13" x2="16" y2="13"/></svg>`,
  Working: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  Waiting: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  Done: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;display:inline-block!important;flex-shrink:0!important;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
};

const PAUSE_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="width:14px!important;height:14px!important;flex-shrink:0;"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
const PLAY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="width:14px!important;height:14px!important;flex-shrink:0;"><path d="M8 5v14l11-7z"/></svg>`;

export function mountOverlay(options: { isPaused?: boolean; status?: string } = {}): OverlayElements {
  if (borderEl && document.documentElement.contains(borderEl)) {
    return { border: borderEl, base: baseEl, stopButton: stopButtonEl, statusPill: statusPillEl };
  }

  isPausedState = Boolean(options.isPaused);

  // 1. Animated gradient border (strictly non-interactive)
  borderEl = document.createElement('div');
  borderEl.id = 'cc-overlay-border';
  borderEl.className = 'active';
  borderEl.style.setProperty('pointer-events', 'none', 'important');

  // 2. Base shadow layer (strictly non-interactive)
  baseEl = document.createElement('div');
  baseEl.id = 'cc-overlay-base';
  baseEl.style.setProperty('pointer-events', 'none', 'important');

  // 3. Status Pill (strictly non-interactive)
  statusPillEl = document.createElement('div');
  statusPillEl.id = 'cc-status-pill';
  statusPillEl.role = 'status';
  statusPillEl.setAttribute('aria-live', 'polite');
  statusPillEl.style.setProperty('pointer-events', 'none', 'important');

  // 4. Pause / Stop Button
  stopButtonEl = document.createElement('button');
  stopButtonEl.id = 'cc-overlay-stop-button';
  stopButtonEl.type = 'button';
  stopButtonEl.addEventListener('click', (e) => {
    e.stopPropagation();
    isPausedState = !isPausedState;
    updateOverlayPaused(isPausedState);
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: MSG.BROWSER_TASK_PAUSE_RESUME,
        payload: { isPaused: isPausedState },
      }).catch(() => {});
    }
  });

  // May run at document_start before <body> exists — fixed-position elements
  // render the same from documentElement.
  const host = document.body ?? document.documentElement;
  host.appendChild(borderEl);
  host.appendChild(baseEl);
  host.appendChild(statusPillEl);
  host.appendChild(stopButtonEl);

  updateOverlayStatus(options.status ?? 'Working');
  updateOverlayPaused(isPausedState);

  return { border: borderEl, base: baseEl, stopButton: stopButtonEl, statusPill: statusPillEl };
}

export function updateOverlayStatus(status: string): void {
  if (!statusPillEl) return;
  const isIdle = !status || status.toLowerCase() === 'idle';
  if (isIdle) {
    statusPillEl.classList.add('hidden');
    return;
  }
  statusPillEl.classList.remove('hidden');

  const normalized = status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ');
  const key = Object.keys(STATUS_ICONS).find(
    (k) => k.toLowerCase() === status.toLowerCase().replace(/\s+/g, '_') ||
           k.toLowerCase() === status.toLowerCase()
  ) || 'Working';

  const iconSvg = STATUS_ICONS[key] || STATUS_ICONS.Working;
  statusPillEl.innerHTML = `<span class="cc-status-icon">${iconSvg}</span><span>${normalized}</span>`;

  if (status.toLowerCase() === 'thinking') {
    statusPillEl.classList.add('cc-pulse');
  } else {
    statusPillEl.classList.remove('cc-pulse');
  }
}

export function updateOverlayPaused(paused: boolean): void {
  isPausedState = paused;
  if (!stopButtonEl) return;
  stopButtonEl.setAttribute('aria-label', paused ? 'Resume ROVAI Assistant' : 'Pause ROVAI Assistant');
  stopButtonEl.innerHTML = `${paused ? PLAY_ICON : PAUSE_ICON}<span>${paused ? 'Resume' : 'Pause'}</span>`;
}

export function showRipple(x: number, y: number): void {
  const ripple = document.createElement('div');
  ripple.className = 'cc-ripple';
  ripple.style.left = `${x - 50}px`;
  ripple.style.top = `${y - 50}px`;
  ripple.style.width = '100px';
  ripple.style.height = '100px';
  document.body.appendChild(ripple);
  setTimeout(() => ripple.remove(), 600);
}

export function unmountOverlay(): void {
  borderEl?.remove();
  baseEl?.remove();
  statusPillEl?.remove();
  stopButtonEl?.remove();
  borderEl = null;
  baseEl = null;
  statusPillEl = null;
  stopButtonEl = null;
}
