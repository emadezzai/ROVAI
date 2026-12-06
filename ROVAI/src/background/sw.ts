// Service Worker entry — ROVAI.
// Wires up IPC routing, port connections, keyboard commands, and side-panel UX.

import { route } from './ipc-router';
import { attachPortListeners } from './ports';
import { state, setSidecar, listAgentInstances, removeAgentInstance, broadcast } from './state';
import { initTools } from './tools/index';
import { initMcp } from './handlers/mcp';
import { detachTabDebugger } from './capture/debugger';
import { forgetTranscript } from './transcript-store';
import { recoverRuntime } from './recovery';
import { MSG } from '../shared/ipc/types';
import { gateMessage } from '../shared/ipc/trust';
import { SHORTCUTS } from '../shared/shortcuts/registry';
import { handleInstallEvent } from './onboarding/trigger';
import { initSidePanel, openSidePanelForTab } from './sidepanel';
import { resumeInterruptedTasks } from './agent/resume';
import { initContextMenus } from './context-menu';
import { initNotificationClicks } from './notify';
import { restorePendingApprovals } from './skills/approval';
import { restoreInterruptedWorkflows } from './skills/workflow';
import { listSkills } from '../shared/skills/registry';
import {
  launchSkill,
  parseOmniboxCommand,
  runSkillSlotCommand,
  suggestOmniboxSkills,
} from './skills/launch';
import {
  detectMissedSchedules,
  initScheduledTasks,
  migrateScheduledTasks,
} from './scheduled-tasks';
import { initMonitors } from './monitors';
import { initAutophagy } from './autophagy';
import { initTabRadar } from './tab-radar';
import { runMigrations } from '../shared/storage/migrations';
import { migrateApiKeyV2, onLegacyKeyWritten } from './llm/migrate-key';
import './llm/providers/register';
import { migrateProviders } from './llm/providers/migrate';

// Boot-time storage migrations; install handling does not wait for them.
let migrationsOk = true;
const bootMigrations = runMigrations()
  .then(() => migrateApiKeyV2())
  .then(() => migrateProviders())
  .catch((err) => {
    migrationsOk = false;
    console.warn('[sw] migration failed:', String(err));
  });

// A legacy key written after boot (restored profile, old fixture) becomes a provider entry too.
onLegacyKeyWritten(() => {
  void bootMigrations.then(() => migrateProviders()).catch(() => undefined);
});

initTools();
initMcp().catch((err) => console.warn('[sw] initMcp failed:', String(err)));
initSidePanel();
initContextMenus();
initNotificationClicks();
initScheduledTasks();
initMonitors();
initAutophagy();
initTabRadar();
// Resume only after migrations: a legacy key must already be a provider entry when tasks restart.
bootMigrations
  // A failed migration must not make resume delete checkpoints (it would see "no provider").
  .then(() => (migrationsOk ? resumeInterruptedTasks() : 0))
  .then(() => recoverRuntime())
  .then(() => restorePendingApprovals())
  .then(() => restoreInterruptedWorkflows())
  .then(() => migrateScheduledTasks())
  .then(() => detectMissedSchedules())
  .catch((err) => console.warn('[sw] resume/recovery failed:', String(err)));

chrome.runtime.onInstalled.addListener(async (details) => {
  // Install handling must not wait for storage migrations: the onboarding tab
  // should open at the same time as before, not after the migration finishes.
  initSidePanel();
  handleInstallEvent(details).catch((err) => {
    console.warn('[sw] handleInstallEvent failed:', String(err));
  });
});

attachPortListeners();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const gate = gateMessage(msg, sender);
  if (!gate.ok) {
    console.warn('[sw] rejected IPC', {
      type: typeof (msg as { type?: unknown })?.type === 'string' ? (msg as { type: string }).type : 'unknown',
      origin: sender?.url ? new URL(sender.url).origin : 'unknown',
      code: gate.code,
    });
    sendResponse(gate);
    return false;
  }

  if (
    gate.senderClass === 'extension' &&
    (gate.msg.type === MSG.SIDECAR_READY || gate.msg.type === MSG.SIDECAR_OPEN) &&
    sender?.tab?.id != null &&
    state.sidecarTabId !== sender.tab.id
  ) {
    setSidecar(sender.tab.id);
  }
  // route() returns true for async handlers (Chrome keeps the channel open).
  return route(gate.msg, sender, sendResponse);
});

chrome.commands.onCommand.addListener((command, tab) => {
  const shortcut = SHORTCUTS.find((s) => s.id === command);
  const action = shortcut ? shortcut.action : command === 'open-sidecar' ? 'OPEN_SIDECAR' : command;
  const opensPanel = action === 'OPEN_SIDECAR' || action === 'QUICK_ASK';

  // sidePanel.open() only works in the same task as the user gesture, so open
  // from the tab Chrome hands us rather than awaiting tabs.query first.
  if (opensPanel && tab?.id != null) void openSidePanelForTab(tab.id);

  void (async () => {
    try {
      let target = tab;
      if (target?.id == null) {
        [target] = await chrome.tabs.query({ active: true, currentWindow: true });
        // Gesture is gone by now; this at least enables the panel so the next
        // toolbar click shows it.
        if (opensPanel) void openSidePanelForTab(target?.id);
      }

      switch (action) {
        case 'QUICK_ASK':
          if (target?.id != null) {
            broadcast('sidecar', {
              type: 'QUICK_ASK',
              payload: { tabId: target.id, url: target.url, title: target.title },
            });
          }
          break;
        case 'INLINE_ASSISTANT':
          if (target?.id != null) {
            chrome.tabs.sendMessage(target.id, { type: 'TRIGGER_INLINE' }).catch(() => { });
          }
          break;
        case 'TOGGLE_VOICE':
          broadcast('sidecar', { type: 'TOGGLE_VOICE' });
          break;
        case 'summarize-page':
        case 'SUMMARIZE_PAGE':
          if (target?.id != null) {
            void openSidePanelForTab(target.id);
            broadcast('sidecar', {
              type: 'QUICK_ASK',
              payload: {
                tabId: target.id,
                url: target.url,
                title: target.title,
                prompt: 'Summarize this page — key points first, then a short paragraph.',
              },
            });
          }
          break;
        case 'screenshot-region':
        case 'SCREENSHOT_REGION':
          if (target?.id != null) {
            chrome.tabs
              .sendMessage(target.id, { type: 'CAPTURE_PARTIAL_SCREENSHOT' })
              .catch(() => { });
          }
          break;
        case 'new-chat':
        case 'NEW_CHAT':
          if (target?.id != null) void openSidePanelForTab(target.id);
          broadcast('sidecar', { type: 'NEW_CHAT' });
          break;
        case 'read-page':
        case 'READ_PAGE':
          if (target?.id != null) void openSidePanelForTab(target.id);
          broadcast('sidecar', { type: 'READ_PAGE', payload: { tabId: target?.id } });
          break;
        case 'skill-slot-1':
        case 'skill-slot-2':
        case 'skill-slot-3':
          await runSkillSlotCommand(action, target);
          break;
      }
    } catch (err) {
      console.warn(`[sw] command ${command} failed:`, String(err));
    }
  })();
});

// Not async, and openSidePanelForTab awaits nothing before sidePanel.open():
// any await here would drop the user gesture and the panel would not open.
chrome.action.onClicked.addListener((tab) => {
  void openSidePanelForTab(tab?.id);
});

// Tab lifecycle listeners: clean up running tasks and inform sidecar
if (typeof chrome !== 'undefined' && chrome.tabs?.onRemoved) {
  chrome.tabs.onRemoved.addListener((closedTabId) => {
    detachTabDebugger(closedTabId).catch(() => { });
    forgetTranscript(closedTabId);
    if (closedTabId === state.sidecarTabId) {
      state.sidecarTabId = null;
      broadcast('sidecar', { type: 'SIDECAR_CLOSED' });
    }
    for (const task of listAgentInstances()) {
      if (task.activeTabId === closedTabId || task.sidecarTabId === closedTabId) {
        task.abort('tab_closed');
        removeAgentInstance(task.taskId);
      }
    }
  });
}

// The side panel is a view onto the current tab — tell it whenever the active
// tab changes so it can swap to that tab's conversation.
async function announceActiveTab(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.url && tab.url.startsWith('chrome-extension://')) return;
    broadcast('sidecar', {
      type: MSG.ACTIVE_TAB_CHANGED,
      payload: { tabId, url: tab.url, title: tab.title },
    });
  } catch {
    /* tab gone */
  }
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    announceActiveTab(tabId);
  });
}

if (typeof chrome !== 'undefined' && chrome.windows?.onFocusChanged) {
  chrome.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) return;
    try {
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      if (tab?.id != null) announceActiveTab(tab.id);
    } catch {
      /* ignore */
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.status === 'complete') {
      broadcast('sidecar', {
        type: 'TAB_UPDATED',
        payload: { tabId, url: tab.url, title: tab.title },
      });
    }
  });
}

// Omnibox keyword "rovai" — typed `/slug` suggests skills, input launches skill or sidecar prompt.
if (typeof chrome !== 'undefined' && chrome.omnibox?.onInputChanged) {
  chrome.omnibox.onInputChanged.addListener((text, suggest) => {
    void (async () => {
      try {
        const [skills, tabs] = await Promise.all([
          listSkills().catch(() => []),
          chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []),
        ]);
        const suggestions = suggestOmniboxSkills(text, skills, tabs[0]?.url);
        suggest(suggestions);
      } catch {
        suggest([]);
      }
    })();
  });
}

if (typeof chrome !== 'undefined' && chrome.omnibox?.onInputEntered) {
  chrome.omnibox.onInputEntered.addListener((text, disposition) => {
    const query = text.trim();
    if (!query) return;

    void (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const skills = await listSkills().catch(() => []);
        const cmd = parseOmniboxCommand(query, skills);
        if (cmd) {
          await launchSkill({
            skillId: cmd.skill.id,
            tabId: tab?.id,
            ctx: { kind: 'page' },
            prompt: cmd.rest || undefined,
          });
        } else if (tab?.id != null) {
          void openSidePanelForTab(tab.id);
          broadcast('sidecar', {
            type: 'QUICK_ASK',
            payload: { tabId: tab.id, url: tab.url, title: tab.title, prompt: query },
          });
        }
        void disposition; // query is handled in the sidecar; nothing navigates
      } catch (err) {
        console.warn('[sw] omnibox failed:', String(err));
      }
    })();
  });

  chrome.omnibox.onInputStarted?.addListener(() => {
    chrome.omnibox.setDefaultSuggestion?.({
      description: 'Ask ROVAI or type /slug to run a skill',
    });
  });
}

// SW may be killed and restarted; log every wake for debugging.
console.log('[sw] service worker loaded');


