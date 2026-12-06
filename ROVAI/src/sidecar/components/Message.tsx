import React, { useMemo, useState } from 'react';
import type { Message as MessageType } from '../state/types';
import { CitationsList } from './CitationsList';
import { splitRichContent, contentToClipboard } from '../lib/richContent';
import { stepTextFrom } from '../lib/actionableSteps';
import { detectTextDirection } from '../lib/bidi';
import { QuizBlock } from './QuizBlock';
import { MermaidBlock } from './MermaidBlock';
import { detectPrompt } from '../lib/promptDetector';
import { SkillIcon } from '../../shared/ui/icons/skill-icons';
import { SkillAttribution } from './SkillAttribution';
import { SkillTable } from './SkillTable';
import { RovaiLogo } from './RovaiLogo';
import type { Skill } from '../../shared/skills/schema';

export interface MessageProps {
  message?: MessageType;
  // Direct props for testing simplicity:
  role?: MessageType['role'];
  content?: string;
  toolCalls?: MessageType['toolCalls'];
  citations?: MessageType['citations'];
  screenshots?: MessageType['screenshots'];
  media?: MessageType['media'];
  attachments?: MessageType['attachments'];
  skill?: MessageType['skill'];
  skills?: Skill[];
  onChangeSkill?: (messageId: string, skill: Skill | null) => void;
  promptTitle?: string;
  isPrompt?: boolean;
  /** Runs a "next step" the user clicked inside the answer. */
  onRunStep?: (step: string) => void;
  onChainSkill?: (skillId: string, rowsJson: string, truncatedCount: number) => void;
}

export const Message: React.FC<MessageProps> = ({
  message,
  role = message?.role ?? 'assistant',
  content = message?.content ?? '',
  citations = message?.citations,
  screenshots = message?.screenshots,
  media = message?.media,
  attachments = message?.attachments,
  skill = message?.skill,
  skills,
  onChangeSkill,
  promptTitle,
  isPrompt,
  onRunStep,
  onChainSkill,
}) => {
  const [copied, setCopied] = useState(false);

  const isRtl = useMemo(() => detectTextDirection(content) === 'rtl', [content]);

  const promptInfo = useMemo(
    () =>
      role === 'user' && content
        ? detectPrompt(content, {
            promptTitle: promptTitle ?? message?.promptTitle,
            isPrompt: isPrompt ?? message?.isPrompt,
          })
        : { isPrompt: false, title: '' },
    [role, content, promptTitle, isPrompt, message?.promptTitle, message?.isPrompt],
  );

  const segments = useMemo(
    () => (content ? splitRichContent(content, screenshots, media) : []),
    [content, screenshots, media],
  );

  const handleCopy = async () => {
    const { text, html } = contentToClipboard(content, screenshots, media);
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        /* clipboard unavailable */
      }
    }
  };

  return (
    <div
      className={`message-row ${role} ${isRtl ? 'is-rtl' : ''}`}
      dir={isRtl ? 'rtl' : 'ltr'}
      data-message-id={message?.id}
      data-role={role}
    >
      <div className={`message-bubble ${role} ${isRtl ? 'is-rtl' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
        {role === 'assistant' && (
          <div className="assistant-msg-header" dir="ltr">
            <RovaiLogo size={20} />
            <span className="assistant-msg-name">ROVAI</span>
          </div>
        )}
        {role === 'assistant' && message?.skillAttribution && (
          <SkillAttribution
            attribution={message.skillAttribution}
            skills={skills}
            onChangeSkill={
              message?.id && onChangeSkill ? (picked) => onChangeSkill(message.id, picked) : undefined
            }
          />
        )}
        {role === 'assistant' && message?.collapsed ? (
          <details className="message-collapsed" data-testid="collapsed-answer">
            <summary className="message-collapsed-summary">
              {message.skillAttribution
                ? `Previous answer (${message.skillAttribution.name})`
                : 'Previous answer'}
            </summary>
            <div className="message-collapsed-body">
              {segments.map((seg, i) =>
                seg.kind === 'md' ? (
                  <div
                    key={`cmd-${i}`}
                    className={`markdown-content ${isRtl ? 'is-rtl' : ''}`}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    dangerouslySetInnerHTML={{ __html: seg.html }}
                  />
                ) : null,
              )}
            </div>
          </details>
        ) : (
          role === 'assistant' &&
          segments.map((seg, i) => {
            if (seg.kind === 'image') {
              return (
                <img
                  key={`img-${i}`}
                  className="msg-screenshot"
                  src={seg.src}
                  alt={`Figure ${seg.n}`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              );
            }
            if (seg.kind === 'video') {
              return (
                <video
                  key={`vid-${i}`}
                  className="msg-media"
                  src={seg.src}
                  poster={seg.poster}
                  controls
                  preload="metadata"
                  playsInline
                />
              );
            }
            if (seg.kind === 'embed') {
              return (
                <div key={`emb-${i}`} className="msg-embed">
                  <iframe
                    src={seg.src}
                    title={seg.title || `Video ${seg.n}`}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              );
            }
            if (seg.kind === 'mermaid') {
              return <MermaidBlock key={`mrm-${i}`} code={seg.code} />;
            }
            if (seg.kind === 'quiz') {
              return <QuizBlock key={`qz-${i}`} questions={seg.questions} />;
            }
            return (
              <div
                key={`md-${i}`}
                className={`markdown-content ${isRtl ? 'is-rtl' : ''}`}
                dir={isRtl ? 'rtl' : 'ltr'}
                // Steps are inside sanitized HTML, so the click is delegated
                // from the container rather than bound per item.
                onClick={(e) => {
                  const step = stepTextFrom(e.target);
                  if (step) onRunStep?.(step);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  const step = stepTextFrom(e.target);
                  if (!step) return;
                  e.preventDefault();
                  onRunStep?.(step);
                }}
                dangerouslySetInnerHTML={{ __html: seg.html }}
              />
            );
          })
        )}

        {role === 'user' && (
          <>
            {skill && (
              <span className="user-skill-tag" dir="auto">
                <SkillIcon k={skill.icon} size={12} />
                /{skill.slug}
              </span>
            )}
            {attachments && attachments.length > 0 && (
              <div className="user-attachments">
                {attachments.map((att, i) => (
                  <img
                    key={i}
                    className="user-attachment-img"
                    src={att.url || att.data}
                    alt={att.name || 'attachment'}
                  />
                ))}
              </div>
            )}
            {content && (
              promptInfo.isPrompt ? (
                <details className="user-prompt-details" dir={isRtl ? 'rtl' : 'ltr'}>
                  <summary className="user-prompt-summary">
                    <span className="user-prompt-badge">
                      <span className="user-prompt-spark" aria-hidden="true">✨</span>
                      <span className="user-prompt-title">{promptInfo.title}</span>
                    </span>
                    <span className="user-prompt-chevron" aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </summary>
                  <div className="user-prompt-body" dir="auto">
                    {content}
                  </div>
                </details>
              ) : (
                <div style={{ whiteSpace: 'pre-wrap' }}>
                  {content.split('\n').map((line, lineIdx) => (
                    <div key={lineIdx} dir={detectTextDirection(line)}>
                      {line || '\u00A0'}
                    </div>
                  ))}
                </div>
              )
            )}
            {!content && skill && (
              <span className="user-skill-ran" dir="auto">
                {skill.name}
              </span>
            )}
          </>
        )}

        {/* Tool calls are an implementation detail — not shown on finished messages. */}

        {message?.skillOutput && (
          <SkillTable
            output={message.skillOutput}
            skills={skills}
            onChainSkill={onChainSkill}
            onRetry={
              onRunStep
                ? () => onRunStep('Retry producing valid structured output matching the schema.')
                : undefined
            }
          />
        )}

        {citations && citations.length > 0 && <CitationsList citations={citations} />}
      </div>

      <div className="message-meta">
        <button
          className="message-copy-btn"
          onClick={handleCopy}
          title="Copy message (with images)"
          aria-label="Copy message"
        >
          {copied ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--success)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>Copied</span>
            </span>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <span>Copy</span>
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
