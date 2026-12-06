// Resume interrupted agent tasks after a service-worker restart.
//
// AgentTask checkpoints into chrome.storage.session every step (checkpoint.ts).
// When Chrome kills and revives the SW, module state is gone but the
// checkpoints survive. On boot we enumerate them and resume each task.

import { AgentTask } from './loop';
import { removeCheckpoint } from './checkpoint';
import type { CheckpointData } from './types';
import { addAgentInstance } from '../state';
import { getLLMConfig } from '../llm/config';
import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('agent/resume');

// Checkpoints older than this are abandoned rather than resumed — the tabs and
// page state they reference are almost certainly gone.
const STALE_MS = 24 * 60 * 60 * 1000;

async function listCheckpoints(): Promise<CheckpointData[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return [];
  const all = await chrome.storage.session.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith('checkpoint:'))
    .map(([, v]) => v as CheckpointData)
    .filter((c) => c && typeof c.taskId === 'string');
}

export async function resumeInterruptedTasks(): Promise<number> {
  let checkpoints: CheckpointData[];
  try {
    checkpoints = await listCheckpoints();
  } catch (err) {
    log.warn('Failed to list checkpoints:', err);
    return 0;
  }
  if (checkpoints.length === 0) return 0;

  const configured = (await getLLMConfig().catch(() => null))?.configured === true;
  let resumed = 0;

  for (const cp of checkpoints) {
    const stale = Date.now() - (cp.savedAt ?? 0) > STALE_MS;
    const terminal = cp.status === 'done' || cp.status === 'error' || cp.status === 'stopped';
    if (stale || terminal || !configured) {
      await removeCheckpoint(cp.taskId).catch(() => {});
      continue;
    }
    try {
      const task = await AgentTask.restore(cp.taskId, { slot: 'agent' });
      if (!task) continue;
      addAgentInstance(task.taskId, task);
      task.start().catch((err) => {
        log.error(`Resumed task ${task.taskId} failed:`, err);
      });
      resumed++;
      log.info(`Resumed task ${task.taskId} at step ${task.currentStep}`);
    } catch (err) {
      log.error(`Failed to resume task ${cp.taskId}:`, err);
      await removeCheckpoint(cp.taskId).catch(() => {});
    }
  }
  return resumed;
}
