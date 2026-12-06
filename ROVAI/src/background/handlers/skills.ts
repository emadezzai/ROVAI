import { MSG } from '../../shared/ipc/types';
import { scheduleMenuRebuild } from '../context-menu';
import { isRestrictedUrl, launchSkill, type LaunchCtx } from '../skills/launch';
import { openSidePanelForTab, openSidecarFallbackWindow } from '../sidepanel';
import { resolveApproval, type ApprovalDecision } from '../skills/approval';
import { recordIncomingEvent, startRecording, stopRecording, type RecordedRawEvent } from '../skills/recorder';
import { controlWorkflowRun } from '../skills/workflow';

export async function handle(
  msg: { type: string; payload?: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  if (msg.type === MSG.SKILLS_CHANGED) {
    scheduleMenuRebuild();
    return { ok: true };
  }

  if (msg.type === MSG.SKILL_APPROVAL_RESPONSE) {
    const p = (msg.payload || {}) as {
      approvalId?: string;
      decision?: ApprovalDecision;
    };
    if (!p.approvalId || !p.decision) {
      return { ok: false, error: 'invalid-payload' };
    }
    return resolveApproval(p.approvalId, p.decision, sender);
  }

  if (msg.type === MSG.SKILL_LAUNCH) {
    const extId =
      typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : sender?.id;
    if (extId && sender?.id !== extId) {
      return { ok: false, code: 'forbidden' };
    }
    const p = (msg.payload || {}) as {
      skillId?: string;
      tabId?: number;
      prompt?: string;
      ctx?: LaunchCtx;
    };
    if (!p.skillId || !p.ctx) {
      return { ok: false, code: 'invalid-payload' };
    }
    const tabId = p.tabId ?? sender?.tab?.id;
    // Call sidePanel.open() synchronously BEFORE launchSkill() awaits chrome.tabs.get / getSkill,
    // otherwise Chrome drops the user gesture from content-script inline button clicks.
    const opening =
      tabId != null && !isRestrictedUrl(sender?.tab?.url) ? openSidePanelForTab(tabId) : null;
    const result = await launchSkill({
      skillId: p.skillId,
      tabId,
      prompt: p.prompt,
      ctx: p.ctx,
      skipOpenPanel: opening !== null,
    });
    if (!result.ok) return result;
    let opened = opening ? await opening.catch(() => false) : false;
    if (!opened && !result.forwardedToSidecar) {
      opened = await openSidecarFallbackWindow(tabId);
    }
    return { ...result, opened };
  }

  if (msg.type === MSG.RECORDER_START) {
    const extId =
      typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : sender?.id;
    if (extId && sender?.id !== extId) {
      return { ok: false, code: 'forbidden' };
    }
    const p = (msg.payload || {}) as { tabId?: number; singleStepOnly?: boolean };
    let tabId = p.tabId;
    if (tabId == null && typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
      tabId = active?.id;
    }
    if (tabId == null) return { ok: false, error: 'no-active-tab' };
    return startRecording(tabId, { singleStepOnly: p.singleStepOnly });
  }

  if (msg.type === MSG.RECORDER_STOP) {
    const extId =
      typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : sender?.id;
    if (extId && sender?.id !== extId) {
      return { ok: false, code: 'forbidden' };
    }
    const p = (msg.payload || {}) as { tabId?: number };
    let tabId = p.tabId;
    if (tabId == null && typeof chrome !== 'undefined' && chrome.tabs?.query) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
      tabId = active?.id;
    }
    if (tabId == null) return { ok: true, steps: [] };
    const steps = await stopRecording(tabId);
    return { ok: true, steps };
  }

  if (msg.type === MSG.RECORDER_EVENT) {
    const tabId = sender?.tab?.id ?? (msg.payload as { tabId?: number } | undefined)?.tabId;
    if (tabId == null) return { ok: false, error: 'missing-tab-id' };
    const ev = (msg.payload || {}) as RecordedRawEvent;
    const step = recordIncomingEvent(tabId, ev);
    return { ok: true, step };
  }

  if (msg.type === MSG.WORKFLOW_RUN_CONTROL) {
    const extId =
      typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : sender?.id;
    if (extId && sender?.id !== extId) {
      return { ok: false, code: 'forbidden' };
    }
    const p = (msg.payload || {}) as {
      runId?: string;
      action?: 'pause' | 'resume' | 'stop' | 'retry';
    };
    if (!p.runId || !p.action) return { ok: false, error: 'invalid-payload' };
    return controlWorkflowRun(p.runId, p.action);
  }

  return { ok: false, code: 'unknown-type' };
}
