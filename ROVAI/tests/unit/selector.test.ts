// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildSelector, isSensitiveElement } from '../../src/content/selector';

describe('015 T-04 — selector priority and sensitive element filter', () => {
  it('prefers [data-testid] > [aria-label] > #id > short CSS path', () => {
    document.body.innerHTML = `
      <div id="wrap">
        <button data-testid="save-btn" aria-label="Save item" id="save">Save</button>
        <button aria-label="Close panel" id="close">X</button>
        <input id="email-input" type="email" />
        <ul><li>One</li><li><span class="hit">Two</span></li></ul>
      </div>
    `;
    const b1 = document.querySelector('#save')!;
    expect(buildSelector(b1)).toBe('[data-testid="save-btn"]');

    const b2 = document.querySelector('#close')!;
    expect(buildSelector(b2)).toBe('button[aria-label="Close panel"]');

    const inp = document.querySelector('#email-input')!;
    expect(buildSelector(inp)).toBe('#email-input');

    const span = document.querySelector('.hit')!;
    expect(buildSelector(span)).toContain('li:nth-of-type(2) > span');
  });

  it('flags password, hidden, autocomplete cc-*, and iframe contenteditable', () => {
    document.body.innerHTML = `
      <input id="pw" type="password" />
      <input id="hid" type="hidden" />
      <input id="cc" type="text" autocomplete="cc-number" />
      <input id="txt" type="text" />
      <div id="ce" contenteditable="true"></div>
    `;
    expect(isSensitiveElement(document.querySelector('#pw'))).toBe(true);
    expect(isSensitiveElement(document.querySelector('#hid'))).toBe(true);
    expect(isSensitiveElement(document.querySelector('#cc'))).toBe(true);
    expect(isSensitiveElement(document.querySelector('#txt'))).toBe(false);
    expect(isSensitiveElement(document.querySelector('#ce'), false)).toBe(false);
    expect(isSensitiveElement(document.querySelector('#ce'), true)).toBe(true);
  });
});
