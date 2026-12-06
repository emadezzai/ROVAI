# 017 skill-launch-surfaces — interview decisions

Status: CONFIRMED (owner approved all designs and recommendations, 2026-11-24)

## Goal (restated)
1. User goal: run a skill from where the work is, not only from the side panel.
2. Core problem: context menu, omnibox, inline and NTP entry points are hard-coded and ignore skills.
3. Scope: Medium.

## Decision Ledger

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Section | AC |
|---|---|---|---|---|---|---|---|
| D-00 | Size | — | Medium | — | CONFIRMED | all | — |
| D-01 | Visual direction | "Enterprise, no AI slop" | Text labels in toolbar, no emoji, native menus stay native | — | CONFIRMED | §5 | — |
| D-02 | Global shortcuts | — | 3 static slots `skill-slot-1..3`; keys set by user in Chrome | Chrome cannot add commands at runtime; 3 is a balance between manifest noise and need | CONFIRMED | §6 R3 | AC-04 |
| D-03 | Toolbar cap | — | 4 + More | Wider toolbar covers page text | CONFIRMED | §6 R3 | AC-03 |
| D-04 | Default surfaces for built-ins | — | Explain/Translate/Summarize on inline + selection menu | Keeps today's behaviour | CONFIRMED | §7 | — |
| D-05 | Should the NTP pinned row exist if NTP is replaced off? | — | Hidden when NTP override is disabled | — | CONFIRMED | §5 | — |
