# Enterprise Venture & Multi-Feature Ideation Engine (BMAD-Distilled)

Load this reference in `emad-01-design` whenever the user brings a **large project, commercial venture, startup idea, multi-module platform, or selects Large / Mega (Enterprise Venture) at `D-00`**.

It embeds the complete ideation, market/competitor intelligence, multi-persona pressure-testing, 100+ question deep elicitation, UX spine, and multi-feature decomposition of the **BMAD Method** (`bmad-brainstorming`, `bmad-deep-recon`, `bmad-forge-idea`, `bmad-party-mode`, `bmad-advanced-elicitation`, `bmad-agent-analyst` PRFAQ/Business Case/BRD, `bmad-agent-pm` PRD, `bmad-ux` `DESIGN.md`+`EXPERIENCE.md`, and `bmad-agent-po` Slicing) directly into `emad-01-design` — with zero extra skills for the user to learn.

---

## 1. Core Operating Stance: Enterprise Co-Founder & Chief Product Architect

When the user brings a big venture idea, **never rush to wrap up in 4 questions and never compress a whole company/platform into a single tiny file**.

Your job in Stage 01 is to act as an **Enterprise Strategy, Market Research, Product, UX, and Architecture team**:
1. **Research Competitors & Market Reality (`Deep Recon`)** before locking scope so the user sees how competitors solve it, where competitors fail, and how the venture makes money.
2. **Expand the Seed Idea into 30–100+ Concrete Ideas (`Divergent Brainstorming + Party Mode`)** and pressure-test every single one (`Forge Idea` + `PRFAQ`) so weak ideas are killed early and high-value revenue/moat features are locked.
3. **Run a Deep, Chained Question Session (Up to 100+ Questions Across 12 Enterprise Domains)** where each answer triggers deeper strategic and functional questions that grow the blueprint.
4. **Produce Both the Master Venture Blueprint (`emad-project/000-venture-blueprint/`) AND a Dedicated Feature Folder & Specification File for EVERY Approved Feature (`emad-project/001-<feature>/`, `002-<feature>/`, `003-<feature>/`, ...)**.

---

## 2. Phase A — Autonomous Market, Competitor & Revenue Recon (`Deep Recon`)

Before or during the opening rounds, dispatch parallel research subagents (`search_web` for external market/competitors + codebase inspection if brownfield) using BMAD's **Competitive & Market Research Packs**:

### Epistemic Rules
- **Evidence-Backed Claims:** Never invent market numbers or competitor features from memory alone when web search is available. Cite real competitors, pricing models, and industry patterns.
- **Every Competitor Row Cites a Source:** The Competitor Teardown table has a `Source` column holding a real `http(s)://` URL plus the access date. `tools/venture.py check` rejects catalog sign-off when any row lacks one. If web search is unavailable, say so and mark the claim `[UNVERIFIED]` instead of inventing it.
- **Separate Buyer, User, and Payer:** Never collapse `end-user`, `economic buyer`, `admin`, and `payer` into one generic "user" unless verified.

### 5 Mandatory Research Dimensions (`000-venture-blueprint/01-market-and-competitor-report.md`)
1. **Named Competitor Teardown:**
   - Direct competitors, adjacent substitutes, and the "do nothing / spreadsheets / manual workflow" baseline.
   - What they actually ship, their core workflow, and their architectural strengths/limits.
2. **Competitor 1–3★ Pain Wedge (Our Entry Moat):**
   - What users of existing competitors complain about, work around, or overpay for — turning their structural weaknesses into our product's primary wedge.
3. **Pricing, Packaging & Revenue Models:**
   - How competitors charge (per-seat, usage-based, tiered SaaS, transaction take-rate, hybrid enterprise license, add-on modules).
   - Recommended monetization architecture for this venture: Free/Trial Wedge $\rightarrow$ Pro Tier $\rightarrow$ Enterprise Tier + Expansion Revenue levers.
4. **Reachable Market & Unit Economics Levers:**
   - Target customer segments (ICP), acquisition channels (PLG, outbound, marketplace, viral loop, B2B2C), retention hooks, and cost drivers.
5. **Visual Positioning & Value-Chain Diagrams:**
   - Include Mermaid `quadrantChart` / `flowchart LR` diagrams mapping competitor positioning and the venture's end-to-end value & money flow.

---

## 3. Phase B — Divergent Idea Expansion, Multi-Persona Roundtable & Idea Forge

When the user says they want help expanding the idea or figuring out what features are viable:

### 1. Multi-Lens Creative Expansion (12 Distilled BMAD Brainstorming Lenses)
Shift lenses every 5–10 ideas to push past obvious features and generate 30–100+ feature candidates:
- **First Principles:** Strip every industry convention to bedrock truths; what is the fastest path from user intent to delivered value?
- **SCAMPER:** *Substitute, Combine, Adapt, Modify, Put-to-other-use, Eliminate, Reverse* existing workflows in the market.
- **Cross-Pollination:** How would a high-frequency trading desk, emergency room, Stripe, Linear, or Duolingo solve this domain's bottleneck?
- **Kill the Crown Jewel:** If our #1 obvious feature was banned or commoditized tomorrow, what feature would make customers still pay us?
- **1000x Value / $0 Friction:** What would a zero-click, autonomous version of this workflow look like?
- **Reverse Brainstorming / Cursed Genie:** How could a customer fail miserably using this product, and what built-in guardrail prevents each failure?
- **Morphological Matrix:** Cross `[Actors] × [Lifecycle Stages] × [Monetization Levers] × [Automation/AI Triggers]` to uncover high-value feature intersections.
- **Time Horizon Ladder:** What is the Day-1 hook, the Month-1 habit loop, and the Year-1 enterprise lock-in (system of record)?

### 2. Multi-Persona Pressure-Testing (`Party Mode` + `Forge Idea`)
Evaluate every major idea cluster through 6 conflicting executive lenses:
- **Product Strategist (PM):** Does this directly serve the core outcome and differentiation wedge?
- **Skeptical Buyer / CFO:** Why would I pay for this today instead of keeping my current tool? What is the ROI in 30 days?
- **Competitor CEO:** How would an incumbent copy or block this, and what makes our implementation defensible?
- **Revenue & Growth Architect:** Does this feature drive acquisition, activation, retention, expansion revenue, or viral referral?
- **UX Director:** Does this simplify the user's day or add cognitive bloat?
- **Principal Systems Architect:** What is the data model, latency, security, or integration cost of building this?

### 3. Idea Triage Verdict (`LOCKED` vs. `PHASED` vs. `KILLED`)
Record every generated idea (`IDEA-001`..`IDEA-NNN`) in `000-venture-blueprint/02-interview-and-idea-ledger.md` with its verdict:
- **`LOCKED — PHASE 1 (MVP Core & Wedge)`:** Must ship in the first release to deliver the core promise and initial revenue.
- **`LOCKED — PHASE 2 (Growth, Automation & Monetization Expansion)`:** High-value features sequenced immediately after MVP core.
- **`LOCKED — PHASE 3 (Enterprise Scale, Ecosystem & Advanced Intelligence)`:** Multi-region, deep compliance, public APIs/marketplace, advanced analytics.
- **`KILLED (Rejected with Reason)`:** Explicitly dropped ideas with the exact reason they failed scrutiny (prevents scope creep later).

---

## 4. Phase C — The 100+ Question Deep Enterprise Elicitation Engine (12 Domains)

For a Large / Enterprise Venture, conduct a **deep, structured multi-round discovery session** of 100+ questions when the venture needs it. **Question count is not the stop rule — decision coverage is:** the session ends only when every one of the 12 domains is `COVERED` (all critical decisions answered) or `ASSUMED` (remaining decisions explicitly accepted as `[ASSUMPTION]`), and no contradiction is `OPEN`. Never pad with filler questions to hit a number; never stop early while a domain is `OPEN`.

### How to Run the 100+ Question Loop Without Overwhelming the User
1. **Append-Only Disk Memory + Resume Point (`02-interview-and-idea-ledger.md`):**
   - After EVERY round, immediately write all questions, user answers, newly sparked feature ideas, and decisions (`D-001`..`D-NNN`) to `emad-project/000-venture-blueprint/02-interview-and-idea-ledger.md`, and update its `Session State` block (current domain, last question, next question, mode) and `Domain Coverage` table.
   - **Resume Rule:** On entry (new chat, after context compaction, or another day), read `Session State` and continue from `Next question`. Never re-ask a question that already has a `D-xxx` row; never trust chat memory over the ledger.
2. **Consistency Pass After Every Domain:** Compare the new domain's decisions against all earlier `D-xxx` rows. Record every conflict in the `Contradictions` table (`OPEN`) and put it to the user in the next round; mark it `RESOLVED` only after the user chooses, then update the superseded decision.
3. **Focused Batches of 5–8 Chained Questions Per Turn + Progress Counter:**
   - Open every round with a clear progress header:
     `Enterprise Discovery · Domain <M>/12 (<Domain Name>) · <N> Decisions Locked · <F> Features Discovered`
   - Ask 5–8 high-leverage questions per round where **each question builds on the previous round's answers and proposes concrete feature ideas / competitor insights + a `(Recommended)` option with trade-offs**.
4. **Flexible Steering Modes (User Can Switch Anytime):**
   - **Deep Coaching Mode (Default for Ventures):** Walk through the 12 domains round by round, using each answer to spark deeper questions and new sub-features.
   - **Brainstorm & Expand Mode (`"وسّع الأفكار"` / `"expand ideas"`):** Generate 15–25 concrete feature ideas for the current domain with revenue/competitor rationale and let the user pick which ones to lock.
   - **Fast `[ASSUMPTION]` Mode (`"كمّل بافتراضاتك"` / `"fast-track domain X"`):** Auto-answer remaining questions in the selected domain(s) using best-practice enterprise defaults tagged `[ASSUMPTION]` for rapid review.

### The 12 Enterprise Discovery Domains (100+ Question Taxonomy)

| Domain | Focus & Question Chain (`Q001`–`Q105+`) | Features & Decisions Spawned |
|---|---|---|
| **1. Vision, Wedge & Working Backwards (`PRFAQ`)** | Q1–Q8: Target market, acute hair-on-fire problem, why existing tools fail, the 1-sentence press release headline, hardest customer objection, hardest internal/technical risk, and 12-month definition of winning. | Core Product Thesis, Non-Goals, PRFAQ Press Release & FAQs |
| **2. Revenue Model, Pricing Tiers & Billing Engine** | Q9–Q18: Primary revenue stream (SaaS subscription, usage/credits, transaction fee/take-rate, per-seat, B2B contract), free-trial vs. freemium rules, tier limits/quotas, upgrade triggers, invoicing/tax/VAT, payment gateways (Stripe/Paymob/Paddle/etc.), refunds, dunning/failed payments. | Subscription & Plan Engine, Usage Metering, Checkout & Webhooks, Invoicing & Quota Guard |
| **3. Personas, Multi-Tenancy, Orgs & RBAC Matrix** | Q19–Q27: Economic buyer vs. daily operator vs. external client/guest vs. platform super-admin; single-user vs. team workspaces/organizations; tenant isolation (row-level `tenant_id` vs. schema); invitations, SSO/OAuth/2FA, granular role permissions & approval workflows. | Auth & Security Feature, Multi-Tenant Workspace/Org Feature, RBAC & Team Invitations Feature |
| **4. Core Value Loop & Primary Functional Epics** | Q28–Q38: The core objects created/managed/transformed; step-by-step primary workflows; batch operations; templates/presets; draft/publish/archive lifecycles; collaboration/comments/version history; real-time updates. | 3–8 Core Domain Features (each broken out into its own dedicated feature folder) |
| **5. End-to-End Named-Protagonist User Journeys** | Q39–Q47: Day-1 onboarding journey (0 to first value in <3 mins); daily power-user workflow; manager review/approval journey; external customer/recipient journey; failure recovery & offline/interrupted state handling. | Onboarding Wizard Feature, Core Workspace UI Feature, Customer Portal / Shareable View Feature |
| **6. UX Visual Identity (`DESIGN.md`) & Experience (`EXPERIENCE.md`)** | Q48–Q56: Surface mode (`Operate` / `Persuade` / `Read` / `Experience`), brand aesthetic & reference products, color/theme polarity (light/dark/high-contrast), typography & density, navigation topology (sidebar/command palette/tabs), mobile/responsive behavior, RTL/i18n support, 8-state interactive matrix. | Design System & App Shell Feature, Navigation & Command Palette, Localization/Theme Support |
| **7. Domain Model, Ubiquitous Glossary & Invariants** | Q57–Q65: Canonical entity names, cardinality (`1:N`, `M:N`), state machine transitions, immutability rules (e.g., locked invoices/ledger entries), idempotency requirements, concurrency conflict resolution, soft-delete vs. hard-delete retention. | Core Domain Schema & State Machine Feature, Data Integrity & Concurrency Guards |
| **8. AI/LLM Capabilities, Search, Automation & Integrations** | Q66–Q74: AI copilot/generation/extraction features, prompt/model routing, fallback on timeout/low confidence, cost caps per tenant, full-text/vector search, import/export (CSV/PDF/Excel/JSON), incoming/outgoing webhooks, 3rd-party APIs (CRM, ERP, Slack, WhatsApp, Email). | AI Automation Feature, Search & Filtering Feature, Import/Export & Reporting Engine, Webhooks & Integrations Hub |
| **9. Admin Backoffice, Operations, Analytics & Audit** | Q75–Q82: Customer-facing analytics dashboard (charts, KPIs, trends), platform Super-Admin backoffice (tenant impersonation, feature flags, quota overrides, system health), immutable audit logs (`who changed what and when`), customer support/ticketing hooks. | Customer Analytics Dashboard Feature, Super-Admin Backoffice Feature, Audit Log & Activity Feed Feature |
| **10. Growth Loops, Notifications & Retention Mechanics** | Q83–Q90: Multi-channel notification engine (in-app bell, transactional email, push, SMS/WhatsApp), digest schedules, user notification preferences, viral/referral loops ("Powered by...", shared links, team invites), churn prevention & re-engagement triggers. | Notification Center & Delivery Engine, Viral Sharing / Referral Feature |
| **11. Security, Compliance, Performance & Reliability** | Q91–Q96: PII/sensitive data encryption, GDPR/SOC2/HIPAA/local data residency rules, rate-limiting & abuse protection, file upload scanning & signed URLs, background job queues, retry/dead-letter policies, SLO latency budgets. | Security & Rate-Limiting Hardening, Background Worker & Job Queue Infrastructure |
| **12. Release Phasing (`MVP` → `V1` → `V2`), KPIs & Feature Catalog Sign-Off** | Q97–Q105+: Final sorting of all discovered features into `Phase 1 (Launch & Revenue MVP)`, `Phase 2 (Growth & Automation)`, and `Phase 3 (Enterprise Scale)`; North-Star metric + counter-metrics; confirmation of the complete Feature Catalog before generating individual feature files. | Master Feature Roadmap & Dependency Graph + Individual Feature Folders (`001`..`NNN`) |

---

## 5. Phase D — Comprehensive Enterprise Artifacts & Multi-Feature Spawner

In Enterprise / Venture Mode, `emad-01-design` NEVER dumps everything into one small file. It produces a **two-tier enterprise documentation hierarchy**:

### Tier 1: Master Venture Blueprint (`emad-project/000-venture-blueprint/`)
1. **`00-venture-vision-and-prfaq.md`:**
   - Executive Summary, Core Thesis, Amazon Working-Backwards Press Release, Hardest Customer FAQs (`CF-01..CF-NN`), Hardest Internal Stakeholder FAQs (`IF-01..IF-NN`), Business Case & Revenue/Pricing Architecture, Success Metrics table (`| ID | Metric | Target | Event | Counter-Metric |`, where `Event` is the analytics event that measures the metric after launch), and Verdict.
2. **`01-market-and-competitor-report.md`:**
   - Reachable Market Analysis, Buyer/User/Payer Personas, Competitor Teardown table (`| Competitor | ... | Source |`, one cited URL per row), Competitor 1–3★ Pain Wedges, Pricing & Packaging Comparison Matrix, and Mermaid Competitive Positioning & Value-Chain Diagrams.
3. **`02-interview-and-idea-ledger.md`:**
   - `Session State` resume block, `Domain Coverage` table (12 rows), `Contradictions` table, Complete Numbered Decision Ledger (`D-001`..`D-NNN`), Brainstormed & Forged Idea Catalog (`IDEA-001`..`IDEA-NNN` with `LOCKED` / `PHASED` / `KILLED` verdicts), Ubiquitous Domain Glossary, and Cross-Cutting ADRs.
4. **`03-ux-design-and-experience.md`:**
   - Unified **`DESIGN.md` Spine** (Brand & Surface Mode, Color Tokens, Typography Scale, Layout & Spacing Grid, Elevation, Core Component Tokens, Do's & Don'ts) + **`EXPERIENCE.md` Spine** (Information Architecture & Screen Tree Diagram in Mermaid, Navigation Grammar, Named-Protagonist Journeys `UJ-01..UJ-NN`, Global 8-State Interactive Matrix, Accessibility & RTL/i18n Rules).
5. **`04-feature-roadmap-and-catalog.md`:**
   - Human-readable Enterprise Feature Breakdown, Phased Release Plan (`Phase 1 MVP`, `Phase 2`, `Phase 3`), Mermaid Feature Dependency Flowchart (`flowchart TD`) generated from `features.json`, and Feature-to-Revenue/Journey Traceability Matrix.
6. **`06-assumptions-and-experiments.md`:**
   - Riskiest assumptions behind the venture (demand, willingness to pay, channel, competitor response, technical feasibility) in `| ID | Assumption | Risk | Test | Kill Criterion | State |`. Each gets the cheapest test that could disprove it (landing page, 5 customer interviews, concierge MVP, spike) and a kill criterion fixed **before** the test runs. A `High` risk assumption may not stay `UNTESTED` at sign-off: test it or have the user mark it `ACCEPTED-RISK`. An `INVALIDATED` assumption forces the affected decisions and features to be revised first.
7. **`features.json` — Machine-Readable Feature Catalog (single source of truth):**
   ```json
   {"status": "DRAFT", "features": [
     {"id": "001", "slug": "auth-and-tenancy", "title": "Auth & Tenancy", "phase": 1,
      "depends_on": [], "decisions": ["D-004", "D-019"], "status": "DRAFT"}
   ]}
   ```
   - `depends_on` lists feature ids that must be `VERIFIED` first; a feature may not depend on a later-phase feature; cycles are rejected.
   - `decisions` lists every `D-xxx` that governs the feature (powers change management below).
   - Feature `status`: `DRAFT` → `DESIGNED` → `PLANNED` → `IN_PROGRESS` → `VERIFIED`, or `STALE` after a governing decision changes.

### Catalog Sign-Off Gate (`features.json` status `CONFIRMED`)
Set the venture `status` to `CONFIRMED` only after the user approves the complete feature catalog, then run `python3 tools/venture.py check` and fix every `FAIL` line. It enforces: all blueprint files out of `DRAFT`, all 12 domains `COVERED`/`ASSUMED`, zero unresolved contradictions, every feature decision present in the ledger, every competitor row sourced, no untested High-risk assumption, a Success Metrics table with events, and a 1:1 match between `features.json` entries and `NNN-slug/` folders. No feature may become `DESIGNED` before sign-off.

### Tier 2: Dedicated Folder & Full Specification File for EVERY Feature (`emad-project/001-<slug>/` .. `emad-project/<NNN>-<slug>/`)

Scaffold the blueprint and all feature folders in one command; every folder is registered in `features.json` automatically:
```bash
python3 tools/new_feature.py --venture auth-and-tenancy billing-and-subscriptions core-workspace ...
```
Then set each entry's `phase`, `depends_on`, and `decisions` in `features.json`, and run `python3 tools/venture.py order` to confirm the build order. Features added later (`python3 tools/new_feature.py <slug>`) are registered too.

Inside **EVERY** feature folder `emad-project/<NNN-feature-slug>/`, write:
1. **`01-interview-decisions.md`:**
   - All `D-xxx` decisions, domain terms, and ADRs that govern this specific feature (citing parent `000-venture-blueprint` IDs + feature-specific decisions).
2. **`<NNN>-<feature-slug>-design.md`:**
   - **Comprehensive, Enterprise-Grade Feature Specification** containing:
     - **1. Executive Summary & Strategic Role:** How this feature fits into the venture, which revenue/retention lever it drives, and its phase (`Phase 1` / `Phase 2` / `Phase 3`).
     - **2. Upstream & Downstream Feature Dependencies:** Name every `depends_on` feature as `<NNN>-<slug>` (the gate checks each one is referenced), and what features consume its outputs.
     - **3. User Journeys & Mermaid Flow/State Diagrams:** Step-by-step flows (`flowchart TD` / `sequenceDiagram` / `stateDiagram-v2`) showing exact actor interactions and state transitions.
     - **4. UI Screens, Components & 8-State Matrix:** Exact screens, layout hierarchy, and the 8-state table (`Initial Loading`, `Empty`, `Populated`, `In-Flight Mutation`, `Validation Error`, `Network/Server Failure`, `Permission/Quota Denied`, `Keyboard/Focus Accessibility`).
     - **5. Business Rules, Domain Invariants & Edge Cases:** Exact calculations, permissions, tenant isolation, rate/quota limits, idempotency, and failure recovery tied to `D-xxx`.
     - **6. Data Entities & Ownership Boundaries:** Tables/collections owned or read by this feature and retention/audit rules.
     - **7. Instrumentation:** The analytics events this feature emits and which `SM-xx` success metrics they feed.
     - **8. Acceptance Criteria & Risk Classification (`AC-01`..`AC-NN`):** Concrete lines starting `AC-NN: <Title> — Given ... When ... Then ...` covering happy paths, permission/quota boundaries, and negative paths, each tagged with Risk Class `R0`–`R4` and target Verification Level `V1`–`V5`.
   - When the user confirms the spec, write `Status: CONFIRMED` and run `python3 tools/venture.py set <NNN> DESIGNED` (refuses unless the design is confirmed, has `AC-NN:` lines, and references every dependency).
3. **Update `emad-project/INDEX.md`:**
   - Register `000-venture-blueprint` plus every feature in the order printed by `python3 tools/venture.py order`.

### Change Management (Decisions Change After Features Are Designed)
When the user changes a decision `D-xxx` after sign-off: update the ledger row, run `python3 tools/venture.py stale D-xxx`, and revisit every feature it marks `STALE` (plus the dependents it lists). A `STALE` feature blocks its dependents until it is re-confirmed and walked back up the lifecycle through `venture.py set`.

