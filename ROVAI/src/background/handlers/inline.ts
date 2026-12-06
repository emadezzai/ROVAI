import type Anthropic from '@anthropic-ai/sdk';
import { createScopedLogger } from '../../shared/logger';
import { broadcast } from '../state';
import { MSG } from '../../shared/ipc/types';
import { openSidePanelForTab, openSidecarFallbackWindow } from '../sidepanel';
import { addMemory } from '../../shared/storage/memories';
import { stream } from '../../shared/llm/stream';
import { buildSystemPrompt } from '../../shared/llm/prompts';
import { getLLMConfig } from '../llm/config';

const log = createScopedLogger('handlers/inline');

export interface InlinePayload {
  prompt?: string;
  selection?: {
    text: string;
    url?: string;
    title?: string;
    rect?: { x: number; y: number; width?: number; height?: number };
  };
  action?: string;
}

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`inline ${msg.type}`, msg.payload);

  if (msg.type === MSG.INLINE_ASK) {
    const payload = msg.payload as InlinePayload | undefined;

    // 1. Fire sidePanel.open() first before any await so any available gesture is preserved.
    let opening: Promise<boolean> | null =
      sender?.tab?.id != null ? openSidePanelForTab(sender.tab.id) : null;

    // 2. Broadcast to connected sidecar ports
    const sentCount = broadcast('sidecar', {
      type: MSG.INLINE_ASK,
      payload,
    });

    // 3. Persist selection (and pendingQuickAsk when no sidecar port is connected yet)
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      const toStore: Record<string, unknown> = {};
      if (payload?.selection) {
        toStore.currentSelection = payload.selection;
      }
      if (sentCount === 0 && payload?.prompt) {
        toStore.pendingQuickAsk = {
          ts: Date.now(),
          prompt: payload.prompt,
          selection: payload.selection,
        };
      }
      if (Object.keys(toStore).length > 0) {
        try {
          await chrome.storage.session.set(toStore);
        } catch (err) {
          log.warn('Failed to persist inline state to storage.session:', err);
        }
      }
    }

    // 4. Fallback tab lookup if sender had no tabId
    if (!opening && typeof chrome !== 'undefined' && chrome.tabs?.query) {
      try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id != null) opening = openSidePanelForTab(activeTab.id);
      } catch (err) {
        log.warn('Failed to open sidePanel:', err);
      }
    }
    let opened = opening ? await opening.catch(() => false) : false;

    // 4b. If Chrome blocked sidePanel.open() from a content-script click and no Sidecar
    // is connected, automatically open the full ROVAI Sidecar in a docked popup window
    // (pendingQuickAsk is already staged above, so it executes immediately on mount).
    if (!opened && sentCount === 0) {
      opened = await openSidecarFallbackWindow(sender?.tab?.id);
    }

    // 5. Fallback runtime broadcast only when no sidecar port was connected (avoids double-sending)
    if (sentCount === 0) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({
            type: MSG.INLINE_ASK,
            payload,
          }).catch(() => {});
        }
      } catch {
        // Ignore if no runtime receiver is currently active
      }
    }

    return { ok: true, opened, forwardedToSidecar: sentCount > 0, payload };
  }

  // Fast on-page inline answer when the Sidecar is not open (so inline popover
  // buttons give an instant answer right on the page instead of a dead end).
  if (msg.type === 'INLINE_QUICK_REPLY') {
    const payload = msg.payload as InlinePayload | undefined;
    const prompt = String(payload?.prompt ?? '').trim();
    if (!prompt) return { ok: false, error: 'Prompt is required' };

    const config = await getLLMConfig();
    if (!config.configured) {
      return {
        ok: false,
        code: 'no-key',
        error: 'Please add an AI provider in ROVAI Settings → Providers first.',
      };
    }

    try {
      const response = await stream({
        slot: 'fast',
        systemPrompt: buildSystemPrompt({
          mode: 'inline',
          selection: payload?.selection?.text,
        }),
        messages: [{ role: 'user', content: prompt }],
        tools: [],
      });
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();
      return { ok: true, text: text || 'No response received.' };
    } catch (err) {
      log.warn('INLINE_QUICK_REPLY failed:', err);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  // "Replace in place": rewrite the selected text with the model and push the
  // result back to the content script via INSERT_INLINE_TEXT. No sidecar.
  if (msg.type === 'INLINE_REPLACE') {
    const text = String((msg.payload as { text?: string } | undefined)?.text ?? '').trim();
    const tabId = sender?.tab?.id;
    if (!text || tabId == null) {
      return { ok: false, error: 'missing text or tab' };
    }

    try {
      const response = await stream({
        slot: 'fast',
        messages: [{ role: 'user', content: `Rewrite this to be clearer. Reply with ONLY the rewritten text, no commentary:\n\n${text}` }],
        tools: [],
      });
      const rewritten = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim();

      const insertRes = await chrome.tabs.sendMessage(tabId, {
        type: MSG.INSERT_INLINE_TEXT,
        payload: { text: rewritten },
      });
      return { ok: true, inserted: insertRes?.ok === true, text: rewritten };
    } catch (err) {
      log.warn('INLINE_REPLACE failed:', err);
      return { ok: false, error: String(err) };
    }
  }

  // "Remember this" — store the selection as a user memory without opening the
  // sidecar.
  if (msg.type === 'INLINE_REMEMBER') {
    const p = msg.payload as { text?: string; url?: string } | undefined;
    const text = (p?.text ?? '').trim();
    if (!text) return { ok: false, error: 'empty selection' };
    try {
      const mem = await addMemory(text, p?.url ? [new URL(p.url).hostname] : [], 'user');
      return { ok: true, id: mem.id };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  if (msg.type === MSG.INLINE_CLOSE || msg.type === MSG.INLINE_OPEN) {
    return { ok: true, type: msg.type };
  }

  return { ok: true, echoedType: msg.type, payload: msg.payload };
}
