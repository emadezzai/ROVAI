// Content script integration for the Inline Assistant

import { showPopover, hidePopover, showInlineResultCard, type SelectionRect } from './popover';
import { buildPrompt, INLINE_ACTIONS, resolveInlineSkillActions, siteActions } from './actions';
import { sendInlineAsk } from './ipc';
import { editableFromSelection, insertText, type EditableTarget } from './insert';
import { findTranscriptRoot, extractTranscript, extractChapters } from '../content/transcript';
import { showPageToast } from '../content/page-toast';
import type { SelectionPayload } from '../content/selection';
import { MSG } from '../shared/ipc/types';
import { BUILTIN_SKILLS } from '../shared/skills/builtins';
import { readSurfaceCache, readSurfaceOrder, type SurfaceSkillSummary } from '../shared/skills/surfaces';

// Snapshot of the editable element the last selection was made in, so an
// INSERT_INLINE_TEXT arriving later still lands in the right place.
let lastEditable: EditableTarget | null = null;

export function getLastEditable(): EditableTarget | null {
  return lastEditable;
}

function notifySidecarHint(res: { ok?: boolean; opened?: boolean; forwardedToSidecar?: boolean } | undefined): void {
  if (!res || res.ok === false) {
    showPageToast('ROVAI could not run this action — refresh the page and try again.');
    return;
  }
  if (!res.opened && !res.forwardedToSidecar) {
    showPageToast('Ready in ROVAI — click the ROVAI icon (or ⌘⇧Y / Ctrl+Shift+Y) to open the side panel.');
  }
}

async function runQuickInlineCard(
  title: string,
  prompt: string,
  selection: SelectionPayload,
  action: string,
): Promise<void> {
  const rect: SelectionRect = selection.rect ?? { x: 24, y: 24, width: 100, height: 20 };
  showInlineResultCard({ rect, title, loading: true });
  try {
    const reply = (await chrome.runtime.sendMessage({
      type: MSG.INLINE_QUICK_REPLY,
      payload: { prompt, selection, action },
    })) as { ok?: boolean; text?: string; error?: string } | undefined;
    if (reply?.ok && reply.text) {
      showInlineResultCard({ rect, title, text: reply.text });
    } else {
      showInlineResultCard({
        rect,
        title,
        error: reply?.error || 'Could not get a response from ROVAI.',
      });
    }
  } catch {
    showInlineResultCard({
      rect,
      title,
      error: 'ROVAI disconnected — refresh this page and try again.',
    });
  }
}

export async function handleAction(
  action: string,
  selection: SelectionPayload,
): Promise<void> {
  hidePopover();

  // "Remember this": persist the selection as a user memory without opening
  // the sidecar.
  if (action === 'remember') {
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'INLINE_REMEMBER',
        payload: { text: selection.text.slice(0, 1000), url: selection.url },
      })) as { ok?: boolean } | undefined;
      showPageToast(res?.ok ? 'Saved to ROVAI memory.' : 'Could not save to ROVAI memory.');
    } catch {
      showPageToast('ROVAI disconnected — refresh this page and try again.');
    }
    return;
  }

  if (action === 'youtube_summary') {
    // Pull the transcript panel if it's on the page; chapters give the model
    // section boundaries so the summary can cite timestamps.
    let transcript = '';
    try {
      const root = findTranscriptRoot();
      if (root) transcript = extractTranscript(root).slice(0, 40000);
    } catch {
      /* no transcript DOM */
    }
    let chapters = '';
    try {
      const ch = extractChapters();
      if (ch.length) {
        chapters =
          '\n\nChapters:\n' +
          ch.map((c) => `- ${Math.floor(c.time / 60)}:${String(Math.floor(c.time % 60)).padStart(2, '0')} ${c.title}`).join('\n');
      }
    } catch {
      /* no chapters */
    }
    const title = selection.title || document.title || '';
    const prompt = transcript
      ? `Summarize this YouTube video with a timestamped section list, then key takeaways.\n\nTitle: ${title}\nURL: ${selection.url}${chapters}\n\nTranscript:\n${transcript}`
      : `Summarize this YouTube video — use the transcript if the page exposes one, otherwise base it on the title and description.\n\nTitle: ${title}\nURL: ${selection.url}${chapters}`;
    const res = await sendInlineAsk({ prompt, selection, action });
    if (!res?.opened && !res?.forwardedToSidecar) {
      await runQuickInlineCard('Summarize video', prompt, selection, action);
    }
    return;
  }

  if (action.startsWith('skill:')) {
    const skillId = action.slice('skill:'.length);
    const slug = skillId.includes(':') ? skillId.split(':')[1] : skillId;
    try {
      const res = (await chrome.runtime.sendMessage({
        type: MSG.SKILL_LAUNCH,
        payload: {
          skillId,
          ctx: { kind: 'selection', text: selection.text },
        },
      })) as { ok?: boolean; opened?: boolean; forwardedToSidecar?: boolean } | undefined;
      if (!res?.opened && !res?.forwardedToSidecar) {
        const fallbackPrompt = buildPrompt(slug, selection.text);
        await runQuickInlineCard(slug, fallbackPrompt, selection, slug);
      }
    } catch {
      showPageToast('ROVAI disconnected — refresh this page and try again.');
    }
    return;
  }

  if (action === 'skills_more') {
    try {
      const res = (await chrome.runtime.sendMessage({ type: MSG.ROVAI_OPEN_SIDECAR })) as
        | { ok?: boolean; opened?: boolean }
        | undefined;
      notifySidecarHint(res);
    } catch {
      showPageToast('ROVAI disconnected — refresh this page and try again.');
    }
    return;
  }

  if (action === 'replace') {
    // Rewrite in place: the SW runs the model and replies with INSERT_INLINE_TEXT.
    if (!lastEditable) return;
    showPageToast('Rewriting selection…', 3000);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'INLINE_REPLACE',
        payload: { text: selection.text },
      })) as { ok?: boolean } | undefined;
      if (!res?.ok) showPageToast('Could not rewrite selection.');
    } catch {
      showPageToast('ROVAI disconnected — refresh this page and try again.');
    }
    return;
  }

  const prompt = buildPrompt(action, selection.text);

  const res = await sendInlineAsk({
    prompt,
    selection,
    action,
  });
  if (!res?.opened && !res?.forwardedToSidecar) {
    await runQuickInlineCard(action, prompt, selection, action);
  }
}

export interface InlineAssistantOptions {
  minChars?: number;
}

export function initInlineAssistant(options: InlineAssistantOptions = {}): () => void {
  const minChars = options.minChars ?? 1;
  let activeSelection: SelectionPayload | null = null;

  // Listen for selection changes dispatched by selection.ts or custom events
  let inlineSkillActions: SurfaceSkillSummary[] = resolveInlineSkillActions(BUILTIN_SKILLS, { inline: [], ntp: [] });
  const refreshInlineSkills = () => {
    void Promise.all([readSurfaceCache(), readSurfaceOrder()]).then(([cache, order]) => {
      const source = cache.length > 0 ? cache : BUILTIN_SKILLS;
      inlineSkillActions = resolveInlineSkillActions(
        source,
        order,
        typeof location !== 'undefined' ? location.href : undefined,
      );
    }).catch(() => {});
  };
  refreshInlineSkills();
  const onStorageChanged = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area === 'local' && (changes['skills.surfaceCache'] || changes['skills.surfaceOrder'])) {
      refreshInlineSkills();
    }
  };
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }

  const onSelectionCaptured = (payload: SelectionPayload | null) => {
    const r = payload?.rect;
    const hasVisibleRect = Boolean(r && ((r.width ?? 0) > 0 || (r.height ?? 0) > 0));
    if (!payload || !payload.text || payload.text.trim().length < minChars || !hasVisibleRect) {
      activeSelection = null;
      hidePopover();
      return;
    }

    activeSelection = payload;
    const capturedSelection = payload;
    lastEditable = editableFromSelection();
    const skillButtons = inlineSkillActions.map((s) => ({ id: s.id, slug: s.slug, name: s.name }));
    const skillSlugs = new Set(skillButtons.map((s) => s.slug));
    const filteredLegacyActions = [
      ...INLINE_ACTIONS.filter((a) => !skillSlugs.has(a)),
      ...(lastEditable ? (['replace'] as const) : []),
      ...siteActions(payload.url || ''),
      'skills_more',
    ];
    showPopover({
      rect: payload.rect as SelectionRect,
      actions: filteredLegacyActions,
      skillActions: skillButtons,
      onAction: (action: string) => {
        if (selectionShowTimer) {
          clearTimeout(selectionShowTimer);
          selectionShowTimer = null;
        }
        void handleAction(action, activeSelection ?? capturedSelection);
      },
    });
  };

  // Runtime message listener in case USER_SELECTION_CAPTURED is routed back or sent from page
  const messageListener = (
    msg: { type?: string; payload?: { selection?: SelectionPayload; text?: string } },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (r?: unknown) => void,
  ) => {
    if (msg?.type === MSG.USER_SELECTION_CAPTURED) {
      onSelectionCaptured(msg.payload?.selection ?? null);
      return;
    }
    if (msg?.type === MSG.INSERT_INLINE_TEXT) {
      const ok = insertText(lastEditable, String(msg.payload?.text ?? ''));
      sendResponse({ ok });
      return;
    }
  };

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener(messageListener);
  }

  // Also hook into native selectionchange / mouseup to handle local UI directly
  const onMouseUp = (e?: Event) => {
    try {
      if (selectionShowTimer) {
        clearTimeout(selectionShowTimer);
        selectionShowTimer = null;
      }
      // Never re-render/recreate popover buttons on mouseup inside the popover itself;
      // recreating .cc-inline-skill-btn nodes on mouseup destroys the clicked button before click fires.
      if (e?.target instanceof Node) {
        const popover = document.getElementById('rovai-inline-popover');
        if (popover && popover.contains(e.target)) {
          return;
        }
      }
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        activeSelection = null;
        hidePopover();
        return;
      }
      const text = sel.toString().trim();
      if (text.length < minChars) {
        activeSelection = null;
        hidePopover();
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const payload: SelectionPayload = {
        text,
        html: '',
        url: typeof location !== 'undefined' ? location.href : '',
        timestamp: Date.now(),
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        title: typeof document !== 'undefined' ? document.title : '',
      };
      onSelectionCaptured(payload);
    } catch {
      // ignore in environments without full window/selection support
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Esc') {
      return;
    }
    onMouseUp(e);
  };

  let selectionShowTimer: ReturnType<typeof setTimeout> | null = null;
  const onSelectionChange = () => {
    try {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0 || sel.toString().trim().length < minChars) {
        if (selectionShowTimer) {
          clearTimeout(selectionShowTimer);
          selectionShowTimer = null;
        }
        activeSelection = null;
        hidePopover();
        return;
      }
      // Fallback for sites (e.g. YouTube) where mouseup is swallowed or selection
      // completes via triple-click/keyboard: show the popover after a short settle.
      if (selectionShowTimer) clearTimeout(selectionShowTimer);
      selectionShowTimer = setTimeout(() => {
        selectionShowTimer = null;
        onMouseUp();
      }, 220);
    } catch {
      // ignore
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('mouseup', onMouseUp, true);
    document.addEventListener('keyup', onKeyUp, true);
    document.addEventListener('selectionchange', onSelectionChange, true);
  }

  return () => {
    if (selectionShowTimer) {
      clearTimeout(selectionShowTimer);
      selectionShowTimer = null;
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(onStorageChanged);
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.removeListener(messageListener);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('mouseup', onMouseUp, true);
      document.removeEventListener('keyup', onKeyUp, true);
      document.removeEventListener('selectionchange', onSelectionChange, true);
    }
    hidePopover();
  };
}
