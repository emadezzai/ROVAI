import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPopover, showPopover, hidePopover } from '../../src/inline/popover';

describe('7.T1 — File test: popover HTML template', () => {
  const repoRoot = process.cwd();
  const htmlPath = resolve(repoRoot, 'src/inline/popover.html');

  it('exists on disk', () => {
    expect(existsSync(htmlPath)).toBe(true);
  });

  it('contains the root popover container with #rovai-inline-popover and .hidden class', () => {
    const content = readFileSync(htmlPath, 'utf8');
    expect(content).toContain('id="rovai-inline-popover"');
    expect(content).toContain('class="hidden"');
    expect(content).toContain('cc-inline-content');
  });

  it('contains all 4 required action buttons: ask, summarize, explain, rewrite', () => {
    const content = readFileSync(htmlPath, 'utf8');
    expect(content).toMatch(/<button[^>]*data-action=["']ask["'][^>]*>Ask ROVAI<\/button>/i);
    expect(content).toMatch(/<button[^>]*data-action=["']summarize["'][^>]*>Summarize<\/button>/i);
    expect(content).toMatch(/<button[^>]*data-action=["']explain["'][^>]*>Explain<\/button>/i);
    expect(content).toMatch(/<button[^>]*data-action=["']rewrite["'][^>]*>Rewrite<\/button>/i);
  });
});

describe('popover DOM hide/show resilience', () => {
  afterEach(() => {
    document.getElementById('rovai-inline-popover')?.remove();
  });

  it('starts hidden via class, hidden attribute, and inline display:none', () => {
    const el = createPopover();
    expect(el.classList.contains('hidden')).toBe(true);
    expect(el.hidden).toBe(true);
    expect(el.style.display).toBe('none');
  });

  it('clears hidden state on showPopover and restores display:none on hidePopover', () => {
    const el = showPopover({
      rect: { x: 120, y: 200, width: 80, height: 18 },
      onAction: () => {},
    });
    expect(el.classList.contains('hidden')).toBe(false);
    expect(el.hidden).toBe(false);
    expect(el.style.display).not.toBe('none');

    hidePopover();
    expect(el.classList.contains('hidden')).toBe(true);
    expect(el.hidden).toBe(true);
    expect(el.style.display).toBe('none');
  });

  it('prevents default on mousedown inside popover so page text selection is not cleared before click', () => {
    const el = showPopover({
      rect: { x: 120, y: 200, width: 80, height: 18 },
      onAction: () => {},
    });
    const btn = el.querySelector<HTMLButtonElement>('button[data-action="ask"]')!;
    const ev = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });
});
