import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { SkillsPage } from '../../src/options/sections/skills/SkillsPage';
import { idbClear, idbPut, STORES } from '../../src/shared/storage/idb';
import { SkillSchema } from '../../src/shared/skills/schema';

const EMOJI_RE = /\p{Extended_Pictographic}/u;

describe('014 T-06 — Options Skills list-detail, validation focus, and overflow banner', () => {
  let container: HTMLDivElement;

  beforeEach(async () => {
    await idbClear(STORES.skills);
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('shows tabs with counts, filters list, blocks short description with focus, and shows overflow banner when > 50 eligible', async () => {
    for (let i = 1; i <= 56; i++) {
      await idbPut(
        STORES.skills,
        SkillSchema.parse({
          id: `custom-${i}`,
          slug: `custom-${i}`,
          name: `Custom Skill ${i}`,
          description: `Custom skill ${i} detailed description explaining when the agent should use it.`,
          instructions: `Run custom ${i}.`,
          invocation: 'both',
        }),
      );
    }

    const root = createRoot(container);
    root.render(<SkillsPage />);

    // Overflow banner (10 built-ins + 56 custom = 66 eligible -> agent sees 50)
    await vi.waitFor(() => {
      const overflow = container.querySelector('[data-testid="skills-overflow-banner"]');
      expect(overflow).not.toBeNull();
      expect(overflow?.textContent).toContain('agent sees 50');
    });

    // No emoji rendered anywhere
    expect(EMOJI_RE.test(container.textContent || '')).toBe(false);

    // Click New skill -> fill short description -> Save -> blocked + focus on description field
    const newBtn = container.querySelector<HTMLButtonElement>('[data-testid="skills-new-btn"]');
    expect(newBtn).not.toBeNull();
    newBtn!.click();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-slug-input"]')).not.toBeNull();
    });

    const slugInput = container.querySelector<HTMLInputElement>('[data-testid="skill-slug-input"]')!;
    const nameInput = container.querySelector<HTMLInputElement>('[data-testid="skill-name-input"]')!;
    const descInput = container.querySelector<HTMLTextAreaElement>('[data-testid="skill-desc-input"]')!;
    const instInput = container.querySelector<HTMLTextAreaElement>('[data-testid="skill-instructions-input"]')!;

    const setVal = (el: HTMLInputElement | HTMLTextAreaElement, val: string) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    setVal(slugInput, 'too-short-test');
    setVal(nameInput, 'Too Short');
    setVal(descInput, 'Notes');
    setVal(instInput, 'Do something useful.');

    const saveBtn = container.querySelector<HTMLButtonElement>('[data-testid="skill-save-btn"]')!;
    saveBtn.click();

    await vi.waitFor(() => {
      const err = container.querySelector('[data-testid="skill-desc-error"]');
      expect(err).not.toBeNull();
      expect(err?.textContent).toContain('40 characters');
    });
    expect(document.activeElement).toBe(descInput);

    root.unmount();
  });

  it('016 T-04: configures site patterns, tests live URL match, and blocks invalid patterns on save', async () => {
    const root = createRoot(container);
    root.render(<SkillsPage />);

    const newBtn = await vi.waitFor(() => {
      const btn = container.querySelector<HTMLButtonElement>('[data-testid="skills-new-btn"]');
      if (!btn) throw new Error('waiting');
      return btn;
    });
    newBtn.click();

    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-scope-sites"]')).not.toBeNull();
    });

    const setVal = (el: HTMLInputElement | HTMLTextAreaElement, val: string) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const setSelect = (el: HTMLSelectElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(el, val);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    setVal(container.querySelector<HTMLInputElement>('[data-testid="skill-slug-input"]')!, 'jira-triage');
    setVal(container.querySelector<HTMLInputElement>('[data-testid="skill-name-input"]')!, 'Jira Triage');
    setVal(
      container.querySelector<HTMLTextAreaElement>('[data-testid="skill-desc-input"]')!,
      'Inspects Jira issues and suggests labels and next engineering steps.',
    );
    setVal(
      container.querySelector<HTMLTextAreaElement>('[data-testid="skill-instructions-input"]')!,
      'Summarize ticket and propose priority.',
    );

    container.querySelector<HTMLButtonElement>('[data-testid="skill-scope-sites"]')!.click();
    const patternInput = await vi.waitFor(() => {
      const el = container.querySelector<HTMLInputElement>('[data-testid="skill-site-pattern-input"]');
      if (!el) throw new Error('waiting');
      return el;
    });

    // Reject invalid pattern inline without modifying DB
    setVal(patternInput, 'not a pattern');
    container.querySelector<HTMLButtonElement>('[data-testid="skill-site-add-btn"]')!.click();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-site-error"]')).not.toBeNull();
    });

    // Add valid include pattern + exclude pattern
    setVal(patternInput, 'https://*.atlassian.net/*');
    await vi.waitFor(() => expect(patternInput.value).toBe('https://*.atlassian.net/*'));
    container.querySelector<HTMLButtonElement>('[data-testid="skill-site-add-btn"]')!.click();
    await vi.waitFor(() => {
      expect(container.querySelectorAll('.skill-site-row')).toHaveLength(1);
    });

    const kindSelect = container.querySelector<HTMLSelectElement>('[data-testid="skill-site-pattern-kind"]')!;
    setSelect(kindSelect, 'exclude');
    await vi.waitFor(() => expect(kindSelect.value).toBe('exclude'));
    await new Promise((r) => setTimeout(r, 20));
    setVal(patternInput, 'https://acme.atlassian.net/admin/*');
    await vi.waitFor(() => expect(patternInput.value).toBe('https://acme.atlassian.net/admin/*'));
    await new Promise((r) => setTimeout(r, 20));
    container.querySelector<HTMLButtonElement>('[data-testid="skill-site-add-btn"]')!.click();

    await vi.waitFor(() => {
      expect(container.querySelectorAll('.skill-site-row')).toHaveLength(2);
      expect(container.querySelector('.skill-site-kind.exclude')).not.toBeNull();
    });

    // Test a matching URL & excluded URL (debounced 150ms)
    const testInput = container.querySelector<HTMLInputElement>('[data-testid="skill-site-test-input"]')!;
    setVal(testInput, 'https://acme.atlassian.net/browse/PLAT-1');
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-site-test-result"]')?.textContent).toBe('Matches');
    });

    setVal(testInput, 'https://acme.atlassian.net/admin/users');
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-site-test-result"]')?.textContent).toBe('Does not match');
    });

    container.querySelector<HTMLButtonElement>('[data-testid="skill-site-only"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-testid="skill-save-btn"]')!.click();

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Saved');
    });

    // T-05: inline toolbar cap (built-ins already hold 3 inline, jira-triage adds 4th -> 5th blocked + IDB unchanged)
    const surfInline = container.querySelector<HTMLInputElement>('[data-testid="skill-surf-inline"]')!;
    surfInline.click();
    await vi.waitFor(() => expect(surfInline.checked).toBe(true));
    // Wait a tick for draft state to include inline=true before saving
    await new Promise((r) => setTimeout(r, 20));
    container.querySelector<HTMLButtonElement>('[data-testid="skill-save-btn"]')!.click();
    await vi.waitFor(() => {
      const saveBtn = container.querySelector<HTMLButtonElement>('[data-testid="skill-save-btn"]');
      expect(saveBtn?.disabled).toBe(false);
      expect(container.querySelector('.skills-save-status')?.textContent).toContain('Saved');
      expect(container.textContent).toContain('Custom1');
    });
    await new Promise((r) => setTimeout(r, 30));

    // Start a 5th inline skill -> cap warning shown and save blocked
    container.querySelector<HTMLButtonElement>('[data-testid="skills-new-btn"]')!.click();
    await vi.waitFor(() => {
      const el = container.querySelector<HTMLInputElement>('[data-testid="skill-slug-input"]');
      expect(el).not.toBeNull();
      expect(el!.value).toBe('');
    });
    setVal(container.querySelector<HTMLInputElement>('[data-testid="skill-slug-input"]')!, 'fifth-inline');
    setVal(container.querySelector<HTMLInputElement>('[data-testid="skill-name-input"]')!, 'Fifth Inline');
    setVal(
      container.querySelector<HTMLTextAreaElement>('[data-testid="skill-desc-input"]')!,
      'Tests that exceeding the four-skill inline cap displays warning without mutating IDB.',
    );
    setVal(
      container.querySelector<HTMLTextAreaElement>('[data-testid="skill-instructions-input"]')!,
      'Run fifth inline test.',
    );
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-surf-inline-cap"]')).not.toBeNull();
    });
    container.querySelector<HTMLInputElement>('[data-testid="skill-surf-inline"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-testid="skill-save-btn"]')!.click();
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-surfaces-error"]')?.textContent).toContain('at most 4');
    });

    // 020 T-04 AC-06: SkillOutput duplicate column name blocked inline without mutating IDB
    container.querySelector<HTMLButtonElement>('[data-testid="skill-output-format-table"]')!.click();
    await vi.waitFor(() => expect(container.querySelector('[data-testid="skill-output-add-col"]')).not.toBeNull());
    container.querySelector<HTMLButtonElement>('[data-testid="skill-output-add-col"]')!.click();
    await vi.waitFor(() => expect(container.querySelectorAll('.skill-output-col-row')).toHaveLength(1));
    container.querySelector<HTMLButtonElement>('[data-testid="skill-output-add-col"]')!.click();
    await vi.waitFor(() => expect(container.querySelectorAll('.skill-output-col-row')).toHaveLength(2));
    setVal(container.querySelector<HTMLInputElement>('[data-testid="skill-output-col-name-1"]')!, 'col_1');
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-output-error"]')?.textContent).toContain('Duplicate column name');
    });

    root.unmount();
  });
});
