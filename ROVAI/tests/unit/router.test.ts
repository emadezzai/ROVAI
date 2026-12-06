import { describe, it, expect, vi } from 'vitest';
import { route } from '../../src/background/ipc-router';
import { MSG, categoryOf } from '../../src/shared/ipc/types';

// Mock chrome.runtime so route() can run in node
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).chrome = {
  runtime: { sendMessage: () => {} },
  storage: { session: { get: async () => ({}), set: async () => {} } },
};

describe('ipc-router', () => {
  it('PING → returns PONG payload via chat handler', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route({ type: MSG.PING }, {} as chrome.runtime.MessageSender, sendResponse);
    expect(keepOpen).toBe(true);
    // wait microtask
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledTimes(1);
    const arg = sendResponse.mock.calls[0]?.[0] as { ok?: boolean; echo?: string; type?: string };
    expect(arg.ok).toBe(true);
    expect(arg.echo).toBe('PONG');
  });

  it('pageAction.CALL_TOOL → handler echoed the type', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route(
      { type: 'CALL_TOOL', payload: { name: 'click', args: { selector: '#x' } } },
      {} as chrome.runtime.MessageSender,
      sendResponse,
    );
    expect(keepOpen).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledTimes(1);
    const arg = sendResponse.mock.calls[0]?.[0] as { ok?: boolean; echoedType?: string };
    expect(arg.ok).toBe(true);
    expect(arg.echoedType).toBe('CALL_TOOL');
  });

  it('user selection type → selection handler echoes', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route(
      {
        type: 'USER_SELECTION_CAPTURED',
        payload: { selection: { text: 'hello' } },
      },
      {} as chrome.runtime.MessageSender,
      sendResponse,
    );
    expect(keepOpen).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledTimes(1);
    const arg = sendResponse.mock.calls[0]?.[0] as { ok?: boolean; echoedType?: string };
    expect(arg.ok).toBe(true);
    expect(arg.echoedType).toBe('USER_SELECTION_CAPTURED');
  });

  it('invalid type → handler does not throw', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route(
      { type: 'TOTALLY_BOGUS_TYPE' },
      {} as chrome.runtime.MessageSender,
      sendResponse,
    );
    // unknown category returns false (sync sendResponse + no keepOpen)
    expect(typeof keepOpen).toBe('boolean');
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledTimes(1);
  });

  it('missing type → returns ok:false synchronously', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route(
      {} as { type: string },
      {} as chrome.runtime.MessageSender,
      sendResponse,
    );
    expect(keepOpen).toBe(false);
    expect(sendResponse).toHaveBeenCalledTimes(1);
    expect((sendResponse.mock.calls[0]?.[0] as { ok: boolean }).ok).toBe(false);
  });

  it('inline INLINE_ASK → routes to inline handler', async () => {
    const sendResponse = vi.fn();
    const keepOpen = await route(
      {
        type: MSG.INLINE_ASK,
        payload: {
          prompt: 'Tell me more',
          selection: { text: 'test query' },
          action: 'ask',
        },
      },
      {} as chrome.runtime.MessageSender,
      sendResponse,
    );
    expect(keepOpen).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(sendResponse).toHaveBeenCalledTimes(1);
    const arg = sendResponse.mock.calls[0]?.[0] as { ok?: boolean };
    expect(arg.ok).toBe(true);
  });

  it('categorizes SETTINGS_API_KEY_STATUS under settings and PROVIDERS_* under providers', () => {
    expect(categoryOf(MSG.SETTINGS_API_KEY_STATUS)).toBe('settings');
    for (const t of [MSG.PROVIDERS_GET, MSG.PROVIDERS_SAVE, MSG.PROVIDERS_REMOVE, MSG.PROVIDERS_SET_SLOT, MSG.PROVIDERS_TEST]) {
      expect(categoryOf(t)).toBe('providers');
    }
  });

  it('categorizes LLM_* under llm, SKILL_ACTIVATED under sidecar, and SKILL_LAUNCH/SKILL_RUN_STATE/SKILL_APPROVAL_* under skills', () => {
    expect(categoryOf(MSG.LLM_SUGGEST_PAGE)).toBe('llm');
    expect(categoryOf(MSG.LLM_TRANSLATE_PAGE)).toBe('llm');
    expect(categoryOf(MSG.LLM_TRANSLATE_CANCEL)).toBe('llm');
    expect(categoryOf(MSG.SKILL_ACTIVATED)).toBe('sidecar');
    expect(categoryOf(MSG.SKILL_RUN_STATE)).toBe('skills');
    expect(categoryOf(MSG.SKILL_APPROVAL_REQUEST)).toBe('skills');
    expect(categoryOf(MSG.SKILL_LAUNCH)).toBe('skills');
    expect(categoryOf(MSG.SKILL_APPROVAL_RESPONSE)).toBe('skills');
    expect(categoryOf(MSG.RECORDER_START)).toBe('skills');
    expect(categoryOf(MSG.RECORDER_STOP)).toBe('skills');
    expect(categoryOf(MSG.RECORDER_EVENT)).toBe('skills');
    expect(categoryOf(MSG.WORKFLOW_RUN_CONTROL)).toBe('skills');
    expect(categoryOf(MSG.SKILL_OUTPUT)).toBe('skills');
    expect(categoryOf(MSG.SKILLS_CHANGED)).toBe('skills');
  });
});
