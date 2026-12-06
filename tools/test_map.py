"""Test map: learn how THIS project already tests, so new verification tests land in the right place.

Existing projects already have conventions (colocated `*.test.ts`, `tests/test_*.py`, Odoo `tests/` per addon,
Playwright `tests/e2e/*.spec.ts`, ...). This tool detects them once and answers two questions every task needs:

  for <source files>   -> which existing tests to UPDATE, or exactly where to CREATE a new one (type, path, exemplar)
  affected [--base REF] -> which existing tests cover the change, with the project's own run commands

Usage (from a project root):
  python3 tools/test_map.py                       # write emad-project/TEST-MAP.md (+ testing block in STACK.json via project_scan)
  python3 tools/test_map.py --json                # print the map
  python3 tools/test_map.py for src/orders/service.ts addons/sale_x/models/order.py
  python3 tools/test_map.py affected [--base origin/main] [--json]

Test types: unit, component (UI component render), api (HTTP/RPC/controller), db (ORM/transaction/migration),
e2e (browser/desktop/mobile journey, Odoo tours).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

SKIP_DIRS = {'.git', 'node_modules', '.venv', 'venv', 'env', '__pycache__', '.next', '.nuxt', 'dist', 'build', 'out', '.turbo',
             '.cache', 'coverage', 'target', 'emad-project', 'work', 'vendor', '.gradle', 'Pods', '.expo', '.svelte-kit',
             '.output', 'test-results', 'playwright-report', '.tmp'}
TEST_FILE_RE = re.compile(
    r'(^|/)(test_[^/]+\.py|[^/]+_test\.py|[^/]+\.(test|spec|e2e|cy)\.[cm]?[jt]sx?|[^/]+_test\.go|[^/]+Test\.(java|kt|php)|[^/]+_spec\.rb|'
    r'[^/]+_test\.rb|[^/]+\.(test|spec)\.(vue|svelte))$')
TOUR_RE = re.compile(r'(^|/)static/tests/tours/[^/]+\.js$')
SOURCE_EXTS = {'.py', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.go', '.rb', '.php', '.java', '.kt', '.rs', '.dart'}
MAX_READ = 120_000


def _read(p: Path) -> str:
    try:
        return p.read_text(encoding='utf-8', errors='ignore')[:MAX_READ] if p.stat().st_size < 2_000_000 else ''
    except OSError:
        return ''


def walk(root: Path) -> list[str]:
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not (d.startswith('.') and d not in ('.github',))]
        for f in filenames:
            out.append((Path(dirpath) / f).relative_to(root).as_posix())
        if len(out) > 150_000:
            break
    return out


def is_test(rel: str) -> bool:
    if TOUR_RE.search(rel):
        return True
    if TEST_FILE_RE.search(rel):
        return True
    parts = rel.split('/')
    # Odoo / Django / generic python tests/ packages: tests/<anything>.py except __init__ and conftest helpers
    if rel.endswith('.py') and 'tests' in parts[:-1] and parts[-1] not in ('__init__.py',) and parts[-1].startswith('test'):
        return True
    return False


def addon_root(root: Path, rel: str) -> str | None:
    parts = rel.split('/')
    for i in range(len(parts) - 1, 0, -1):
        cand = '/'.join(parts[:i])
        if (root / cand / '__manifest__.py').is_file():
            return cand
    return None


def classify(root: Path, rel: str) -> tuple[str, str]:
    """Return (type, framework) for one test file using path + content signals."""
    low = rel.lower()
    text = _read(root / rel)
    if TOUR_RE.search(rel):
        return 'e2e', 'odoo-tour'
    if rel.endswith('.py'):
        if re.search(r'\bHttpCase\b', text):
            if re.search(r'start_tour|browser_js', text):
                return 'e2e', 'odoo-httpcase'
            return 'api', 'odoo-httpcase'
        if re.search(r'\b(TransactionCase|SavepointCase|SingleTransactionCase)\b', text):
            return 'db', 'odoo-transactioncase'
        if re.search(r'StaticLiveServerTestCase|LiveServerTestCase|selenium|playwright', text):
            return 'e2e', 'django-live' if 'LiveServer' in text else 'pytest-playwright'
        if re.search(r'APITestCase|APIClient|TestClient|httpx\.AsyncClient|self\.client\.(get|post|put|patch|delete)|requests\.(get|post)', text):
            return 'api', 'django' if 'django' in text else 'pytest'
        if re.search(r'from django\.test import|django\.test', text):
            return 'db', 'django'
        if re.search(r'session|engine|alembic|migrat|@pytest\.mark\.django_db|db_session', text, re.I):
            return 'db', 'pytest'
        return 'unit', 'pytest' if re.search(r'^\s*def test_|import pytest', text, re.M) else 'unittest'
    if rel.endswith('.go'):
        return ('api' if 'httptest' in text else 'db' if re.search(r'sql\.|gorm|pgx', text) else 'unit'), 'go-test'
    if rel.endswith('.rb'):
        if '/system/' in low or '/features/' in low:
            return 'e2e', 'rspec'
        if '/requests/' in low or '/controllers/' in low:
            return 'api', 'rspec'
        return ('db' if '/models/' in low else 'unit'), 'rspec'
    if rel.endswith('.php'):
        if '/feature/' in low:
            return 'api', 'phpunit'
        if '/browser/' in low:
            return 'e2e', 'dusk'
        return 'unit', 'phpunit'
    if '.cy.' in low or low.startswith('cypress/'):
        return 'e2e', 'cypress'
    if re.search(r"from ['\"]@playwright/test['\"]|_electron|from ['\"]playwright", text) or '/e2e/' in '/' + low or '.e2e.' in low:
        fw = 'playwright-electron' if '_electron' in text or 'electron' in low else 'playwright'
        if 'detox' in text:
            fw = 'detox'
        return 'e2e', fw
    fw = 'vitest' if re.search(r"from ['\"]vitest['\"]", text) else 'jest' if re.search(r'jest\.|@jest/', text) else 'vitest/jest'
    if re.search(r'supertest|request\(app\)|fetch\([^)]*localhost|createTestClient|\.inject\(|app\.request\(', text) or '/api/' in '/' + low or '/routes/' in low:
        return 'api', fw
    if re.search(r'@testing-library|render\(|mount\(|shallow\(', text) or low.endswith(('.tsx', '.jsx', '.vue', '.svelte')):
        return 'component', fw
    if re.search(r'prisma|drizzle|knex|typeorm|sequelize|mongoose|supabase|\bpg\b|createClient\(', text):
        return 'db', fw
    return 'unit', fw


def convention(root: Path, tests: list[str], files_set: set[str]) -> str:
    """colocated | __tests__ | mirror-tests-dir | odoo-addon-tests | go-colocated."""
    votes = Counter()
    for t in tests[:4000]:
        parts = t.split('/')
        d = '/'.join(parts[:-1])
        if '__tests__' in parts:
            votes['__tests__'] += 1
        elif addon_root(root, t) and '/tests/' in '/' + t:
            votes['odoo-addon-tests'] += 1
        elif parts[0] in ('tests', 'test', 'spec', 'e2e', 'cypress') or '/tests/' in '/' + d + '/':
            votes['mirror-tests-dir'] += 1
        else:
            votes['colocated'] += 1
    return votes.most_common(1)[0][0] if votes else 'none'


def package_scripts(root: Path) -> dict[str, str]:
    p = root / 'package.json'
    try:
        return json.loads(_read(p) or '{}').get('scripts', {}) if p.is_file() else {}
    except json.JSONDecodeError:
        return {}


def pkg_runner(root: Path) -> str:
    if (root / 'pnpm-lock.yaml').is_file():
        return 'pnpm'
    if (root / 'yarn.lock').is_file():
        return 'yarn'
    if (root / 'bun.lockb').is_file() or (root / 'bun.lock').is_file():
        return 'bun'
    return 'npm'


def playwright_config(root: Path) -> tuple[str | None, list[str]]:
    for cand in ('playwright.config.ts', 'playwright.config.js', 'playwright.config.mjs', 'tests/playwright.config.ts', 'e2e/playwright.config.ts'):
        p = root / cand
        if p.is_file():
            projects = re.findall(r"name:\s*['\"]([\w:-]+)['\"]", _read(p))
            return cand, projects
    return None, []


def run_command(root: Path, framework: str, path: str | None, scripts: dict[str, str]) -> str:
    """The project's own way to run one test file (falls back to the framework default)."""
    pm = pkg_runner(root)
    target = path or ''
    if framework.startswith('playwright'):
        cfg, projects = playwright_config(root)
        script = next((k for k, v in scripts.items() if 'playwright test' in v and '--config' in v), None)
        base = f'npx playwright test {target}'.strip()
        if cfg:
            base += f' --config {cfg}'
        if projects:
            pref = next((p for p in projects if 'headless' in p), projects[0])
            base += f' --project {pref}'
        return base + (f'   # project script: {pm} run {script}' if script else '')
    if framework in ('vitest', 'jest', 'vitest/jest'):
        for k, v in scripts.items():
            if re.match(r'(test|test:unit|test:node)$', k) and ('vitest' in v or 'jest' in v):
                runner = 'vitest run' if 'vitest' in v else 'jest'
                cfg = re.search(r'--config\s+(\S+)', v)
                return f'npx {runner} {target}' + (f' --config {cfg.group(1)}' if cfg else '') + f'   # full suite: {pm} run {k}'
        return f'npx {"vitest run" if framework != "jest" else "jest"} {target}'.strip()
    if framework == 'cypress':
        return f'npx cypress run --spec {target}'.strip()
    if framework.startswith('odoo') :
        addon = addon_root(root, path) if path else '<addon>'
        mod = addon.rsplit('/', 1)[-1] if addon else '<module>'
        return (f'odoo-bin -c <odoo.conf> -d <test_db> -u {mod} --test-enable --test-tags /{mod} --stop-after-init --http-port=8079'
                '   # tours/HttpCase need the http server; run inside the project container if Odoo is dockerized')
    if framework in ('pytest', 'pytest-playwright'):
        return f'python -m pytest {target} -q'.strip()
    if framework == 'unittest':
        mod = target[:-3].replace('/', '.') if target.endswith('.py') else target
        return f'python -m unittest {mod}'.strip()
    if framework.startswith('django'):
        mod = target[:-3].replace('/', '.') if target.endswith('.py') else target
        return f'python manage.py test {mod}'.strip()
    if framework == 'go-test':
        return f'go test ./{os.path.dirname(target) or "."}/...' if target else 'go test ./...'
    if framework == 'rspec':
        return f'bundle exec rspec {target}'.strip()
    if framework in ('phpunit', 'dusk'):
        return f'php artisan test {target}'.strip() if (root / 'artisan').is_file() else f'vendor/bin/phpunit {target}'.strip()
    return f'<run {framework} on {target}>'


def scan(root: Path, files: list[str] | None = None) -> dict:
    files = files if files is not None else walk(root)
    files_set = set(files)
    tests = [f for f in files if is_test(f)]
    scripts = package_scripts(root)
    by_type: dict[str, list[tuple[str, str]]] = defaultdict(list)
    sample = tests if len(tests) <= 3000 else tests[:: max(1, len(tests) // 3000)]
    for t in sample:
        typ, fw = classify(root, t)
        by_type[typ].append((t, fw))
    types = {}
    for typ, items in sorted(by_type.items()):
        fws = Counter(fw for _, fw in items)
        fw = fws.most_common(1)[0][0]
        dirs = Counter(os.path.dirname(t) or '.' for t, f in items if f == fw)
        names = Counter(re.sub(r'^.*?((?:\.(?:test|spec|e2e|cy))?\.[\w]+)$', r'*\1', t.rsplit('/', 1)[-1]) if not t.rsplit('/', 1)[-1].startswith('test_')
                        else 'test_*.py' for t, f in items if f == fw)
        candidates = sorted((t for t, f in items if f == fw), key=lambda t: (-(root / t).stat().st_mtime if (root / t).exists() else 0))
        exemplar = next((c for c in candidates if 400 < len(_read(root / c)) < 20000), candidates[0] if candidates else None)
        types[typ] = {
            'count': len(items) if sample is tests else int(len(items) * len(tests) / max(1, len(sample))),
            'framework': fw,
            'frameworks': dict(fws),
            'top_dirs': [d for d, _ in dirs.most_common(4)],
            'naming': names.most_common(1)[0][0] if names else '',
            'exemplar': exemplar,
            'run_one': run_command(root, fw, exemplar, scripts),
        }
    suites = {k: v for k, v in scripts.items() if re.match(r'^(test|e2e|test:[\w:-]+)$', k)}
    odoo_addons = sorted({a for a in (addon_root(root, f) for f in files if f.endswith('__manifest__.py')) if a})
    return {
        'test_files': len(tests),
        'convention': convention(root, tests, files_set),
        'types': types,
        'suites': dict(list(suites.items())[:25]),
        'odoo_addons': odoo_addons[:60],
        'fixtures': sorted({f for f in files if re.search(r'(^|/)(conftest\.py|fixtures?/|factories?/|__mocks__/|test-utils?|testutils|setupTests\.[jt]s)', f)})[:15],
        'missing_types': [t for t in ('unit', 'api', 'db', 'e2e') if t not in types],
    }


def _odoo_target(rel: str, root: Path, typ: str) -> str:
    addon = addon_root(root, rel)
    stem = Path(rel).stem
    if typ == 'e2e':
        return f'{addon}/static/tests/tours/{stem}_tour.js  +  {addon}/tests/test_{stem}_tour.py (HttpCase.start_tour)'
    return f'{addon}/tests/test_{stem}.py  (+ import it in {addon}/tests/__init__.py)'


def suggest_path(root: Path, rel: str, typ: str, tmap: dict) -> str:
    p = Path(rel)
    if addon_root(root, rel):
        return _odoo_target(rel, root, typ)
    info = tmap['types'].get(typ) or tmap['types'].get('unit') or {}
    naming = info.get('naming') or ''
    conv = tmap['convention']
    if typ == 'e2e' and info.get('top_dirs'):
        ext = naming.lstrip('*') or '.spec.ts'
        return f"{info['top_dirs'][0]}/{p.stem}{ext}"
    if p.suffix == '.py':
        if conv == 'colocated':
            return str(p.with_name(f'test_{p.name}'))
        top = (info.get('top_dirs') or ['tests'])[0]
        return f'{top}/test_{p.stem}.py'
    if p.suffix == '.go':
        return str(p.with_name(f'{p.stem}_test.go'))
    ext = naming.lstrip('*') if naming.startswith('*.') else f'.test{p.suffix}'
    if conv == '__tests__':
        return str(p.parent / '__tests__' / f'{p.stem}{ext}')
    if conv == 'mirror-tests-dir':
        top = (info.get('top_dirs') or ['tests'])[0].split('/')[0]
        return f'{top}/{p.parent.as_posix()}/{p.stem}{ext}'
    return str(p.with_name(f'{p.stem}{ext}'))


def tests_for(root: Path, rel: str, tests: list[str]) -> list[str]:
    p = Path(rel)
    stem = re.sub(r'\.(test|spec)$', '', p.stem)
    direct = [t for t in tests if re.search(rf'(^|/)(test_)?{re.escape(stem)}(_test)?(\.(test|spec|e2e|cy))?\.[\w]+$', t)]
    if direct:
        return direct[:8]
    mod_ref = re.compile(rf'''(from|import|require\(|['"/.]){re.escape(stem)}\b''')
    hits = []
    for t in tests:
        if len(hits) >= 8:
            break
        if mod_ref.search(_read(root / t)):
            hits.append(t)
    return hits


def nearest_test(rel: str, tests: list[str], target: str) -> str | None:
    """Closest existing test (same folder first, then parents) with the same file extension as the target."""
    ext = Path(target.split('  ')[0]).suffix
    d = Path(rel).parent
    while True:
        prefix = '' if str(d) == '.' else d.as_posix() + '/'
        same = [t for t in tests if t.startswith(prefix) and t.endswith(ext)]
        near = sorted((t for t in same if t.count('/') <= prefix.count('/') + 1), key=len)
        if near:
            return near[0]
        if str(d) in ('.', ''):
            return None
        d = d.parent


def guess_type(root: Path, rel: str) -> str:
    low = rel.lower()
    text = _read(root / rel)[:20000]
    if addon_root(root, rel):
        if '/controllers/' in low:
            return 'api'
        if '/views/' in low or low.endswith('.xml') or '/static/src/' in low:
            return 'e2e'
        return 'db'
    if re.search(r'/(api|routes?|controllers?|handlers?|endpoints?)/|route\.[jt]s$|views\.py$|serializers?\.py$', low):
        return 'api'
    if re.search(r'/(models?|repositor(y|ies)|migrations?|db|schema)/|models\.py$|\.sql$|schema\.prisma$', low):
        return 'db'
    if low.endswith(('.tsx', '.jsx', '.vue', '.svelte')) or '/components/' in low or 'use client' in text:
        return 'component'
    return 'unit'


def cmd_for(root: Path, sources: list[str]) -> list[dict]:
    files = walk(root)
    tests = [f for f in files if is_test(f)]
    tmap = scan(root, files)
    scripts = package_scripts(root)
    out = []
    for rel in sources:
        if is_test(rel):
            typ, fw = classify(root, rel)
            out.append({'source': rel, 'action': 'update', 'tests': [rel], 'type': typ, 'run': run_command(root, fw, rel, scripts)})
            continue
        existing = tests_for(root, rel, tests)
        typ = guess_type(root, rel)
        if existing:
            typ0, fw = classify(root, existing[0])
            out.append({'source': rel, 'action': 'update', 'tests': existing, 'type': typ0,
                        'run': run_command(root, fw, existing[0], scripts)})
        else:
            info = tmap['types'].get(typ) or tmap['types'].get('unit') or {}
            target = suggest_path(root, rel, typ, tmap)
            out.append({'source': rel, 'action': 'create', 'tests': [target], 'type': typ,
                        'exemplar': nearest_test(rel, tests, target) or info.get('exemplar'),
                        'run': run_command(root, info.get('framework', 'unit'), target.split('  ')[0], scripts)})
    return out


def changed_files(root: Path, base: str | None) -> list[str]:
    cmds = [['git', 'diff', '--name-only', base]] if base else [['git', 'diff', '--name-only', 'HEAD']]
    cmds.append(['git', 'ls-files', '-o', '--exclude-standard'])
    out = set()
    for c in cmds:
        try:
            r = subprocess.run(c, cwd=root, capture_output=True, text=True, timeout=60)
            out |= {l for l in r.stdout.splitlines() if l}
        except (OSError, subprocess.SubprocessError):
            pass
    return sorted(f for f in out if Path(f).suffix in SOURCE_EXTS | {'.xml', '.sql'} and not f.startswith(('emad-project/', 'vendor/')))


def render(tmap: dict, project: str) -> str:
    lines = [f'# Test Map — {project}', '',
             'Generated by `python3 tools/test_map.py` (re-run after test layout changes; never hand-edit).',
             'Verification tests are permanent project tests: update the existing test, or create one where this map says. Never write throwaway scripts.', '',
             f"- Test files: {tmap['test_files']} · convention: **{tmap['convention']}**",
             f"- Missing test types: {', '.join(tmap['missing_types']) or 'none'}", '',
             '| Type | Count | Framework | Where they live | Naming | Copy the style of | Run one file |', '|---|---|---|---|---|---|---|']
    for typ, i in tmap['types'].items():
        lines.append(f"| {typ} | {i['count']} | {i['framework']} | {', '.join(f'`{d}`' for d in i['top_dirs'][:3])} | `{i['naming']}` | "
                     f"`{i['exemplar']}` | `{i['run_one'].split('   #')[0]}` |")
    if tmap['suites']:
        lines += ['', '## Project test scripts (use these for full runs)', ''] + [f'- `{k}`: `{v[:140]}`' for k, v in tmap['suites'].items()]
    if tmap['odoo_addons']:
        lines += ['', '## Odoo addons', '', 'Per addon: `tests/test_*.py` imported in `tests/__init__.py`; DB = `TransactionCase`; API = `HttpCase.url_open` / JSON-RPC;',
                  'UI/E2E = JS tour in `static/tests/tours/` + `HttpCase.start_tour`; tag with `@tagged("post_install", "-at_install")` when the test needs installed data.', '']
        lines += [f'- `{a}`' for a in tmap['odoo_addons'][:30]]
    if tmap['fixtures']:
        lines += ['', '## Fixtures / helpers to reuse', ''] + [f'- `{f}`' for f in tmap['fixtures']]
    lines += ['', '## How agents use this', '',
              '1. `python3 tools/test_map.py for <changed source files>` → update the listed tests or create at the suggested path, copying the exemplar style.',
              '2. `python3 tools/test_map.py affected` → run the existing tests that cover the change (regression) with the commands shown.',
              '3. Record every test in `03-verification-report.md` `## Tests Added or Updated` (created | updated | reused).']
    return '\n'.join(lines) + '\n'


def main(argv: list[str]) -> int:
    root = Path.cwd()
    if argv[:1] == ['for']:
        res = cmd_for(root, [a for a in argv[1:] if not a.startswith('--')])
        if '--json' in argv:
            print(json.dumps(res, indent=2))
        else:
            for r in res:
                print(f"{r['source']}: {r['action'].upper()} {r['type']} test -> {', '.join(r['tests'])}")
                if r.get('exemplar'):
                    print(f"    copy style of: {r['exemplar']}")
                print(f"    run: {r['run']}")
        return 0
    if argv[:1] == ['affected']:
        base = argv[argv.index('--base') + 1] if '--base' in argv else None
        changed = changed_files(root, base)
        res = cmd_for(root, changed) if changed else []
        if '--json' in argv:
            print(json.dumps({'changed': changed, 'tests': res}, indent=2))
            return 0
        if not changed:
            print('no changed source files')
        for r in res:
            label = 'covered by' if r['action'] == 'update' else 'NO TEST YET, create'
            print(f"{r['source']}: {label} {', '.join(r['tests'])}\n    run: {r['run']}")
        return 0
    tmap = scan(root)
    if '--json' in argv:
        print(json.dumps(tmap, indent=2))
        return 0
    out = root / 'emad-project'
    out.mkdir(exist_ok=True)
    (out / 'TEST-MAP.md').write_text(render(tmap, root.name), encoding='utf-8')
    print(f"tests={tmap['test_files']} convention={tmap['convention']} types={','.join(tmap['types'])} -> {out / 'TEST-MAP.md'}")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
