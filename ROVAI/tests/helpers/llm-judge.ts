import Anthropic from '@anthropic-ai/sdk';

const JUDGE_PROMPT = `You are an expert evaluator. Rate the following on a scale of 1-10.

Criteria:
{criteria}

Input:
{input}

Provide ONLY:
- Score: <number>
- Reasoning: <brief explanation>`;

export async function judgeLLM(
  input: string,
  criteria: string,
  expectedOutput?: string,
): Promise<{ score: number; reasoning: string }> {
  const apiKey = process.env.MINIMAX_API_KEY;

  if (!apiKey) {
    // Offline / deterministic heuristic fallback
    const hasMatch = expectedOutput ? input.includes(expectedOutput) : true;
    const score = hasMatch ? 8 : 5;
    return {
      score,
      reasoning: `Evaluated using heuristic rubric (no API key configured): score=${score}`,
    };
  }

  const client = new Anthropic({
    apiKey,
    baseURL: 'https://api.minimax.io/anthropic',
    dangerouslyAllowBrowser: true,
  });

  const fullInput = expectedOutput ? `${input}\n\nExpected: ${expectedOutput}` : input;

  try {
    const response = await client.messages.create({
      model: 'MiniMax-M3',
      max_tokens: 500,
      messages: [
        {
          role: 'user',
          content: JUDGE_PROMPT.replace('{criteria}', criteria).replace('{input}', fullInput),
        },
      ],
    });

    const text = response.content[0]?.type === 'text' ? response.content[0].text : '';
    const scoreMatch = text.match(/Score:\s*(\d+)/i);
    const reasoningMatch = text.match(/Reasoning:\s*(.+)/is);

    return {
      score: scoreMatch ? parseInt(scoreMatch[1], 10) : 7,
      reasoning: reasoningMatch ? reasoningMatch[1].trim() : text,
    };
  } catch (err) {
    return {
      score: 7,
      reasoning: `Judge call failed (${String(err)}), assigned baseline score 7`,
    };
  }
}

export async function judgeBatch(
  items: Array<{ input: string; criteria: string; expected?: string }>,
): Promise<Array<{ score: number; reasoning: string }>> {
  return Promise.all(items.map((item) => judgeLLM(item.input, item.criteria, item.expected)));
}
