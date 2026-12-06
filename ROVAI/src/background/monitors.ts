// Page monitors — watch a URL for content changes via chrome.alarms.
// Cheap SHA-256 of extracted text first; notification only when it changes.

import { notifyTaskDone } from './notify';
import { createScopedLogger } from '../shared/logger';

const log = createScopedLogger('monitors');

const STORE_KEY = 'pageMonitors';
const ALARM_PREFIX = 'mon:';
const MIN_INTERVAL_MIN = 30; // alarms can't fire faster than 30s; keep it sane

export interface PageMonitor {
  id: string;
  url: string;
  intervalMinutes: number;
  lastHash?: string;
  lastChangedAt?: number;
  createdAt: number;
}

async function loadAll(): Promise<PageMonitor[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const res = await chrome.storage.local.get(STORE_KEY);
  return (res[STORE_KEY] as PageMonitor[] | undefined) ?? [];
}

async function saveAll(items: PageMonitor[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [STORE_KEY]: items });
}

async function hashText(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Extract rough text from an HTML page for change detection. */
export function extractMonitoredText(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50_000);
}

export async function monitorPage(url: string, intervalMinutes = 60): Promise<PageMonitor | { error: string }> {
  const clean = url.trim();
  if (!/^https?:\/\//.test(clean)) return { error: 'http(s) URL required' };
  const interval = Math.max(MIN_INTERVAL_MIN, Math.floor(intervalMinutes));

  const mon: PageMonitor = {
    id: `mon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    url: clean,
    intervalMinutes: interval,
    createdAt: Date.now(),
  };

  const all = await loadAll();
  all.push(mon);
  await saveAll(all);

  if (typeof chrome !== 'undefined' && chrome.alarms) {
    await chrome.alarms.create(`${ALARM_PREFIX}${mon.id}`, {
      periodInMinutes: interval,
      delayInMinutes: interval,
    });
  }
  log.info(`Monitor ${mon.id} on ${clean} every ${interval}m`);
  return mon;
}

export async function unmonitorPage(id: string): Promise<boolean> {
  const all = await loadAll();
  const next = all.filter((m) => m.id !== id);
  if (next.length === all.length) return false;
  await saveAll(next);
  await chrome.alarms?.clear(`${ALARM_PREFIX}${id}`);
  return true;
}

export async function listMonitors(): Promise<PageMonitor[]> {
  return loadAll();
}

/** Check one monitor for a change; returns whether it changed. Exported for tests. */
export async function checkMonitor(mon: PageMonitor): Promise<boolean> {
  try {
    const res = await fetch(mon.url, { credentials: 'omit' });
    const html = await res.text();
    const hash = await hashText(extractMonitoredText(html));
    if (hash === mon.lastHash) return false;

    const firstRun = mon.lastHash === undefined;
    mon.lastHash = hash;
    mon.lastChangedAt = Date.now();
    if (firstRun) return false; // baseline — don't fire on first observation

    notifyTaskDone({
      taskId: mon.id,
      title: 'Page changed',
      body: mon.url,
      ok: true,
    });
    return true;
  } catch (err) {
    log.warn(`Monitor ${mon.id} fetch failed:`, err);
    return false;
  }
}

export function initMonitors(): void {
  if (typeof chrome === 'undefined' || !chrome.alarms?.onAlarm) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (!alarm.name.startsWith(ALARM_PREFIX)) return;
    const id = alarm.name.slice(ALARM_PREFIX.length);
    void (async () => {
      const all = await loadAll();
      const mon = all.find((m) => m.id === id);
      if (!mon) return;
      const changed = await checkMonitor(mon);
      if (changed) {
        const idx = all.findIndex((m) => m.id === id);
        all[idx] = mon;
        await saveAll(all);
      } else if (mon.lastHash !== undefined) {
        // still persist hash updates (baseline set)
        await saveAll(all);
      }
    })();
  });
}
