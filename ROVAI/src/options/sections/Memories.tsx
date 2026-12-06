import React, { useCallback, useEffect, useState } from 'react';
import { SettingRow } from '../components/SettingRow';
import {
  addMemory,
  deleteMemory,
  searchMemories,
} from '../../shared/storage/memories';
import { idbGetAll, idbClear, STORES } from '../../shared/storage/idb';
import type { Memory } from '../../shared/storage/schemas';

function fmt(ts?: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString();
}

export const Memories: React.FC = () => {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const flash = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(null), 3500);
  };

  const refresh = useCallback(async (q = query) => {
    try {
      const list = q.trim() ? await searchMemories(q, 100) : await idbGetAll<Memory>(STORES.memories);
      setMemories(
        [...list].sort((a, b) => (b.lastAccessed || b.createdAt) - (a.lastAccessed || a.createdAt)),
      );
    } catch {
      setMemories([]);
    }
  }, [query]);

  useEffect(() => {
    const t = setTimeout(() => refresh(), 200);
    return () => clearTimeout(t);
  }, [refresh]);

  const add = async () => {
    const clean = draft.trim();
    if (!clean) return;
    setBusy(true);
    try {
      await addMemory(clean, [], 'user');
      setDraft('');
      flash('Memory saved — the agent will see it in future chats.');
      await refresh('');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (m: Memory) => {
    await deleteMemory(m.id);
    setMemories((all) => all.filter((x) => x.id !== m.id));
  };

  const clearAll = async () => {
    if (!window.confirm(`Delete all ${memories.length} memories? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await idbClear(STORES.memories);
      setMemories([]);
      flash('All memories cleared.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h2 className="section-title">Memories</h2>
      <p className="section-subtitle">
        Things the agent remembers about you across conversations — preferences, context,
        facts you asked it to keep. Memories are injected into the system prompt. This is
        the equivalent of ROVAI's Memories page.
      </p>

      <div className="settings-card">
        <SettingRow title="Add a memory" description="e.g. “I prefer concise answers in Arabic.”">
          <span />
        </SettingRow>
        <div style={{ padding: '0 0 18px', display: 'flex', gap: 10 }}>
          <input
            className="options-input"
            placeholder="Something the agent should remember…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void add();
            }}
          />
          <button type="button" className="primary-btn" disabled={!draft.trim() || busy} onClick={add}>
            Save
          </button>
        </div>
      </div>

      <div className="settings-card">
        <SettingRow title={`Saved memories (${memories.length})`} description="Search, review, or delete individual memories.">
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="options-input"
              style={{ width: 180 }}
              placeholder="Search…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="button" className="danger-btn" disabled={busy || memories.length === 0} onClick={clearAll}>
              Clear all
            </button>
          </div>
        </SettingRow>
        {memories.map((m) => (
          <SettingRow
            key={m.id}
            title={m.content}
            description={`${m.source} · saved ${fmt(m.createdAt)}`}
          >
            <button type="button" className="danger-btn" onClick={() => remove(m)}>
              Delete
            </button>
          </SettingRow>
        ))}
      </div>

      {msg && (
        <div className="save-toast" role="status">
          <span>{msg}</span>
        </div>
      )}
    </div>
  );
};

export default Memories;
