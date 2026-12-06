"""Single source of truth for Emad workflow skill names, ownership routes, and handoff contracts.

Naming scheme: only the three primary user-facing orchestrators are numbered
(emad-01-design, emad-02-plan, emad-03-action). Every other skill uses the
`emad-` prefix without a number because it runs automatically as an integrated
helper inside the three primary stages (or as bootstrap via emad-setup / default
routing via emad-ask). All skill instructions, generated artifacts, and footers
are 100% in English with zero token waste.
"""

NUMBERED = ('emad-01-design', 'emad-02-plan', 'emad-03-action')

ORDER = [
    ('emad-ask', 'Default Orchestrator & Router', 'Intent classification and immediate execution of Design, Plan, Action, or Playbook'),
    ('emad-setup', 'Project Bootstrap, Stack Profiles & Verification Setup', 'Verified emad-project/PROJECT.md, stack profiles, CODEBASE-MAP.md, INDEX.md, and project verification driver'),
    ('emad-01-design', 'Product Discovery, UI Craft & Feature Design', '01-interview-decisions.md and NNN-slug-design.md with UI 8-state matrix and AC risk classes'),
    ('emad-02-plan', 'Architecture, DB Migration Safety, Verification Plan & Task Cards', '02-architecture.md, 02-verification-plan.md, and 02-task-cards.md'),
    ('emad-03-action', 'End-to-End Implementation, Guards, Auto-Verification, Audit & Human-Gated Push', 'Connected code, 03-execution-log.md, 03-verification-report.md, verification/NNN-* evidence, and pre-push gate awaiting human "Okay, push"'),
    ('emad-principles', 'Engineering Principles, Delegation & Self-Correction', '24 named principles applied, automatic delegation rules, human-gated push policy, and structural mistake prevention'),
    ('emad-ponytail', 'Lean Code Generation, Anti-Bloat Review & Debt Ledger', 'Smallest complete diff, YAGNI/stdlib enforcement, bloat cuts, and tracked shortcut ledger'),
    ('emad-caveman', 'Token Efficiency, Subagent Compression & Clean Technical Prose', 'Terse high-signal prose, cavecrew compressed subagent outputs, clean commits/reviews/docs'),
    ('emad-grilling', 'Decision-Tree Interview, Prompt Sharpening & Goal Restatement', 'Restated goal, sharpened prompt, and dependency-ordered decision rounds'),
    ('emad-domain-modeling', 'Domain Glossary & Architectural Decision Records', 'Ubiquitous language definitions and ADR entries in 01-interview-decisions.md'),
    ('emad-how', 'Subsystem Architecture Walkthrough & Progressive Teaching', 'Code-grounded runtime flow explanation with file:line citations and diagrams'),
    ('emad-why', 'Decision Lineage & Forensics', 'Evidence-backed rationale and Preserve/Change/Avoid/Risk constraints'),
    ('emad-architect', 'Pre-Code Interface Sketch & Multi-Candidate Synthesis', 'Caller usage sketch, 2+ structurally distinct candidates, red-flag check, and synthesis in 02-architecture.md'),
    ('emad-codebase-design', 'Deep Modules & Test Seam Selection', 'Module boundary, interface narrowing, and highest reliable test seam'),
    ('emad-arena', 'Parallel Candidate Bakeoff & Grafting', 'Evaluated parallel implementations or designs with best parts grafted onto the winner'),
    ('emad-tdd', 'Test-First Implementation & Bug-Fix Regression', 'Red-green-refactor behavior tests and failing-first regression tests at agreed seams'),
    ('emad-typescript-best-practices', 'TypeScript Advanced Types, Next.js App Router & React Performance', 'Illegal states unrepresentable, discriminated unions, RSC boundaries, and zero-waterfall React performance'),
    ('emad-clean-code-guard', 'Production, Multi-Stack, DB Safety, Pre-Push Security & Comment Guard', 'Production diff audited and fixed for SOLID, stack footguns, DB migrations, OWASP/secrets, and comment hygiene'),
    ('emad-test-guard', 'Test Quality & Anti-Bloat Guard', 'Test diff audited and fixed to eliminate tautological mocks, flakiness, and test bloat'),
    ('emad-verification', 'V0-V5 Verification Engine, Multi-Stack/Odoo Drivers & Verifier Lifecycle', 'Automated generation/maintenance/execution of project verifier, 02-verification-plan.md, and 03-verification-report.md'),
    ('emad-live-testing', 'Real Browser E2E Execution, 8-State UI Craft & Visual Inspection', 'Playwright/browser user journeys driven with bounded 2-pass visual/a11y inspection and state readback'),
    ('emad-interrogate', 'V4 Adversarial Verification & Blast-Radius Proof', 'Run-proven adversarial findings, baseline regression checks, and shared-code blast-radius proof'),
    ('emad-formal-verification', 'V5 Formal Verification & TLA+ Statechart Checking', 'Project formal property verifier and TLA+ state model checked against broken variants first'),
    ('emad-code-review', 'Two-Axis Standards & Spec Diff Review', 'Terse file:line findings across Coding Standards and Confirmed Spec axes'),
    ('emad-review', 'Zero-Trust Adversarial Product & System Integration Audit', 'End-to-end execution path trace, zero-fake scan, recomputed AC verification levels, and final readiness verdict'),
    ('emad-watch', 'Video Extraction & Human Confirmation Gate', 'Video transcript & scene frame extraction, detailed content presentation, and confirmation gate before editing'),
    ('emad-reverse', 'Reverse Engineering, App Deconstruction & Security Router', 'Scope-gated reverse engineering, app/concept deconstruction, security auditing, and Evidence->Finding->Path outputs'),
    ('emad-swarm', 'Parallel Sharded Worker Execution', 'Consolidated PASS/ISSUES/BLOCKED report across parallel worker shards'),
    ('emad-playbooks', 'Operational Playbooks, 6-Phase Bug Diagnosis, Context Recall & Decision Trails', 'Executed non-feature procedure (bug-fix, perf, refactor, prototype, PR, recall, bespoke run)'),
]

NEXT = {
    'emad-ask': (
        'Immediately invoke the selected orchestrator (`emad-01-design`, `emad-02-plan`, `emad-03-action`, or `emad-playbooks`) without blocking.',
        'If `emad-project/PROJECT.md` is missing, run `emad-setup` first, then resume the selected orchestrator.',
    ),
    'emad-setup': (
        'Validate `emad-project/PROJECT.md` with `python3 tools/validate_feature.py --project emad-project/PROJECT.md`, then resume the calling orchestrator or start `emad-01-design`.',
        'If a command cannot be discovered or run, record `not run (reason)` honestly and ask the user only for the missing command.',
    ),
    'emad-01-design': (
        'Once the user confirms the decisions and `<NNN>-<slug>-design.md` is marked CONFIRMED, advance to `emad-02-plan`.',
        'If material product decisions remain OPEN or unconfirmed, continue the interview via `emad-grilling` and do not start Plan.',
    ),
    'emad-02-plan': (
        'Once `02-architecture.md`, `02-verification-plan.md`, and `02-task-cards.md` pass `python3 tools/validate_feature.py <folder> --plan-only`, advance to `emad-03-action`.',
        'If a test seam or boundary is unclear, run `emad-codebase-design` and `emad-architect`; if a product decision is missing, return to `emad-01-design`.',
    ),
    'emad-03-action': (
        'After implementing all slices, automatically execute `emad-clean-code-guard`, `emad-ponytail`, `emad-test-guard`, `emad-verification` (including `emad-live-testing` and `emad-interrogate`), `emad-code-review`, `emad-review`, and the Pre-Push Security Gate in the same run, then pause and wait for the human to say "Okay, push" before running `git push` to GitHub.',
        'If any gate, secret scan, or verification check fails, fix the root cause inside `emad-03-action` and rerun affected checks; never push to GitHub without explicit human approval.',
    ),
    'emad-principles': (
        'Apply the relevant principles to the active stage (`emad-01-design`, `emad-02-plan`, or `emad-03-action`) and cite them in the stage artifact.',
        'If a principle conflicts with an explicit user decision, honor the user decision and record the tradeoff.',
    ),
    'emad-ponytail': (
        'Apply lean implementation and anti-bloat cuts inside `emad-02-plan` and `emad-03-action`, recording net lines saved and any `ponytail:` debt markers in `03-execution-log.md`.',
        'Never cut trust-boundary validation, error handling, security, accessibility, or explicit user requirements.',
    ),
    'emad-caveman': (
        'Apply terse token-efficient formatting across all artifacts, subagent briefs (`cavecrew`), commit messages, and reviews, then return to the calling stage.',
        'Drop terse compression and use full sentences for security warnings, irreversible confirmations, or user interview questions.',
    ),
    'emad-grilling': (
        'Record settled decisions in `01-interview-decisions.md` and return to `emad-01-design` to write `<NNN>-<slug>-design.md`.',
        'If answers expose new downstream decision branches, compute the next frontier round; if terminology conflicts arise, invoke `emad-domain-modeling`.',
    ),
    'emad-domain-modeling': (
        'Record the domain glossary and ADRs in `01-interview-decisions.md` (or `02-architecture.md`) and return to `emad-01-design` or `emad-02-plan`.',
        'If an architectural decision requires user preference, keep the ADR in DRAFT and ask via `emad-grilling`.',
    ),
    'emad-how': (
        'Return the grounded `file:line` architectural explanation to `emad-01-design`, `emad-02-plan`, or `emad-03-action`.',
        'If the question requires historical motivation or git/issue forensics rather than runtime flow, invoke `emad-why`.',
    ),
    'emad-why': (
        'Feed the extracted `Preserve / Change / Avoid / Risk` constraints into `emad-01-design` or `emad-02-plan` before modifying code.',
        'If runtime mechanics are needed alongside historical lineage, pair with `emad-how`.',
    ),
    'emad-architect': (
        'Write the caller usage sketch, candidate comparison, and synthesized architecture into `02-architecture.md` and resume `emad-02-plan`.',
        'If implementation friction in `emad-03-action` invalidates the sketch (scrap), return to `emad-02-plan` and revise `02-architecture.md`.',
    ),
    'emad-codebase-design': (
        'Record the deep module interface and chosen test seam in `02-architecture.md` and resume `emad-02-plan` or `emad-tdd`.',
        'If the boundary depends on an unsettled user workflow, return to `emad-01-design`.',
    ),
    'emad-arena': (
        'Graft the strongest elements onto the winning candidate, record the selection rationale in `02-architecture.md` or `03-execution-log.md`, and resume the caller.',
        'If candidates differ on product behavior rather than technical merit, escalate the choice to `emad-01-design`.',
    ),
    'emad-tdd': (
        'After observing red-then-green at the agreed seam, wire the remaining vertical-slice layers inside `emad-03-action`.',
        'If no clean test seam exists yet, invoke `emad-codebase-design` to establish one before writing brittle tests.',
    ),
    'emad-typescript-best-practices': (
        'Run the project typechecker after `.ts`/`.tsx` edits and return the clean result to `emad-03-action`.',
        'If existing repository conventions conflict with a rule, follow repository conventions at the boundary and note the exception.',
    ),
    'emad-clean-code-guard': (
        'Apply all production code, multi-stack, DB safety, secret/OWASP, and comment-hygiene fixes, rerun affected checks, and proceed to `emad-ponytail` and `emad-test-guard` inside `emad-03-action`.',
        'If a structural defect breaks behavior or exposes a leaked secret, fix it in `emad-03-action` and rerun the guard before any commit.',
    ),
    'emad-test-guard': (
        'Apply test quality fixes, rerun the test suite, and proceed to `emad-verification` inside `emad-03-action`.',
        'If removing a mock or fixing a weak assertion exposes a real bug, fix the production code in `emad-03-action`.',
    ),
    'emad-verification': (
        'In Plan, validate `02-verification-plan.md` with `--plan-only`; in Action, automatically maintain/run the project verifier, write `03-verification-report.md` and `verification/NNN-*/`, validate with `validate_feature.py`, and proceed to `emad-code-review` and `emad-review`.',
        'If a required verification level fails, fix the root cause in `emad-03-action` and rerun; never downgrade a level without a user waiver.',
    ),
    'emad-live-testing': (
        'Save inspected screenshots and state readback logs under `verification/NNN-*/`, record V3 results in `03-verification-report.md`, and return to `emad-verification`.',
        'If a visual or functional defect appears, fix the root cause in `emad-03-action` and rerun the live scenario.',
    ),
    'emad-interrogate': (
        'Record run-proven V4 adversarial findings and blast-radius proofs in `03-verification-report.md`, then proceed to `emad-code-review` and `emad-review`.',
        'If an adversarial probe proves a real defect or regression, fix it in `emad-03-action` and re-run verification.',
    ),
    'emad-formal-verification': (
        'Verify that the formal check or TLA+ statechart fails on a broken variant and passes on head, record V5 evidence in `03-verification-report.md`, and return to `emad-verification`.',
        'If the formal tool or runtime (e.g. TLC/Java) is unavailable, record `BLOCKED(missing prerequisite)` honestly.',
    ),
    'emad-code-review': (
        'Resolve all blocking Standards and Spec findings in `emad-03-action`, record the review summary in `03-verification-report.md`, and proceed to `emad-review`.',
        'If the diff diverges from the confirmed design, fix the implementation in `emad-03-action` and re-verify.',
    ),
    'emad-review': (
        'When all ACs meet `Achieved >= Required` with verified disk evidence and zero blocking defects, update `INDEX.md` and `CODEBASE-MAP.md`, run the Pre-Push Readiness Check, and present the final report awaiting human "Okay, push" confirmation.',
        'If any AC lacks evidence or wiring is incomplete, return scoped findings to `emad-03-action` for immediate repair.',
    ),
    'emad-watch': (
        'Present the detailed video breakdown (metadata, transcript, visual keyframes, and extracted intent) and wait for the human to confirm understanding before starting any editing or implementation in `emad-01-design` or `emad-03-action`.',
        'If video download, transcription, or frame extraction fails, report the error plainly and ask the user for a direct link or local video file.',
    ),
    'emad-reverse': (
        'Feed verified `Evidence -> Finding -> Path` outputs into `emad-01-design` (for deconstruction/rebuild specs), `emad-02-plan` (for reversed contracts & security controls), or `emad-03-action` (for security audits, patches, & verification reports).',
        'If `work/<case>/scope.md` lacks `auth.status=granted` (for live targets), STOP before ACT and ask the human for explicit authorization. If a required tool remains unavailable after automatic bootstrap, report the exact failure or manual setup needed.',
    ),
    'emad-swarm': (
        'Aggregate all shard outcomes into `03-execution-log.md` or `03-verification-report.md` and return to the calling stage.',
        'If any shard reports ISSUES or BLOCKED, resolve them in `emad-03-action` before claiming completion.',
    ),
    'emad-playbooks': (
        'Execute the matched playbook procedure, run the required `emad-03-action` quality and verification gates on any code changes, and finish with `emad-review` (waiting for human "Okay, push" before any GitHub push).',
        'If the request introduces new product behavior rather than a bug fix, refactor, or operational task, route to `emad-01-design`.',
    ),
}

# Mapping of legacy / merged skill names to canonical unified skill names
RENAME = {
    'emad-00-ask': 'emad-ask',
    'emad-01-grill-me': 'emad-grilling',
    'emad-grill-me': 'emad-grilling',
    'emad-02-grilling': 'emad-grilling',
    'emad-03-grill-with-docs': 'emad-grilling',
    'emad-grill-with-docs': 'emad-grilling',
    'emad-sharpen': 'emad-grilling',
    'emad-in-your-own-words': 'emad-grilling',
    'emad-04-domain-modeling': 'emad-domain-modeling',
    'emad-05-design': 'emad-01-design',
    'emad-06-to-spec': 'emad-02-plan',
    'emad-to-spec': 'emad-02-plan',
    'emad-07-to-tickets': 'emad-02-plan',
    'emad-to-tickets': 'emad-02-plan',
    'emad-08-plan': 'emad-02-plan',
    'emad-09-codebase-design': 'emad-codebase-design',
    'emad-10-tdd': 'emad-tdd',
    'emad-tdd-bug-fix': 'emad-tdd',
    'emad-11-implement': 'emad-03-action',
    'emad-implement': 'emad-03-action',
    'emad-12-action': 'emad-03-action',
    'emad-13-clean-code-guard': 'emad-clean-code-guard',
    'emad-no-comments': 'emad-clean-code-guard',
    'emad-14-test-guard': 'emad-test-guard',
    'emad-15-live-testing': 'emad-live-testing',
    'emad-16-code-review': 'emad-code-review',
    'emad-17-review': 'emad-review',
    'emad-teach': 'emad-how',
    'emad-blast-radius': 'emad-interrogate',
    'emad-benchmark-checklist': 'emad-verification',
    'emad-create-verification-skill': 'emad-verification',
    'emad-maintain-verification-skill': 'emad-verification',
    'emad-create-formal-verification-skill': 'emad-formal-verification',
    'emad-maintain-formal-verification-skill': 'emad-formal-verification',
    'emad-statechart': 'emad-formal-verification',
    'emad-unslop': 'emad-caveman',
    'emad-technical-writing': 'emad-caveman',
    'emad-ketchup': 'emad-caveman',
    'emad-ketchup-video': 'emad-caveman',
    'emad-bro': 'emad-caveman',
    'emad-video': 'emad-watch',
    'emad-claude-video': 'emad-watch',
    'watch': 'emad-watch',
    'reverse-skill': 'emad-reverse',
    'reverse-skill-router': 'emad-reverse',
    'emad-reflect': 'emad-principles',
    'emad-correct': 'emad-principles',
    'emad-automate-me': 'emad-principles',
    'emad-recall': 'emad-playbooks',
    'emad-figure-it-out': 'emad-playbooks',
    'emad-show-me-your-work': 'emad-playbooks',
}

ROUTES = {}
def _routes(names, owners, trigger):
    for name in names.split():
        ROUTES[name] = (owners, trigger)

_routes('emad-01-design emad-02-plan emad-03-action', 'entry', 'Primary user-facing stage orchestrator; owns the request and automatically invokes all required helpers.')
_routes('emad-setup', 'bootstrap', 'Run automatically once at project start when PROJECT.md is missing; detect stack profiles, verify commands, create codebase map and project verifier, then resume.')
_routes('emad-grilling emad-domain-modeling', 'design', 'Restate goal, sharpen prompt, run dependency-aware decision rounds, and document domain glossary and ADRs.')
_routes('emad-architect emad-codebase-design', 'plan', 'Sketch caller usage, compare structurally distinct designs, define module seams and DB migration contracts, and synthesize 02-architecture.md.')
_routes('emad-tdd emad-clean-code-guard emad-test-guard emad-live-testing emad-interrogate emad-code-review emad-review', 'action', 'Execute test-first slices, production/multi-stack/DB/security/test guards, live browser V3 checks, adversarial V4 checks, diff review, final zero-trust readiness audit, and human-gated GitHub push.')
_routes('emad-verification emad-formal-verification', 'plan action', 'Plan V1-V5 levels per AC, automatically build/maintain/execute the project verification skill across Web/API/Odoo/DB stacks following the product lifecycle, and run formal/TLA+ checks.')
_routes('emad-watch', 'entry design action', 'Process video URLs or local files, extract frames and transcripts, present detailed breakdown, and pause for human confirmation before editing.')
_routes('emad-reverse', 'entry design plan action', 'Auto-route reverse engineering, app/concept deconstruction, binary/APK/JS/firmware analysis, and security/pentest tasks via vendor/reverse-skill under strict scope.md authorization gates.')
_routes('emad-ask emad-principles emad-ponytail emad-caveman emad-playbooks emad-how emad-why emad-arena emad-swarm emad-typescript-best-practices', 'design plan action', 'Default routing, 24 principles, Ponytail anti-bloat code generation/review, Caveman token compression, non-feature playbooks, subsystem grounding, parallel bakeoffs/shards, and TypeScript/React/Next.js discipline.')


def stage_label(name):
    stage = next(row[1] for row in ORDER if row[0] == name)
    if name in NUMBERED:
        return f'Primary Stage {name.split("-")[1]} — {stage}'
    return f'Integrated Helper — {stage}'


def footer(name):
    stage, output = next((row[1], row[2]) for row in ORDER if row[0] == name)
    a, b = NEXT[name]
    return (
        f'\n## Emad output and next step\n\n'
        f'**{stage_label(name)}.** Output: {output}.\n\n'
        f'- **On pass:** {a}\n'
        f'- **On gap/fail:** {b}\n\n'
        '- Load `.agents/skills/emad-principles/references/automatic-delegation.md` and `timesheet.md` only when coordinating helpers or recording time; automatically execute applicable helpers within the current stage without asking the user to pick internal skills.\n'
        '- Record start, pause, resume, and stop in `emad-project/timesheet.jsonl` via `tools/timesheet.py` with measured AI working time and an explicit ordinary-developer human estimate.\n\n'
        '### Output & Token Discipline\n\n'
        '- All files written to `emad-project/` and all technical artifacts must be in concise **English** (`emad-caveman` & `emad-ponytail` discipline: zero fluff, zero duplicate files).\n'
        '- **Human-Gated GitHub Push:** Never execute `git push` automatically; always run all pre-push checks first and wait for explicit human approval ("Okay, push").\n'
        '- End every orchestrator run with this concise summary block only:\n\n'
        '```text\n'
        '## Summary\n'
        '- Status: DONE | IN_PROGRESS | BLOCKED (reason)\n'
        '- Next step: <concrete next action + owning stage (`emad-01-design` | `emad-02-plan` | `emad-03-action`)>\n'
        '- Timing: AI actual <duration>; Human actual <duration or N/A>; Human estimate <minutes + basis>; Ledger `emad-project/timesheet.jsonl`\n'
        '- Ready for next stage: YES | NO — <reason>\n'
        '```\n\n'
        'State the actual verified artifact paths before handing off; a handoff note is never a substitute for executed evidence.\n'
    )
