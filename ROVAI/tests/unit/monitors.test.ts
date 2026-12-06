import { describe, it, expect, vi, beforeEach } from 'vitest';
import { monitorPage, checkMonitor, extractMonitoredText, listMonitors } from '../../src/background/monitors';

const store: Record<string, unknown> = {};
const alarmsCreated: string[] = [];
let fetchBody = '<html><body>Price: $10</body></html>';

vi.stubGlobal('fetch', vi.fn(async () => ({ text: async () => fetchBody, ok: true })));
vi.mock('../../src/background/notify', () => ({ notifyTaskDone: vi.fn() }));

describe('page monitors', () => {
  beforeEach(async () => {
    for (const k of Object.keys(store)) delete store[k];
    alarmsCreated.length = 0;
    fetchBody = '<html><body>Price: $10</body></html>';
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (items: Record<string, unknown>) => Object.assign(store, items)),
        },
      },
      alarms: {
        create: vi.fn(async (name: string) => { alarmsCreated.push(name); }),
        clear: vi.fn(async () => {}),
      },
    });
  });

  it('monitorPage stores the monitor and creates an alarm', async () => {
    const mon = await monitorPage('https://example.com', 60);
    expect('id' in mon && mon.id).toBeTruthy();
    expect(alarmsCreated[0]).toContain('mon:');
    expect(await listMonitors()).toHaveLength(1);
  });

  it('enforces a minimum interval and rejects non-http URLs', async () => {
    const bad = await monitorPage('ftp://x', 60);
    expect('error' in bad).toBe(true);
    const mon = await monitorPage('https://x.com', 5);
    expect('intervalMinutes' in mon && mon.intervalMinutes).toBe(30);
  });

  it('first check sets baseline without notifying; change notifies', async () => {
    const { notifyTaskDone } = await import('../../src/background/notify');
    const mon = await monitorPage('https://example.com', 60) as { id: string; url: string; lastHash?: string; lastChangedAt?: number };

    expect(await checkMonitor(mon as never)).toBe(false); // baseline
    expect(mon.lastHash).toBeTruthy();
    expect(notifyTaskDone).not.toHaveBeenCalled();

    fetchBody = '<html><body>Price: $20</body></html>';
    expect(await checkMonitor(mon as never)).toBe(true);
    expect(notifyTaskDone).toHaveBeenCalledTimes(1);
  });

  it('extractMonitoredText strips scripts and tags', () => {
    const text = extractMonitoredText('<html><script>var x=1;</script><body>Hi <b>there</b></body></html>');
    expect(text).toBe('Hi there');
  });
});
