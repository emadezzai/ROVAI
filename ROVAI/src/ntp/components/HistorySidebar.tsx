import React from 'react';
import type { Conversation } from '../../shared/storage/schemas';

interface HistorySidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
}

function formatDate(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const HistorySidebar: React.FC<HistorySidebarProps> = ({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onDelete,
}) => {
  return (
    <aside className="cc-ntp-sidebar">
      <div className="cc-ntp-sidebar-top">
        <button type="button" className="cc-ntp-newchat" onClick={onNewChat}>
          <span aria-hidden="true">+</span> New chat
        </button>
      </div>
      <div className="cc-ntp-sidebar-list" role="list">
        {conversations.length === 0 && (
          <div className="cc-ntp-sidebar-empty">No conversations yet</div>
        )}
        {conversations.map((c) => {
          const title = (c.customTitle || c.title || 'Conversation').trim();
          return (
            <div
              key={c.id}
              role="listitem"
              tabIndex={0}
              dir={/[\u0600-\u06FF]/.test(title) ? 'rtl' : 'ltr'}
              className={`cc-ntp-sidebar-item${c.id === activeId ? ' active' : ''}`}
              onClick={() => onSelect(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(c.id);
                }
              }}
            >
              <span className="cc-ntp-sidebar-title">
                {c.pinned && '📌 '}
                {title}
              </span>
              <span className="cc-ntp-sidebar-date">{formatDate(c.updatedAt || 0)}</span>
              <button
                type="button"
                className="cc-ntp-sidebar-del"
                aria-label={`Delete ${title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(c.id);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
