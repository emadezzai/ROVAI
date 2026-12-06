import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { exportConversationToPdf } from '../../src/shared/export/open-pdf';
import { printJobKey, type PrintJob } from '../../src/shared/export/print-job';
import { renderPrintPage } from '../../src/export/print';

describe('028 conversation-pdf-export', () => {
  const sessionStore = new Map<string, unknown>();
  const tabsCreate = vi.fn();
  let origChrome: unknown;

  beforeEach(() => {
    sessionStore.clear();
    tabsCreate.mockReset();
    tabsCreate.mockResolvedValue({ id: 42 });
    origChrome = (globalThis as { chrome?: unknown }).chrome;
    (globalThis as { chrome?: unknown }).chrome = {
      runtime: {
        getURL: (p: string) => `chrome-extension://testid/${p}`,
      },
      storage: {
        session: {
          set: vi.fn(async (obj: Record<string, unknown>) => {
            for (const [k, v] of Object.entries(obj)) sessionStore.set(k, v);
          }),
          get: vi.fn(async (key: string) => ({ [key]: sessionStore.get(key) })),
          remove: vi.fn(async (key: string) => {
            sessionStore.delete(key);
          }),
        },
      },
      tabs: {
        create: tabsCreate,
      },
    };
  });

  afterEach(() => {
    (globalThis as { chrome?: unknown }).chrome = origChrome;
  });

  it('rejects exporting an empty conversation', async () => {
    const res = await exportConversationToPdf({ turns: [], locale: 'ar' });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('empty');
    expect(tabsCreate).not.toHaveBeenCalled();
  });

  it('stages a structured conversation PrintJob and opens print.html', async () => {
    const res = await exportConversationToPdf({
      locale: 'ar',
      turns: [
        { role: 'user', content: 'اشرحلي Docker ببساطة', timestamp: 1_700_000_000_000 },
        { role: 'assistant', content: 'Docker بيحط التطبيق في **container** معزول.\n\n```bash\ndocker ps\n```', timestamp: 1_700_000_005_000 },
      ],
    });

    expect(res.ok).toBe(true);
    expect(res.jobId).toBeTruthy();
    expect(res.turnCount).toBe(2);
    expect(tabsCreate).toHaveBeenCalledTimes(1);
    const openedUrl = (tabsCreate.mock.calls[0][0] as { url: string }).url;
    expect(openedUrl).toContain('src/export/print.html?job=');

    const staged = sessionStore.get(printJobKey(res.jobId!)) as PrintJob;
    expect(staged.kind).toBe('conversation');
    expect(staged.turns).toHaveLength(2);
    expect(staged.markdown).toContain('Docker');
  });

  it('renders bordered conversation header and User/ROVAI turn cards with RTL & code blocks', async () => {
    const res = await exportConversationToPdf({
      locale: 'ar',
      turns: [
        { role: 'user', content: 'إزاي أشغّل Nginx على Docker؟', timestamp: 1_700_000_000_000 },
        {
          role: 'assistant',
          content: '## الطريقة\nاستخدم الأمر ده:\n\n```bash\ndocker run -p 8080:80 nginx\n```',
          timestamp: 1_700_000_010_000,
        },
      ],
    });

    const root = document.createElement('div');
    const ok = await renderPrintPage(root, res.jobId!);
    expect(ok).toBe(true);
    expect(document.documentElement.dir).toBe('rtl');
    expect(root.querySelector('.conv-header')).toBeTruthy();
    expect(root.querySelector('.conv-brand-pill')?.textContent).toBe('ROVAI');
    expect(root.querySelectorAll('.turn-card')).toHaveLength(2);
    expect(root.querySelector('.turn-card--user .turn-badge')?.textContent).toBe('أنت');
    expect(root.querySelector('.turn-card--assistant .turn-badge')?.textContent).toBe('ROVAI');
    expect(root.querySelector('.turn-card--assistant pre code')?.textContent).toContain('docker run -p 8080:80 nginx');
    expect(root.querySelector('.conv-footer')).toBeTruthy();
  });

  it('stays backwards-compatible with legacy markdown-only PrintJobs', async () => {
    const jobId = 'legacy-md-1';
    sessionStore.set(printJobKey(jobId), {
      title: 'Legacy Doc',
      markdown: '## Hello\nLegacy markdown content.',
      locale: 'en',
    } satisfies PrintJob);

    const root = document.createElement('div');
    const ok = await renderPrintPage(root, jobId);
    expect(ok).toBe(true);
    expect(root.querySelector('.doc-title')?.textContent).toBe('Legacy Doc');
    expect(root.querySelector('.doc')?.textContent).toContain('Legacy markdown content.');
  });
});
