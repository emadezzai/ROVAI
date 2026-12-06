"""Machine checks for one feature folder in emad-project/, or for PROJECT.md.

Usage (from the kit root or the project root that contains it):
  python3 tools/validate_feature.py emad-project/NNN-slug            plan + report + evidence
  python3 tools/validate_feature.py emad-project/NNN-slug --plan-only
  python3 tools/validate_feature.py --project emad-project/PROJECT.md

Exit code 0 when no problems are found; every problem prints one line.
The file formats are defined by .agents/skills/emad-verification/references/ and
.agents/skills/emad-setup/references/project-template.md.
"""
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import evidence as evidence_tool  # noqa: E402

LEVELS = ('V0', 'V1', 'V2', 'V3', 'V4', 'V5')
CLASS_MIN = {'R0': 'V1', 'R1': 'V2', 'R2': 'V3', 'R3': 'V4', 'R4': 'V5'}


def parse_tables(lines):
    """Yield (header_cells, [row_dicts]) for every markdown table in the text."""
    block = []
    for line in list(lines) + ['']:
        if line.startswith('|'):
            block.append(line)
            continue
        if len(block) >= 3:
            header = [c.strip() for c in block[0].strip().strip('|').split('|')]
            rows = []
            for row in block[2:]:
                cells = [c.strip() for c in row.strip().strip('|').split('|')]
                if len(cells) == len(header):
                    rows.append(dict(zip(header, cells)))
            yield header, rows
        block = []


def find_table(lines, must):
    """Return the rows of the first table whose header contains all `must` cells."""
    for header, rows in parse_tables(lines):
        if all(cell in header for cell in must):
            return rows
    return []


def design_acids(folder):
    ids = set()
    for p in folder.glob('*-design.md'):
        ids.update(re.findall(r'(?m)^AC-(\d+):', p.read_text(encoding='utf-8')))
    if not ids:
        # fall back to every AC id that appears at the start of a line or as a defined id anywhere
        for p in folder.glob('*.md'):
            ids.update(re.findall(r'(?m)^\s*-?\s*\**AC-(\d+)\b', p.read_text(encoding='utf-8')))
    return {f'AC-{i}' for i in sorted(ids, key=int)}


MUTATION_RE = re.compile(r'\b(save[sd]?|creates?|created|updates?|updated|deletes?|deleted|persist\w*|stores?|stored|submit\w*|records?|inserts?|approve[sd]?|pays?|paid|book(?:s|ed)?|registers?|signs? up|uploads?)\b', re.I)
READBACK_RE = re.compile(r'db-proof\.json|state-after\.txt|state-proof')


def load_stack(folder):
    import json
    p = folder.parent / 'STACK.json'
    try:
        return json.loads(p.read_text(encoding='utf-8')) if p.is_file() else {}
    except ValueError:
        return {}


def ac_texts(folder):
    out = {}
    for p in folder.glob('*-design.md'):
        for m in re.finditer(r'(?m)^AC-(\d+):(.*)$', p.read_text(encoding='utf-8')):
            out[f'AC-{m.group(1)}'] = m.group(2)
    return out


def check_plan_declarations(folder, text, plan_rows):
    """Explicit, machine-checked declarations instead of keyword luck.

    - Projects with a UI surface must state `- UI impact: YES` or `- UI impact: NO — <reason>` in the plan.
    - R2+ ACs whose behavior writes data (projects with a data store) must plan before/after record proof.
    """
    problems = []
    stack = load_stack(folder)
    if stack.get('ui_surface'):
        m = re.search(r'(?m)^- UI impact:\s*(YES|NO)\b(.*)$', text)
        if not m:
            problems.append(f'{folder.name}: plan must declare `- UI impact: YES` or `- UI impact: NO — <reason>` (project has a UI surface)')
        elif m.group(1) == 'NO' and len(m.group(2).strip(' -—:')) < 8:
            problems.append(f'{folder.name}: `UI impact: NO` needs a reason')
    has_data = any(c.get('category') in ('data', 'orm') for c in stack.get('components', []))
    waived = set()
    for r in find_table(text.splitlines(), ['ID', 'AC', 'Accepted']):
        if r.get('ID', '').startswith('W-'):
            waived.add(r.get('AC', '').strip())
    if has_data:
        texts = ac_texts(folder)
        for r in plan_rows:
            ac, risk = r['AC'].strip(), r.get('Risk', '').strip()
            if risk in ('R2', 'R3', 'R4') and MUTATION_RE.search(texts.get(ac, '') + ' ' + r.get('Method', '')) \
                    and not READBACK_RE.search(r.get('Evidence', '')) and ac not in waived:
                problems.append(f'{folder.name}: {ac}: writes data but Evidence plans no record proof '
                                f'(add verification/<NN>-.../db-proof.json from `tools/evidence.py snapshot`)')
    return problems


def check_plan(folder):
    problems = []
    plan_file = folder / '02-verification-plan.md'
    if not plan_file.is_file():
        return [f'{folder.name}: 02-verification-plan.md is missing (write it from the emad-verification template)'], None
    text = plan_file.read_text(encoding='utf-8')
    lines = text.splitlines()
    acids = design_acids(folder)
    plan_rows = find_table(lines, ['AC', 'Risk', 'Required'])
    if not plan_rows:
        problems.append(f'{folder.name}: verification matrix table not found (expected header | AC | Risk | Required | ...)')
        return problems, acids
    covered = set()
    for r in plan_rows:
        ac = r['AC'].strip()
        if ac in covered:
            problems.append(f'{folder.name}: {ac}: duplicate row in the verification matrix')
        covered.add(ac)
        risk = r.get('Risk', '').strip()
        req = r.get('Required', '').strip()
        method = r.get('Method', '').strip()
        driver = r.get('Driver', '').strip()
        if not re.fullmatch(r'AC-\d+', ac):
            problems.append(f'{folder.name}: bad AC id in plan matrix: {ac!r}')
        if risk not in CLASS_MIN:
            problems.append(f'{folder.name}: {ac}: risk class {risk!r} is not R0-R4')
        else:
            need, have = CLASS_MIN[risk], req
            if have not in LEVELS:
                problems.append(f'{folder.name}: {ac}: required level {req!r} is not V0-V5')
            elif LEVELS.index(have) < LEVELS.index(need):
                problems.append(f'{folder.name}: {ac}: required {req} is below class minimum {need} for {risk}')
        if not method or '<' in method:
            problems.append(f'{folder.name}: {ac}: Method is empty or still a placeholder')
        if not driver or '<' in driver:
            problems.append(f'{folder.name}: {ac}: Driver is empty or still a placeholder')
    for ac in sorted(acids):
        if ac not in covered:
            problems.append(f'{folder.name}: {ac} appears in the design but has no row in the verification matrix')
    problems += check_plan_declarations(folder, text, plan_rows)
    for ac in sorted(covered - acids):
        problems.append(f'{folder.name}: plan row {ac} matches no acceptance criterion in the design files')
    return problems, acids


def check_report(folder, plan_acids, require_visual_loop=False):
    problems = []
    report = folder / '03-verification-report.md'
    if not report.is_file():
        problems.append(f'{folder.name}: 03-verification-report.md is missing (write it during Action)')
        return problems
    text = report.read_text(encoding='utf-8')
    lines = text.splitlines()
    rows = find_table(lines, ['AC', 'Required', 'Achieved'])
    if not rows:
        problems.append(f'{folder.name}: report result table not found (expected header | AC | Required | Achieved | Status | ...)')
        return problems
    plan_file = folder / '02-verification-plan.md'
    plan_rows, waivers = {}, {}
    if plan_file.is_file():
        plan_lines = plan_file.read_text(encoding='utf-8').splitlines()
        plan_rows = {r['AC'].strip(): r for r in find_table(plan_lines, ['AC', 'Risk', 'Required'])}
        for r in find_table(plan_lines, ['ID', 'AC', 'Accepted']):
            if r.get('ID', '').startswith('W-'):
                waivers[r.get('AC', '').strip()] = r.get('ID', '')
    reported = set()
    for r in rows:
        ac = r['AC'].strip()
        if ac in reported:
            problems.append(f'{folder.name}: {ac}: duplicate row in the report result table')
        reported.add(ac)
        required = r['Required'].strip()
        achieved = r['Achieved'].strip()
        status = r['Status'].strip()
        evidence = r.get('Evidence', '').strip()
        reported.add(ac)
        if required not in LEVELS:
            problems.append(f'{folder.name}: {ac}: required {required!r} not V0-V5')
        if achieved not in LEVELS and achieved != '-':
            problems.append(f'{folder.name}: {ac}: achieved {achieved!r} not V0-V5 or -')
        if not re.fullmatch(r'PASS|FAIL|BLOCKED\(.+\)|WAIVED:W-\d+', status):
            problems.append(f'{folder.name}: {ac}: status {status!r} is not PASS, FAIL, BLOCKED(reason) or WAIVED:W-xx')
        elif status == 'FAIL' or status.startswith('BLOCKED('):
            problems.append(f'{folder.name}: {ac}: verification status is {status} (all ACs must be PASS or WAIVED:W-xx)')
        if status == 'PASS':
            if achieved in LEVELS and required in LEVELS and LEVELS.index(achieved) < LEVELS.index(required):
                problems.append(f'{folder.name}: {ac}: PASS with achieved {achieved} below required {required}')
            for path in [p.strip() for p in evidence.split(';') if p.strip()]:
                if not path or path.startswith(('http', 'N/A')):
                    continue
                if '<' in path:
                    problems.append(f'{folder.name}: {ac}: evidence path is still a placeholder: {path}')
                elif not (folder / path).exists():
                    problems.append(f'{folder.name}: {ac}: evidence path missing on disk: {path}')
                else:
                    issue = evidence_tool.file_in_manifest(folder, path)
                    if issue:
                        problems.append(f'{folder.name}: {ac}: {issue}')
                    elif path.endswith('db-proof.json'):
                        problems += [f'{folder.name}: {ac}: {i}' for i in evidence_tool.verify_dir((folder / path).parent)
                                     if 'db-proof' in i]
        if status.startswith('WAIVED'):
            wid = status.split(':', 1)[1]
            if ac not in waivers:
                problems.append(f'{folder.name}: {ac}: WAIVED {wid} has no matching waiver row in 02-verification-plan.md')
            elif waivers[ac] != wid:
                problems.append(f'{folder.name}: {ac}: waiver id {wid} differs from plan row {waivers[ac]}')
        if ac in plan_rows and plan_rows[ac].get('Required', '').strip() != required:
            problems.append(f'{folder.name}: {ac}: required level {required} differs from the plan ({plan_rows[ac].get('Required', '').strip()})')
    for ac in sorted(plan_acids or ()):
        if ac not in reported:
            problems.append(f'{folder.name}: {ac} has no row in the report result table')
    problems += check_reverse_cases(folder, text)
    problems += check_tests_table(folder, lines, rows)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import visual_e2e_gate
    vis = visual_e2e_gate.verify_feature(folder, require_visual_loop=require_visual_loop)
    if vis['status'] == 'FAIL':
        problems += vis['issues']
    return problems


TEST_TYPES = ('unit', 'component', 'api', 'db', 'e2e')
TEST_ACTIONS = ('created', 'updated', 'reused')


def check_tests_table(folder, lines, report_rows):
    """Every AC verified at V2+ is backed by a permanent project test in a location the project's runner discovers."""
    import test_map
    problems = []
    root = folder.resolve().parent.parent
    rows = find_table(lines, ['AC', 'Type', 'Test file', 'Action'])
    if not any(l.strip() == '## Tests Added or Updated' for l in lines):
        problems.append(f'{folder.name}: 03-verification-report.md lacks `## Tests Added or Updated` (| AC | Type | Test file | Action |)')
        return problems
    covered = set()
    for r in rows:
        ac, typ, path, action = r['AC'].strip(), r['Type'].strip(), r['Test file'].strip().strip('`'), r['Action'].strip()
        if typ not in TEST_TYPES:
            problems.append(f'{folder.name}: tests table {ac}: type {typ!r} not in {TEST_TYPES}')
        if action not in TEST_ACTIONS:
            problems.append(f'{folder.name}: tests table {ac}: action {action!r} not in {TEST_ACTIONS}')
        rel = path.split('::')[0]
        if not (root / rel).is_file():
            problems.append(f'{folder.name}: tests table {ac}: test file missing: {rel}')
        elif not test_map.is_test(rel):
            problems.append(f'{folder.name}: tests table {ac}: {rel} is not in a test location/naming the project runner discovers (see TEST-MAP.md)')
        for a in re.findall(r'AC-\d+', ac):
            covered.add(a)
    for r in report_rows:
        ac, achieved, status = r['AC'].strip(), r['Achieved'].strip(), r['Status'].strip()
        if status == 'PASS' and achieved in LEVELS and LEVELS.index(achieved) >= 2 and ac not in covered:
            problems.append(f'{folder.name}: {ac} passed at {achieved} but no project test is listed for it in `## Tests Added or Updated`')
    return problems


def check_reverse_cases(folder, report_text):
    """Require one verified reverse case throughout an external-reference feature."""
    proj_root = folder.resolve().parent.parent
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import reverse_gate
    design_text = '\n'.join(p.read_text(encoding='utf-8') for p in folder.glob('*-design.md'))
    plan_path = folder / '02-architecture.md'
    plan_text = plan_path.read_text(encoding='utf-8') if plan_path.is_file() else ''
    declared = re.search(r'(?im)^- Reverse required:\s*(YES|NO)\b', design_text)
    if declared:  # an explicit, owner-confirmed declaration beats keyword heuristics over narrative text
        required = declared.group(1).upper() == 'YES'
    else:
        required = bool(reverse_gate.EXTERNAL_REFERENCE_RE.search(design_text))
    sections = [('design', design_text), ('report', report_text)]
    if plan_path.is_file():
        sections.insert(1, ('plan', plan_text))
    cases = []
    references = {}
    for section, content in sections:
        refs = re.findall(r'(?:^|[\s(`\[/"])((?:\.\./)*work/[A-Za-z0-9._-]+)', content)
        references[section] = refs
        for raw in refs:
            cand = (folder / raw).resolve() if raw.startswith('..') else (proj_root / raw).resolve()
            if cand.name.startswith('master-route-'):
                continue
            if cand not in cases:
                cases.append(cand)
    problems = []
    if required:
        for section, refs in references.items():
            if not refs:
                problems.append(f'{folder.name}: reverse required but {section} has no work/<case> reference')
        if len(cases) != 1:
            problems.append(f'{folder.name}: reverse handoff must use one case across design, plan, and report')
    if cases and not (proj_root / 'vendor' / 'reverse-skill').is_dir():
        problems.append(f'{folder.name}: reverse vendor is missing')
        return problems
    for case_dir in cases:
        if not case_dir.is_relative_to(proj_root / 'work'):
            problems.append(f'{folder.name}: reverse case escapes project work directory: {case_dir}')
            continue
        res = reverse_gate.verify_case(case_dir, require_strict=True)
        if res['status'] != 'PASS':
            for err in res['issues']:
                problems.append(f'{folder.name}: reverse case {case_dir.name}: {err}')
    return problems


def check_project(path):
    problems = []
    text = path.read_text(encoding='utf-8')
    for section in ('## Surface', '## Commands', '## Environment', '## Verification', '## Model roles', '## Manual notes'):
        if section not in text: problems.append(f'PROJECT.md: missing section {section}')
    lines = text.splitlines()
    env = next((l for l in lines if l.startswith('- Default environment:')), '')
    if not re.search(r'- Default environment: (development|staging|production)', env):
        problems.append(f'PROJECT.md: default environment must be development, staging or production, got {env!r}')
    if '- Production writes: BLOCKED' not in text:
        problems.append('PROJECT.md: production writes must record BLOCKED')
    for r in find_table(lines, ['Purpose', 'Command', 'Verified']):
        verified = r.get('Verified', '').strip()
        if not verified:
            problems.append(f"PROJECT.md: command {r.get('Purpose', '?')}: Verified cell is empty")
        elif not re.fullmatch(r'yes — exit \d+ — \d{4}-\d{2}-\d{2}|not run \(.+\)', verified):
            problems.append(f"PROJECT.md: command {r.get('Purpose', '?')}: Verified cell must be 'yes — exit N — DATE' or 'not run (reason)', got {verified!r}")
    for r in find_table(lines, ['Role', 'Value']):
        value = r.get('Value', '').strip()
        if not value:
            problems.append(f"PROJECT.md: model role {r.get('Role', '?')}: value is empty")
    return problems


def main(argv):
    args = [a for a in argv[1:] if a not in ('--plan-only', '--require-visual-loop')]
    plan_only = '--plan-only' in argv[1:]
    require_visual_loop = '--require-visual-loop' in argv[1:]
    problems = []
    if '--project' in args:
        i = args.index('--project')
        path = Path(args[i + 1])
        if not path.is_file():
            print(f'FAIL: {path} not found'); return 1
        problems = check_project(path)
    else:
        if not args:
            print(__doc__); return 2
        folder = Path(args[0])
        if not folder.is_dir():
            print(f'FAIL: {folder} is not a feature folder'); return 2
        p, acids = check_plan(folder)
        problems += p
        if acids is not None and not plan_only:
            problems += check_report(folder, acids, require_visual_loop=require_visual_loop)
    for line in problems: print('FAIL:', line)
    if problems: return 1
    print('PASS: feature files are consistent' + (' (plan only)' if plan_only else ''))
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv))
