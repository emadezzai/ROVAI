import { z } from 'zod';
import { createScopedLogger } from '../../shared/logger';
import { MSG } from '../../shared/ipc/types';
import { suggestPage, translatePage } from '../llm/gateway';

const log = createScopedLogger('handlers/llm');

const SuggestPayloadSchema = z.object({
  locale: z.enum(['ar', 'en']),
  title: z.string().max(500).optional(),
  url: z.string().max(2000).optional(),
  text: z.string().max(20000).optional(),
  selection: z.string().max(5000).optional(),
});

const TranslatePayloadSchema = z.object({
  tabId: z.number().int().positive(),
});

const translateControllers = new Map<number, AbortController>();

export async function handle(
  msg: { type: string; payload?: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`llm ${msg.type}`);

  switch (msg.type) {
    case MSG.LLM_SUGGEST_PAGE: {
      const parsed = SuggestPayloadSchema.safeParse(msg.payload);
      if (!parsed.success) {
        return { ok: false, code: 'invalid-payload', message: 'Invalid suggest payload' };
      }
      return suggestPage(parsed.data);
    }

    case MSG.LLM_TRANSLATE_PAGE: {
      const parsed = TranslatePayloadSchema.safeParse(msg.payload);
      if (!parsed.success) {
        return { ok: false, code: 'invalid-payload', message: 'Invalid tabId' };
      }
      const { tabId } = parsed.data;
      translateControllers.get(tabId)?.abort();
      const controller = new AbortController();
      translateControllers.set(tabId, controller);
      try {
        return await translatePage(tabId, controller.signal);
      } finally {
        if (translateControllers.get(tabId) === controller) {
          translateControllers.delete(tabId);
        }
      }
    }

    case MSG.LLM_TRANSLATE_CANCEL: {
      const parsed = TranslatePayloadSchema.safeParse(msg.payload);
      if (!parsed.success) {
        return { ok: false, code: 'invalid-payload', message: 'Invalid tabId' };
      }
      const controller = translateControllers.get(parsed.data.tabId);
      if (controller) {
        controller.abort();
        translateControllers.delete(parsed.data.tabId);
      }
      return { ok: true, data: {} };
    }

    default:
      return { ok: false, code: 'invalid-payload', message: `Unknown llm message: ${msg.type}` };
  }
}
