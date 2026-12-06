import { capabilities, type Capability } from './capabilities';
import { capabilityDelta, lineDiff, type DiffLine } from './diff';
import { toSkillMd } from './frontmatter';
import { isZipBuffer, PACKAGE_MAX_FILES, parsePackage, SkillImportError, type SkillPackage } from './package';
import type { Skill } from './schema';

const UPDATE_CHECK_INTERVAL_MS = 86_400_000; // 24 hours

function validatePackageUrl(rawUrl: string): URL {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    throw new SkillImportError('Invalid package URL.');
  }
  const isLoopback = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && isLoopback)) {
    throw new SkillImportError('Only HTTPS skill URLs are allowed.');
  }
  return u;
}

async function fetchOmit(url: string): Promise<Response> {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) {
    throw new SkillImportError(`Failed to fetch ${url} (HTTP ${res.status})`);
  }
  return res;
}

async function collectGitHubTree(
  owner: string,
  repo: string,
  ref: string,
  treePath: string,
  out: Array<{ path: string; bytes: Uint8Array }>,
  basePrefix: string,
): Promise<void> {
  if (out.length > PACKAGE_MAX_FILES) {
    throw new SkillImportError(`Remote skill folder exceeds ${PACKAGE_MAX_FILES} files.`);
  }
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${treePath}?ref=${encodeURIComponent(ref)}`;
  const items = (await (await fetchOmit(apiUrl)).json()) as Array<{
    type: string;
    name: string;
    path: string;
    download_url?: string;
  }>;
  if (!Array.isArray(items)) {
    throw new SkillImportError('GitHub tree URL did not return a directory listing.');
  }
  for (const item of items) {
    if (out.length >= PACKAGE_MAX_FILES) {
      throw new SkillImportError(`Remote skill folder exceeds ${PACKAGE_MAX_FILES} files.`);
    }
    if (item.type === 'dir') {
      await collectGitHubTree(owner, repo, ref, item.path, out, basePrefix);
    } else if (item.type === 'file' && item.download_url) {
      const fileRes = await fetchOmit(item.download_url);
      const bytes = new Uint8Array(await fileRes.arrayBuffer());
      const rel = basePrefix && item.path.startsWith(`${basePrefix}/`)
        ? item.path.slice(basePrefix.length + 1)
        : item.name;
      out.push({ path: rel, bytes });
    }
  }
}

export async function fetchPackage(rawUrl: string): Promise<SkillPackage[]> {
  const u = validatePackageUrl(rawUrl);

  // GitHub folder tree URL: https://github.com/<o>/<r>/tree/<ref>/<path>
  if (u.hostname === 'github.com') {
    const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length >= 5 && parts[2] === 'tree') {
      const [owner, repo, , ref, ...rest] = parts;
      const subPath = rest.join('/');
      let commit: string | undefined;
      try {
        const cRes = await fetchOmit(
          `https://api.github.com/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`,
        );
        const cData = (await cRes.json()) as { sha?: string };
        commit = cData.sha;
      } catch {
        commit = undefined;
      }
      const files: Array<{ path: string; bytes: Uint8Array }> = [];
      await collectGitHubTree(owner, repo, ref, subPath, files, subPath);
      return parsePackage(files, {
        kind: 'url',
        url: u.toString(),
        commit,
        importedAt: Date.now(),
      });
    }
  }

  // Raw file or .zip archive (or local E2E folder manifest JSON)
  const res = await fetchOmit(u.toString());
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const buf = new Uint8Array(await res.arrayBuffer());

  if (u.pathname.endsWith('.zip') || ct.includes('zip') || isZipBuffer(buf)) {
    return parsePackage(buf, {
      kind: 'url',
      url: u.toString(),
      importedAt: Date.now(),
    });
  }

  const text = new TextDecoder().decode(buf);
  return parsePackage(text, {
    kind: 'url',
    url: u.toString(),
    importedAt: Date.now(),
  });
}

export async function isImportDisabledByPolicy(): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.storage?.managed?.get) return false;
  try {
    const res = await chrome.storage.managed.get('skills.importDisabled');
    return res?.['skills.importDisabled'] === true;
  } catch {
    return false;
  }
}

export interface PendingUpdate {
  existing: Skill;
  nextPackage: SkillPackage;
  diff: DiffLine[];
  newCapabilities: Capability[];
}

export async function checkUpdates(
  skills: Skill[],
  opts: { force?: boolean; saveCheckTimestamp?: (skill: Skill) => Promise<void> } = {},
): Promise<PendingUpdate[]> {
  const now = Date.now();
  const updates: PendingUpdate[] = [];
  for (const s of skills) {
    if (!s.source || s.source.kind !== 'url' || !s.source.url) continue;
    if (!opts.force && s.source.lastCheckedAt && now - s.source.lastCheckedAt < UPDATE_CHECK_INTERVAL_MS) {
      continue;
    }
    try {
      const pkgs = await fetchPackage(s.source.url);
      const nextPkg = pkgs[0];
      await opts.saveCheckTimestamp?.({
        ...s,
        source: { ...s.source, lastCheckedAt: now },
      });
      if (!nextPkg) continue;

      const commitChanged = Boolean(nextPkg.source.commit && nextPkg.source.commit !== s.source.commit);
      const oldMd = toSkillMd({ ...s, invocation: s.declaredInvocation ?? s.invocation });
      const newMd = toSkillMd(nextPkg.skill);
      const bodyChanged = oldMd !== newMd || JSON.stringify(s.requires) !== JSON.stringify(nextPkg.skill.requires);
      if (!commitChanged && !bodyChanged) continue;

      const delta = capabilityDelta(s.reviewedCapabilities ?? [], capabilities(nextPkg));
      updates.push({
        existing: s,
        nextPackage: nextPkg,
        diff: lineDiff(oldMd, newMd),
        newCapabilities: delta,
      });
    } catch {
      // ignore transient offline errors during update check
    }
  }
  return updates;
}
