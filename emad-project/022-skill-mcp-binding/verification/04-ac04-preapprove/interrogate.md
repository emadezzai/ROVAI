# Interrogation Brief — 022 AC-04: Pre-Approval Scoping Integrity

- Target check: Could ticking `"Don't ask again for this skill and tool"` leak pre-approval across different skills, different tools, or to `skip` decisions?
- Attack vectors tested:
  1. **Key isolation (`approval.ts`):** `preApprovedKey(skillId, toolName)` keys storage strictly by `skillId:toolName` in `chrome.storage.local` (`skills.preapproved.v1`). Pre-approving `create_issue` on `skill-a` does not pre-approve `delete_issue` on `skill-a` or `create_issue` on `skill-b`.
  2. **Choice guard:** Pre-approval is persisted ONLY when `decision.choice === 'approve' && decision.remembered === true`. `skip` and `stop` never write pre-approvals.
  3. **Live multi-turn check (`skills-mcp.test.ts`):** Turn 1 approved with remember checked -> Turn 2 executed `mcp__linear__create_issue` without rendering `ApprovalCard` and recorded 2 total `create_issue` calls on `fakeMcp`.
- Verdict: PASS — pre-approvals are scoped by `(skillId, toolName)` and persist accurately.
