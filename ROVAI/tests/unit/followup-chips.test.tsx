import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { FollowupChips } from '../../src/sidecar/components/FollowupChips';
import { CommentPopover } from '../../src/sidecar/components/CommentPopover';

async function mount(node: React.ReactElement): Promise<HTMLDivElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(node);
  });
  return container;
}

/** React tracks the value property, so typing has to go through its setter. */
async function type(el: HTMLTextAreaElement, text: string): Promise<void> {
  const setValue = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    setValue.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('FollowupChips', () => {
  const suggestions = [
    { label: 'قارن الخطط', prompt: 'قارن بين الخطط.' },
    { label: 'اعمل جدول', prompt: 'حوّل ده لجدول.' },
    { label: 'احفظ PDF', prompt: 'احفظ المحادثة PDF.' },
    { label: 'اشرح أبسط', prompt: 'اشرح ببساطة.' },
  ];

  it('renders one chip per suggestion', async () => {
    const container = await mount(<FollowupChips suggestions={suggestions} onPick={vi.fn()} />);
    const chips = container.querySelectorAll('.followup-chip');
    expect(chips).toHaveLength(4);
    expect(chips[0].textContent).toContain('قارن الخطط');
  });

  it('sends the full prompt, not the short label', async () => {
    const onPick = vi.fn();
    const container = await mount(<FollowupChips suggestions={suggestions} onPick={onPick} />);
    await act(async () => {
      (container.querySelector('.followup-chip') as HTMLButtonElement).click();
    });
    expect(onPick).toHaveBeenCalledWith('قارن بين الخطط.');
  });

  it('shows placeholders while loading and nothing when empty', async () => {
    const loading = await mount(<FollowupChips suggestions={[]} loading onPick={vi.fn()} />);
    expect(loading.querySelectorAll('.followup-chip--skeleton')).toHaveLength(4);

    const empty = await mount(<FollowupChips suggestions={[]} onPick={vi.fn()} />);
    expect(empty.querySelector('.followups')).toBeNull();
  });
});

describe('CommentPopover', () => {
  const selection = {
    text: 'الجزء المختار من الرد',
    rect: { top: 100, bottom: 120, left: 40, right: 200 },
    messageId: 'm1',
  };

  it('shows the quoted passage and submits the typed note', async () => {
    const onSubmit = vi.fn();
    const container = await mount(
      <CommentPopover selection={selection} onSubmit={onSubmit} onCancel={vi.fn()} />,
    );

    expect(container.querySelector('.comment-popover-quote')?.textContent).toContain(
      'الجزء المختار',
    );

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    await type(textarea, 'وضّح النقطة دي');
    await act(async () => {
      (container.querySelector('.comment-popover-add') as HTMLButtonElement).click();
    });

    expect(onSubmit).toHaveBeenCalledWith('وضّح النقطة دي');
  });

  it('keeps the add button disabled until something is written', async () => {
    const container = await mount(
      <CommentPopover selection={selection} onSubmit={vi.fn()} onCancel={vi.fn()} />,
    );
    expect((container.querySelector('.comment-popover-add') as HTMLButtonElement).disabled).toBe(true);
  });

  it('cancels on Escape', async () => {
    const onCancel = vi.fn();
    await mount(<CommentPopover selection={selection} onSubmit={vi.fn()} onCancel={onCancel} />);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalled();
  });

  it('submits on Enter but not on Shift+Enter', async () => {
    const onSubmit = vi.fn();
    const container = await mount(
      <CommentPopover selection={selection} onSubmit={onSubmit} onCancel={vi.fn()} />,
    );
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    await type(textarea, 'ملاحظة');
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
    });
    expect(onSubmit).not.toHaveBeenCalled();
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSubmit).toHaveBeenCalledWith('ملاحظة');
  });
});
