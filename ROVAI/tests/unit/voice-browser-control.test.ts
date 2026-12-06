import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const { start, AgentTask, addAgentInstance, getLLMConfig, checkControlBrowserEligibility } = vi.hoisted(() => {
  const start = vi.fn().mockResolvedValue('done');
  return {
    start,
    AgentTask: vi.fn().mockImplementation(() => ({ start })),
    addAgentInstance: vi.fn(),
    getLLMConfig: vi.fn(),
    checkControlBrowserEligibility: vi.fn(),
  };
});

vi.mock('../../src/background/agent/loop', () => ({ AgentTask }));
vi.mock('../../src/background/state', () => ({ addAgentInstance }));
vi.mock('../../src/background/llm/config', () => ({ getLLMConfig }));
vi.mock('../../src/background/voice/eligibility', () => ({ checkControlBrowserEligibility }));

import { voiceBrowserControlHandler } from '../../src/background/tools/voice-browser-control';

const ctx = { log: vi.fn(), activeTabId: 5 } as any;

describe('voice_browser_control tool', () => {
  beforeEach(() => {
    checkControlBrowserEligibility.mockResolvedValue({ eligible: true });
    getLLMConfig.mockResolvedValue({ configured: true, apiKey: 'k', model: 'MiniMax-M3', baseUrl: 'https://api' });
    (globalThis as any).chrome = { tabs: { query: vi.fn().mockResolvedValue([{ id: 5 }]) } };
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as any).chrome;
  });

  it('requires an instruction', async () => {
    const res: any = await voiceBrowserControlHandler({}, ctx);
    expect(res.ok).toBe(false);
  });

  it('refuses when not eligible', async () => {
    checkControlBrowserEligibility.mockResolvedValue({ eligible: false, reason: 'off' });
    const res: any = await voiceBrowserControlHandler({ instruction: 'do it' }, ctx);
    expect(res.ok).toBe(false);
    expect(res.error).toBe('off');
    expect(AgentTask).not.toHaveBeenCalled();
  });

  it('refuses without a configured provider', async () => {
    getLLMConfig.mockResolvedValue({ configured: false, apiKey: '' });
    const res: any = await voiceBrowserControlHandler({ instruction: 'do it' }, ctx);
    expect(res.ok).toBe(false);
  });

  it('starts an agent task and returns its id', async () => {
    const res: any = await voiceBrowserControlHandler({ instruction: 'open gmail' }, ctx);
    expect(res.ok).toBe(true);
    expect(res.started).toBe(true);
    expect(res.taskId).toMatch(/^voice-/);
    expect(AgentTask).toHaveBeenCalledWith(
      expect.objectContaining({ initialPrompt: 'open gmail', slot: 'agent' }),
    );
    expect(addAgentInstance).toHaveBeenCalled();
    expect(start).toHaveBeenCalled();
  });
});
