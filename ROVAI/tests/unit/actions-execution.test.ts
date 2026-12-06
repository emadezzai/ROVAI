import { describe, it, expect, vi } from 'vitest';
import {
  click,
  doubleClick,
  rightClick,
  type,
  fill,
  select,
  press,
  drag,
  hover,
  wait,
  read,
  scrollBy,
  scrollTo,
  scrollToElement,
  screenshot,
} from '../../src/content/actions/index';
import { installBarrier } from '../../src/content/barrier';
import { MSG } from '../../src/shared/ipc/types';

describe('DOM actions execution in jsdom', () => {
  it('executes click and sub-actions with correct event sequence', async () => {
    const btn = document.createElement('button');
    btn.id = 'test-btn';
    btn.textContent = 'Click me';
    btn.setAttribute('aria-label', 'Test Button');
    document.body.appendChild(btn);

    const clicks: string[] = [];
    btn.addEventListener('mousedown', () => clicks.push('mousedown'));
    btn.addEventListener('mouseup', () => clicks.push('mouseup'));
    btn.addEventListener('click', () => clicks.push('click'));
    btn.addEventListener('dblclick', () => clicks.push('dblclick'));
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      clicks.push('contextmenu');
    });

    // 1. Single click
    const res1 = await click({ selector: '#test-btn' });
    expect(res1.ok).toBe(true);
    expect(res1.element.id).toBe('test-btn');
    expect(res1.element.tag).toBe('button');
    expect(res1.element.ariaLabel).toBe('Test Button');
    expect(clicks).toEqual(['mousedown', 'mouseup', 'click']);

    // 2. Double click
    clicks.length = 0;
    await doubleClick({ selector: '#test-btn' });
    expect(clicks).toContain('dblclick');

    // 3. Right click
    clicks.length = 0;
    await rightClick({ selector: '#test-btn' });
    expect(clicks).toContain('contextmenu');

    btn.remove();
  });

  it('executes type into input char-by-char and handles submit', async () => {
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.id = 'test-input';
    form.appendChild(input);
    document.body.appendChild(form);

    const inputs: string[] = [];
    const keys: string[] = [];
    input.addEventListener('input', (e) => inputs.push((e as InputEvent).data ?? ''));
    input.addEventListener('keydown', (e) => keys.push(e.key));

    const submitSpy = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', submitSpy);

    const res = await type({ selector: '#test-input', text: 'cat', submit: true });
    expect(res.ok).toBe(true);
    expect(res.length).toBe(3);
    expect(input.value).toBe('cat');
    expect(inputs).toEqual(['c', 'a', 't']);
    expect(keys).toEqual(['c', 'a', 't', 'Enter']);
    expect(submitSpy).toHaveBeenCalled();

    form.remove();
  });

  it('executes fill instantly and fires change event', async () => {
    const input = document.createElement('input');
    input.id = 'fill-input';
    document.body.appendChild(input);

    let changed = false;
    input.addEventListener('change', () => {
      changed = true;
    });

    const res = await fill({ selector: '#fill-input', value: 'instant value' });
    expect(res.ok).toBe(true);
    expect(input.value).toBe('instant value');
    expect(changed).toBe(true);

    input.remove();
  });

  it('executes select on select element and changes selected option', async () => {
    const selectEl = document.createElement('select');
    selectEl.id = 'test-select';
    const optA = document.createElement('option');
    optA.value = 'A';
    optA.text = 'Option Alpha';
    const optB = document.createElement('option');
    optB.value = 'B';
    optB.text = 'Option Beta';
    selectEl.appendChild(optA);
    selectEl.appendChild(optB);
    document.body.appendChild(selectEl);

    let changeFired = false;
    selectEl.addEventListener('change', () => {
      changeFired = true;
    });

    const res = await select({ selector: '#test-select', value: 'B' });
    expect(res.ok).toBe(true);
    expect(res.selected).toBe('B');
    expect(selectEl.value).toBe('B');
    expect(changeFired).toBe(true);

    selectEl.remove();
  });

  it('executes press for special keys and modifiers', async () => {
    const target = document.createElement('div');
    target.id = 'press-target';
    target.setAttribute('tabindex', '0');
    document.body.appendChild(target);

    const pressed: { key: string; code: string; shiftKey: boolean }[] = [];
    target.addEventListener('keydown', (e) => {
      pressed.push({ key: e.key, code: e.code, shiftKey: e.shiftKey });
    });

    const res = await press({ selector: '#press-target', key: 'Escape', modifiers: ['Shift'] });
    expect(res.ok).toBe(true);
    expect(res.key).toBe('Escape');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toEqual({ key: 'Escape', code: 'Escape', shiftKey: true });

    target.remove();
  });

  it('executes scroll operations (scrollBy, scrollTo, scrollToElement)', async () => {
    const target = document.createElement('div');
    target.id = 'scroll-target';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);

    const res1 = await scrollBy({ delta: { x: 10, y: 50 } });
    expect(res1.ok).toBe(true);

    const res2 = await scrollTo({ x: 0, y: 100 });
    expect(res2.ok).toBe(true);

    const res3 = await scrollToElement({ selector: '#scroll-target' });
    expect(res3.ok).toBe(true);
    expect(target.scrollIntoView).toHaveBeenCalled();

    target.remove();
  });

  it('executes drag sequence', async () => {
    const el1 = document.createElement('div');
    el1.id = 'drag-from';
    const el2 = document.createElement('div');
    el2.id = 'drag-to';
    document.body.appendChild(el1);
    document.body.appendChild(el2);

    const events: string[] = [];
    el1.addEventListener('mousedown', () => events.push('from:mousedown'));
    el2.addEventListener('mouseup', () => events.push('to:mouseup'));

    const res = await drag({
      from: { selector: '#drag-from' },
      to: { selector: '#drag-to' },
      steps: 3,
    });

    expect(res.ok).toBe(true);
    expect(events).toContain('from:mousedown');

    el1.remove();
    el2.remove();
  });

  it('executes hover', async () => {
    const el = document.createElement('div');
    el.id = 'hover-target';
    document.body.appendChild(el);

    const hovered: string[] = [];
    el.addEventListener('mouseenter', () => hovered.push('mouseenter'));
    el.addEventListener('mouseover', () => hovered.push('mouseover'));
    el.addEventListener('mousemove', () => hovered.push('mousemove'));

    const res = await hover({ selector: '#hover-target' });
    expect(res.ok).toBe(true);
    expect(hovered).toEqual(['mouseenter', 'mouseover', 'mousemove']);

    el.remove();
  });

  it('executes wait with duration and with selector polling', async () => {
    const res1 = await wait({ ms: 20 });
    expect(res1.ok).toBe(true);
    expect(res1.waited).toBe(20);

    // Delayed insertion for polling
    setTimeout(() => {
      const lateEl = document.createElement('div');
      lateEl.id = 'late-element';
      document.body.appendChild(lateEl);
    }, 50);

    const res2 = await wait({ selector: '#late-element', timeout: 500 });
    expect(res2.ok).toBe(true);
    expect(res2.found).toBe(true);

    document.getElementById('late-element')?.remove();
  });

  it('executes read returning url, title, innerText, and structured DOM', async () => {
    const container = document.createElement('div');
    container.id = 'read-container';
    container.innerHTML = '<h1>Page Headline</h1><p>Some informative content.</p>';
    document.body.appendChild(container);

    const res = await read();
    expect(res.ok).toBe(true);
    expect(res.content.url).toBeDefined();
    expect(res.content.title).toBeDefined();
    expect(res.content.innerText).toContain('Page Headline');
    expect(res.content.structured).toBeDefined();

    container.remove();
  });

  it('executes screenshot', async () => {
    const el = document.createElement('div');
    el.id = 'screenshot-target';
    document.body.appendChild(el);

    const res = await screenshot({ selector: '#screenshot-target' });
    expect(res.ok).toBe(true);
    expect(res.rect).toBeDefined();

    el.remove();
  });

  it('confirms synthetic DOM actions bypass active input barrier', async () => {
    const barrier = installBarrier();
    barrier.handleMessage({ type: MSG.START_BLOCKING });
    expect(barrier.state.blocking).toBe(true);

    const btn = document.createElement('button');
    btn.id = 'barrier-test-btn';
    let clicked = false;
    btn.addEventListener('click', () => {
      clicked = true;
    });
    document.body.appendChild(btn);

    // Synthetic click
    await click({ selector: '#barrier-test-btn' });
    expect(clicked).toBe(true);

    barrier.handleMessage({ type: MSG.STOP_BLOCKING });
    btn.remove();
  });
});
