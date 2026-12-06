# Interrogate Log — AC-03 Imported Skill Trust Gate (`021-skill-import-share`)

## Adversarial Probe: Imported Auto-Invocation Escalation
1. **Declared Invocation Override on Install:** Even when `SKILL.md` or `.rovai-skill.json` sets `invocation: both` or `invocation: agent`, `installPackage()` preserves `declaredInvocation: 'both' | 'agent'` and forces `invocation: 'user'` on write (`install.ts:81`).
2. **Agent Catalog Exclusion:** `buildCatalog()` filters out `invocation === 'user'`, verified by `skills-install.test.ts` and `skills-catalog.test.ts` (`expect(catBefore.block).not.toContain('brand-audit')`).
3. **Explicit User Promotion Only on Manual Run:** `promoteTrustedSkillOnManualRun(skill.id)` runs strictly from manual launch entry points (`chat/ask.ts` and `background/skills/launch.ts` when `by === 'user'`), never on agent `use_skill` or background alarms.

## Result
PASS — Imported skills remain isolated from autonomous agent discovery until the human explicitly runs `/slug` once.
