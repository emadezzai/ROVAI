"""Emad front door: one command that knows the workflow state and enforces stage order.

Usage (from a project root):
  python3 tools/emad.py status                       # foundation + every feature's stage, with the next command to run
  python3 tools/emad.py route "<user request>"       # deterministic routing: stage, mode, reverse, fix track, video
  python3 tools/emad.py enter <design|plan|action> [NNN-slug]   # refuses (exit 1) when prerequisites are missing
  python3 tools/emad.py finish <NNN-slug> [--offline]           # final gate before anything is shown/pushed
  python3 tools/emad.py hooks install                # git pre-push gate (preserves an existing hook)
  python3 tools/emad.py prepush                      # what the git hook runs
  python3 tools/emad.py scan | security | evidence | memory | tests | dev | cdp | agents ...   # pass-through to the tools

Exit 0 = allowed / PASS. Exit 1 = blocked, with the exact fix printed.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))

import evidence  # noqa: E402
import memory  # noqa: E402
import security_gate  # noqa: E402
import validate_feature  # noqa: E402

HOOK_MARK = '# emad-workflow-kit pre-push gate'
VIDEO_RE = re.compile(r'youtube\.com|youtu\.be|vimeo\.com|loom\.com|twitch\.tv|\.(mp4|mov|webm|mkv)\b', re.I)
FIX_RE = re.compile(r'(?i:\b(bug|broken|crash|error|exception|fails?|failing|regression|doesn.?t work|not working|fix)\b)'
                    r'|\u0645\u0634 \u0634\u063a\u0627\u0644|\u0628\u0627\u064a\u0638|\u0645\u0634\u0643\u0644\u0629|\u0627\u064a\u0631\u0648\u0631|\u0625\u064a\u0631\u0648\u0631|\u062e\u0637\u0623|\u0639\u0637\u0644|\u0635\u0644\u062d|\u0628\u064a\u0636\u0631\u0628')
PLAN_RE = re.compile(r'(?i:\b(architecture|plan|task cards?|break (it )?down|contract|migration plan)\b)|\u062e\u0637\u0629|\u0645\u0639\u0645\u0627\u0631\u064a')


MICRO_RE = re.compile(r'(?i:\b(typo|spelling|rename|comment|whitespace|formatting|markdown|readme|copy|label|log message|dead code|unused import|docs?)\b)')
MICRO_RISK_RE = re.compile(r'(?i:\b(auth|security|permission|migration|database|schema|api|payment|billing|deploy|rollback|ui|screen|page|form|workflow|architecture|refactor|feature|implement|design|plan|video|reverse|apk|binary|firmware|pentest)\b)')


def proj(root: Path) -> Path:
    return root / 'emad-project'


def verify_skill_name(project_md: Path) -> str | None:
    if not project_md.is_file():
        return None
    m = re.search(r'^- Verification skill:\s*`?([\w-]+)`?', project_md.read_text(encoding='utf-8'), re.M)
    return m.group(1) if m and m.group(1) != 'none' else None


def foundation(root: Path) -> list[dict]:
    p = proj(root)
    rows = []

    def row(name, ok, fix, blocking=True):
        rows.append({'item': name, 'ok': bool(ok), 'fix': fix, 'blocking': blocking})

    const = p / 'CONSTITUTION.md'
    row('CONSTITUTION.md ratified', const.is_file() and 'Status: RATIFIED' in const.read_text(encoding='utf-8'),
        'emad-setup step "Constitution": draft from references/constitution-template.md, get owner OK, set Status: RATIFIED')
    pm = p / 'PROJECT.md'
    proj_ok = pm.is_file() and not validate_feature.check_project(pm)
    row('PROJECT.md valid', proj_ok, 'run emad-setup, then python3 tools/validate_feature.py --project emad-project/PROJECT.md')
    row('STACK.json + ARCHITECTURE-HEALTH.md', (p / 'STACK.json').is_file() and (p / 'ARCHITECTURE-HEALTH.md').is_file(),
        'python3 tools/project_scan.py')
    row('TEST-MAP.md (how this project tests)', (p / 'TEST-MAP.md').is_file(), 'python3 tools/project_scan.py')
    stack = {}
    try:
        stack = json.loads((p / 'STACK.json').read_text(encoding='utf-8')) if (p / 'STACK.json').is_file() else {}
    except ValueError:
        pass
    runnable = bool(set(stack.get('surfaces', [])) & {'web-ui', 'api', 'mobile', 'desktop'})
    row('devloop.json (live dev mode, no packaging)', not runnable or (p / 'devloop.json').is_file(),
        'python3 tools/devloop.py detect --write, then review it with the owner')
    row('CODEBASE-MAP.md', (p / 'CODEBASE-MAP.md').is_file(), 'emad-setup step "Codebase map"')
    row('INDEX.md', (p / 'INDEX.md').is_file(), 'emad-setup step "Index"')
    row('memory/MEMORY.md', (p / 'memory' / 'MEMORY.md').is_file(), 'python3 tools/memory.py check --init')
    vs = verify_skill_name(pm)
    vs_ok = bool(vs) and (root / '.agents' / 'skills' / vs / 'SKILL.md').is_file()
    row(f'project verifier ({vs or "not recorded"})', vs_ok,
        'emad-setup step "Project verifier": create .agents/skills/emad-verify-<app>/SKILL.md and record it in PROJECT.md ## Verification')
    import agents_setup
    agent_rows = agents_setup.check(root)
    weak = [f'{a}:{st}' for a, st, _ in agent_rows if st != 'PASS']
    row('agent adapters (Claude Code, Codex, Devin, Antigravity)', not weak,
        f'python3 tools/agents_setup.py install ({", ".join(weak)})', blocking=False)
    hook = hook_path(root)
    row('git pre-push gate', hook is None or (hook.is_file() and HOOK_MARK in hook.read_text(encoding='utf-8', errors='ignore')),
        'python3 tools/emad.py hooks install', blocking=False)
    return rows


def features(root: Path) -> list[Path]:
    p = proj(root)
    return sorted(d for d in p.iterdir() if d.is_dir() and re.match(r'\d{3}-', d.name) and not d.name.startswith('000-')) if p.is_dir() else []


def design_file(folder: Path) -> Path | None:
    return next(iter(sorted(folder.glob('*-design.md'))), None)


def feature_state(folder: Path) -> tuple[str, str]:
    d = design_file(folder)
    if not d or 'Status: CONFIRMED' not in d.read_text(encoding='utf-8'):
        return 'DESIGN', f'python3 tools/emad.py enter design {folder.name}'
    plan_ok = (folder / '02-verification-plan.md').is_file() and (folder / '02-task-cards.md').is_file() \
        and not validate_feature.check_plan(folder)[0]
    if not plan_ok:
        return 'PLAN', f'python3 tools/emad.py enter plan {folder.name}'
    if not (folder / '03-verification-report.md').is_file():
        return 'ACTION', f'python3 tools/emad.py enter action {folder.name}'
    if evidence.check_owner_proof(folder) or validate_feature.check_report(folder, validate_feature.check_plan(folder)[1]):
        return 'FINISH', f'python3 tools/emad.py finish {folder.name}'
    return 'DONE', '-'


def micro_candidate(hint: str, rv: dict) -> bool:
    return bool(MICRO_RE.search(hint) and not MICRO_RISK_RE.search(hint)
                and not rv.get('external_reference') and not rv.get('reverse_required'))


def cmd_status(root: Path) -> int:
    rows = foundation(root)
    print('Foundation')
    for r in rows:
        print(f"  {'PASS' if r['ok'] else ('FAIL' if r['blocking'] else 'WARN')}  {r['item']}" + ('' if r['ok'] else f"  -> {r['fix']}"))
    fs = features(root)
    if fs:
        print('Features')
        for f in fs:
            stage, nxt = feature_state(f)
            print(f'  {f.name:40s} {stage:7s} next: {nxt}')
    blocked = [r for r in rows if not r['ok'] and r['blocking']]
    print('READY' if not blocked else f'BLOCKED: {len(blocked)} foundation item(s) missing — run emad-setup')
    return 1 if blocked else 0


def cmd_route(root: Path, hint: str) -> int:
    import reverse_gate
    try:
        rv = reverse_gate.match_route(hint)
    except FileNotFoundError:
        rv = {'external_reference': reverse_gate.external_reference(hint), 'reverse_required': bool(reverse_gate.external_reference(hint)),
              'primary_route': None}
    ready = not [r for r in foundation(root) if not r['ok'] and r['blocking']]
    micro = micro_candidate(hint, rv)
    if VIDEO_RE.search(hint):
        stage, why = 'emad-watch', 'video input: extract + present + wait for human confirmation before editing'
    elif rv.get('external_reference'):
        stage, why = 'emad-01-design', f"references another product ({rv['external_reference']!r}): reverse-deconstruct it first"
    elif rv.get('reverse_required'):
        stage, why = rv.get('emad_stage', 'emad-03-action'), f"reverse/security task (route {rv.get('primary_route')})"
    elif micro:
        stage, why = 'emad-03-action', 'micro change: smallest safe diff, targeted checks, security scan, and concise diff review'
    elif FIX_RE.search(hint):
        stage, why = 'emad-03-action', 'defect: fix track (python3 tools/new_feature.py --fix <slug>), failing test first'
    elif PLAN_RE.search(hint):
        stage, why = 'emad-02-plan', 'architecture / planning request'
    else:
        stage, why = 'emad-01-design', 'new or changed behavior: design before code'
    micro_track = micro and stage == 'emad-03-action'
    out = {'stage': stage if ready else 'emad-setup', 'then': stage if not ready else None, 'why': why if ready else f'foundation incomplete; then {stage}: {why}',
           'mode': 'micro' if micro_track else 'standard',
           'micro_track': micro_track,
           'required_checks': ['smallest complete diff', 'targeted tests or docs review', 'python3 tools/security_gate.py', 'concise diff review'] if micro_track else None,
           'reverse_required': bool(rv.get('reverse_required') or rv.get('external_reference')),
           'external_reference': rv.get('external_reference'), 'fix_track': bool(FIX_RE.search(hint)) and not rv.get('external_reference') and not micro_track,
           'recall': f'python3 tools/memory.py recall "{hint[:80]}"'}
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


def cmd_enter(root: Path, stage: str, name: str | None) -> int:
    problems = [f"foundation: {r['item']} -> {r['fix']}" for r in foundation(root) if not r['ok'] and r['blocking']]
    folder = proj(root) / name if name else None
    if stage not in ('design', 'plan', 'action'):
        raise SystemExit('stage must be design, plan or action')
    if stage in ('plan', 'action') and not (folder and folder.is_dir()):
        problems.append(f'feature folder emad-project/{name} not found')
    elif stage == 'plan':
        d = design_file(folder)
        if not d or 'Status: CONFIRMED' not in d.read_text(encoding='utf-8'):
            problems.append(f'{name}: design is not Status: CONFIRMED (finish emad-01-design and get the owner OK)')
        dec = folder / '01-interview-decisions.md'
        if dec.is_file() and re.search(r'\|\s*OPEN\s*\|', dec.read_text(encoding='utf-8')):
            problems.append(f'{name}: 01-interview-decisions.md still has OPEN decisions')
    elif stage == 'action':
        plan_problems, _ = validate_feature.check_plan(folder)
        problems += [f'plan: {p}' for p in plan_problems]
        if not (folder / '02-task-cards.md').is_file():
            problems.append(f'{name}: 02-task-cards.md missing')
        if 'reverse required: yes' in ''.join(p.read_text(encoding='utf-8').lower() for p in folder.glob('*-design.md')) \
                and not re.search(r'work/[\w.-]+', (folder / '02-architecture.md').read_text(encoding='utf-8') if (folder / '02-architecture.md').is_file() else ''):
            problems.append(f'{name}: design requires reverse engineering but 02-architecture.md cites no verified work/<case>')
    for p in problems:
        print('BLOCKED:', p)
    if problems:
        return 1
    print(f'ALLOWED: enter {stage}' + (f' for {name}' if name else ''))
    words = name.split('-', 1)[1].replace('-', ' ') if name and '-' in name else stage
    print('Relevant memory (read before working):')
    memory.cmd_recall(root, [words, stage])
    const = proj(root) / 'CONSTITUTION.md'
    learned = re.findall(r'^- L-\d+:.*$', const.read_text(encoding='utf-8'), re.M) if const.is_file() else []
    if learned:
        print('Learned rules in force:')
        for l in learned:
            print('  ' + l)
    return 0


def cmd_finish(root: Path, name: str, offline: bool) -> int:
    folder = proj(root) / name
    if not folder.is_dir():
        raise SystemExit(f'emad-project/{name} not found')
    results = []
    sec_dir = folder / 'verification' / '00-security'
    sec_cmd = [sys.executable, str(TOOLS / 'security_gate.py'), '--out', str(sec_dir.resolve())] + (['--offline'] if offline else [])
    code = evidence.cmd_run(sec_dir, sec_cmd, name='security')
    results.append(('security gate', [] if code == 0 else [f'security gate FAIL — see {sec_dir}/security-report.md']))
    plan_problems, acids = validate_feature.check_plan(folder)
    results.append(('verification plan', plan_problems))
    results.append(('verification report + evidence', validate_feature.check_report(folder, acids)))
    results.append(('evidence fresh (matches current code)', evidence.verify_feature(folder, fresh=True)))
    results.append(('owner proof (04-owner-proof.md)', evidence.check_owner_proof(folder)))
    errs, notes = memory.check(root)
    results.append(('memory', errs))
    print(f'Finish gate — {name}')
    failed = False
    for title, issues in results:
        print(f"  {'PASS' if not issues else 'FAIL'}  {title}")
        for i in issues[:12]:
            print(f'        - {i}')
        failed |= bool(issues)
    for n in notes:
        print(f'  NOTE  {n}')
    if failed:
        print('NOT READY: fix every FAIL, re-run the affected evidence, then run finish again. Record any new lesson with tools/memory.py add.')
        return 1
    print(f'READY: show the owner {folder / "04-owner-proof.md"} before any push; push only after "Okay, push".')
    return 0


def hook_path(root: Path) -> Path | None:
    try:
        out = subprocess.run(['git', 'rev-parse', '--git-path', 'hooks'], cwd=root, capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.SubprocessError):
        return None
    if out.returncode != 0:
        return None
    d = Path(out.stdout.strip())
    return (d if d.is_absolute() else root / d) / 'pre-push'


def cmd_hooks_install(root: Path) -> int:
    hook = hook_path(root)
    if hook is None:
        print('not a git repository; nothing installed')
        return 1
    hook.parent.mkdir(parents=True, exist_ok=True)
    chain = ''
    if hook.is_file() and HOOK_MARK not in hook.read_text(encoding='utf-8', errors='ignore'):
        local = hook.with_name('pre-push.local')
        if local.exists():
            print(f'refusing: {hook} and {local} both exist; merge them by hand')
            return 1
        hook.rename(local)
        chain = f'"{local}" "$@" < "$tmp" || exit $?\n'
        print(f'kept your existing hook as {local}; it still runs first')
    hook.write_text('#!/bin/sh\n' + HOOK_MARK + '\n'
                    'tmp=$(mktemp); cat > "$tmp"\n' + chain +
                    'python3 tools/emad.py prepush < "$tmp"; code=$?\nrm -f "$tmp"; exit $code\n', encoding='utf-8')
    hook.chmod(0o755)
    print(f'installed {hook}')
    return 0


def cmd_prepush(root: Path) -> int:
    base = None
    for line in sys.stdin.read().splitlines():
        parts = line.split()
        if len(parts) == 4 and not set(parts[3]) <= {'0'}:
            base = parts[3]
    if base is None:
        mb = subprocess.run(['git', 'merge-base', 'HEAD', 'origin/HEAD'], cwd=root, capture_output=True, text=True)
        base = mb.stdout.strip() or None
    rep = security_gate.run_gate(root, diff=base, external=True, offline=True)
    blocking = [f for f in rep['findings'] if f['severity'] in security_gate.BLOCKING and not f['allowed']]
    for f in blocking:
        print(f"BLOCK {f['severity']}: {f['file']}:{f['line']} {f['title']} -> {f['fix']}", file=sys.stderr)
    for e in rep['external']:
        if e['status'] == 'FINDINGS':
            print(f"BLOCK external {e['tool']}: {e.get('detail', '')}", file=sys.stderr)
    if rep['status'] == 'FAIL':
        print('push blocked by emad security gate (fix, or allowlist with a reason in .emad-security-allow)', file=sys.stderr)
        return 1
    print(f"emad security gate PASS ({rep['scope']}, {rep['files_scanned']} files)")
    return 0


def main(argv: list[str]) -> int:
    root = Path.cwd()
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 0
    sub, args = argv[0], argv[1:]
    passthrough = {'tests': 'test_map.py', 'dev': 'devloop.py', 'cdp': 'cdp.py', 'agents': 'agents_setup.py', 'scan': 'project_scan.py', 'security': 'security_gate.py', 'evidence': 'evidence.py', 'memory': 'memory.py',
                   'validate': 'validate_feature.py', 'reverse': 'reverse_gate.py'}
    if sub in passthrough:
        return subprocess.call([sys.executable, str(TOOLS / passthrough[sub]), *args])
    if sub == 'status':
        return cmd_status(root)
    if sub == 'route':
        return cmd_route(root, ' '.join(args))
    if sub == 'enter':
        return cmd_enter(root, args[0], args[1] if len(args) > 1 else None)
    if sub == 'finish':
        return cmd_finish(root, args[0], '--offline' in args)
    if sub == 'hooks' and args[:1] == ['install']:
        return cmd_hooks_install(root)
    if sub == 'prepush':
        return cmd_prepush(root)
    raise SystemExit(f'unknown command {sub!r}\n{__doc__}')


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
