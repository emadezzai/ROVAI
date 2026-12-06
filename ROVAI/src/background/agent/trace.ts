import type { AgentStepTrace } from './types';
import { createScopedLogger } from '../../shared/logger';

const log = createScopedLogger('agent/trace');

const memoryTraceStore = new Map<string, AgentStepTrace[]>();

function getTraceStorageKey(taskId: string): string {
  return `traces:${taskId}`;
}

export class AgentTraceCollector {
  public static async recordStep(taskId: string, trace: AgentStepTrace): Promise<void> {
    const key = getTraceStorageKey(taskId);
    let traces: AgentStepTrace[] = [];

    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const existing = await chrome.storage.local.get(key);
        if (Array.isArray(existing[key])) {
          traces = existing[key];
        }
      } else {
        traces = memoryTraceStore.get(key) || [];
      }
    } catch {
      traces = memoryTraceStore.get(key) || [];
    }

    traces.push(trace);
    // Bound storage — a runaway task shouldn't grow the trace forever.
    if (traces.length > 500) traces.splice(0, traces.length - 500);

    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        await chrome.storage.local.set({ [key]: traces });
      }
      memoryTraceStore.set(key, traces);
      log.debug(`Recorded trace step ${trace.stepNumber} for task ${taskId}`);
    } catch (err) {
      log.error(`Failed to save trace step for ${taskId}:`, err);
      memoryTraceStore.set(key, traces);
    }
  }

  public static async getTrace(taskId: string): Promise<AgentStepTrace[]> {
    const key = getTraceStorageKey(taskId);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        const data = await chrome.storage.local.get(key);
        if (Array.isArray(data[key])) {
          return data[key];
        }
      }
      return memoryTraceStore.get(key) || [];
    } catch (err) {
      log.warn(`Failed to fetch trace for ${taskId}:`, err);
      return memoryTraceStore.get(key) || [];
    }
  }

  public static async exportTraceJSON(taskId: string): Promise<string> {
    const traces = await this.getTrace(taskId);
    return JSON.stringify(
      {
        taskId,
        exportedAt: new Date().toISOString(),
        totalSteps: traces.length,
        traces,
      },
      null,
      2,
    );
  }

  public static async exportTraceMarkdown(taskId: string): Promise<string> {
    const traces = await this.getTrace(taskId);
    const lines: string[] = [
      `# Agent audit log — ${taskId}`,
      `Exported ${new Date().toISOString()} · ${traces.length} steps`,
      '',
    ];
    for (const t of traces) {
      lines.push(`## Step ${t.stepNumber} — ${new Date(t.timestamp).toISOString()}`);
      if (t.assistantText) lines.push('', t.assistantText, '');
      for (const call of t.toolCalls ?? []) {
        lines.push(`- **${call.name}** \`${JSON.stringify(call.args)}\``);
      }
      for (const r of t.toolResults ?? []) {
        const status = r.isError ? `❌ ${JSON.stringify(r.result).slice(0, 200)}` : '✅';
        lines.push(`  → ${r.name ?? 'result'}: ${status}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  public static async clearTrace(taskId: string): Promise<void> {
    const key = getTraceStorageKey(taskId);
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        await chrome.storage.local.remove(key);
      }
    } catch (err) {
      log.warn(`Failed to remove trace for ${taskId}:`, err);
    }
    memoryTraceStore.delete(key);
  }
}
