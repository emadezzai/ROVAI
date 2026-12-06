import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { get as getTool } from '../../src/background/tools/registry';
import { createToolContext, type ToolContext } from '../../src/background/tools/context';
import { normalizeFormat } from '../../src/background/tools/export-conversation';
import '../../src/background/tools/export-conversation';
import { setTranscript, clearAllTranscripts } from '../../src/background/transcript-store';
import { printJobKey } from '../../src/shared/export/print-job';

function dataUrlBytes(url: string): { mime: string; bytes: Uint8Array } {
  const [, mime, b64] = url.match(/^data:([^;]+(?:;[^,]*)?);base64,(.*)$/s) ?? [];
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime, bytes };
}

describe('export_conversation tool', () => {
  let ctx: ToolContext;
  let downloadMock: ReturnType<typeof vi.fn>;
  let createTabMock: ReturnType<typeof vi.fn>;
  let sessionStore: Record<string, unknown>;

  beforeEach(() => {
    clearAllTranscripts();
    sessionStore = {};
    ctx = createToolContext({ taskId: 'test-task', activeTabId: 7 });
    downloadMock = vi.fn(async () => 5);
    createTabMock = vi.fn(async () => ({ id: 99 }));
    (globalThis as any).chrome = {
      downloads: { download: downloadMock },
      tabs: { create: createTabMock },
      runtime: { getURL: (p: string) => `chrome-extension://abc/${p}` },
      storage: {
        session: {
          set: vi.fn(async (o: Record<string, unknown>) => {
            Object.assign(sessionStore, o);
          }),
        },
      },
    };
    setTranscript(7, [
      { role: 'user', content: 'قارن بين الخطتين' },
      { role: 'assistant', content: '| الخطة | السعر |\n| --- | --- |\n| A | 10 |\n| B | 20 |' },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as any).chrome;
  });

  const run = (args: Record<string, unknown>) => {
    const tool = getTool('export_conversation');
    if (!tool) throw new Error('export_conversation not registered');
    return tool.handler(args, ctx);
  };

  it('is registered and declares the four formats the user asked for', () => {
    const tool = getTool('export_conversation');
    expect(tool).toBeDefined();
    const format = tool!.definition.input_schema.properties.format as { enum: string[] };
    expect(format.enum).toEqual(expect.arrayContaining(['pdf', 'markdown', 'docx', 'xlsx']));
    expect(tool!.definition.input_schema.required).toEqual(['format']);
  });

  it('maps the words users actually say to formats', () => {
    expect(normalizeFormat('word')).toBe('docx');
    expect(normalizeFormat('Excel')).toBe('xlsx');
    expect(normalizeFormat('.md')).toBe('markdown');
    expect(normalizeFormat('pptx')).toBeNull();
    expect(normalizeFormat(undefined)).toBeNull();
  });

  it('rejects an unknown format without downloading anything', async () => {
    const res = (await run({ format: 'pptx' })) as { ok: boolean; error: string };
    expect(res.ok).toBe(false);
    expect(res.error).toContain('pptx');
    expect(downloadMock).not.toHaveBeenCalled();
  });

  it('exports the conversation as Markdown', async () => {
    const res = (await run({ format: 'markdown', title: 'مقارنة' })) as { ok: boolean; fileName: string };
    expect(res.ok).toBe(true);
    expect(res.fileName).toMatch(/\.md$/);
    const { mime, bytes } = dataUrlBytes(downloadMock.mock.calls[0][0].url);
    expect(mime).toBe('text/markdown;charset=utf-8');
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('# مقارنة');
    expect(text).toContain('قارن بين الخطتين');
  });

  it('exports Word as a real OOXML package', async () => {
    const res = (await run({ format: 'word' })) as { ok: boolean };
    expect(res.ok).toBe(true);
    const { mime, bytes } = dataUrlBytes(downloadMock.mock.calls[0][0].url);
    expect(mime).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(Array.from(bytes.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]); // "PK\x03\x04"
  });

  it('turns the conversation table into the spreadsheet rows', async () => {
    await run({ format: 'csv' });
    const { bytes } = dataUrlBytes(downloadMock.mock.calls[0][0].url);
    const csv = new TextDecoder().decode(bytes);
    expect(csv).toContain('الخطة,السعر');
    expect(csv).toContain('A,10');
  });

  it('prefers explicit rows over the transcript', async () => {
    await run({ format: 'csv', rows: [['x', 'y'], ['1', '2']] });
    const { bytes } = dataUrlBytes(downloadMock.mock.calls[0][0].url);
    expect(new TextDecoder().decode(bytes)).toContain('x,y');
  });

  it('exports only `content` when the model composes its own document', async () => {
    await run({ format: 'markdown', content: '# ملخص\n\nنقطة واحدة' });
    const { bytes } = dataUrlBytes(downloadMock.mock.calls[0][0].url);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('# ملخص');
    expect(text).not.toContain('قارن بين الخطتين');
  });

  it('stages the print job and opens the print view for PDF', async () => {
    const res = (await run({ format: 'pdf', title: 'تقرير' })) as { ok: boolean; message: string };
    expect(res.ok).toBe(true);
    expect(downloadMock).not.toHaveBeenCalled();

    const [key] = Object.keys(sessionStore);
    expect(key.startsWith(printJobKey(''))).toBe(true);
    expect((sessionStore[key] as { markdown: string }).markdown).toContain('قارن بين الخطتين');

    const url = createTabMock.mock.calls[0][0].url as string;
    expect(url).toContain('src/export/print.html?job=');
    expect(url).toContain(key.replace(printJobKey(''), ''));
    expect(res.message).toContain('Save as PDF');
  });

  it('refuses when there is nothing to export', async () => {
    clearAllTranscripts();
    const res = (await run({ format: 'docx' })) as { ok: boolean; error: string };
    expect(res.ok).toBe(false);
    expect(res.error).toContain('empty');
  });

  it('reports a failed download instead of throwing', async () => {
    downloadMock.mockRejectedValueOnce(new Error('disk full'));
    const res = (await run({ format: 'markdown' })) as { ok: boolean; error: string };
    expect(res.ok).toBe(false);
    expect(res.error).toContain('disk full');
  });
});
