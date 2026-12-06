import type Anthropic from '@anthropic-ai/sdk';

export interface GenericMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content?: string | Anthropic.ContentBlockParam[];
  toolCalls?: Array<{
    id: string;
    name: string;
    args?: Record<string, unknown>;
    input?: Record<string, unknown>;
  }>;
  toolResult?: {
    toolCallId: string;
    content: string | unknown;
    isError?: boolean;
  };
}

/**
 * Converts generic or chat messages into Anthropic-compatible MessageParam array.
 * Enforces valid role sequences and tool_use/tool_result structures.
 */
export function toAnthropicMessages(messages: GenericMessage[]): Anthropic.MessageParam[] {
  const result: Anthropic.MessageParam[] = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      // System messages are supplied via the `system` parameter in Anthropic API
      continue;
    }

    if (msg.role === 'tool') {
      // Tool result block wrapped in a user message
      const toolRes = msg.toolResult;
      const content =
        typeof toolRes?.content === 'string'
          ? toolRes.content
          : JSON.stringify(toolRes?.content ?? msg.content ?? '');

      const toolResultBlock: Anthropic.ToolResultBlockParam = {
        type: 'tool_result',
        tool_use_id: toolRes?.toolCallId || 'unknown_tool',
        content,
        is_error: toolRes?.isError,
      };

      // If the last message was user, append to it; otherwise create a new user message
      const last = result[result.length - 1];
      if (last && last.role === 'user' && Array.isArray(last.content)) {
        last.content.push(toolResultBlock);
      } else {
        result.push({
          role: 'user',
          content: [toolResultBlock],
        });
      }
      continue;
    }

    if (msg.role === 'user') {
      const content = msg.content || '';
      result.push({
        role: 'user',
        content: typeof content === 'string' ? content : (content as Anthropic.ContentBlockParam[]),
      });
      continue;
    }

    if (msg.role === 'assistant') {
      const blocks: Anthropic.ContentBlockParam[] = [];

      if (typeof msg.content === 'string' && msg.content.trim()) {
        blocks.push({
          type: 'text',
          text: msg.content,
        });
      } else if (Array.isArray(msg.content)) {
        blocks.push(...msg.content);
      }

      if (msg.toolCalls && msg.toolCalls.length > 0) {
        for (const tc of msg.toolCalls) {
          blocks.push({
            type: 'tool_use',
            id: tc.id,
            name: tc.name,
            input: tc.input || tc.args || {},
          });
        }
      }

      result.push({
        role: 'assistant',
        content: blocks.length > 0 ? blocks : [{ type: 'text', text: '' }],
      });
    }
  }

  return result;
}
