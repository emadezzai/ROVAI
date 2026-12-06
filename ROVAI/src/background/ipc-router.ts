// IPC router — central dispatcher for chrome.runtime.onMessage.
//
// Routes by category prefix (pageAction.*, agent.*, …) to the matching handler
// module's `handle(msg, sender, sendResponse)` export. Returns `true` for async
// handlers so Chrome keeps the message channel open.

import { categoryOf } from '../shared/ipc/types';
import type { ScopedLogger } from '../shared/logger';
import { createScopedLogger } from '../shared/logger';

import * as pageActionHandlers from './handlers/page-action';
import * as agent from './handlers/agent';
import * as overlay from './handlers/overlay';
import * as browserTask from './handlers/browser-task';
import * as selection from './handlers/selection';
import * as tab from './handlers/tab';
import * as mcp from './handlers/mcp';
import * as voice from './handlers/voice';
import * as settings from './handlers/settings';
import * as chat from './handlers/chat';
import * as inline from './handlers/inline';
import * as llm from './handlers/llm';
import * as providers from './handlers/providers';
import * as skills from './handlers/skills';

const handlers: Record<
  string,
  { handle: (msg: { type: string; payload?: unknown }, sender: chrome.runtime.MessageSender) => Promise<unknown> | unknown }
> = {
  sidecar: { handle: chat.handle }, // sidecar opens/closes are routed to chat
  skills,
  pageAction: pageActionHandlers,
  agent,
  overlay,
  browserTask,
  selection,
  tab,
  mcp,
  dxt: mcp, // dxt install lives with mcp for now
  voice,
  settings,
  chat,
  inline,
  llm,
  providers,
  generic: chat, // PING/PONG/ACK/ERROR go through chat.handle
};

const log: ScopedLogger = createScopedLogger('router');

export function route(
  msg: { type: string; payload?: unknown; [k: string]: unknown },
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean {
  if (!msg || typeof msg.type !== 'string') {
    sendResponse({ ok: false, error: 'missing or invalid type' });
    return false;
  }

  const category = categoryOf(msg.type);
  const handler = handlers[category];

  log.debug(`recv ${msg.type} (cat=${category})`, { sender: sender.id });

  if (!handler) {
    log.warn(`unknown category for type=${msg.type}`);
    try {
      sendResponse({ ok: false, error: `unknown category: ${category}` });
    } catch {
      /* port closed */
    }
    return false;
  }

  // Async fire-and-forget; errors bubble to the sender.
  Promise.resolve(handler.handle(msg, sender))
    .then((result) => {
      try {
        sendResponse(result);
      } catch {
        /* port closed */
      }
    })
    .catch((err) => {
      log.error(`handler error for ${msg.type}`, String(err));
      try {
        sendResponse({ ok: false, error: String(err) });
      } catch {
        /* port closed */
      }
    });

  // Return true to keep the channel open for the async sendResponse above.
  return true;
}
