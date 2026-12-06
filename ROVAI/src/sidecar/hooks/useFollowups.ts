import { useCallback, useEffect, useRef, useState } from 'react';
import { sendToSW, MSG } from '../ipc';
import type { Message } from '../state/types';
import type { Followup } from '../../shared/llm/followups';

export interface FollowupsResult {
  suggestions: Followup[];
  loading: boolean;
  /** Drops the current chips — call after one is used. */
  dismiss: () => void;
}

const SETTLE_MS = 600;

/**
 * Asks the worker for four next steps once a turn has settled. Runs at most
 * once per assistant answer: the chips are keyed by the last message id, so a
 * re-render (or a tab switch back) reuses what we already fetched.
 */
export function useFollowups(
  messages: Message[],
  isStreaming: boolean,
  locale: 'ar' | 'en',
  tabId: number | null,
  enabled = true,
): FollowupsResult {
  const [suggestions, setSuggestions] = useState<Followup[]>([]);
  const [loading, setLoading] = useState(false);
  const fetchedKeyRef = useRef<string | null>(null);
  const dismissedKeyRef = useRef<string | null>(null);

  const last = messages[messages.length - 1];
  const ready =
    enabled &&
    !isStreaming &&
    !!last &&
    last.role === 'assistant' &&
    last.status === 'complete' &&
    last.content.trim().length > 0;
  const key = ready ? `${last.id}:${locale}` : '';

  useEffect(() => {
    if (!key) {
      setSuggestions([]);
      return;
    }
    if (fetchedKeyRef.current === key || dismissedKeyRef.current === key) return;

    let cancelled = false;
    fetchedKeyRef.current = key;
    setLoading(true);

    // A short settle window keeps us from firing while the last tokens land.
    const timer = setTimeout(async () => {
      try {
        const res = (await sendToSW({
          type: MSG.SUGGEST_FOLLOWUPS,
          payload: {
            tabId: tabId ?? undefined,
            locale,
            turns: messages
              .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content.trim())
              .slice(-6)
              .map((m) => ({ role: m.role, content: m.content })),
          },
        })) as { ok?: boolean; suggestions?: Followup[] } | null;

        if (cancelled) return;
        setSuggestions(Array.isArray(res?.suggestions) ? res.suggestions : []);
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, SETTLE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setLoading(false);
    };
    // `messages` is intentionally not a dependency: the key already changes
    // whenever a new assistant answer completes, and re-running on every token
    // would refetch mid-stream.
  }, [key, locale, tabId]);

  const dismiss = useCallback(() => {
    dismissedKeyRef.current = key || dismissedKeyRef.current;
    setSuggestions([]);
  }, [key]);

  return { suggestions, loading, dismiss };
}
