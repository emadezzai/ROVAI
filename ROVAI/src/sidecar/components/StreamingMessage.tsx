import React, { useMemo } from 'react';
import type { Message as MessageType } from '../state/types';
import { AgentActivity } from './AgentActivity';
import { SkillAttribution } from './SkillAttribution';
import { useConversation } from '../state/store';
import { stripShotTokens, splitRichContent } from '../lib/richContent';
import { detectTextDirection } from '../lib/bidi';
import type { Skill } from '../../shared/skills/schema';

export interface StreamingMessageProps {
  message: MessageType;
  skills?: Skill[];
}

export const StreamingMessage: React.FC<StreamingMessageProps> = ({ message, skills }) => {
  const { state } = useConversation();
  const cleanContent = stripShotTokens(message.content);
  const hasContent = cleanContent.trim().length > 0;

  const isRtl = useMemo(() => detectTextDirection(cleanContent) === 'rtl', [cleanContent]);

  const segments = useMemo(
    () => (hasContent ? splitRichContent(cleanContent, message.screenshots, message.media) : []),
    [cleanContent, hasContent, message.screenshots, message.media],
  );

  return (
    <div
      className={`message-row assistant ${isRtl ? 'is-rtl' : ''}`}
      dir={isRtl ? 'rtl' : 'auto'}
      data-message-id={message.id}
      data-role="assistant"
    >
      <div className={`message-bubble assistant ${isRtl ? 'is-rtl' : ''}`} dir={isRtl ? 'rtl' : 'auto'}>
        {message.skillAttribution && (
          <SkillAttribution attribution={message.skillAttribution} skills={skills} disabled />
        )}
        {/* One quiet status line instead of the raw tool-call feed */}
        <AgentActivity toolCalls={message.toolCalls} locale={state.locale} />

        {/* Live page frame while an agent task is running (latest only) */}
        {message.screenshots?.progress && message.status === 'streaming' && (
          <img
            className="progress-shot"
            src={message.screenshots.progress}
            alt="Agent progress"
            loading="lazy"
          />
        )}

        {hasContent ? (
          <div className={`markdown-content ${isRtl ? 'is-rtl' : ''}`} dir={isRtl ? 'rtl' : 'auto'}>
            {segments.map((seg, i) => {
              if (seg.kind === 'md') {
                return (
                  <div
                    key={`md-${i}`}
                    dir="auto"
                    // Steps are sanitized-in but not actionable yet; the completed Message
                    // turns them into clickable next-step actions once the turn finishes.
                    dangerouslySetInnerHTML={{ __html: seg.html }}
                  />
                );
              }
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
              return null;
            })}
            <span className="streaming-cursor" aria-hidden="true" />
          </div>
        ) : (
          <div className="streaming-dots" aria-label="Thinking">
            <span className="streaming-dot" />
            <span className="streaming-dot" />
            <span className="streaming-dot" />
          </div>
        )}
      </div>
    </div>
  );
};
