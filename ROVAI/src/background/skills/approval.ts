import { MSG } from '../../shared/ipc/types';
import { classifySender } from '../../shared/ipc/trust';
import { createScopedLogger } from '../../shared/logger';
import { broadcast } from '../state';

const log = createScopedLogger('skills/approval');

export const PENDING_APPROVALS_KEY = 'skills.pendingApprovals';
export const PRE_APPROVED_KEY = 'skills.preApproved';

export interface ApprovalField {
  label: string;
  value: string;
  editable?: boolean;
}

export interface ApprovalRequestPayload {
  approvalId: string;
  conversationId?: string;
  runId?: string;
  skillId?: string;
  toolName?: string;
  title: string;
  fields: ApprovalField[];
  rows?: string[][];
  allowRemember?: boolean;
  createdAt: number;
}

export interface ApprovalDecision {
  choice: 'approve' | 'skip' | 'stop';
  remembered?: boolean;
  edits?: Record<string, string>;
}

interface PendingEntry {
  payload: ApprovalRequestPayload;
  resolve: (decision: ApprovalDecision) => void;
}

const pendingMap = new Map<string, PendingEntry>();

async function saveSessionPending(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return;
  const list = [...pendingMap.values()].map((e) => e.payload);
  await chrome.storage.session.set({ [PENDING_APPROVALS_KEY]: list }).catch(() => {});
}

export async function isPreApproved(skillId: string | undefined, toolName: string): Promise<boolean> {
  if (!skillId || typeof chrome === 'undefined' || !chrome.storage?.local) return false;
  try {
    const res = await chrome.storage.local.get(PRE_APPROVED_KEY);
    const map = res?.[PRE_APPROVED_KEY] as Record<string, string[]> | undefined;
    const list = map?.[skillId];
    return Array.isArray(list) && list.includes(toolName);
  } catch {
    return false;
  }
}

export async function addPreApproved(skillId: string, toolName: string): Promise<void> {
  if (!skillId || typeof chrome === 'undefined' || !chrome.storage?.local) return;
  try {
    const res = await chrome.storage.local.get(PRE_APPROVED_KEY);
    const map = ((res?.[PRE_APPROVED_KEY] as Record<string, string[]>) || {});
    const cur = Array.isArray(map[skillId]) ? map[skillId] : [];
    if (!cur.includes(toolName)) {
      map[skillId] = [...cur, toolName];
      await chrome.storage.local.set({ [PRE_APPROVED_KEY]: map });
    }
  } catch {
    /* ignore */
  }
}

export async function clearPreApproved(skillId: string): Promise<void> {
  if (!skillId || typeof chrome === 'undefined' || !chrome.storage?.local) return;
  try {
    const res = await chrome.storage.local.get(PRE_APPROVED_KEY);
    const map = { ...((res?.[PRE_APPROVED_KEY] as Record<string, string[]>) || {}) };
    delete map[skillId];
    await chrome.storage.local.set({ [PRE_APPROVED_KEY]: map });
  } catch {
    /* ignore */
  }
}

export async function requestApproval(input: {
  approvalId?: string;
  conversationId?: string;
  runId?: string;
  skillId?: string;
  toolName?: string;
  title: string;
  fields: ApprovalField[];
  rows?: string[][];
  allowRemember?: boolean;
  signal?: AbortSignal;
}): Promise<ApprovalDecision> {
  if (input.signal?.aborted) {
    return { choice: 'stop' };
  }

  const approvalId =
    input.approvalId || `apr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload: ApprovalRequestPayload = {
    approvalId,
    conversationId: input.conversationId,
    runId: input.runId,
    skillId: input.skillId,
    toolName: input.toolName,
    title: input.title,
    fields: input.fields,
    rows: input.rows,
    allowRemember: input.allowRemember ?? true,
    createdAt: Date.now(),
  };

  return new Promise<ApprovalDecision>((resolve) => {
    const onAbort = () => {
      if (!pendingMap.has(approvalId)) return;
      pendingMap.delete(approvalId);
      void saveSessionPending();
      log.info(`approval_decision id=${approvalId} tool=${payload.toolName ?? 'unknown'} choice=abort`);
      resolve({ choice: 'stop' });
    };

    const wrappedResolve = (decision: ApprovalDecision) => {
      input.signal?.removeEventListener('abort', onAbort);
      resolve(decision);
    };

    pendingMap.set(approvalId, { payload, resolve: wrappedResolve });
    input.signal?.addEventListener('abort', onAbort, { once: true });

    void saveSessionPending();
    const msg = { type: MSG.SKILL_APPROVAL_REQUEST, payload };
    broadcast('sidecar', msg);
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const p = chrome.runtime.sendMessage(msg);
        if (p && typeof (p as Promise<unknown>).catch === 'function') {
          (p as Promise<unknown>).catch(() => {});
        }
      } catch {
        /* no direct listener */
      }
    }
  });
}

export async function resolveApproval(
  approvalId: string,
  decision: ApprovalDecision,
  sender?: chrome.runtime.MessageSender,
): Promise<{ ok: boolean; error?: string }> {
  if (sender) {
    const extId =
      typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : sender.id || '';
    if (classifySender(sender, extId) !== 'extension') {
      return { ok: false, error: 'forbidden' };
    }
  }

  const entry = pendingMap.get(approvalId);
  if (!entry) {
    return { ok: false, error: 'approval not found' };
  }
  pendingMap.delete(approvalId);
  await saveSessionPending();

  log.info(
    `approval_decision id=${approvalId} tool=${entry.payload.toolName ?? 'unknown'} choice=${decision.choice} remembered=${Boolean(decision.remembered)}`,
  );

  if (
    decision.choice === 'approve' &&
    decision.remembered &&
    entry.payload.skillId &&
    entry.payload.toolName
  ) {
    await addPreApproved(entry.payload.skillId, entry.payload.toolName);
  }

  entry.resolve(decision);
  return { ok: true };
}

export async function restorePendingApprovals(): Promise<ApprovalRequestPayload[]> {
  if (typeof chrome === 'undefined' || !chrome.storage?.session) return [];
  try {
    const res = await chrome.storage.session.get(PENDING_APPROVALS_KEY);
    const list = (res?.[PENDING_APPROVALS_KEY] as ApprovalRequestPayload[] | undefined) ?? [];
    for (const req of list) {
      broadcast('sidecar', { type: MSG.SKILL_APPROVAL_REQUEST, payload: req });
    }
    return list;
  } catch {
    return [];
  }
}

export function _clearPendingApprovalsForTest(): void {
  pendingMap.clear();
}
