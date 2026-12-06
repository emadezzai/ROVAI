# Interrogate Log — AC-05 Version Restore & History Preservation (`023-skill-run-history`)

## Adversarial Probe: Overwriting History on Restore
1. **Non-Destructive Restore:** `restoreVersion(skillId, version)` in `ROVAI/src/shared/skills/versions.ts` loads the target snapshot (`vN`) and calls `saveSkill(..., { source: 'restore', summary: 'Restored from vN' })`, appending `vM+1` without mutating or deleting any intermediate version (`vN..vM`).
2. **Baseline Protection Under Cap:** `enforceVersionCap(skillId)` strictly skips `version === 1` when pruning versions above the 50-version limit (`skill-versions.test.ts` verified across 54 saves + restore to `v55`).

## Result
PASS — Restores always append a fresh version and `v1` baseline cannot be lost.
