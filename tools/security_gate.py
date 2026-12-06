"""Security gate: built-in secret + config scanners, plus external scanners when installed.

Blocks (exit 1) on any critical/high finding. Medium/low are reported, never silently dropped.
External tools that are not installed are recorded as NOT_INSTALLED, never as PASS.

Usage (from a project root):
  python3 tools/security_gate.py                       # scan the whole working tree
  python3 tools/security_gate.py --diff origin/main    # only files changed vs a git ref (pre-push)
  python3 tools/security_gate.py --no-external         # built-in scanners only (fast, offline)
  python3 tools/security_gate.py --out <dir>           # also write security-report.json + .md into <dir>
  python3 tools/security_gate.py --json

Allowlist: `.emad-security-allow` at the project root, one `<path-glob>` or `<path-glob>:<rule-id>` per line,
each with a `# reason` comment. Every allowlisted hit is still listed in the report as ALLOWED.
"""
from __future__ import annotations

import base64
import fnmatch
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

SKIP_PREFIXES = ('vendor/', 'node_modules/', '.git/', 'emad-project/', 'dist/', 'build/', '.next/', 'coverage/', 'work/')
SKIP_SUFFIXES = ('.lock', '-lock.json', '-lock.yaml', '.min.js', '.map', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf',
                 '.zip', '.gz', '.woff', '.woff2', '.ttf', '.mp4', '.mov', '.sqlite', '.db', '.pyc', '.svg')
BLOCKING = ('critical', 'high')
PLACEHOLDER_RE = re.compile(r'x{4,}|changeme|change_me|your[_-]|example|dummy|placeholder|<[^>]+>|\$\{|\{\{|process\.env|os\.environ|getenv|redacted|\*{3,}|test(ing)?[_-]?(key|secret|token|pass)', re.I)

SECRET_RULES = [
    ('aws-access-key', 'critical', re.compile(r'\b(AKIA|ASIA)[0-9A-Z]{16}\b'), 'AWS access key'),
    ('private-key', 'critical', re.compile(r'-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----'), 'Private key block'),
    ('github-token', 'critical', re.compile(r'\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b'), 'GitHub token'),
    ('slack-token', 'critical', re.compile(r'\bxox[abprs]-[A-Za-z0-9-]{10,}\b'), 'Slack token'),
    ('stripe-live-key', 'critical', re.compile(r'\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b'), 'Stripe live secret key'),
    ('anthropic-key', 'critical', re.compile(r'\bsk-ant-[A-Za-z0-9_\-]{20,}\b'), 'Anthropic API key'),
    ('openai-key', 'critical', re.compile(r'\bsk-(?:proj-)?[A-Za-z0-9]{32,}\b'), 'OpenAI API key'),
    ('google-api-key', 'high', re.compile(r'\bAIza[0-9A-Za-z_\-]{35}\b'), 'Google API key'),
    ('db-url-password', 'high', re.compile(r'\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp)://[^:\s/"\']+:([^@\s"\']{3,})@([^/\s"\':]+)'), 'Database URL with embedded password'),
    ('generic-secret', 'high', re.compile(r'''(?i)\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\b\s*[:=]\s*["']([^"'\s]{8,})["']'''), 'Hard-coded secret value'),
]
JWT_RE = re.compile(r'\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b')


def git_files(root: Path, diff: str | None) -> list[str] | None:
    try:
        if diff:
            out = subprocess.run(['git', 'diff', '--name-only', '--diff-filter=ACMR', diff, '--'], cwd=root, capture_output=True, text=True, timeout=60)
            extra = subprocess.run(['git', 'ls-files', '-o', '--exclude-standard'], cwd=root, capture_output=True, text=True, timeout=60)
            if out.returncode != 0:
                return None
            return sorted(set(out.stdout.split('\n') + extra.stdout.split('\n')) - {''})
        out = subprocess.run(['git', 'ls-files', '-co', '--exclude-standard'], cwd=root, capture_output=True, text=True, timeout=60)
        return [l for l in out.stdout.splitlines() if l] if out.returncode == 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


def all_files(root: Path, diff: str | None = None) -> list[str]:
    files = git_files(root, diff)
    if files is None:
        files = []
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in {'.git', 'node_modules', 'vendor', '.venv', 'venv', 'dist', 'build', '.next'}]
            files += [(Path(dirpath) / f).relative_to(root).as_posix() for f in filenames]
    return [f for f in files if not f.startswith(SKIP_PREFIXES) and not f.endswith(SKIP_SUFFIXES) and (root / f).is_file()]


def read(path: Path) -> str:
    try:
        if path.stat().st_size > 1_500_000:
            return ''
        data = path.read_bytes()
        if b'\0' in data[:4096]:
            return ''
        return data.decode('utf-8', errors='ignore')
    except OSError:
        return ''


def redact(value: str) -> str:
    return value[:4] + '***' if len(value) > 6 else '***'


def finding(rule, severity, file, line, title, fix, snippet=''):
    return {'rule': rule, 'severity': severity, 'file': file, 'line': line, 'title': title, 'fix': fix, 'snippet': snippet}


def jwt_role(token: str) -> str:
    try:
        payload = token.split('.')[1]
        payload += '=' * (-len(payload) % 4)
        return str(json.loads(base64.urlsafe_b64decode(payload)).get('role', ''))
    except (ValueError, IndexError, json.JSONDecodeError):
        return ''


def is_test_path(rel: str) -> bool:
    return bool(re.search(r'(^|/)(tests?|__tests__|spec|fixtures?|e2e)(/|$)|\.(test|spec)\.|(^|/)test_', rel))


def scan_secrets(root: Path, files: list[str]) -> list[dict]:
    out = []
    for rel in files:
        text = read(root / rel)
        if not text:
            continue
        for lineno, line in enumerate(text.splitlines(), 1):
            if len(line) > 2000:
                continue
            for rule, sev, rx, title in SECRET_RULES:
                for m in rx.finditer(line):
                    value = m.group(m.lastindex or 0)
                    if PLACEHOLDER_RE.search(value) or PLACEHOLDER_RE.search(m.group(0)):
                        continue
                    s = sev
                    if rule == 'db-url-password' and re.match(r'(localhost|127\.0\.0\.1|db|postgres|mysql|redis|0\.0\.0\.0)$', m.group(2)):
                        s = 'medium'  # local docker default; still reported
                    if rule == 'generic-secret' and is_test_path(rel):
                        s = 'medium'
                    out.append(finding(rule, s, rel, lineno, title, 'Move the value to an environment variable / secret manager and rotate it.', redact(value)))
            for m in JWT_RE.finditer(line):
                role = jwt_role(m.group(0))
                if role == 'service_role':
                    out.append(finding('supabase-service-role-jwt', 'critical', rel, lineno, 'Supabase service_role key committed (bypasses all RLS)',
                                       'Delete it from the code, rotate it in Supabase, keep it server-side only.', redact(m.group(0))))
        base = rel.rsplit('/', 1)[-1]
        if re.fullmatch(r'\.env(\..+)?', base) and not re.search(r'example|sample|template|dist', base):
            out.append(finding('env-file', 'critical', rel, 0, f'{base} is part of the change set / repository',
                               'git rm --cached it, add to .gitignore, rotate every value in it.'))
    return out


SQL_TABLE_RE = re.compile(r'create\s+table\s+(?:if\s+not\s+exists\s+)?((?:"?\w+"?\.)?"?\w+"?)', re.I)
SQL_RLS_RE = re.compile(r'alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?((?:"?\w+"?\.)?"?\w+"?)\s+enable\s+row\s+level\s+security', re.I)
SQL_NORLS_RE = re.compile(r'alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?((?:"?\w+"?\.)?"?\w+"?)\s+disable\s+row\s+level\s+security', re.I)
SQL_POLICY_RE = re.compile(r'create\s+policy\s+("[^"]+"|\w+)\s+on\s+((?:"?\w+"?\.)?"?\w+"?)(.*?);', re.I | re.S)


def _tname(raw: str) -> tuple[str, str]:
    raw = raw.replace('"', '')
    schema, _, name = raw.rpartition('.')
    return (schema or 'public').lower(), name.lower()


def supabase_rls_findings(root: Path, files: list[str]) -> list[dict]:
    sql_files = sorted(f for f in files if f.endswith('.sql') and ('supabase/' in '/' + f or 'migrations/' in f))
    created: dict[tuple, tuple[str, int]] = {}
    enabled: set[tuple] = set()
    out = []
    for rel in sql_files:
        text = read(root / rel)
        for m in SQL_TABLE_RE.finditer(text):
            created.setdefault(_tname(m.group(1)), (rel, text[:m.start()].count('\n') + 1))
        for m in SQL_RLS_RE.finditer(text):
            enabled.add(_tname(m.group(1)))
        for m in SQL_NORLS_RE.finditer(text):
            out.append(finding('supabase-rls-disabled', 'high', rel, text[:m.start()].count('\n') + 1,
                               f'RLS explicitly disabled on {".".join(_tname(m.group(1)))}', 'Re-enable RLS and add scoped policies.'))
        for m in SQL_POLICY_RE.finditer(text):
            body = m.group(3).lower()
            if re.search(r'using\s*\(\s*true\s*\)|with\s+check\s*\(\s*true\s*\)', body):
                cmd = re.search(r'\bfor\s+(select|insert|update|delete|all)\b', body)
                command = cmd.group(1) if cmd else 'all'
                sev = 'medium' if command == 'select' else 'high'
                out.append(finding('supabase-policy-true', sev, rel, text[:m.start()].count('\n') + 1,
                                   f'Policy {m.group(1)} on {".".join(_tname(m.group(2)))} allows {command.upper()} for everyone (true)',
                                   'Scope the policy, e.g. using (auth.uid() = user_id).'))
    for key, (rel, line) in sorted(created.items()):
        if key[0] in ('public', '') and key not in enabled:
            out.append(finding('supabase-rls-missing', 'high', rel, line, f'Table {key[0]}.{key[1]} created without ENABLE ROW LEVEL SECURITY',
                               f'alter table {key[0]}.{key[1]} enable row level security; then add policies.'))
    return out


CLIENT_HINT_RE = re.compile(r'''^\s*['"]use client['"]''', re.M)


def client_exposure_findings(root: Path, files: list[str]) -> list[dict]:
    out = []
    for rel in files:
        if not rel.endswith(('.ts', '.tsx', '.js', '.jsx', '.vue', '.svelte', '.mjs', '.env.example', '.env.sample')) and not rel.rsplit('/', 1)[-1].startswith('.env'):
            continue
        text = read(root / rel)
        if not text:
            continue
        for m in re.finditer(r'\b(NEXT_PUBLIC|VITE|EXPO_PUBLIC|REACT_APP|PUBLIC|NUXT_PUBLIC)_[A-Z0-9_]*(SERVICE_ROLE|SECRET|PRIVATE)[A-Z0-9_]*', text):
            out.append(finding('public-secret-env', 'critical', rel, text[:m.start()].count('\n') + 1,
                               f'{m.group(0)} is shipped to every browser', 'Drop the public prefix and use it only in server code.'))
        is_client = bool(CLIENT_HINT_RE.search(text)) or rel.endswith(('.vue', '.svelte'))
        if is_client and re.search(r'SERVICE_ROLE|service_role', text):
            out.append(finding('service-role-in-client', 'critical', rel, 0, 'Supabase service_role referenced in client-side code',
                               'Move the call to a server route / server action; the browser must use the anon key + RLS.'))
    return out


def nginx_findings(root: Path, files: list[str]) -> list[dict]:
    out = []
    for rel in files:
        base = rel.rsplit('/', 1)[-1]
        if not (base.endswith('.conf') or base == 'nginx.conf' or '/sites-available/' in '/' + rel or '/sites-enabled/' in '/' + rel):
            continue
        text = read(root / rel)
        if 'server' not in text or not re.search(r'\bserver\s*\{|\blisten\s+\d+', text):
            continue
        def add(rule, sev, title, fix, rx=None):
            line = 0
            if rx:
                m = re.search(rx, text)
                line = text[:m.start()].count('\n') + 1 if m else 0
            out.append(finding(rule, sev, rel, line, title, fix))
        m = re.search(r'ssl_protocols\s+([^;]+);', text)
        if m and re.search(r'\b(SSLv3|TLSv1|TLSv1\.1)\b(?!\.)', m.group(1)):
            add('nginx-weak-tls', 'high', f'Weak TLS protocols enabled: {m.group(1).strip()}', 'ssl_protocols TLSv1.2 TLSv1.3;', r'ssl_protocols')
        if re.search(r'\bautoindex\s+on\b', text):
            add('nginx-autoindex', 'medium', 'Directory listing enabled (autoindex on)', 'autoindex off;', r'autoindex\s+on')
        if not re.search(r'server_tokens\s+off', text):
            add('nginx-server-tokens', 'low', 'Nginx version exposed (server_tokens not off)', 'server_tokens off;')
        if re.search(r'listen\s+[^;]*443', text) and 'Strict-Transport-Security' not in text:
            add('nginx-hsts', 'medium', 'HTTPS server without Strict-Transport-Security header', 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;')
        for header in ('X-Content-Type-Options', 'Content-Security-Policy'):
            if header not in text:
                add('nginx-header-' + header.lower(), 'medium', f'Missing {header} header', f'add_header {header} ... always;')
        if 'X-Frame-Options' not in text and 'frame-ancestors' not in text:
            add('nginx-clickjacking', 'medium', 'No click-jacking protection (X-Frame-Options / frame-ancestors)', 'add_header X-Frame-Options DENY always;')
        if re.search(r'Access-Control-Allow-Origin["\']?\s+["\']?\*', text):
            add('nginx-cors-wildcard', 'medium', 'CORS allows any origin (*)', 'List the exact allowed origins.', r'Access-Control-Allow-Origin')
    return out


EXTERNAL = [
    ('gitleaks', ['gitleaks', 'detect', '--no-banner', '--redact', '--source', '.'], None, True),
    ('semgrep', ['semgrep', 'scan', '--config', 'p/security-audit', '--metrics=off', '--error', '--quiet'], None, False),
    ('osv-scanner', ['osv-scanner', '-r', '.'], None, False),
    ('npm-audit', ['npm', 'audit', '--audit-level=high'], 'package-lock.json', False),
    ('pip-audit', ['pip-audit', '-r', 'requirements.txt'], 'requirements.txt', False),
]


GITLEAKS_EXCLUDE = '''[extend]
useDefault = true

[allowlist]
description = "emad security gate: same exclusions as the built-in scanners (third-party and generated paths)"
paths = [%s]
'''


def run_external(root: Path, offline: bool, diff: str | None = None) -> list[dict]:
    import tempfile
    results = []
    tmpdir = tempfile.TemporaryDirectory()
    for name, cmd, needs, local_only in EXTERNAL:
        if name == 'gitleaks':
            cmd = list(cmd)
            if not any((root / f).is_file() for f in ('.gitleaks.toml', '.gitleaks.config.toml')):
                cfg = Path(tmpdir.name) / 'gitleaks.toml'
                cfg.write_text(GITLEAKS_EXCLUDE % ', '.join(f"'''^{re.escape(pfx)}'''" for pfx in SKIP_PREFIXES), encoding='utf-8')
                cmd += ['--config', str(cfg)]
            if diff:
                cmd += [f'--log-opts={diff}..HEAD']
        if needs and not (root / needs).is_file():
            continue
        if not shutil.which(cmd[0]):
            results.append({'tool': name, 'status': 'NOT_INSTALLED', 'detail': f'install {cmd[0]} to enable'})
            continue
        if offline and not local_only:
            results.append({'tool': name, 'status': 'SKIPPED', 'detail': 'offline mode'})
            continue
        try:
            p = subprocess.run(cmd, cwd=root, capture_output=True, text=True, timeout=600)
        except subprocess.TimeoutExpired:
            results.append({'tool': name, 'status': 'ERROR', 'detail': 'timeout after 600s'})
            continue
        tail = (p.stdout + p.stderr).strip().splitlines()[-6:]
        status = 'PASS' if p.returncode == 0 else 'FINDINGS'
        if p.returncode not in (0, 1) and name not in ('npm-audit',):
            status = 'ERROR'
        tail = [re.sub(r'\x1b\[[0-9;]*m', '', t) for t in tail]
        results.append({'tool': name, 'status': status, 'exit': p.returncode, 'detail': ' | '.join(tail)[:600]})
    tmpdir.cleanup()
    return results


def load_allow(root: Path) -> list[tuple[str, str | None]]:
    p = root / '.emad-security-allow'
    rules = []
    if p.is_file():
        for line in p.read_text(encoding='utf-8').splitlines():
            line = line.split('#', 1)[0].strip()
            if line:
                path, _, rule = line.partition(':')
                rules.append((path, rule or None))
    return rules


def run_gate(root: Path, diff: str | None = None, external: bool = True, offline: bool = False) -> dict:
    files = all_files(root, diff)
    findings = scan_secrets(root, files) + supabase_rls_findings(root, files) + client_exposure_findings(root, files) + nginx_findings(root, files)
    allow = load_allow(root)
    for f in findings:
        f['allowed'] = any(fnmatch.fnmatch(f['file'], p) and (r is None or r == f['rule']) for p, r in allow)
    ext = run_external(root, offline, diff) if external else []
    blocking = [f for f in findings if f['severity'] in BLOCKING and not f['allowed']]
    ext_block = [e for e in ext if e['status'] == 'FINDINGS']
    status = 'FAIL' if blocking or ext_block else 'PASS'
    return {
        'status': status,
        'scope': f'diff vs {diff}' if diff else 'working tree',
        'files_scanned': len(files),
        'counts': {s: sum(1 for f in findings if f['severity'] == s and not f['allowed']) for s in ('critical', 'high', 'medium', 'low')},
        'findings': findings,
        'external': ext,
        'not_run': [e['tool'] for e in ext if e['status'] in ('NOT_INSTALLED', 'SKIPPED', 'ERROR')],
    }


def render_md(rep: dict) -> str:
    c = rep['counts']
    lines = ['# Security Gate Report', '', f"Status: {rep['status']} · scope: {rep['scope']} · files: {rep['files_scanned']}",
             f"Findings: {c['critical']} critical · {c['high']} high · {c['medium']} medium · {c['low']} low", '',
             '| Severity | Rule | Location | Problem | Fix |', '|---|---|---|---|---|']
    order = {'critical': 0, 'high': 1, 'medium': 2, 'low': 3}
    for f in sorted(rep['findings'], key=lambda f: (order[f['severity']], f['file'])):
        sev = f['severity'] + (' (ALLOWED)' if f['allowed'] else '')
        lines.append(f"| {sev} | {f['rule']} | `{f['file']}:{f['line']}` | {f['title']} | {f['fix']} |")
    lines += ['', '## External scanners', '', '| Tool | Status | Detail |', '|---|---|---|']
    lines += [f"| {e['tool']} | {e['status']} | {e.get('detail', '')} |" for e in rep['external']] or ['| (none run) | - | - |']
    if rep['not_run']:
        lines += ['', f"Not run (coverage gap, not a pass): {', '.join(rep['not_run'])}"]
    return '\n'.join(lines) + '\n'


def main(argv: list[str]) -> int:
    root = Path(argv[argv.index('--root') + 1]).resolve() if '--root' in argv else Path.cwd()
    diff = argv[argv.index('--diff') + 1] if '--diff' in argv else None
    rep = run_gate(root, diff, external='--no-external' not in argv, offline='--offline' in argv)
    if '--out' in argv:
        out = Path(argv[argv.index('--out') + 1])
        out.mkdir(parents=True, exist_ok=True)
        (out / 'security-report.json').write_text(json.dumps(rep, indent=2) + '\n', encoding='utf-8')
        (out / 'security-report.md').write_text(render_md(rep), encoding='utf-8')
    if '--json' in argv:
        print(json.dumps(rep, indent=2))
    else:
        c = rep['counts']
        print(f"{rep['status']}: security gate ({rep['scope']}, {rep['files_scanned']} files) — "
              f"{c['critical']} critical, {c['high']} high, {c['medium']} medium, {c['low']} low")
        for f in rep['findings']:
            if f['severity'] in BLOCKING and not f['allowed']:
                print(f"  BLOCK {f['severity']}: {f['file']}:{f['line']} {f['title']} -> {f['fix']}")
        for e in rep['external']:
            print(f"  external {e['tool']}: {e['status']}")
    return 1 if rep['status'] == 'FAIL' else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
