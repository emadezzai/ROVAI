import React, { useEffect, useMemo, useRef } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { detectTextDirection, postProcessBidiHtml } from '../../sidecar/lib/bidi';

export interface NtpChatMsg {
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}

const AssistantBody: React.FC<{ content: string }> = ({ content }) => {
  const { html, dir } = useMemo(() => {
    let rendered = '';
    try {
      const sanitized = DOMPurify.sanitize(
        marked.parse(content || '', { async: false, breaks: true }) as string,
        { ADD_ATTR: ['dir'] },
      );
      rendered = postProcessBidiHtml(sanitized);
    } catch {
      rendered = '';
    }
    return { html: rendered, dir: detectTextDirection(content || '') };
  }, [content]);

  if (!html) {
    return <div className="cc-ntp-msg-body" dir={dir}>{content}</div>;
  }
  return (
    <div
      className="cc-ntp-msg-body markdown-content"
      dir={dir}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export const ChatThread: React.FC<{ messages: NtpChatMsg[] }> = ({ messages }) => {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  return (
    <div className="cc-ntp-chat" role="log" aria-live="polite">
      {messages.map((m, i) => (
        <div
          key={i}
          className={`cc-ntp-msg cc-ntp-msg--${m.role}${m.streaming ? ' is-streaming' : ''}`}
        >
          {m.role === 'user' ? (
            <div className="cc-ntp-msg-body">
              {m.content.split('\n').map((line, lineIdx) => (
                <div key={lineIdx} dir={detectTextDirection(line)}>
                  {line || '\u00A0'}
                </div>
              ))}
            </div>
          ) : (
            <AssistantBody content={m.content} />
          )}
        </div>
      ))}
      <div ref={endRef} />
    </div>
  );
};
