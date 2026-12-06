import { describe, it, expect, vi } from 'vitest';
import {
  dispatchMouseEvent,
  dispatchKeyEvent,
  dispatchInputEvent,
  isInteractive,
  getRect,
  resolveElement,
} from '../../src/content/actions/utils';

describe('action utils', () => {
  it('dispatches synthetic MouseEvent with correct coordinates and modifiers', () => {
    const btn = document.createElement('button');
    document.body.appendChild(btn);

    const handler = vi.fn();
    btn.addEventListener('click', handler);

    const ok = dispatchMouseEvent(btn, 'click', {
      x: 100,
      y: 200,
      button: 'left',
      modifiers: ['Shift', 'Alt'],
    });

    expect(ok).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);

    const event = handler.mock.calls[0][0] as MouseEvent;
    expect(event.clientX).toBe(100);
    expect(event.clientY).toBe(200);
    expect(event.shiftKey).toBe(true);
    expect(event.altKey).toBe(true);
    expect(event.ctrlKey).toBe(false);
    expect(event.button).toBe(0);
    expect(event.isTrusted).toBe(false); // synthetic bypasses input barrier!

    btn.remove();
  });

  it('dispatches synthetic KeyboardEvent with key, code, and modifiers', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);

    const keydownHandler = vi.fn();
    input.addEventListener('keydown', keydownHandler);

    dispatchKeyEvent(input, 'keydown', {
      key: 'Enter',
      code: 'Enter',
      modifiers: ['Ctrl'],
    });

    expect(keydownHandler).toHaveBeenCalledTimes(1);
    const event = keydownHandler.mock.calls[0][0] as KeyboardEvent;
    expect(event.key).toBe('Enter');
    expect(event.code).toBe('Enter');
    expect(event.ctrlKey).toBe(true);
    expect(event.isTrusted).toBe(false);

    input.remove();
  });

  it('dispatches InputEvent with inputType and data', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);

    const inputHandler = vi.fn();
    input.addEventListener('input', inputHandler);

    dispatchInputEvent(input, 'input', {
      inputType: 'insertText',
      data: 'a',
    });

    expect(inputHandler).toHaveBeenCalledTimes(1);
    const event = inputHandler.mock.calls[0][0] as InputEvent;
    expect(event.data).toBe('a');

    input.remove();
  });

  it('identifies interactive vs non-interactive elements', () => {
    const button = document.createElement('button');
    const link = document.createElement('a');
    const input = document.createElement('input');
    const select = document.createElement('select');
    const textarea = document.createElement('textarea');
    const divWithRole = document.createElement('div');
    divWithRole.setAttribute('role', 'button');
    const divEditable = document.createElement('div');
    divEditable.setAttribute('contenteditable', 'true');
    const divWithTabIndex = document.createElement('div');
    divWithTabIndex.setAttribute('tabindex', '0');

    expect(isInteractive(button)).toBe(true);
    expect(isInteractive(link)).toBe(true);
    expect(isInteractive(input)).toBe(true);
    expect(isInteractive(select)).toBe(true);
    expect(isInteractive(textarea)).toBe(true);
    expect(isInteractive(divWithRole)).toBe(true);
    expect(isInteractive(divEditable)).toBe(true);
    expect(isInteractive(divWithTabIndex)).toBe(true);

    const plainDiv = document.createElement('div');
    const plainSpan = document.createElement('span');
    const plainP = document.createElement('p');

    expect(isInteractive(plainDiv)).toBe(false);
    expect(isInteractive(plainSpan)).toBe(false);
    expect(isInteractive(plainP)).toBe(false);
  });

  it('resolves element by string selector and ResolveTarget object', () => {
    const div = document.createElement('div');
    div.id = 'resolve-target-test';
    div.textContent = 'Unique Test String';
    document.body.appendChild(div);

    const foundBySelector = resolveElement('#resolve-target-test');
    expect(foundBySelector).toBe(div);

    const foundByTargetObj = resolveElement({ text: 'Unique Test String' });
    expect(foundByTargetObj).toBe(div);

    div.remove();
  });

  it('calculates bounding rect and center correctly', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);

    const { rect, center } = getRect(el);
    expect(rect).toBeDefined();
    expect(center).toBeDefined();
    expect(typeof center.x).toBe('number');
    expect(typeof center.y).toBe('number');

    el.remove();
  });
});
