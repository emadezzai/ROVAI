import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { Providers } from '../../src/options/sections/Providers';
import { Provider as ProviderStep } from '../../src/onboarding/steps/Provider';
import { MSG } from '../../src/shared/ipc/types';
import type { PublicState } from '../../src/shared/providers/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fakeBackground(initial: PublicState = { entries: [], slots: {} }) {
  let state = structuredClone(initial);
  const calls: Array<{ type: string; payload: any }> = [];
  const send = vi.fn(async (msg: { type: string; payload?: any }) => {
    calls.push({ type: msg.type, payload: msg.payload });
    switch (msg.type) {
      case MSG.PROVIDERS_GET:
        return { ok: true, data: state };
      case MSG.PROVIDERS_SAVE: {
        const e = msg.payload.entry;
        const secrets = Object.fromEntries(Object.entries(msg.payload.secrets as Record<string, string>).map(([k, v]) => [k, { configured: !!v, last4: v.slice(-4) }]));
        state = { ...state, entries: [...state.entries.filter((x) => x.id !== e.id), { ...e, secrets }] };
        return { ok: true, data: state };
      }
      case MSG.PROVIDERS_SET_SLOT:
        state = { ...state, slots: { ...state.slots, ...(msg.payload.choice ? { [msg.payload.slot]: msg.payload.choice } : {}) } };
        return { ok: true, data: state };
      case MSG.PROVIDERS_REMOVE:
        state = { entries: state.entries.filter((e) => e.id !== msg.payload.id), slots: {} };
        return { ok: true, data: state };
      case MSG.PROVIDERS_TEST:
        return { ok: true, message: 'Connection works', data: state };
      case MSG.PROVIDERS_LIST_MODELS:
        return { ok: true, data: { source: 'api', models: [{ id: 'gpt-x-preview', kind: 'language' }, { id: 'gpt-x', kind: 'language' }, { id: 'gpt-image-1', kind: 'image' }, { id: 'tts-1', kind: 'speech' }] } };
      default:
        return { ok: false };
    }
  });
  (globalThis as unknown as { chrome: unknown }).chrome = { runtime: { sendMessage: send } };
  return { send, calls, get state() { return state; } };
}

const tick = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

describe('Providers settings UI (AC-03, AC-05)', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows the empty state and lists only capable providers per slot', async () => {
    fakeBackground({
      entries: [
        { id: 'openai', provider: 'openai', settings: {}, auth: 'apiKey', status: 'ready', secrets: { apiKey: { configured: true, last4: '1234' } } },
        { id: 'anthropic', provider: 'anthropic', settings: {}, auth: 'apiKey', status: 'ready', secrets: { apiKey: { configured: true, last4: '5678' } } },
      ],
      slots: {},
    });
    await act(async () => root.render(<Providers />));
    await tick();
    const imageOptions = [...container.querySelectorAll('[data-testid="slot-image-provider"] option')].map((o) => o.textContent);
    expect(imageOptions).toEqual(['(none)', 'OpenAI']);
    const chatOptions = [...container.querySelectorAll('[data-testid="slot-chat-provider"] option')].map((o) => o.textContent);
    expect(chatOptions).toEqual(['(none)', 'OpenAI', 'Anthropic']);
  });

  it('says so when no provider can make images', async () => {
    fakeBackground({
      entries: [{ id: 'anthropic', provider: 'anthropic', settings: {}, auth: 'apiKey', status: 'ready', secrets: { apiKey: { configured: true, last4: '5678' } } }],
      slots: {},
    });
    await act(async () => root.render(<Providers />));
    await tick();
    expect(container.querySelector('[data-testid="slot-image-none"]')?.textContent).toMatch(/No provider supports image/);
    expect(container.querySelector('[data-testid="slot-speech-none"]')).not.toBeNull();
  });

  it('adds a provider with documented fields, sends the secret once, and fills the empty slots', async () => {
    const bg = fakeBackground();
    await act(async () => root.render(<Providers />));
    await tick();
    expect(container.querySelector('[data-testid="providers-empty"]')).not.toBeNull();

    await act(async () => (container.querySelector('[data-testid="provider-add"]') as HTMLButtonElement).click());
    type(container.querySelector('[data-testid="provider-select"]') as HTMLSelectElement, 'openai');
    await tick(5);
    // Fields are the package's own setting names.
    expect(container.querySelector('[data-testid="field-organization"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="field-project"]')).not.toBeNull();
    expect((container.querySelector('[data-testid="secret-apiKey"]') as HTMLInputElement).type).toBe('password');

    type(container.querySelector('[data-testid="secret-apiKey"]') as HTMLInputElement, 'sk-test-12345678');
    type(container.querySelector('[data-testid="model-input"]') as HTMLInputElement, 'gpt-x');
    await act(async () => (container.querySelector('[data-testid="provider-save"]') as HTMLButtonElement).click());
    await tick(80);

    const save = bg.calls.find((c) => c.type === MSG.PROVIDERS_SAVE)!;
    expect(save.payload.entry).toMatchObject({ id: 'openai', provider: 'openai', auth: 'apiKey' });
    expect(save.payload.secrets).toEqual({ apiKey: 'sk-test-12345678' });
    expect(JSON.stringify(save.payload.entry)).not.toContain('sk-test');
    expect(bg.state.slots.chat).toEqual({ entryId: 'openai', modelId: 'gpt-x' });
    expect(bg.state.slots.image?.entryId).toBe('openai');
    // Speech has no model list in the package typings, so it waits for a typed model id.
    expect(bg.state.slots.speech).toBeUndefined();
    // The key is never rendered back.
    expect(container.textContent).not.toContain('sk-test-12345678');
    expect(container.textContent).toContain('1234'.slice(0, 0) + '5678');
  });

  it('fetches the models once the key is typed, preselects a chat model and fills image and speech slots from the list', async () => {
    const bg = fakeBackground();
    await act(async () => root.render(<Providers />));
    await tick();
    await act(async () => (container.querySelector('[data-testid="provider-add"]') as HTMLButtonElement).click());
    type(container.querySelector('[data-testid="provider-select"]') as HTMLSelectElement, 'openai');
    await tick(5);
    expect((container.querySelector('[data-testid="model-input"]') as HTMLInputElement).value).toBe('');
    type(container.querySelector('[data-testid="secret-apiKey"]') as HTMLInputElement, 'sk-test-12345678');
    await tick(900);
    // The user never typed a model: the list was fetched with the typed key and a stable chat model chosen.
    expect(bg.calls.some((c) => c.type === MSG.PROVIDERS_LIST_MODELS && c.payload.secrets.apiKey === 'sk-test-12345678')).toBe(true);
    expect((container.querySelector('[data-testid="model-input"]') as HTMLInputElement).value).toBe('gpt-x');
    await act(async () => (container.querySelector('[data-testid="provider-save"]') as HTMLButtonElement).click());
    await tick(100);
    expect(bg.state.slots.chat?.modelId).toBe('gpt-x');
    expect(bg.state.slots.image?.modelId).toBe('gpt-image-1');
    expect(bg.state.slots.speech?.modelId).toBe('tts-1');
  });

  it('refuses to save without a key or a chat model', async () => {
    const bg = fakeBackground();
    await act(async () => root.render(<Providers />));
    await tick();
    await act(async () => (container.querySelector('[data-testid="provider-add"]') as HTMLButtonElement).click());
    await act(async () => (container.querySelector('[data-testid="provider-save"]') as HTMLButtonElement).click());
    expect(container.querySelector('[data-testid="provider-error"]')?.textContent).toMatch(/API key is required/);
    expect(bg.calls.some((c) => c.type === MSG.PROVIDERS_SAVE)).toBe(false);
  });
});

describe('onboarding provider step', () => {
  it('saves, assigns slots and reports success', async () => {
    const bg = fakeBackground();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSaved = vi.fn();
    await act(async () => root.render(<ProviderStep onSaved={onSaved} />));
    await tick();
    type(container.querySelector('[data-testid="secret-apiKey"]') as HTMLInputElement, 'sk-onboard-1234567');
    type(container.querySelector('[data-testid="model-input"]') as HTMLInputElement, 'gpt-x');
    await act(async () => (container.querySelector('[data-testid="provider-save"]') as HTMLButtonElement).click());
    await tick(100);
    expect(bg.calls.some((c) => c.type === MSG.PROVIDERS_TEST)).toBe(true);
    expect(onSaved).toHaveBeenCalledWith('openai');
    expect(container.querySelector('[data-testid="provider-saved"]')).not.toBeNull();
    act(() => root.unmount());
    container.remove();
  });
});
