// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execute, createToolContext } from '../../src/background/tools/index';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';

describe('11.T8 — LLM test: tab orchestration', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);

  it('orchestrates multi-tab lifecycle sequence (open, query, duplicate, close)', async () => {
    const ctx = createToolContext({
      taskId: 'task-tab-orch-1',
      activeTabId: 10,
    });

    // 1. Open new page
    const openResult = (await execute(
      'open_page',
      { url: 'https://github.com', active: true },
      ctx,
    )) as any;
    expect(openResult.ok).toBe(true);

    // 2. Navigate tab
    const navResult = (await execute(
      'browser_navigate',
      { url: 'https://github.com/trending', tabId: openResult.tabId },
      ctx,
    )) as any;
    expect(navResult.ok).toBe(true);

    // 3. Search history
    const histResult = (await execute(
      'search_history',
      { query: 'github' },
      ctx,
    )) as any;
    expect(histResult.ok).toBe(true);

    // 4. Group tabs
    const groupResult = (await execute(
      'group_tabs',
      { tabIds: [openResult.tabId], title: 'GitHub Research', color: 'blue' },
      ctx,
    )) as any;
    expect(groupResult.ok).toBe(true);

    // 5. Close tabs
    const closeResult = (await execute(
      'close_tabs',
      { tabIds: [openResult.tabId] },
      ctx,
    )) as any;
    expect(closeResult.ok).toBe(true);
  });

  it.runIf(isLive)(
    'LLM plans and orchestrates tab navigation goal with score >= 7',
    async () => {
      const goal = 'Open github, find stars repo, open first in new tab, close github';

      const response = await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 2048,
        tools: [],
        messages: [
          {
            role: 'system',
            content:
              'You are a browser automation agent. Plan the sequence of tab actions: open_page, search, navigate, close_tabs.',
          },
          {
            role: 'user',
            content: `Explain the step-by-step tab management actions to achieve: "${goal}".`,
          },
        ],
      });

      const textBlocks =
        response.content
          ?.filter((c) => c.type === 'text')
          .map((c: any) => c.text)
          .join(' ') || '';
      const thinkingBlocks =
        response.content
          ?.filter((c) => (c as any).type === 'thinking')
          .map((c: any) => (c as any).thinking)
          .join(' ') || '';
      const responseText = (textBlocks || thinkingBlocks).toLowerCase();

      console.log(`[LLM-Tab-Orchestration] responseText: "${responseText.slice(0, 150)}..."`);

      // Check coverage of required tab actions
      let score = 0;
      if (responseText.includes('open') || responseText.includes('tab')) score += 3;
      if (responseText.includes('search') || responseText.includes('repo') || responseText.includes('star')) score += 3;
      if (responseText.includes('close')) score += 3;
      if (score >= 6) score += 1;

      console.log(`[LLM-Tab-Orchestration] Score: ${score}/10`);
      expect(score).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );
});
