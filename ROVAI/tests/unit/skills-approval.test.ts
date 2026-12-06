import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  requestApproval,
  resolveApproval,
  restorePendingApprovals,
  isPreApproved,
  _clearPendingApprovalsForTest,
  PENDING_APPROVALS_KEY,
} from '../../src/background/skills/approval';
import { gateMessage } from '../../src/shared/ipc/trust';
import { MSG } from '../../src/shared/ipc/types';

describe('022 T-01 — Shared approval gate, abort handling, session restore, and forged sender trust', () => {
  const sessionStore: Record<string, unknown> = {};
  const localStore: Record<string, unknown> = {};

  beforeEach(() => {
    _clearPendingApprovalsForTest();
    for (const k of Object.keys(sessionStore)) delete sessionStore[k];
    for (const k of Object.keys(localStore)) delete localStore[k];

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'ext-1',
        sendMessage: vi.fn(async () => ({})),
      },
      storage: {
        session: {
          get: vi.fn(async (k: string) => ({ [k]: sessionStore[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => Object.assign(sessionStore, o)),
        },
        local: {
          get: vi.fn(async (k: string) => ({ [k]: localStore[k] })),
          set: vi.fn(async (o: Record<string, unknown>) => Object.assign(localStore, o)),
        },
      },
    });
  });

  it('resolves approve/skip/stop, persists pre-approval on remembered, and handles abort signal', async () => {
    const ac = new AbortController();
    const p1 = requestApproval({
      approvalId: 'apr-1',
      skillId: 'sk-lin',
      toolName: 'mcp__linear__create_issue',
      title: 'Create issue?',
      fields: [{ label: 'Title', value: 'Bug' }],
      signal: ac.signal,
    });

    await vi.waitFor(() => {
      expect(Array.isArray(sessionStore[PENDING_APPROVALS_KEY])).toBe(true);
      expect((sessionStore[PENDING_APPROVALS_KEY] as unknown[]).length).toBe(1);
    });

    const restored = await restorePendingApprovals();
    expect(restored[0]?.approvalId).toBe('apr-1');

    const res = await resolveApproval(
      'apr-1',
      { choice: 'approve', remembered: true },
      { id: 'ext-1', url: 'chrome-extension://ext-1/src/sidecar/index.html' } as chrome.runtime.MessageSender,
    );
    expect(res).toEqual({ ok: true });
    expect(await p1).toEqual({ choice: 'approve', remembered: true });
    expect(await isPreApproved('sk-lin', 'mcp__linear__create_issue')).toBe(true);

    // Abort resolves as 'stop'
    const ac2 = new AbortController();
    const p2 = requestApproval({
      approvalId: 'apr-2',
      title: 'Confirm',
      fields: [],
      signal: ac2.signal,
    });
    ac2.abort();
    expect(await p2).toEqual({ choice: 'stop' });
  });

  it('rejects forged SKILL_APPROVAL_RESPONSE from content script senders', async () => {
    const p = requestApproval({
      approvalId: 'apr-forged',
      title: 'Delete prod?',
      fields: [],
    });
    const forgedGate = gateMessage(
      { type: MSG.SKILL_APPROVAL_RESPONSE, payload: { approvalId: 'apr-forged', decision: { choice: 'approve' } } },
      { id: 'ext-1', url: 'https://evil.example/page' } as chrome.runtime.MessageSender,
      'ext-1',
    );
    expect(forgedGate.ok).toBe(false);
    expect(forgedGate.ok === false && forgedGate.code).toBe('forbidden');

    const res = await resolveApproval(
      'apr-forged',
      { choice: 'approve' },
      { id: 'ext-1', url: 'https://evil.example/page' } as chrome.runtime.MessageSender,
    );
    expect(res).toEqual({ ok: false, error: 'forbidden' });

    await resolveApproval(
      'apr-forged',
      { choice: 'skip' },
      { id: 'ext-1', url: 'chrome-extension://ext-1/src/sidecar/index.html' } as chrome.runtime.MessageSender,
    );
    expect(await p).toEqual({ choice: 'skip' });
  });
});
