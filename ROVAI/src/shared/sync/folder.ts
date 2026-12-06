// Folder-based cross-browser sync.
//
// The user picks a local directory (ideally one inside Dropbox / Google Drive /
// iCloud). Each conversation is its own file so a bad write can only ever lose
// one chat, never the whole history:
//
//   <folder>/
//     conversations/<id>.json     one file per conversation
//     memories.json
//     settings.json
//     .rovai-meta.json          { tombstones: { id: deletedAtMs } }
//
// Any other browser pointed at the same (cloud-synced) folder converges on the
// next pass. Must run from a PAGE context (options page or side panel), never the
// service worker — File System Access handles are page-scoped.

import { idbGet, idbPut, idbDelete, idbGetAll, STORES } from '../storage/idb';
import {
  listConversations,
  getConversation,
  saveConversation,
  deleteConversation,
} from '../storage/conversations';
import { getSettings, updateSettings, resetSettingsCache } from '../storage/settings';
import type { Conversation, Memory, Settings } from '../storage/schemas';
import { exportStoredSkills, importSkill, deleteSkill } from '../skills/registry';
import type { Skill, SkillFileRef } from '../skills/schema';
import { listSkillFiles, putSkillFile, type SkillFileRecord } from '../skills/files';
import { fromSkillMd, toSkillMd } from '../skills/frontmatter';
import { isImportDisabledByPolicy } from '../skills/fetch-package';
import { queuePendingReview } from '../skills/install';

export async function hasSyncFolder(): Promise<boolean> {
  const dir = await idbGet<unknown>(STORES.handles, 'sync-folder').catch(() => null);
  return Boolean(dir);
}

export async function saveSkillToSyncFolder(skill: Skill): Promise<boolean> {
  const dir = await idbGet<DirHandle>(STORES.handles, 'sync-folder').catch(() => null);
  if (!dir) return false;
  const skillDir = await dir.getDirectoryHandle('skills', { create: true });
  const files = await listSkillFiles(skill.id).catch(() => [] as SkillFileRecord[]);
  await writeBundleDir(skillDir, skill, files);
  return true;
}

const HANDLE_ID = 'sync-folder';
const TOMBSTONE_ID = 'sync-tombstones';
const LEGACY_FILE = 'rovai-sync.json';
const META_FILE = '.rovai-meta.json';
const CONV_DIR = 'conversations';
const SKILL_DIR = 'skills';
const TOMBSTONE_TTL = 90 * 24 * 60 * 60 * 1000; // forget deletions after 90 days

export interface SyncStatus {
  connected: boolean;
  folderName?: string;
  lastSyncAt?: number;
  auto?: boolean;
}

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  values?: () => AsyncIterableIterator<FileSystemHandle>;
  removeEntry?: (name: string) => Promise<void>;
};

type Tombstones = Record<string, number>;

export function isFolderSyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

async function readHandle(): Promise<DirHandle | null> {
  try {
    const rec = await idbGet<{ id: string; handle: DirHandle }>(STORES.handles, HANDLE_ID);
    return rec?.handle ?? null;
  } catch {
    return null;
  }
}

async function ensurePermission(dir: DirHandle): Promise<boolean> {
  try {
    const opts = { mode: 'readwrite' as const };
    if (!dir.queryPermission) return true;
    if ((await dir.queryPermission(opts)) === 'granted') return true;
    if (dir.requestPermission && (await dir.requestPermission(opts)) === 'granted') return true;
    return false;
  } catch {
    return false;
  }
}

// ─── tombstones (deleted-conversation markers) ──────────────────────────────
async function readLocalTombstones(): Promise<Tombstones> {
  try {
    const rec = await idbGet<{ id: string; map: Tombstones }>(STORES.handles, TOMBSTONE_ID);
    return rec?.map ?? {};
  } catch {
    return {};
  }
}

async function writeLocalTombstones(map: Tombstones): Promise<void> {
  const cutoff = Date.now() - TOMBSTONE_TTL;
  const pruned: Tombstones = {};
  for (const [id, ts] of Object.entries(map)) if (ts >= cutoff) pruned[id] = ts;
  await idbPut(STORES.handles, { id: TOMBSTONE_ID, map: pruned }).catch(() => { });
}

/** Call when the user deletes a conversation so the deletion propagates. */
export async function recordTombstone(id: string): Promise<void> {
  const map = await readLocalTombstones();
  map[id] = Date.now();
  await writeLocalTombstones(map);
}

/** Same, for a custom skill. */
export async function recordSkillTombstone(id: string): Promise<void> {
  return recordTombstone(`skill:${id}`);
}

// ─── file helpers ──────────────────────────────────────────────────────────
const safeName = (id: string) => id.replace(/[^a-zA-Z0-9._-]/g, '_');

async function writeTextFile(dir: DirHandle, name: string, text: string): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}

async function resolveSubdir(root: DirHandle, parts: string[], create: boolean): Promise<DirHandle> {
  let cur = root;
  for (const p of parts) {
    cur = (await cur.getDirectoryHandle(p, { create })) as DirHandle;
  }
  return cur;
}

async function writeBundleDir(
  skillDir: DirHandle,
  skill: Skill,
  files: SkillFileRecord[],
): Promise<void> {
  const folder = (await skillDir.getDirectoryHandle(safeName(skill.slug), {
    create: true,
  })) as DirHandle;
  await writeTextFile(folder, 'SKILL.md', toSkillMd(skill));
  await writeJson(folder, '.rovai-skill.json', skill);
  for (const f of files) {
    const segs = f.path.split('/').filter(Boolean);
    const fileName = segs.pop();
    if (!fileName) continue;
    const parent = segs.length ? await resolveSubdir(folder, segs, true) : folder;
    await writeTextFile(parent, fileName, f.content);
  }
}

async function readBundleFilesRecursive(
  dir: DirHandle,
  prefix = '',
): Promise<Array<{ path: string; text: string }>> {
  const out: Array<{ path: string; text: string }> = [];
  if (!dir.values) return out;
  for await (const entry of dir.values()) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      const sub = (await dir.getDirectoryHandle(entry.name, { create: false })) as DirHandle;
      out.push(...(await readBundleFilesRecursive(sub, rel)));
    } else if (
      entry.kind === 'file' &&
      entry.name !== 'SKILL.md' &&
      entry.name !== '.rovai-skill.json'
    ) {
      try {
        const fh = await dir.getFileHandle(entry.name, { create: false });
        const text = await (await fh.getFile()).text();
        out.push({ path: rel, text });
      } catch {
        /* skip unreadable file */
      }
    }
  }
  return out;
}

async function readJson<T>(dir: DirHandle, name: string): Promise<T | null> {
  try {
    const fh = await dir.getFileHandle(name, { create: false });
    const text = await (await fh.getFile()).text();
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(dir: DirHandle, name: string, data: unknown): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(data, null, 2));
  await w.close();
}

async function readRemoteConversations(
  convDir: DirHandle,
): Promise<Map<string, Conversation>> {
  const out = new Map<string, Conversation>();
  if (!convDir.values) return out;
  try {
    for await (const entry of convDir.values()) {
      if (entry.kind !== 'file' || !entry.name.endsWith('.json')) continue;
      try {
        const fh = await convDir.getFileHandle(entry.name, { create: false });
        const c = JSON.parse(await (await fh.getFile()).text()) as Conversation;
        if (c && typeof c.id === 'string') out.set(c.id, c);
      } catch {
        /* skip a corrupt / half-written file */
      }
    }
  } catch {
    /* ignore */
  }
  return out;
}

// ─── public API ────────────────────────────────────────────────────────────
export async function connectFolder(): Promise<SyncStatus> {
  const picker = (
    window as unknown as { showDirectoryPicker: (o?: unknown) => Promise<DirHandle> }
  ).showDirectoryPicker;
  const dir = await picker({ id: 'rovai-sync', mode: 'readwrite', startIn: 'documents' });
  await idbPut(STORES.handles, { id: HANDLE_ID, handle: dir });
  await updateSettings({ syncEnabled: true });
  return syncNow();
}

export async function disconnectFolder(): Promise<void> {
  await idbDelete(STORES.handles, HANDLE_ID).catch(() => { });
  await updateSettings({ syncEnabled: false });
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const dir = await readHandle();
  const s = await getSettings();
  if (!dir || !s.syncEnabled) return { connected: false, auto: s.syncAuto };
  return { connected: true, folderName: dir.name, lastSyncAt: s.syncLastAt, auto: s.syncAuto };
}

const convClock = (c: Conversation) => c.updatedAt ?? c.createdAt ?? 0;
const memClock = (m: Memory) => Math.max(m.lastAccessed ?? 0, m.createdAt ?? 0);

function mergeBy<T>(local: T[], remote: T[], key: (t: T) => string, clock: (t: T) => number): T[] {
  const map = new Map<string, T>();
  for (const it of local) map.set(key(it), it);
  for (const it of remote) {
    const cur = map.get(key(it));
    if (!cur || clock(it) > clock(cur)) map.set(key(it), it);
  }
  return [...map.values()];
}

async function localConversations(): Promise<Conversation[]> {
  const metas = await listConversations({ limit: 5000 });
  const out: Conversation[] = [];
  for (const m of metas) {
    const full = await getConversation(m.id).catch(() => null);
    if (full) out.push(full);
  }
  return out;
}

// One-time import of the old monolithic file, then remove it.
async function migrateLegacyFile(dir: DirHandle, convDir: DirHandle): Promise<void> {
  const legacy = await readJson<{
    conversations?: Conversation[];
    memories?: Memory[];
    settings?: Settings | null;
  }>(dir, LEGACY_FILE);
  if (!legacy) return;
  for (const c of legacy.conversations ?? []) {
    if (c?.id) {
      await saveConversation(c).catch(() => { });
      await writeJson(convDir, `${safeName(c.id)}.json`, c).catch(() => { });
    }
  }
  for (const m of legacy.memories ?? []) {
    if (m?.id) await idbPut(STORES.memories, m).catch(() => { });
  }
  await dir.removeEntry?.(LEGACY_FILE).catch(() => { });
}

let syncing = false;

/** Per-file two-way merge between local IndexedDB and the sync folder. */
export async function syncNow(dirOverride?: FileSystemDirectoryHandle): Promise<SyncStatus> {
  if (syncing) return getSyncStatus();
  syncing = true;
  try {
    const dir = (dirOverride as DirHandle | undefined) ?? (await readHandle());
    if (!dir) return { connected: false };
    if (!dirOverride && !(await ensurePermission(dir))) return { connected: true, folderName: dir.name };

    const convDir = (await dir.getDirectoryHandle(CONV_DIR, { create: true })) as DirHandle;
    await migrateLegacyFile(dir, convDir);

    // --- tombstones (merge local + remote) ---
    const localTomb = await readLocalTombstones();
    const remoteMeta = (await readJson<{ tombstones?: Tombstones }>(dir, META_FILE)) || {};
    const tombstones: Tombstones = { ...(remoteMeta.tombstones || {}) };
    for (const [id, ts] of Object.entries(localTomb)) {
      if (!tombstones[id] || ts > tombstones[id]) tombstones[id] = ts;
    }

    // --- conversations: one file each ---
    const localConvs = await localConversations();
    const localById = new Map(localConvs.map((c) => [c.id, c]));
    const remoteById = await readRemoteConversations(convDir);
    const ids = new Set<string>([...localById.keys(), ...remoteById.keys()]);

    for (const id of ids) {
      const lc = localById.get(id) || null;
      const rc = remoteById.get(id) || null;
      const newest = Math.max(lc ? convClock(lc) : 0, rc ? convClock(rc) : 0);
      const tomb = tombstones[id] ?? 0;

      if (tomb >= newest && tomb > 0) {
        // Deleted everywhere that matters — remove both copies.
        if (lc) await deleteConversation(id).catch(() => { });
        if (rc) await convDir.removeEntry?.(`${safeName(id)}.json`).catch(() => { });
        continue;
      }

      if (rc && (!lc || convClock(rc) > convClock(lc))) {
        await saveConversation(rc).catch(() => { });
      }
      if (lc && (lc.messages?.length ?? 0) > 0 && (!rc || convClock(lc) >= convClock(rc))) {
        await writeJson(convDir, `${safeName(id)}.json`, lc).catch(() => { });
      }
    }

    // --- custom skills: bundles (skills/<slug>/SKILL.md + files) and legacy <id>.json ---
    const skillDir = (await dir.getDirectoryHandle(SKILL_DIR, { create: true })) as DirHandle;
    const localSkills = await exportStoredSkills().catch(() => [] as Skill[]);
    const localSkillById = new Map(localSkills.map((s) => [s.id, s]));
    const remoteSkills = new Map<string, Skill>();
    const remoteBundleFiles = new Map<string, Array<{ path: string; text: string }>>();
    if (skillDir.values) {
      try {
        for await (const entry of skillDir.values()) {
          if (entry.kind === 'directory') {
            try {
              const bundleDir = (await skillDir.getDirectoryHandle(entry.name, {
                create: false,
              })) as DirHandle;
              const meta = await readJson<Skill>(bundleDir, '.rovai-skill.json');
              let skillRec: Skill | null = meta && typeof meta.id === 'string' ? meta : null;
              try {
                const mdHandle = await bundleDir.getFileHandle('SKILL.md', { create: false });
                const mdText = await (await mdHandle.getFile()).text();
                const parsed = fromSkillMd(mdText);
                const slug = parsed.slug || skillRec?.slug || entry.name;
                skillRec = {
                  ...(skillRec ?? {
                    id: `skill-sync-${safeName(slug)}`,
                    slug,
                    name: parsed.name || slug,
                    description: parsed.description || 'Imported synced skill bundle description from SKILL.md.',
                    icon: 'doc-text',
                    invocation: parsed.invocation || 'both',
                    kind: parsed.kind || 'prompt',
                    instructions: parsed.body,
                    matches: [],
                    excludeMatches: [],
                    siteOnly: false,
                    suggest: true,
                    surfaces: { contextMenu: [], inline: false, omnibox: true, ntp: false },
                    files: [],
                    requires: { mcp: [] },
                    output: { format: 'text', columns: [] },
                    reviewedCapabilities: [],
                    steps: [],
                    args: [],
                    builtin: false,
                    enabled: true,
                    scope: 'user',
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  }),
                  slug,
                  name: parsed.name || skillRec?.name || slug,
                  description: parsed.description ?? skillRec?.description ?? '',
                  invocation: parsed.invocation ?? skillRec?.invocation ?? 'both',
                  instructions: parsed.body || skillRec?.instructions || '',
                };
              } catch {
                /* no SKILL.md — fallback to meta if present */
              }
              if (skillRec) {
                const attached = await readBundleFilesRecursive(bundleDir);
                remoteSkills.set(skillRec.id, skillRec);
                remoteBundleFiles.set(skillRec.id, attached);
              }
            } catch {
              /* skip malformed dir */
            }
          } else if (entry.kind === 'file' && entry.name.endsWith('.json')) {
            try {
              const fh = await skillDir.getFileHandle(entry.name, { create: false });
              const s = JSON.parse(await (await fh.getFile()).text()) as Skill;
              if (s && typeof s.id === 'string' && !remoteSkills.has(s.id)) {
                remoteSkills.set(s.id, s);
              }
            } catch {
              /* skip */
            }
          }
        }
      } catch {
        /* ignore */
      }
    }
    const skillIds = new Set<string>([...localSkillById.keys(), ...remoteSkills.keys()]);
    const skClock = (s: Skill) => s.updatedAt ?? 0;
    for (const id of skillIds) {
      const ls = localSkillById.get(id) || null;
      const rs = remoteSkills.get(id) || null;
      const newest = Math.max(ls ? skClock(ls) : 0, rs ? skClock(rs) : 0);
      const tomb = tombstones[`skill:${id}`] ?? 0;
      if (tomb >= newest && tomb > 0) {
        if (ls) await deleteSkill(id).catch(() => { });
        if (rs) {
          await skillDir.removeEntry?.(safeName(rs.slug)).catch(() => { });
          await skillDir.removeEntry?.(`${safeName(id)}.json`).catch(() => { });
        }
        continue;
      }
      if (rs && !ls) {
        // Feature 021 AC-06: new remote skills never auto-enter IDB `skills`; hold in pendingReview.
        if (await isImportDisabledByPolicy()) continue;
        const bundled = remoteBundleFiles.get(id) ?? [];
        const fileRefs: SkillFileRef[] = [];
        for (const bf of bundled) {
          try {
            const ref = await putSkillFile(`pending:${rs.id}`, bf.path, bf.text);
            fileRefs.push(ref);
          } catch {
            /* skip invalid synced file */
          }
        }
        await queuePendingReview({
          id: rs.id,
          slug: rs.slug,
          name: rs.name,
          skill: {
            ...rs,
            invocation: 'user',
            declaredInvocation: rs.declaredInvocation ?? rs.invocation ?? 'both',
            files: fileRefs.length > 0 ? fileRefs : rs.files ?? [],
            source: { kind: 'sync', importedAt: Date.now() },
          },
          filePaths: fileRefs.map((f) => f.path),
          receivedAt: Date.now(),
        });
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          void Promise.resolve(chrome.runtime.sendMessage({ type: 'skills-changed' })).catch(() => {});
        }
      } else if (rs && ls && skClock(rs) > skClock(ls)) {
        const bundled = remoteBundleFiles.get(id) ?? [];
        const fileRefs: SkillFileRef[] = [];
        for (const bf of bundled) {
          try {
            const ref = await putSkillFile(rs.id, bf.path, bf.text);
            fileRefs.push(ref);
          } catch {
            /* skip invalid synced file */
          }
        }
        await importSkill({
          ...rs,
          files: fileRefs.length > 0 ? fileRefs : rs.files ?? [],
        }).catch(() => { });
      }
      if (ls && (!rs || skClock(ls) >= skClock(rs))) {
        const files = await listSkillFiles(ls.id).catch(() => [] as SkillFileRecord[]);
        await writeBundleDir(skillDir, ls, files).catch(() => { });
      }
    }

    // --- memories (single small file) ---
    const localMems = await idbGetAll<Memory>(STORES.memories).catch(() => []);
    const remoteMems = (await readJson<{ memories?: Memory[] }>(dir, 'memories.json'))?.memories ?? [];
    const mergedMems = mergeBy(localMems, remoteMems, (m) => m.id, memClock);
    const localMemById = new Map(localMems.map((m) => [m.id, m]));
    for (const m of mergedMems) {
      const lm = localMemById.get(m.id);
      if (!lm || memClock(m) > memClock(lm)) await idbPut(STORES.memories, m).catch(() => { });
    }
    await writeJson(dir, 'memories.json', { updatedAt: Date.now(), memories: mergedMems });

    // --- settings (newest side wins wholesale) ---
    const local = await getSettings();
    const remoteSettings = await readJson<Settings>(dir, 'settings.json');
    let mergedSettings: Settings = local;
    if (remoteSettings && (remoteSettings.settingsUpdatedAt ?? 0) > (local.settingsUpdatedAt ?? 0)) {
      mergedSettings = remoteSettings;
      await updateSettings(remoteSettings);
      resetSettingsCache();
    }
    await writeJson(dir, 'settings.json', mergedSettings);

    // --- persist merged tombstones both sides ---
    await writeLocalTombstones(tombstones);
    await writeJson(dir, META_FILE, { updatedAt: Date.now(), tombstones });

    const now = Date.now();
    await updateSettings({ syncLastAt: now });
    return { connected: true, folderName: dir.name, lastSyncAt: now };
  } finally {
    syncing = false;
  }
}

export const syncAll = syncNow;
