// Seam between the app's Anthropic-shaped history/tools and the Vercel AI SDK.
// The agent loop, history and tool registry keep their format (design D-07); only this file
// translates, so any provider the AI SDK supports can serve the same conversation.
import { jsonSchema, tool } from 'ai';
import type { JSONSchema7, ModelMessage, ToolSet } from 'ai';
import type Anthropic from '@anthropic-ai/sdk';

type ToolResultOutput = Extract<ModelMessage, { role: 'tool' }>['content'][number] extends infer P
  ? P extends { output: infer O }
    ? O
    : never
  : never;

type ContentPart = Extract<ToolResultOutput, { type: 'content' }>['value'][number];

function dataOf(source: { type: string; data?: string; url?: string; media_type?: string }): string | URL {
  return source.type === 'url' ? new URL(String(source.url)) : String(source.data);
}

function toolResultOutput(block: Anthropic.ToolResultBlockParam): ToolResultOutput {
  const content = block.content;
  if (content === undefined || typeof content === 'string') {
    return { type: block.is_error ? 'error-text' : 'text', value: content ?? '' };
  }
  const hasImage = content.some((b) => b.type === 'image');
  if (block.is_error || !hasImage) {
    const text = content.map((b) => (b.type === 'text' ? b.text : '')).filter(Boolean).join('\n');
    return { type: block.is_error ? 'error-text' : 'text', value: text };
  }
  return {
    type: 'content',
    value: content.flatMap((b): ContentPart[] => {
      if (b.type === 'text') return [{ type: 'text', text: b.text }];
      if (b.type === 'image') {
        const src = b.source as { type: string; data?: string; url?: string; media_type?: string };
        const data = dataOf(src);
        return [
          {
            type: 'file',
            mediaType: src.media_type ?? 'image/png',
            data: typeof data === 'string' ? { type: 'data', data } : { type: 'url', url: data },
          },
        ];
      }
      return [];
    }),
  };
}

/** Anthropic-shaped history → AI SDK ModelMessage[]. Preserves tool_use/tool_result pairing by id. */
export function toModelMessages(messages: Anthropic.MessageParam[]): ModelMessage[] {
  const toolNames = new Map<string, string>();
  for (const m of messages) {
    if (m.role === 'assistant' && Array.isArray(m.content)) {
      for (const b of m.content) if (b.type === 'tool_use') toolNames.set(b.id, b.name);
    }
  }

  const out: ModelMessage[] = [];
  for (const m of messages) {
    if (m.role === 'user') {
      if (typeof m.content === 'string') {
        out.push({ role: 'user', content: m.content });
        continue;
      }
      const results: Anthropic.ToolResultBlockParam[] = [];
      const parts: Extract<ModelMessage, { role: 'user' }>['content'] = [];
      const userParts = parts as Exclude<typeof parts, string>;
      for (const b of m.content) {
        if (b.type === 'tool_result') results.push(b);
        else if (b.type === 'text') userParts.push({ type: 'text', text: b.text });
        else if (b.type === 'image') {
          const src = b.source as { type: string; data?: string; url?: string; media_type?: string };
          userParts.push({ type: 'image', image: dataOf(src), ...(src.media_type ? { mediaType: src.media_type } : {}) });
        } else if (b.type === 'document') {
          const src = b.source as { type: string; data?: string; url?: string; media_type?: string };
          if (src.type === 'text') userParts.push({ type: 'text', text: String((src as { data?: string }).data ?? '') });
          else userParts.push({ type: 'file', data: dataOf(src), mediaType: src.media_type ?? 'application/pdf' });
        }
      }
      // Anthropic puts tool results first in a user turn; AI SDK wants them in their own tool message.
      if (results.length) {
        out.push({
          role: 'tool',
          content: results.map((r) => ({
            type: 'tool-result' as const,
            toolCallId: r.tool_use_id,
            toolName: toolNames.get(r.tool_use_id) ?? 'unknown',
            output: toolResultOutput(r),
          })),
        });
      }
      if (userParts.length) out.push({ role: 'user', content: userParts });
      continue;
    }

    if (typeof m.content === 'string') {
      if (m.content) out.push({ role: 'assistant', content: m.content });
      continue;
    }
    const parts: Exclude<Extract<ModelMessage, { role: 'assistant' }>['content'], string> = [];
    for (const b of m.content) {
      if (b.type === 'text') {
        if (b.text) parts.push({ type: 'text', text: b.text });
      } else if (b.type === 'thinking') {
        parts.push({
          type: 'reasoning',
          text: b.thinking,
          ...(b.signature ? { providerOptions: { anthropic: { signature: b.signature } } } : {}),
        });
      } else if (b.type === 'redacted_thinking') {
        parts.push({ type: 'reasoning', text: '', providerOptions: { anthropic: { redactedData: b.data } } });
      } else if (b.type === 'tool_use') {
        parts.push({ type: 'tool-call', toolCallId: b.id, toolName: b.name, input: b.input });
      }
    }
    if (parts.length) out.push({ role: 'assistant', content: parts });
  }
  return repairToolPairing(out);
}

/**
 * The AI SDK refuses a prompt whose tool calls and results don't pair up (the Anthropic API did too, but
 * only after a round trip). Trimmed history or a resumed checkpoint can leave an orphan on either side:
 * drop results with no call, and answer calls with no result by an error result.
 */
export function repairToolPairing(messages: ModelMessage[]): ModelMessage[] {
  const out: ModelMessage[] = [];
  let pending: Array<{ id: string; name: string }> = [];
  const flushPending = () => {
    if (pending.length === 0) return;
    out.push({
      role: 'tool',
      content: pending.map((c) => ({
        type: 'tool-result' as const,
        toolCallId: c.id,
        toolName: c.name,
        output: { type: 'error-text' as const, value: 'Tool result unavailable (the step was interrupted).' },
      })),
    });
    pending = [];
  };
  for (const m of messages) {
    if (m.role === 'tool') {
      const known = new Set(pending.map((c) => c.id));
      const kept = (m.content as Array<{ toolCallId: string }>).filter((r) => known.has(r.toolCallId));
      for (const r of kept) pending = pending.filter((c) => c.id !== r.toolCallId);
      if (kept.length) out.push({ ...m, content: kept } as ModelMessage);
      flushPending();
      continue;
    }
    flushPending();
    out.push(m);
    if (m.role === 'assistant' && Array.isArray(m.content)) {
      pending = (m.content as Array<{ type: string; toolCallId?: string; toolName?: string }>)
        .filter((p) => p.type === 'tool-call')
        .map((p) => ({ id: String(p.toolCallId), name: String(p.toolName) }));
    }
  }
  flushPending();
  return out;
}

/** Anthropic tool definitions → AI SDK tools without `execute`: the app's own executor runs them. */
export function toAiTools(tools: Anthropic.Tool[] | undefined): ToolSet | undefined {
  if (!tools || tools.length === 0) return undefined;
  const set: ToolSet = {};
  for (const t of tools) {
    set[t.name] = tool({
      description: t.description ?? '',
      inputSchema: jsonSchema(t.input_schema as JSONSchema7),
    });
  }
  return set;
}

export type StopReason = 'end_turn' | 'max_tokens' | 'tool_use';

export function toStopReason(finish: string | undefined): StopReason {
  if (finish === 'tool-calls') return 'tool_use';
  if (finish === 'length') return 'max_tokens';
  return 'end_turn';
}

/** Builds the Anthropic-shaped assistant message the rest of the app consumes. */
export function toAnthropicMessage(args: {
  blocks: Anthropic.ContentBlock[];
  model: string;
  finishReason?: string;
  inputTokens?: number;
  outputTokens?: number;
}): Anthropic.Message {
  return {
    id: `msg_${Date.now().toString(36)}`,
    type: 'message',
    role: 'assistant',
    content: args.blocks,
    model: args.model,
    stop_reason: toStopReason(args.finishReason),
    stop_sequence: null,
    usage: { input_tokens: args.inputTokens ?? 0, output_tokens: args.outputTokens ?? 0 },
  } as unknown as Anthropic.Message;
}
