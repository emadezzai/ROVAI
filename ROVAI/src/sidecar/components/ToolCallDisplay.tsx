import React, { useState } from 'react';
import type { ToolCall } from '../state/types';
import { Spinner } from './Spinner';

export interface ToolCallDisplayProps {
  toolCall: ToolCall;
}

const TOOL_HUMAN_NAMES: Record<string, { ar: string; en: string }> = {
  browser_read: { ar: 'قراءة محتوى الصفحة', en: 'Reading page content' },
  browser_act: { ar: 'تفاعل مع المتصفح', en: 'Browser action' },
  browser_navigate: { ar: 'تنقل إلى صفحة', en: 'Navigating page' },
  navigate: { ar: 'تنقل إلى صفحة', en: 'Navigating page' },
  open_page: { ar: 'فتح تبويب جديد', en: 'Opening new tab' },
  close_tabs: { ar: 'إغلاق تبويبات', en: 'Closing tabs' },
  close_browser_tabs: { ar: 'إغلاق تبويبات', en: 'Closing tabs' },
  group_tabs: { ar: 'تجميع التبويبات', en: 'Grouping tabs' },
  group_open_browser_tabs: { ar: 'تجميع التبويبات', en: 'Grouping tabs' },
  search_browser: { ar: 'بحث في السجل والتبويبات', en: 'Searching browser' },
  search_history: { ar: 'بحث في سجل التصفح', en: 'Searching history' },
  search_tabs: { ar: 'بحث في التبويبات المفتوحة', en: 'Searching tabs' },
  take_screenshot: { ar: 'التقاط صورة للصفحة', en: 'Taking screenshot' },
  browser_get_url_content: { ar: 'جلب محتوى الرابط', en: 'Fetching URL content' },
};

export const ToolCallDisplay: React.FC<ToolCallDisplayProps> = ({ toolCall }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const durationMs =
    toolCall.endTime && toolCall.startTime ? toolCall.endTime - toolCall.startTime : null;

  const friendlyName =
    TOOL_HUMAN_NAMES[toolCall.name]?.ar ||
    TOOL_HUMAN_NAMES[toolCall.name]?.en ||
    toolCall.name.replace(/_/g, ' ');

  const renderStatus = () => {
    switch (toolCall.status) {
      case 'running':
        return (
          <span className="tool-call-status tool-status-running">
            <Spinner size={12} color="var(--accent)" />
            <span>Running...</span>
          </span>
        );
      case 'complete':
        return (
          <span className="tool-call-status tool-status-complete">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>Complete{durationMs ? ` (${durationMs}ms)` : ''}</span>
          </span>
        );
      case 'error':
        return (
          <span className="tool-call-status tool-status-error">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
            <span>Failed</span>
          </span>
        );
      default:
        return <span className="tool-call-status">Pending</span>;
    }
  };

  return (
    <div className="tool-call-container" dir="auto">
      <div
        className="tool-call-header"
        onClick={() => setIsExpanded(!isExpanded)}
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
      >
        <div className="tool-call-info">
          <svg
            className="tool-call-chevron"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            style={{
              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease',
            }}
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
          <span className="tool-call-sparkle">✦</span>
          <span className="tool-call-friendly-name">{friendlyName}</span>
          <span className="tool-call-name">({toolCall.name})</span>
        </div>
        {renderStatus()}
      </div>

      {isExpanded && (
        <div className="tool-call-body">
          {toolCall.args && Object.keys(toolCall.args).length > 0 && (
            <div>
              <div className="tool-field-title">
                المدخلات (Arguments):
              </div>
              <pre className="tool-json">{JSON.stringify(toolCall.args, null, 2)}</pre>
            </div>
          )}

          {toolCall.result !== undefined && (
            <div>
              <div className="tool-field-title">
                النتيجة (Result):
              </div>
              <pre className="tool-json">
                {typeof toolCall.result === 'string'
                  ? toolCall.result
                  : JSON.stringify(toolCall.result, null, 2)}
              </pre>
            </div>
          )}

          {toolCall.error && (
            <div>
              <div className="tool-field-title" style={{ color: 'var(--error)' }}>
                الخطأ (Error):
              </div>
              <pre className="tool-json" style={{ color: 'var(--error)' }}>
                {toolCall.error}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
