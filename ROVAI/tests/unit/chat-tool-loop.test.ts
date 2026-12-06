import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MSG } from '../../src/shared/ipc/types';

// ---------------------------------------------------------------------------
// Hoisted mocks
// ---------------------------------------------------------------------------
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
  listSkills,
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
  listSkills: vi.fn().mockResolvedValue([]),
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
vi.mock('../../src/background/handlers/overlay', () => ({
  startOverlay,
  stopOverlay,
  updateStatus: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../src/background/tools/registry', () => ({
  execute: executeAgentTool,
  get: vi.fn(() => undefined),
}));
vi.mock('../../src/background/capture/debugger', () => ({ detachTabDebugger }));
vi.mock('../../src/background/capture/screenshot', () => ({ captureVisibleTab }));
vi.mock('../../src/background/sidepanel', () => ({ openSidePanelForTab }));
vi.mock('../../src/shared/skills/registry', () => ({ getSkill, applySkill, listSkills }));
vi.mock('../../src/background/transcript-store', () => ({
  setTranscript,
  appendTurn,
  forgetTranscript,
}));
vi.mock('../../src/shared/llm/followups', () => ({ generateFollowups }));
vi.mock('../../src/shared/llm/model-router', () => ({ pickModel }));
vi.mock('../../src/shared/storage/memories', () => ({ getMemoriesBlock }));
vi.mock('../../src/background/user-prompt', () => ({ handleUserPromptMessage }));

const { mcpList, mcpToolDefs, mcpCallTool, mcpToolMeta, mcpServerSlug } = vi.hoisted(() => ({
  mcpList: vi.fn().mockReturnValue([]),
  mcpToolDefs: vi.fn().mockReturnValue([]),
  mcpCallTool: vi.fn(),
  mcpToolMeta: vi.fn(),
  mcpServerSlug: vi.fn(),
}));
vi.mock('../../src/background/mcp/registry', () => ({
  mcpRegistry: {
    list: mcpList,
    getServers: mcpList,
    toolDefs: mcpToolDefs,
    callTool: mcpCallTool,
    toolMeta: mcpToolMeta,
    serverSlug: mcpServerSlug,
    loadPersisted: vi.fn().mockResolvedValue(undefined),
  },
}));

import { handle } from '../../src/background/handlers/chat';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
type StreamOpts = {
  messages: Array<{ role: string; content: unknown }>;
  tools?: unknown[];
  onToken: (t: string) => void;
  onToolUse: (t: { id: string; name: string; input: unknown }) => void;
};

let turnId = 0;
const textTurn = (text: string) => async ({ onToken }: StreamOpts) => {
  onToken(text);
  return { content: [{ type: 'text', text }] };
};

const toolTurn =
  (text: string, calls: Array<{ name: string; input: Record<string, unknown> }>) =>
  async ({ onToken, onToolUse }: StreamOpts) => {
    onToken(text);
    const content: Array<Record<string, unknown>> = [{ type: 'text', text }];
    for (const c of calls) {
      const tu = { type: 'tool_use', id: `tu-${++turnId}`, name: c.name, input: c.input };
      content.push(tu);
      onToolUse(tu as never);
    }
    return { content };
  };

// Queue of scripted LLM responses; each entry is inspected by the test.
let script: Array<(o: StreamOpts) => Promise<{ content: unknown[] }>> = [];
// Queue of browser_read results for observation reads.
let readResults: Array<{ ok: boolean; formatted?: string; result?: unknown }> = [];

function setupChrome() {
  (globalThis as Record<string, unknown>).chrome = {
    tabs: {
      get: vi.fn(async (id: number) => ({
        id,
        url: 'https://quiz.example/q1',
        title: 'Quiz',
        windowId: 1,
        active: true,
        status: 'complete',
        pinned: false,
      })),
      sendMessage: vi.fn(async () => ({
        ok: true,
        url: 'https://quiz.example/q1',
        title: 'Quiz',
        innerText: 'Question 1: what is 2+2? A) 3 B) 4 C) 5 [Submit]',
        images: [],
        videos: [],
      })),
      query: vi.fn(async () => []),
      captureVisibleTab: vi.fn(),
    },
  };
}

function setupTools() {
  executeAgentTool.mockImplementation(async (name: string, args: unknown) => {
    if (name === 'browser_read') {
      const next = readResults.shift();
      if (next && !next.ok) {
        return { ok: false, error: next.formatted ?? 'read failed' };
      }
      return next ? { ok: true, text: next.formatted } : { ok: true, text: 'READ: page state snapshot' };
    }
    if (name === 'browser_act') {
      return { ok: true, executed: true, changed: true };
    }
    if (name === 'task_complete') {
      const summary = (args as { summary?: string })?.summary ?? 'done';
      return { ok: true, complete: true, summary };
    }
    return { ok: true };
  });
}

function setupStream() {
  stream.mockImplementation(async (opts: StreamOpts) => {
    const next = script.shift();
    if (!next) throw new Error('stream called more times than scripted');
    return next(opts);
  });
}

async function askAndWait(tabId: number, question = 'حل الاختبار وكمل', extra?: { skillId?: string }) {
  const res = (await handle(
    { type: MSG.USER_ASK, payload: { conversationId: 'conv-loop-1', question, tabId, ...extra } },
    {} as chrome.runtime.MessageSender,
  )) as { ok: boolean };
  expect(res.ok).toBe(true);
  await vi.waitFor(
    () => {
      const done = broadcast.mock.calls.some(
        ([, m]) => (m as { type?: string }).type === MSG.ASSISTANT_DONE,
      );
      expect(done).toBe(true);
    },
    { timeout: 5000, interval: 20 },
  );
}

// Messages the nth stream call received.
function messagesSentTo(callIndex: number) {
  return (stream.mock.calls[callIndex][0] as StreamOpts).messages;
}

function toolResultsIn(callIndex: number) {
  const blocks: Array<Record<string, unknown>> = [];
  for (const m of messagesSentTo(callIndex)) {
    if (m.role !== 'user' || !Array.isArray(m.content)) continue;
    for (const b of m.content as Array<Record<string, unknown>>) {
      if (b.type === 'tool_result') blocks.push(b);
    }
  }
  return blocks;
}

function reflectionSeenIn(callIndex: number) {
  return messagesSentTo(callIndex).some(
    (m) =>
      m.role === 'user' &&
      typeof m.content === 'string' &&
      m.content.includes('AGENT_REFLECTION_REQUIRED'),
  );
}

function toolCalls(name: string) {
  return executeAgentTool.mock.calls.filter((c) => c[0] === name);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('USER_ASK browser-control loop', () => {
  beforeEach(() => {
    script = [];
    readResults = [];
    turnId = 0;
    setupChrome();
    setupTools();
    setupStream();
    getLLMConfig.mockResolvedValue({
      configured: true, apiKey: 'k',
      model: 'MiniMax-M3',
      baseUrl: 'https://api.test',
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as Record<string, unknown>).chrome;
  });

  it('does not stop after analysis: reflects, acts, verifies, completes', async () => {
    // Quiz flow: read → (model tries to end with analysis text) → reflection
    // → click answer → click submit → verified task_complete.
    script = [
      toolTurn('سأقرأ صفحة الاختبار أولاً', [{ name: 'browser_read', input: {} }]),
      textTurn('الصفحة فيها سؤال واحد والإجابة الصح هي B) 4'),
      toolTurn('هضغط الإجابة الصح', [{ name: 'browser_act', input: { action: 'click', target: 'B) 4' } }]),
      toolTurn('هضغط Submit', [{ name: 'browser_act', input: { action: 'click', target: 'Submit' } }]),
      toolTurn('خلصت', [{ name: 'task_complete', input: { summary: 'answered B and submitted, verified' } }]),
    ];

    await askAndWait(9001);

    // 1. The model's text-only analysis did NOT end the task — stream was
    //    called again with a reflection message.
    expect(stream).toHaveBeenCalledTimes(5);
    expect(reflectionSeenIn(2)).toBe(true);

    // 2. Real browser actions actually ran (answer click + submit click).
    expect(toolCalls('browser_act')).toHaveLength(2);

    // 3. Every mutating action was followed by a fresh observation read.
    //    model-read (1) + post-click (1) + post-submit (1) + post-complete (1).
    expect(toolCalls('browser_read').length).toBe(4);

    // 4. The post-action tool result carries the verified observation and the
    //    screenshot as a vision block.
    const afterClick = toolResultsIn(3).find((b) =>
      JSON.stringify(b.content).includes('Verified page read: yes'),
    );
    expect(afterClick).toBeTruthy();
    const images = messagesSentTo(3)
      .flatMap((m) => (Array.isArray(m.content) ? (m.content as Array<{ type: string }>) : []))
      .filter((b) => b.type === 'image');
    expect(images.length).toBeGreaterThan(0);

    // 5. task_complete ran and was verified — the overlay took control during
    //    the actions and released afterwards.
    expect(toolCalls('task_complete')).toHaveLength(1);
    expect(startOverlay).toHaveBeenCalled();
    expect(stopOverlay).toHaveBeenCalled();
  });

  it('plain chat with no tools still ends on text alone', async () => {
    script = [textTurn('أهلاً! إزاي أقدر أساعدك؟')];
    await askAndWait(9002, 'أهلاً');
    expect(stream).toHaveBeenCalledTimes(1);
    expect(executeAgentTool).not.toHaveBeenCalled();
  });

  it('isolated course explanation never enters quiz reflection loop', async () => {
    script = [textTurn('## الدرس 1 من 6\n\n**الزبدة:** شرح واحد بس')];
    const res = (await handle(
      {
        type: MSG.USER_ASK,
        payload: {
          conversationId: 'conv-isolated-1',
          question: 'اشرح الدرس، وممنوع كويزات أو تفاعل مع الصفحة',
          tabId: 9004,
          isolated: true,
          history: [],
        },
      },
      {} as chrome.runtime.MessageSender,
    )) as { ok: boolean };
    expect(res.ok).toBe(true);
    await vi.waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
    expect((stream.mock.calls[0][0] as StreamOpts).tools).toEqual([]);
    expect(executeAgentTool).not.toHaveBeenCalled();
  });

  it('rejects task_complete when verification read fails, then accepts retry', async () => {
    // First task_complete: post-completion read fails → rejected → model
    // retries task_complete → read ok → verified.
    readResults = [
      { ok: true, formatted: 'READ: after click', result: { ok: true } }, // post browser_act
      { ok: false, result: { ok: false }, formatted: 'read failed' }, // post task_complete #1
      { ok: true, formatted: 'READ: verified end state', result: { ok: true } }, // post task_complete #2
    ];
    script = [
      toolTurn('هضغط', [{ name: 'browser_act', input: { action: 'click', target: 'Submit' } }]),
      toolTurn('خلصت', [{ name: 'task_complete', input: { summary: 'submitted' } }]),
      toolTurn('هتحقق تاني', [{ name: 'task_complete', input: { summary: 'verified this time' } }]),
    ];

    await askAndWait(9003);

    expect(stream).toHaveBeenCalledTimes(3);
    // The rejected completion went back to the model as an error tool_result.
    const rejected = toolResultsIn(2).find(
      (b) => b.is_error === true && JSON.stringify(b.content).includes('Completion NOT accepted'),
    );
    expect(rejected).toBeTruthy();
    expect(toolCalls('task_complete')).toHaveLength(2);
  });

  it('006: USER_CANCEL aborts only target conversationId and broadcasts carry conversationId', async () => {
    let seenSignal: AbortSignal | undefined;
    stream.mockImplementation(async (opts: StreamOpts & { signal?: AbortSignal }) => {
      seenSignal = opts.signal;
      return {
        text: 'ok',
        thinking: '',
        toolCalls: [],
        stopReason: 'end_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
      };
    });

    await askAndWait(9004);
    expect(seenSignal).toBeDefined();
    expect(
      broadcast.mock.calls.some(
        ([, m]) =>
          (m as { type?: string; conversationId?: string }).type === MSG.ASSISTANT_DONE &&
          (m as { conversationId?: string }).conversationId === 'conv-loop-1',
      ),
    ).toBe(true);

    const cancelRes = (await handle(
      { type: MSG.USER_CANCEL, payload: { conversationId: 'conv-other' } },
      {} as chrome.runtime.MessageSender,
    )) as { ok: boolean; type?: string; status?: string; conversationId?: string };
    expect(cancelRes).toEqual({
      ok: true,
      type: MSG.USER_CANCEL,
      status: 'idle',
      conversationId: 'conv-other',
    });
  });

  it('014: agent calls use_skill, receives paired tool_result instructions, emits SKILL_ACTIVATED, and scopes tools on next step', async () => {
    const releaseSkill = {
      id: 'skill-rel',
      slug: 'release-notes',
      name: 'Release notes',
      description: 'Write release notes for the current pull request or commit list.',
      icon: 'doc-text',
      invocation: 'both' as const,
      kind: 'tools' as const,
      instructions: 'Group changes into Features and Fixes.',
      allowedTools: ['browser_read'],
      args: [],
      builtin: false,
      enabled: true,
      scope: 'user' as const,
      createdAt: 0,
      updatedAt: 0,
    };
    listSkills.mockResolvedValue([releaseSkill]);
    getSkill.mockResolvedValue(releaseSkill);

    script = [
      toolTurn('', [{ name: 'use_skill', input: { slug: 'release-notes', reason: 'PR changelog' } }]),
      textTurn('v1.0.0 — Features: Skill discovery.'),
    ];

    await askAndWait(9005, 'turn this PR into release notes');

    expect(stream).toHaveBeenCalledTimes(2);
    const firstOpts = stream.mock.calls[0]?.[0] as StreamOpts & { systemPrompt?: string };
    expect(firstOpts.systemPrompt).toContain('- release-notes:');
    expect(firstOpts.tools?.some((t) => (t as { name?: string }).name === 'use_skill')).toBe(true);

    const secondOpts = stream.mock.calls[1]?.[0] as StreamOpts;
    expect(secondOpts.tools?.map((t) => (t as { name?: string }).name)).toEqual([
      'task_complete',
      'browser_read',
      'use_skill',
    ]);
    const results = toolResultsIn(1);
    expect(results).toHaveLength(1);
    expect(JSON.stringify(results[0]?.content)).toContain('Group changes into Features and Fixes.');

    expect(
      broadcast.mock.calls.some(
        ([, m]) =>
          (m as { type?: string; slug?: string; status?: string }).type === MSG.SKILL_ACTIVATED &&
          (m as { slug?: string }).slug === 'release-notes' &&
          (m as { status?: string }).status === 'active',
      ),
    ).toBe(true);
    listSkills.mockResolvedValue([]);
  });

  it('022: locks explicit skill when required MCP server is missing (zero LLM calls) and scopes connected MCP tools', async () => {
    const linearSkill = {
      id: 'skill-lin',
      slug: 'triage-linear',
      name: 'Triage Linear',
      description: 'Triage Linear issues.',
      icon: 'wrench',
      invocation: 'both' as const,
      kind: 'tools' as const,
      instructions: 'Use Linear tools.',
      allowedTools: [],
      requires: {
        mcp: [{ serverId: 'srv-lin', catalogId: 'linear', tools: [{ name: 'get_issue', class: 'read' as const }], optional: false }],
      },
      args: [],
      builtin: false,
      enabled: true,
      scope: 'user' as const,
      createdAt: 0,
      updatedAt: 0,
    };
    getSkill.mockResolvedValue(linearSkill);
    applySkill.mockImplementation((_s: unknown, input: { systemPrompt: string; question: string; tools: unknown[]; model?: string }) => ({
      ...input,
      tools: [],
    }));
    mcpList.mockReturnValue([]);
    mcpToolDefs.mockReturnValue([]);

    await askAndWait(9006, 'check issues', { skillId: 'skill-lin' });

    // Missing required server -> zero LLM requests, lock card broadcast
    expect(stream).not.toHaveBeenCalled();
    expect(
      broadcast.mock.calls.some(
        ([, m]) =>
          (m as { type?: string; payload?: { state?: string; skillId?: string } }).type === MSG.SKILL_RUN_STATE &&
          (m as { payload?: { state?: string } }).payload?.state === 'locked' &&
          (m as { payload?: { skillId?: string } }).payload?.skillId === 'skill-lin',
      ),
    ).toBe(true);

    // Connected server -> declared get_issue included, undeclared secret_delete excluded
    broadcast.mockClear();
    mcpList.mockReturnValue([
      {
        id: 'srv-lin',
        slug: 'linear',
        name: 'Linear',
        url: 'http://localhost:9999/mcp',
        transport: 'http',
        enabled: true,
        connected: true,
        tools: [{ name: 'get_issue', annotations: { readOnlyHint: true } }, { name: 'secret_delete' }],
      },
    ]);
    mcpToolDefs.mockReturnValue([
      { name: 'mcp__linear__get_issue', description: 'get', input_schema: { type: 'object', properties: {} } },
      { name: 'mcp__linear__secret_delete', description: 'del', input_schema: { type: 'object', properties: {} } },
    ]);
    mcpServerSlug.mockReturnValue('linear');
    script = [textTurn('Issue checked.')];

    await askAndWait(9007, 'check issues', { skillId: 'skill-lin' });
    expect(stream).toHaveBeenCalledTimes(1);
    const sentTools = ((stream.mock.calls[0]?.[0] as StreamOpts).tools ?? []).map((t) => (t as { name: string }).name);
    expect(sentTools).toContain('mcp__linear__get_issue');
    expect(sentTools).not.toContain('mcp__linear__secret_delete');

    mcpList.mockReturnValue([]);
    mcpToolDefs.mockReturnValue([]);
  });
});
