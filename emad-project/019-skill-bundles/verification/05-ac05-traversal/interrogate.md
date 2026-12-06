# Interrogate Brief — AC-05 Path Traversal & Encoding Bypass

- Threat: Relative `..`, leading `/`, backslash `\`, or URL-encoded `%2e%2e` paths attempted in `putSkillFile`, `getSkillFile`, or `read_skill_file`.
- Control tested: `normalizeSkillFilePath` rejects all `..`, `/...`, `\`, `%`, >120 chars, or characters outside `[a-zA-Z0-9._/-]`, and `idbGet` keys strictly by `${active.id}:${cleanPath}`.
- Result: PASS — all traversal variants rejected both cleanly in `skills-files.test.ts` and inside `runtime.readFile` in `skills-catalog.test.ts`.
