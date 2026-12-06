import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import type Anthropic from '@anthropic-ai/sdk';
import { AGENT_SYSTEM_PROMPT } from './prompts';
import { BROWSER_TOOLS } from './tools';
import { MAX_TOKENS } from './config';
import { isRetryableError, retryDelayMs, sleep, RETRY_MAX_ATTEMPTS } from './retry';
import { toAiTools, toAnthropicMessage, toModelMessages } from './adapter';
import { getModelResolver } from './model-resolver';

export interface StreamParams {
  /** Explicit credentials for an Anthropic-wire endpoint (tests, unsaved-key checks). Normally omitted. */
  apiKey?: string;
  /** A pre-resolved AI SDK model; wins over `slot`/`model`. */
  languageModel?: LanguageModel;
  /** Logical slot the call runs on (default 'chat'). */
  slot?: 'chat' | 'agent' | 'fast' | 'vision';
  messages: Anthropic.MessageParam[];
  systemPrompt?: string;
  tools?: Anthropic.Tool[];
  signal?: AbortSignal;
  model?: string;
  maxTokens?: number;
  enableThinking?: boolean;
  baseURL?: string;
  /** Abort if no chunk arrives within this window (ms). Defaults to 90_000. */
  idleTimeoutMs?: number;
  onToken?: (text: string) => void;
  onThinking?: (text: string) => void;
  onToolUse?: (toolUse: Anthropic.ToolUseBlock) => void;
  onComplete?: (message: Anthropic.Message) => void;
  onError?: (error: Error) => void;
}

export async function stream(params: StreamParams): Promise<Anthropic.Message> {
  const model = params.model || 'auto';

  if (model === 'mock' || params.apiKey === 'mock') {
    const isFirstStep = !params.messages.some((m) => m.role === 'assistant');
    // Simulated delay to test concurrency, pause, and step execution
    await new Promise((r) => setTimeout(r, 600));
    if (params.signal?.aborted) {
      throw new Error('Operation aborted');
    }

    if (isFirstStep) {
      // Test seam: a first user message of the form "mocktool:<name> <url>"
      // makes the mock call that tool instead of the default browser_read —
      // lets integration tests drive e.g. `navigate` without a real LLM.
      const firstUser = params.messages.find((m) => m.role === 'user');
      const firstText =
        typeof firstUser?.content === 'string'
          ? firstUser.content
          : Array.isArray(firstUser?.content)
            ? (firstUser.content.find((b) => (b as { type?: string })?.type === 'text') as { text?: string } | undefined)?.text
            : '';
      const mockDirective = /^mocktool:(\w+)\s*(\S+)?/i.exec(String(firstText ?? '').trim());
      const toolUse = {
        type: 'tool_use',
        id: `tu_mock_${Date.now()}`,
        name: mockDirective ? mockDirective[1] : 'browser_read',
        input: mockDirective
          ? mockDirective[2]
            ? { url: mockDirective[2] }
            : {}
          : { frameIndex: 0 },
      } as unknown as Anthropic.ToolUseBlock;
      params.onToolUse?.(toolUse);
      const mockMsg = {
        id: `msg_mock_${Date.now()}`,
        type: 'message',
        role: 'assistant',
        content: [toolUse],
        model,
        stop_reason: 'tool_use',
        stop_sequence: null,
        usage: { input_tokens: 15, output_tokens: 15 },
      } as unknown as Anthropic.Message;
      params.onComplete?.(mockMsg);
      return mockMsg;
    }

    const mockContent = [
      { type: 'text', text: 'Simulated model response' },
    ];
    params.onToken?.('Simulated model response');
    const mockMsg = {
      id: `msg_mock_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      content: mockContent,
      model,
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 10 },
    } as unknown as Anthropic.Message;
    params.onComplete?.(mockMsg);
    return mockMsg;
  }

  // Resolve which provider/model serves this call: injected model > explicit ref > slot.
  const resolved = params.languageModel
    ? { model: params.languageModel, modelId: String(params.model ?? 'custom'), providerId: 'custom', providerOptions: undefined, reasoning: true }
    : await getModelResolver()({
        slot: params.slot,
        model: params.model,
        apiKey: params.apiKey,
        baseURL: params.baseURL,
      });

  // System text may arrive as system-role messages or the systemPrompt param.
  const rawMessages = params.messages as Array<{ role: string; content: unknown }>;
  const systemParts: string[] = [];
  const validMessages: Anthropic.MessageParam[] = [];
  for (const msg of rawMessages) {
    if (msg.role === 'system') {
      if (typeof msg.content === 'string') systemParts.push(msg.content);
    } else if (msg.role === 'user' || msg.role === 'assistant') {
      validMessages.push(msg as Anthropic.MessageParam);
    }
  }

  const effectiveSystemPrompt = [
    params.systemPrompt || (systemParts.length === 0 ? AGENT_SYSTEM_PROMPT : ''),
    ...systemParts,
  ]
    .filter(Boolean)
    .join('\n\n');

  // An explicit empty tools array means "no tools"; undefined means the default browser toolset.
  const effectiveTools =
    params.tools !== undefined ? (params.tools.length > 0 ? params.tools : undefined) : BROWSER_TOOLS;
  const aiTools = toAiTools(effectiveTools);
  const modelMessages = toModelMessages(validMessages);

  // Retry transient failures only while nothing has streamed yet — once tokens
  // reach the UI a retry would duplicate the partial response.
  let attempt = 0;
  for (;;) {
    attempt++;
    let emitted = false;
    const markEmitted = <T>(fn: ((x: T) => void) | undefined) =>
      fn
        ? (x: T) => {
            emitted = true;
            fn(x);
          }
        : undefined;
    const onToken = markEmitted(params.onToken);
    const onThinking = markEmitted(params.onThinking);

    const idleMs = params.idleTimeoutMs ?? 90_000;
    const stepController = new AbortController();
    let timedOut = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const resetIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (idleMs > 0) {
        idleTimer = setTimeout(() => {
          timedOut = true;
          stepController.abort(new Error(`LLM stream stalled for ${Math.round(idleMs / 1000)}s`));
        }, idleMs);
      }
    };
    const onParentAbort = () => stepController.abort(params.signal?.reason);
    if (params.signal?.aborted) {
      stepController.abort(params.signal.reason);
    } else {
      params.signal?.addEventListener('abort', onParentAbort, { once: true });
    }
    resetIdle();

    try {
      const result = streamText({
        model: resolved.model,
        ...(effectiveSystemPrompt ? { system: effectiveSystemPrompt } : {}),
        messages: modelMessages,
        ...(aiTools ? { tools: aiTools } : {}),
        maxOutputTokens: params.maxTokens || MAX_TOKENS,
        // AI SDK's provider-independent reasoning switch; each provider maps it to its documented option.
        ...(params.enableThinking && resolved.reasoning !== false ? { reasoning: 'medium' as const } : {}),
        ...(resolved.providerOptions ? { providerOptions: resolved.providerOptions as never } : {}),
        abortSignal: stepController.signal,
        maxRetries: 0,
        onError: () => {
          /* surfaced through the stream's error part below */
        },
      });

      const blocks: Anthropic.ContentBlock[] = [];
      let open: { type: 'text' | 'thinking'; text: string; signature: string } | null = null;
      const flush = () => {
        if (!open) return;
        if (open.type === 'text') blocks.push({ type: 'text', text: open.text } as Anthropic.ContentBlock);
        else blocks.push({ type: 'thinking', thinking: open.text, signature: open.signature } as Anthropic.ContentBlock);
        open = null;
      };
      let finishReason: string | undefined;
      let inputTokens: number | undefined;
      let outputTokens: number | undefined;

      for await (const part of result.fullStream) {
        resetIdle();
        const p = part as unknown as Record<string, unknown> & { type: string };
        switch (p.type) {
          case 'text-delta': {
            const text = String(p.text ?? '');
            if (!text) break;
            if (open?.type !== 'text') {
              flush();
              open = { type: 'text', text: '', signature: '' };
            }
            open!.text += text;
            onToken?.(text);
            break;
          }
          case 'reasoning-start': {
            // Each reasoning block carries its own signature; never merge two into one.
            flush();
            const redacted = (p.providerMetadata as { anthropic?: { redactedData?: string } } | undefined)?.anthropic?.redactedData;
            if (redacted) {
              blocks.push({ type: 'redacted_thinking', data: redacted } as Anthropic.ContentBlock);
            } else {
              open = { type: 'thinking', text: '', signature: '' };
            }
            break;
          }
          case 'reasoning-delta': {
            const text = String(p.text ?? '');
            if (open?.type !== 'thinking') {
              flush();
              open = { type: 'thinking', text: '', signature: '' };
            }
            open!.text += text;
            const sig = (p.providerMetadata as { anthropic?: { signature?: string } } | undefined)?.anthropic?.signature;
            if (sig) open!.signature = sig;
            if (text) onThinking?.(text);
            break;
          }
          case 'reasoning-end': {
            const sig = (p.providerMetadata as { anthropic?: { signature?: string } } | undefined)?.anthropic?.signature;
            if (sig && open?.type === 'thinking') open.signature = sig;
            break;
          }
          case 'tool-call': {
            flush();
            // An invalid call (unparseable JSON, unknown tool) arrives with the raw string as input; history
            // needs an object, so keep an empty one and let the executor report the unknown tool.
            const input = p.invalid || typeof p.input !== 'object' || p.input === null ? {} : (p.input as Record<string, unknown>);
            blocks.push({
              type: 'tool_use',
              id: String(p.toolCallId),
              name: String(p.toolName),
              input,
            } as Anthropic.ContentBlock);
            break;
          }
          case 'abort':
            throw new DOMException('Aborted', 'AbortError');
          case 'error':
            throw p.error instanceof Error ? p.error : new Error(String(p.error));
          case 'finish': {
            finishReason = String(p.finishReason ?? '');
            const usage = (p.totalUsage ?? p.usage) as { inputTokens?: number; outputTokens?: number } | undefined;
            inputTokens = usage?.inputTokens;
            outputTokens = usage?.outputTokens;
            break;
          }
          default:
            break;
        }
      }
      if (params.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      flush();

      // Notify tool calls with complete accumulated inputs
      for (const block of blocks) {
        if (block.type === 'tool_use') params.onToolUse?.(block);
      }

      const finalMessage = toAnthropicMessage({
        blocks,
        model: resolved.modelId,
        finishReason: blocks.some((b) => b.type === 'tool_use') && finishReason !== 'length' ? 'tool-calls' : finishReason,
        inputTokens,
        outputTokens,
      });
      params.onComplete?.(finalMessage);
      return finalMessage;
    } catch (err) {
      const error = timedOut
        ? new Error(`AI response timed out after ${Math.round(idleMs / 1000)}s of inactivity. Please try again.`)
        : err instanceof Error
          ? err
          : new Error(String(err));
      const canRetry =
        !emitted && attempt < RETRY_MAX_ATTEMPTS && isRetryableError(error) && !params.signal?.aborted;
      if (canRetry) {
        await sleep(retryDelayMs(attempt), params.signal);
        continue;
      }
      params.onError?.(error);
      throw error;
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
      params.signal?.removeEventListener('abort', onParentAbort);
    }
  }
}
