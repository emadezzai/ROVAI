import { createScopedLogger } from '../../../shared/logger';
import { getLLMConfig } from '../../llm/config';
import { generateFollowups } from '../../../shared/llm/followups';
import { getActiveTab, getActivePageContent } from './context';

const log = createScopedLogger('handlers/chat/followups');

export async function handleSuggestFollowups(payload: unknown): Promise<unknown> {
  const msg = { payload };
    const p = (msg.payload ?? {}) as {
      tabId?: number;
      locale?: 'ar' | 'en';
      turns?: Array<{ role?: string; content?: string }>;
    };
    const turns = (Array.isArray(p.turns) ? p.turns : []).map((t) => ({
      role: String(t.role || 'assistant'),
      content: String(t.content || ''),
    }));

    try {
      const config = await getLLMConfig();
      if (!config.configured) return { ok: false, suggestions: [], error: 'no_api_key' };

      // Page context makes the chips concrete ("compare these two plans") instead
      // of generic ("tell me more"). Missing page data is fine — it degrades to
      // conversation-only suggestions.
      let pageTitle: string | undefined;
      let pageUrl: string | undefined;
      let pageExcerpt: string | undefined;
      const tab = typeof p.tabId === 'number'
        ? await chrome.tabs.get(p.tabId).catch(() => undefined)
        : await getActiveTab();
      if (
        tab?.id != null &&
        tab.url &&
        !tab.url.startsWith('chrome://') &&
        !tab.url.startsWith('chrome-extension://')
      ) {
        pageTitle = tab.title;
        pageUrl = tab.url;
        try {
          const content = await getActivePageContent(tab.id);
          if (content.title) pageTitle = content.title;
          if (content.url) pageUrl = content.url;
          if (content.text) pageExcerpt = content.text.slice(0, 1500);
        } catch {
          /* content script not available on this page */
        }
      }

      const suggestions = await generateFollowups({
        locale: p.locale === 'en' ? 'en' : 'ar',
        pageTitle,
        pageUrl,
        pageExcerpt,
        turns,
      });
      return { ok: true, suggestions };
    } catch (err) {
      log.warn('SUGGEST_FOLLOWUPS failed:', err);
      return { ok: false, suggestions: [], error: String(err) };
    }

}
