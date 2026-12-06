// Tiny fixed-position toast for page-injected buttons (transcript explainer). Used when the extension can't act silently —
// e.g. a stale content script after an extension reload, or a lost user
// gesture that kept chrome.sidePanel.open() from firing.

const TOAST_ID = 'cc-page-toast';
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function showPageToast(text: string, ms = 5000): void {
  if (typeof document === 'undefined') return;
  let toast = document.getElementById(TOAST_ID) as HTMLDivElement | null;
  if (!toast) {
    toast = document.createElement('div');
    toast.id = TOAST_ID;
    toast.setAttribute(
      'style',
      'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'max-width:min(420px,90vw);padding:10px 16px;background:#151d22;color:#fff;' +
        'border:1.5px solid #FF4F01;border-radius:11px;box-shadow:0 8px 26px rgba(32,21,21,0.48);' +
        'font:600 12.5px system-ui,-apple-system,sans-serif;line-height:1.5;text-align:center;' +
        'direction:auto;pointer-events:auto;cursor:default;',
    );
    (document.body || document.documentElement).appendChild(toast);
  }
  toast.textContent = text;
  toast.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast?.remove();
    toastTimer = null;
  }, ms);
}
