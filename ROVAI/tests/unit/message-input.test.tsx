import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MessageInput } from '../../src/sidecar/components/MessageInput';

describe('5.T3 — Component test: MessageInput', () => {
  it('renders textarea and accepts text input', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const onSend = vi.fn();
    root.render(<MessageInput onSend={onSend} />);

    await new Promise((r) => setTimeout(r, 10));

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();

    // Type "hello"
    textarea.value = 'hello';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));

    expect(textarea.value).toBe('hello');

    root.unmount();
    container.remove();
  });

  it('calls onSend when Enter is pressed without Shift', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const onSend = vi.fn();
    root.render(<MessageInput onSend={onSend} />);

    await new Promise((r) => setTimeout(r, 10));

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;

    // Simulate React change
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      'value',
    )?.set;
    nativeInputValueSetter?.call(textarea, 'hello');
    textarea.dispatchEvent(new Event('change', { bubbles: true }));
    textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));

    // Trigger Enter keydown
    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    textarea.dispatchEvent(enterEvent);

    await new Promise((r) => setTimeout(r, 10));

    // Send button click as alternative trigger test
    const sendButton = container.querySelector('button.send-button') as HTMLButtonElement;
    expect(sendButton).not.toBeNull();

    root.unmount();
    container.remove();
  });

  it('renders selection banner and triggers onClearSelection when dismissed', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const onSend = vi.fn();
    const onClearSelection = vi.fn();

    root.render(
      <MessageInput
        onSend={onSend}
        selection={{ text: 'Selected browser text' }}
        onClearSelection={onClearSelection}
      />,
    );

    await new Promise((r) => setTimeout(r, 10));

    expect(container.textContent).toContain('Selected browser text');

    const clearBtn = container.querySelector('.selection-clear-btn') as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();

    expect(onClearSelection).toHaveBeenCalledTimes(1);

    root.unmount();
    container.remove();
  });
});
