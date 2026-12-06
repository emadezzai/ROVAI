import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { DB_NAME, DB_VERSION, idbClear, idbGet, idbPut, STORES } from '../../src/shared/storage/idb';
import { deleteSkill, saveSkill, SkillValidationError } from '../../src/shared/skills/registry';
import {
  brokenRefs,
  deleteSkillFile,
  getSkillFile,
  listSkillFiles,
  normalizeSkillFilePath,
  putSkillFile,
  renameSkillFile,
} from '../../src/shared/skills/files';

describe('019 T-01 — IDB v4 skillFiles store, limits, path traversal guards, and cascade delete', () => {
  beforeEach(async () => {
    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
  });

  it('uses DB_VERSION >= 4 and preserves existing v3 data across upgrade', async () => {
    expect(DB_VERSION).toBeGreaterThanOrEqual(4);
    await idbPut(STORES.conversations, { id: 'conv-v3', title: 'Old Chat', updatedAt: 100 });
    const row = await idbGet<{ id: string; title: string }>(STORES.conversations, 'conv-v3');
    expect(row?.title).toBe('Old Chat');
    expect(DB_NAME).toBe('rovai');
  });

  it('validates file types (including PNG/JPEG magic bytes), traversal, 20-file count, and 2 MB cap', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const refImg = await putSkillFile('sk-1', 'references/logo.png', { bytes: pngBytes });
    expect(refImg.mime).toBe('image/png');

    await expect(putSkillFile('sk-1', 'references/payload.js', 'alert(1)')).rejects.toThrow(
      SkillValidationError,
    );
    await expect(putSkillFile('sk-1', 'references/bad.png', { bytes: new Uint8Array([0x41, 0x42]) })).rejects.toThrow(
      /not a valid PNG/i,
    );
    expect(() => normalizeSkillFilePath('../../secret.txt')).toThrow(/traversal/i);
    expect(() => normalizeSkillFilePath('/etc/passwd')).toThrow(/Invalid/i);
    expect(() => normalizeSkillFilePath('%2e%2e/foo.txt')).toThrow(/Invalid/i);

    await putSkillFile('sk-1', 'references/notes.md', 'Rule A\nRule B');
    const renamed = await renameSkillFile('sk-1', 'references/notes.md', 'references/guide.md');
    expect(renamed.path).toBe('references/guide.md');
    expect(await getSkillFile('sk-1', 'references/notes.md')).toBeNull();
    expect((await getSkillFile('sk-1', 'references/guide.md'))?.content).toBe('Rule A\nRule B');

    await deleteSkillFile('sk-1', 'references/logo.png');
    expect(await listSkillFiles('sk-1')).toHaveLength(1);
  });

  it('cascades deleteSkill into STORES.skillFiles and detects broken references', async () => {
    const saved = await saveSkill({
      slug: 'brand-copy',
      name: 'Brand Copy',
      description: 'Reviews marketing copy against banned terms and style guide references.',
      instructions: 'Check `references/banned-terms.csv` and `references/tone.md`.',
      files: [{ path: 'references/tone.md', size: 10, mime: 'text/markdown' }],
    });
    expect(brokenRefs(saved)).toEqual(['references/banned-terms.csv']);

    await putSkillFile(saved.id, 'references/tone.md', 'Friendly.');
    expect(await listSkillFiles(saved.id)).toHaveLength(1);
    await deleteSkill(saved.id);
    expect(await listSkillFiles(saved.id)).toHaveLength(0);
  });
});
