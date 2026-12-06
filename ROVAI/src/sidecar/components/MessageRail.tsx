import React, { useEffect, useState } from 'react';
import type { Message } from '../state/types';
import { stripShotTokens } from '../lib/richContent';

interface MessageRailProps {
  messages: Message[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  scrollTo: (top: number, behavior?: ScrollBehavior) => void;
  locale?: 'ar' | 'en';
}

interface RailTick {
  id: string;
  role: 'user' | 'assistant';
  top: number;
  offsetTop: number;
  preview: string;
}

function makePreview(msg: Message): string {
  const text = typeof msg.content === 'string' ? msg.content : '';
  const clean = msg.role === 'assistant' ? stripShotTokens(text) : text;
  const preview = clean.trim().replace(/\s+/g, ' ').slice(0, 70);
  return preview;
}

export const MessageRail: React.FC<MessageRailProps> = ({ messages, scrollRef, scrollTo, locale }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [ticks, setTicks] = useState<RailTick[]>([]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const total = el.scrollHeight;
    if (total === 0) return;

    const rows = Array.from(el.children).filter(
      (c): c is HTMLElement => (c as HTMLElement).dataset?.messageId != null,
    );

    const next: RailTick[] = [];
    for (const msg of messages) {
      if (msg.hidden) continue;
      if (msg.role !== 'user' && msg.role !== 'assistant') continue;
      const row = rows.find((r) => r.dataset.messageId === msg.id);
      if (!row) continue;
      const offset = row.offsetTop;
      const top = Math.max(0, Math.min(100, (offset / total) * 100));
      next.push({
        id: msg.id,
        role: msg.role,
        top,
        offsetTop: offset,
        preview: makePreview(msg),
      });
    }
    setTicks(next);
  }, [messages, scrollRef]);

  if (messages.length <= 1 || ticks.length === 0) return null;

  return (
    <div className="message-rail" aria-hidden="true">
      <div className="message-rail-track" />
      {ticks.map((t) => (
        <button
          key={t.id}
          className={`message-rail-tick ${t.role}`}
          style={{ top: `${t.top}%` }}
          onClick={() => scrollTo(Math.max(0, t.offsetTop - 12), 'auto')}
          onMouseEnter={() => setHoveredId(t.id)}
          onMouseLeave={() => setHoveredId(null)}
          type="button"
          aria-label={(locale === 'ar' ? 'انتقل لـ ' : 'Go to ') + (t.preview || 'message')}
          title={t.preview || undefined}
        >
          {hoveredId === t.id && (
            <span className="message-rail-tooltip" dir="auto">
              {t.preview || (locale === 'ar' ? 'رسالة' : 'Message')}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};
