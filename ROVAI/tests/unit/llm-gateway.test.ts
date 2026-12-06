import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  toGatewayError,
  parseSuggestionsResponse,
  parseTranslations,
  splitIntoCharChunks,
  suggestPage,
} from '../../src/background/llm/gateway';
import { handle } from '../../src/background/handlers/llm';
import { MSG } from '../../src/shared/ipc/types';

const { getLLMConfigMock } = vi.hoisted(() => ({
  getLLMConfigMock: vi.fn(),
}));

vi.mock('../../src/background/llm/config', () => ({
  getLLMConfig: () => getLLMConfigMock(),
}));

describe('005 LLM Gateway', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    getLLMConfigMock.mockResolvedValue({
      configured: true, apiKey: 'sk-gateway-test-123456',
      model: 'MiniMax-M3',
      baseUrl: 'http://127.0.0.1:9999',
    });
  });

  it('maps SDK/fetch errors to unified codes', () => {
    expect(toGatewayError({ status: 401 })).toEqual({
      ok: false,
      code: 'auth',
      message: 'Key rejected',
    });
    expect(toGatewayError({ status: 403 })).toEqual({
      ok: false,
      code: 'auth',
      message: 'Key rejected',
    });
    expect(toGatewayError({ status: 429 })).toEqual({
      ok: false,
      code: 'rate',
      message: 'Too many requests, try again shortly',
    });
    expect(toGatewayError(new TypeError('Failed to fetch'))).toEqual({
      ok: false,
      code: 'network',
      message: "Can't reach the AI service",
    });
  });

  it('returns no-key when no provider is configured', async () => {
    getLLMConfigMock.mockResolvedValue({ configured: false, apiKey: '', model: 'MiniMax-M3', baseUrl: 'http://127.0.0.1:9999' });
    const res = await suggestPage({ locale: 'en', title: 'Test' });
    expect(res).toEqual({ ok: false, code: 'no-key', message: 'Add a provider in Settings' });
  });

  it('parses suggestions JSON (including fenced markdown)', () => {
    const parsed = parseSuggestionsResponse(
      '```json\n{"suggestions":[{"label":"Key points","prompt":"List key points","icon":"doc"}]}\n```',
    );
    expect(parsed).toEqual([{ icon: 'doc', label: 'Key points', prompt: 'List key points' }]);
  });

  it('splits chunks and parses translations preserving batch length', () => {
    const chunks = splitIntoCharChunks(['hello', 'world', 'foo'], 10);
    expect(chunks).toEqual([['hello', 'world'], ['foo']]);
    expect(parseTranslations('["اهلا"]', ['hello', 'world'])).toEqual(['اهلا', 'world']);
  });

  it('handler rejects oversized 30k text with invalid-payload', async () => {
    const res = (await handle(
      {
        type: MSG.LLM_SUGGEST_PAGE,
        payload: { locale: 'en', text: 'x'.repeat(30_000) },
      },
      {} as chrome.runtime.MessageSender,
    )) as { ok: boolean; code?: string };
    expect(res.ok).toBe(false);
    expect(res.code).toBe('invalid-payload');
  });

});
