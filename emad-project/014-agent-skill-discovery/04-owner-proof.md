# 014-agent-skill-discovery — Proof for the owner

Status: READY

## What you asked for

Let the assistant automatically discover and pick the right skill for a plain request (without having to type a `/slash` command), show which skill it chose above the answer, and let you switch skills or manage who can run each skill in Settings.

## What changed

- **Automatic skill matching:** When you send a normal message or run an agent task, the assistant sees a short list of eligible skills and loads the full instructions on demand when one matches.
- **Clear attribution & one-click Change:** Answers picked by a skill show a quiet `Using skill [Name] · Change` header before the reply starts; clicking **Change** lets you rerun with another skill or **No skill** while keeping the first answer collapsed in history.
- **Per-skill visibility control:** In Settings → Skills, each skill now has a **Who can run it** setting (`You and the agent`, `Only you`, `Only the agent`), a live preview of what the assistant sees, and validation requiring at least 40 characters of description when the assistant can pick it.
- **Clean line icons & updated slash menu:** Emoji icons were replaced with a uniform line-icon set across the slash menu, message tags, and Settings, with `Recent` / `All skills` grouping and an inline create prompt when no skill matches.
- **Graceful fallback:** If a skill is deleted or disabled while a turn is running, a clear banner explains that the default assistant finished the answer.

## See it yourself

![screen](./verification/01-ac01-agent-picks/screenshot.png)
![screen](./verification/02-ac02-user-only/screenshot.png)
![screen](./verification/03-ac03-change/screenshot.png)
![screen](./verification/05-ac05-validation/screenshot.png)
![screen](./verification/06-ac06-removed/screenshot.png)
![screen](./verification/07-ac07-icons/screenshot.png)
![screen](./verification/08-ac08-agent-path/screenshot.png)

## The proof

### Records before and after

**05-ac05-validation** — expected `unchanged`, result **PASS**

```diff
```

### Checks that ran

| Check | Result | Log |
|---|---|---|
| `cd ROVAI && SCREENSHOT_DIR=/tmp/rovai-014-shots PLAYWRIGHT_JSON_OUTPUT_NAME=../emad-projec` | ✅ passed (exit 0) | verification/01-ac01-agent-picks/run.log |
| `cd ROVAI && SCREENSHOT_DIR=/tmp/rovai-014-shots PLAYWRIGHT_JSON_OUTPUT_NAME=../emad-projec` | ✅ passed (exit 0) | verification/01-ac01-agent-picks/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/skills.test.ts` | ✅ passed (exit 0) | verification/02-ac02-user-only/run.log |
| `cd ROVAI && npx vitest run tests/unit/skill-attribution.test.tsx` | ✅ passed (exit 0) | verification/03-ac03-change/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/router.test.ts && ` | ❌ failed (exit 2) | verification/04-ac04-catalog-cap/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/router.test.ts tes` | ❌ failed (exit 1) | verification/04-ac04-catalog-cap/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/router.test.ts tes` | ✅ passed (exit 0) | verification/04-ac04-catalog-cap/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/skills-settings.te` | ✅ passed (exit 0) | verification/04-ac04-catalog-cap/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts tests/unit/skills-settings.tes` | ✅ passed (exit 0) | verification/05-ac05-validation/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-catalog.test.ts tests/unit/skill-attribution.` | ✅ passed (exit 0) | verification/06-ac06-removed/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts tests/unit/skills.test.ts && n` | ❌ failed (exit 1) | verification/07-ac07-icons/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts tests/unit/skills.test.ts && n` | ✅ passed (exit 0) | verification/07-ac07-icons/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts tests/unit/skills.test.ts test` | ❌ failed (exit 2) | verification/07-ac07-icons/run.log |
| `cd ROVAI && npx vitest run tests/unit/skills-schema.test.ts tests/unit/skills.test.ts` | ✅ passed (exit 0) | verification/07-ac07-icons/run.log |
| `cd ROVAI && npx vitest run tests/unit/agent-loop-formal.test.ts tests/unit/chat-tool-loop.` | ✅ passed (exit 0) | verification/08-ac08-agent-path/run.log |

## How to check it yourself

1. Open the ROVAI Side Panel on any page and type a plain request like `turn this PR into release notes` (or any enabled skill topic) without `/`. Confirm `Using skill ... · Change` appears above the answer.
2. Click **Change** → **No skill** and confirm the previous answer collapses while the default assistant answers below.
3. Type `/` in the Side Panel to see the grouped slash menu with crisp line icons (no emoji), `tools`/`manual` markers, and keyboard hints pinned at the bottom.
4. Open ROVAI Settings → **Skills**, click **New skill**, enter a short description (<40 chars) with **You and the agent** selected, and click **Create skill** to see the inline error and focus jump to the description field.

## Security

Checked via `tools/security_gate.py` during `emad.py finish 014-agent-skill-discovery` (fenced skills catalog prompt-injection neutralization, server-side `use_skill` eligibility check, and per-step tool scoping verified).

## Not verified / risks

- Live external LLM provider calls (`MINIMAX_API_KEY` / Anthropic) were not invoked; end-to-end extension flows ran against the local deterministic Anthropic SSE server (`fake-llm.ts`).
