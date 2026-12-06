import { createScopedLogger } from '../../shared/logger';
import { broadcast as stateBroadcast, state } from '../state';
import { updateStatus as overlayUpdateStatus } from '../handlers/overlay';
import { taskTabTracker } from '../agent/task-tabs';

const baseLogger = createScopedLogger('tools');

export interface ToolContextOptions {
  taskId?: string;
  sidecarTabId?: number | null;
  activeTabId?: number | null;
  sender?: chrome.runtime.MessageSender;
  // NTP background mode (emad 002): the ask came from our New Tab chat page.
  // Tools must work on tracked background tabs and never touch protectedTabId.
  backgroundFromNtp?: boolean;
  protectedTabId?: number;
}

export interface ToolContext {
  taskId?: string;
  sidecarTabId?: number | null;
  activeTabId?: number | null;
  sender?: chrome.runtime.MessageSender;
  backgroundFromNtp?: boolean;
  protectedTabId?: number;
  resolveTabId: (args?: { tabId?: number }) => Promise<number | undefined>;
  broadcast: (msg: unknown) => number;
  updateStatus: (status: string) => Promise<unknown>;
  log: (level: 'info' | 'warn' | 'error' | 'debug', message: string, meta?: unknown) => void;
}

export const PROTECTED_NTP_TAB_ERROR =
  'That tab is the New Tab chat page and is protected — call the tool without a tabId to use the background work tab.';
export const NO_BACKGROUND_TAB_ERROR =
  'No background work tab yet — call navigate or open_page first to open one.';

/** Pick the right error when resolveTabId came back empty. */
export function noTabError(ctx: ToolContext, explicitTabId: unknown, fallback: string): string {
  if (typeof explicitTabId === 'number' && explicitTabId === ctx.protectedTabId) {
    return PROTECTED_NTP_TAB_ERROR;
  }
  return ctx.backgroundFromNtp ? NO_BACKGROUND_TAB_ERROR : fallback;
}

export function createToolContext(opts: ToolContextOptions = {}): ToolContext {
  const taskId = opts.taskId || state.currentTaskId || `task-${Date.now()}`;
  const sidecarTabId = opts.sidecarTabId ?? state.sidecarTabId;
  const backgroundFromNtp = opts.backgroundFromNtp === true;
  const protectedTabId = opts.protectedTabId;

  const resolveTabId = async (args?: { tabId?: number }): Promise<number | undefined> => {
    const explicit = args?.tabId;
    if (typeof explicit === 'number') {
      return explicit === protectedTabId ? undefined : explicit;
    }
    if (backgroundFromNtp) {
      const tracked = taskTabTracker.getTabs(taskId);
      return tracked.length ? tracked[tracked.length - 1] : undefined;
    }
    if (opts.activeTabId != null) return opts.activeTabId;
    if (opts.sender?.tab?.id != null) return opts.sender.tab.id;
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs[0]?.id != null) return tabs[0].id;
      const anyTabs = await chrome.tabs.query({ active: true });
      if (anyTabs[0]?.id != null) return anyTabs[0].id;
    }
    return undefined;
  };

  const ctx: ToolContext = {
    taskId,
    sidecarTabId,
    activeTabId: opts.activeTabId,
    sender: opts.sender,
    backgroundFromNtp,
    protectedTabId,
    resolveTabId,
    broadcast: (msg: unknown) => {
      let sent = 0;
      sent += stateBroadcast('sidecar', msg);
      sent += stateBroadcast('overlay', msg);
      return sent;
    },
    updateStatus: async (status: string) => {
      const targetTab = await resolveTabId();
      if (targetTab == null) return { ok: false, skipped: true };
      return overlayUpdateStatus(targetTab, status);
    },
    log: (level: 'info' | 'warn' | 'error' | 'debug', message: string, meta?: unknown) => {
      baseLogger[level](`[${taskId}] ${message}`, meta);
    },
  };
  return ctx;
}
