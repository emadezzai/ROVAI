# Interrogate Log — AC-04 Skill Updates & Diff (`021-skill-import-share`)

## Adversarial Probe: Silent Privilege Escalation via Remote Update
1. **Rate-Limited & Diff-Checked Updates:** `checkUpdates()` enforces `UPDATE_CHECK_INTERVAL_MS = 86_400_000` (1 check/day per skill unless forced) and skips unchanged manifests (`declaredInvocation` normalized so `invocation: 'user'` downgrade never falsely loops).
2. **Review Required Before Overwrite:** `checkUpdates()` never mutates IDB directly; it returns `PendingUpdate` records surfaced in `UpdateCard`. Applying an update opens `ReviewDialog` showing monospace LCS line diff (`diff.ts`) plus every new capability (`+2 new capability(ies)` confirmed visually in Playwright screenshots `02-update-card.png` and `03-update-diff-review.png`).
3. **HTTPS & Zip-Bomb Protections on Update Fetch:** Updates route through `fetchPackage()` (`credentials: 'omit'`, HTTPS-only / localhost E2E, `parseZipPackage` 2 MB + 20-file limits).

## Result
PASS — Updates surface line diffs and escalated MCP/tool capabilities for explicit confirmation prior to saving.
