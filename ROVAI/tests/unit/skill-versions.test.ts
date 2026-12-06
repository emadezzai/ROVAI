import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { saveSkill } from '../../src/shared/skills/registry';
import { putSkillFile } from '../../src/shared/skills/files';
import { compareVersions, getVersion, listVersions, restoreVersion } from '../../src/shared/skills/versions';
import { idbClear, STORES } from '../../src/shared/storage/idb';

describe('023 T-03 — immutable skill versions, 50-cap keeping v1, file SHA-256 diff, and restore', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
    await idbClear(STORES.skillVersions);
    vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn(async () => {}) } });
  });

  it('caps versions at 50 while keeping v1, diffs fields/steps/files, and restores vN into new vM+1', async () => {
    const v1Skill = await saveSkill({
      id: 'sk-ver',
      slug: 'versioned',
      name: 'Versioned',
      description: 'Valid description for testing skill version history and restore.',
      kind: 'workflow',
      instructions: 'V1 body',
      steps: [{ id: 's1', type: 'open', instruction: 'https://example.com', onFail: 'stop' }],
    });

    await putSkillFile(v1Skill.id, 'references/guide.md', 'Rule v2');
    await saveSkill({
      id: v1Skill.id,
      slug: 'versioned',
      name: 'Versioned',
      description: 'Updated description in v2 with longer rules.',
      kind: 'workflow',
      instructions: 'V2 body',
      files: [{ path: 'references/guide.md', size: 7, mime: 'text/markdown' }],
      steps: [
        { id: 's1', type: 'open', instruction: 'https://example.com', onFail: 'stop' },
        { id: 's2', type: 'approval', instruction: 'Confirm change', onFail: 'stop' },
      ],
    });

    const v1 = await getVersion(v1Skill.id, 1);
    const v2 = await getVersion(v1Skill.id, 2);
    expect(v1?.snapshot.instructions).toBe('V1 body');
    expect(v2?.snapshot.instructions).toBe('V2 body');

    const cmp = compareVersions(v1!, v2!);
    expect(cmp.fieldDiffs.some((f) => f.field === 'description')).toBe(true);
    expect(cmp.stepDiffs.some((s) => s.status === 'added')).toBe(true);
    expect(cmp.fileDiffs).toEqual([{ path: 'references/guide.md', status: 'added' }]);

    // Edit 52 more times -> cap keeps 50 AND preserves v1!
    for (let i = 3; i <= 54; i++) {
      await saveSkill({
        id: v1Skill.id,
        slug: 'versioned',
        name: 'Versioned',
        description: `Description v${i} explaining agent trigger condition.`,
        kind: 'workflow',
        instructions: `Body v${i}`,
        steps: [{ id: 's1', type: 'open', instruction: 'https://example.com', onFail: 'stop' }],
      });
    }

    const afterCap = await listVersions(v1Skill.id);
    expect(afterCap).toHaveLength(50);
    expect(afterCap.some((v) => v.version === 1)).toBe(true);
    expect(afterCap[0].version).toBe(54);

    // AC-05: Restore v1 while at v54 -> creates v55 matching v1 without mutating v1 or v54
    const restored = await restoreVersion(v1Skill.id, 1);
    expect(restored?.instructions).toBe('V1 body');
    const v55 = await getVersion(v1Skill.id, 55);
    expect(v55?.source).toBe('restore');
    expect(v55?.summary).toContain('v1');
    expect((await getVersion(v1Skill.id, 54))?.snapshot.instructions).toBe('Body v54');
  });
});
