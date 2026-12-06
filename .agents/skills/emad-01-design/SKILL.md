---
name: emad-01-design
description: "Primary Stage 01 Orchestrator: Interview the user in dependency-ordered decision rounds and create a repository-grounded feature design and acceptance criteria in emad-project. Automatically orchestrates emad-setup, emad-watch, emad-grilling, emad-domain-modeling, emad-how, emad-why, and emad-caveman."
---

# Emad Design — Primary Stage 01 Orchestrator

## Automatic Helper Routing & Integration

You are the primary user-facing orchestrator for Stage 01 (Design). The user only needs to invoke `emad-01-design` (or give an idea via `emad-ask`). Automatically execute all required helper skills within this run without asking the user to invoke internal skills:

1. **Bootstrap & Gate (`emad-setup` + `tools/emad.py`):** On entry run `python3 tools/emad.py enter design [<NNN-slug>]`. If it prints `BLOCKED`, run `emad-setup` first, then re-enter. Read the memories and Learned Rules it prints, plus `emad-project/CONSTITUTION.md`. The design may not contradict a ratified article. A needed exception is raised to the owner as an amendment.
2. **Operating Rules & Token Efficiency (`emad-principles` + `emad-caveman`):** Read `.agents/skills/emad-principles/SKILL.md` and `.agents/skills/emad-caveman/SKILL.md`. Write all files in `emad-project/` in concise, high-signal **English** with zero filler and zero duplicate files.
3. **Stack Profile & UI/UX Craft (`emad-setup/references/stack-profiles.md` + `references/ui-craft.md`):**
   - Load the project's active stack profile(s) (`nextjs-react`, `typescript-node`, `python-web-api`, `odoo-erp`, `go-service`, `rust-service`, `php-laravel`, `relational-db`).
   - Whenever the feature includes any frontend or user interface surface, automatically apply `references/ui-craft.md` (`impeccable` surface modes, `image-to-code` visual reference & extraction discipline, hero minimalism, anti-nested-box layout, and the 8-state interactive/accessibility matrix).
4. **Codebase Grounding (`emad-how` + `emad-why`):** Spawn parallel subagents (using `emad-caveman` `cavecrew-investigator` output compression) to map existing subsystems, runtime flows (`emad-how`), and historical constraints (`emad-why`).
5. **Prompt Sharpening, Goal Restatement & Interview (`emad-grilling` + `emad-domain-modeling`):** Restate the goal in 3 sentences, sharpen ambiguous briefs, run dependency-ordered decision rounds, and maintain the domain glossary and ADRs.
6. **Enterprise Venture, Market/Competitor Recon, 100+ Question Ideation & Multi-Feature Engine (`references/enterprise-venture-engine.md`):** Whenever the user brings a large project, commercial venture, startup idea, or selects **Large / Mega (Enterprise Venture)** at `D-00`, automatically load `references/enterprise-venture-engine.md` to run deep market & competitor teardowns (`search_web`), expand the seed idea into 30–100+ forged feature candidates across 12 creative lenses and 6 executive personas, conduct a deep progressive interview (up to 100+ chained questions across 12 enterprise domains or `[ASSUMPTION]` fast-drafting on demand), generate the comprehensive `emad-project/000-venture-blueprint/` reports, AND spawn a dedicated numbered folder and specification file (`emad-project/<NNN-feature-slug>/<NNN>-<feature-slug>-design.md`) for **every single feature** in the venture.
7. **Empirical Prototyping (`emad-playbooks` `prototype`):** When a question is an observable technical fact rather than a user preference, run a quick experiment instead of asking the user.
8. **Video Input Analysis (`emad-watch`):** When the user shares a video URL, Loom, screen recording, or local video file, invoke `emad-watch` to extract visual scenes and transcript, present a detailed breakdown in chat, and **wait for human confirmation before beginning design editing** (recording observations in `01-interview-decisions.md`).
9. **Reverse Engineering & App/Feature Deconstruction (`emad-reverse`):** Run `python3 tools/emad.py route "<request>"` (the router already did, if you came through `emad-ask`). When it returns `reverse_required: true` or a non-null `external_reference` (for example "like in Trello" or "Shopify has", in English or Arabic), reverse deconstruction is **mandatory**, even if the user never said "reverse". The same applies whenever the user asks to reverse-engineer, deconstruct, clone, port, or rebuild a feature or concept. Invoke `emad-reverse` and first triage the available source in Round 1:
   - **Local binary, package, or source sample:** Automatically run `emad-reverse` (`python3 tools/reverse_gate.py route` + `case-init --preset offline-sample` + `verify-case --require-strict`) to extract verified `Evidence -> Finding -> Path` capabilities, user flows, data contracts, and constraints.
   - **Video / screen recording:** Run `emad-watch` first to extract scenes and transcript before designing.
   - **Live web app or remote API:** Initialize `scope.md` with `auth.status=pending`, present the exact target and read-only scope, and **STOP for explicit human approval** before probing any external target.
   - **Named app but no artifact:** Automatically inspect available public product documentation, screenshots, and demos for the referenced feature. Record what is observed and what remains unknown; request a sample or access only when public evidence is insufficient. Do not probe a live target without its scope gate.
   - **Conceptual reference only:** Design from the stated functional behavior and target-project architecture.
   - Translate extracted behavior into clean, project-native design inside `01-interview-decisions.md` and `<NNN>-<slug>-design.md` (never blind code copying).
   - If an external app feature is referenced, record `- Reverse required: YES` and the single `work/<case>` path in the design. Carry that same path into `02-architecture.md` and `03-verification-report.md`; validation fails when any handoff is missing.

---

## Mission & Non-Duplicative Output Contract

Turn a product idea, feature request, or full commercial venture into a confirmed, unambiguous design grounded in market reality and the real repository.

### Output Mode A — Single Feature (`Small` or Single-Feature `Large`)
Produce **ONLY these two canonical English files** inside `emad-project/<NNN-feature-slug>/` (plus updating `emad-project/INDEX.md`):

1. **`01-interview-decisions.md`:**
   - Restated goal, problem statement, and sizing gate (`D-00`).
   - Numbered decision ledger (`D-01`, `D-02`, ...) with exact user answers, constraints, recommendations, and status (`CONFIRMED`, `ASSUMPTION`, `DELEGATED`, `OPEN`).
   - Domain Glossary and Architectural Decision Records (ADRs) produced via `emad-domain-modeling`.
2. **`<NNN>-<feature-slug>-design.md`:**
   - Complete product specification linking every rule to `D-xx` IDs.
   - Scope, user journeys, Mermaid flow/state diagrams, UI/UX surface mode & 8-state matrix (`references/ui-craft.md`), business rules, data/migration invariants, and Acceptance Criteria (`AC-01`, `AC-02`, ... with Risk Classes `R0`–`R4`).
   - **No duplicate architecture files:** System topology, caller usage sketches, low-level API/RPC contracts, and task cards belong strictly to `02-architecture.md` and `02-task-cards.md` in `emad-02-plan`. Never generate separate `01-rfc-*` architecture files that duplicate Stage 02.

### Output Mode B — Large Enterprise Project / Commercial Venture (`Mega / Enterprise Venture` per `references/enterprise-venture-engine.md`)
When scaling a full product or commercial venture, **never squeeze the entire company into one small file**. Produce a **Two-Tier Enterprise Blueprint**:
1. **Master Venture Blueprint Folder (`emad-project/000-venture-blueprint/`):**
   - `00-venture-vision-and-prfaq.md` — Vision, Working-Backwards Press Release, Customer & Internal Stakeholder FAQs, Business Case & Revenue/Pricing Architecture, KPIs & Counter-Metrics.
   - `01-market-and-competitor-report.md` — Named Competitor Teardown, Pricing Packaging Matrix, Competitor 1–3★ Pain Wedges, Reachable Market, and Mermaid Positioning/Value-Chain Diagrams.
   - `02-interview-and-idea-ledger.md` — Complete 100+ Question & Decision Ledger (`D-001`..`D-NNN`), Brainstormed & Forged Feature Catalog (`IDEA-001`..`IDEA-NNN` with `LOCKED` / `PHASED` / `KILLED` verdicts), Ubiquitous Domain Glossary, and Cross-Cutting ADRs.
   - `03-ux-design-and-experience.md` — Unified `DESIGN.md` Visual Identity Tokens + `EXPERIENCE.md` Information Architecture, Screen Tree Diagram, Named-Protagonist Journeys (`UJ-01..UJ-NN`), and Global 8-State Matrix.
   - `04-feature-roadmap-and-catalog.md` — Master Feature Tree (`001-<slug>` .. `NNN-<slug>`), Release Phases (`Phase 1 MVP`, `Phase 2 Growth`, `Phase 3 Enterprise`), Mermaid Feature Dependency Graph (`flowchart TD`), and Revenue Traceability.
   - `06-assumptions-and-experiments.md` — Riskiest assumptions, cheapest disproving test, and kill criterion fixed before each test.
   - `features.json` — Machine-readable catalog (id, slug, phase, `depends_on`, governing `decisions`, lifecycle status); the single source of truth for build order.
   - The `02-interview-and-idea-ledger.md` `Session State` block is the resume point: on every entry read it and continue from `Next question`; the interview ends on decision coverage (all 12 domains `COVERED`/`ASSUMED`, zero `OPEN` contradictions), never on a question count.
2. **Dedicated Folder & Full Specification File for EVERY Feature (`emad-project/001-<feature-slug>/`, `002-<feature-slug>/`, ..., `<NNN>-<feature-slug>/`):**
   - Scaffolded and auto-registered in `features.json` via `python3 tools/new_feature.py --venture <slug-1> <slug-2> ...`.
   - Every single feature gets its own `01-interview-decisions.md` and its own comprehensive `<NNN>-<feature-slug>-design.md` (with Mermaid diagrams, UI 8-state table, business rules, data invariants, instrumentation, and `AC-01..AC-NN`), registered in `emad-project/INDEX.md` in the order printed by `python3 tools/venture.py order`.
3. **Machine Gates (mandatory, Mode B):** After catalog sign-off set `features.json` `status` to `CONFIRMED` and make `python3 tools/venture.py check` print `PASS`. Mark each confirmed feature with `python3 tools/venture.py set <NNN> DESIGNED`. When a decision changes later, run `python3 tools/venture.py stale <D-xxx>` and revisit the listed features. Stage 01 is not complete while any of these commands fails.

Do not write production implementation code in Stage 01. Keep the design status as `DRAFT` during the interview, and mark it `CONFIRMED` only after the user confirms the settled decisions.

---

## Stage 0 — Establish Authority & Feature Folder

1. Read `.agents/skills/emad-principles/SKILL.md`, `emad-project/PROJECT.md`, `emad-project/CODEBASE-MAP.md`, `AGENTS.md`, and `CLAUDE.md` when present.
2. Start a timing span in `emad-project/timesheet.jsonl` using `python3 tools/timesheet.py start --task "<slug>" --skill emad-01-design --owner design --human-estimate-minutes <min> --estimate-source "AI estimate: ordinary developer design & discovery"`.
3. **Authoritative Ground Truth:** Treat the actual source code in the workspace as the sole source of reality. Never assume a route, model, or component exists or is missing based on stale docs alone.
4. Inspect `emad-project/INDEX.md`. Reuse an existing `<NNN-slug>` folder if continuing that feature; otherwise create the next numbered folder via `python3 tools/new_feature.py <feature-slug>`.
5. **Pre-Editing Video Confirmation Gate (`emad-watch`):** If the user provides a video URL or local video file and its breakdown has not yet been confirmed, immediately run `.agents/skills/emad-watch/SKILL.md`, present the detailed video contents in chat, and **PAUSE for explicit human confirmation** before creating or editing any design artifacts.

---

## Stage 1 — Parallel Codebase Research (`emad-how` & `emad-why`)

Maximize speed by exploring independent areas in parallel using `cavecrew-investigator` subagent output compression:

- Locate entry points, routes, navigation, UI components, design tokens, state stores, and API clients.
- Locate backend controllers, services, domain logic, validation, database models, migrations, and background jobs.
- Locate authentication, authorization, role/permission checks, tenant/company scoping, and audit logs.
- Locate existing test harnesses, fixtures, browser test setups, and verification scripts (`.agents/skills/emad-verify-*/SKILL.md`).
- Run `emad-how` on subsystems touched by the request, and `emad-why` when modifying existing behavior so prior constraints (`Preserve / Change / Avoid / Risk`) are captured.
- Summarize the **Current State** with exact `file:line` references. Never ask the user questions that codebase inspection already answers.

---

## Stage 2 — Classify Project Shape, Stack Profile & UI Surface Mode

Select the primary shape from `references/qoder-design-structures.md`, `references/design-outline.md`, and `.agents/skills/emad-setup/references/stack-profiles.md`:

| Project Shape | Design Emphasis |
|---|---|
| **Backend / API Service** | Endpoints, auth, domain rules, persistence invariants, idempotency, background jobs |
| **Frontend Application** | Surface mode (`Persuade`/`Operate`/`Read`/`Experience`), routes, 8-state UI matrix, anti-nested-box layout, accessibility |
| **Full-Stack Application** | Complete end-to-end user action → UI state → API → domain → DB → UI feedback loop |
| **Odoo ERP Application** | Addons, models, `ir.model.access.csv`, record rules, XML views/actions, company context, ORM |
| **CLI / TUI Tool** | Command/flag tree, stdin/stdout/stderr contracts, exit codes, config resolution |
| **Library / SDK / Kit** | Public surface, input/output contracts, compatibility, extension points, validation tools |
| **Desktop / Mobile App** | Process/IPC boundaries, offline/sync states, permissions, native integration |

When the feature is visually important (landing page, hero, redesign, or new product UI) and image generation is available, follow the **Image-First Visual Reference Rule** in `references/ui-craft.md`: generate section-specific visual references first and extract typography, spacing, hierarchy, and color tokens before locking the UI spec.

---

## Stage 3 — Dependency-Aware Grilling Interview & Enterprise Venture Expansion (`emad-grilling` + `enterprise-venture-engine.md`)

Read `.agents/skills/emad-grilling/SKILL.md`, `.agents/skills/emad-domain-modeling/SKILL.md`, and (for Large / Mega projects) `references/enterprise-venture-engine.md` fully.

1. **Restate & Sharpen First:**
   - State in 3 concise sentences: (1) User Goal, (2) Core Problem, and (3) Expected Scope (Single Feature vs. Multi-Feature Venture).
   - If the prompt is vague or exploratory, apply `emad-grilling` and `references/enterprise-venture-engine.md` to surface what a senior domain expert and co-founder would require before building.
2. **Size & Working Mode Gate (`D-00`):**
   - Ask or confirm project size and working mode (`D-00`):
     - **Small (Single-Session Feature):** ~3–4 questions in 1 round → 1 feature folder (`emad-project/<NNN-slug>/`).
     - **Large (Multi-Slice Feature / Epic):** Dependency-ordered rounds across 8 axes → 1 comprehensive feature folder (`emad-project/<NNN-slug>/`).
     - **Mega / Enterprise Venture (Full Product / Commercial Venture):** Activates `references/enterprise-venture-engine.md` → Autonomous Market & Competitor Teardown (`01-market-and-competitor-report.md`) + Divergent 30–100+ Feature Ideation & Multi-Persona Forge + Deep Progressive Discovery across **12 Enterprise Domains (50–100+ chained questions in batches of 5–8 per turn, where every answer sparks new feature ideas)** → produces `000-venture-blueprint/` AND spawns a dedicated folder & specification file (`001-<slug>` .. `NNN-<slug>`) for **every single feature**!
   - Also offer the **Steering Stance**:
     - **Coaching & Idea Expansion (Default):** Walk through rounds interactively, suggesting competitor wedges and new feature ideas at each step.
     - **Fast `[ASSUMPTION]` Mode:** Draft remaining domains/decisions immediately using best-practice defaults tagged `[ASSUMPTION]` for rapid user review.
3. **Compute the Decision Frontier (8 Axes for Single Feature / 12 Enterprise Domains for Ventures):**
   - For **Single Features**, map unresolved choices across:
     1. Product goal & measurable outcome
     2. Scope inclusions, explicit YAGNI exclusions (`emad-ponytail`), and phase boundaries
     3. Actors, roles, permissions, and tenant boundaries
     4. Primary & alternate user journeys, UI surface mode (`Persuade` / `Operate` / `Read` / `Experience`), and failure recovery
     5. Business rules, thresholds, state transitions, and idempotency
     6. Data identity, source of truth, retention, and backward-compatible migration expectations
     7. Target environment policy (`development`, `staging`, or `production` — production is always write-BLOCKED)
     8. Observable acceptance scenarios and risk classes
     9. Non-functional requirements: expected load, response-time budget, data volume/retention, availability, audit/logging, privacy/compliance, and cost ceiling (offer `[ASSUMPTION]` defaults; owners rarely know these)
   - For **Mega / Enterprise Ventures**, walk the **12 Enterprise Discovery Domains (`Q001–Q105+`)** in `references/enterprise-venture-engine.md` (Vision/PRFAQ, Revenue/Pricing/Billing, Personas/Multi-Tenancy/RBAC, Core Functional Epics, Protagonist Journeys, UX `DESIGN.md`+`EXPERIENCE.md`, Domain Glossary/State Machines, AI/Search/Integrations, Admin Backoffice/Analytics/Audit, Growth/Notifications/Referrals, Security/Compliance/Queues, and Phased Feature Catalog Sign-Off).
   - Ask only the current **frontier** (5–8 chained questions per round in Enterprise mode) with a progress header (`Enterprise Discovery · Domain M/12 · N Decisions Locked · F Features Discovered`).
   - Prefer the host's native multiple-choice question tool (`ask_question`) when available. Put the recommended option first, prefixed with `(Recommended)` and a 1-line tradeoff.
   - Pause the timesheet span while waiting for user input, and resume when the user replies.

---

## Stage 4 — Maintain the Decision & Idea Ledger (`01-interview-decisions.md` / `02-interview-and-idea-ledger.md`)

After each interview round, immediately persist all answers, `[ASSUMPTION]` picks, and newly sparked feature ideas to disk in concise English (`01-interview-decisions.md` for a single feature, or `000-venture-blueprint/02-interview-and-idea-ledger.md` during an Enterprise Venture session):

| ID | Question | User Answer | Exact Constraint | Recommendation & Tradeoff | Status | Target Feature / Section | AC IDs |
|---|---|---|---|---|---|---|---|

- In Enterprise Venture mode, also maintain the **Brainstormed & Forged Feature Idea Table (`IDEA-001`..`IDEA-NNN`)** with `LOCKED (Phase 1 MVP)` | `LOCKED (Phase 2/3)` | `KILLED (Reason)` verdicts.
- Include a **Domain Glossary** (ubiquitous language terms and exact definitions) and **Architectural Decision Records (ADRs)** for cross-cutting choices (`emad-domain-modeling`).
- Link every decision `D-xx` to its target feature/section and `AC-xx`. No blocking decision may remain `OPEN` when marking the design `CONFIRMED`.

---

## Stage 5 — Write the Canonical Feature Design(s) (`<NNN>-<slug>-design.md` & `000-venture-blueprint/`)

- **In Enterprise Venture Mode (`Mega`):**
  1. Complete all 5 Master Venture Blueprint files in `emad-project/000-venture-blueprint/` (`00-venture-vision-and-prfaq.md`, `01-market-and-competitor-report.md`, `02-interview-and-idea-ledger.md`, `03-ux-design-and-experience.md`, `04-feature-roadmap-and-catalog.md`) with Mermaid diagrams (`flowchart TD`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`).
  2. Run `python3 tools/new_feature.py --venture <slug-1> <slug-2> ...` to create a dedicated numbered folder (`001-<slug-1>`, `002-<slug-2>`, ..., `<NNN>-<slug-N>`) for **every locked feature** in the catalog.
  3. Write `01-interview-decisions.md` and a complete, self-contained `<NNN>-<slug>-design.md` inside **each** feature folder!

- **For Every Feature Design File (`emad-project/<NNN-slug>/<NNN>-<slug>-design.md`):**
  Write in concise, high-signal English (`emad-caveman` density, zero fluff):
  1. **Header & Executive Summary:** Feature ID, Phase (`Phase 1 MVP` | `Phase 2` | `Phase 3`), Status (`DRAFT` | `CONFIRMED`), Date, Active Stack Profile(s), Revenue/Product Goal, and Decision Ledger link.
  2. **Current Codebase Baseline & Feature Dependencies:** Verified entry points, existing modules (`file:line`), upstream prerequisite features (`00X-...`), downstream consumer features, and `Preserve / Change / Avoid / Risk` constraints.
  3. **Scope & YAGNI Boundaries:** In-scope behavior and explicit exclusions (`emad-ponytail`).
  4. **User Journeys, Mermaid Diagrams, UI Craft & 8-State Matrix (`references/ui-craft.md`):**
     - Step-by-step flows from entry point to final visible outcome + Mermaid flow/sequence/state diagrams.
     - Surface Mode (`Persuade`, `Operate`, `Read`, or `Experience`), typography/spacing hierarchy, anti-nested-box layout rules, and extracted visual reference notes (when applicable).
     - State table: `State | Trigger | Visible UI / Output | Permitted Actions | Persistence / Side Effect | Failure Recovery` covering initial loading, empty, populated, in-flight mutation, validation error, network failure, permission denied, and keyboard/focus accessibility.
  5. **Business Rules, Implicit Requirements & Data Invariants:**
     - Exact domain rules, state transitions, ownership/permissions, tenant isolation, billing/quota enforcement, concurrency/idempotency rules, resource cleanup, and data retention linked to `D-xx`.
  6. **Acceptance Criteria & Risk Classification (`AC-01`..`AC-NN`):**
     - Write each criterion in concrete `AC-NN: <Title> — Given ... When ... Then ...` format (note the `AC-NN:` prefix parsed by `tools/validate_feature.py`).
     - Cover happy paths, permission/quota boundaries, and negative/edge paths.
     - Tag every AC with its Risk Class (`R0`–`R4` per `emad-verification`) and highest observable test seam.
  7. **Non-Functional Requirements:** Load, latency budget, data volume/retention, availability, audit/logging, privacy, and cost ceiling, each measurable and linked to `D-xx` (or `[ASSUMPTION]`).
  8. **Owner Summary (plain English):** 5-8 lines a non-developer can approve: what the user will see, what data changes, what is out of scope, and how we will prove it (screenshot / record before-after).
  9. **Traceability Matrix:** `Decision ID (D-xx) → Design Section → AC ID (AC-xx) → Risk Class (Rx) → Target Verification Level (Vn)`.

---

## Stage 6 — Verification & Handoff to `emad-02-plan`

1. Verify every `D-xx` constraint is accurately reflected in `<NNN>-<slug>-design.md` (across all generated feature folders) and every `AC-NN:` has a risk class.
2. Confirm the design honors every `CONSTITUTION.md` article and Learned Rule, and list any amendment requested.
3. Update `emad-project/INDEX.md` with `000-venture-blueprint` (when in Venture mode) and every feature row (`001`..`NNN`) in dependency order, showing status (`DRAFT` or `CONFIRMED`), design path, and `Verification` set to `planned R-class per AC`.
4. Stop the timesheet span via `python3 tools/timesheet.py stop <span_id>`.
5. Record any durable decision or preference learned in the interview with `python3 tools/memory.py add --type decision|preference ...` (only what is not already in the design/ADRs).
6. Present the Owner Summary and the concise summary block and, once confirmed by the user, hand off directly to `emad-02-plan`.

## Emad output and next step

**Primary Stage 01 — Product Discovery, UI Craft & Feature Design.** Output: 01-interview-decisions.md and NNN-slug-design.md with UI 8-state matrix and AC risk classes.

- **On pass:** Once the user confirms the decisions and `<NNN>-<slug>-design.md` is marked CONFIRMED, advance to `emad-02-plan`.
- **On gap/fail:** If material product decisions remain OPEN or unconfirmed, continue the interview via `emad-grilling` and do not start Plan.

- Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time; automatically execute applicable helpers within the current stage without asking the user to pick internal skills.
- Record start, pause, resume, and stop in `emad-project/timesheet.jsonl` via `tools/timesheet.py` with measured AI working time and an explicit ordinary-developer human estimate.

### Output & Token Discipline

- All files written to `emad-project/` and all technical artifacts must be in concise **English** (`emad-caveman` & `emad-ponytail` discipline: zero fluff, zero duplicate files).
- **Human-Gated GitHub Push:** Never execute `git push` automatically; always run all pre-push checks first and wait for explicit human approval ("Okay, push").
- End every orchestrator run with this concise summary block only:

```text
## Summary
- Status: DONE | IN_PROGRESS | BLOCKED (reason)
- Next step: <concrete next action + owning stage (`emad-01-design` | `emad-02-plan` | `emad-03-action`)>
- Timing: AI actual <duration>; Human actual <duration or N/A>; Human estimate <minutes + basis>; Ledger `emad-project/timesheet.jsonl`
- Ready for next stage: YES | NO — <reason>
```

State the actual verified artifact paths before handing off; a handoff note is never a substitute for executed evidence.
