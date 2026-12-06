import { describe, it, expect, vi, beforeEach } from 'vitest';

const { AgentTaskMock, getLLMConfigMock } = vi.hoisted(() => ({
  AgentTaskMock: vi.fn().mockImplementation(function (this: Record<string, unknown>, opts: Record<string, unknown>) {
    this.opts = opts;
    this.start = vi.fn().mockResolvedValue('done');
  }),
  getLLMConfigMock: vi.fn(async () => ({
    configured: true,
    apiKey: 'sk-stored-key-123456',
    model: 'default',
    baseUrl: 'http://127.0.0.1:4321',
  })),
}));

vi.mock('../../src/background/agent/loop', () => ({ AgentTask: AgentTaskMock }));
vi.mock('../../src/background/llm/config', () => ({ getLLMConfig: getLLMConfigMock }));
vi.mock('../../src/shared/storage/settings', () => ({
  getSettings: vi.fn(async () => ({ agentMaxSteps: 30 })),
}));

import { handle } from '../../src/background/handlers/agent';

describe('007 AC-05: Agent handler never takes credentials or endpoints from the payload', () => {
  beforeEach(() => {
    AgentTaskMock.mockClear();
    getLLMConfigMock.mockClear();
  });

  it('passes no credentials at all: the provider slot decides, even when the payload passes apiKey and baseURL', async () => {
    await handle(
      {
        type: 'START_AGENT',
        payload: { prompt: 'do something', apiKey: 'evil-injected-key', baseURL: 'https://evil.example', async: true },
      },
      {} as chrome.runtime.MessageSender,
    );

    expect(AgentTaskMock).toHaveBeenCalledTimes(1);
    const passedOpts = AgentTaskMock.mock.calls[0]?.[0] as { apiKey?: string; baseURL?: string };
    expect(passedOpts.apiKey).toBeUndefined();
    expect(passedOpts.baseURL).toBeUndefined();
  });
});
