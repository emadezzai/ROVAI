import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { isImportDisabledByPolicy } from '../../src/shared/skills/fetch-package';
import { installPackage } from '../../src/shared/skills/install';
import { parsePackage, SkillImportError } from '../../src/shared/skills/package';
import { listSkills } from '../../src/shared/skills/registry';

describe('021 T-05 — enterprise managed policy (skills.importDisabled)', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
  });

  it('AC-07: blocks package installation and leaves IDB unchanged when skills.importDisabled is true', async () => {
    vi.stubGlobal('chrome', {
      storage: {
        managed: { get: vi.fn(async () => ({ 'skills.importDisabled': true })) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      },
      runtime: { sendMessage: vi.fn(async () => {}) },
    });

    expect(await isImportDisabledByPolicy()).toBe(true);
    const before = await listSkills();
    const [pkg] = await parsePackage('---\nname: Locked\nslug: locked-pkg\n---\nNo.');
    await expect(installPackage(pkg)).rejects.toBeInstanceOf(SkillImportError);
    const after = await listSkills();
    expect(after.map((s) => s.slug)).toEqual(before.map((s) => s.slug));
  });
});
