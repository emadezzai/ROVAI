// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SkillRuns } from '../../src/options/sections/skills/SkillRuns';
import { SkillVersions } from '../../src/options/sections/skills/SkillVersions';
import { recordRun, finishRun } from '../../src/background/skills/runs';
import { saveSkill } from '../../src/shared/skills/registry';
import { idbClear, STORES } from '../../src/shared/storage/idb';

describe('023 UI — SkillRuns & SkillVersions tabs', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(async () => {
    await idbClear(STORES.skills);
    await idbClear(STORES.skillRuns);
    await idbClear(STORES.skillVersions);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    vi.stubGlobal('chrome', {
      storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
    });
  });

  afterEach(() => {
    root.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  it('SkillRuns renders stats, trigger filters, and detail panel on row click', async () => {
    const r1 = await recordRun({ skillId: 'sk-ui', trigger: 'slash', status: 'running', inputs: { q: 'hi' } });
    await finishRun(r1.id, { status: 'done', outputPreview: 'Clean output' });
    const r2 = await recordRun({ skillId: 'sk-ui', trigger: 'schedule', status: 'running' });
    await finishRun(r2.id, { status: 'error', error: 'Step #btn missing' });

    root.render(<SkillRuns skillId="sk-ui" />);

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-runs-stats"]')?.textContent).toContain('50.0%');
      expect(host.querySelectorAll('tbody tr')).toHaveLength(2);
    });

    (host.querySelector('[data-testid="skill-runs-filter-schedule"]') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(host.querySelectorAll('tbody tr')).toHaveLength(1);
    });

    (host.querySelector(`[data-testid="skill-run-row-${r2.id}"]`) as HTMLTableRowElement).click();
    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-run-detail-error"]')?.textContent).toContain('Step #btn missing');
    });
  });

  it('SkillVersions lists saves, diffs selected versions, and Restores old version into new version', async () => {
    const s1 = await saveSkill({
      id: 'sk-ver-ui',
      slug: 'ver-ui',
      name: 'Ver UI',
      description: 'Version 1 description long enough for agent visibility.',
      instructions: 'Step one original',
    });
    const s2 = await saveSkill({
      id: s1.id,
      slug: 'ver-ui',
      name: 'Ver UI',
      description: 'Version 2 updated description long enough for agent.',
      instructions: 'Step one updated',
    });

    const onRestored = vi.fn();
    root.render(<SkillVersions skill={s2} onRestored={onRestored} />);

    await vi.waitFor(() => {
      expect(host.querySelector('[data-testid="skill-version-row-2"]')).toBeTruthy();
      expect(host.querySelector('[data-testid="skill-version-compare"]')?.textContent).toContain('Step one updated');
    });

    (host.querySelector('[data-testid="skill-version-restore-1"]') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(onRestored).toHaveBeenCalledTimes(1);
      expect(onRestored.mock.calls[0][0].instructions).toBe('Step one original');
    });
  });
});
