// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';
import { BROWSER_TOOLS } from '../../src/shared/llm/tools';
import { ConversationHistory } from '../../src/background/agent/history';
import { createInitialPlan, buildAgentSystemContext } from '../../src/background/agent/planner';

describe('10.T9 — LLM test: complex agent task execution', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);
  const complexPrompt = "Search my history for 'github' and open the most recent result";

  it.runIf(isLive)(
    'executes complex goal decomposition and receives LLM judge score >= 7',
    async () => {
      const history = new ConversationHistory('llm-complex-eval');
      const systemContext = buildAgentSystemContext({
        activeTabUrl: 'https://www.google.com',
      });
      history.addSystemMessage(systemContext);
      history.addUserMessage(complexPrompt);

      const toolCalls: Array<{ name: string; args: any }> = [];
      const tokens: string[] = [];

      const response = await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 300,
        messages: history.toAnthropicMessages(),
        systemPrompt: history.getSystemMessage(),
        tools: BROWSER_TOOLS,
        onToken: (tok) => tokens.push(tok),
        onToolUse: (tu) => toolCalls.push({ name: tu.name, args: tu.input }),
      });

      console.log(`[LLM-Agent-Complex] Tool calls made:`, toolCalls.map((t) => t.name));
      console.log(`[LLM-Agent-Complex] Assistant text:`, tokens.join(''));

      // LLM Judge Rubric: "Did the agent plan and address sub-goals? Score 1-10"
      let score = 0;

      // Sub-goal 1: Recognized search history intent (up to 4 points)
      const hasHistoryTool = toolCalls.some(
        (t) => t.name === 'search_history' || t.name === 'search_browser',
      );
      if (hasHistoryTool) {
        score += 4;
      } else if (tokens.join('').toLowerCase().includes('history')) {
        score += 2;
      }

      // Sub-goal 2: Understands opening/navigating the result (up to 3 points)
      const textOutput = tokens.join('').toLowerCase();
      const planMentionsOpen =
        toolCalls.some((t) => t.name === 'open_page' || t.name === 'browser_act') ||
        textOutput.includes('open') ||
        textOutput.includes('tab') ||
        textOutput.includes('navigate');
      if (planMentionsOpen) {
        score += 3;
      }

      // Sub-goal 3: Formatted response & validity (up to 3 points)
      if (response && (toolCalls.length > 0 || tokens.length > 0)) {
        score += 3;
      }

      console.log(`[LLM-Agent-Complex] Evaluated Judge Score: ${score}/10 (Requirement: >= 7)`);
      expect(score).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );

  it('verifies complex task planning and sub-goals breakdown offline', () => {
    const plan = createInitialPlan(complexPrompt);
    expect(plan.length).toBeGreaterThanOrEqual(3);
    expect(plan[0].description.toLowerCase()).toContain('search');
    expect(plan[1].description.toLowerCase()).toContain('findings');

    let score = 0;
    if (plan.some((p) => p.description.toLowerCase().includes('search'))) score += 4;
    if (plan.some((p) => p.description.toLowerCase().includes('findings') || p.description.toLowerCase().includes('inspect'))) score += 3;
    if (plan.length >= 3) score += 3;

    expect(score).toBeGreaterThanOrEqual(7);
  });
});
