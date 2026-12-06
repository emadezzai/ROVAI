import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, type Root } from 'react-dom/client';
import { MessageList } from '../../src/sidecar/components/MessageList';
import { MessageInput } from '../../src/sidecar/components/MessageInput';
import type { Message } from '../../src/sidecar/state/types';

const msg = (id: string, role: Message['role'], content: string): Message => ({
  id,
  role,
  content,
  status: 'complete',
  timestamp: 1,
});

/**
 * jsdom gives every element a zero-height layout, so scrollHeight/clientHeight
 * are faked to model a list taller than its viewport.
 */
function fakeMetrics(el: HTMLElement, scrollHeight: number, clientHeight: number): void {
  Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: clientHeight, configurable: true });
  el.scrollTo = ((opts: { top?: number }) => {
    el.scrollTop = typeof opts === 'object' ? (opts.top ?? 0) : 0;
  }) as HTMLElement['scrollTo'];
}

async function render(root: Root, node: React.ReactElement): Promise<void> {
  await act(async () => {
    root.render(node);
  });
}

describe('MessageList scrolling', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  it('keeps following the stream while the reader sits at the bottom', async () => {
    await render(root, <MessageList messages={[msg('a', 'user', 'hi')]} />);
    const list = container.querySelector('.message-list') as HTMLElement;
    fakeMetrics(list, 1000, 400);

    await render(
      root,
      <MessageList messages={[msg('a', 'user', 'hi'), msg('b', 'assistant', 'answer')]} />,
    );
    expect(list.scrollTop).toBe(1000);
  });

  it('does not yank the view down while the reader is further up', async () => {
    await render(root, <MessageList messages={[msg('a', 'user', 'hi')]} />);
    const list = container.querySelector('.message-list') as HTMLElement;
    fakeMetrics(list, 1000, 400);

    // Reader scrolls up to re-read something.
    await act(async () => {
      list.scrollTop = 100;
      list.dispatchEvent(new Event('scroll'));
    });

    await render(
      root,
      <MessageList messages={[msg('a', 'user', 'hi'), msg('b', 'assistant', 'long answer')]} />,
    );
    expect(list.scrollTop).toBe(100);
  });

  it('offers a jump-to-latest button only when the reader has scrolled away', async () => {
    await render(root, <MessageList messages={[msg('a', 'user', 'hi')]} />);
    const list = container.querySelector('.message-list') as HTMLElement;
    fakeMetrics(list, 1000, 400);
    expect(container.querySelector('.jump-to-latest')).toBeNull();

    await act(async () => {
      list.scrollTop = 100;
      list.dispatchEvent(new Event('scroll'));
    });
    const button = container.querySelector('.jump-to-latest') as HTMLButtonElement;
    expect(button).not.toBeNull();

    await act(async () => {
      button.click();
    });
    expect(list.scrollTop).toBe(1000);
    expect(container.querySelector('.jump-to-latest')).toBeNull();
  });

  it('pins a newly sent turn to the top of the view instead of the bottom', async () => {
    // jsdom lays everything out at 0, so the question row is given a real
    // offsetTop: 620px down a 1000px-tall list.
    const offsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        return this.dataset?.messageId === 'b' ? 620 : 0;
      },
    });

    try {
      await render(root, <MessageList messages={[msg('a', 'assistant', 'old answer')]} />);
      const list = container.querySelector('.message-list') as HTMLElement;
      fakeMetrics(list, 1000, 400);

      await render(
        root,
        <MessageList messages={[msg('a', 'assistant', 'old answer'), msg('b', 'user', 'new q')]} />,
      );

      // Top of the question minus the breathing gap — not scrollHeight.
      expect(list.scrollTop).toBe(608);

      // And the incoming answer does not drag the view down from there.
      await render(
        root,
        <MessageList
          messages={[
            msg('a', 'assistant', 'old answer'),
            msg('b', 'user', 'new q'),
            msg('c', 'assistant', 'streaming…'),
          ]}
        />,
      );
      expect(list.scrollTop).toBe(608);
      expect(container.querySelector('.jump-to-latest')).not.toBeNull();
    } finally {
      if (offsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', offsetTop);
    }
  });

  it('hides messages marked with hidden: true and renders consecutive assistant messages', async () => {
    const hiddenUser: Message = {
      id: 'cmd-1',
      role: 'user',
      content: 'أنت مرشد ومهندس ذكاء اصطناعي... 🎯 المبدأ التوجيهي الصارم',
      status: 'complete',
      timestamp: 1,
      hidden: true,
    };
    const asst1: Message = {
      id: 'asst-1',
      role: 'assistant',
      content: '## 🎬 الدرس 1: مقدمة\nشرح الدرس الأول بالتفصيل.',
      status: 'complete',
      timestamp: 2,
    };
    const asst2: Message = {
      id: 'asst-2',
      role: 'assistant',
      content: '## 🎬 الدرس 2: التطبيق\nشرح الدرس الثاني بالتفصيل.',
      status: 'complete',
      timestamp: 3,
    };

    await render(root, <MessageList messages={[hiddenUser, asst1, asst2]} />);

    const list = container.querySelector('.message-list')!;
    // Hidden user prompt should NOT be present in the DOM
    expect(container.textContent).not.toContain('المبدأ التوجيهي الصارم');
    // Assistant lesson texts should both be present sequentially
    expect(container.textContent).toContain('الدرس 1');
    expect(container.textContent).toContain('الدرس 2');
    // Exactly two message rows rendered
    const rows = list.querySelectorAll('.message-row');
    expect(rows.length).toBe(2);
  });
});

describe('MessageInput focus', () => {
  it('keeps the caret in the box after sending', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onSend = vi.fn();
    await act(async () => {
      root.render(<MessageInput onSend={onSend} />);
    });

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    const setValue = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setValue.call(textarea, 'سؤال');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('.send-button') as HTMLButtonElement).click();
    });

    expect(onSend).toHaveBeenCalledWith('سؤال', {});
    expect(document.activeElement).toBe(textarea);
  });
});
