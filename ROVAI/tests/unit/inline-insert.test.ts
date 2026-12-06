import { describe, it, expect } from 'vitest';
import { insertText, editableFromSelection } from '../../src/inline/insert';

describe('insertText', () => {
  it('replaces selection in a textarea', () => {
    const ta = document.createElement('textarea');
    ta.value = 'hello world';
    document.body.appendChild(ta);
    ta.focus();
    ta.setSelectionRange(6, 11);

    const target = editableFromSelection();
    expect(target?.element).toBe(ta);

    expect(insertText(target, 'there')).toBe(true);
    expect(ta.value).toBe('hello there');
    ta.remove();
  });

  it('inserts into an input at the cursor', () => {
    const input = document.createElement('input');
    input.value = 'ab';
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(2, 2);

    const target = editableFromSelection();
    expect(insertText(target, 'XY')).toBe(true);
    expect(input.value).toBe('abXY');
    input.remove();
  });

  it('replaces a contenteditable range', () => {
    const div = document.createElement('div');
    div.contentEditable = 'true';
    div.textContent = 'old text';
    document.body.appendChild(div);

    const range = document.createRange();
    range.selectNodeContents(div);
    const target = { element: div, range };
    expect(insertText(target, 'new text')).toBe(true);
    expect(div.textContent).toBe('new text');
    div.remove();
  });

  it('fails on a detached element and on null', () => {
    const ta = document.createElement('textarea');
    expect(insertText({ element: ta }, 'x')).toBe(false);
    expect(insertText(null, 'x')).toBe(false);
  });
});
