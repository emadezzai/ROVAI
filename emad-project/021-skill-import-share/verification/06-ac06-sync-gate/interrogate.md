# Interrogate Log — AC-06 Folder Sync Trust Gate (`021-skill-import-share`)

## Adversarial Probe: Silent Shared-Drive Skill Execution
1. **New Remote Skill Isolation:** In `ROVAI/src/shared/sync/folder.ts`, when `rs && !ls`, the synced bundle is written to `pending:<id>` IDB storage and `skills.pendingReview` (`chrome.storage.local`) rather than `STORES.skills`. Verified in `skills-sync.test.ts` that `listSkills()` and `buildCatalog()` both exclude newly synced skills until approved.
2. **Organization Policy Enforcement on Sync Queue:** `syncNow()` checks `isImportDisabledByPolicy()` before queueing new remote skills, respecting `skills.importDisabled` enterprise policy even over folder sync.
3. **Dismiss Cleanup:** Dismissing a pending review entry calls `deleteAllSkillFiles('pending:' + id)` and removes its queue entry cleanly.

## Result
PASS — New remote skills from shared sync folders cannot enter `STORES.skills` or agent catalog without explicit review & install.
