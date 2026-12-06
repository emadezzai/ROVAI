import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const {
  ensureOffscreenDocument,
  closeOffscreenDocument,
  broadcast,
  streamFn,
  speakText,
  speechProviderId,
  hasSlot,
  getLLMConfig,
  getSettings,
  execute,
} = vi.hoisted(() => ({
  ensureOffscreenDocument: vi.fn().mockResolvedValue(undefined),
  closeOffscreenDocument: vi.fn().mockResolvedValue(undefined),
  broadcast: vi.fn(),
  streamFn: vi.fn(),
  speakText: vi.fn(),
  speechProviderId: vi.fn(),
  hasSlot: vi.fn(),
  getLLMConfig: vi.fn(),
  getSettings: vi.fn(),
  execute: vi.fn(),
}));

vi.mock('../../src/background/voice/offscreen-manager', () => ({ ensureOffscreenDocument, closeOffscreenDocument }));
vi.mock('../../src/background/state', () => ({ broadcast }));
vi.mock('../../src/shared/llm/stream', () => ({ stream: streamFn }));
vi.mock('../../src/background/llm/providers/media', () => ({ speakText, speechProviderId }));
vi.mock('../../src/background/llm/providers/slots', () => ({ hasSlot }));
vi.mock('../../src/background/llm/config', () => ({ getLLMConfig }));
vi.mock('../../src/shared/storage/settings', () => ({ getSettings }));
vi.mock('../../src/background/tools/index', () => ({
  execute,
  createToolContext: () => ({ log: vi.fn() }),
}));

import { handle } from '../../src/background/handlers/voice';
import { VOICE_MSG, VOICE_OFFSCREEN_TAG } from '../../src/shared/voice/ipc';

const sender = {} as chrome.runtime.MessageSender;
const states = () =>
  broadcast.mock.calls
    .filter((c) => c[1]?.type === VOICE_MSG.STATE_CHANGE)
    .map((c) => c[1].payload.state);

describe('voice handler conversation loop', () => {
  let sent: any[];

  beforeEach(() => {
    sent = [];
    getLLMConfig.mockResolvedValue({ configured: true, apiKey: 'k', model: 'MiniMax-M3', baseUrl: 'https://api' });
    getSettings.mockResolvedValue({ voiceId: 'v1', voice: 'alloy', voiceSpeed: 1 });
    hasSlot.mockResolvedValue(true);
    speechProviderId.mockResolvedValue('minimax');
    streamFn.mockImplementation(async (p: any) => {
      // MiniMax 400s ("function name is empty") if any tool lacks a name.
      for (const tool of p.tools ?? []) expect(tool.name, JSON.stringify(tool)).toBeTruthy();
      p.onToken?.('Hi there.');
      return { content: [{ type: 'text', text: 'Hi there.' }] };
    });
    speakText.mockResolvedValue(new Uint8Array([1, 2, 3, 4]));
    (globalThis as any).chrome = {
      runtime: { sendMessage: vi.fn(async (m: any) => sent.push(m)) },
    };
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as any).chrome;
  });

  it('START creates the offscreen doc, relays START, and goes to listening', async () => {
    const res: any = await handle({ type: VOICE_MSG.START, payload: { language: 'en-US' } }, sender);
    expect(res.ok).toBe(true);
    expect(ensureOffscreenDocument).toHaveBeenCalled();
    const relay = sent.find((m) => m.type === VOICE_MSG.START);
    expect(relay[VOICE_OFFSCREEN_TAG]).toBe('to');
    expect(states()).toContain('listening');
  });

  it('ignores its own relay coming back through onMessage', async () => {
    const res: any = await handle({ type: VOICE_MSG.START, [VOICE_OFFSCREEN_TAG]: 'to' }, sender);
    expect(res).toEqual({ ok: true });
    expect(ensureOffscreenDocument).not.toHaveBeenCalled();
  });

  it('a final transcript drives thinking → LLM → TTS → speaking, then idle → listening', async () => {
    await handle({ type: VOICE_MSG.START, payload: { language: 'en-US', mode: 'converse' } }, sender);
    broadcast.mockClear();
    sent.length = 0;

    await handle(
      { type: VOICE_MSG.TRANSCRIPT, [VOICE_OFFSCREEN_TAG]: 'reply', payload: { text: 'hello', isFinal: true } },
      sender,
    );
    await vi.waitFor(() => expect(speakText).toHaveBeenCalled());

    expect(streamFn).toHaveBeenCalledOnce();
    expect(speakText).toHaveBeenCalledWith('Hi there.', { voice: 'v1', speed: 1 });
    const synthRelay = sent.find((m) => m.type === VOICE_MSG.SYNTHESIZE_REQUEST);
    expect(synthRelay[VOICE_OFFSCREEN_TAG]).toBe('to');
    expect(typeof synthRelay.payload.audioHex).toBe('string');
    expect(states()).toEqual(expect.arrayContaining(['thinking', 'speaking']));

    // offscreen reports playback finished
    broadcast.mockClear();
    await handle(
      { type: VOICE_MSG.STATE_CHANGE, [VOICE_OFFSCREEN_TAG]: 'reply', payload: { state: 'idle' } },
      sender,
    );
    expect(states()).toContain('listening');
  });

  it('interim (non-final) transcripts do not call the LLM', async () => {
    await handle({ type: VOICE_MSG.START, payload: { mode: 'converse' } }, sender);
    streamFn.mockClear();
    await handle(
      { type: VOICE_MSG.TRANSCRIPT, [VOICE_OFFSCREEN_TAG]: 'reply', payload: { text: 'hel', isFinal: false } },
      sender,
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(streamFn).not.toHaveBeenCalled();
  });

  it('routes a voice_browser_control tool call to execute()', async () => {
    execute.mockResolvedValue({ ok: true, message: 'Started a browser task.' });
    streamFn.mockImplementation(async () => ({
      content: [{ type: 'tool_use', id: 't1', name: 'voice_browser_control', input: { instruction: 'open gmail' } }],
    }));
    await handle({ type: VOICE_MSG.START, payload: { mode: 'converse' } }, sender);
    await handle(
      { type: VOICE_MSG.TRANSCRIPT, [VOICE_OFFSCREEN_TAG]: 'reply', payload: { text: 'open gmail', isFinal: true } },
      sender,
    );
    await vi.waitFor(() => expect(execute).toHaveBeenCalled());
    expect(execute).toHaveBeenCalledWith('voice_browser_control', { instruction: 'open gmail' }, expect.anything());
    expect(speakText).toHaveBeenCalledWith('Started a browser task.', expect.anything());
  });

  it('dictation mode (default) relays transcripts but never calls the LLM', async () => {
    await handle({ type: VOICE_MSG.START, payload: {} }, sender);
    streamFn.mockClear();
    await handle(
      { type: VOICE_MSG.TRANSCRIPT, [VOICE_OFFSCREEN_TAG]: 'reply', payload: { text: 'take a note', isFinal: true } },
      sender,
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(streamFn).not.toHaveBeenCalled();
    expect(speakText).not.toHaveBeenCalled();
    // still mirrored to the sidecar so the composer can be filled
    expect(
      broadcast.mock.calls.some(
        (c) => c[1]?.type === VOICE_MSG.TRANSCRIPT && c[1].payload.text === 'take a note',
      ),
    ).toBe(true);
  });

  it('STOP closes the offscreen doc and returns to idle', async () => {
    await handle({ type: VOICE_MSG.START, payload: {} }, sender);
    broadcast.mockClear();
    await handle({ type: VOICE_MSG.STOP }, sender);
    expect(closeOffscreenDocument).toHaveBeenCalled();
    expect(states()).toContain('idle');
  });
});
