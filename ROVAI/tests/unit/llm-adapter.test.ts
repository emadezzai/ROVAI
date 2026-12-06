import { describe, expect, it, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import type { ModelMessage } from 'ai';
import { toAiTools, toModelMessages } from '../../src/shared/llm/adapter';
import { stream } from '../../src/shared/llm/stream';
import { reasoningThenText, scriptedModel, textParts, toolCallParts } from '../helpers/mock-llm';

type Msg = Anthropic.MessageParam;

// ── deterministic generator of Anthropic-shaped histories ──────────────────────────────────
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function genHistory(seed: number): Msg[] {
  const r = rng(seed);
  const pick = (n: number) => Math.floor(r() * n);
  const out: Msg[] = [];
  let id = 0;
  const turns = 1 + pick(5);
  for (let t = 0; t < turns; t++) {
    const userBlocks: Anthropic.ContentBlockParam[] = [{ type: 'text', text: `q${t}-${pick(99)}` }];
    if (pick(4) === 0) {
      userBlocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } });
    }
    out.push({ role: 'user', content: pick(3) === 0 ? `plain ${t}` : userBlocks });
    const calls = pick(4);
    const blocks: Anthropic.ContentBlockParam[] = [];
    if (pick(3) === 0) blocks.push({ type: 'thinking', thinking: `th${t}`, signature: pick(2) ? 'sig' : '' });
    if (pick(2) === 0 || calls === 0) blocks.push({ type: 'text', text: `a${t}` });
    const ids: string[] = [];
    for (let c = 0; c < calls; c++) {
      const tid = `toolu_${id++}`;
      ids.push(tid);
      blocks.push({ type: 'tool_use', id: tid, name: `tool_${pick(3)}`, input: { n: pick(9) } });
    }
    out.push({ role: 'assistant', content: blocks });
    if (ids.length) {
      const results: Anthropic.ContentBlockParam[] = ids.map((tid) => ({
        type: 'tool_result',
        tool_use_id: tid,
        content: pick(5) === 0
          ? [{ type: 'text', text: 'r' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'BBBB' } }]
          : `result ${tid}`,
        ...(pick(6) === 0 ? { is_error: true } : {}),
      }));
      if (pick(3) === 0) results.push({ type: 'text', text: 'also this' });
      out.push({ role: 'user', content: results });
    }
  }
  return out;
}

/** The invariants every converted history must keep (pairing, names, order, text). */
export function violations(src: Msg[], dst: ModelMessage[]): string[] {
  const bad: string[] = [];
  const srcCalls: Array<{ id: string; name: string }> = [];
  const srcResults: string[] = [];
  const srcTexts: string[] = [];
  for (const m of src) {
    if (typeof m.content === 'string') { srcTexts.push(m.content); continue; }
    for (const b of m.content) {
      if (b.type === 'tool_use') srcCalls.push({ id: b.id, name: b.name });
      if (b.type === 'tool_result') srcResults.push(b.tool_use_id);
      if (b.type === 'text') srcTexts.push(b.text);
    }
  }
  const dstCalls: Array<{ id: string; name: string }> = [];
  const dstResults: Array<{ id: string; name: string }> = [];
  const dstTexts: string[] = [];
  dst.forEach((m, i) => {
    if (typeof m.content === 'string') { dstTexts.push(m.content); return; }
    for (const p of m.content as Array<{ type: string; [k: string]: unknown }>) {
      if (p.type === 'tool-call') dstCalls.push({ id: String(p.toolCallId), name: String(p.toolName) });
      if (p.type === 'tool-result') dstResults.push({ id: String(p.toolCallId), name: String(p.toolName) });
      if (p.type === 'text') dstTexts.push(String(p.text));
    }
    if (m.role === 'assistant' && (m.content as Array<{ type: string }>).some((p) => p.type === 'tool-call')) {
      const next = dst[i + 1];
      if (!next || next.role !== 'tool') bad.push(`assistant tool calls at ${i} not followed by a tool message`);
    }
  });
  if (JSON.stringify(dstCalls) !== JSON.stringify(srcCalls)) bad.push('tool calls changed');
  if (JSON.stringify(dstResults.map((r) => r.id)) !== JSON.stringify(srcResults)) bad.push('tool results changed');
  for (const r of dstResults) {
    if (srcCalls.find((c) => c.id === r.id)?.name !== r.name) bad.push(`tool result ${r.id} lost its tool name`);
  }
  if (JSON.stringify(dstTexts) !== JSON.stringify(srcTexts.filter(Boolean))) bad.push('text changed');
  return bad;
}

describe('adapter round-trip property (AC-04, V5)', () => {
  it('keeps pairing, names, order and text for 1000 generated histories', () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const src = genHistory(seed);
      const problems = violations(src, toModelMessages(src));
      expect(problems, `seed ${seed}`).toEqual([]);
    }
  });

  it('broken variant: dropping a tool result is detected by the same check', () => {
    let detected = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const src = genHistory(seed);
      const out = toModelMessages(src).map((m) =>
        m.role === 'tool' ? ({ ...m, content: (m.content as unknown[]).slice(0, -1) } as ModelMessage) : m,
      );
      if (violations(src, out).length > 0) detected++;
    }
    expect(detected).toBeGreaterThan(300);
  });
});

describe('toModelMessages specifics', () => {
  it('turns tool_result user turns into tool messages before the remaining user text', () => {
    const out = toModelMessages([
      { role: 'user', content: 'go' },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 'browser_read', input: {} }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'ok' }, { type: 'text', text: 'next' }] },
    ]);
    expect(out.map((m) => m.role)).toEqual(['user', 'assistant', 'tool', 'user']);
  });

  it('marks failed tools as errors and keeps images in tool output', () => {
    const out = toModelMessages([
      { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 't', input: {} }, { type: 'tool_use', id: 'b', name: 't', input: {} }] },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'a', content: 'bad', is_error: true },
          { type: 'tool_result', tool_use_id: 'b', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }] },
        ],
      },
    ]);
    const tool = out[1] as { content: Array<{ output: { type: string } }> };
    expect(tool.content[0].output.type).toBe('error-text');
    expect(tool.content[1].output.type).toBe('content');
  });

  it('keeps thinking signatures for providers that need them', () => {
    const out = toModelMessages([{ role: 'assistant', content: [{ type: 'thinking', thinking: 'hm', signature: 'S' }] }]);
    expect(JSON.stringify(out)).toContain('"signature":"S"');
  });

  it('maps tools without an execute function (the app executes them)', () => {
    const tools = toAiTools([{ name: 'x', description: 'd', input_schema: { type: 'object', properties: {} } } as Anthropic.Tool])!;
    expect(Object.keys(tools)).toEqual(['x']);
    expect((tools.x as { execute?: unknown }).execute).toBeUndefined();
    expect(toAiTools([])).toBeUndefined();
  });
});

describe('stream() through the AI SDK', () => {
  const user: Msg[] = [{ role: 'user', content: 'hi' }];

  it('maps text, usage and stop reason to the Anthropic-shaped message', async () => {
    const languageModel = scriptedModel([textParts('hello')]);
    const tokens: string[] = [];
    const msg = await stream({ languageModel, messages: user, tools: [], onToken: (t) => tokens.push(t) });
    expect(tokens.join('')).toBe('hello');
    expect(msg.content).toEqual([{ type: 'text', text: 'hello' }]);
    expect(msg.stop_reason).toBe('end_turn');
    expect(msg.usage).toEqual({ input_tokens: 3, output_tokens: 2 });
  });

  it('returns tool_use blocks with their ids and fires onToolUse', async () => {
    const languageModel = scriptedModel([toolCallParts('call_1', 'browser_read', { frameIndex: 0 })]);
    const seen: string[] = [];
    const msg = await stream({ languageModel, messages: user, onToolUse: (t) => seen.push(`${t.id}:${t.name}`) });
    expect(seen).toEqual(['call_1:browser_read']);
    expect(msg.stop_reason).toBe('tool_use');
    expect(msg.content[0]).toMatchObject({ type: 'tool_use', id: 'call_1', input: { frameIndex: 0 } });
  });

  it('streams thinking separately and keeps its signature', async () => {
    const languageModel = scriptedModel([reasoningThenText('Step 1', 'Answer')]);
    const thinking: string[] = [];
    const msg = await stream({ languageModel, messages: user, tools: [], enableThinking: true, onThinking: (t) => thinking.push(t) });
    expect(thinking).toEqual(['Step 1']);
    expect(msg.content[0]).toMatchObject({ type: 'thinking', thinking: 'Step 1', signature: 'sig-1' });
    expect(languageModel.doStreamCalls[0].reasoning).toBe('medium');
  });

  it('does not ask for reasoning unless enabled', async () => {
    const languageModel = scriptedModel([textParts('x')]);
    await stream({ languageModel, messages: user, tools: [] });
    expect(languageModel.doStreamCalls[0].reasoning).toBeUndefined();
  });

  it('sends tools and the system prompt to the model, and omits tools when [] is passed', async () => {
    const withTools = scriptedModel([textParts('x')]);
    await stream({ languageModel: withTools, messages: user, systemPrompt: 'SYS' });
    expect(withTools.doStreamCalls[0].tools?.length).toBeGreaterThan(0);
    const without = scriptedModel([textParts('x')]);
    await stream({ languageModel: without, messages: user, tools: [] });
    expect(without.doStreamCalls[0].tools ?? []).toHaveLength(0);
  });

  it('aborts promptly when the signal fires', async () => {
    const ctrl = new AbortController();
    const languageModel = scriptedModel([textParts('x')]);
    ctrl.abort();
    const onError = vi.fn();
    await expect(stream({ languageModel, messages: user, tools: [], signal: ctrl.signal, onError })).rejects.toBeTruthy();
  });
});

describe('tool pairing repair (adversarial review A3)', () => {
  it('drops results without a call and answers calls without a result', () => {
    const out = toModelMessages([
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ghost', content: 'orphan' }, { type: 'text', text: 'hi' }] },
      { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 't', input: {} }] },
      { role: 'user', content: 'next question' },
    ]);
    expect(out.map((m) => m.role)).toEqual(['user', 'assistant', 'tool', 'user']);
    const tool = out[2] as { content: Array<{ toolCallId: string; output: { type: string } }> };
    expect(tool.content).toHaveLength(1);
    expect(tool.content[0]).toMatchObject({ toolCallId: 'a', output: { type: 'error-text' } });
  });
});

describe('stream() robustness (adversarial review A1, A2)', () => {
  const user: Msg[] = [{ role: 'user', content: 'hi' }];
  it('keeps an object input when the model sends an invalid tool call', async () => {
    const parts = toolCallParts('c1', 'unknown_tool', {});
    (parts[1] as { input: string }).input = '{not json';
    const languageModel = scriptedModel([parts]);
    const msg = await stream({ languageModel, messages: user });
    const block = msg.content[0] as { input: unknown };
    expect(typeof block.input).toBe('object');
  });
});
