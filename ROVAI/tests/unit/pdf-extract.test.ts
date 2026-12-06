import { describe, it, expect, vi, beforeEach } from 'vitest';
import { looksLikePdf, extractPdfFromBytes } from '../../src/shared/pdf/extract';

describe('looksLikePdf', () => {
  it('detects by extension and content-type', () => {
    expect(looksLikePdf('https://x.test/doc.pdf')).toBe(true);
    expect(looksLikePdf('https://x.test/doc.PDF?v=2')).toBe(true);
    expect(looksLikePdf('https://x.test/doc', 'application/pdf')).toBe(true);
    expect(looksLikePdf('https://x.test/page.html')).toBe(false);
  });
});

describe('extractPdfFromBytes', () => {
  beforeEach(() => {
    vi.stubGlobal('chrome', {
      offscreen: {
        hasDocument: vi.fn(async () => false),
        createDocument: vi.fn(async () => {}),
      },
      runtime: {
        sendMessage: vi.fn(async (msg: { type: string }) =>
          msg.type === 'PDF_EXTRACT' ? { ok: true, text: 'pdf text', pages: 2 } : undefined,
        ),
      },
    });
  });

  it('creates the offscreen doc once and returns extracted text', async () => {
    const buf = new TextEncoder().encode('%PDF-1.4 fake').buffer;
    const res = await extractPdfFromBytes(buf);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('pdf text');
    expect(chrome.offscreen.createDocument).toHaveBeenCalledTimes(1);
  });

  it('reports offscreen errors', async () => {
    (chrome.runtime.sendMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ ok: false, error: 'bad pdf' });
    const res = await extractPdfFromBytes(new ArrayBuffer(4));
    expect(res).toMatchObject({ ok: false, error: 'bad pdf' });
  });
});
