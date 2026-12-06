import type Anthropic from '@anthropic-ai/sdk';
import { createScopedLogger } from '../../shared/logger';
import { broadcast } from '../state';
import { ensureOffscreenDocument, closeOffscreenDocument } from '../voice/offscreen-manager';
import { VOICE_MSG, VOICE_OFFSCREEN_TAG, arrayBufferToHex, type VoiceState } from '../../shared/voice/ipc';
import { hasSlot } from '../llm/providers/slots';
import { speakText, speechProviderId } from '../llm/providers/media';
import { stream } from '../../shared/llm/stream';
import { getLLMConfig } from '../llm/config';
import { getSettings } from '../../shared/storage/settings';
import { execute, createToolContext } from '../tools/index';
import { VOICE_BROWSER_CONTROL_SCHEMA } from '../tools/voice-browser-control';

// The *_SCHEMA constants carry no `name` (register() injects it), so build a
// proper tool def here — MiniMax rejects a tool whose function name is empty.
const VOICE_TOOLS: Anthropic.Tool[] = [
  {
    name: 'voice_browser_control',
    description: VOICE_BROWSER_CONTROL_SCHEMA.description,
    input_schema: VOICE_BROWSER_CONTROL_SCHEMA.input_schema as Anthropic.Tool['input_schema'],
  },
];

const log = createScopedLogger('handlers/voice');

const VOICE_SYSTEM_PROMPT = [
  'You are ROVAI, a voice assistant in a web browser. The user is speaking to you.',
  'Reply in 1–3 short, natural spoken sentences. No markdown, no lists, no code blocks.',
  'If the user asks you to *do* something in the browser (open a page, click, fill a form,',
  'buy something, extract data), call voice_browser_control with a clear instruction instead',
  'of answering. For everything else, just answer conversationally.',
  'Speak Egyptian colloquial Arabic (العامية المصرية) by default; use another language only if',
  'the user speaks it or asks for it, and then keep that language — never switch on your own.',
].join(' ');

interface VoiceSession {
  active: boolean;
  speaking: boolean;
  language: string;
  mode: 'dictation' | 'converse';
  history: Anthropic.MessageParam[];
}

let session: VoiceSession | null = null;

function setState(state: VoiceState, extra: Record<string, unknown> = {}): void {
  broadcast('sidecar', { type: VOICE_MSG.STATE_CHANGE, payload: { state, ...extra } });
}

function relayToOffscreen(type: string, payload?: unknown): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  chrome.runtime.sendMessage({ type, payload, [VOICE_OFFSCREEN_TAG]: 'to' }).catch(() => {});
}

/** MiniMax voices use `voiceId`; other speech providers name voices their own way (`voice`, e.g. OpenAI "alloy"). */
async function voiceFor(settings: { voiceId: string; voice: string }): Promise<string> {
  return (await speechProviderId()) === 'minimax' ? settings.voiceId : settings.voice;
}

async function speak(text: string): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed || !session) return;
  try {
    if (!(await hasSlot('speech'))) return;
    const settings = await getSettings();
    const audio = await speakText(trimmed.slice(0, 900), {
      voice: await voiceFor(settings),
      speed: settings.voiceSpeed,
    });
    session.speaking = true;
    setState('speaking', { responseText: trimmed });
    relayToOffscreen(VOICE_MSG.SYNTHESIZE_REQUEST, { audioHex: arrayBufferToHex(audio) });
  } catch (err) {
    log.warn('TTS failed', err);
    session.speaking = false;
    setState('listening');
  }
}

async function handleUtterance(userText: string): Promise<void> {
  if (!session) return;
  setState('thinking', { transcript: userText });
  session.history.push({ role: 'user', content: userText });

  const config = await getLLMConfig();
  if (!config.configured) {
    setState('error', { error: 'No AI provider configured.' });
    return;
  }

  let responseText = '';
  let message: Anthropic.Message;
  try {
    message = await stream({
      slot: 'chat',
      systemPrompt: VOICE_SYSTEM_PROMPT,
      messages: session.history,
      tools: VOICE_TOOLS,
      onToken: (t) => {
        responseText += t;
      },
    });
  } catch (err) {
    log.error('voice LLM call failed', err);
    setState('error', { error: err instanceof Error ? err.message : String(err) });
    return;
  }

  session.history.push({ role: 'assistant', content: message.content });

  const toolUse = message.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use' && b.name === 'voice_browser_control',
  );

  if (toolUse) {
    const ctx = createToolContext({ taskId: `voice-${Date.now()}` });
    let toolResult: unknown;
    try {
      toolResult = await execute('voice_browser_control', toolUse.input, ctx);
    } catch (err) {
      toolResult = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
    session.history.push({
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: toolUse.id, content: JSON.stringify(toolResult) },
      ],
    });
    const r = toolResult as { ok?: boolean; message?: string; error?: string };
    responseText = r?.ok ? r.message || 'On it.' : `I couldn't start that: ${r?.error ?? 'unknown error'}`;
  }

  if (!responseText.trim()) responseText = 'Done.';
  await speak(responseText);
}

export async function handle(
  msg: { type: string; payload?: unknown; [k: string]: unknown },
  _sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  // Ignore our own relays to the offscreen document coming back through onMessage.
  if (msg[VOICE_OFFSCREEN_TAG] === 'to') return { ok: true };
  const fromOffscreen = msg[VOICE_OFFSCREEN_TAG] === 'reply';
  const payload = (typeof msg.payload === 'object' && msg.payload !== null ? msg.payload : {}) as {
    language?: string;
    mode?: string;
    text?: string;
    isFinal?: boolean;
    state?: VoiceState;
    error?: string;
  };
  log.debug(`voice ${msg.type}${fromOffscreen ? ' (offscreen)' : ''}`, msg.payload);

  switch (msg.type) {
    case VOICE_MSG.START: {
      const language = payload.language || 'en-US';
      const mode = payload.mode === 'converse' ? 'converse' : 'dictation';
      session = { active: true, speaking: false, language, mode, history: [] };
      try {
        await ensureOffscreenDocument();
        relayToOffscreen(VOICE_MSG.START, { language });
        setState('listening');
        return { ok: true, success: true };
      } catch (err) {
        log.error('Failed to start voice', err);
        session = null;
        setState('error', { error: err instanceof Error ? err.message : String(err) });
        return { ok: false, success: false, error: err instanceof Error ? err.message : String(err) };
      }
    }

    case VOICE_MSG.STOP: {
      relayToOffscreen(VOICE_MSG.STOP);
      session = null;
      try {
        await closeOffscreenDocument();
      } catch {
        /* ignore */
      }
      setState('idle');
      return { ok: true, success: true };
    }

    case VOICE_MSG.TRANSCRIPT: {
      if (!fromOffscreen) return { ok: true };
      const { text = '', isFinal = false } = payload;
      // Mirror to the sidecar (fills the composer in dictation mode / live view).
      broadcast('sidecar', { type: VOICE_MSG.TRANSCRIPT, payload: { text, isFinal } });
      if (
        session?.mode === 'converse' &&
        isFinal &&
        text.trim() &&
        session.active &&
        !session.speaking
      ) {
        handleUtterance(text.trim()).catch((err) => log.error('handleUtterance failed', err));
      }
      return { ok: true };
    }

    case VOICE_MSG.STATE_CHANGE: {
      if (!fromOffscreen) return { ok: true };
      const state = payload.state as VoiceState;
      if (state === 'idle' && session?.speaking) {
        session.speaking = false;
        setState('listening');
      } else if (state === 'error') {
        setState('error', { error: payload.error });
      }
      return { ok: true };
    }

    // Read-page / speak-arbitrary-text: synthesize and play without a session.
    case VOICE_MSG.SPEAK_TEXT: {
      const text = String(payload.text ?? '').trim();
      if (!text) return { ok: false, error: 'empty text' };
      try {
        await ensureOffscreenDocument();
        if (!(await hasSlot('speech'))) return { ok: false, error: 'No speech provider configured' };
        const settings = await getSettings();
        const audio = await speakText(text.slice(0, 3000), {
          voice: await voiceFor(settings),
          speed: settings.voiceSpeed,
        });
        relayToOffscreen(VOICE_MSG.SYNTHESIZE_REQUEST, { audioHex: arrayBufferToHex(audio) });
        setState('speaking');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }

    default:
      return { ok: true, success: true, echoedType: msg.type, payload: msg.payload };
  }
}
