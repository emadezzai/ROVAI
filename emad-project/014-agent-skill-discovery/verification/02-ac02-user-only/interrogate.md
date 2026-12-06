# V4 Adversarial Interrogation — AC-02 (User-Only Elevation)

- **Reviewer posture:** single-agent (`inherit-parent` per `PROJECT.md`)
- **Intent:** Ensure a skill marked `invocation: 'user'` never leaks into the model catalog and cannot be invoked even if the model guesses its slug and calls `use_skill`.
- **Attack probe:**
  - `skills-catalog.test.ts`: `runtime.use({ slug: 'manual', reason: 'trying manual' })` against catalog containing `manual` (`invocation: 'user'`).
  - `skills-agent-picks.test.ts`: plain prompt with `manual-only` (`invocation: 'user'`) present in IndexedDB.
- **Observed output:**
  - `manual-only` absent from `body.system`, `runtime.use` returned `Skill "manual" is not available; continue without it.` and kept `runtime.active === null`.
  - Exit 0 (PASS).
- **Verified findings:** None surviving.
