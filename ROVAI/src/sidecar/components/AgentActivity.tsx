import React from 'react';
import type { ToolCall } from '../state/types';
import { Spinner } from './Spinner';

export interface AgentActivityProps {
  toolCalls?: ToolCall[];
  locale?: 'en' | 'ar';
}

const TOOL_LABEL: Record<string, { ar: string; en: string }> = {
  browser_read: { ar: 'يقرأ محتوى الصفحة', en: 'Reading the page' },
  browser_navigate: { ar: 'ينتقل إلى صفحة', en: 'Navigating' },
  navigate: { ar: 'ينتقل إلى صفحة', en: 'Navigating' },
  open_page: { ar: 'يفتح تبويباً جديداً', en: 'Opening a tab' },
  close_tabs: { ar: 'يغلق تبويبات', en: 'Closing tabs' },
  close_browser_tabs: { ar: 'يغلق تبويبات', en: 'Closing tabs' },
  group_tabs: { ar: 'يجمّع التبويبات', en: 'Grouping tabs' },
  search_browser: { ar: 'يبحث في المتصفح', en: 'Searching the browser' },
  search_history: { ar: 'يبحث في السجل', en: 'Searching history' },
  search_tabs: { ar: 'يبحث في التبويبات', en: 'Searching tabs' },
  take_screenshot: { ar: 'ينظر إلى الصفحة', en: 'Looking at the page' },
  capture_visible_tab: { ar: 'ينظر إلى الصفحة', en: 'Looking at the page' },
  browser_get_url_content: { ar: 'يجلب محتوى الرابط', en: 'Fetching a link' },
  get_url_content: { ar: 'يجلب محتوى الرابط', en: 'Fetching a link' },
  use_skill: { ar: 'يحمّل تعليمات المهارة', en: 'Loading skill instructions' },
  read_skill_file: { ar: 'يقرأ ملف المهارة', en: 'Reading skill file' },
};

const ACT_LABEL: Record<string, { ar: string; en: string }> = {
  click: { ar: 'ينقر على الصفحة', en: 'Clicking' },
  double_click: { ar: 'ينقر على الصفحة', en: 'Clicking' },
  right_click: { ar: 'ينقر على الصفحة', en: 'Clicking' },
  type: { ar: 'يكتب في الصفحة', en: 'Typing' },
  fill: { ar: 'يملأ الحقل', en: 'Filling a field' },
  select: { ar: 'يختار قيمة', en: 'Choosing an option' },
  press: { ar: 'يضغط مفتاحاً', en: 'Pressing a key' },
  scroll: { ar: 'يمرّر الصفحة', en: 'Scrolling' },
  scroll_to: { ar: 'يمرّر الصفحة', en: 'Scrolling' },
  drag: { ar: 'يسحب عنصراً', en: 'Dragging' },
  hover: { ar: 'يمرّر المؤشر', en: 'Hovering' },
  wait: { ar: 'ينتظر', en: 'Waiting' },
};

function labelFor(tc: ToolCall, locale: 'en' | 'ar'): string {
  if (tc.name === 'browser_act') {
    const action = String((tc.args as Record<string, unknown>)?.action || 'click').toLowerCase();
    const entry = ACT_LABEL[action];
    if (tc.name.startsWith('mcp__')) {
    const m = /^mcp__([a-z0-9_]+)__(.+)$/.exec(tc.name);
    if (m) {
      const server = m[1].replace(/^\w/, (c) => c.toUpperCase());
      return `${server} · ${m[2]}`;
    }
  }
  if (entry) return locale === 'ar' ? entry.ar : entry.en;
  }
  const entry = TOOL_LABEL[tc.name];
  if (tc.name === 'read_skill_file') {
    const p = String((tc.args as Record<string, unknown>)?.path || '').trim();
    const base = entry ? (locale === 'ar' ? entry.ar : entry.en) : 'Reading skill file';
    return p ? `${base} ${p}` : base;
  }
  if (tc.name.startsWith('mcp__')) {
    const m = /^mcp__([a-z0-9_]+)__(.+)$/.exec(tc.name);
    if (m) {
      const server = m[1].replace(/^\w/, (c) => c.toUpperCase());
      return `${server} · ${m[2]}`;
    }
  }
  if (entry) return locale === 'ar' ? entry.ar : entry.en;
  return locale === 'ar' ? 'يعمل على الطلب' : 'Working';
}

/**
 * One quiet line that stands in for the raw tool-call ledger while the agent runs —
 * shows a single status instead of a noisy step feed.
 */
export const AgentActivity: React.FC<AgentActivityProps> = ({ toolCalls, locale = 'en' }) => {
  if (!toolCalls || toolCalls.length === 0) return null;

  const active = [...toolCalls].reverse().find((t) => t.status === 'running' || t.status === 'pending');
  const current = active ?? toolCalls[toolCalls.length - 1];
  const done = !active;
  const label = labelFor(current, locale);
  const suffix = locale === 'ar' ? '' : '…';

  return (
    <div className="agent-activity" dir="auto" aria-live="polite">
      {done ? (
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <Spinner size={12} color="currentColor" />
      )}
      <span>
        {label}
        {done ? '' : suffix}
        {toolCalls.length > 1 ? ` (${toolCalls.length})` : ''}
      </span>
    </div>
  );
};
