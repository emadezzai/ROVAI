import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  sanitizeFilename,
  isSafeMime,
  bytesOf,
  downloadBlob,
} from '../../src/shared/util/download';

describe('sanitizeFilename', () => {
  it('keeps a plain basename as-is', () => {
    expect(sanitizeFilename('notes.md')).toBe('notes.md');
  });

  it('strips directory components', () => {
    expect(sanitizeFilename('../../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('C:\\Users\\me\\file.txt')).toBe('file.txt');
    expect(sanitizeFilename('docs/report.pdf')).toBe('report.pdf');
  });

  it('replaces forbidden characters with underscore', () => {
    // sanitizeFilename strips directory parts first (ROVAI also writes only
    // `download="…basename"`), so we test on the basename component.
    expect(sanitizeFilename('c:d*e?f"g<h>i|j.txt')).toBe('c_d_e_f_g_h_i_j.txt');
  });

  it('strips control characters', () => {
    expect(sanitizeFilename('hi\x00\x07\x1bthere.md')).toBe('hithere.md');
  });

  it('removes leading dots', () => {
    expect(sanitizeFilename('...hidden')).toBe('hidden');
  });

  it('returns the fallback for empty input', () => {
    expect(sanitizeFilename('')).toBe('download.bin');
    expect(sanitizeFilename('   ')).toBe('download.bin');
    expect(sanitizeFilename('////')).toBe('download.bin');
    expect(sanitizeFilename(undefined as unknown as string)).toBe('download.bin');
  });

  it('caps length at 200 characters', () => {
    const longName = 'a'.repeat(500) + '.txt';
    expect(sanitizeFilename(longName).length).toBeLessThanOrEqual(200);
  });
});

describe('isSafeMime / isSafeMimeLoose', () => {
  const safe = [
    'text/plain',
    'text/markdown',
    'application/json',
    'text/csv',
    'image/png',
    'application/pdf',
    'text/plain;charset=utf-8',
  ];
  const unsafe = [
    'text/html',
    'text/html;charset=utf-8',
    'image/svg+xml',
    'application/xhtml+xml',
    'application/xml',
    'text/xml',
    'application/javascript',
    'text/javascript',
    'application/x-javascript',
    'application/ecmascript',
    'application/vnd.microsoft.excel',
    'application/vnd.ms-office',
    '',
    'not-a-mime',
  ];

  it.each(safe)('treats %s as safe', (mime) => {
    expect(isSafeMime(mime)).toBe(true);
  });
  it.each(unsafe)('treats %s as unsafe', (mime) => {
    expect(isSafeMime(mime)).toBe(false);
  });
});

describe('bytesOf', () => {
  it('counts string bytes using Blob.size', () => {
    expect(bytesOf('hello')).toBe(5);
    expect(bytesOf('مرحبا')).toBeGreaterThan(5);
  });
});

describe('downloadBlob (jsdom)', () => {
  let created: { url: string; parts: BlobPart[]; type?: string }[] = [];
  let revoked: string[] = [];
  let clicks = 0;

  beforeEach(() => {
    created = [];
    revoked = [];
    clicks = 0;
    // jsdom doesn't implement URL.createObjectURL — stub it.
    vi.stubGlobal(
      'URL',
      Object.assign(globalThis.URL, {
        createObjectURL: vi.fn((blob: Blob) => {
          created.push({ url: `blob:mock/${created.length}`, parts: [], type: blob.type });
          return `blob:mock/${created.length - 1}`;
        }),
        revokeObjectURL: vi.fn((url: string) => revoked.push(url)),
      }),
    );
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreate(tag);
      if (tag.toLowerCase() === 'a') {
        (el as HTMLAnchorElement & { click: () => void }).click = () => {
          clicks++;
        };
      }
      return el;
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('writes the file via Blob + anchor click and revokes on next tick', () => {
    const result = downloadBlob('hello\n', { fileName: 'greeting.txt', mime: 'text/plain' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.fileName).toBe('greeting.txt');
      expect(result.bytes).toBeGreaterThan(0);
    }
    expect(created).toHaveLength(1);
    expect(created[0].type).toBe('text/plain');
    expect(clicks).toBe(1);

    vi.advanceTimersByTime(200);
    expect(revoked).toHaveLength(1);
  });

  it('refuses unsafe MIME types', () => {
    const result = downloadBlob('<h1>x</h1>', { fileName: 'x.html', mime: 'text/html' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/unsafe MIME/);
    expect(clicks).toBe(0);
    expect(created).toHaveLength(0);
  });

  it('sanitizes the filename before saving', () => {
    const result = downloadBlob('data', {
      fileName: '../../etc/passwd',
      mime: 'text/plain',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.fileName).toBe('passwd');
  });

  it('marks the anchor as data-interception=off (ROVAI compatibility)', () => {
    const origCreate = document.createElement.bind(document);
    const captured: HTMLElement[] = [];
    vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = origCreate(tag);
      if (tag.toLowerCase() === 'a') {
        (el as HTMLAnchorElement & { click: () => void }).click = () => undefined;
        captured.push(el);
      }
      return el;
    });
    downloadBlob('x', { fileName: 'a.txt' });
    expect(captured).toHaveLength(1);
    expect((captured[0] as HTMLAnchorElement).dataset.interception).toBe('off');
    expect((captured[0] as HTMLAnchorElement).download).toBe('a.txt');
  });
});
