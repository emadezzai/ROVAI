# Interrogate Brief — AC-02 Scoped Tool Exposure & Cross-Skill Isolation

- Threat: Model attempts to invoke `read_skill_file` when no skill is active or targets a file belonging to a different skill (`sk-other`).
- Control tested: `scopeTools(null, tools)` removes `read_skill_file` (`skills-catalog.test.ts` + `skills-bundle.test.ts` Step 1 tools inspection); `executor.ts` throws `Unknown tool` when no active skill is bound; `readActiveSkillFile` looks up strictly by `${this.active.id}:${cleanPath}`.
- Result: PASS — Step 1 blocked (`is not permitted`), `read_skill_file('references/secret.txt')` from `sk-bundled` returned `'File not found'`.
