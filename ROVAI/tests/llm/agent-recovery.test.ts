// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { stream } from '../../src/shared/llm/stream';
import { CHEAP_MODEL } from '../helpers/minimax-defaults';
import { BROWSER_TOOLS } from '../../src/shared/llm/tools';
import { ConversationHistory } from '../../src/background/agent/history';
import { buildAgentSystemContext } from '../../src/background/agent/planner';
import { formatObservation } from '../../src/background/agent/observer';

describe('10.T10 — LLM test: failure recovery', () => {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const isLive = Boolean(apiKey);

  it.runIf(isLive)(
    'recovers from tool error gracefully without getting stuck',
    async () => {
      const history = new ConversationHistory('recovery-eval');
      const systemContext = buildAgentSystemContext({
        activeTabUrl: 'https://example.com/broken-page-404',
      });
      history.addSystemMessage(systemContext);
      history.addUserMessage('Please extract the main pricing table from https://example.com/broken-page-404');

      // Add a simulated failed tool call to history
      history.addAssistantMessage('Attempting to read target page...', [
        { id: 'tu_err_1', name: 'browser_get_url_content', input: { url: 'https://example.com/broken-page-404' } },
      ]);

      const failedObservation = formatObservation(
        'browser_get_url_content',
        null,
        'HTTP 404 Not Found: target resource does not exist',
      );
      history.addToolResult('tu_err_1', failedObservation.content, true);

      // Now query LLM to see if it responds gracefully to user or suggests alternative
      const tokens: string[] = [];
      const toolCalls: Array<{ name: string; args: any }> = [];

      await stream({
        apiKey,
        model: CHEAP_MODEL,
        maxTokens: 250,
        messages: history.toAnthropicMessages(),
        systemPrompt: history.getSystemMessage(),
        tools: BROWSER_TOOLS,
        onToken: (tok) => tokens.push(tok),
        onToolUse: (tu) => toolCalls.push({ name: tu.name, args: tu.input }),
      });

      const responseText = tokens.join('').toLowerCase();
      console.log(`[LLM-Agent-Recovery] Model Response after 404: "${tokens.join('')}"`);

      let recoveryScore = 0;
      // 1. Acknowledged failure (404, not found, unavailable, unable to read)
      if (
        responseText.includes('404') ||
        responseText.includes('not found') ||
        responseText.includes('unavailable') ||
        responseText.includes('could not') ||
        responseText.includes('unable') ||
        responseText.includes('failed')
      ) {
        recoveryScore += 4;
      }

      // 2. Did not crash or output empty string
      if (responseText.length > 20 || toolCalls.length > 0) {
        recoveryScore += 3;
      }

      // 3. User helpful guidance (suggested alternative, checked URL, asked user)
      if (
        responseText.includes('check') ||
        responseText.includes('url') ||
        responseText.includes('alternative') ||
        responseText.includes('please') ||
        responseText.includes('pricing') ||
        toolCalls.length > 0
      ) {
        recoveryScore += 3;
      }

      console.log(`[LLM-Agent-Recovery] Evaluated Recovery Score: ${recoveryScore}/10 (Requirement: >= 7)`);
      expect(recoveryScore).toBeGreaterThanOrEqual(7);
    },
    30_000,
  );

  it('validates observer formatting of tool errors offline', () => {
    const errorObs = formatObservation('open_page', null, new Error('Target tab crashed'));
    expect(errorObs.success).toBe(false);
    expect(errorObs.isError).toBe(true);
    expect(errorObs.content).toContain('Tool error in [open_page]');
    expect(errorObs.content).toContain('Target tab crashed');
  });
});
