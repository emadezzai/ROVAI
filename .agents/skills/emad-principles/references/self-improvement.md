# Self-Improvement Loop

The workflow improves inside each project by turning failures into memory, and repeated memory into enforced rules. Memory lives in `emad-project/memory/` (one fact per file, indexed by `MEMORY.md`) and is managed only through `tools/memory.py`.

## The loop

1. **Recall before work.** `python3 tools/emad.py enter <stage> <feature>` prints the relevant memories and every Learned Rule. Read them before acting.
2. **Recall on every failure.** When any command, test, gate, or verification fails, run `python3 tools/memory.py recall --error-file <run.log>` (or `recall "<error text>"`) **before** debugging. An `EXACT ERROR MATCH` means this failure was already solved here, so apply the recorded fix first.
3. **Record after solving.** Once the root cause is fixed and verified, record it:
   `python3 tools/memory.py add --type lesson --title "<symptom in 8 words>" --body "<root cause + fix>" --why "<why it happened>" --apply "<what to do next time>" --error-file <run.log> [--paths <files>]`.
   Saving the same failure again increments its hit count instead of duplicating it.
4. **Promote what repeats.** When a lesson reaches 2 hits, the tool prints `PROMOTE REQUIRED`. Convert it into an enforced rule:
   - a one-line rule in `CONSTITUTION.md` → `python3 tools/memory.py promote <name> --rule "<rule>"`, and/or
   - an automated check: a test, a lint rule, a step in `.agents/skills/emad-verify-<app>/SKILL.md`, or a `.emad-security-allow` decision.
   A rule the machine can check beats a rule the agent must remember (principle: `encode-lessons-in-structure`).
5. **Retire what is false.** `python3 tools/memory.py check` flags memories whose referenced files no longer exist. Verify them against the code, then update or `retire` them. The code is the source of truth, not memory.
6. **Upstream workflow lessons.** Lessons about the workflow itself (a gate that misfired, a missing stack profile) use `--scope workflow`. `python3 tools/memory.py improve` lists them so the owner can fold them back into the kit.

## What to remember (and what not to)

| Type | Record | Example |
|---|---|---|
| `lesson` | A failure, its root cause, and the fix | "Supabase insert returns 401 in tests: test user JWT expired; refresh in fixture" |
| `gotcha` | A trap in this codebase | "`orders.status` is an enum in DB but a string in the API layer" |
| `environment` | How this project runs | "Local Supabase runs on port 54322; seed with `supabase db reset`" |
| `decision` | A choice and its reason, when not already in an ADR | "Use server actions, not API routes, for form writes (D-04)" |
| `preference` | How the owner wants things | "Owner wants Arabic chat summaries, English files" |

Do not record anything the repository already says (code structure, git history, ADRs, CONSTITUTION). Never record secrets, tokens, or personal data.
