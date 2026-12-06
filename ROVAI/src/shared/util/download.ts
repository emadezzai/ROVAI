// Browser-side file download helpers (DOM-only).

export const DEFAULT_REVOKE_DELAY_MS = 100;

export interface DownloadBlobOptions {
  fileName: string;
  mime?: string;
  revokeDelayMs?: number;
}

export function sanitizeFilename(input: string, fallback = 'download.bin'): string {
  if (typeof input !== 'string') return fallback;
  // Keep only the basename — Chromium drops any leading path components in
  // the `download` attribute anyway, so we don't have to ship them.
  const basename = input
    .replace(/\\/g, '/')
    .split('/')
    .filter(Boolean)
    .pop() || fallback;
  // eslint-disable-next-line no-control-regex -- intentional: strip control bytes
  let cleaned = basename.replace(/[\x00-\x1f\x7f]/g, '');
  cleaned = cleaned.replace(/[\\/:*?"<>|]/g, '_');
  cleaned = cleaned.replace(/^\.+/, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 200);
}

export function isSafeMime(mime: string): boolean {
  if (typeof mime !== 'string') return false;
  const normalized = mime.trim().toLowerCase();
  if (!normalized) return false;
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+/.test(normalized)) return false;
  // Reject executable / script-like MIME types and any Office macro formats.
  // Each forbidden prefix is the type/subtype; trailing parameters like
  // `; charset=utf-8` are stripped before comparison.
  const baseType = normalized.split(';', 1)[0].trim();
  const forbiddenExact = [
    'text/html',
    'image/svg+xml',
    'application/xhtml+xml',
    'application/xhtml',
    'application/xml',
    'text/xml',
    'application/javascript',
    'text/javascript',
    'application/x-javascript',
    'application/ecmascript',
  ];
  if (forbiddenExact.includes(baseType)) return false;
  if (/^application\/vnd\.(microsoft|ms)[.-]/.test(normalized)) return false;
  if (/\bjavascript$/.test(baseType) || /^text\/javascript/.test(baseType)) return false;
  return true;
}

export function bytesOf(content: BlobPart): number {
  if (typeof content === 'string') return new Blob([content]).size;
  if (content instanceof Blob) return content.size;
  if (content instanceof ArrayBuffer) return content.byteLength;
  if (ArrayBuffer.isView(content)) return content.byteLength;
  return 0;
}

export function downloadBlob(content: BlobPart, options: DownloadBlobOptions): { ok: true; fileName: string; bytes: number } | { ok: false; error: string } {
  const mime = options.mime ?? 'application/octet-stream';
  if (!isSafeMime(mime)) {
    return { ok: false, error: `Refusing to download with unsafe MIME type "${mime}".` };
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return { ok: false, error: 'Browser download is not available in this environment.' };
  }
  const fileName = sanitizeFilename(options.fileName);
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  // Mark the anchor to bypass any content-script click interceptor.
  a.dataset.interception = 'off';
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    a.remove();
  }, options.revokeDelayMs ?? DEFAULT_REVOKE_DELAY_MS);
  return { ok: true, fileName, bytes: blob.size };
}

export function downloadText(text: string, fileName: string, mime = 'text/plain;charset=utf-8'): ReturnType<typeof downloadBlob> {
  return downloadBlob(text, { fileName, mime });
}
