import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  get as getTool,
} from '../../src/background/tools/registry';
import { createToolContext } from '../../src/background/tools/context';
import type { ToolContext } from '../../src/background/tools/context';
import '../../src/background/tools/create-file';

describe('create_file tool', () => {
  let ctx: ToolContext;
  let downloadMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    ctx = createToolContext({ taskId: 'test-task' });
    downloadMock = vi.fn(async () => 42);
    (globalThis as any).chrome = {
      downloads: { download: downloadMock },
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as any).chrome;
  });

  function handler() {
    const t = getTool('create_file');
    if (!t) throw new Error('create_file not registered');
    return t.handler;
  }

  it('is registered with the expected schema', () => {
    const t = getTool('create_file');
    expect(t).toBeDefined();
    expect(t!.definition.input_schema.required).toContain('fileName');
    expect(t!.definition.input_schema.properties.mime).toBeDefined();
  });

  it('writes a text file via chrome.downloads and returns ok+metadata', async () => {
    const res: any = await handler()(
      { fileName: 'notes.md', content: '# Hello', mime: 'text/markdown' },
      ctx,
    );
    expect(res.ok).toBe(true);
    expect(res.fileName).toBe('notes.md');
    expect(res.bytes).toBe(new TextEncoder().encode('# Hello').byteLength);
    expect(res.mime).toBe('text/markdown');
    expect(res.downloadId).toBe(42);
    expect(res.message).toMatch(/notes\.md/);
    expect(downloadMock).toHaveBeenCalledTimes(1);
    const arg = downloadMock.mock.calls[0][0];
    expect(arg.filename).toBe('notes.md');
    expect(arg.saveAs).toBe(false);
    expect(arg.url).toMatch(/^data:text\/markdown;base64,/);
  });

  it('passes saveAs through to chrome.downloads', async () => {
    await handler()(
      { fileName: 'notes.md', content: 'x', mime: 'text/markdown', saveAs: true },
      ctx,
    );
    expect(downloadMock.mock.calls[0][0].saveAs).toBe(true);
  });

  it('rejects unsafe MIME like text/html', async () => {
    const res: any = await handler()(
      { fileName: 'x.html', content: '<h1>x</h1>', mime: 'text/html' },
      ctx,
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/unsafe MIME/);
    expect(downloadMock).not.toHaveBeenCalled();
  });

  it('rejects image/svg+xml', async () => {
    const res: any = await handler()(
      { fileName: 'chart.svg', content: '<svg/>', mime: 'image/svg+xml' },
      ctx,
    );
    expect(res.ok).toBe(false);
  });

  it('rejects application/vnd.microsoft.* macros', async () => {
    const res: any = await handler()(
      { fileName: 'macro.docm', content: 'binary', mime: 'application/vnd.microsoft.word.macroEnabled.12' },
      ctx,
    );
    expect(res.ok).toBe(false);
  });

  it('rejects when both content and contentBase64 are missing', async () => {
    const res: any = await handler()({ fileName: 'empty.txt' }, ctx);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Provide either/);
  });

  it('rejects missing fileName', async () => {
    const res: any = await handler()({ content: 'data' }, ctx);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/fileName/);
  });

  it('decodes base64 and reports correct byte count', async () => {
    const original = new TextEncoder().encode('PNG-binary-bytes-\x00\xff');
    let bin = '';
    for (const b of original) bin += String.fromCharCode(b);
    const b64 = Buffer.from(bin, 'binary').toString('base64');
    const res: any = await handler()(
      { fileName: 'card.png', contentBase64: b64, mime: 'image/png' },
      ctx,
    );
    expect(res.ok).toBe(true);
    expect(res.bytes).toBe(original.byteLength);
    expect(res.mime).toBe('image/png');
    expect(downloadMock.mock.calls[0][0].url).toBe(`data:image/png;base64,${b64}`);
  });

  it('handles invalid base64 gracefully', async () => {
    const res: any = await handler()(
      { fileName: 'bad.png', contentBase64: '!!!not-base64!!!', mime: 'image/png' },
      ctx,
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/base64/);
  });

  it('sanitizes the filename when path traversal is attempted', async () => {
    const res: any = await handler()(
      { fileName: '../../etc/passwd', content: 'safe', mime: 'text/plain' },
      ctx,
    );
    expect(res.ok).toBe(true);
    expect(res.fileName).toBe('passwd');
  });

  it('returns an error when chrome.downloads is unavailable', async () => {
    delete (globalThis as any).chrome;
    const res: any = await handler()(
      { fileName: 'notes.md', content: 'x', mime: 'text/markdown' },
      ctx,
    );
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/chrome\.downloads/);
  });
});
