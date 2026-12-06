# Task card format
- [ ] T-01 Title; depends on: T-00; references: D-01, AC-01, design §5.
  - Implementation: exact behavior and layers including UI/API/backend/data as applicable.
  - Location (existing repo only): the real files, functions, routes, models or fields this task touches — read the code first, name what exists, state precisely what changes there. Example: "extend `UserSerializer` in `api/serializers.py` with `avatar_url`; render it in `ProfileCard.tsx`". Use `new file — path` only when creating something.
  - Verification seam: observable input/output, permission or persistence boundary.
  - Test: meaningful positive/negative/boundary case; command and expected outcome (adapt after inspecting project).
  - Verify: the evidence level from `02-verification-plan.md` this card's AC requires (Vn) and the driver that reaches it.
  - Principles: the named principles from `emad-principles` that shaped this card's choices, if any.
  - Evidence: test log or screenshot path, changed files, result; checked only after real execution.
  - Recovery: if fail, fix cause, rerun relevant test, retain failed evidence.

Every task is a `- [ ]` checkbox list item — never a bare bullet or paragraph. Action flips it to `- [x]` only after the described behavior is implemented AND its evidence exists; otherwise it stays unchecked with FAIL/BLOCKED noted.
