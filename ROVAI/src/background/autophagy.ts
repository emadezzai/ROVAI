// Autophagy — self-cleaning sessions. Stale tabs get digested into a single
// summary note instead of rotting open, and full-session checkpoints can be
// saved/restored. One batched LLM call per digest — quota-safe.

import { createScopedLogger } from '../shared/logger';
import { getLLMConfig } from './llm/config';
import { complete } from '../shared/llm/complete';
import { MSG } from '../shared/ipc/types';
import { notifyTaskDone } from './notify';

const log = createScopedLogger('autophagy');

const DIGESTS_KEY = 'tabDigests';
const CHECKPOINTS_KEY = 'sessionCheckpoints';
const ALARM_NAME = 'autophagy';
const DEFAULT_IDLE_HOURS = 24;
const PREVIEW_CHARS = 800;

export interface TabDigest {
  url: string;
  title: string;
  preview: string;
}

export interface SessionDigest {
  id: string;
  createdAt: number;
  tabCount: number;
  summary: string;
  tabs: TabDigest[];
}

export interface SessionCheckpoint {
  id: string;
  name: string;
  createdAt: number;
  tabs: Array<{ url: string; title: string }>;
}

// ─── storage ────────────────────────────────────────────────────────────

async function load<T>(key: string): Promise<T[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return [];
  const res = await chrome.storage.local.get(key);
  return (res[key] as T[] | undefined) ?? [];
}

async function save<T>(key: string, items: T[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [key]: items });
}

// ─── stale tab detection ─────────────────────────────────────────────────

function isDigestibleUrl(url?: string): boolean {
  return !!url && /^https?:\/\//.test(url);
}

/** Tabs idle longer than minIdleMs, excluding the active tab and pinned tabs. */
export async function findStaleTabs(minIdleMs: number): Promise<chrome.tabs.Tab[]> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return [];
  const tabs = await chrome.tabs.query({});
  const cutoff = Date.now() - minIdleMs;
  return tabs.filter(
    (t) =>
      t.id != null &&
      !t.active &&
      !t.pinned &&
      isDigestibleUrl(t.url) &&
      (t as { lastAccessed?: number }).lastAccessed != null &&
      (t as { lastAccessed?: number }).lastAccessed! < cutoff,
  );
}

async function previewTab(tabId: number): Promise<string> {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: MSG.GET_CONTENT });
    const text = (res?.innerText as string | undefined) ?? '';
    return text.slice(0, PREVIEW_CHARS);
  } catch {
    return '';
  }
}

// ─── digest ──────────────────────────────────────────────────────────────

/** Summarize all stale tabs in ONE LLM call, store the digest, close tabs. */
export async function digestStaleTabs(
  minIdleHours = DEFAULT_IDLE_HOURS,
  closeTabs = true,
): Promise<SessionDigest | { error: string }> {
  const stale = await findStaleTabs(minIdleHours * 3_600_000);
  if (stale.length === 0) return { error: 'no stale tabs' };

  const tabs: TabDigest[] = [];
  for (const t of stale) {
    tabs.push({
      url: t.url!,
      title: t.title ?? t.url!,
      preview: t.id != null ? await previewTab(t.id) : '',
    });
  }

  const config = await getLLMConfig();
  let summary = tabs.map((t) => `• ${t.title} — ${t.url}`).join('\n');
  if (config.configured) {
    try {
      const res = await complete({
        slot: 'fast',
        maxTokens: 600,
        messages: [
          {
            role: 'user',
            content:
              'These browser tabs were left open and are being archived. Write a 3-5 line digest ' +
              '(what the user was researching, what to remember). Then list each tab as "title — url".\n\n' +
              tabs
                .map((t) => `TITLE: ${t.title}\nURL: ${t.url}\nPREVIEW: ${t.preview}`)
                .join('\n---\n'),
          },
        ],
      });
      if (res.text.trim()) summary = res.text.trim();
    } catch (err) {
      log.warn('digest LLM call failed, storing plain list', err);
    }
  }

  const digest: SessionDigest = {
    id: `digest-${Date.now()}`,
    createdAt: Date.now(),
    tabCount: tabs.length,
    summary,
    tabs,
  };
  const all = await load<SessionDigest>(DIGESTS_KEY);
  all.unshift(digest);
  await save(DIGESTS_KEY, all.slice(0, 50));

  if (closeTabs) {
    const ids = stale.map((t) => t.id!).filter(Boolean);
    try {
      await chrome.tabs.remove(ids);
    } catch (err) {
      log.warn('failed to close digested tabs', err);
    }
  }
  return digest;
}

// ─── checkpoints ─────────────────────────────────────────────────────────

export async function saveCheckpoint(name: string): Promise<SessionCheckpoint | { error: string }> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return { error: 'no tabs api' };
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const snapshot = tabs
    .filter((t) => isDigestibleUrl(t.url))
    .map((t) => ({ url: t.url!, title: t.title ?? t.url! }));
  if (!snapshot.length) return { error: 'nothing to save' };

  const cp: SessionCheckpoint = {
    id: `cp-${Date.now()}`,
    name: name.trim() || `Session ${new Date().toLocaleString()}`,
    createdAt: Date.now(),
    tabs: snapshot,
  };
  const all = await load<SessionCheckpoint>(CHECKPOINTS_KEY);
  all.unshift(cp);
  await save(CHECKPOINTS_KEY, all.slice(0, 30));
  return cp;
}

export async function restoreCheckpoint(id: string): Promise<{ ok: boolean; restored?: number }> {
  const all = await load<SessionCheckpoint>(CHECKPOINTS_KEY);
  const cp = all.find((c) => c.id === id);
  if (!cp || typeof chrome === 'undefined' || !chrome.tabs?.create) return { ok: false };
  for (const t of cp.tabs) {
    await chrome.tabs.create({ url: t.url, active: false });
  }
  return { ok: true, restored: cp.tabs.length };
}

export async function listDigests(): Promise<SessionDigest[]> {
  return load<SessionDigest>(DIGESTS_KEY);
}

export async function listCheckpoints(): Promise<SessionCheckpoint[]> {
  return load<SessionCheckpoint>(CHECKPOINTS_KEY);
}

// ─── nightly alarm ───────────────────────────────────────────────────────

export function initAutophagy(): void {
  if (typeof chrome === 'undefined' || !chrome.alarms) return;
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 24 * 60 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== ALARM_NAME) return;
    void (async () => {
      const digest = await digestStaleTabs(DEFAULT_IDLE_HOURS, true);
      if (!('error' in digest)) {
        notifyTaskDone({
          taskId: digest.id,
          title: 'Tabs digested',
          body: `${digest.tabCount} stale tabs archived`,
          ok: true,
        });
      }
    })();
  });
}
