import type { Skill } from './schema';

export type CompilePatternResult =
  | { ok: true; re: RegExp }
  | { ok: false; error: string };

const PATTERN_CACHE = new Map<string, CompilePatternResult>();

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function globToRegex(glob: string): string {
  return glob.split('*').map(escapeRegex).join('.*');
}

/**
 * Compiles a Chrome match pattern (`<scheme>://<host><path>` or `<all_urls>`)
 * into a RegExp tested against normalized `protocol//hostname/path+search`.
 */
export function compilePattern(raw: string): CompilePatternResult {
  const pattern = raw.trim();
  if (!pattern) {
    return { ok: false, error: 'Enter a pattern, for example https://example.com/*' };
  }
  const cached = PATTERN_CACHE.get(pattern);
  if (cached) return cached;

  let res: CompilePatternResult;
  if (pattern === '<all_urls>') {
    res = { ok: true, re: /^https?:\/\/[^/]+\/.*$/i };
    PATTERN_CACHE.set(pattern, res);
    return res;
  }

  const schemeIdx = pattern.indexOf('://');
  if (schemeIdx < 0) {
    res = {
      ok: false,
      error: `Add a scheme and path, for example https://${pattern.replace(/\/.*$/, '')}/*`,
    };
    PATTERN_CACHE.set(pattern, res);
    return res;
  }

  const scheme = pattern.slice(0, schemeIdx).toLowerCase();
  if (scheme !== '*' && scheme !== 'http' && scheme !== 'https') {
    res = { ok: false, error: 'Use http://, https://, *://, or <all_urls>.' };
    PATTERN_CACHE.set(pattern, res);
    return res;
  }

  const rest = pattern.slice(schemeIdx + 3);
  const slashIdx = rest.indexOf('/');
  if (slashIdx < 0) {
    res = {
      ok: false,
      error: `Add a path starting with /, for example ${scheme === '*' ? 'https' : scheme}://${rest || 'example.com'}/*`,
    };
    PATTERN_CACHE.set(pattern, res);
    return res;
  }

  const hostRaw = rest.slice(0, slashIdx).toLowerCase();
  const pathRaw = rest.slice(slashIdx);
  if (!hostRaw) {
    res = { ok: false, error: 'Add a host after ://, for example https://example.com/*' };
    PATTERN_CACHE.set(pattern, res);
    return res;
  }

  // Strip optional :port in host pattern if authored, matching hostname cleanly.
  const hostNoPort = hostRaw.replace(/:\d+$/, '');
  let hostRe: string;
  if (hostNoPort === '*') {
    hostRe = '[^/]+';
  } else if (hostNoPort.startsWith('*.')) {
    const base = hostNoPort.slice(2);
    if (!base || base.includes('*')) {
      res = { ok: false, error: 'Host wildcard is only allowed at the start as *.<domain> or *.' };
      PATTERN_CACHE.set(pattern, res);
      return res;
    }
    hostRe = `(?:[^/.]+\\.)*${escapeRegex(base)}`;
  } else if (hostNoPort.includes('*')) {
    res = { ok: false, error: 'Host wildcard is only allowed at the start as *.<domain> or *.' };
    PATTERN_CACHE.set(pattern, res);
    return res;
  } else {
    hostRe = escapeRegex(hostNoPort);
  }

  const schemeRe = scheme === '*' ? 'https?' : escapeRegex(scheme);
  const pathRe = globToRegex(pathRaw);
  res = {
    ok: true,
    re: new RegExp(`^${schemeRe}://${hostRe}${pathRe}$`, 'i'),
  };
  PATTERN_CACHE.set(pattern, res);
  return res;
}

function normalizeHttpUrl(url?: string): { target: string; host: string; origin: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const scheme = u.protocol.slice(0, -1).toLowerCase();
    return {
      target: `${scheme}://${u.hostname.toLowerCase()}${u.pathname}${u.search}`,
      host: u.hostname.toLowerCase(),
      origin: u.origin,
    };
  } catch {
    return null;
  }
}

export function hostOfUrl(url?: string): string {
  return normalizeHttpUrl(url)?.host ?? '';
}

export function matchesUrl(
  skill: Pick<Skill, 'matches' | 'excludeMatches'>,
  url?: string,
): { match: boolean; by?: string; excludedBy?: string } {
  const norm = normalizeHttpUrl(url);
  if (!norm) return { match: false };

  for (const pat of skill.excludeMatches ?? []) {
    const compiled = compilePattern(pat);
    if (compiled.ok && compiled.re.test(norm.target)) {
      return { match: false, excludedBy: pat };
    }
  }

  for (const pat of skill.matches ?? []) {
    const compiled = compilePattern(pat);
    if (compiled.ok && compiled.re.test(norm.target)) {
      return { match: true, by: pat };
    }
  }

  return { match: false };
}

export function isHiddenOffSite(
  skill: Pick<Skill, 'matches' | 'excludeMatches' | 'siteOnly'>,
  url?: string,
): boolean {
  if (!skill.siteOnly || !(skill.matches?.length)) return false;
  return !matchesUrl(skill, url).match;
}

export function siteRank(
  skill: Pick<Skill, 'matches' | 'excludeMatches'>,
  url?: string,
): number {
  return matchesUrl(skill, url).match ? 1 : 0;
}

export function siteSkills(
  skills: Skill[],
  url?: string,
): { here: Skill[]; others: Skill[] } {
  const here: Skill[] = [];
  const others: Skill[] = [];
  for (const s of skills) {
    if (!s.enabled) continue;
    if (matchesUrl(s, url).match) {
      here.push(s);
    } else if (!isHiddenOffSite(s, url)) {
      others.push(s);
    }
  }
  return { here, others };
}
