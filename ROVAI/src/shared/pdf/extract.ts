const OFFSCREEN_URL = 'src/pdf/pdf-offscreen.html';
const OFFSCREEN_TAG = 'pdf-offscreen';
const MAX_PDF_BYTES = 30 * 1024 * 1024;

let creating: Promise<void> | null = null;

async function ensureOffscreen(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.offscreen) {
    throw new Error('chrome.offscreen unavailable');
  }
  const has = await chrome.offscreen.hasDocument?.().catch(() => false);
  if (has) return;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ['BLOBS' as chrome.offscreen.Reason],
        justification: 'Parse PDF files with pdf.js to extract text for the assistant',
      })
      .finally(() => {
        creating = null;
      });
  }
  await creating;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

export async function extractPdfFromUrl(url: string): Promise<{ ok: boolean; text?: string; pages?: number; error?: string }> {
  try {
    const res = await fetch(url);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_PDF_BYTES) {
      return { ok: false, error: `PDF too large (${Math.round(buf.byteLength / 1e6)}MB > 30MB)` };
    }
    return await extractPdfFromBytes(buf);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function extractPdfFromBytes(buf: ArrayBuffer): Promise<{ ok: boolean; text?: string; pages?: number; error?: string }> {
  try {
    await ensureOffscreen();
    const response = (await chrome.runtime.sendMessage({
      type: 'PDF_EXTRACT',
      payload: { data: bytesToBase64(new Uint8Array(buf)) },
      [OFFSCREEN_TAG]: 'to',
    })) as { ok?: boolean; text?: string; pages?: number; error?: string } | undefined;
    if (!response) return { ok: false, error: 'No response from PDF offscreen document' };
    return { ok: response.ok === true, text: response.text, pages: response.pages, error: response.error };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function looksLikePdf(url: string, contentType?: string | null): boolean {
  if (contentType?.includes('application/pdf')) return true;
  return /\.pdf($|[?#])/i.test(url);
}
