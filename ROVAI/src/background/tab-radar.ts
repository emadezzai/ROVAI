// Tab radar — ambient cross-tab awareness. When several open tabs cluster
// around the same topic, the assistant quietly surfaces a synthesis offer.
// All gating is local keyword overlap — zero LLM calls until the user acts.

import { broadcast } from './state';
import { createScopedLogger } from '../shared/logger';

const log = createScopedLogger('tab-radar');

const MIN_CLUSTER = 3;
const MIN_SHARED_KEYWORDS = 2;
const NOTIFY_COOLDOWN_MS = 10 * 60_000;

// Words too common to mean "topic".
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'are',
  'how', 'what', 'why', 'when', 'where', 'new', 'home', 'page', 'video',
  'www', 'com', 'org', 'net', 'http', 'https', 'watch', 'learn', 'course',
]);

const GENERIC_HOSTS = new Set([
  'google.com', 'bing.com', 'duckduckgo.com', 'yahoo.com', 'youtube.com',
  'facebook.com', 'twitter.com', 'x.com', 'instagram.com', 'reddit.com',
  'wikipedia.org', 'github.com', 'stackoverflow.com', 'medium.com',
]);

export interface TabSignal {
  url: string;
  title: string;
  hostname: string;
  keywords: Set<string>;
}

const signals = new Map<number, TabSignal>();
const notifiedClusters = new Map<string, number>();

/** Extract topic keywords from a title — exported for tests. */
export function keywordsOf(title: string): Set<string> {
  const out = new Set<string>();
  for (const raw of title.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    const w = raw.trim();
    if (w.length >= 4 && !STOPWORDS.has(w)) out.add(w);
  }
  return out;
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Shared topic keywords between two signals — exported for tests. */
export function sharedKeywords(a: TabSignal, b: TabSignal): Set<string> {
  const shared = new Set<string>();
  for (const k of a.keywords) if (b.keywords.has(k)) shared.add(k);
  // Same non-generic hostname counts as a strong topic signal.
  if (a.hostname && a.hostname === b.hostname && !GENERIC_HOSTS.has(a.hostname)) {
    shared.add(`site:${a.hostname}`);
    shared.add(`site:${a.hostname}`);
  }
  return shared;
}

/** Find a cluster of ≥MIN_CLUSTER tabs sharing ≥MIN_SHARED_KEYWORDS. */
export function findCluster(map: Map<number, TabSignal>): { tabs: number[]; topic: string } | null {
  const entries = [...map.entries()];
  for (let i = 0; i < entries.length; i++) {
    const cluster = [entries[i][0]];
    const topic = new Set<string>();
    for (let j = 0; j < entries.length; j++) {
      if (i === j) continue;
      const shared = sharedKeywords(entries[i][1], entries[j][1]);
      if (shared.size >= MIN_SHARED_KEYWORDS) {
        cluster.push(entries[j][0]);
        shared.forEach((k) => topic.add(k));
      }
    }
    if (cluster.length >= MIN_CLUSTER) {
      return { tabs: cluster, topic: [...topic].filter((k) => !k.startsWith('site:')).slice(0, 3).join(', ') || 'related tabs' };
    }
  }
  return null;
}

async function maybeNotify(): Promise<void> {
  const cluster = findCluster(signals);
  if (!cluster) return;
  const signature = cluster.tabs.slice().sort((a, b) => a - b).join(',');
  const last = notifiedClusters.get(signature) ?? 0;
  if (Date.now() - last < NOTIFY_COOLDOWN_MS) return;
  notifiedClusters.set(signature, Date.now());
  log.info(`tab cluster on "${cluster.topic}"`, cluster.tabs);
  broadcast('sidecar', {
    type: 'TAB_CLUSTER',
    payload: { topic: cluster.topic, count: cluster.tabs.length, tabIds: cluster.tabs },
  });
}

export function updateTabSignal(tabId: number, url: string, title: string): void {
  signals.set(tabId, {
    url,
    title,
    hostname: hostnameOf(url),
    keywords: keywordsOf(title),
  });
}

export function initTabRadar(): void {
  if (typeof chrome === 'undefined' || !chrome.tabs) return;

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status !== 'complete' || !tab.url?.startsWith('http')) return;
    updateTabSignal(tabId, tab.url, tab.title ?? '');
    void maybeNotify();
  });

  chrome.tabs.onRemoved.addListener((tabId) => {
    signals.delete(tabId);
  });
}

/** Test seam. */
export function _reset(): void {
  signals.clear();
  notifiedClusters.clear();
}
