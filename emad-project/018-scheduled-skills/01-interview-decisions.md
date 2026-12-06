# 018 scheduled-skills — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: "run skill X every weekday at 08:30" and find the result later.
2. Core problem: schedules take free text only, have no time of day, no settings UI, no result history.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Kit rules; notification has no content | — | CONFIRMED | §5 | — |
| D-02 | Missed runs | — | Show as Missed + Run now; no auto catch-up | Prevents a burst of runs after a weekend | CONFIRMED | §6 R2 | AC-02 |
| D-03 | Failure handling | — | Auto-pause after 3 | Avoids silent repeated failures | CONFIRMED | §6 R3 | AC-03 |
| D-04 | Where runs execute | — | Background tab in minimized window | Doesn't steal focus; costs memory while running | CONFIRMED | §6 R5 | — |
| D-05 | Minimum interval | — | 15 min | Cost + site rate limits | CONFIRMED | §6 R1 | AC-07 |
| D-06 | Runs when Chrome is closed | — | Out | No backend; would need a cloud runner | CONFIRMED | §2 | — |
