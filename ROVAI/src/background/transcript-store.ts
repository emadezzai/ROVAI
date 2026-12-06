// The last known conversation transcript per tab.
//
// The side panel is the durable owner of a thread (the SW is recycled every
// ~30s), so it ships the visible turns with every ask. The export tool needs
// that same text, and importing it from handlers/chat would make a cycle
// (chat → agent → tools → chat), so it lives in this leaf module instead.

import type { TranscriptTurn } from '../shared/export/transcript';

const MAX_TURNS = 200;
const byTab = new Map<number, TranscriptTurn[]>();

export function setTranscript(tabId: number | undefined | null, turns: TranscriptTurn[]): void {
  const key = tabId ?? 0;
  const clean = (turns || [])
    .filter((t) => typeof t?.content === 'string' && t.content.trim().length > 0)
    .slice(-MAX_TURNS)
    .map((t) => ({ role: t.role || 'assistant', content: t.content, timestamp: t.timestamp }));
  byTab.set(key, clean);
}

export function appendTurn(tabId: number | undefined | null, turn: TranscriptTurn): void {
  const key = tabId ?? 0;
  if (!turn?.content?.trim()) return;
  const existing = byTab.get(key) ?? [];
  byTab.set(key, [...existing, { ...turn }].slice(-MAX_TURNS));
}

export function getTranscript(tabId: number | undefined | null): TranscriptTurn[] {
  return byTab.get(tabId ?? 0) ?? byTab.get(0) ?? [];
}

export function forgetTranscript(tabId: number | undefined | null): void {
  byTab.delete(tabId ?? 0);
}

export function clearAllTranscripts(): void {
  byTab.clear();
}
