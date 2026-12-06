import type { CheckpointData } from './types';
import { createScopedLogger } from '../../shared/logger';

export type { CheckpointData };

const log = createScopedLogger('agent/checkpoint');

// In-memory fallback for environments where chrome.storage.session is unavailable
const memoryCheckpointStore = new Map<string, CheckpointData>();

function getStorageKey(taskId: string): string {
  return `checkpoint:${taskId}`;
}

export async function saveCheckpoint(checkpoint: CheckpointData): Promise<void> {
  const key = getStorageKey(checkpoint.taskId);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      await chrome.storage.session.set({ [key]: checkpoint });
    } else {
      memoryCheckpointStore.set(key, JSON.parse(JSON.stringify(checkpoint)));
    }
    log.info(`Checkpoint saved for task ${checkpoint.taskId} at step ${checkpoint.currentStep}`);
  } catch (err) {
    log.error(`Failed to save checkpoint for ${checkpoint.taskId}:`, err);
    memoryCheckpointStore.set(key, JSON.parse(JSON.stringify(checkpoint)));
  }
}

export async function restoreCheckpoint(taskId: string): Promise<CheckpointData | null> {
  const key = getStorageKey(taskId);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      const res = await chrome.storage.session.get(key);
      const data = res[key] as CheckpointData | undefined;
      if (data) return data;
    }
    return memoryCheckpointStore.get(key) || null;
  } catch (err) {
    log.error(`Failed to restore checkpoint for ${taskId}:`, err);
    return memoryCheckpointStore.get(key) || null;
  }
}

export async function removeCheckpoint(taskId: string): Promise<void> {
  const key = getStorageKey(taskId);
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      await chrome.storage.session.remove(key);
    }
    memoryCheckpointStore.delete(key);
    log.info(`Checkpoint removed for ${taskId}`);
  } catch (err) {
    log.error(`Failed to remove checkpoint for ${taskId}:`, err);
    memoryCheckpointStore.delete(key);
  }
}

export async function clearAllCheckpoints(): Promise<void> {
  memoryCheckpointStore.clear();
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      const all = await chrome.storage.session.get(null);
      const checkpointKeys = Object.keys(all).filter((k) => k.startsWith('checkpoint:'));
      if (checkpointKeys.length > 0) {
        await chrome.storage.session.remove(checkpointKeys);
      }
    }
  } catch (err) {
    log.warn('Failed to clear session checkpoints:', err);
  }
}
