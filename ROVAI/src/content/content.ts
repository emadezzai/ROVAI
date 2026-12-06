// Content script entry — installs selection capture, tool receiver,
// DOM action executor, and exposes a window.__rovaiContent debug surface.

import { installSelectionCapture } from './selection';
import { activateScreenshotTool } from './screenshot-tool';
import { getContent, serializePage } from './serialize';
import { resolveElement } from './resolve-element';
import { ACTIONS, execute } from './actions/index';
import { initInlineAssistant } from '../inline/inline';
import { MSG } from '../shared/ipc/types';
import { extractTextNodes, applyTranslation } from './translate';
import { docsGetSelection, docsWriteText, isGoogleDocsPage } from './gdocs-bridge';
import {
  initTranscriptHelper,
  isYouTubeHost,
  fetchYouTubeTranscript,
  ensureTranscriptRoot,
  extractTranscriptSegments,
} from './transcript';

const uninstallSelection = installSelectionCapture();
const uninstallInline = initInlineAssistant();
const uninstallTranscript = isYouTubeHost() ? initTranscriptHelper() : () => {};

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return false;

  switch (msg.type) {
    case MSG.VIDEO_TRANSCRIPT_REQ: {
      // Feature 006: return the current video's TIMED transcript segments —
      // timedtext json3 first (reliable, locale-agnostic), then the rendered
      // transcript panel as a fallback (its timestamps are parsed too).
      void (async () => {
        try {
          let segments = await fetchYouTubeTranscript();
          if (!segments) {
            const root = await ensureTranscriptRoot();
            segments = root ? extractTranscriptSegments(root) : null;
          }
          sendResponse(
            segments && segments.length
              ? { ok: true, segments }
              : { ok: true, segments: null, reason: 'missing' },
          );
        } catch (err) {
          sendResponse({ ok: false, reason: 'error', error: String(err) });
        }
      })();
      return true;
    }
    case MSG.GET_CONTENT: {
      const content = getContent();
      sendResponse({ ok: true, ...content });
      return false;
    }
    case MSG.CAPTURE_FULL_SCREENSHOT:
    case MSG.CAPTURE_PARTIAL_SCREENSHOT:
    case MSG.CAPTURE_VISIBLE_TAB: {
      activateScreenshotTool();
      sendResponse({ ok: true, toolActivated: true });
      return false;
    }
    case MSG.TRANSLATE_PAGE: {
      const { texts } = extractTextNodes();
      sendResponse({ ok: true, texts });
      return false;
    }
    case MSG.APPLY_TRANSLATION: {
      const result = applyTranslation(msg.translations);
      sendResponse({ ok: true, ...result });
      return false;
    }
    case 'GDOCS_OP': {
      // Google Docs canvas ops, bridged to the main-world shim.
      if (!isGoogleDocsPage()) {
        sendResponse({ ok: false, error: 'not a Google Docs page' });
        return false;
      }
      const op = String(msg.payload?.op ?? '');
      const run =
        op === 'getSelection'
          ? docsGetSelection()
          : op === 'writeText'
            ? docsWriteText(String(msg.payload?.text ?? ''))
            : Promise.resolve(null);
      run.then((result) => sendResponse({ ok: result !== null && result !== false, result }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }
    case MSG.CALL_TOOL: {
      const action = msg.payload?.action ?? msg.payload?.name;
      const args = msg.payload?.args ?? {};
      execute(action, args)
        .then((result) => {
          sendResponse({
            ok: true,
            received: true,
            payload: msg.payload,
            ...(typeof result === 'object' && result !== null ? result : { result }),
          });
        })
        .catch((err) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
            received: true,
            payload: msg.payload,
          });
        });
      return true; // async
    }
    case MSG.LEFT_CLICK:
    case MSG.DOUBLE_CLICK:
    case MSG.TRIPLE_CLICK:
    case MSG.RIGHT_CLICK:
    case MSG.TYPE:
    case MSG.SCROLL:
    case MSG.SCROLL_TO:
    case MSG.SELECT:
    case MSG.WAIT: {
      const actionMap: Record<string, string> = {
        [MSG.LEFT_CLICK]: 'click',
        [MSG.DOUBLE_CLICK]: 'doubleClick',
        [MSG.TRIPLE_CLICK]: 'tripleClick',
        [MSG.RIGHT_CLICK]: 'rightClick',
        [MSG.TYPE]: 'type',
        [MSG.SCROLL]: 'scroll',
        [MSG.SCROLL_TO]: 'scrollTo',
        [MSG.SELECT]: 'select',
        [MSG.WAIT]: 'wait',
      };
      const action = actionMap[msg.type];
      execute(action, msg.payload)
        .then(sendResponse)
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }
    default:
      return false;
  }
});

// Expose a debug surface for DevTools / tests
(window as unknown as { __rovaiContent?: unknown }).__rovaiContent = {
  serialize: serializePage,
  resolve: resolveElement,
  screenshot: activateScreenshotTool,
  uninstallSelection,
  uninstallInline,
  uninstallTranscript,
  actions: ACTIONS,
  execute,
};
