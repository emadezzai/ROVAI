import { describe, it, expect } from 'vitest';
import { routeTurn } from '../../src/shared/llm/model-router';

describe('routeTurn', () => {
  it('routes short simple questions to the fast slot', () => {
    expect(routeTurn({ text: 'what time is it?' })).toEqual({ slot: 'fast' });
    expect(routeTurn({ text: 'لخّص الصفحة دي' })).toEqual({ slot: 'fast' });
  });

  it('routes long / heavy prompts to the chat slot', () => {
    expect(routeTurn({ text: 'a'.repeat(2000) }).slot).toBe('chat');
    expect(routeTurn({ text: 'analyze and compare these two approaches' }).slot).toBe('chat');
    expect(routeTurn({ text: 'حلل السوق ده' }).slot).toBe('chat');
  });

  it('attachments and agent tasks force the chat slot', () => {
    expect(routeTurn({ text: 'look at this', hasAttachments: true }).slot).toBe('chat');
    expect(routeTurn({ text: 'hi', isAgentTask: true }).slot).toBe('chat');
  });

  it('skill model override wins and is passed through', () => {
    expect(routeTurn({ text: 'hi', skillModel: 'openai:gpt-x' })).toEqual({ slot: 'chat', model: 'openai:gpt-x' });
  });
});
