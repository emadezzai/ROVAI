import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { AgentTraceCollector } from '../../src/background/agent/trace';
import { exportTraceHandler } from '../../src/background/tools/export-trace';

const downloads: Array<{ url: string; filename: string }> = [];
const ctx = { taskId: 't1', log: vi.fn(), updateStatus: vi.fn(async () => {}) } as never;

describe('export_trace', () => {
  beforeEach(async () => {
    downloads.length = 0;
    vi.stubGlobal('chrome', {
      storage: { local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      }},
      downloads: { download: vi.fn(async (o: { url: string; filename: string }) => { downloads.push(o); return 1; }) },
    });
    await AgentTraceCollector.clearTrace('t1');
  });

  it('exports markdown trace with steps and tool calls', async () => {
    await AgentTraceCollector.recordStep('t1', {
      stepNumber: 1, timestamp: 1700000000000, assistantText: 'Looking at the page',
      toolCalls: [{ id: 'c1', name: 'browser_read', args: {} }],
      toolResults: [{ id: 'c1', name: 'browser_read', result: { ok: true } }],
    });
    const res = await exportTraceHandler({ format: 'markdown' }, ctx) as { ok: boolean };
    expect(res.ok).toBe(true);
    expect(downloads[0].filename).toBe('agent-audit-t1.md');
    const md = atob(downloads[0].url.split(',')[1]);
    expect(md).toContain('Step 1');
    expect(md).toContain('browser_read');
  });

  it('fails cleanly when no trace exists', async () => {
    const res = await exportTraceHandler({ taskId: 'nope' }, ctx) as { ok: boolean; error?: string };
    expect(res.ok).toBe(false);
  });
});
