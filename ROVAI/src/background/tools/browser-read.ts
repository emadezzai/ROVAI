import { register } from './registry';
import { noTabError, type ToolContext } from './context';
import { MSG } from '../../shared/ipc/types';
import { injectMetadata } from '../capture/metadata-injection';
import { getPageText } from '../capture/page-html';
import { getPageStructure, getAccessibilityTree, getDomSnapshot } from '../capture/page-structure';
import { siphonHydration, printMediaText } from '../capture/siphon';

export async function waitForTabReady(tabId: number, timeoutMs = 10_000): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.get) return;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status && tab.status !== 'loading') return;
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Tab ${tabId} did not become ready within ${timeoutMs}ms`);
}

export const BROWSER_READ_SCHEMA = {
  description:
    'Read the text and structured DOM content of the active web page. ' +
    'Returns hydration data (__NEXT_DATA__ etc.) and JSON-LD when present. ' +
    'Set mode:"print" for a print-stylesheet-stripped extraction (removes ads/paywalls).',
  input_schema: {
    type: 'object' as const,
    properties: {
      tabId: { type: 'number' },
      max_chars: { type: 'number', default: 50000 },
      mode: { type: 'string', enum: ['auto', 'print'], default: 'auto' },
    },
  },
};

export async function browserReadHandler(
  args: { tabId?: number; maxLength?: number; max_chars?: number; mode?: string; maxDepth?: number; include_dom_snapshot?: boolean; include_accessibility?: boolean },
  ctx: ToolContext,
): Promise<unknown> {
  await ctx.updateStatus('Reading_page');

  const targetTabId = await ctx.resolveTabId({ tabId: args?.tabId });
  if (!targetTabId) {
    return { ok: false, error: noTabError(ctx, args?.tabId, 'No active tab found to read') };
  }

  try {
    await waitForTabReady(targetTabId);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  const maxChars = args?.max_chars || 50000;
  const mode = args?.mode === 'print' ? 'print' : 'auto';

  // Cheap structured-data siphon runs in parallel with the DOM read.
  const hydrationPromise = siphonHydration(targetTabId);

  if (typeof chrome !== 'undefined' && chrome.tabs?.sendMessage) {
    try {
      let response = await chrome.tabs.sendMessage(targetTabId, {
        type: MSG.GET_CONTENT,
      });

      if (response && response.ok) {
        // SPAs can report a ready document before their content is painted.
        // Retry short/empty content instead of returning a false observation.
        if ((response.innerText || '').trim().length < 250) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          try {
            const retry = await chrome.tabs.sendMessage(targetTabId, { type: MSG.GET_CONTENT });
            if (retry?.ok && (retry.innerText || '').trim().length > (response.innerText || '').trim().length) {
              response = retry;
            }
          } catch {
            /* keep the first response */
          }
        }

        // Print-mode: re-read the text under @media print stylesheets.
        let rawText = response.innerText || '';
        if (mode === 'print') {
          rawText = (await printMediaText(targetTabId, maxChars)) ?? rawText;
        }
        let text = rawText;
        if (text.length > maxChars) {
          text = text.slice(0, maxChars) + '\n... [content truncated]';
        }

        const includeSnapshot = Boolean(args?.include_dom_snapshot);
        const includeAx = Boolean(args?.include_accessibility);
        const [metadata, hydration, accessibility, domSnapshot] = await Promise.all([
          injectMetadata(targetTabId),
          hydrationPromise,
          includeAx ? getAccessibilityTree(targetTabId).catch(() => []) : Promise.resolve([]),
          includeSnapshot ? getDomSnapshot(targetTabId).catch(() => null) : Promise.resolve(null),
        ]);

        return {
          ok: true,
          url: response.url,
          title: response.title,
          text,
          structured: response.structured,
          accessibility,
          domSnapshot,
          metadata,
          ...(response.jsonLd ? { jsonLd: response.jsonLd } : {}),
          ...(Object.keys(hydration).length ? { hydration } : {}),
        };
      }
    } catch {
      // Content script may not be ready or injected, fallback to scripting capture
    }
  }

  try {
    const includeSnapshot = Boolean(args?.include_dom_snapshot);
    const includeAx = Boolean(args?.include_accessibility);
    const [text, structured, metadata, hydration, accessibility, domSnapshot] = await Promise.all([
      getPageText(targetTabId),
      getPageStructure(targetTabId),
      injectMetadata(targetTabId),
      hydrationPromise,
      includeAx ? getAccessibilityTree(targetTabId).catch(() => []) : Promise.resolve([]),
      includeSnapshot ? getDomSnapshot(targetTabId).catch(() => null) : Promise.resolve(null),
    ]);

    let slicedText = text || '';
    if (slicedText.length > maxChars) {
      slicedText = slicedText.slice(0, maxChars) + '\n... [content truncated]';
    }

    if (!slicedText && !metadata?.url && !structured) {
      return {
        ok: false,
        error: 'Unable to read page content (page may be restricted, protected, or not loaded).',
      };
    }

    return {
      ok: true,
      url: metadata?.url || '',
      title: metadata?.title || '',
      text: slicedText,
      structured,
      accessibility,
      domSnapshot,
      metadata,
      ...(Object.keys(hydration).length ? { hydration } : {}),
    };
  } catch (err) {
    ctx.log('warn', 'browser_read fallback error', err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}


register('browser_read', BROWSER_READ_SCHEMA, browserReadHandler);
