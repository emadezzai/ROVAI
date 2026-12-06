"""Enforce the Enterprise Venture catalog: emad-project/000-venture-blueprint/features.json.

Usage (from the project root that contains emad-project/):
  python3 tools/venture.py check               validate blueprint, catalog, folders, and per-status gates
  python3 tools/venture.py next [--all]        print the next feature(s) whose dependencies are all VERIFIED
  python3 tools/venture.py order               print the full dependency (build) order
  python3 tools/venture.py set <NNN> <STATUS>  move a feature to STATUS only if that status's gate passes
  python3 tools/venture.py stale <D-NNN>       mark every non-DRAFT feature governed by a changed decision STALE

Exit code 0 when no problems are found; every problem prints one line.
"""
from pathlib import Path
import json
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from validate_feature import check_plan, check_report, find_table  # noqa: E402

VENTURE_STATUSES = ('DRAFT', 'CONFIRMED')
STATUSES = ('DRAFT', 'DESIGNED', 'PLANNED', 'IN_PROGRESS', 'VERIFIED', 'STALE')
RANK = {'DRAFT': 0, 'STALE': 0, 'DESIGNED': 1, 'PLANNED': 2, 'IN_PROGRESS': 3, 'VERIFIED': 4}
BLUEPRINT_FILES = (
    '00-venture-vision-and-prfaq.md',
    '01-market-and-competitor-report.md',
    '02-interview-and-idea-ledger.md',
    '03-ux-design-and-experience.md',
    '04-feature-roadmap-and-catalog.md',
    '06-assumptions-and-experiments.md',
)
DOMAIN_COUNT = 12
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')


def blueprint(root):
    return root / 'emad-project' / '000-venture-blueprint'


def load(root):
    path = blueprint(root) / 'features.json'
    if not path.is_file():
        raise SystemExit(f'FAIL: {path} not found (run: python3 tools/new_feature.py --venture <slug> ...)')
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except json.JSONDecodeError as e:
        raise SystemExit(f'FAIL: {path}: invalid JSON: {e}')


def save(root, data):
    path = blueprint(root) / 'features.json'
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def folder(root, f):
    return root / 'emad-project' / f"{f['id']}-{f['slug']}"


def read(path):
    return path.read_text(encoding='utf-8') if path.is_file() else ''


def topo_order(features):
    """Return ids in dependency order (ties broken by id), or None when a cycle exists."""
    deps = {f['id']: set(f.get('depends_on', [])) for f in features}
    done, order = set(), []
    while len(order) < len(deps):
        ready = sorted(i for i, d in deps.items() if i not in done and d <= done)
        if not ready:
            return None
        done.add(ready[0])
        order.append(ready[0])
    return order


def check_catalog(root, data):
    problems = []
    if data.get('status') not in VENTURE_STATUSES:
        problems.append(f"features.json: status must be one of {VENTURE_STATUSES}, got {data.get('status')!r}")
    features = data.get('features')
    if not isinstance(features, list) or not features:
        return problems + ['features.json: "features" must be a non-empty list']
    ids, slugs = set(), set()
    for f in features:
        fid, slug = f.get('id', ''), f.get('slug', '')
        tag = f'feature {fid or "?"}'
        if not re.fullmatch(r'\d{3}', str(fid)) or fid == '000':
            problems.append(f'{tag}: id must be a 3-digit string other than 000')
        if fid in ids:
            problems.append(f'{tag}: duplicate id')
        if not SLUG.fullmatch(str(slug)):
            problems.append(f'{tag}: slug must be lowercase kebab-case, got {slug!r}')
        if slug in slugs:
            problems.append(f'{tag}: duplicate slug {slug!r}')
        ids.add(fid)
        slugs.add(slug)
        if f.get('phase') not in (1, 2, 3):
            problems.append(f"{tag}: phase must be 1, 2, or 3, got {f.get('phase')!r}")
        if f.get('status') not in STATUSES:
            problems.append(f"{tag}: status must be one of {STATUSES}, got {f.get('status')!r}")
        if not isinstance(f.get('depends_on'), list):
            problems.append(f'{tag}: depends_on must be a list')
            f['depends_on'] = []
        if not isinstance(f.get('decisions'), list) or not all(re.fullmatch(r'D-\d{3,}', str(d)) for d in f['decisions']):
            problems.append(f'{tag}: decisions must be a list of D-NNN ids')
    by_id = {f['id']: f for f in features if 'id' in f}
    for f in features:
        for dep in f.get('depends_on', []):
            if dep == f.get('id'):
                problems.append(f"feature {f['id']}: depends on itself")
            elif dep not in by_id:
                problems.append(f"feature {f['id']}: depends on unknown feature {dep!r}")
            elif isinstance(by_id[dep].get('phase'), int) and isinstance(f.get('phase'), int) and by_id[dep]['phase'] > f['phase']:
                problems.append(f"feature {f['id']}: phase {f['phase']} depends on later-phase feature {dep} (phase {by_id[dep]['phase']})")
    if not problems and topo_order(features) is None:
        problems.append('features.json: dependency cycle detected')
    project = root / 'emad-project'
    catalog_dirs = {f"{f.get('id')}-{f.get('slug')}" for f in features}
    for f in features:
        if not folder(root, f).is_dir():
            problems.append(f"feature {f.get('id')}: folder emad-project/{f.get('id')}-{f.get('slug')}/ is missing")
    for p in sorted(project.iterdir()):
        if p.is_dir() and re.match(r'^\d{3}-', p.name) and not p.name.startswith('000-') and p.name not in catalog_dirs:
            problems.append(f'emad-project/{p.name}/ exists but is not registered in features.json')
    return problems


def table_or_problem(text, header, label):
    rows = find_table(text.splitlines(), header)
    return rows, ([] if rows else [f"{label}: table with columns {' | '.join(header)} not found or empty"])


def check_confirmed(root, data):
    """Gates that must hold before the feature catalog is signed off (venture status CONFIRMED)."""
    bp = blueprint(root)
    problems = []
    for name in BLUEPRINT_FILES:
        if re.search(r'(?m)^Status:\s*DRAFT\b', read(bp / name)):
            problems.append(f'000-venture-blueprint/{name}: still Status: DRAFT')
    ledger = read(bp / '02-interview-and-idea-ledger.md')
    rows, p = table_or_problem(ledger, ['Domain', 'Coverage'], '02-interview-and-idea-ledger.md')
    problems += p
    if rows:
        if len(rows) != DOMAIN_COUNT:
            problems.append(f'02-interview-and-idea-ledger.md: domain coverage table has {len(rows)} rows, expected {DOMAIN_COUNT}')
        for r in rows:
            if r['Coverage'] not in ('COVERED', 'ASSUMED'):
                problems.append(f"02-interview-and-idea-ledger.md: domain {r['Domain']!r} coverage is {r['Coverage']!r} (must be COVERED or ASSUMED)")
    rows, p = table_or_problem(ledger, ['ID', 'Conflict', 'Resolution', 'State'], '02-interview-and-idea-ledger.md contradictions')
    problems += p
    for r in rows:
        if r['State'] != 'RESOLVED' and r['ID'] != '-':
            problems.append(f"02-interview-and-idea-ledger.md: contradiction {r['ID']} is {r['State']!r} (must be RESOLVED)")
    defined = set(re.findall(r'\bD-\d{3,}\b', ledger))
    for f in data['features']:
        for d in f.get('decisions', []):
            if d not in defined:
                problems.append(f"feature {f['id']}: decision {d} is not recorded in 02-interview-and-idea-ledger.md")
    rows, p = table_or_problem(read(bp / '01-market-and-competitor-report.md'), ['Competitor', 'Source'], '01-market-and-competitor-report.md')
    problems += p
    for r in rows:
        if not re.search(r'https?://\S+', r['Source']):
            problems.append(f"01-market-and-competitor-report.md: competitor {r['Competitor']!r} has no http(s) source")
    rows, p = table_or_problem(read(bp / '06-assumptions-and-experiments.md'),
                               ['ID', 'Assumption', 'Risk', 'Test', 'Kill Criterion', 'State'], '06-assumptions-and-experiments.md')
    problems += p
    for r in rows:
        if r['Risk'] not in ('High', 'Medium', 'Low'):
            problems.append(f"06-assumptions-and-experiments.md: {r['ID']}: Risk must be High, Medium, or Low")
        if r['State'] not in ('UNTESTED', 'VALIDATED', 'INVALIDATED', 'ACCEPTED-RISK'):
            problems.append(f"06-assumptions-and-experiments.md: {r['ID']}: State must be UNTESTED, VALIDATED, INVALIDATED, or ACCEPTED-RISK")
        if r['Risk'] == 'High' and r['State'] == 'UNTESTED':
            problems.append(f"06-assumptions-and-experiments.md: {r['ID']}: High-risk assumption is UNTESTED (test it or mark ACCEPTED-RISK)")
    _, p = table_or_problem(read(bp / '00-venture-vision-and-prfaq.md'), ['Metric', 'Event'], '00-venture-vision-and-prfaq.md success metrics')
    problems += p
    return problems


def check_feature(root, data, f, status=None):
    """Gate for one feature at `status` (default: its recorded status)."""
    status = status or f['status']
    tag = f"feature {f['id']}"
    fdir = folder(root, f)
    by_id = {x['id']: x for x in data['features']}
    problems = []
    if RANK[status] >= 1:
        if data.get('status') != 'CONFIRMED':
            problems.append(f'{tag}: cannot be {status} while features.json status is not CONFIRMED (catalog sign-off)')
        design = read(fdir / f"{f['id']}-{f['slug']}-design.md")
        if not re.search(r'(?m)^Status:\s*CONFIRMED\b', design):
            problems.append(f"{tag}: {f['id']}-{f['slug']}-design.md must contain 'Status: CONFIRMED'")
        if not re.search(r'(?m)^AC-\d+:', design):
            problems.append(f'{tag}: design has no AC-NN: acceptance criteria lines')
        for dep in f['depends_on']:
            ref = f"{dep}-{by_id[dep]['slug']}"
            if ref not in design:
                problems.append(f'{tag}: design does not reference its dependency {ref}')
    if RANK[status] >= 2:
        spine = blueprint(root) / '05-architecture-spine.md'
        spine_text = read(spine)
        if not spine.is_file() or re.search(r'(?m)^Status:\s*DRAFT\b', spine_text):
            problems.append(f'{tag}: 000-venture-blueprint/05-architecture-spine.md missing or still DRAFT')
        for name in ('02-architecture.md', '02-task-cards.md'):
            if not (fdir / name).is_file():
                problems.append(f'{tag}: {name} is missing')
        spine_ads = set(re.findall(r'\bAD-\d+\b', spine_text))
        arch_text = read(fdir / '02-architecture.md')
        if spine_ads and (fdir / '02-architecture.md').is_file() and not (spine_ads & set(re.findall(r'\bAD-\d+\b', arch_text))):
            problems.append(f'{tag}: 02-architecture.md must reference at least one AD-xx from 05-architecture-spine.md')
        plan_problems, acids = check_plan(fdir)
        problems += [f'{tag}: {p}' for p in plan_problems]
    if RANK[status] >= 3:
        for dep in f['depends_on']:
            if by_id[dep]['status'] != 'VERIFIED':
                problems.append(f"{tag}: dependency {dep} is {by_id[dep]['status']}, must be VERIFIED first")
    if status == 'VERIFIED' and not problems:
        if not (fdir / '03-execution-log.md').is_file():
            problems.append(f'{tag}: 03-execution-log.md is missing')
        problems += [f'{tag}: {p}' for p in check_report(fdir, acids)]
    return problems


def check_all(root, data):
    problems = check_catalog(root, data)
    if problems:
        return problems
    for name in BLUEPRINT_FILES:
        if not (blueprint(root) / name).is_file():
            problems.append(f'000-venture-blueprint/{name} is missing')
    if data['status'] == 'CONFIRMED':
        problems += check_confirmed(root, data)
    for f in data['features']:
        problems += check_feature(root, data, f)
    return problems


def ready(data):
    by_id = {f['id']: f for f in data['features']}
    return [by_id[i] for i in topo_order(data['features'])
            if by_id[i]['status'] != 'VERIFIED' and all(by_id[d]['status'] == 'VERIFIED' for d in by_id[i]['depends_on'])]


def report(problems, ok):
    for line in problems:
        print('FAIL:', line)
    if problems:
        return 1
    print(ok)
    return 0


def main(argv, root=None):
    root = Path(root or Path.cwd())
    cmd, args = (argv[1], argv[2:]) if len(argv) > 1 else ('check', [])
    data = load(root)
    if cmd == 'check':
        return report(check_all(root, data), f"PASS: venture catalog consistent ({len(data['features'])} features, status {data['status']})")
    structural = check_catalog(root, data)
    if structural:
        return report(structural, '')
    if cmd == 'order':
        by_id = {f['id']: f for f in data['features']}
        for i in topo_order(data['features']):
            f = by_id[i]
            print(f"{i}-{f['slug']}  phase {f['phase']}  {f['status']}  depends_on {','.join(f['depends_on']) or '-'}")
        return 0
    if cmd == 'next':
        items = ready(data)
        if not items:
            if all(f['status'] == 'VERIFIED' for f in data['features']):
                print('ALL VERIFIED')
                return 0
            print('BLOCKED: no feature has all dependencies VERIFIED')
            return 1
        for f in items if '--all' in args else items[:1]:
            print(f"{f['id']}-{f['slug']}  {f['status']}")
        return 0
    if cmd == 'set' and len(args) == 2:
        fid, status = args
        f = next((x for x in data['features'] if x['id'] == fid), None)
        if f is None or status not in STATUSES:
            return report([f'unknown feature {fid!r} or status {status!r}'], '')
        problems = (check_confirmed(root, data) if RANK[status] >= 1 and data.get('status') == 'CONFIRMED' else []) + check_feature(root, data, f, status)
        if not problems:
            f['status'] = status
            save(root, data)
        return report(problems, f"PASS: {fid}-{f['slug']} -> {status}")
    if cmd == 'stale' and len(args) == 1:
        decision = args[0]
        hit = [f for f in data['features'] if decision in f['decisions'] and f['status'] != 'DRAFT']
        for f in hit:
            f['status'] = 'STALE'
        save(root, data)
        for f in hit:
            downstream = [x['id'] for x in data['features'] if f['id'] in x['depends_on']]
            print(f"STALE: {f['id']}-{f['slug']} (review dependents: {','.join(downstream) or '-'})")
        if not hit:
            print(f'no designed feature cites {decision}')
        return 0
    print(__doc__)
    return 2


if __name__ == '__main__':
    raise SystemExit(main(sys.argv))
