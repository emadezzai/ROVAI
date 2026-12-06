// Isolated-world side of the Google Docs bridge. Sends ops to the main-world
// shim (gdocs-main.ts) via window.postMessage and awaits the reply.

const TAG = '__rovaiDocs';
const TIMEOUT_MS = 3000;

let seq = 0;
const pending = new Map<string, { resolve: (v: { ok: boolean; result?: unknown }) => void; timer: ReturnType<typeof setTimeout> }>();

let listenerAttached = false;

function ensureListener(): void {
  if (listenerAttached || typeof window === 'undefined') return;
  listenerAttached = true;
  window.addEventListener('message', (event) => {
    const msg = event.data as { [TAG]?: boolean; reply?: boolean; id?: string; ok?: boolean; result?: unknown };
    if (!msg?.[TAG] || !msg.reply || !msg.id) return;
    const p = pending.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(msg.id);
    p.resolve({ ok: msg.ok === true, result: msg.result });
  });
}

function callMainWorld(op: string, args?: { text?: string }): Promise<{ ok: boolean; result?: unknown }> {
  ensureListener();
  const id = `gd_${Date.now()}_${++seq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, result: 'timeout waiting for Docs main-world shim' });
    }, TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    window.postMessage({ [TAG]: true, id, op, args }, '*');
  });
}

export async function docsGetSelection(): Promise<string | null> {
  const res = await callMainWorld('getSelection');
  return res.ok ? String(res.result ?? '') : null;
}

export async function docsWriteText(text: string): Promise<boolean> {
  const res = await callMainWorld('writeText', { text });
  return res.ok && res.result === true;
}

export function isGoogleDocsPage(): boolean {
  return (
    typeof location !== 'undefined' &&
    /(^|\.)docs\.google\.com$/.test(location.hostname) &&
    location.pathname.startsWith('/document/')
  );
}
