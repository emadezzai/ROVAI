# Interrogate Log — AC-06 Privacy Toggle & Data Minimization (`023-skill-run-history`)

## Adversarial Probe: Sensitive Data Retention When Run History Is Disabled
1. **Dual-End Enforcement (`recordRun` + `finishRun`):** Even if `skills.runHistory` is flipped off mid-run or prior to execution, BOTH `recordRun()` and `finishRun()` check `isRunHistoryEnabled()` (`chrome.storage.local['skills.runHistory'] !== false`). When `false`, `inputs`, `outputPreview`, `taskIds`, `conversationId`, `usage`, `summary`, and `error` are omitted/cleared — leaving only minimal telemetry `{ id, skillId, version, trigger, status, startedAt, finishedAt }`.
2. **Page HTML & Preview Bounds:** Full web page text is never persisted in `skillRuns`; when history is enabled, `outputPreview` is capped at `2048` characters (`OUTPUT_PREVIEW_CAP`).

## Result
PASS — Toggling run history OFF in Options -> Privacy physically strips detailed inputs, previews, tokens, and trace links from IDB.
