import { describe, it, expect } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Message } from '../../src/sidecar/components/Message';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('5.T2 — Component test: Message', () => {
  it('renders user message content and styling', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<Message role="user" content="hi" />);
    });

    expect(container.textContent).toContain('hi');
    const bubble = container.querySelector('.message-bubble.user');
    expect(bubble).not.toBeNull();
    expect(bubble?.textContent).toContain('hi');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders assistant markdown content (including bold text)', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<Message role="assistant" content="**bold**" />);
    });

    expect(container.textContent).toContain('bold');
    const strongEl = container.querySelector('strong');
    expect(strongEl).not.toBeNull();
    expect(strongEl?.textContent).toBe('bold');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders citations when provided', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const citations = [
      { url: 'https://example.com/docs', title: 'Example Documentation' },
    ];

    await act(async () => {
      root.render(
        <Message
          role="assistant"
          content="Here is the answer"
          citations={citations}
        />,
      );
    });

    expect(container.textContent).toContain('Sources (1)');
    expect(container.textContent).toContain('Example Documentation');
    const link = container.querySelector('a.citation-chip');
    expect(link?.getAttribute('href')).toBe('https://example.com/docs');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('shows the answer but hides the tool-call ledger on finished messages', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const toolCalls = [
      {
        id: 'tc-1',
        name: 'browser_act',
        args: { action: 'click', selector: '#btn' },
        status: 'complete' as const,
      },
    ];

    await act(async () => {
      root.render(
        <Message
          role="assistant"
          content="Clicked the button"
          toolCalls={toolCalls}
        />,
      );
    });

    // The answer is shown …
    expect(container.textContent).toContain('Clicked the button');
    // … but the raw step feed is not (matches ROVAI's sidecar).
    expect(container.textContent).not.toContain('browser_act');
    expect(container.querySelector('.tool-call-container')).toBeNull();
    expect(container.querySelector('.message-tool-calls')).toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('folds auto-generated "اشرح الدرس" transcript prompts by default', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const promptText =
      'ده الترانسكربت الكامل للفيديو بالترتيب. اشرح الفيديو شرحًا مباشرًا وتعليميًا شاملًا، وليس تلخيصًا.\n\n' +
      'قواعد إلزامية للشرح:\n' +
      '1. غطّي كل معلومة وجملة وفكرة اتقالت في الترانسكربت، بنفس ترتيب ظهورها.';

    await act(async () => {
      root.render(<Message role="user" content={promptText} />);
    });

    const details = container.querySelector('details.user-prompt-details');
    expect(details).not.toBeNull();
    expect(details?.getAttribute('open')).toBeNull(); // folded by default!
    expect(container.textContent).toContain('البرومبت: اشرح الدرس');
    expect(container.querySelector('.user-prompt-body')?.textContent).toContain('ده الترانسكربت الكامل');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('folds user prompt when explicitly marked with isPrompt and custom title', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <Message
          role="user"
          content="Prompt instructions here..."
          isPrompt={true}
          promptTitle="البرومبت: اشرح الدرس 1"
        />,
      );
    });

    const details = container.querySelector('details.user-prompt-details');
    expect(details).not.toBeNull();
    expect(details?.getAttribute('open')).toBeNull();
    expect(container.textContent).toContain('البرومبت: اشرح الدرس 1');
    expect(container.querySelector('.user-prompt-body')?.textContent).toContain('Prompt instructions here...');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});

