// Offscreen PDF text extraction — pdf.js needs a DOM context, which the
// service worker lacks. The SW sends PDF bytes (base64) here; we parse with
// pdf.js and return plain text.

import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const TAG = 'pdf-offscreen';
const MAX_PAGES = 100;
const MAX_CHARS = 200_000;

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function extractText(b64: string): Promise<{ text: string; pages: number }> {
  const doc = await pdfjs.getDocument({ data: base64ToBytes(b64) }).promise;
  const pageCount = Math.min(doc.numPages, MAX_PAGES);
  const parts: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    parts.push(pageText);
    if (parts.join(' ').length > MAX_CHARS) break;
  }
  void doc.destroy();

  return { text: parts.join('\n\n').slice(0, MAX_CHARS), pages: pageCount };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message[TAG] !== 'to' || message.type !== 'PDF_EXTRACT') return;

  void extractText(String(message.payload?.data ?? ''))
    .then((res) => sendResponse({ ok: true, ...res }))
    .catch((err) => sendResponse({ ok: false, error: String(err) }));
  return true; // async sendResponse
});
