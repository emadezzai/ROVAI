import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { idbClear, STORES } from '../../src/shared/storage/idb';
import { listSkills, saveSkill } from '../../src/shared/skills/registry';
import { listSkillFiles, putSkillFile } from '../../src/shared/skills/files';
import {
  dismissPendingReview,
  installPackage,
  listPendingReview,
  loadPendingReviewPackage,
} from '../../src/shared/skills/install';
import { buildCatalog } from '../../src/background/skills/runtime';
import { syncAll } from '../../src/shared/sync/folder';

interface FakeFileNode {
  kind: 'file';
  name: string;
  content: string;
}

interface FakeDirNode {
  kind: 'directory';
  name: string;
  children: Map<string, FakeDirNode | FakeFileNode>;
}

function makeFakeDirHandle(root: FakeDirNode) {
  return {
    kind: 'directory' as const,
    name: root.name,
    queryPermission: vi.fn(async () => 'granted' as PermissionState),
    requestPermission: vi.fn(async () => 'granted' as PermissionState),
    async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
      let child = root.children.get(name);
      if (!child) {
        if (!opts?.create) throw new Error(`Missing dir: ${name}`);
        child = { kind: 'directory', name, children: new Map() };
        root.children.set(name, child);
      }
      if (child.kind !== 'directory') throw new Error(`Not dir: ${name}`);
      return makeFakeDirHandle(child);
    },
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      let child = root.children.get(name);
      if (!child) {
        if (!opts?.create) throw new Error(`Missing file: ${name}`);
        child = { kind: 'file', name, content: '' };
        root.children.set(name, child);
      }
      if (child.kind !== 'file') throw new Error(`Not file: ${name}`);
      const node = child;
      return {
        kind: 'file' as const,
        name: node.name,
        async getFile() {
          return { text: async () => node.content, arrayBuffer: async () => new TextEncoder().encode(node.content).buffer };
        },
        async createWritable() {
          let buf = '';
          return {
            async write(data: string) {
              buf += String(data);
            },
            async close() {
              node.content = buf;
            },
          };
        },
      };
    },
    async removeEntry(name: string) {
      root.children.delete(name);
    },
    async *values() {
      for (const child of root.children.values()) {
        if (child.kind === 'directory') {
          yield makeFakeDirHandle(child);
        } else {
          yield {
            kind: 'file' as const,
            name: child.name,
          };
        }
      }
    },
  };
}

describe('019 T-04 — folder sync writes skills/<slug>/SKILL.md + bundle files and preserves legacy JSON import', () => {
  beforeEach(async () => {
    await idbClear(STORES.handles);
    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
    await idbClear(STORES.conversations);
    await idbClear(STORES.memories);
    const memLocal: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: memLocal[key] })),
          set: vi.fn(async (obj: Record<string, unknown>) => {
            Object.assign(memLocal, obj);
          }),
          remove: vi.fn(async (key: string) => {
            delete memLocal[key];
          }),
        },
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
      },
    });
  });

  it('writes bundle directory skills/<slug>/SKILL.md + files and imports both bundle folders and legacy JSON', async () => {
    const saved = await saveSkill({
      slug: 'brand-copy-review',
      name: 'Brand Copy Review',
      description: 'Reviews marketing headlines using bundled banned terms reference file.',
      instructions: 'Check `references/banned-terms.csv`.',
      files: [{ path: 'references/banned-terms.csv', size: 11, mime: 'text/csv' }],
    });
    await putSkillFile(saved.id, 'references/banned-terms.csv', 'cheap,basic');

    const rootNode: FakeDirNode = { kind: 'directory', name: 'sync-root', children: new Map() };
    const fakeDir = makeFakeDirHandle(rootNode) as unknown as FileSystemDirectoryHandle;

    await syncAll(fakeDir);

    const skillsDir = rootNode.children.get('skills') as FakeDirNode;
    const bundleDir = skillsDir.children.get('brand-copy-review') as FakeDirNode;
    expect(bundleDir?.kind).toBe('directory');
    expect((bundleDir.children.get('SKILL.md') as FakeFileNode).content).toContain('Brand Copy Review');
    const refsDir = bundleDir.children.get('references') as FakeDirNode;
    expect((refsDir.children.get('banned-terms.csv') as FakeFileNode).content).toBe('cheap,basic');

    // Add a legacy JSON skill on remote + test fresh browser round-trip import
    skillsDir.children.set('legacy.json', {
      kind: 'file',
      name: 'legacy.json',
      content: JSON.stringify({
        id: 'sk-legacy',
        slug: 'legacy-skill',
        name: 'Legacy Skill',
        description: 'Legacy JSON exported skill with full 40+ char description.',
        instructions: 'Legacy instructions.',
        updatedAt: Date.now() + 10_000,
      }),
    });

    await idbClear(STORES.skills);
    await idbClear(STORES.skillFiles);
    await syncAll(fakeDir);

    // 021 AC-06: Brand-new remote skills queue in pendingReview and do NOT auto-install
    const preInstallSkills = await listSkills();
    expect(preInstallSkills.some((s) => s.slug === 'brand-copy-review')).toBe(false);
    expect(preInstallSkills.some((s) => s.slug === 'legacy-skill')).toBe(false);

    const catBefore = buildCatalog(preInstallSkills);
    expect(catBefore.block).not.toContain('brand-copy-review');
    expect(catBefore.block).not.toContain('legacy-skill');

    const pending = await listPendingReview();
    expect(pending.some((p) => p.slug === 'brand-copy-review')).toBe(true);
    expect(pending.some((p) => p.slug === 'legacy-skill')).toBe(true);

    // Explicitly reviewing and installing a pending remote skill installs it + bundled files
    const bcrPending = pending.find((p) => p.slug === 'brand-copy-review')!;
    const pkg = await loadPendingReviewPackage(bcrPending);
    const installed = await installPackage(pkg, { as: 'new' });
    await dismissPendingReview(bcrPending.id);

    const imported = await listSkills();
    expect(imported.some((s) => s.slug === 'brand-copy-review')).toBe(true);
    const reImportedFiles = await listSkillFiles(installed.id);
    expect(reImportedFiles.map((f) => f.path)).toEqual(['references/banned-terms.csv']);
    expect((await listPendingReview()).some((p) => p.slug === 'brand-copy-review')).toBe(false);
  });
});
