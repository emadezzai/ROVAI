import React, { useEffect, useState, useCallback } from 'react';
import { useHistory, filterHistory, type HistoryEntry } from '../hooks/useHistory';
import { getConversation } from '../../shared/storage/conversations';

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function slugify(title: string): string {
  return title.replace(/[^\w\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'conversation';
}

function toMarkdown(title: string, messages: { role: string; content: string }[]): string {
  const body = messages
    .map((m) => `## ${m.role === 'user' ? 'You' : 'Assistant'}\n\n${m.content}`)
    .join('\n\n---\n\n');
  return `# ${title}\n\n${body}\n`;
}

export interface HistoryDrawerProps {
  open: boolean;
  locale: 'en' | 'ar';
  activeId: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
}

function relativeTime(ts: number, locale: 'en' | 'ar'): string {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  const hr = Math.floor(min / 60);
  const day = Math.floor(hr / 24);
  if (locale === 'ar') {
    if (min < 1) return 'الآن';
    if (min < 60) return `منذ ${min} د`;
    if (hr < 24) return `منذ ${hr} س`;
    if (day < 7) return `منذ ${day} ي`;
    return new Date(ts).toLocaleDateString('ar');
  }
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  if (hr < 24) return `${hr}h ago`;
  if (day < 7) return `${day}d ago`;
  return new Date(ts).toLocaleDateString();
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  locale,
  activeId,
  onClose,
  onSelect,
  onNew,
}) => {
  const { list, remove, togglePin, rename } = useHistory();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [query, setQuery] = useState('');
  // Local "collections" — convId → collection name, stored in chrome.storage.local.
  const [collections, setCollections] = useState<Record<string, string>>({});
  const [activeCollection, setActiveCollection] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setLoading(true);
    list()
      .then(setEntries)
      .finally(() => setLoading(false));
  }, [list]);

  useEffect(() => {
    if (open) {
      refresh();
      chrome.storage?.local
        ?.get('threadCollections')
        .then((r) => setCollections((r.threadCollections as Record<string, string>) || {}))
        .catch(() => {});
    }
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await remove(id);
    refresh();
  };

  const handlePin = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await togglePin(id);
    refresh();
  };

  const handleExport = async (e: React.MouseEvent, entry: HistoryEntry, format: 'md' | 'json' | 'copy') => {
    e.stopPropagation();
    const conv = await getConversation(entry.id);
    if (!conv) return;
    const name = slugify(conv.customTitle || conv.title);
    if (format === 'copy') {
      await navigator.clipboard.writeText(toMarkdown(conv.customTitle || conv.title, conv.messages));
      return;
    }
    if (format === 'md') {
      download(`${name}.md`, toMarkdown(conv.customTitle || conv.title, conv.messages), 'text/markdown');
    } else {
      download(`${name}.json`, JSON.stringify(conv, null, 2), 'application/json');
    }
  };

  const startRename = (e: React.MouseEvent, entry: HistoryEntry) => {
    e.stopPropagation();
    setRenamingId(entry.id);
    setRenameValue(entry.title);
  };

  const submitRename = async (id: string) => {
    if (await rename(id, renameValue)) {
      setRenamingId(null);
      refresh();
    }
  };

  const handleAssignCollection = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const current = collections[id] || '';
    const name = window.prompt(
      isAr ? 'اسم المجموعة (فاضي = إزالة)' : 'Collection name (empty = remove)',
      current,
    );
    if (name === null) return;
    const next = { ...collections };
    if (name.trim()) next[id] = name.trim();
    else delete next[id];
    setCollections(next);
    try {
      await chrome.storage?.local?.set({ threadCollections: next });
    } catch {
      /* storage unavailable */
    }
  };

  const isAr = locale === 'ar';

  const collectionNames = [...new Set(Object.values(collections))].sort();
  const filtered = filterHistory(entries, query).filter(
    (e) => !activeCollection || collections[e.id] === activeCollection,
  );

  return (
    <div className={`history-drawer-root ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="history-backdrop" onClick={onClose} />
      <aside className="history-panel" role="dialog" aria-label={isAr ? 'سجل المحادثات' : 'Conversation history'}>
        <div className="history-head">
          <span className="history-title">{isAr ? 'المحادثات' : 'History'}</span>
          <div className="history-head-actions">
            <button
              className="history-new-btn"
              onClick={() => {
                onNew();
                onClose();
              }}
            >
              {isAr ? '＋ محادثة جديدة' : '＋ New chat'}
            </button>
            <button className="history-close-btn" onClick={onClose} aria-label={isAr ? 'إغلاق' : 'Close'}>
              ✕
            </button>
          </div>
        </div>

        <div className="history-search">
          <input
            type="search"
            className="history-search-input"
            placeholder={isAr ? 'ابحث في المحادثات…' : 'Search conversations…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            dir="auto"
          />
        </div>

        {collectionNames.length > 0 && (
          <div className="history-collections" role="tablist">
            <button
              className={`history-collection-chip ${activeCollection === null ? 'active' : ''}`}
              onClick={() => setActiveCollection(null)}
            >
              {isAr ? 'الكل' : 'All'}
            </button>
            {collectionNames.map((c) => (
              <button
                key={c}
                className={`history-collection-chip ${activeCollection === c ? 'active' : ''}`}
                onClick={() => setActiveCollection(activeCollection === c ? null : c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        <div className="history-list">
          {loading && <div className="history-empty">{isAr ? 'جارٍ التحميل…' : 'Loading…'}</div>}
          {!loading && entries.length === 0 && (
            <div className="history-empty">
              {isAr ? 'لا توجد محادثات محفوظة بعد' : 'No saved conversations yet'}
            </div>
          )}
          {!loading && entries.length > 0 && filtered.length === 0 && (
            <div className="history-empty">
              {isAr ? 'مفيش نتايج للبحث ده' : 'No conversations match'}
            </div>
          )}
          {!loading &&
            filtered.map((entry) => (
              <div
                key={entry.id}
                className={`history-item ${entry.id === activeId ? 'active' : ''} ${entry.pinned ? 'pinned' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelect(entry.id);
                  onClose();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onSelect(entry.id);
                    onClose();
                  }
                }}
                dir="auto"
              >
                {renamingId === entry.id ? (
                  <input
                    className="history-rename-input"
                    value={renameValue}
                    autoFocus
                    dir="auto"
                    onChange={(e) => setRenameValue(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') void submitRename(entry.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    onBlur={() => void submitRename(entry.id)}
                  />
                ) : (
                  <span className="history-item-title">
                    {entry.pinned && <span className="history-pin-badge" aria-hidden="true">📌 </span>}
                    {entry.title}
                  </span>
                )}
                <span className="history-item-meta">
                  {collections[entry.id] && (
                    <span className="history-item-collection">{collections[entry.id]} · </span>
                  )}
                  {relativeTime(entry.updatedAt, locale)} · {entry.messageCount}
                </span>
                <span
                  className="history-item-action"
                  onClick={(e) => handlePin(e, entry.id)}
                  title={entry.pinned ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت' : 'Pin'}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handlePin(e as unknown as React.MouseEvent, entry.id);
                  }}
                >
                  {entry.pinned ? '📌' : '📍'}
                </span>
                <span
                  className="history-item-action"
                  onClick={(e) => startRename(e, entry)}
                  title={isAr ? 'إعادة تسمية' : 'Rename'}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') startRename(e as unknown as React.MouseEvent, entry);
                  }}
                >
                  ✏️
                </span>
                <span
                  className="history-item-action"
                  onClick={(e) => handleExport(e, entry, 'md')}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    void handleExport(e as unknown as React.MouseEvent, entry, 'copy');
                  }}
                  title={isAr ? 'تصدير Markdown (كليك يمين: نسخ)' : 'Export Markdown (right-click: copy)'}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleExport(e as unknown as React.MouseEvent, entry, 'md');
                  }}
                >
                  ⬇
                </span>
                <span
                  className="history-item-action"
                  onClick={(e) => void handleAssignCollection(e, entry.id)}
                  title={isAr ? 'نقل لمجموعة' : 'Move to collection'}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAssignCollection(e as unknown as React.MouseEvent, entry.id);
                  }}
                >
                  🗂
                </span>
                <span
                  className="history-item-delete"
                  onClick={(e) => handleDelete(e, entry.id)}
                  title={isAr ? 'حذف' : 'Delete'}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleDelete(e as unknown as React.MouseEvent, entry.id);
                  }}
                >
                  🗑
                </span>
              </div>
            ))}
        </div>
      </aside>
    </div>
  );
};
