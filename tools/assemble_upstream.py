"""Assemble namespaced upstream and unified skills from the bundled pristine vendor copies.

Sources:
  vendor/mattpocock-skills, vendor/guard-skills   MIT, copied and merged into unified emad-* skills
  vendor/ponytail                                 MIT, merged into emad-ponytail
  vendor/caveman                                  MIT, merged into emad-caveman (with scripts/)
  vendor/pstack                                   MIT, transformed via pstack_catalog.py + pstack_overrides/

Usage:
  python3 tools/assemble_upstream.py           regenerate active skills in .agents/skills
  python3 tools/assemble_upstream.py --check   build into a temp dir and fail if active skills differ
"""
from pathlib import Path
import json
import re
import shutil
import sys
import tempfile
from workflow_catalog import ORDER, NUMBERED, ROUTES, footer
import pstack_catalog as PC

root = Path(__file__).resolve().parents[1]
OVERRIDES = root / 'tools' / 'pstack_overrides'
VENDOR_PSTACK = root / 'vendor' / 'pstack'
V_SKILLS = VENDOR_PSTACK / 'skills'

items = {
    'guard-skills/skills/clean-code-guard': 'emad-clean-code-guard',
    'guard-skills/skills/test-guard': 'emad-test-guard',
    'mattpocock-skills/skills/productivity/grilling': 'emad-grilling',
    'mattpocock-skills/skills/engineering/domain-modeling': 'emad-domain-modeling',
    'mattpocock-skills/skills/engineering/tdd': 'emad-tdd',
    'mattpocock-skills/skills/engineering/code-review': 'emad-code-review',
    'mattpocock-skills/skills/engineering/codebase-design': 'emad-codebase-design',
}

NATIVE = ('emad-setup', 'emad-principles', 'emad-verification', 'emad-playbooks')
CORE = ('emad-ask', 'emad-01-design', 'emad-02-plan', 'emad-03-action', 'emad-live-testing', 'emad-review')
NATIVE_META = {
    'emad-setup': ('Emad Setup', 'Detect, verify and record project commands, map, and verifier'),
    'emad-principles': ('Emad Principles', 'Operating rules, 24 named engineering principles, and self-correction'),
    'emad-verification': ('Emad Verification', 'V0-V5 verification engine and automated project verifier lifecycle'),
    'emad-playbooks': ('Emad Playbooks', '23 playbooks for bug fix, perf, refactor, PR, recall, and long runs'),
}
FOOTER_MARK = '\n## Emad output and next step'
EXPECTED_SKILLS = {row[0] for row in ORDER}
STANDALONE_SKILLS = {'emad-web-explainer', 'emad-book-to-site'}


def display_name(name):
    base = name[len('emad-'):]
    label = (base.split('-', 1)[1] if name in NUMBERED else base).replace('-', ' ').title()
    return f'{base.split("-")[0]} · Emad {label}' if name in NUMBERED else f'Emad {label}'


def split_frontmatter(text):
    m = re.match(r'---\n(.*?)\n---\n', text, re.S)
    assert m, 'missing frontmatter'
    return text[:m.end()], text[m.end():]


def yaml_text(name, short, implicit):
    out = (
        f'interface:\n  default_prompt: "Use ${name} for this stage of the Emad project workflow."\n'
        f'  display_name: "{display_name(name)}"\n  short_description: "{short}"\n'
    )
    if not implicit:
        out += 'policy:\n  allow_implicit_invocation: false\n'
    return out


def copy_tree(src, dst, excluded=()):
    excl = {Path(e).as_posix() for e in excluded}
    def ignore(dirpath, names):
        rel = Path(dirpath).relative_to(src).as_posix()
        return [n for n in names if ((Path(rel) / n).as_posix() if rel != '.' else n) in excl]
    shutil.copytree(src, dst, ignore=ignore)


def override_text(path):
    return path.read_text(encoding='utf-8').rstrip() + '\n'


def clean_obsolete_skills(skills):
    """Remove any legacy or deleted skill directories not in the canonical ORDER (preserving project-local emad-verify-* and standalone skills)."""
    if not skills.exists():
        return
    for d in list(skills.iterdir()):
        if d.is_dir() and d.name not in EXPECTED_SKILLS and d.name not in STANDALONE_SKILLS and not d.name.startswith('emad-verify-'):
            shutil.rmtree(d)


def assemble_existing(skills):
    principles = PC.principle_names(V_SKILLS)
    for source, name in items.items():
        src = root / 'vendor' / source
        dst = skills / name
        assert (src / 'SKILL.md').is_file(), src
        if dst.exists():
            shutil.rmtree(dst)
        shutil.copytree(src, dst)
        p = dst / 'SKILL.md'
        s = p.read_text(encoding='utf-8')
        s = re.sub(r'(?m)^name: .+$', 'name: ' + name, s, count=1)
        if name == 'emad-tdd':
            s = s.replace('"codebase-design"', '"emad-codebase-design"')
            # Merge pstack's failing-first bug-fix TDD
            _, bug_tdd = split_frontmatter((V_SKILLS / 'tdd' / 'SKILL.md').read_text(encoding='utf-8'))
            bug_tdd = PC.render(bug_tdd.lstrip('\n'), principles, 'tdd/SKILL.md')
            s = (
                s.rstrip()
                + '\n\n---\n\n## Part 2 — Failing-First Bug-Fix Regression TDD\n\n'
                + bug_tdd.rstrip()
                + '\n\n## Emad project integration override\n\n'
                + '- Invoked automatically inside `emad-03-action` and `emad-playbooks` (`bug-fix`) for both new behavior and regression defects.\n'
                + '- Record red-then-green test execution logs under `emad-project/<NNN-slug>/verification/` and cite them in `03-verification-report.md` as V2 evidence.\n'
            )
        elif name == 'emad-grilling':
            _, iyw = split_frontmatter((V_SKILLS / 'in-your-own-words' / 'SKILL.md').read_text(encoding='utf-8'))
            _, sharpen = split_frontmatter((V_SKILLS / 'sharpen' / 'SKILL.md').read_text(encoding='utf-8'))
            s = (
                s.rstrip()
                + '\n\n---\n\n## Pre-Interview Step 1 — Goal Restatement (`in-your-own-words`)\n\n'
                + PC.render(iyw.lstrip('\n'), principles).rstrip()
                + '\n\n## Pre-Interview Step 2 — Prompt Sharpening (`sharpen`)\n\n'
                + PC.render(sharpen.lstrip('\n'), principles).rstrip()
                + '\n\n## Emad project integration override\n\n'
                + '- Runs automatically inside `emad-01-design` alongside `emad-domain-modeling`.\n'
                + '- Record the 3-sentence restated goal, sizing gate (`D-00`), and numbered decision ledger (`D-01`..`D-NN`) in `emad-project/<NNN-slug>/01-interview-decisions.md` in concise English.\n'
            )
        elif name == 'emad-clean-code-guard':
            _, no_comments = split_frontmatter((V_SKILLS / 'no-comments' / 'SKILL.md').read_text(encoding='utf-8'))
            s = (
                s.rstrip()
                + '\n\n---\n\n## Comment & Workaround Hygiene Gate (Merged `no-comments`)\n\n'
                + PC.render(no_comments.lstrip('\n'), principles).rstrip()
                + '\n\n---\n\n## Multi-Stack, Database Migration & Pre-Push Security Gate (Merged `safe-push` & `resolving-merge-conflicts`)\n\n'
                + '### 1. Stack-Specific Footgun Checks\n'
                + '- **React / Next.js (`nextjs-react`):** No sequential `await` waterfalls in Server Components/Actions (`Promise.all` or `<Suspense>`); no barrel imports; minimal RSC prop serialization; explicit Server Action auth checks; no component definitions inside render bodies.\n'
                + '- **Python (`python-web-api`):** No blocking synchronous I/O inside `async def`; eager-load ORM relationships (`selectinload`/`select_related`/`prefetch_related`) to prevent N+1 queries; Pydantic v2 boundary validation; no mutable default arguments.\n'
                + '- **Odoo ERP (`odoo-erp`):** Explicit `security/ir.model.access.csv` and `ir.rule` tenant rules for new models; batched ORM iteration in `@api.depends`/`@api.constrains` (never per-record SQL in loops); valid XML view `xpath` targets.\n'
                + '- **Go & Rust (`go-service` / `rust-service`):** Propagate `context.Context` and cancel timers/goroutines cleanly; wrap Go errors with `%w`; never `.unwrap()`/`.expect()` untrusted input in Rust production paths.\n\n'
                + '### 2. Database & Migration Safety Checks (`relational-db`)\n'
                + '- **Expand-and-Contract:** Never drop or rename live columns destructively in a single step when zero-downtime compatibility is required.\n'
                + '- **Rollback & Indexes:** Verify every migration has a safe down/rollback path and indexes on all foreign keys and high-cardinality filter/sort columns.\n'
                + '- **Transactions & Idempotency:** Enforce explicit transaction boundaries and idempotency keys on state-mutating endpoints and background jobs.\n\n'
                + '### 3. Pre-Push Security, Merge-Conflict & Human Push Gate (`safe-push`)\n'
                + '1. **Merge/Rebase Conflict Resolution (`resolving-merge-conflicts`):** If a git merge or rebase is in progress, inspect both commit histories, preserve both intents without inventing new behavior (never `--abort`), and rerun all project checks.\n'
                + '2. **CI-Order Verification:** Run `lint`, `typecheck`, `build`, and `test` commands in the exact order defined by CI and `PROJECT.md`. Fix all errors directly in code (never use `--no-verify` or `@ts-ignore`).\n'
                + '3. **Diff Secret & OWASP Scan:** Scan `git diff` for leaked credentials (`api_key`, `secret`, `password`, `token`, `PRIVATE KEY`, `eyJhbGci`, `.env`) and OWASP flaws (SQL string concatenation, unescaped `dangerouslySetInnerHTML`, missing auth/authz/RLS, open CORS). Stop immediately on any leaked secret.\n'
                + '4. **Mandatory Human Approval Before GitHub Push:** Prepare the clean commit (`emad-caveman` `caveman-commit`), present the Pre-Push Readiness Summary, and **wait for the human to explicitly say "Okay, push" before executing `git push`**.\n'
                + '\n## Emad project integration override\n\n'
                + '- Runs automatically as Gate 1 and Gate 7 of `emad-03-action`.\n'
                + '- Fix all SOLID, DRY, KISS, multi-stack, DB migration, security, error-handling, and comment-hygiene defects directly in the code, log the pass in `03-verification-report.md`, and pause for human `"Okay, push"` approval before pushing to GitHub.\n'
            )
        elif name == 'emad-code-review':
            s = (
                s.rstrip()
                + '\n\n## Emad project integration override\n\n'
                + '- Runs automatically as Gate 5 of `emad-03-action` using `<NNN>-<slug>-design.md` and `02-architecture.md` as the confirmed Spec.\n'
                + '- Review Axis 1 (Coding Standards) and Axis 2 (Spec Compliance) using `emad-caveman` terse `file:L<line>: <severity>: <problem>. <fix>.` format, resolve all blocking findings immediately, and record the summary in `03-verification-report.md`.\n'
            )
        p.write_text(s.rstrip() + '\n' + footer(name), encoding='utf-8')
        metadata = dst / 'agents/openai.yaml'
        if metadata.exists():
            m = metadata.read_text(encoding='utf-8')
            display = display_name(name)
            if re.search(r'(?m)^  display_name:', m):
                m = re.sub(r'(?m)^  display_name:.*$', f'  display_name: "{display}"', m, count=1)
            else:
                m = m.replace('interface:\n', f'interface:\n  display_name: "{display}"\n', 1)
            if '  default_prompt:' not in m:
                m = m.replace('interface:\n', f'interface:\n  default_prompt: "Use ${name} for this stage of the Emad project workflow."\n', 1)
            metadata.write_text(m, encoding='utf-8')
    return len(items)


def assemble_ponytail_and_caveman(skills):
    """Assemble unified emad-ponytail and emad-caveman skills from vendor/ponytail and vendor/caveman."""
    principles = PC.principle_names(V_SKILLS)

    # 1. emad-ponytail
    pt_dst = skills / 'emad-ponytail'
    if pt_dst.exists():
        shutil.rmtree(pt_dst)
    pt_dst.mkdir(parents=True)
    v_pt = root / 'vendor' / 'ponytail' / 'skills'
    _, pt_main = split_frontmatter((v_pt / 'ponytail' / 'SKILL.md').read_text(encoding='utf-8'))
    _, pt_rev = split_frontmatter((v_pt / 'ponytail-review' / 'SKILL.md').read_text(encoding='utf-8'))
    _, pt_aud = split_frontmatter((v_pt / 'ponytail-audit' / 'SKILL.md').read_text(encoding='utf-8'))
    _, pt_debt = split_frontmatter((v_pt / 'ponytail-debt' / 'SKILL.md').read_text(encoding='utf-8'))
    pt_text = (
        '---\n'
        'name: emad-ponytail\n'
        'description: "Lean senior developer mode, anti-bloat code generation, over-engineering diff review, whole-repo bloat audit, and shortcut debt ledger. Automatically linked to emad-02-plan and emad-03-action."\n'
        '---\n\n'
        '# Emad Ponytail — Lean Code Generation & Anti-Bloat Engine\n\n'
        '## Part 1 — Lean Senior Dev Implementation (`ponytail`)\n\n'
        + pt_main.strip()
        + '\n\n---\n\n## Part 2 — Diff Anti-Bloat & YAGNI Review (`ponytail-review`)\n\n'
        + pt_rev.strip()
        + '\n\n---\n\n## Part 3 — Whole-Repo Over-Engineering Audit (`ponytail-audit`)\n\n'
        + pt_aud.strip()
        + '\n\n---\n\n## Part 4 — Deliberate Shortcut Debt Ledger (`ponytail-debt`)\n\n'
        + pt_debt.strip()
        + '\n\n## Emad project integration override\n\n'
        '- Automatically active across `emad-02-plan` (preventing speculative architecture and unnecessary abstractions) and `emad-03-action` (writing the smallest complete diff and running Gate 2 Anti-Bloat Review).\n'
        '- Apply all safe `delete:`, `stdlib:`, `native:`, `yagni:`, and `shrink:` cuts directly during `emad-03-action` and record `net: -<N> lines cut` plus any `ponytail:` debt rows in `03-execution-log.md` and `03-verification-report.md`.\n'
        + footer('emad-ponytail')
    )
    (pt_dst / 'SKILL.md').write_text(pt_text, encoding='utf-8')
    (pt_dst / 'agents').mkdir(exist_ok=True)
    (pt_dst / 'agents/openai.yaml').write_text(
        yaml_text('emad-ponytail', 'Lean code generation, YAGNI diff review, and debt tracking', True),
        encoding='utf-8',
    )

    # 2. emad-caveman
    cm_dst = skills / 'emad-caveman'
    if cm_dst.exists():
        shutil.rmtree(cm_dst)
    cm_dst.mkdir(parents=True)
    v_cm = root / 'vendor' / 'caveman' / 'skills'
    _, cm_main = split_frontmatter((v_cm / 'caveman' / 'SKILL.md').read_text(encoding='utf-8'))
    _, cm_crew = split_frontmatter((v_cm / 'cavecrew' / 'SKILL.md').read_text(encoding='utf-8'))
    _, cm_rev = split_frontmatter((v_cm / 'caveman-review' / 'SKILL.md').read_text(encoding='utf-8'))
    _, cm_com = split_frontmatter((v_cm / 'caveman-commit' / 'SKILL.md').read_text(encoding='utf-8'))
    _, cm_cmp = split_frontmatter((v_cm / 'caveman-compress' / 'SKILL.md').read_text(encoding='utf-8'))
    _, unslop = split_frontmatter((V_SKILLS / 'unslop' / 'SKILL.md').read_text(encoding='utf-8'))
    _, tech_wr = split_frontmatter((V_SKILLS / 'technical-writing' / 'SKILL.md').read_text(encoding='utf-8'))
    _, ketchup = split_frontmatter((V_SKILLS / 'ketchup' / 'SKILL.md').read_text(encoding='utf-8'))

    shutil.copytree(v_cm / 'caveman-compress' / 'scripts', cm_dst / 'scripts')

    cm_text = (
        '---\n'
        'name: emad-caveman\n'
        'description: "Token-efficient high-signal communication, cavecrew compressed subagent output contracts, terse code review and commit formatting, memory/doc compression, and AI-slop elimination. Automatically linked to Design, Plan, and Action."\n'
        '---\n\n'
        '# Emad Caveman — Token Efficiency, Subagent Compression & Clean Technical Prose\n\n'
        '## Part 1 — High-Signal Token Efficiency (`caveman`)\n\n'
        + cm_main.strip()
        + '\n\n---\n\n## Part 2 — Compressed Subagent Delegation Contracts (`cavecrew`)\n\n'
        + cm_crew.strip()
        + '\n\n---\n\n## Part 3 — Terse Actionable Code Review Formatting (`caveman-review`)\n\n'
        + cm_rev.strip()
        + '\n\n---\n\n## Part 4 — Terse Conventional Commit Messages (`caveman-commit`)\n\n'
        + cm_com.strip()
        + '\n\n---\n\n## Part 5 — Markdown & Memory File Compression (`caveman-compress`)\n\n'
        + cm_cmp.strip()
        + '\n\n---\n\n## Part 6 — AI-Slop Removal & Clean Technical Writing (`unslop` + `technical-writing` + `ketchup`)\n\n'
        + PC.render(unslop.lstrip('\n'), principles, 'unslop/SKILL.md').strip()
        + '\n\n### Diataxis Technical Writing Standard\n\n'
        + PC.render(tech_wr.lstrip('\n'), principles, 'technical-writing/SKILL.md').strip()
        + '\n\n### Concise Status Catch-Up (`ketchup`)\n\n'
        + PC.render(ketchup.lstrip('\n'), principles, 'ketchup/SKILL.md').strip()
        + '\n\n## Emad project integration override\n\n'
        '- Active across `emad-01-design`, `emad-02-plan`, `emad-03-action`, and all subagents.\n'
        '- All files generated in `emad-project/` and all repository documentation must be written in concise, high-signal **English** with zero AI filler, while keeping every technical fact, negation (`not`/`never`/`only`), command, file path, and code block 100% intact.\n'
        + footer('emad-caveman')
    )
    (cm_dst / 'SKILL.md').write_text(cm_text, encoding='utf-8')
    (cm_dst / 'agents').mkdir(exist_ok=True)
    (cm_dst / 'agents/openai.yaml').write_text(
        yaml_text('emad-caveman', 'Token efficiency, cavecrew subagent compression, and AI-slop removal', True),
        encoding='utf-8',
    )
    return 2


def assemble_watch(skills):
    """Assemble emad-watch from vendor/claude-video with mandatory human confirmation gate."""
    watch_dst = skills / 'emad-watch'
    if watch_dst.exists():
        shutil.rmtree(watch_dst)
    watch_dst.mkdir(parents=True)
    v_watch = root / 'vendor' / 'claude-video'
    shutil.copytree(v_watch / 'scripts', watch_dst / 'scripts')

    watch_text = (
        '---\n'
        'name: emad-watch\n'
        'description: "Watch a video (URL or local path) using yt-dlp, ffmpeg scene frames, and captions/Whisper. Extracts visuals and transcript, presents a detailed breakdown to the human for confirmation, and routes to Design or Action."\n'
        '---\n\n'
        '# Emad Watch — Video Extraction & Human Confirmation Gate\n\n'
        '## Overview\n\n'
        'This skill processes video inputs (YouTube, Vimeo, Loom, X, Twitch clips, or local `.mp4`/`.mov`/`.webm` files) by extracting a timestamped transcript (native captions first, Whisper API as fallback) and scene-aware visual keyframes via `ffmpeg`.\n\n'
        '## Tool Dependencies & Preflight\n\n'
        '1. Requires `ffmpeg`, `ffprobe`, and `yt-dlp` in PATH.\n'
        '2. On first run, the preflight check is executed automatically:\n'
        '```bash\n'
        'python3 "${SKILL_DIR}/scripts/setup.py" --check\n'
        '```\n'
        'If missing binaries or setup is incomplete, run:\n'
        '```bash\n'
        'python3 "${SKILL_DIR}/scripts/setup.py"\n'
        '```\n\n'
        '## Core Workflow & Mandatory Human Confirmation Gate\n\n'
        'Whenever the user provides a video URL or local video file:\n\n'
        '### Step 1 — Run Watch Extraction\n'
        '```bash\n'
        'python3 "${SKILL_DIR}/scripts/watch.py" "<source>" --detail balanced\n'
        '```\n'
        '- Use `--detail transcript` for transcript-only extraction.\n'
        '- Use `--start` and `--end` to zoom into specific timestamps.\n'
        '- Read all extracted frame images using the file reading tool to inspect UI layouts, diagrams, code, and errors.\n\n'
        '### Step 2 — Mandatory Pre-Execution Human Confirmation Gate (CRITICAL)\n\n'
        '**NEVER start editing code, modifying files, or executing implementation directly after watching a video.**\n\n'
        'Before taking any action, you MUST present a comprehensive, structured breakdown in chat detailing what the video contains:\n\n'
        '1. **Video Metadata & Source:** Duration, resolution, source URL/path, and caption method.\n'
        '2. **Visual Observation (Keyframes):** Exact UI layouts, interactions, visual bug symptoms, code snippets, architectural diagrams, and error banners shown on screen.\n'
        '3. **Dialogue & Audio Content:** Key spoken or captioned statements with timestamps.\n'
        '4. **Extracted Intent & Requested Changes:** The concrete problem to solve, feature to build, or behavior to modify as inferred from the video.\n\n'
        'You MUST conclude with this explicit confirmation prompt:\n'
        '> **"Please confirm if this understanding accurately reflects what is in the video and what you want done before we begin editing/implementation."**\n\n'
        '**PAUSE AND WAIT.** Do not write any code, create task cards, or touch files until the user explicitly confirms the breakdown.\n\n'
        '### Step 3 — Post-Confirmation Route to Emad Stages\n\n'
        'Once the user confirms the breakdown:\n'
        '- **New Feature / Redesign:** Hand off to `emad-01-design` (recording the extracted video observations in `01-interview-decisions.md` as baseline ground truth).\n'
        '- **Bug Fix / Defect Repro:** Hand off to `emad-03-action` or `emad-playbooks` (`bug-fix.md`) (using the video repro as the failing red-loop scenario).\n'
        '- **Conceptual / Instructional:** Answer the question directly with timestamped citations.\n\n'
        '## Working Directory Cleanup\n\n'
        'After user confirmation and handoff, clean up the temporary working folder when no longer needed:\n'
        '```bash\n'
        'rm -rf "<work-dir>"\n'
        '```\n\n'
        '## Emad project integration override\n\n'
        '- Invoked automatically by `emad-ask` when a video URL or file path is shared, or by `emad-01-design` and `playbooks/bug-fix` when requirements or bug repros are in video format.\n'
        '- Always presents the full content breakdown and waits for human confirmation before modifying any code.\n'
        + footer('emad-watch')
    )
    (watch_dst / 'SKILL.md').write_text(watch_text, encoding='utf-8')
    (watch_dst / 'agents').mkdir(exist_ok=True)
    (watch_dst / 'agents/openai.yaml').write_text(
        yaml_text('emad-watch', 'Video extraction, detailed content presentation, and confirmation gate before editing', True),
        encoding='utf-8',
    )
    return 1


def _reverse_stage_for_route(route_id: str) -> str:
    """Default Emad orchestrator stage mapped to a reverse-skill route."""
    if route_id in {'R27'}:
        return 'emad-01-design / emad-02-plan'
    if route_id in {'R40'}:
        return 'emad-03-action / emad-review'
    return 'emad-01-design (deconstruct) / emad-03-action (execute)'


def _build_reverse_modules_ref() -> str:
    """Generate a 100%-English catalog of all vendor/reverse-skill routes and orchestrator modules."""
    rev_root = root / 'vendor' / 'reverse-skill'
    cfg = json.loads((rev_root / 'skills' / 'config' / 'routing.json').read_text(encoding='utf-8-sig'))
    routes = cfg.get('routes', {})
    priority = cfg.get('priority', [])

    lines = [
        '# Reverse-Skill Specialist Modules & Emad Workflow Map',
        '',
        'This catalog is auto-generated from `vendor/reverse-skill/skills/config/routing.json` (`'
        + str(len(priority))
        + '` priority-ordered routes). Following the progressive-disclosure design of `reverse-skill`, '
        'only ONE `PRIMARY` specialist `SKILL.md` is opened per task after running `tools/reverse_gate.py route` / `master-route.sh`.',
        '',
        '## Priority Routing Table (R0-R45)',
        '',
        '| Priority | Route ID | Domain Label | Specialist Skill | Default Emad Stage |',
        '|---:|---|---|---|---|',
    ]
    for idx, rid in enumerate(priority, 1):
        r = routes[rid]
        lines.append(
            f"| {idx} | `{rid}` | {r['label']} | `vendor/reverse-skill/skills/{r['skill']}` | `{_reverse_stage_for_route(rid)}` |"
        )

    lines.extend([
        '',
        '## Helper Sub-Skills & CTF Sandbox Modules',
        '',
        '- Sub-skills under `vendor/reverse-skill/skills/`: `reverse-engineering/dsl-vm-reverse/SKILL.md`, `pentest-tools/src-hunter/SKILL.md`',
    ])
    ctf_dir = rev_root / 'CTF-Sandbox-Orchestrator'
    if ctf_dir.is_dir():
        comp_mods = sorted(p.parent.name for p in ctf_dir.glob('*/SKILL.md'))
        lines.append(
            f"- Sidecar CTF modules under `vendor/reverse-skill/CTF-Sandbox-Orchestrator/` ({len(comp_mods)} modules): "
            + ', '.join(f'`{m}`' for m in comp_mods)
        )
    lines.append('')
    return '\n'.join(lines)


def assemble_reverse(skills):
    """Assemble emad-reverse from vendor/reverse-skill with strict scope gates and Emad stage integration."""
    rev_dst = skills / 'emad-reverse'
    if rev_dst.exists():
        shutil.rmtree(rev_dst)
    rev_dst.mkdir(parents=True)
    (rev_dst / 'references').mkdir(parents=True, exist_ok=True)
    (rev_dst / 'references' / 'modules.md').write_text(_build_reverse_modules_ref(), encoding='utf-8')

    rev_text = (
        '---\n'
        'name: emad-reverse\n'
        'description: "Unified reverse-engineering, app/concept deconstruction, and cybersecurity router backed by vendor/reverse-skill (45+ specialist modules across binary, APK/iOS, JS, firmware, API, code-audit, and pentest). Automatically invoked by emad-ask, emad-01-design, emad-02-plan, and emad-03-action."\n'
        '---\n\n'
        '# Emad Reverse — Reverse Engineering, Deconstruction & Security Router\n\n'
        '## Overview\n\n'
        'This skill unifies the full `vendor/reverse-skill/` router and 45+ specialist cybersecurity modules under the `emad-*` workflow. '
        'The user never needs to invoke `reverse-skill` by name: whenever a request involves deconstructing or rebuilding an existing application/concept, '
        'analyzing binaries (`exe`, `dll`, `so`, `elf`, `macho`, `.NET`, `Go/Rust`), Android/iOS packages (`apk`, `ipa`), frontend JS signatures/DSL VMs, '
        'firmware/IoT, protocols/PCAPs, CTF challenges, or security auditing/pentesting, this skill runs automatically.\n\n'
        '**Implicit trigger (code-enforced):** `python3 tools/emad.py route "<request>"` returns `reverse_required: true` and the matched '
        '`external_reference` whenever a request cites behavior in another product, in English ("like in Trello", "Shopify has", '
        '"same as Notion", "Linear-style") or Arabic (for example "zay" / "nafs ... elli fi" + an app name). On that signal this skill is mandatory '
        'inside `emad-01-design` even though the user never said "reverse". For a named product with no artifact, start with public docs, screenshots, '
        'and demos (passive, no scope gate needed); any live probing still requires `scope.md` + human approval.\n\n'
        'See `references/modules.md` for the full generated table of all 44 `routing.json` routes (`R0-R45`), sub-skills, and CTF Sandbox modules.\n\n'
        '## Step 1 — Code-Enforced Route via Single Source of Truth (`routing.json`)\n\n'
        'Run the Emad wrapper (works identically across macOS/Linux/Windows and maps to the right Emad stage) OR native router:\n'
        '```bash\n'
        'python3 tools/reverse_gate.py route --hint "<task>" --write-scope\n'
        '```\n'
        'Platform-native entrypoints under `vendor/reverse-skill/`:\n'
        '- **macOS / Linux / Kali:** `bash vendor/reverse-skill/skills/scripts/master-route.sh --hint "<task>"`\n'
        '- **Windows:** `powershell -NoProfile -ExecutionPolicy Bypass -File vendor/reverse-skill/skills/scripts/master-route.ps1 -Hint "<task>"`\n'
        'Read `vendor/reverse-skill/skills/MASTER-ROUTING.md` and `vendor/reverse-skill/skills/routing.md` when disambiguating.\n\n'
        '## Step 2 — Mandatory Scope & Auth Gate (`scope.md`)\n\n'
        'Before ANY active scan, dynamic hook, exploit, or target `ACT`:\n'
        '1. Initialize `work/<case>/scope.md` using `case-init`:\n'
        '   - **Local files / offline samples / project source code:**\n'
        '     ```bash\n'
        '     bash vendor/reverse-skill/skills/scripts/case-init.sh --hint "<task>" --case-name "<case>" --preset offline-sample --sample "<path>"\n'
        '     ```\n'
        '   - **Live / network targets:** Initialize `scope.md` with `auth.status=pending`; obtain explicit human approval for the exact target. Set `EMAD_REVERSE_APPROVAL_FILE` to a user-controlled JSON file outside the project containing `status: granted`, exact `assets` array, `approved_by`, and `approved_at`. Only then set `auth.status=granted` and run the gate.\n'
        '2. Verify the hard gate (`--force` / `-Force` NEVER bypasses `auth.status=granted`):\n'
        '   ```bash\n'
        '   bash vendor/reverse-skill/skills/scripts/case-guard.sh --case-root work/<case>\n'
        '   ```\n\n'
        '## Step 3 — Lazy-Load One PRIMARY Specialist & Automatic Tool Bootstrap\n\n'
        '1. Open ONLY the matched `PRIMARY` specialist `SKILL.md` under `vendor/reverse-skill/skills/<module>/SKILL.md` (or `vendor/reverse-skill/CTF-Sandbox-Orchestrator/` for CTF) — preserve progressive disclosure so context stays lean.\n'
        '2. Check `vendor/reverse-skill/skills/tool-index.md` and `python3 tools/reverse_gate.py detect-tools` for verified local tool paths. Never guess binary paths.\n'
        '3. For missing auto-installable capabilities, run `bash vendor/reverse-skill/skills/scripts/bootstrap-reverse.sh <cap>` and refresh the tool index, then verify availability. Report failed installs and manual-only capabilities accurately. Tool installation does not authorize probing a live target.\n\n'
        '## Step 4 — Evidence Chain, Strict Hash Gate & Emad Stage Handoff\n\n'
        '1. Produce structured `Evidence -> Finding -> Path` records per `vendor/reverse-skill/skills/ops/evidence-finding-path.md` with real SHA-256 `content_hash` entries.\n'
        '2. Enforce the combined scope + SHA-256 evidence gate before handoff (`validate_feature.py` also invokes this gate automatically whenever `work/<case>` is referenced in `03-verification-report.md`):\n'
        '   ```bash\n'
        '   python3 tools/reverse_gate.py verify-case work/<case> --require-strict\n'
        '   python3 vendor/reverse-skill/skills/case-review/scripts/review_case.py work/<case> --verify-hashes --strict\n'
        '   ```\n'
        '3. Feed verified findings directly into the calling Emad stage:\n'
        '   - **`emad-01-design`:** Ground `01-interview-decisions.md` and `<NNN>-<slug>-design.md` in deconstructed capabilities, flows, and constraints when rebuilding an app/concept.\n'
        '   - **`emad-02-plan`:** Feed reversed API/protocol contracts and threat-model mitigations into `02-architecture.md` and `02-verification-plan.md`.\n'
        '   - **`emad-03-action`:** Execute security audits (`code-audit`, `api-security`, `supply-chain-security`) or reverse tasks and store sanitized evidence under `emad-project/<NNN-slug>/verification/` linking the verified `work/<case>` package.\n\n'
        '## Emad project integration override\n\n'
        '- Invoked automatically by `emad-ask`, `emad-01-design`, `emad-02-plan`, or `emad-03-action` whenever reverse engineering, app/concept deconstruction, or security auditing is needed, including implicit references to features in other programs.\n'
        '- Strictly enforces `tools/reverse_gate.py verify-case` (`work/<case>/scope.md` + `review_case.py --verify-hashes --strict`) before any active `ACT` or handoff.\n'
        + footer('emad-reverse')
    )
    (rev_dst / 'SKILL.md').write_text(rev_text, encoding='utf-8')
    (rev_dst / 'agents').mkdir(exist_ok=True)
    (rev_dst / 'agents/openai.yaml').write_text(
        yaml_text('emad-reverse', 'Scope-gated reverse engineering, app deconstruction, and security router', True),
        encoding='utf-8',
    )
    return 1


def assemble_pstack(skills):
    principles = PC.principle_names(V_SKILLS)
    count = 0
    for src_name, (name, label, short, implicit) in PC.ACTIVE.items():
        src = V_SKILLS / src_name
        dst = skills / name
        assert (src / 'SKILL.md').is_file(), src
        if dst.exists():
            shutil.rmtree(dst)
        copy_tree(src, dst, PC.EXCLUDE_ACTIVE.get(src_name, ()))
        for md in sorted(dst.rglob('*.md')):
            key = f"{src_name}/{md.relative_to(dst).as_posix()}"
            md.write_text(PC.render(md.read_text(encoding='utf-8'), principles, key), encoding='utf-8')
        p = dst / 'SKILL.md'
        s = p.read_text(encoding='utf-8')
        s = re.sub(r'(?m)^name: .+$', 'name: ' + name, s, count=1)
        s = s.rstrip() + '\n'

        # Merge secondary pstack skills into their unified ACTIVE skill
        if name == 'emad-interrogate':
            _, br_body = split_frontmatter((V_SKILLS / 'blast-radius' / 'SKILL.md').read_text(encoding='utf-8'))
            s += (
                '\n---\n\n## Part 2 — Shared-Code Blast-Radius Proof (`blast-radius`)\n\n'
                + PC.render(br_body.lstrip('\n'), principles, 'blast-radius/SKILL.md').rstrip()
                + '\n'
            )
        elif name == 'emad-how':
            _, teach_body = split_frontmatter((V_SKILLS / 'teach' / 'SKILL.md').read_text(encoding='utf-8'))
            s += (
                '\n---\n\n## Part 2 — Progressive Visual Teaching (`teach`)\n\n'
                + PC.render(teach_body.lstrip('\n'), principles, 'teach/SKILL.md').rstrip()
                + '\n'
            )
        elif name == 'emad-formal-verification':
            _, mfv_body = split_frontmatter((V_SKILLS / 'maintain-formal-verification-skill' / 'SKILL.md').read_text(encoding='utf-8'))
            _, sc_body = split_frontmatter((V_SKILLS / 'statechart' / 'SKILL.md').read_text(encoding='utf-8'))
            s += (
                '\n---\n\n## Part 2 — Maintaining Formal Verification (`maintain-formal-verification-skill`)\n\n'
                + PC.render(mfv_body.lstrip('\n'), principles, 'maintain-formal-verification-skill/SKILL.md').rstrip()
                + '\n\n---\n\n## Part 3 — TLA+ Statechart Model Checking (`statechart`)\n\n'
                + PC.render(sc_body.lstrip('\n'), principles, 'statechart/SKILL.md').rstrip()
                + '\n'
            )
            # Copy statechart references and scripts (excluding scripts/test)
            sc_src = V_SKILLS / 'statechart'
            copy_tree(sc_src / 'references', dst / 'references')
            copy_tree(sc_src / 'scripts', dst / 'scripts', ('test',))
            for md in sorted((dst / 'references').rglob('*.md')):
                key = f"statechart/references/{md.relative_to(dst / 'references').as_posix()}"
                md.write_text(PC.render(md.read_text(encoding='utf-8'), principles, key), encoding='utf-8')

        if src_name in PC.NEEDS_HARNESS:
            s += PC.HARNESS_POINTER
        s += '\n## Emad project integration override\n\n' + override_text(OVERRIDES / f'{name}.md')
        s = s.rstrip() + '\n' + footer(name)
        p.write_text(s, encoding='utf-8')
        (dst / 'agents').mkdir(exist_ok=True)
        (dst / 'agents/openai.yaml').write_text(yaml_text(name, short, implicit), encoding='utf-8')
        count += 1

    # 24 principles -> emad-principles/references/principles/<name>.md
    pdir = skills / PC.PRINCIPLES_SKILL / 'references' / 'principles'
    if pdir.exists():
        shutil.rmtree(pdir)
    pdir.mkdir(parents=True)
    for pname in principles:
        _, body = split_frontmatter((V_SKILLS / (PC.PRINCIPLE_DIRS + pname) / 'SKILL.md').read_text(encoding='utf-8'))
        (pdir / f'{pname}.md').write_text(
            PC.render(body.lstrip('\n'), principles, PC.PRINCIPLE_DIRS + pname + '/SKILL.md'),
            encoding='utf-8',
        )

    # Copy create-verification-skill/references/feature-map-example -> emad-verification/references/feature-map-example
    fm_dst = skills / 'emad-verification' / 'references' / 'feature-map-example'
    if fm_dst.exists():
        shutil.rmtree(fm_dst)
    shutil.copytree(V_SKILLS / 'create-verification-skill' / 'references' / 'feature-map-example', fm_dst)

    # playbooks, bugbot triage and scripts -> emad-playbooks
    pb = skills / PC.PLAYBOOKS_SKILL
    for sub in ('playbooks', 'scripts'):
        if (pb / sub).exists():
            shutil.rmtree(pb / sub)
    (pb / 'playbooks').mkdir(parents=True)
    (pb / 'references').mkdir(exist_ok=True)
    base = override_text(OVERRIDES / 'playbooks' / '_base.md')
    for f in sorted((V_SKILLS / 'poteto-mode' / 'playbooks').glob('*.md')):
        text = PC.render(f.read_text(encoding='utf-8'), principles, 'poteto-mode/playbooks/' + f.name).rstrip() + '\n\n#### Emad integration\n\n'
        specific = OVERRIDES / 'playbooks' / f.name
        if specific.exists():
            text += override_text(specific)
        text += base
        (pb / 'playbooks' / f.name).write_text(text, encoding='utf-8')
    (pb / 'references' / 'bugbot-triage.md').write_text(
        PC.render((V_SKILLS / 'poteto-mode' / 'references' / 'bugbot-triage.md').read_text(encoding='utf-8'), principles, 'poteto-mode/references/bugbot-triage.md'),
        encoding='utf-8',
    )
    shutil.copytree(V_SKILLS / 'poteto-mode' / 'scripts', pb / 'scripts')
    return count


def sync_footers(skills):
    for name in CORE + NATIVE:
        p = skills / name / 'SKILL.md'
        text = p.read_text(encoding='utf-8')
        assert text.count(FOOTER_MARK) <= 1, name
        if FOOTER_MARK in text:
            text = text[:text.index(FOOTER_MARK)]
        p.write_text(text.rstrip() + '\n' + footer(name), encoding='utf-8')
    for name in CORE + NATIVE:
        short = next(row[1] for row in ORDER if row[0] == name)
        (skills / name / 'agents').mkdir(exist_ok=True)
        (skills / name / 'agents/openai.yaml').write_text(yaml_text(name, short, name in NUMBERED or name == 'emad-ask'), encoding='utf-8')


def run(skills):
    clean_obsolete_skills(skills)
    n1 = assemble_existing(skills)
    n_pc = assemble_ponytail_and_caveman(skills)
    n_watch = assemble_watch(skills)
    n_reverse = assemble_reverse(skills)
    n2 = assemble_pstack(skills)
    sync_footers(skills)
    assert set(ROUTES) == {row[0] for row in ORDER}, 'every skill needs an owner and trigger'
    lines = [
        '# Automatic Skill Ownership',
        '',
        'Generated from `tools/workflow_catalog.py`; do not edit by hand.',
        '',
        '| Skill | Owner | Trigger |',
        '|---|---|---|',
    ]
    lines += [f'| `{name}` | {ROUTES[name][0]} | {ROUTES[name][1]} |' for name, *_ in ORDER]
    (skills / 'emad-principles/references/skill-ownership.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return n1 + n_pc + n_watch + n_reverse, n2


def tree_files(base):
    return {
        p.relative_to(base).as_posix(): p
        for p in sorted(base.rglob('*'))
        if p.is_file()
        and not p.relative_to(base).parts[0].startswith('emad-verify-')
        and p.relative_to(base).parts[0] not in STANDALONE_SKILLS
    }


def check():
    active = root / '.agents' / 'skills'
    with tempfile.TemporaryDirectory() as tmp:
        tmp_skills = Path(tmp) / 'skills'
        shutil.copytree(active, tmp_skills)
        run(tmp_skills)
        problems = []
        a, t = tree_files(active), tree_files(tmp_skills)
        for rel in sorted(set(a) | set(t)):
            if rel not in a:
                problems.append(f'missing in active: {rel}')
            elif rel not in t:
                problems.append(f'unexpected in active (not generated, hand edit?): {rel}')
            elif a[rel].read_bytes() != t[rel].read_bytes():
                problems.append(f'differs from generated: {rel}')
    return problems


if __name__ == '__main__':
    if '--check' in sys.argv[1:]:
        problems = check()
        for line in problems:
            print('DRIFT:', line)
        if problems:
            raise SystemExit(1)
        print('active skills match the generator output')
    else:
        a, b = run(root / '.agents' / 'skills')
        print('assembled', a, 'namespaced upstream/unified skills and', b, 'pstack-derived skills')
