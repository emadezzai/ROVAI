### Authoring or modifying a skill

**You own the skill's voice.**

1. Use the Emad skill-authoring rules (`.agents/skills/emad-playbooks/playbooks/authoring-a-skill.md`).
2. Validate the skill: frontmatter has `name` and `description`, referenced files exist, cross-skill links resolve.
3. Test cases if structural. Skip if subjective.
4. Run **Opening a PR**.

When in doubt, delete. Keep only prose that changes a decision. Tell it to do the thing and skip the reason. Explain only when the rule is confusing without one. Match tone to scope. Point at structural sources (types, READMEs, config) per the **encode-lessons-in-structure** principle. Delegate to other skills by path. Don't restate. A workflow you keep hitting but isn't captured → propose a new skill.

**Reply:** summary of the skill, key design decisions, validation notes.

#### Emad integration

- Emad skill conventions: `SKILL.md` frontmatter with `name` equal to the folder name and a `description`; `agents/openai.yaml`; and the footer generated from `tools/workflow_catalog.py`. Run `python3 tools/validate_kit.py` after every change.
- Skills this kit generates from `vendor/` are never edited by hand. Change `tools/pstack_overrides/`, `tools/pstack_catalog.py` or `tools/assemble_upstream.py`, then run `python3 tools/assemble_upstream.py`.
- Personal skills belong in `~/.agents/skills/`, not in this repository.
- Read `.agents/skills/emad-principles/SKILL.md` before executing the playbook; load `references/automatic-delegation.md` only when coordinating helpers, and load `.agents/skills/emad-caveman/SKILL.md` / `.agents/skills/emad-ponytail/SKILL.md` when their gates apply.
- When the playbook modifies code, automatically run the `emad-03-action` post-code gates (`emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification`, `emad-code-review`, `emad-review`, and Pre-Push Security Check) and write concise English evidence to `emad-project/<NNN-slug>/03-verification-report.md`.
- **Human-Gated GitHub Push:** Never run `git push` or open/merge a remote PR automatically; always present the green Pre-Push Readiness Summary and wait for explicit human approval (**"Okay, push"**).
