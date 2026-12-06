import { register } from './registry';
import type { ToolContext } from './context';
import { AgentTask } from '../agent/loop';
import { addAgentInstance } from '../state';
import { getLLMConfig } from '../llm/config';
import { checkControlBrowserEligibility } from '../voice/eligibility';

export const VOICE_BROWSER_CONTROL_SCHEMA = {
  description:
    'Hand a natural-language instruction to the browser-automation agent so it can act on ' +
    'the user\'s behalf (navigate, click, fill forms, extract data). Use this from a voice ' +
    'conversation when the user asks you to *do* something in the browser rather than just answer.',
  input_schema: {
    type: 'object' as const,
    properties: {
      instruction: { type: 'string', description: 'What the agent should do, in plain language.' },
      activeTabId: { type: 'number', description: 'Tab the agent should act on. Defaults to the active tab.' },
    },
    required: ['instruction'],
  },
};

export async function voiceBrowserControlHandler(
  args: { instruction?: string; tabId?: number; activeTabId?: number },
  ctx: ToolContext,
): Promise<unknown> {
  const instruction = (args?.instruction || '').trim();
  if (!instruction) return { ok: false, error: 'instruction is required' };

  const gate = await checkControlBrowserEligibility();
  if (!gate.eligible) {
    return { ok: false, error: gate.reason || 'Browser control is not available.' };
  }

  const config = await getLLMConfig();
  if (!config.configured) {
    return { ok: false, error: 'No AI provider configured for the agent.' };
  }

  const taskId = `voice-${Date.now()}`;
  let activeTabId = args?.activeTabId ?? ctx.activeTabId ?? undefined;
  if (!activeTabId && typeof chrome !== 'undefined' && chrome.tabs?.query) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabId = tab?.id;
  }

  const task = new AgentTask({
    taskId,
    initialPrompt: instruction,
    activeTabId: activeTabId ?? null,
    maxSteps: 30,
    slot: 'agent',
  });
  addAgentInstance(taskId, task);
  task.start().catch((err) => ctx.log('error', `voice_browser_control task ${taskId} failed`, err));

  return {
    ok: true,
    taskId,
    started: true,
    instruction,
    message: `Started a browser task: "${instruction}".`,
  };
}

register('voice_browser_control', VOICE_BROWSER_CONTROL_SCHEMA, voiceBrowserControlHandler);
