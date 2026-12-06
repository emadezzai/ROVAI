import { useEffect, useRef, useState } from 'react';
import { sendToSW, MSG } from '../ipc';

export interface AutosuggestItem {
  title: string;
  url: string;
  source: 'tab' | 'history' | 'bookmark';
}

interface AutosuggestResponse {
  ok?: boolean;
  suggestions?: AutosuggestItem[];
}

const DEBOUNCE_MS = 250;
const MIN_QUERY = 2;

/**
 * Debounced typeahead — asks the SW for matching open tabs, history entries and
 * bookmarks ONLY when the user explicitly prefixes with `@` (e.g. `@mobbin`)
 * or types a URL (`http://`, `https://`, `www.`), so ordinary chat questions
 * never pop up noisy browser history lists above the composer.
 */
export function useAutosuggest(query: string, enabled = true): AutosuggestItem[] {
  const [items, setItems] = useState<AutosuggestItem[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const trimmed = query.trim();

    let searchQuery = '';
    if (trimmed.startsWith('@')) {
      searchQuery = trimmed.slice(1).trim();
    } else if (/^(https?:\/\/|www\.)/i.test(trimmed)) {
      searchQuery = trimmed;
    }

    if (!enabled || searchQuery.length < MIN_QUERY) {
      // Bump seq so any in-flight request from a just-submitted message is ignored.
      seq.current += 1;
      setItems([]);
      return;
    }

    timer.current = setTimeout(() => {
      const mySeq = ++seq.current;
      void sendToSW<unknown, AutosuggestResponse>({
        type: MSG.AUTOSUGGEST,
        payload: { query: searchQuery },
      }).then((res) => {
        if (mySeq === seq.current && res?.suggestions) {
          setItems(res.suggestions);
        }
      });
    }, DEBOUNCE_MS);

    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, enabled]);

  return items;
}
