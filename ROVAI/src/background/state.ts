// State manager for the service worker.
// Holds: active tasks, sidecar tab id, current task id, registered ports.
//
// Lives in module scope — the SW is a single global instance, so module state
// is the right primitive here. State is non-persistent; the SW can be killed by
// the browser at any time and is restarted on demand.

import type { Port } from './ports';
import { acquire as acquireKeepalive, release as releaseKeepalive } from './agent/keepalive';

export interface TaskRecord {
  taskId: string;
  status: 'pending' | 'running' | 'paused' | 'complete' | 'failed';
  startedAt: number;
  query?: string;
  source?: string;
  meta?: Record<string, unknown>;
}

export interface ActiveOverlayRecord {
  tabId: number;
  isPaused: boolean;
  simpleMode?: boolean;
  status?: string;
  viewTabId?: number;
  /** Original pinned state — restored when the overlay stops. */
  wasPinned?: boolean;
  createdAt: number;
}

export interface AgentTaskLike {
  taskId: string;
  status: string;
  currentStep: number;
  maxSteps: number;
  activeTabId?: number | null;
  sidecarTabId?: number | null;
  start: () => Promise<unknown>;
  pause: () => void;
  resume: () => void;
  abort: (reason?: string) => void;
  getActiveSkill?: () => { slug: string; name: string } | null;
  history?: { getTokenEstimate: () => number };
  traces?: unknown[];
}

export interface RuntimeState {
  activeTasks: Map<string, TaskRecord>;
  sidecarTabId: number | null;
  currentTaskId: string | null;
  ports: Map<string, Set<Port>>;
  activeOverlays: Map<number, ActiveOverlayRecord>;
  agentInstances: Map<string, AgentTaskLike>;
}

export const state: RuntimeState = {
  activeTasks: new Map(),
  sidecarTabId: null,
  currentTaskId: null,
  ports: new Map(),
  activeOverlays: new Map(),
  agentInstances: new Map(),
};

export function addAgentInstance(taskId: string, instance: AgentTaskLike): void {
  state.agentInstances.set(taskId, instance);
  state.currentTaskId = taskId;
  acquireKeepalive(`agent:${taskId}`);
}

export function getAgentInstance(taskId: string): AgentTaskLike | undefined {
  return state.agentInstances.get(taskId);
}

export function removeAgentInstance(taskId: string): void {
  state.agentInstances.delete(taskId);
  releaseKeepalive(`agent:${taskId}`);
}

export function listAgentInstances(): AgentTaskLike[] {
  return Array.from(state.agentInstances.values());
}

export function addTask(taskId: string, task: TaskRecord): void {
  state.activeTasks.set(taskId, task);
  state.currentTaskId = taskId;
}

export function getTask(taskId: string): TaskRecord | undefined {
  return state.activeTasks.get(taskId);
}

export function removeTask(taskId: string): void {
  state.activeTasks.delete(taskId);
  if (state.currentTaskId === taskId) state.currentTaskId = null;
}

export function listTasks(): TaskRecord[] {
  return Array.from(state.activeTasks.values());
}

export function setSidecar(tabId: number | null): void {
  state.sidecarTabId = tabId;
}

export function getSidecar(): number | null {
  return state.sidecarTabId;
}

export function addOverlay(tabId: number, record: ActiveOverlayRecord): void {
  state.activeOverlays.set(tabId, record);
}

export function getOverlay(tabId: number): ActiveOverlayRecord | undefined {
  return state.activeOverlays.get(tabId);
}

export function removeOverlay(tabId: number): void {
  state.activeOverlays.delete(tabId);
}

export function listOverlays(): ActiveOverlayRecord[] {
  return Array.from(state.activeOverlays.values());
}

export function registerPort(name: string, port: Port): void {
  if (!state.ports.has(name)) state.ports.set(name, new Set());
  state.ports.get(name)!.add(port);
}

export function unregisterPort(name: string, port: Port): void {
  state.ports.get(name)?.delete(port);
}

export function broadcast(
  name: string,
  msg: unknown,
  opts: { fallbackToRuntime?: boolean } = {},
): number {
  const { fallbackToRuntime = true } = opts;
  const set = state.ports.get(name);
  let sent = 0;
  if (set) {
    for (const port of set) {
      try {
        port.postMessage(msg);
        sent++;
      } catch {
        set.delete(port);
      }
    }
  }

  // Fallback to runtime.sendMessage only when no long-lived port is connected
  // and caller allows fallback; otherwise broadcasting to another surface (like
  // 'ntp' when no NTP is open) would duplicate every token into sidecar's runtime listener.
  if (fallbackToRuntime && sent === 0 && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage(msg).catch(() => {});
    } catch {
      // ignore
    }
  }

  return sent;
}

export function sendToTab(tabId: number | null | undefined, msg: unknown): Promise<void> {
  if (typeof tabId !== 'number') return Promise.resolve();
  if (typeof chrome === 'undefined' || !chrome.tabs?.sendMessage) return Promise.resolve();
  return chrome.tabs.sendMessage(tabId, msg).catch(() => {
    /* tab may not have a content script */
  });
}
