"""Deterministic routing evals for the Emad workflow.

Runs fixed requests through `tools/emad.py route`, checks the expected stage and
mode flags, and reports pass rate, routing latency, and a conservative context
estimate (bytes/4 tokens) for the skill files the router is expected to open.
Shared delegation/timing references are reported separately because they are
loaded lazily, not at every entry.

Usage:
  python3 tools/route_evals.py           # table + summary; exit 1 below 100% pass
  python3 tools/route_evals.py --json    # machine-readable report
"""
from __future__ import annotations

import argparse
import io
import json
import sys
import time
from contextlib import redirect_stdout
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
sys.path.insert(0, str(TOOLS))

import emad  # noqa: E402

CASES = [
    {'id': 'bug-fix', 'request': 'bug: the checkout page throws a TypeError after login', 'stage': 'emad-03-action', 'fix_track': True},
    {'id': 'feature', 'request': 'add a customer billing settings page', 'stage': 'emad-01-design'},
    {'id': 'architecture', 'request': 'plan the architecture and task cards for webhook retries', 'stage': 'emad-02-plan'},
    {'id': 'micro-typo', 'request': 'fix the typo in README.md', 'stage': 'emad-03-action', 'micro_track': True},
    {'id': 'micro-rename', 'request': 'rename the unused import in tools/example.py', 'stage': 'emad-03-action', 'micro_track': True},
    {'id': 'micro-risk', 'request': 'fix the typo in the auth flow', 'stage': 'emad-03-action', 'micro_track': False, 'fix_track': True},
    {'id': 'video', 'request': 'watch https://www.loom.com/share/abc and fix it', 'stage': 'emad-watch', 'fix_track': True},
    {'id': 'external-reference', 'request': 'I want the kanban board like in Trello', 'stage': 'emad-01-design', 'reverse_required': True},
    {'id': 'arabic-bug', 'request': 'المشكلة إن الصفوفة مش شغالة', 'stage': 'emad-03-action', 'fix_track': True},
    {'id': 'docs-update', 'request': 'update the README docs wording', 'stage': 'emad-03-action', 'micro_track': True},
]

ENTRY_SKILLS = ('emad-ask', 'emad-principles')
LAZY_REFERENCES = (
    'emad-principles/references/automatic-delegation.md',
    'emad-principles/references/skill-ownership.md',
    'emad-principles/references/timesheet.md',
)


def size(path: Path) -> int:
    return path.stat().st_size if path.is_file() else 0


def route_once(request: str) -> tuple[dict, float]:
    buf = io.StringIO()
    start = time.perf_counter()
    with redirect_stdout(buf):
        emad.cmd_route(ROOT, request)
    elapsed_ms = (time.perf_counter() - start) * 1000
    return json.loads(buf.getvalue()), elapsed_ms


def evaluate() -> dict:
    results = []
    for case in CASES:
        data, elapsed_ms = route_once(case['request'])
        checks = {
            'stage': data.get('stage') == case['stage'],
            'fix_track': data.get('fix_track') is case.get('fix_track', False),
            'micro_track': data.get('micro_track') is case.get('micro_track', False),
            'reverse_required': data.get('reverse_required') is case.get('reverse_required', False),
        }
        stage = data.get('stage') if data.get('stage') != 'emad-setup' else case['stage']
        skill_bytes = size(ROOT / '.agents/skills/emad-ask/SKILL.md') + size(ROOT / '.agents/skills' / stage / 'SKILL.md')
        skill_bytes += sum(size(ROOT / '.agents/skills' / name / 'SKILL.md') for name in ENTRY_SKILLS if name != 'emad-ask')
        lazy_bytes = sum(size(ROOT / '.agents/skills' / rel) for rel in LAZY_REFERENCES)
        results.append({
            'id': case['id'],
            'request': case['request'],
            'expected': {k: v for k, v in case.items() if k not in {'id', 'request'}},
            'actual': {k: data.get(k) for k in ('stage', 'mode', 'fix_track', 'micro_track', 'reverse_required')},
            'checks': checks,
            'passed': all(checks.values()),
            'latency_ms': round(elapsed_ms, 3),
            'skill_context_bytes': skill_bytes,
            'lazy_reference_bytes': lazy_bytes,
            'estimated_tokens': round(skill_bytes / 4),
        })
    passed = sum(r['passed'] for r in results)
    total = len(results)
    return {
        'cases': len(CASES),
        'passed': passed,
        'pass_rate': round(passed / total, 4) if total else 0,
        'avg_latency_ms': round(sum(r['latency_ms'] for r in results) / total, 3) if total else 0,
        'max_latency_ms': round(max(r['latency_ms'] for r in results), 3) if total else 0,
        'avg_skill_context_bytes': round(sum(r['skill_context_bytes'] for r in results) / total, 1) if total else 0,
        'avg_estimated_tokens': round(sum(r['estimated_tokens'] for r in results) / total, 1) if total else 0,
        'avg_lazy_reference_bytes': round(sum(r['lazy_reference_bytes'] for r in results) / total, 1) if total else 0,
        'results': results,
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', action='store_true', help='print the full JSON report')
    args = parser.parse_args(argv)
    report = evaluate()
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f"{'case':18s} {'stage':18s} {'mode':8s} {'pass':5s} {'ms':>8s} {'ctx KB':>7s} {'tok~':>7s}")
        for r in report['results']:
            a = r['actual']
            print(f"{r['id']:18s} {str(a.get('stage')):18s} {str(a.get('mode')):8s} {'PASS' if r['passed'] else 'FAIL':5s} {r['latency_ms']:8.1f} {r['skill_context_bytes'] / 1024:7.1f} {r['estimated_tokens']:7.0f}")
        print(f"pass_rate={report['pass_rate']:.1%} cases={report['passed']}/{report['cases']} "
              f"avg_latency_ms={report['avg_latency_ms']} max_latency_ms={report['max_latency_ms']} "
              f"avg_context={report['avg_skill_context_bytes']:.0f}B (~{report['avg_estimated_tokens']:.0f} tokens) "
              f"lazy_refs_excluded={report['avg_lazy_reference_bytes']:.0f}B")
    return 0 if report['pass_rate'] == 1 else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
