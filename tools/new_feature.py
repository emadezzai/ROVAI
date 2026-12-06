"""Create one or more numbered feature folders (and optional 000-venture-blueprint).

Usage (from a project root containing emad-project/):
  python3 tools/new_feature.py <feature-slug>
  python3 tools/new_feature.py <slug-1> <slug-2> <slug-3> ...
  python3 tools/new_feature.py --venture [<slug-1> <slug-2> ...]
  python3 tools/new_feature.py --fix <bug-slug>

--fix scaffolds the defect track: a slim design (bug, repro, expected, AC-01 regression), a verification
plan and one task card, so bug fixes get the same evidence + screenshot + finish gate as features.

--venture creates 000-venture-blueprint/ with structured templates and features.json.
Whenever features.json exists, every new feature folder is registered in it
(phase 1, no dependencies, status DRAFT) so tools/venture.py check stays consistent.
"""
from pathlib import Path
import json
import re
import sys

SLUG_RE = re.compile(r'^(?:\d{3}-)?([a-z0-9]+(?:-[a-z0-9]+)*)$')
DOMAINS = (
    'Vision, Wedge & Working Backwards', 'Revenue Model, Pricing & Billing', 'Personas, Tenancy & RBAC',
    'Core Value Loop & Functional Epics', 'End-to-End User Journeys', 'UX Visual Identity & Experience',
    'Domain Model, Glossary & Invariants', 'AI, Search, Automation & Integrations',
    'Admin, Operations, Analytics & Audit', 'Growth Loops, Notifications & Retention',
    'Security, Compliance, Performance & Reliability', 'Release Phasing, KPIs & Catalog Sign-Off',
)
BLUEPRINT = {
    '00-venture-vision-and-prfaq.md': (
        '# 000 Venture Vision, PRFAQ & Business Case\n\nStatus: DRAFT\n\n'
        '## Success Metrics (each metric names the analytics event that measures it)\n\n'
        '| ID | Metric | Target | Event | Counter-Metric |\n|---|---|---|---|---|\n'
    ),
    '01-market-and-competitor-report.md': (
        '# 000 Market, Competitor Teardown & Revenue Recon\n\nStatus: DRAFT\n\n'
        '## Competitor Teardown (every row cites a dated http(s) source)\n\n'
        '| Competitor | Type | Pricing | 1-3 Star Pain | Our Wedge | Source |\n|---|---|---|---|---|---|\n'
    ),
    '02-interview-and-idea-ledger.md': (
        '# 000 Enterprise Question Ledger & Forged Ideas\n\nStatus: DRAFT\n\n'
        '## Session State (resume point; update after every round)\n\n'
        '- Current domain: 1\n- Last question: -\n- Next question: Q001\n- Mode: Deep Coaching\n\n'
        '## Domain Coverage (stop rule: every domain COVERED or ASSUMED)\n\n'
        '| # | Domain | Coverage | Questions | Open Gaps |\n|---|---|---|---|---|\n'
        + ''.join(f'| {i} | {d} | OPEN | 0 | - |\n' for i, d in enumerate(DOMAINS, 1))
        + '\n## Contradictions (consistency pass after every domain)\n\n'
        '| ID | Conflict | Resolution | State |\n|---|---|---|---|\n| - | - | - | - |\n\n'
        '## Decision Ledger\n\n| ID | Question | Answer | Source | Spawned |\n|---|---|---|---|---|\n\n'
        '## Idea Catalog\n\n| ID | Idea | Lens | Verdict | Reason |\n|---|---|---|---|---|\n'
    ),
    '03-ux-design-and-experience.md': '# 000 UX Visual Identity (DESIGN.md) & Experience Spine (EXPERIENCE.md)\n\nStatus: DRAFT\n',
    '04-feature-roadmap-and-catalog.md': (
        '# 000 Master Feature Roadmap, Dependency Graph & Catalog\n\nStatus: DRAFT\n\n'
        'Machine-readable source of truth: `features.json` (validated by `python3 tools/venture.py check`).\n'
    ),
    '06-assumptions-and-experiments.md': (
        '# 000 Riskiest Assumptions & Kill-Criteria Experiments\n\nStatus: DRAFT\n\n'
        '| ID | Assumption | Risk | Test | Kill Criterion | State |\n|---|---|---|---|---|---|\n'
    ),
}


FIX_DESIGN = '''# {id} {slug} — defect design

Status: DRAFT
Type: FIX
Date: {date}

## Bug

- Observed: <what happens, exact error text or screenshot>
- Expected: <what should happen>
- Repro: <numbered steps a non-developer could follow>
- Where: <file:line once found>
- Memory recall: <output of `python3 tools/memory.py recall` for this error, or "no match">

## Root cause

<one paragraph, filled during Action after the failing test is red>

## Acceptance Criteria

AC-01: Regression — Given <repro preconditions> When <repro action> Then <expected behavior> (R2)
'''
FIX_PLAN = '''# {id} {slug} — Verification Plan

Status: DRAFT
- UI impact: <YES | NO — reason>

## Verification Matrix

| AC | Risk | Required | Method | Driver | Evidence |
|---|---|---|---|---|---|
| AC-01 | R2 | V3 | Failing regression test first, then drive the real repro path and read back state | <test runner + emad-verify-app> | verification/01-ac01-regression/run.log |

## Waivers

| ID | AC | Required | Accepted | Reason | Date |
|---|---|---|---|---|---|
| (none) | | | | | |
'''
FIX_CARDS = '''# {id} {slug} — Task Cards

- [ ] T-01: `python3 tools/test_map.py for <suspect files>` → reproduce as a failing test in that existing/suggested test file (red), fix the root cause (green), drive the real repro path on the live dev loop (`tools/devloop.py start`), capture evidence with tools/evidence.py, list the test in `## Tests Added or Updated` — AC-01 — Verify: V3
'''


def main(args):
    if '--fix' in args:
        from datetime import date
        slug_args = [a for a in args if a != '--fix']
        if len(slug_args) != 1 or not SLUG_RE.fullmatch(slug_args[0]):
            raise SystemExit('Usage: python3 tools/new_feature.py --fix <bug-slug>')
        slug = SLUG_RE.fullmatch(slug_args[0]).group(1)
        root = Path.cwd() / 'emad-project'
        root.mkdir(exist_ok=True)
        dirs = [p for p in root.iterdir() if p.is_dir() and re.match(r'^\d{3}-', p.name) and not p.name.startswith('000-')]
        fid = f"{max((int(p.name[:3]) for p in dirs), default=0) + 1:03d}"
        feature = root / f'{fid}-{slug}'
        feature.mkdir()
        fmt = {'id': fid, 'slug': slug, 'date': date.today().isoformat()}
        (feature / f'{fid}-{slug}-design.md').write_text(FIX_DESIGN.format(**fmt), encoding='utf-8')
        (feature / '02-verification-plan.md').write_text(FIX_PLAN.format(**fmt), encoding='utf-8')
        (feature / '02-task-cards.md').write_text(FIX_CARDS.format(**fmt), encoding='utf-8')
        print(feature)
        return
    venture_mode = '--venture' in args
    slugs = []
    for arg in (a for a in args if a != '--venture'):
        m = SLUG_RE.fullmatch(arg)
        if not m:
            raise SystemExit(f'Invalid feature slug: {arg!r} (expected lowercase kebab-case)')
        slugs.append(m.group(1))
    if not venture_mode and not slugs:
        raise SystemExit('Usage: python3 tools/new_feature.py [--venture] <feature-slug> [<feature-slug-2> ...]')

    root = Path.cwd() / 'emad-project'
    root.mkdir(exist_ok=True)
    bp = root / '000-venture-blueprint'
    catalog_path = bp / 'features.json'
    if venture_mode:
        bp.mkdir(exist_ok=True)
        for name, text in BLUEPRINT.items():
            if not (bp / name).exists():
                (bp / name).write_text(text, encoding='utf-8')
        if not catalog_path.exists():
            catalog_path.write_text(json.dumps({'status': 'DRAFT', 'features': []}, indent=2) + '\n', encoding='utf-8')
        print(bp)
    catalog = json.loads(catalog_path.read_text(encoding='utf-8')) if catalog_path.exists() else None

    feature_dirs = [p for p in root.iterdir() if p.is_dir() and re.match(r'^\d{3}-', p.name) and not p.name.startswith('000-')]
    existing = {p.name[4:]: p for p in feature_dirs}
    next_id = max((int(p.name[:3]) for p in feature_dirs), default=0) + 1
    registered = {f['slug'] for f in catalog['features']} if catalog is not None else set()

    def register(feature_id, slug):
        if catalog is not None and slug not in registered:
            registered.add(slug)
            catalog['features'].append({'id': feature_id, 'slug': slug, 'title': slug.replace('-', ' ').title(),
                                        'phase': 1, 'depends_on': [], 'decisions': [], 'status': 'DRAFT'})

    for slug in slugs:
        if slug in existing:
            register(existing[slug].name[:3], slug)
            print(existing[slug])
            continue
        feature_id = f'{next_id:03d}'
        next_id += 1
        feature = root / f'{feature_id}-{slug}'
        feature.mkdir()
        (feature / '01-interview-decisions.md').write_text(
            f'# {feature_id} {slug} — interview decisions\n\nStatus: DRAFT\n', encoding='utf-8')
        (feature / f'{feature_id}-{slug}-design.md').write_text(
            f'# {feature_id} {slug} — feature design\n\nStatus: DRAFT; awaiting interview.\n', encoding='utf-8')
        register(feature_id, slug)
        print(feature)
    if catalog is not None:
        catalog['features'].sort(key=lambda f: f['id'])
        catalog_path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main(sys.argv[1:])
