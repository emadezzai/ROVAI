import { getSkill, listSkills } from '../../shared/skills/registry';
import { recordSkillRecent } from '../../shared/skills/catalog';
import { promoteTrustedSkillOnManualRun } from '../../shared/skills/install';
import { isHiddenOffSite, siteRank } from '../../shared/skills/match';
import { xmlEscape } from '../../shared/skills/surfaces';
import type { Skill } from '../../shared/skills/schema';
import { openSidePanelForTab } from '../sidepanel';
import { broadcast } from '../state';
import { notifyTaskDone } from '../notify';
import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('skills/launch');

export type LaunchCtx =
  | { kind: 'selection'; text: string }
  | { kind: 'link'; url: string }
  | { kind: 'image'; url: string }
  | { kind: 'page' };

export type LaunchResult =
  | { ok: true; opened?: boolean; forwardedToSidecar?: boolean }
  | { ok: false; code: 'restricted-page' | 'skill-not-found' | 'skill-disabled' };

const RESTRICTED_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'devtools://',
  'edge://',
  'about:',
  'view-source:',
  'https://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
];

export function isRestrictedUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  const ntpUrl =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('src/ntp/').toLowerCase()
      : '';
  if (ntpUrl && lower.startsWith(ntpUrl)) return false;
  if (lower.startsWith('chrome-extension://') && lower.includes('/src/ntp/')) return false;
  return RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function buildLaunchPrompt(skill: Skill, ctx: LaunchCtx, explicitPrompt?: string): string {
  const custom = explicitPrompt?.trim();
  if (custom) return custom;
  switch (ctx.kind) {
    case 'selection':
      return ctx.text.trim() || `Run ${skill.name}`;
    case 'link':
      return `Inspect this link URL (${ctx.url}) using browser_get_url_content and apply ${skill.name}.`;
    case 'image':
      return `Analyze the attached image from ${ctx.url} and apply ${skill.name}.`;
    case 'page':
      return `Run ${skill.name} on the current page.`;
  }
}

export async function launchSkill(input: {
  skillId: string;
  tabId?: number;
  ctx: LaunchCtx;
  prompt?: string;
  trigger?: 'menu' | 'omnibox' | 'inline' | 'ntp' | 'shortcut' | 'surface';
  skipOpenPanel?: boolean;
}): Promise<LaunchResult> {
  let targetTab: chrome.tabs.Tab | undefined;
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    if (input.tabId != null && chrome.tabs.get) {
      targetTab = await chrome.tabs.get(input.tabId).catch(() => undefined);
    } else if (chrome.tabs.query) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
      targetTab = active;
    }
  }

  const resolvedTabId = targetTab?.id ?? input.tabId;
  if (targetTab?.url && isRestrictedUrl(targetTab.url)) {
    notifyTaskDone({
      taskId: `restricted-${Date.now()}`,
      title: "Can't run here",
      body: 'Skills cannot run on browser internal pages or the Web Store.',
      ok: false,
    });
    log.info(`Blocked restricted launch on ${targetTab.url}`);
    return { ok: false, code: 'restricted-page' };
  }

  const skill = await getSkill(input.skillId);
  if (!skill) {
    return { ok: false, code: 'skill-not-found' };
  }
  if (!skill.enabled) {
    return { ok: false, code: 'skill-disabled' };
  }

  const opening =
    !input.skipOpenPanel && resolvedTabId != null
      ? openSidePanelForTab(resolvedTabId)
      : Promise.resolve(false);

  const ts = Date.now();
  const payload: Record<string, unknown> = {
    ts,
    skillId: skill.id,
    tabId: resolvedTabId,
    url: targetTab?.url,
    title: targetTab?.title,
    prompt: buildLaunchPrompt(skill, input.ctx, input.prompt),
    launchTrigger: input.trigger ?? 'surface',
  };

  if (input.ctx.kind === 'selection') {
    payload.selection = {
      text: input.ctx.text,
      url: targetTab?.url ?? '',
      title: targetTab?.title ?? '',
      timestamp: ts,
    };
  } else if (input.ctx.kind === 'image') {
    payload.attachments = [{ url: input.ctx.url }];
  }

  void recordSkillRecent(skill.slug);
  void promoteTrustedSkillOnManualRun(skill.id);

  const msg = { type: 'QUICK_ASK', payload };
  const sentPorts = broadcast('sidecar', msg);
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const p = chrome.runtime.sendMessage(msg);
      if (p && typeof (p as Promise<unknown>).catch === 'function') {
        (p as Promise<unknown>).catch(() => {});
      }
    } catch {
      /* no direct runtime listener */
    }
  }
  if (sentPorts === 0 && typeof chrome !== 'undefined' && chrome.storage?.session?.set) {
    await chrome.storage.session.set({ pendingQuickAsk: payload }).catch(() => {});
  }
  const opened = await opening.catch(() => false);

  return { ok: true, opened, forwardedToSidecar: sentPorts > 0 };
}

export function suggestOmniboxSkills(
  rawText: string,
  skills: Skill[],
  url?: string,
): chrome.omnibox.SuggestResult[] {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('/')) return [];
  const query = trimmed.slice(1).split(/\s+/)[0]?.toLowerCase() ?? '';
  const eligible = skills.filter(
    (s) =>
      s.enabled &&
      s.invocation !== 'agent' &&
      s.surfaces?.omnibox !== false &&
      !isHiddenOffSite(s, url),
  );
  const scored = eligible
    .map((s) => {
      const slug = s.slug.toLowerCase();
      const name = s.name.toLowerCase();
      let score = !query ? 10 : -1;
      if (query) {
        if (slug === query) score = 100;
        else if (slug.startsWith(query)) score = 80;
        else if (name.startsWith(query)) score = 60;
        else if (slug.includes(query)) score = 40;
        else if (name.includes(query) || s.description.toLowerCase().includes(query)) score = 20;
      }
      if (score >= 0 && siteRank(s, url) > 0) score += 10;
      return { s, score };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.s);

  return scored.map((s) => ({
    content: `/${s.slug}`,
    description: `<match>/${xmlEscape(s.slug)}</match> — ${xmlEscape(s.name)}${
      s.description ? ` — <dim>${xmlEscape(s.description.slice(0, 80))}</dim>` : ''
    }`,
  }));
}

export function parseOmniboxCommand(
  rawText: string,
  skills: Skill[],
): { skill: Skill; rest: string } | null {
  const m = rawText.trim().match(/^\/([a-z0-9-]+)(?:\s+(.*))?$/i);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  const rest = (m[2] || '').trim();
  const skill = skills.find(
    (s) =>
      s.enabled &&
      s.invocation !== 'agent' &&
      s.surfaces?.omnibox !== false &&
      s.slug.toLowerCase() === slug,
  );
  return skill ? { skill, rest } : null;
}

export async function runSkillSlotCommand(
  command: string,
  tab?: chrome.tabs.Tab,
): Promise<LaunchResult | null> {
  const m = command.match(/^skill-slot-([123])$/);
  if (!m) return null;
  const slot = Number(m[1]) as 1 | 2 | 3;
  const all = await listSkills();
  const skill = all.find(
    (s) => s.enabled && s.invocation !== 'agent' && s.surfaces?.slot === slot,
  );
  if (!skill) {
    notifyTaskDone({
      taskId: `slot-empty-${slot}`,
      title: `Shortcut slot ${slot} is empty`,
      body: 'Assign a skill to this slot in ROVAI Settings → Skills.',
      ok: false,
    });
    return { ok: false, code: 'skill-not-found' };
  }
  return launchSkill({
    skillId: skill.id,
    tabId: tab?.id,
    ctx: { kind: 'page' },
  });
}
