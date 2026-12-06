// Right-click "ROVAI" parent menu and dynamic skill launch entries.

import { broadcast } from './state';
import { openSidePanelForTab } from './sidepanel';
import { createScopedLogger } from '../shared/logger';
import { BUILTIN_SKILLS } from '../shared/skills/builtins';
import { listSkills, type Skill } from '../shared/skills/registry';
import type { SkillSurfaceContext } from '../shared/skills/schema';
import { launchSkill, type LaunchCtx } from './skills/launch';

const log = createScopedLogger('context-menu');

export const MENU_PARENT_ID = 'rovai';
export const MENU_SELECTION_ID = 'cc-ask-selection';
export const MENU_PAGE_ID = 'cc-ask-page';
export const MENU_SEPARATOR_ID = 'skill-sep';
export const MENU_MANAGE_ID = 'skill-manage';

export interface ContextMenuDef {
  id: string;
  parentId?: string;
  type?: 'normal' | 'separator';
  title?: string;
  contexts: string[];
}

export function contextMenuDefs(): ContextMenuDef[] {
  return [
    { id: MENU_SELECTION_ID, parentId: MENU_PARENT_ID, title: 'Ask ROVAI about "%s"', contexts: ['selection'] },
    { id: MENU_PAGE_ID, parentId: MENU_PARENT_ID, title: 'Ask ROVAI about this page', contexts: ['page'] },
  ];
}

export function surfaceMenus(skills: Skill[]): ContextMenuDef[] {
  const items: ContextMenuDef[] = [
    {
      id: MENU_PARENT_ID,
      title: 'ROVAI',
      contexts: ['selection', 'link', 'image', 'page'],
    },
    ...contextMenuDefs(),
  ];

  for (const s of skills) {
    if (!s.enabled || s.invocation === 'agent') continue;
    const ctxs = s.surfaces?.contextMenu ?? [];
    for (const ctx of ctxs) {
      items.push({
        id: `skill:${s.id}:${ctx}`,
        parentId: MENU_PARENT_ID,
        title: s.name,
        contexts: [ctx],
      });
    }
  }

  items.push({
    id: MENU_SEPARATOR_ID,
    parentId: MENU_PARENT_ID,
    type: 'separator',
    contexts: ['selection', 'link', 'image', 'page'],
  });
  items.push({
    id: MENU_MANAGE_ID,
    parentId: MENU_PARENT_ID,
    title: 'Manage skills…',
    contexts: ['selection', 'link', 'image', 'page'],
  });

  return items;
}

export function registerContextMenus(skills: Skill[] = BUILTIN_SKILLS): void {
  if (typeof chrome === 'undefined' || !chrome.contextMenus) return;
  const defs = surfaceMenus(skills);
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    for (const def of defs) {
      const props: chrome.contextMenus.CreateProperties = {
        id: def.id,
        contexts: def.contexts as [`${chrome.contextMenus.ContextType}`, ...`${chrome.contextMenus.ContextType}`[]],
      };
      if (def.parentId) props.parentId = def.parentId;
      if (def.type) props.type = def.type;
      if (def.title) props.title = def.title;
      chrome.contextMenus.create(props);
    }
  });
}

let rebuildTimer: ReturnType<typeof setTimeout> | null = null;

export async function rebuildContextMenus(): Promise<void> {
  const skills = await listSkills().catch(() => BUILTIN_SKILLS);
  registerContextMenus(skills);
}

export function scheduleMenuRebuild(delayMs = 500): void {
  if (rebuildTimer) clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    void rebuildContextMenus();
  }, delayMs);
}

function buildLaunchCtx(ctxType: SkillSurfaceContext, info: chrome.contextMenus.OnClickData): LaunchCtx {
  if (ctxType === 'selection' && info.selectionText?.trim()) {
    return { kind: 'selection', text: info.selectionText.trim() };
  }
  if (ctxType === 'link' && info.linkUrl) {
    return { kind: 'link', url: info.linkUrl };
  }
  if (ctxType === 'image' && info.srcUrl) {
    return { kind: 'image', url: info.srcUrl };
  }
  return { kind: 'page' };
}

export function initContextMenus(): void {
  registerContextMenus(BUILTIN_SKILLS);
  void rebuildContextMenus();

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg: { type?: string }) => {
      if (msg?.type === 'SKILLS_CHANGED') {
        scheduleMenuRebuild();
      }
    });
  }

  if (typeof chrome === 'undefined' || !chrome.contextMenus?.onClicked) return;
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    const itemId = String(info.menuItemId || '');
    if (itemId === MENU_MANAGE_ID) {
      if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
        void chrome.tabs.create({ url: `${chrome.runtime.getURL('src/options/options.html')}#skills` });
      } else {
        chrome.runtime?.openOptionsPage?.();
      }
      return;
    }

    const tabId = tab?.id;
    if (tabId == null) return;

    if (itemId.startsWith('skill:')) {
      const rest = itemId.slice('skill:'.length);
      const lastColon = rest.lastIndexOf(':');
      if (lastColon > 0) {
        const skillId = rest.slice(0, lastColon);
        const ctxKind = rest.slice(lastColon + 1) as SkillSurfaceContext;
        void launchSkill({ skillId, tabId, ctx: buildLaunchCtx(ctxKind, info) });
        log.info(`Skill menu ${itemId} on tab ${tabId}`);
        return;
      }
    }

    const selection = info.selectionText?.trim() || undefined;
    const prompt =
      itemId === MENU_SELECTION_ID && selection
        ? `Explain this:\n\n"${selection}"`
        : 'Summarize this page in short bullet points.';

    void openSidePanelForTab(tabId);

    setTimeout(() => {
      broadcast('sidecar', {
        type: 'CONTEXT_ASK',
        payload: {
          tabId,
          prompt,
          selection: selection
            ? { text: selection, url: info.pageUrl ?? tab?.url ?? '', timestamp: Date.now() }
            : undefined,
        },
      });
    }, 300);

    log.info(`Context menu ${itemId} on tab ${tabId}`);
  });
}
