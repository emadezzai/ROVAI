import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { createRoot } from 'react-dom/client';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { saveSkill } from '../../src/shared/skills/registry';
import { listSkillFiles } from '../../src/shared/skills/files';
import { SkillsPage } from '../../src/options/sections/skills/SkillsPage';

describe('019 T-03 — Options Files tab upload validation and broken references', () => {
  let container: HTMLDivElement;

  beforeEach(async () => {
    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('rejects blocked extensions while accepting valid text files in mixed upload and flags broken refs', async () => {
    const saved = await saveSkill({
      slug: 'brand-audit',
      name: 'Brand Audit',
      description: 'Audits marketing pages against bundled CSV rules and style markdown.',
      instructions: 'Read `references/rules.md` and `references/missing.csv`.',
    });

    const root = createRoot(container);
    root.render(<SkillsPage />);

    const item = await vi.waitFor(() => {
      const btn = container.querySelector<HTMLButtonElement>('[data-testid="skill-row-brand-audit"]');
      if (!btn) throw new Error('waiting for skill list');
      return btn;
    });
    item.click();

    // Broken ref banner visible on Details tab before upload
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="skill-broken-refs"]')?.textContent).toContain('references/missing.csv');
    });

    // Switch to Files tab
    container.querySelector<HTMLButtonElement>('[data-testid="skill-tab-files"]')!.click();
    const upload = await vi.waitFor(() => {
      const el = container.querySelector<HTMLInputElement>('[data-testid="skill-files-upload"]');
      if (!el) throw new Error('waiting for files tab');
      return el;
    });

    const makeMockFile = (text: string, name: string, type: string) =>
      ({
        name,
        type,
        size: new TextEncoder().encode(text).byteLength,
        text: async () => text,
        arrayBuffer: async () => new TextEncoder().encode(text).buffer,
      }) as unknown as File;

    const badJs = makeMockFile('alert(1)', 'evil.js', 'application/javascript');
    const badHtml = makeMockFile('<h1>x</h1>', 'bad.html', 'text/html');
    const goodMd = makeMockFile('Use active voice.', 'rules.md', 'text/markdown');
    const goodCsv = makeMockFile('term,note\nfree,avoid', 'notes.csv', 'text/csv');

    Object.defineProperty(upload, 'files', {
      value: [badJs, badHtml, goodMd, goodCsv],
      configurable: true,
    });
    upload.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(async () => {
      const stored = await listSkillFiles(saved.id);
      expect(stored.map((s) => s.path)).toEqual(['references/notes.csv', 'references/rules.md']);
      const table = container.querySelector('[data-testid="skill-upload-results"]');
      expect(table?.textContent).toContain('rejected');
      expect(table?.textContent).toContain('added');
    });

    root.unmount();
  });
});
