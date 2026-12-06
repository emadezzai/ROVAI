import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Message as MessageType, QuoteComment } from '../state/types';
import { Message } from './Message';
import { StreamingMessage } from './StreamingMessage';
import { EmptyState } from './EmptyState';
import { CommentPopover } from './CommentPopover';
import { useQuoteSelection } from '../hooks/useQuoteSelection';
import { SkeletonMessage } from '../../shared/ui/Skeleton';
import { MessageRail } from './MessageRail';
import { ImageLightbox } from './ImageLightbox';
import type { Skill } from '../../shared/skills/schema';

/** Treat "within this many pixels of the end" as still following the stream. */
const STICK_THRESHOLD_PX = 80;
/** Breathing room left above a newly sent turn when it is pinned to the top. */
const TURN_TOP_GAP_PX = 12;

export interface MessageListProps {
  messages: MessageType[];
  isLoading?: boolean;
  onSelectSuggestion?: (prompt: string, opts?: { readOnly?: boolean }) => void;
  locale?: 'ar' | 'en';
  /** Called when the user finishes writing a comment on a quoted passage. */
  onAddComment?: (comment: QuoteComment) => void;
  /** Runs a "next step" clicked inside an answer. */
  onRunStep?: (step: string) => void;
  skills?: Skill[];
  onChangeSkill?: (messageId: string, skill: Skill | null) => void;
  onChainSkill?: (skillId: string, rowsJson: string, truncatedCount: number) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isLoading,
  onSelectSuggestion,
  locale = 'ar',
  onAddComment,
  onRunStep,
  skills,
  onChangeSkill,
  onChainSkill,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { selection, clear } = useQuoteSelection(scrollRef, Boolean(onAddComment));

  // "Following" lives in a ref, not state: the anchor effect below turns it off
  // and the stick effect right after must see that immediately, in the same
  // commit. The state is only what the jump button renders from.
  const followRef = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; alt?: string } | null>(null);

  const handleListClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLImageElement &&
      target.src &&
      !target.closest('.rovai-brand-mark')
    ) {
      e.preventDefault();
      e.stopPropagation();
      setLightboxImg({ src: target.src, alt: target.alt });
    }
  }, []);

  const setFollowing = useCallback((following: boolean) => {
    followRef.current = following;
    setShowJump(!following);
  }, []);

  const scrollTo = useCallback((top: number, behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    // jsdom (and older engines) have no Element.scrollTo.
    if (typeof el.scrollTo === 'function') el.scrollTo({ top, behavior });
    else el.scrollTop = top;
  }, []);

  const jumpToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    scrollTo(el.scrollHeight);
    setFollowing(true);
  }, [scrollTo, setFollowing]);

  // Reading further up means the reader left the live edge on purpose.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      setFollowing(distance <= STICK_THRESHOLD_PX);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [setFollowing]);

  const visibleMessages = useMemo(() => messages.filter((m) => !m.hidden), [messages]);

  const lastMessage = visibleMessages[visibleMessages.length - 1];
  const lastId = lastMessage?.id;
  const lastRole = lastMessage?.role;

  // A turn the user just sent is pinned by its TOP edge and following stops, so
  // the answer is read from its first line down instead of the view chasing the
  // last token to the bottom. Also anchor the start of a streaming assistant turn
  // so the user reads from the beginning of the generated text.
  const anchoredIdRef = useRef<string | null | undefined>(undefined);
  const shouldAnchor =
    lastId != null &&
    (lastRole === 'user' || (lastRole === 'assistant' && lastMessage?.status === 'streaming'));
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (anchoredIdRef.current === undefined) {
      // First paint: a restored thread just opens at its end.
      anchoredIdRef.current = lastId ?? null;
      return;
    }
    if (!shouldAnchor || anchoredIdRef.current === lastId) return;
    anchoredIdRef.current = lastId;

    // Matched by dataset rather than a selector: message ids are generated
    // strings, and CSS.escape is not available everywhere.
    const row = Array.from(el.children).find(
      (child) => (child as HTMLElement).dataset?.messageId === lastId,
    ) as HTMLElement | undefined;
    if (!row) {
      scrollTo(el.scrollHeight);
      return;
    }
    scrollTo(Math.max(0, row.offsetTop - el.offsetTop - TURN_TOP_GAP_PX));
    setFollowing(false);
  }, [lastId, lastRole, shouldAnchor, scrollTo, setFollowing]);

  // Follow the stream only while the reader is still at the live edge.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !followRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isLoading]);

  if (isLoading && visibleMessages.length === 0) {
    return (
      <div className="message-list" ref={scrollRef} data-testid="message-list-loading">
        <SkeletonMessage role="user" />
        <SkeletonMessage role="assistant" />
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="message-list" ref={scrollRef}>
        <EmptyState onSelectSuggestion={onSelectSuggestion} />
      </div>
    );
  }

  return (
    <>
      <div className="message-list-wrapper">
        <div className="message-list" ref={scrollRef} onClick={handleListClick}>
          {visibleMessages.map((msg) =>
            msg.status === 'streaming' ? (
              <StreamingMessage key={msg.id} message={msg} skills={skills} />
            ) : (
              <Message
                key={msg.id}
                message={msg}
                skills={skills}
                onChangeSkill={onChangeSkill}
                onRunStep={onRunStep}
                onChainSkill={onChainSkill}
              />
            ),
          )}
        </div>
        <MessageRail messages={visibleMessages} scrollRef={scrollRef} scrollTo={scrollTo} locale={locale} />
      </div>

      {showJump && visibleMessages.length > 0 && (
        <button
          type="button"
          className="jump-to-latest"
          onClick={jumpToLatest}
          title={locale === 'ar' ? 'انزل لآخر رسالة' : 'Jump to latest'}
          aria-label={locale === 'ar' ? 'انزل لآخر رسالة' : 'Jump to latest'}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14" />
            <path d="m19 12-7 7-7-7" />
          </svg>
        </button>
      )}

      {selection && onAddComment && (
        <CommentPopover
          // Re-key per passage so a new selection starts with an empty note
          // instead of inheriting the previous draft.
          key={`${selection.messageId ?? ''}:${selection.text}`}
          selection={selection}
          locale={locale}
          onCancel={clear}
          onSubmit={(comment) => {
            onAddComment({
              id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              quote: selection.text,
              comment,
              messageId: selection.messageId,
              role: selection.role as QuoteComment['role'],
            });
            window.getSelection?.()?.removeAllRanges();
            clear();
          }}
        />
      )}
      <ImageLightbox
        src={lightboxImg?.src ?? null}
        alt={lightboxImg?.alt}
        locale={locale}
        onClose={() => setLightboxImg(null)}
      />
    </>
  );
};
