# Mandatory Skill Timing and Timesheet

Read this reference at entry to every skill, including `emad-setup` and nested helpers. Use the stdlib CLI `python3 tools/timesheet.py --help` for start/pause/resume/stop/report commands. Start a span before work, pause for user/external waits, resume when working again, and stop on completion or blocked handoff. Never fabricate durations or retrospective timestamps.

## What to Record

- **Canonical ledger:** `emad-project/timesheet.jsonl`. Every invocation records an `id`, `task`, `skill`, `owner` (`setup`, `design`, `plan`, `action`), `actor` (`ai` or `human`), optional `parent` ID for nested helpers, and timestamped events.
- **AI actual time:** Measured elapsed working intervals of the agent (including tool runs), excluding paused user waits.
- **Human actual time:** Recorded only when real human working intervals are observed or reported; waiting for user reply is never counted as human work.
- **Human estimate:** Estimated minutes for a competent developer working at an ordinary pace without AI acceleration (`human_estimate_minutes` and `estimate_source`, e.g., `AI estimate — ordinary developer: 15m reading + 30m implementation + 15m tests`). Keep estimates strictly separate from actual time.
- **Interval union:** Parent and child spans overlap; `tools/timesheet.py report` computes exclusive task time and union wall time so nested or parallel subagents are never double-counted.
