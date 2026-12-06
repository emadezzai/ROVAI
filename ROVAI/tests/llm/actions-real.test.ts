import { describe, it, expect } from 'vitest';
import { execute, ACTIONS } from '../../src/content/actions/index';

describe('4.T10: LLM / agent action execution on real page structures', () => {
  it('executes agent search action sequence (click -> type -> verify value)', async () => {
    // Setup realistic Wikipedia search bar fixture in DOM
    const searchForm = document.createElement('div');
    searchForm.id = 'p-search';
    searchForm.innerHTML = `
      <form action="/w/index.php" id="searchform">
        <input class="cdx-search-input__input" type="search" name="search" placeholder="Search Wikipedia" />
        <button class="cdx-search-input__button" type="submit">Search</button>
      </form>
    `;
    document.body.appendChild(searchForm);

    // Agent decision: "Click the search input"
    const clickAction = 'click';
    const clickArgs = { selector: '.cdx-search-input__input' };
    const clickRes = await execute(clickAction, clickArgs);
    expect(clickRes.ok).toBe(true);

    // Agent decision: "Type query into search input"
    const typeAction = 'type';
    const typeArgs = { selector: '.cdx-search-input__input', text: 'Artificial Intelligence' };
    const typeRes = await execute(typeAction, typeArgs);
    expect(typeRes.ok).toBe(true);
    expect(typeRes.length).toBe('Artificial Intelligence'.length);

    const input = document.querySelector('.cdx-search-input__input') as HTMLInputElement;
    expect(input.value).toBe('Artificial Intelligence');

    searchForm.remove();
  });

  it('actions dispatch table exposes all functions required by the agent', () => {
    expect(ACTIONS.click).toBeDefined();
    expect(ACTIONS.type).toBeDefined();
    expect(ACTIONS.scroll).toBeDefined();
    expect(ACTIONS.fill).toBeDefined();
    expect(ACTIONS.select).toBeDefined();
    expect(ACTIONS.press).toBeDefined();
    expect(ACTIONS.drag).toBeDefined();
    expect(ACTIONS.hover).toBeDefined();
    expect(ACTIONS.wait).toBeDefined();
    expect(ACTIONS.read).toBeDefined();
    expect(ACTIONS.screenshot).toBeDefined();
  });
});
