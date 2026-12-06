import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { buildSkillCatalog } from '../../src/shared/skills/catalog';
import { listSkillFiles } from '../../src/shared/skills/files';
import { installPackage, promoteTrustedSkillOnManualRun } from '../../src/shared/skills/install';
import { parsePackage } from '../../src/shared/skills/package';
import { listSkills } from '../../src/shared/skills/registry';

describe('021 T-02 — installPackage trust gate (user-only until manual run) & collision resolution', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
    vi.stubGlobal('chrome', {
      storage: {
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      },
      runtime: { sendMessage: vi.fn(async () => {}) },
    });
  });

  it('AC-03 & AC-05: starts imported skill as invocation=user until manual run, then promotes, and handles slug clashes', async () => {
    const [pkg] = await parsePackage(
      [
        {
          path: 'brand-copy-review/SKILL.md',
          bytes: new TextEncoder().encode(
            '---\nname: Brand Audit\nslug: brand-audit\ndescription: Audit marketing copy carefully against rules.\ninvocation: both\n---\nCheck tone.',
          ),
        },
        {
          path: 'brand-copy-review/references/rules.csv',
          bytes: new TextEncoder().encode('term,ok\na,b'),
        },
      ],
      { kind: 'url', url: 'https://example.com/brand-audit.zip' },
    );

    const installed = await installPackage(pkg, { as: 'new' });
    expect(installed.invocation).toBe('user');
    expect(installed.declaredInvocation).toBe('both');
    expect(await listSkillFiles(installed.id)).toHaveLength(1);

    // Excluded from agent catalog initially because invocation === 'user'
    const catBefore = buildSkillCatalog(await listSkills(), {});
    expect(catBefore.block).not.toContain('brand-audit');

    // First manual user run flips invocation back to 'both' -> included in catalog
    await promoteTrustedSkillOnManualRun(installed.id);
    const catAfter = buildSkillCatalog(await listSkills(), {});
    expect(catAfter.block).toContain('brand-audit');

    // Clash resolution: copy creates -2
    const copy = await installPackage(pkg, { as: 'copy' });
    expect(copy.slug).toBe('brand-audit-2');

    // Clash resolution: replace overwrites same slug/id
    const [updatedPkg] = await parsePackage(
      '---\nname: Brand Audit V2\nslug: brand-audit\ndescription: Updated description for audit.\ninvocation: both\n---\nNew body.',
    );
    const replaced = await installPackage(updatedPkg, { as: 'replace' });
    expect(replaced.slug).toBe('brand-audit');
    expect(replaced.name).toBe('Brand Audit V2');
  });
});
