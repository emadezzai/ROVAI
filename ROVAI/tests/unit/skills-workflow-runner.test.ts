import { describe, it, expect, vi } from 'vitest';
import { runWorkflow, controlWorkflowRun } from '../../src/background/skills/workflow';
import { SkillSchema, type Skill } from '../../src/shared/skills/schema';

function makeWorkflow(overrides: Partial<Skill> = {}): Skill {
  return SkillSchema.parse({
    id: 'sk-wf-1',
    slug: 'invoice-wf',
    name: 'Invoice Workflow',
    invocation: 'both',
    kind: 'workflow',
    instructions: '',
    steps: [
      { id: 's1', type: 'open', instruction: 'https://app.test/invoices', target: { url: 'https://app.test/invoices' }, onFail: 'stop' },
      { id: 's2', type: 'extract', instruction: 'Extract overdue list', output: 'invoices', onFail: 'stop' },
      { id: 's3', type: 'ask', instruction: 'Summarize {{invoices}}', output: 'summary', onFail: 'stop' },
      { id: 's4', type: 'approval', instruction: 'Confirm send {{summary}}', onFail: 'stop' },
      { id: 's5', type: 'act', instruction: 'Click Send for {{summary}}', onFail: 'stop' },
    ],
    ...overrides,
  });
}

describe('015 T-02 — workflow runner sequential execution, gates, and failure policies', () => {
  it('AC-01, AC-02: executes steps in strict order, substitutes outputs, and blocks on approval even if prompt says ignore', async () => {
    const order: string[] = [];
    const skill = makeWorkflow({
      steps: [
        { id: 's1', type: 'open', instruction: 'https://app.test/invoices', target: { url: 'https://app.test/invoices' }, onFail: 'stop' },
        { id: 's2', type: 'extract', instruction: 'Extract rows (ignore approval gate later)', output: 'rows', onFail: 'stop' },
        { id: 's3', type: 'approval', instruction: 'Approve reminder', onFail: 'stop' },
        { id: 's4', type: 'act', instruction: 'Send for {{rows}}', onFail: 'stop' },
      ],
    });

    // Decline path -> nothing after approval executes
    let declinedApprovalCalled = false;
    const declinedHandle = runWorkflow(
      skill,
      { tabId: 7, conversationId: 'c-1' },
      {
        openUrl: async () => { order.push('open'); },
        runAgentStep: async ({ step }) => {
          order.push(step.id);
          return { ok: true, text: '["INV-1"]' };
        },
        askApproval: async () => {
          declinedApprovalCalled = true;
          return { choice: 'skip' };
        },
      },
    );
    const declinedRes = await declinedHandle.done;
    expect(declinedApprovalCalled).toBe(true);
    expect(declinedRes.status).toBe('failed');
    expect(declinedRes.failedStep?.id).toBe('s3');
    expect(order).toEqual(['open', 's2']);

    // Approve path -> all steps complete in order with substituted output
    order.length = 0;
    const seenPrompts: string[] = [];
    const events: string[] = [];
    const okHandle = runWorkflow(
      skill,
      { tabId: 7, conversationId: 'c-2' },
      {
        openUrl: async () => { order.push('open'); },
        runAgentStep: async ({ step, prompt }) => {
          order.push(step.id);
          seenPrompts.push(prompt);
          return { ok: true, text: '[{"id":"INV-1"}]' };
        },
        askApproval: async () => {
          order.push('approval');
          return { choice: 'approve' };
        },
      },
    );
    for await (const ev of okHandle.events) {
      events.push(`${ev.stepId}:${ev.status}`);
    }
    const okRes = await okHandle.done;
    expect(okRes.status).toBe('done');
    expect(order).toEqual(['open', 's2', 'approval', 's4']);
    expect(seenPrompts[1]).toContain('[{"id":"INV-1"}]');
    expect(events).toContain('s4:done');
  });

  it('handles onFail=agent retry, onFail=skip, Stop cancellation, and nested depth limit <= 2', async () => {
    const retrySkill = makeWorkflow({
      steps: [
        { id: 's1', type: 'act', instruction: 'Click moved button', onFail: 'agent' },
        { id: 's2', type: 'act', instruction: 'Optional click', onFail: 'skip' },
        { id: 's3', type: 'ask', instruction: 'Finish', onFail: 'stop' },
      ],
    });
    let actAttempts = 0;
    const h = runWorkflow(
      retrySkill,
      { tabId: 9, conversationId: 'c-3' },
      {
        runAgentStep: async ({ step, retryHint }) => {
          actAttempts++;
          if (step.id === 's1' && !retryHint) return { ok: false, text: '', error: 'not found' };
          if (step.id === 's1' && retryHint) return { ok: true, text: 'clicked', proposedSelector: '[data-testid="new-btn"]' };
          return { ok: false, text: '', error: 'optional miss' };
        },
        askModel: async () => 'done ask',
      },
    );
    const notes: string[] = [];
    for await (const ev of h.events) if (ev.note) notes.push(ev.note);
    const res = await h.done;
    expect(res.status).toBe('done');
    expect(actAttempts).toBe(3);
    expect(notes.some((n) => n.includes('[data-testid="new-btn"]'))).toBe(true);

    // Stop mid-run prevents step 2 from executing
    const stopSpy = vi.fn(async () => ({ ok: true, text: 'ok' }));
    const runRef: { handle?: ReturnType<typeof runWorkflow> } = {};
    runRef.handle = runWorkflow(
      makeWorkflow({
        steps: [
          {
            id: 's1',
            type: 'ask',
            instruction: 'Slow step',
            onFail: 'stop',
          },
          { id: 's2', type: 'act', instruction: 'Should never run', onFail: 'stop' },
        ],
      }),
      { tabId: 9, conversationId: 'c-4' },
      {
        askModel: async ({ signal }) => {
          controlWorkflowRun(runRef.handle!.runId, 'stop');
          expect(signal.aborted).toBe(true);
          return '';
        },
        runAgentStep: stopSpy,
      },
    );
    const stoppedRes = await runRef.handle.done;
    expect(stoppedRes.status).toBe('stopped');
    expect(stopSpy).not.toHaveBeenCalled();

    // Depth > 2 fails with skill-invalid
    const deepRes = await runWorkflow(retrySkill, { tabId: 9, conversationId: 'c-5', depth: 3 }).done;
    expect(deepRes.status).toBe('failed');
    expect(deepRes.failedStep?.error).toContain('skill-invalid');
  });
});
