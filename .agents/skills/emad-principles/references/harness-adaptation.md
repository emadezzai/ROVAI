# Harness adaptation

pstack was written for Cursor. Emad runs on any host that loads `.agents/skills` (Kilo, Codex, Claude Code, Cursor). Apply this table whenever a generated Emad skill still carries pstack wording. The table changes how a term is executed, never what the skill requires.

| pstack wording | In Emad |
|---|---|
| `Task`, `subagent_type: generalPurpose`, `poteto-agent`, `comment-sicko`, `readonly: true/false`, `run_in_background`, `environment: "cloud"/"local"` | The host's subagent facility (Kilo `task` with `general` or `explore`, Cursor and Claude Code `Task`, Codex subagents). A read-only role is an explore or read-only agent. A role that must write or use tools is a general agent. Background and cloud execution apply only when the host offers them; otherwise run sequentially. |
| No subagent facility at all | Run the role yourself in a separate pass, record `isolation: none` in `03-execution-log.md`, and flag every independence claim that depended on it as `single-agent`. |
| Model slugs, `code-model`, `judgment-model`, `inherit-parent`, `auto`, `-fast` | Roles are read from the Model roles section of `emad-project/PROJECT.md` (written by `emad-setup`). `code-model` is the `code` role, `judgment-model` is the `judgment` role. A missing role or the value `inherit-parent` or `auto` means: omit the model parameter and run on the host's default. Never invent or guess a model name. "Fast" and "standard speed" and "reasoning level" apply only when the host exposes them; otherwise ignore them. |
| Cross-family diversity ("a different model family", `claude-*`, `grok-*`, `composer-*`) | Use the families listed in Model roles. With a single available family, run the lanes on it with distinct prompts and record `diversity: single-family` in the report. |
| `AskQuestion` | The host's question tool, used only for genuine product or preference calls (see Autonomy in `emad-principles`). |
| `/loop`, `/loop 1h` | The host's recurring scheduler (Kilo `cron_create` or `schedule_wakeup`, Cursor `/loop`). The notation `/loop <interval>` stays inside plan skeletons because `scripts/check-plan.mjs` requires it. |
| `agent-transcripts/`, `~/.cursor/projects/<slug>/...` | The host's conversation history for this workspace only (Kilo `kilo_local_recall`). Never read another workspace's history. When the host has none, say so and work from `emad-project/` files and git history. |
| `create-skill` (Cursor built-in) | Author `SKILL.md` directly under the Emad conventions (frontmatter, `agents/openai.yaml`, the footer generated from `tools/workflow_catalog.py`) and run `python3 tools/validate_kit.py`. See `emad-playbooks` `playbooks/authoring-a-skill.md`. |
| `deslop` skill from `cursor-team-kit`, `/deslop` | `emad-clean-code-guard`. |
| `control-ui`, `control-cli`, "the control skill" | The project's verification skill `emad-verify-<app>` (see `emad-create-verification-skill`); otherwise `emad-live-testing` for browsers, or a direct drive of the CLI or API per `emad-verification`. |
| Cursor built-in `babysit` skill | Not present in Emad. `emad-playbooks` `playbooks/babysit.md` is the only babysit procedure. |
| Bugbot, "agentic security review" | Any automated reviewer of the forge in use. The skeptical triage in `emad-playbooks` `references/bugbot-triage.md` applies unchanged. |
| Origin CLI (`origin pr ...`) | Optional alternative to `gh`. Use it only when `command -v origin` succeeds; `gh` is the default. |
| MCP discovery through the `mcps/` directory | The host's tool listing. |
| `.cursor/skills`, `~/.cursor/skills`, `~/.cursor/plugins`, plugin cache | `.agents/skills` (project), `~/.agents/skills` (user). Never edit `vendor/`. Generated skills change only through `tools/pstack_overrides/`, the transform in `tools/pstack_catalog.py`, then `python3 tools/assemble_upstream.py`. |
| `poteto-mode`, `poteto-agent`, `/setup-pstack`, `pstack-models.mdc` | `emad-principles`, `emad-setup`, and the Model roles section of `emad-project/PROJECT.md`. |
| Commit and PR cadence ("commit each unit", "open the PR early") | Emad commits, pushes and opens PRs only when the user asks. Verify and log each unit without committing; the PR playbooks run only on an explicit request. |
| Language of replies and files | Arabic for replies and every file under `emad-project/`; see the footer of each skill. |
