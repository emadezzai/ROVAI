import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MSG } from '../../src/shared/ipc/types';

const {
  stream,
  executeAgentTool,
  broadcast,
  getOverlay,
  startOverlay,
  stopOverlay,
  detachTabDebugger,
  captureVisibleTab,
  openSidePanelForTab,
  getLLMConfig,
  getSkill,
  applySkill,
  setTranscript,
  appendTurn,
  forgetTranscript,
  generateFollowups,
  pickModel,
  getMemoriesBlock,
  handleUserPromptMessage,
} = vi.hoisted(() => ({
  stream: vi.fn(),
  executeAgentTool: vi.fn(),
  broadcast: vi.fn(),
  getOverlay: vi.fn().mockReturnValue(undefined),
  startOverlay: vi.fn().mockResolvedValue(undefined),
  stopOverlay: vi.fn().mockResolvedValue(undefined),
  detachTabDebugger: vi.fn().mockResolvedValue(undefined),
  captureVisibleTab: vi.fn().mockResolvedValue('data:image/png;base64,QUJD'),
  openSidePanelForTab: vi.fn().mockResolvedValue(true),
  getLLMConfig: vi.fn(),
  getSkill: vi.fn(),
  applySkill: vi.fn(),
  setTranscript: vi.fn(),
  appendTurn: vi.fn(),
  forgetTranscript: vi.fn(),
  generateFollowups: vi.fn(),
  pickModel: vi.fn().mockReturnValue('MiniMax-M3'),
  getMemoriesBlock: vi.fn().mockResolvedValue(''),
  handleUserPromptMessage: vi.fn().mockReturnValue(false),
}));

vi.mock('../../src/shared/llm/stream', () => ({ stream }));
vi.mock('../../src/background/llm/config', () => ({ getLLMConfig }));
vi.mock('../../src/background/state', () => ({
  broadcast,
  getOverlay,
  addTask: vi.fn(),
  getTask: vi.fn(),
  state: { activeTasks: new Map(), ports: new Map(), activeOverlays: new Map(), agentInstances: new Map(), currentTaskId: null, sidecarTabId: null },
}));
vi.mock('../../src/background/handlers/overlay', () => ({ startOverlay, stopOverlay }));
vi.mock('../../src/background/tools/registry', () => ({
  execute: executeAgentTool,
  get: vi.fn(() => undefined),
}));
vi.mock('../../src/background/capture/debugger', () => ({ detachTabDebugger }));
vi.mock('../../src/background/capture/screenshot', () => ({ captureVisibleTab }));
vi.mock('../../src/background/sidepanel', () => ({ openSidePanelForTab }));
vi.mock('../../src/shared/skills/registry', () => ({ getSkill, applySkill, listSkills: vi.fn().mockResolvedValue([]) }));
vi.mock('../../src/background/transcript-store', () => ({
  setTranscript,
  appendTurn,
  forgetTranscript,
}));
vi.mock('../../src/shared/llm/followups', () => ({ generateFollowups }));
vi.mock('../../src/shared/llm/model-router', () => ({ pickModel }));
vi.mock('../../src/shared/storage/memories', () => ({ getMemoriesBlock }));
vi.mock('../../src/background/user-prompt', () => ({ handleUserPromptMessage }));

import { handle } from '../../src/background/handlers/chat';

interface StreamOpts {
  messages: Array<{ role: string; content: unknown }>;
  tools?: Array<{ name: string }>;
  onToken?: (t: string) => void;
}

describe('010 chat characterization suite', () => {
  let script: Array<{
    text?: string;
    toolCalls?: Array<{ id: string; name: string; input: Record<string, unknown> }>;
  }> = [];

  beforeEach(() => {
    vi.clearAllMocks();
    script = [];
    getLLMConfig.mockResolvedValue({
      configured: true, apiKey: 'sk-char-test',
      model: 'MiniMax-M3',
      baseUrl: 'https://api.example.com',
    });
    executeAgentTool.mockImplementation(
      async (name: string, input: Record<string, unknown>) =>
        name === 'task_complete'
          ? { ok: true, complete: true, summary: input.summary ?? 'done' }
          : { ok: true },
    );

    stream.mockImplementation(async (opts: StreamOpts) => {
      const turn = script.shift() ?? { text: 'done', toolCalls: [] };
      if (turn.text) opts.onToken?.(turn.text);
      const content: Array<Record<string, unknown>> = [];
      if (turn.text) content.push({ type: 'text', text: turn.text });
      for (const tc of turn.toolCalls ?? []) {
        content.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.input });
      }
      return {
        text: turn.text ?? '',
        thinking: '',
        toolCalls: turn.toolCalls ?? [],
        content,
        stopReason: turn.toolCalls?.length ? 'tool_use' : 'end_turn',
        usage: { input_tokens: 10, output_tokens: 5 },
      };
    });

    (globalThis as unknown as { chrome: unknown }).chrome = {
      tabs: {
        get: vi.fn(async (id: number) => ({ id, url: 'https://example.com', title: 'Example' })),
        query: vi.fn(async () => [{ id: 10, url: 'https://example.com', title: 'Example' }]),
      },
      runtime: {
        getURL: (p: string) => `chrome-extension://ext/${p}`,
      },
      storage: {
        session: {
          set: vi.fn(async () => {}),
          remove: vi.fn(async () => {}),
          get: vi.fn(async () => ({})),
        },
      },
    };
  });

  async function askAndCollect(payload: Record<string, unknown>) {
    const convId = `char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await handle(
      { type: MSG.USER_ASK, payload: { conversationId: convId, tabId: 10, ...payload } },
      {} as chrome.runtime.MessageSender,
    );
    await vi.waitFor(
      () => {
        const done = broadcast.mock.calls.some(
          ([, m]) =>
            (m as { conversationId?: string; type?: string }).conversationId === convId &&
            (m as { type?: string }).type === MSG.ASSISTANT_DONE,
        );
        expect(done).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    // Each event goes to both the sidecar and the NTP port; read one of them.
    return broadcast.mock.calls
      .filter(([name]) => name === 'sidecar')
      .map(([, m]) => m as Record<string, unknown>)
      .filter((m) => m.conversationId === convId);
  }

  it('Scenario 1: plain text answer', async () => {
    script = [{ text: 'Hello user' }];
    const events = await askAndCollect({ question: 'Hi' });
    expect(events.map((e) => e.type)).toEqual([MSG.ASSISTANT_TOKEN, MSG.ASSISTANT_DONE]);
    expect(events[1].content).toBe('Hello user');
  });

  it('Scenario 2: readOnly excludes mutating browser_act tool', async () => {
    script = [{ text: 'Read only answer' }];
    await askAndCollect({ question: 'Summarize', readOnly: true });
    const offered = ((stream.mock.calls[0][0] as StreamOpts).tools ?? []).map((t) => t.name);
    expect(offered).not.toContain('browser_act');
    expect(offered).toContain('browser_read');
  });

  it('Scenario 3: browse then verified task_complete', async () => {
    script = [
      { toolCalls: [{ id: 't1', name: 'browser_act', input: { action: 'click', target: 'Next' } }] },
      { toolCalls: [{ id: 't2', name: 'task_complete', input: { summary: 'Clicked Next' } }] },
    ];
    const events = await askAndCollect({ question: 'Click Next' });
    expect(startOverlay).toHaveBeenCalled();
    expect(stopOverlay).toHaveBeenCalled();
    const done = events.find((e) => e.type === MSG.ASSISTANT_DONE);
    expect(done?.content).toContain('Clicked Next');
  });

  it('Scenario 4: text-only after mutation triggers reflection nudge', async () => {
    script = [
      { toolCalls: [{ id: 't1', name: 'browser_act', input: { action: 'click', target: 'Btn' } }] },
      { text: 'Now I will click Submit' }, // announces without acting -> triggers reflection
      { toolCalls: [{ id: 't2', name: 'task_complete', input: { summary: 'Verified' } }] },
    ];
    await askAndCollect({ question: 'Click Btn' });
    expect(stream).toHaveBeenCalledTimes(3);
  });

  it('Scenario 5: isolated lesson disables tools and reflection', async () => {
    script = [{ text: 'Lesson explanation without tools' }];
    await askAndCollect({ question: 'شرح كويزات', isolated: true });
    expect((stream.mock.calls[0][0] as StreamOpts).tools).toEqual([]);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it('Scenario 6: NTP background tab target does not cover NTP tab', async () => {
    (chrome.tabs.get as ReturnType<typeof vi.fn>).mockImplementation(async (id: number) =>
      id === 50
        ? { id: 50, url: 'chrome-extension://ext/src/ntp/index.html', title: 'New Tab' }
        : { id, url: 'https://target.example.com', title: 'Target' },
    );
    script = [
      { toolCalls: [{ id: 't1', name: 'browser_act', input: { action: 'click', target: 'Go', tabId: 99 } }] },
      { toolCalls: [{ id: 't2', name: 'task_complete', input: { summary: 'Done in bg' } }] },
    ];
    await askAndCollect({ question: 'Run in bg', tabId: 50 });
    expect(executeAgentTool).toHaveBeenCalledWith(
      'browser_act',
      expect.anything(),
      expect.objectContaining({ backgroundFromNtp: true, protectedTabId: 50 }),
    );
  });

  it('Scenario 7: stops cleanly at maxToolTurns', async () => {
    for (let i = 0; i < 65; i++) {
      script.push({
        toolCalls: [{ id: `tc-${i}`, name: 'browser_read', input: {} }],
      });
    }
    const events = await askAndCollect({ question: 'Loop forever' });
    expect(events.some((e) => e.type === MSG.ASSISTANT_DONE)).toBe(true);
    expect(stream.mock.calls.length).toBe(60);
  });
});
