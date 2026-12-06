#!/usr/bin/env python3
"""Code-enforced Visual Loop Feedback & E2E verification gate for UI/interface features.

Usage:
  python3 tools/visual_e2e_gate.py verify emad-project/<NNN-slug> [--require-visual-loop] [--json]
  python3 tools/visual_e2e_gate.py check-dir emad-project/<NNN-slug>/verification/<NN-slug> [--json]
"""
from __future__ import annotations

import argparse
import json
import re
import struct
import sys
from pathlib import Path

IMAGE_EXTS = ('.png', '.jpg', '.jpeg', '.webp')
E2E_LEVELS = {'V3', 'V4', 'V5'}
UI_DRIVER_RE = re.compile(r'emad-live-testing|playwright|\bbrowser\b|\bvisual\b|\bui\b|\bscreenshot\b|\bcdp\b|devloop|electron', re.I)
UI_SURFACE_RE = re.compile(
    r'\b(nextjs-react|web\s+ui|browser\s+ui|frontend|user\s+interface|interface|dashboard|screen|page|form|component|html|css|react\s+app|next\.js|odoo\s+views?|emad-live-testing)\b',
    re.I,
)


def is_valid_image(path: Path) -> tuple[bool, str]:
    """Verify path exists, is non-empty, and carries PNG/JPEG/WEBP magic bytes."""
    if not path.is_file():
        return False, f'missing image file: {path}'
    data = path.read_bytes()
    if len(data) < 64:
        return False, f'image file too small ({len(data)} bytes): {path}'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        if len(data) < 24 or data[12:16] != b'IHDR' or min(struct.unpack('>II', data[16:24])) < 100:
            return False, f'screenshot dimensions are missing or below 100px: {path}'
        return True, 'png'
    if data.startswith(b'\xff\xd8\xff'):
        return True, 'jpeg'
    if len(data) >= 12 and data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return True, 'webp'
    return False, f'invalid image magic bytes (not PNG/JPEG/WEBP): {path}'


def valid_playwright_report(path: Path) -> tuple[bool, str]:
    """Require a Playwright JSON reporter result with a passed browser test."""
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
        projects = data['config']['projects']
        suites = data['suites']
        if not projects or not suites:
            raise ValueError('no browser projects or suites')

        def passed(suite: dict) -> bool:
            for spec in suite.get('specs', []):
                for test in spec.get('tests', []):
                    if test.get('status') == 'expected' and any(
                        result.get('status') == 'passed' for result in test.get('results', [])
                    ):
                        return True
            return any(passed(child) for child in suite.get('suites', []))

        if not any(passed(suite) for suite in suites):
            raise ValueError('no passing Playwright test')
    except (OSError, UnicodeError, json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
        return False, f'invalid Playwright JSON report {path}: {exc}'
    return True, 'playwright-json'


def parse_md_tables(lines: list[str]) -> list[tuple[list[str], list[dict[str, str]]]]:
    tables = []
    block: list[str] = []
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
            if rows:
                tables.append((header, rows))
        block = []
    return tables


def find_table(lines: list[str], must: list[str]) -> list[dict[str, str]]:
    for header, rows in parse_md_tables(lines):
        if all(col in header for col in must):
            return rows
    return []


def is_ui_feature(folder: Path) -> bool:
    """Detect whether a feature touches UI/browser/visual interfaces."""
    plan_file = folder / '02-verification-plan.md'
    declared = re.search(r'(?m)^- UI impact:\s*(YES|NO)\b', plan_file.read_text(encoding='utf-8', errors='ignore')) if plan_file.is_file() else None
    if declared and declared.group(1) == 'YES':
        return True
    if plan_file.is_file():
        plan_lines = plan_file.read_text(encoding='utf-8', errors='ignore').splitlines()
        for pr in find_table(plan_lines, ['AC', 'Risk', 'Required']):
            row_sig = f"{pr.get('Method', '')} {pr.get('Driver', '')} {pr.get('Target', '')}"
            if UI_DRIVER_RE.search(row_sig):
                return True

    if declared:  # explicit, reasoned `UI impact: NO` beats keyword heuristics over prose (plan UI drivers above still win)
        return False

    report_file = folder / '03-verification-report.md'
    if report_file.is_file():
        rep_text = report_file.read_text(encoding='utf-8', errors='ignore')
        if '## Visual Loop Feedback' in rep_text or any(ext in rep_text.lower() for ext in IMAGE_EXTS):
            return True

    for md in list(folder.glob('*-design.md')) + [folder / '02-architecture.md']:
        if md.is_file() and UI_SURFACE_RE.search(md.read_text(encoding='utf-8', errors='ignore')):
            return True

    proj_md = folder.parent / 'PROJECT.md'
    if proj_md.is_file():
        m = re.search(r'(?ms)^##\s+Surface\s*\n(.*?)(?=^##\s|\Z)', proj_md.read_text(encoding='utf-8', errors='ignore'))
        if m and UI_SURFACE_RE.search(m.group(1)):
            return True

    return False


def cdp_capture_ok(image: Path) -> bool:
    """True when tools/evidence.py captured this image from a running app over CDP and the capture exited 0."""
    log = image.with_name(image.stem + '-capture.log')
    if not log.is_file():
        return False
    text = log.read_text(encoding='utf-8', errors='ignore')
    return 'cdp.py' in text and 'screenshot' in text and re.search(r'^# exit: 0$', text, re.M) is not None


def check_visual_loop_section(report_text: str) -> list[str]:
    """Validate the ## Visual Loop Feedback section and bounded 2-pass rule."""
    problems: list[str] = []
    m = re.search(r'(?ms)^##\s+Visual Loop Feedback\s*\n(.*?)(?=^##\s|\Z)', report_text)
    if not m:
        return ['missing `## Visual Loop Feedback` section in 03-verification-report.md']
    section = m.group(1)
    if '<' in section and '>' in section and re.search(r'<[A-Za-z0-9_-]+>', section):
        problems.append('`## Visual Loop Feedback` still contains placeholder tags (<...>)')

    rows = find_table(section.splitlines(), ['Pass', 'Verdict'])
    if not rows:
        if not re.search(r'\bPass\s+[12]\b', section, re.I) or not re.search(r'\b(PASS|FIXED|CLEAN)\b', section, re.I):
            problems.append('`## Visual Loop Feedback` must record at least Pass 1 and a concrete PASS/FIXED/CLEAN verdict')
    else:
        for row in rows:
            pass_val = row.get('Pass', '').strip()
            verdict = row.get('Verdict', '').strip().upper()
            pm = re.search(r'(\d+)', pass_val)
            if pm and int(pm.group(1)) > 2:
                problems.append(f'visual loop exceeded bounded 2-pass ceiling: {pass_val}')
            if verdict not in {'PASS', 'FIXED', 'CLEAN', 'FAIL'}:
                problems.append(f'visual loop row {pass_val or "?"} has invalid Verdict {verdict!r}')
        if rows[-1].get('Verdict', '').strip().upper() == 'FAIL':
            problems.append('final visual loop pass verdict is FAIL')

    if re.search(r'\bPass\s+[3-9]\b', section, re.I):
        problems.append('visual loop exceeded bounded 2-pass ceiling (Pass >= 3)')
    return problems


def verify_feature(folder: Path, require_visual_loop: bool = False) -> dict:
    """Verify real E2E logs, real image screenshots, and Visual Loop Feedback for UI features."""
    ui_required = require_visual_loop or is_ui_feature(folder)
    if not ui_required:
        return {'status': 'SKIP', 'ui_required': False, 'folder': str(folder), 'issues': []}

    issues: list[str] = []
    report_file = folder / '03-verification-report.md'
    if not report_file.is_file():
        return {
            'status': 'FAIL',
            'ui_required': True,
            'folder': str(folder),
            'issues': [f'{folder.name}: 03-verification-report.md missing'],
        }

    report_text = report_file.read_text(encoding='utf-8')
    rows = find_table(report_text.splitlines(), ['AC', 'Required', 'Achieved'])
    if not rows:
        return {
            'status': 'FAIL',
            'ui_required': True,
            'folder': str(folder),
            'issues': [f'{folder.name}: report result table missing in 03-verification-report.md'],
        }

    plan_drivers: dict[str, str] = {}
    plan_file = folder / '02-verification-plan.md'
    if plan_file.is_file():
        for pr in find_table(plan_file.read_text(encoding='utf-8').splitlines(), ['AC', 'Risk', 'Required']):
            plan_drivers[pr['AC'].strip()] = pr.get('Driver', '').strip()

    e2e_ac_count = 0
    for row in rows:
        ac = row['AC'].strip()
        achieved = row.get('Achieved', '').strip()
        status = row.get('Status', '').strip()
        evidence = row.get('Evidence', '').strip()
        if achieved not in E2E_LEVELS or status != 'PASS':
            continue
        driver = plan_drivers.get(ac, '')
        has_image = any(p.strip().lower().endswith(IMAGE_EXTS) for p in evidence.split(';'))
        if not (require_visual_loop or has_image or UI_DRIVER_RE.search(driver) or UI_DRIVER_RE.search(evidence)):
            continue

        ev_paths = [p.strip() for p in evidence.split(';') if p.strip() and not p.strip().startswith(('http', 'N/A'))]
        images = [p for p in ev_paths if p.lower().endswith(IMAGE_EXTS)]
        logs = [p for p in ev_paths if p.lower().endswith('.log')]
        reports = [p for p in ev_paths if p.lower().endswith('.json')]
        row_issues = len(issues)

        if not images:
            issues.append(f'{folder.name}: {ac} ({achieved}) lacks screenshot image evidence (*.png/*.jpg/*.webp)')
        else:
            for rel in images:
                ok, detail = is_valid_image(folder / rel)
                if not ok:
                    issues.append(f'{folder.name}: {ac}: {detail}')

        if not logs:
            issues.append(f'{folder.name}: {ac} ({achieved}) lacks E2E execution log evidence (*.log)')
        else:
            for rel in logs:
                lp = folder / rel
                if not lp.is_file() or lp.stat().st_size == 0:
                    issues.append(f'{folder.name}: {ac}: E2E log missing or empty: {rel}')
        cdp_ok = images and all(cdp_capture_ok(folder / rel) for rel in images)
        if not reports and cdp_ok:
            pass  # live-app proof: every screenshot was captured over CDP by tools/evidence.py from the running dev app
        elif not reports:
            issues.append(f'{folder.name}: {ac} lacks Playwright JSON reporter evidence (*.json) or CDP live-app capture logs')
        else:
            for rel in reports:
                ok, detail = valid_playwright_report(folder / rel)
                if not ok:
                    issues.append(f'{folder.name}: {ac}: {detail}')
        if len(issues) == row_issues:
            e2e_ac_count += 1

    if e2e_ac_count == 0:
        issues.append(f'{folder.name}: UI/interface feature requires at least one passing V3+ E2E AC')

    for msg in check_visual_loop_section(report_text):
        issues.append(f'{folder.name}: {msg}')

    return {
        'status': 'PASS' if not issues else 'FAIL',
        'ui_required': True,
        'folder': str(folder),
        'e2e_ac_count': e2e_ac_count,
        'issues': issues,
    }


def verify_dir(vdir: Path) -> dict:
    """Check a verification folder for screenshot, log, and Playwright JSON result."""
    issues: list[str] = []
    if not vdir.is_dir():
        return {'status': 'FAIL', 'dir': str(vdir), 'issues': [f'directory missing: {vdir}']}
    imgs = [p for p in vdir.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
    if not imgs:
        issues.append(f'no screenshot image (*.png/*.jpg/*.webp) in {vdir}')
    else:
        for img in imgs:
            ok, detail = is_valid_image(img)
            if not ok:
                issues.append(detail)
    log_path = vdir / 'run.log'
    if not log_path.is_file() or log_path.stat().st_size == 0:
        issues.append(f'run.log missing or empty in {vdir}')
    report_path = vdir / 'playwright-report.json'
    ok, detail = valid_playwright_report(report_path)
    if not ok:
        issues.append(detail)
    return {'status': 'PASS' if not issues else 'FAIL', 'dir': str(vdir), 'issues': issues}


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description='Visual Loop Feedback & E2E verification gate')
    sub = parser.add_subparsers(dest='cmd', required=True)

    p_ver = sub.add_parser('verify', help='Verify a feature folder in emad-project/')
    p_ver.add_argument('folder')
    p_ver.add_argument('--require-visual-loop', action='store_true')
    p_ver.add_argument('--json', action='store_true')

    p_dir = sub.add_parser('check-dir', help='Verify a verification/<NN-slug> directory')
    p_dir.add_argument('dir')
    p_dir.add_argument('--json', action='store_true')

    args = parser.parse_args(argv)
    if args.cmd == 'verify':
        res = verify_feature(Path(args.folder), require_visual_loop=args.require_visual_loop)
    else:
        res = verify_dir(Path(args.dir))

    if args.json:
        print(json.dumps(res, indent=2))
    else:
        print(f"{res['status']}: {res.get('folder') or res.get('dir')}")
        for err in res['issues']:
            print('FAIL:', err)
    return 0 if res['status'] in {'PASS', 'SKIP'} else 1


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))
