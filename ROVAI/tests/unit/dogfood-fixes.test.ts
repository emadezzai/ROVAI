import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConversationHistory } from '../../src/background/agent/history';
import { AgentTask } from '../../src/background/agent/loop';
import * as chatHistory from '../../src/background/chat/history';

describe('027 dogfood regression suite — root causes', () => {
  beforeEach(() => {
    chatHistory._resetForTests();
  });

  it('Bug 1: read-only tools (browser_read / page_snapshot) must NOT mark task as mutating or block plain-text explanations', () => {
    const task = new AgentTask({
      taskId: 'test-explain-1',
      initialPrompt: 'اشرحلي الصفحة دي',
      reflection: 'on-mutation',
      overlay: 'never',
      checkpoint: false,
      skipInitialObservation: true,
    });

    // Simulate step 1: model called browser_read (read-only), step 2: model explains in plain text
    (task as unknown as { currentStep: number }).currentStep = 2;
    const decision = task.shouldStop({
      assistantText: 'الصفحة دي بتشرح أساسيات Docker وإزاي تبني container.',
      toolCalls: [],
      toolResults: [],
    });

    expect(decision.shouldStop).toBe(true);
    expect(decision.reason).toBe('no_tool_calls');
  });

  it('Bug 2: normal Arabic/English explanation openings must NOT trigger refusal/intent reflection loop', () => {
    const task = new AgentTask({
      taskId: 'test-explain-2',
      initialPrompt: 'اشرحلي إزاي أستخدم Git rebase',
      reflection: 'on-mutation',
      overlay: 'never',
      checkpoint: false,
      skipInitialObservation: true,
    });
    (task as unknown as { currentStep: number }).currentStep = 1;

    for (const reply of [
      'سأقوم بشرح الفرق بين merge و rebase ببساطة.',
      'Let me explain how Docker layers work step by step.',
      'ما ينفعش تعمل force push على main من غير ما تراجع الفريق.',
    ]) {
      const decision = task.shouldStop({
        assistantText: reply,
        toolCalls: [],
        toolResults: [],
      });
      expect(decision.shouldStop).toBe(true);
    }
  });

  it('029: after a page action, merely announcing the next action is not a final answer', () => {
    const task = new AgentTask({
      taskId: 'test-stall-1',
      initialPrompt: 'حل الكويز',
      reflection: 'on-mutation',
      overlay: 'never',
      checkpoint: false,
      skipInitialObservation: true,
    });
    Object.assign(task as unknown as Record<string, unknown>, { currentStep: 3, usedMutatingTool: true });

    for (const reply of ['هضغط Submit', 'خليني أضغط على الزرار', 'دلوقتي هختار الإجابة التانية', 'Now I will click Submit']) {
      const decision = task.shouldStop({ assistantText: reply, toolCalls: [], toolResults: [] });
      expect(decision.reason, reply).toBe('missing_completion');
    }
    expect(task.shouldStop({ assistantText: 'ضغطت Submit والإجابة اتسجلت.', toolCalls: [], toolResults: [] }).shouldStop).toBe(true);
  });

  it('Bug 3: ConversationHistory.trim preserves user-first invariant and compacts old screenshots', () => {
    const hist = new ConversationHistory('test-trim');
    hist.addUserMessage('Start a long task');
    for (let i = 0; i < 8; i++) {
      hist.addAssistantMessage(`Step ${i}`, [{ id: `tu_${i}`, name: 'browser_act', input: { action: 'click' } }]);
      hist.addToolResult(`tu_${i}`, `ok step ${i}`, false);
      hist.addUserMessage([
        { type: 'text', text: `Visual browser state after step ${i}` },
        {
          type: 'image',
          source: {
            type: 'base64',
            media_type: 'image/jpeg',
            data: 'A'.repeat(20_000),
          },
        },
      ]);
    }

    // Trim to a moderate token budget — should strip old images first and never leave assistant as message[0]
    hist.trim(8000);
    const msgs = hist.toAnthropicMessages();
    expect(msgs.length).toBeGreaterThan(0);
    expect(msgs[0].role).toBe('user');
    // Old images should be stripped so recent steps fit cleanly
    const imageCount = msgs.reduce((count, m) => {
      if (!Array.isArray(m.content)) return count;
      return count + m.content.filter((b) => b.type === 'image').length;
    }, 0);
    expect(imageCount).toBeLessThanOrEqual(2);
    expect(hist.getTokenEstimate()).toBeLessThanOrEqual(8000);
  });

  it('Bug 4: chatHistory.sliceForPrompt never leaves an assistant message as message[0]', () => {
    // 21 messages: user, asst, user, asst, ..., user (index 20)
    const msgs = Array.from({ length: 21 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `msg-${i}`,
    }));
    // Expect helper exported from chat/history
    expect(typeof (chatHistory as unknown as { sliceRecent?: unknown }).sliceRecent).toBe('function');
    const sliced = (chatHistory as unknown as { sliceRecent: (m: typeof msgs, max?: number) => typeof msgs }).sliceRecent(msgs, 20);
    expect(sliced[0].role).toBe('user');
    expect(sliced[sliced.length - 1].content).toBe('msg-20');
  });

  it('Bug 5: browser_read returns ok:false on failure instead of fake example.com placeholder', async () => {
    const { browserReadHandler } = await import('../../src/background/tools/browser-read');
    const ctx = {
      taskId: 't1',
      activeTabId: 999,
      sidecarTabId: null,
      resolveTabId: vi.fn().mockResolvedValue(999),
      updateStatus: vi.fn().mockResolvedValue(undefined),
      broadcast: vi.fn(),
      log: vi.fn(),
    };
    // Make chrome.tabs / chrome.scripting unavailable or throw so fallback catch runs
    const origChrome = (globalThis as { chrome?: unknown }).chrome;
    (globalThis as { chrome?: unknown }).chrome = {
      tabs: {
        get: vi.fn().mockResolvedValue({ id: 999, status: 'complete' }),
        sendMessage: vi.fn().mockRejectedValue(new Error('No receiver')),
      },
      scripting: {
        executeScript: vi.fn().mockRejectedValue(new Error('Cannot access chrome:// URL')),
      },
    };
    try {
      const res = (await browserReadHandler({}, ctx as never)) as { ok?: boolean; text?: string; error?: string };
      expect(res.ok).toBe(false);
      expect(res.error).toBeTruthy();
      expect(res.text ?? '').not.toContain('Example page content for testing browser_read');
    } finally {
      (globalThis as { chrome?: unknown }).chrome = origChrome;
    }
  });
});
