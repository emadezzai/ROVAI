import { createScopedLogger } from '../../shared/logger';
import { state, addAgentInstance, getAgentInstance, removeAgentInstance, getOverlay, sendToTab, listAgentInstances, listOverlays } from '../state';
import { AgentTask } from '../agent/loop';
import { ToolExecutor } from '../agent/executor';
import { getSettings } from '../../shared/storage/settings';
import { listSkills } from '../../shared/skills/registry';
import { buildCatalog, readRecentSkills } from '../skills/runtime';

const log = createScopedLogger('handlers/agent');

async function buildAgentSkillConfig(activeTabUrl?: string) {
  const skills = typeof listSkills === 'function' ? await listSkills().catch(() => []) : [];
  const recent = await readRecentSkills();
  const cat = buildCatalog(skills, { url: activeTabUrl, recent });
  return {
    skillRuntime: cat.runtime,
    skillCatalogBlock: cat.block,
    skillTools: cat.tools,
  };
}

export async function spawnSubagent(
  payload: Record<string, unknown>,
  sender?: chrome.runtime.MessageSender,
): Promise<unknown> {
  const prompt = String(payload.prompt || payload.task || '').trim();
  if (!prompt) return { ok: false, error: 'Subagent prompt is required' };
  const taskId = String(payload.taskId || `subagent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const prefs = await getSettings().catch(() => null);
  const skillCfg = await buildAgentSkillConfig(payload.activeTabUrl as string | undefined);
  const task = new AgentTask({
    taskId,
    initialPrompt: prompt,
    sidecarTabId: (payload.sidecarTabId as number) ?? state.sidecarTabId ?? undefined,
    activeTabId: (payload.activeTabId as number) ?? sender?.tab?.id ?? undefined,
    maxSteps: (payload.maxSteps as number) || prefs?.agentMaxSteps || 30,
    model: payload.model as string | undefined,
    ...skillCfg,
  });
  addAgentInstance(taskId, task);
  task.start().catch((err) => log.error(`Subagent ${taskId} failed:`, err));
  return { ok: true, taskId, status: 'running', parentTaskId: payload.parentTaskId ?? null };
}

export function cancelSubagent(taskId: string, reason = 'Subagent cancelled'): unknown {
  const task = taskId ? getAgentInstance(taskId) : undefined;
  if (!task) return { ok: false, error: `Subagent ${taskId} not found` };
  task.abort(reason);
  removeAgentInstance(taskId);
  return { ok: true, taskId, status: 'stopped' };
}

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  log.debug(`agent ${msg.type}`, msg.payload);
  const payload =
    typeof msg.payload === 'object' && msg.payload !== null
      ? (msg.payload as Record<string, unknown>)
      : {};

  switch (msg.type) {
    case 'AGENT_EXECUTE_TOOL':
    case 'EXECUTE_TOOL': {
      const toolName = (payload.name as string) || (payload.action as string) || '';
      const toolArgs = payload.args ?? payload.parameters ?? {};
      const taskId = (payload.taskId as string) || state.currentTaskId || undefined;
      const tabId = (payload.tabId as number) || sender.tab?.id || undefined;

      const exec = new ToolExecutor({ taskId, activeTabId: tabId, sender });
      const res = await exec.executeTool({
        id: `ipc-${Date.now()}`,
        name: toolName,
        args: (typeof toolArgs === 'object' && toolArgs !== null ? toolArgs : {}) as Record<string, unknown>,
      });
      return {
        ok: res.success && !res.isError,
        result: res.rawResult,
        formatted: res.content,
        ...(res.isError ? { error: res.content } : {}),
      };
    }

    case 'START_AGENT': {
      log.info('Agent START_AGENT received', payload);
      const taskId = (payload.taskId as string) || `task-${Date.now()}`;
      const initialPrompt =
        (payload.prompt as string) ||
        (payload.query as string) ||
        (payload.task as string) ||
        (payload.initialPrompt as string) ||
        '';
      const sidecarTabId = (payload.sidecarTabId as number) ?? state.sidecarTabId ?? undefined;
      const activeTabId = (payload.activeTabId as number) ?? (payload.tabId as number) ?? sender.tab?.id ?? undefined;

      const prefs = await getSettings().catch(() => null);
      const skillCfg = await buildAgentSkillConfig(payload.activeTabUrl as string | undefined);

      const task = new AgentTask({
        taskId,
        initialPrompt,
        sidecarTabId,
        activeTabId,
        maxSteps: (payload.maxSteps as number) || prefs?.agentMaxSteps || 30,
        model: payload.model as string | undefined,
        selectedText: payload.selectedText as string | undefined,
        activeTabUrl: payload.activeTabUrl as string | undefined,
        ...skillCfg,
      });

      addAgentInstance(taskId, task);

      if (payload.async === true) {
        task.start().catch((err) => {
          log.error(`Background task ${taskId} error:`, err);
        });
        return { ok: true, taskId, status: 'running' };
      }

      try {
        const status = await task.start();
        return { ok: true, taskId, status };
      } catch (err) {
        return { ok: false, taskId, error: err instanceof Error ? err.message : String(err) };
      }
    }

    case 'SPAWN_SUBAGENT': {
      const prompt = String(payload.prompt || payload.task || '').trim();
      if (!prompt) return { ok: false, error: 'Subagent prompt is required' };
      const taskId = String(payload.taskId || `subagent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      const prefs = await getSettings().catch(() => null);
      const skillCfg = await buildAgentSkillConfig(payload.activeTabUrl as string | undefined);
      const task = new AgentTask({
        taskId,
        initialPrompt: prompt,
        sidecarTabId: (payload.sidecarTabId as number) ?? state.sidecarTabId ?? undefined,
        activeTabId: (payload.activeTabId as number) ?? sender.tab?.id ?? undefined,
        maxSteps: (payload.maxSteps as number) || prefs?.agentMaxSteps || 30,
        model: payload.model as string | undefined,
        ...skillCfg,
      });
      addAgentInstance(taskId, task);
      task.start().catch((err) => log.error(`Subagent ${taskId} failed:`, err));
      return { ok: true, taskId, status: 'running', parentTaskId: payload.parentTaskId ?? null };
    }

    case 'CANCEL_SUBAGENT': {
      const taskId = String(payload.taskId || '');
      const task = taskId ? getAgentInstance(taskId) : undefined;
      if (!task) return { ok: false, error: `Subagent ${taskId} not found` };
      task.abort((payload.reason as string) || 'Subagent cancelled');
      removeAgentInstance(taskId);
      return { ok: true, taskId, status: 'stopped' };
    }

    case 'STOP_AGENT':
    case 'BROWSER_TASK_STOP': {
      log.info('Agent STOP received', payload);
      const taskId = (payload.taskId as string) || state.currentTaskId;
      if (!taskId) return { ok: false, error: 'No active task' };

      const task = getAgentInstance(taskId);
      if (task) {
        task.abort((payload.reason as string) || 'User stopped task');
        removeAgentInstance(taskId);
      }
      return { ok: true, taskId, status: 'stopped' };
    }

    case 'BROWSER_TASK_PAUSE_RESUME': {
      const taskId = (payload.taskId as string) || state.currentTaskId;
      const tabId = (payload.tabId as number) ?? sender.tab?.id ?? undefined;
      const task = taskId ? getAgentInstance(taskId) : undefined;
      if (task) {
        if (task.status === 'running') {
          task.pause();
        } else {
          task.resume();
        }
        return { ok: true, taskId, status: task.status, isPaused: task.status === 'paused' };
      }

      // Chat-mode control: USER_ASK tool runs mount the overlay without an
      // AgentTask. The on-page button then toggles "Take Control" — lift or
      // re-engage the input barrier on that tab; the chat loop polls
      // overlay.isPaused between tool calls.
      const overlay = tabId != null ? getOverlay(tabId) : undefined;
      if (!overlay) return { ok: false, error: 'No active task' };

      const nextPaused =
        typeof payload.isPaused === 'boolean' ? payload.isPaused : !overlay.isPaused;
      overlay.isPaused = nextPaused;
      await sendToTab(tabId, {
        type: 'OVERLAY_TASK_STOP',
        payload: { is_paused: nextPaused, tabId },
      });
      await sendToTab(tabId, { type: nextPaused ? 'STOP_BLOCKING' : 'START_BLOCKING' });
      return { ok: true, isPaused: nextPaused };
    }

    case 'PAUSE_AGENT': {
      const taskId = (payload.taskId as string) || state.currentTaskId;
      if (!taskId) return { ok: false, error: 'No active task' };

      const task = getAgentInstance(taskId);
      if (task) {
        task.pause();
        return { ok: true, taskId, status: 'paused' };
      }
      return { ok: false, error: `Task ${taskId} not found` };
    }

    case 'RESUME_AGENT': {
      const taskId = (payload.taskId as string) || state.currentTaskId;
      if (!taskId) return { ok: false, error: 'No active task' };

      const task = getAgentInstance(taskId);
      if (task) {
        task.resume();
        return { ok: true, taskId, status: 'running' };
      }
      return { ok: false, error: `Task ${taskId} not found` };
    }

    case 'MISSION_CONTROL_STATUS': {
      return {
        ok: true,
        tasks: listAgentInstances().map((t) => ({
          taskId: t.taskId,
          status: t.status,
          currentStep: t.currentStep,
          maxSteps: t.maxSteps,
          activeTabId: t.activeTabId ?? null,
          activeSkill: t.getActiveSkill?.() ?? null,
          steps: t.traces?.slice(-20) ?? [],
        })),
        overlays: listOverlays().map((o) => ({
          tabId: o.tabId,
          isPaused: o.isPaused,
          status: o.status,
        })),
      };
    }

    case 'GET_AGENT_STATUS': {
      const taskId = (payload.taskId as string) || state.currentTaskId;
      if (!taskId) return { ok: false, error: 'No task specified' };

      const task = getAgentInstance(taskId);
      if (!task) return { ok: false, error: `Task ${taskId} not found` };

      return {
        ok: true,
        taskId,
        status: task.status,
        currentStep: task.currentStep,
        maxSteps: task.maxSteps,
        tokenEstimate: task.history?.getTokenEstimate() ?? 0,
        steps: task.traces?.slice(-20) ?? [],
      };
    }

    default:
      return { ok: true, echoedType: msg.type, payload: msg.payload };
  }
}
