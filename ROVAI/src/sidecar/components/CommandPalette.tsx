import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Skill } from '../../shared/skills/registry';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';
import type { HistoryEntry } from '../hooks/useHistory';

export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
}

export type PaletteItem =
  | { kind: 'conversation'; entry: HistoryEntry }
  | { kind: 'skill'; skill: Skill }
  | { kind: 'action'; action: PaletteAction };

export interface CommandPaletteProps {
  open: boolean;
  locale: 'en' | 'ar';
  conversations: HistoryEntry[];
  skills: Skill[];
  actions: PaletteAction[];
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onPickSkill: (skill: Skill) => void;
  onAction: (id: string) => void;
}

/** Substring/bigram-ish score — no fuzzy dep needed at this scale. */
function score(query: string, ...fields: (string | undefined)[]): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  let best = -1;
  for (const f of fields) {
    const s = (f ?? '').toLowerCase();
    if (!s) continue;
    if (s === q) best = Math.max(best, 100);
    else if (s.startsWith(q)) best = Math.max(best, 70);
    else if (s.includes(q)) best = Math.max(best, 40);
    else {
      // subsequence match for rough fuzzy
      let i = 0;
      for (const c of s) if (c === q[i]) i++;
      if (i === q.length) best = Math.max(best, 10);
    }
  }
  return best;
}

export function filterPaletteItems(
  query: string,
  conversations: HistoryEntry[],
  skills: Skill[],
  actions: PaletteAction[],
): PaletteItem[] {
  const items: { item: PaletteItem; score: number }[] = [];
  for (const c of conversations) {
    items.push({ item: { kind: 'conversation', entry: c }, score: score(query, c.title) });
  }
  for (const s of skills.filter((x) => x.enabled)) {
    items.push({
      item: { kind: 'skill', skill: s },
      score: score(query, s.slug, s.name, s.description),
    });
  }
  for (const a of actions) {
    items.push({ item: { kind: 'action', action: a }, score: score(query, a.label, a.hint) });
  }
  return items
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.item);
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  locale,
  conversations,
  skills,
  actions,
  onClose,
  onSelectConversation,
  onPickSkill,
  onAction,
}) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isAr = locale === 'ar';

  const items = useMemo(
    () => filterPaletteItems(query, conversations, skills, actions),
    [query, conversations, skills, actions],
  );

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const activate = (item: PaletteItem) => {
    onClose();
    if (item.kind === 'conversation') onSelectConversation(item.entry.id);
    else if (item.kind === 'skill') onPickSkill(item.skill);
    else onAction(item.action.id);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && items[active]) {
      e.preventDefault();
      activate(items[active]);
    }
  };

  return (
    <div className="palette-backdrop" onClick={onClose} role="presentation">
      <div
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label={isAr ? 'لوحة الأوامر' : 'Command palette'}
        dir={isAr ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKey}
      >
        <input
          ref={inputRef}
          className="palette-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isAr ? 'ابحث في المحادثات والمهارات والأوامر…' : 'Search conversations, skills, commands…'}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
        />
        <div className="palette-list" id="palette-list" role="listbox" ref={listRef}>
          {items.length === 0 && (
            <div className="palette-empty">{isAr ? 'مفيش نتايج' : 'No results'}</div>
          )}
          {items.map((item, i) => {
            const label =
              item.kind === 'conversation'
                ? item.entry.title
                : item.kind === 'skill'
                  ? `/${item.skill.slug} — ${item.skill.name}`
                  : item.action.label;
            const icon =
              item.kind === 'conversation' ? (
                <SkillIcon k="chat" size={14} />
              ) : item.kind === 'skill' ? (
                <SkillIcon k={item.skill.icon} size={14} />
              ) : (
                <SkillIcon k="slash" size={14} />
              );
            return (
              <button
                key={`${item.kind}-${item.kind === 'conversation' ? item.entry.id : item.kind === 'skill' ? item.skill.id : item.action.id}`}
                type="button"
                role="option"
                data-idx={i}
                aria-selected={i === active}
                className={`palette-item${i === active ? ' active' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  activate(item);
                }}
              >
                <span className="palette-item-icon" aria-hidden="true">{icon}</span>
                <span className="palette-item-label">{label}</span>
                {item.kind === 'conversation' && (
                  <span className="palette-item-meta">{item.entry.messageCount}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
