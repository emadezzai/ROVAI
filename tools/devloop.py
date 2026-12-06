"""Live dev loop: keep the app running in dev/watch mode and verify against it, never against a packaged build.

Electron, web, mobile and server apps all have a hot-reload dev mode. Rebuilding a DMG/installer after every
change is slow and is never needed for verification. This tool starts the project's dev command once in the
background, waits until it is ready, and keeps it running across edits. UI changes hot-reload. Main/server
process changes use `restart`, which restarts the dev process only and never packages the app.

Usage (from a project root):
  python3 tools/devloop.py detect [--write] [--force]   # propose emad-project/devloop.json from the repo
  python3 tools/devloop.py start | status | stop | restart
  python3 tools/devloop.py logs [-n 80]
  python3 tools/devloop.py url                          # print the ready URL or cdp:<port> for scripts

Screenshots and state readback against the running app:
  python3 tools/evidence.py screenshot --dir <d> --cdp <port>     (Electron / Chromium apps)
  python3 tools/evidence.py screenshot --dir <d> --url <url>      (web apps)
  python3 tools/evidence.py run --dir <d> -- "python3 tools/cdp.py eval '<js>' --port <port>"
"""
from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
import cdp  # noqa: E402

DEFAULT_CDP = 9222
URL_RE = re.compile(r'https?://(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d+[^\s\'"]*')
ELECTRON_SNIPPET = (
    "// dev-only: lets the Emad workflow screenshot/inspect the live app (never active in packaged builds)\n"
    "if (!app.isPackaged && process.env.EMAD_CDP_PORT) {\n"
    "  app.commandLine.appendSwitch('remote-debugging-port', process.env.EMAD_CDP_PORT)\n"
    "}"
)


def paths(root: Path) -> dict[str, Path]:
    d = root / 'emad-project' / '.devloop'
    return {'config': root / 'emad-project' / 'devloop.json', 'dir': d, 'state': d / 'state.json', 'log': d / 'dev.log'}


def _read(p: Path) -> str:
    try:
        return p.read_text(encoding='utf-8', errors='ignore')
    except OSError:
        return ''


def pkg_runner(root: Path) -> str:
    for lock, pm in (('pnpm-lock.yaml', 'pnpm'), ('yarn.lock', 'yarn'), ('bun.lockb', 'bun'), ('bun.lock', 'bun')):
        if (root / lock).is_file():
            return pm
    return 'npm'


def _pick_script(scripts: dict[str, str], names: tuple[str, ...]) -> str | None:
    for n in names:
        v = scripts.get(n, '')
        if v and not re.search(r'\bpreview\b|\bbuild\b(?!-workspace|:packages|-packages)|electron-builder|\bpackage\b|\bmake\b|dist', v.split('&&')[-1]):
            return n
    return None


def main_entry_has_cdp_switch(root: Path) -> str | None:
    """Return the env var the app already reads for remote-debugging-port, if any."""
    for base in ('src/main', 'electron', 'main', 'src', 'app'):
        d = root / base
        if not d.is_dir():
            continue
        for p in list(d.rglob('*.ts'))[:3000] + list(d.rglob('*.js'))[:3000]:
            if '.test.' in p.name or 'node_modules' in p.parts:
                continue
            t = _read(p)
            if 'appendSwitch' in t and 'remote-debugging-port' in t:
                m = re.search(r"remote-debugging-port['\"]\s*,\s*(?:String\()?process\.env\.(\w+)", t)
                return m.group(1) if m else 'hardcoded'
    return None


def detect(root: Path) -> dict:
    pkg = {}
    if (root / 'package.json').is_file():
        try:
            pkg = json.loads(_read(root / 'package.json'))
        except json.JSONDecodeError:
            pkg = {}
    deps = {**pkg.get('dependencies', {}), **pkg.get('devDependencies', {})}
    scripts = pkg.get('scripts', {})
    pm = pkg_runner(root)
    run = (lambda s: f'{pm} run {s}') if pm != 'npm' else (lambda s: f'npm run {s}')
    notes: list[str] = []
    cfg: dict = {'kind': 'generic', 'command': None, 'cwd': '.', 'env': {}, 'ready': {'type': 'log-url'}, 'cdp_port': None,
                 'startup_timeout': 240, 'reload': {}, 'never_for_verification': ['packaging (dmg/exe/AppImage)', 'installer builds', 'copying the app bundle']}
    if 'electron' in deps:
        s = _pick_script(scripts, ('dev', 'electron:dev', 'dev:electron', 'start:dev', 'start'))
        tool = 'electron-vite' if 'electron-vite' in deps else 'electron-forge' if '@electron-forge/cli' in deps else 'electron'
        cfg.update(kind='electron', command=run(s) if s else ('npx electron-vite dev' if tool == 'electron-vite' else
                                                              'npx electron-forge start' if tool == 'electron-forge' else 'npx electronmon .'),
                   cdp_port=DEFAULT_CDP, ready={'type': 'cdp', 'port': DEFAULT_CDP})
        cfg['env'] = {'EMAD_CDP_PORT': str(DEFAULT_CDP)}
        existing = main_entry_has_cdp_switch(root)
        if existing and existing != 'hardcoded':
            cfg['env'] = {existing: str(DEFAULT_CDP)}
            notes.append(f'app already enables remote debugging from ${existing}')
        elif existing == 'hardcoded':
            notes.append('app hard-codes a remote-debugging-port; set cdp_port to that value')
        else:
            notes.append('ONE-TIME OWNER-APPROVED CHANGE: add this to the Electron main entry (before app ready) so the live app can be '
                         'screenshotted/inspected; it is inert in packaged builds:\n' + ELECTRON_SNIPPET)
        cfg['reload'] = {
            'renderer': 'hot module reload (no restart)' if tool in ('electron-vite', 'electron-forge') else 'reload window',
            'main/preload': 'electron-vite rebuilds main/preload and restarts Electron when run with --watch; otherwise `devloop restart`'
                            if tool == 'electron-vite' else '`python3 tools/devloop.py restart` (seconds, no packaging)',
        }
        cfg['electron_tool'] = tool
    elif 'expo' in deps or 'react-native' in deps:
        s = _pick_script(scripts, ('start', 'dev', 'ios', 'android'))
        cfg.update(kind='mobile', command=run(s) if s else 'npx expo start', ready={'type': 'http', 'url': 'http://127.0.0.1:8081'},
                   reload={'js': 'Fast Refresh', 'native': 'rebuild dev client only when native modules change'})
        notes.append('screenshots: xcrun simctl io booted screenshot <file> / adb exec-out screencap -p > <file>, then evidence.py attach')
    elif scripts and _pick_script(scripts, ('dev', 'start:dev', 'develop', 'serve')):
        s = _pick_script(scripts, ('dev', 'start:dev', 'develop', 'serve'))
        default = 3000 if ('next' in deps or 'nuxt' in deps or '@remix-run/dev' in deps) else 4321 if 'astro' in deps else 5173 if 'vite' in deps else None
        cfg.update(kind='web', command=run(s), ready={'type': 'log-url', 'fallback_url': f'http://127.0.0.1:{default}' if default else None},
                   reload={'ui': 'hot module reload', 'server code': 'framework auto-restart'})
    elif (root / 'manage.py').is_file():
        cfg.update(kind='django', command='python manage.py runserver 127.0.0.1:8000', ready={'type': 'http', 'url': 'http://127.0.0.1:8000'},
                   reload={'python': 'runserver auto-reload', 'templates': 'on refresh'})
    elif any((root / f).is_file() for f in ('odoo.conf', 'odoo-bin')) or re.search(r'image:\s*["\']?odoo', _read(root / 'docker-compose.yml') + _read(root / 'compose.yml')):
        dockerized = bool(re.search(r'odoo', _read(root / 'docker-compose.yml') + _read(root / 'compose.yml')))
        cfg.update(kind='odoo', command='docker compose up' if dockerized else 'odoo-bin -c odoo.conf --dev=reload,qweb,xml',
                   ready={'type': 'http', 'url': 'http://127.0.0.1:8069/web/login'},
                   reload={'python/xml/qweb': '--dev=reload,qweb,xml (needs the watchdog package)', 'model fields / data files': 'restart with -u <module>'})
        if dockerized:
            notes.append('add `--dev=reload,qweb,xml` to the odoo service command in compose (dev only) so edits reload without restarts')
    elif (root / 'bin' / 'dev').is_file() or (root / 'config' / 'routes.rb').is_file():
        cfg.update(kind='rails', command='bin/dev' if (root / 'bin' / 'dev').is_file() else 'bin/rails server',
                   ready={'type': 'http', 'url': 'http://127.0.0.1:3000'}, reload={'ruby/views': 'auto-reload in development'})
    elif (root / 'go.mod').is_file():
        cfg.update(kind='go', command='air' if (root / '.air.toml').is_file() else 'go run .', ready={'type': 'log-url'},
                   reload={'go': 'air rebuilds on save' if (root / '.air.toml').is_file() else '`devloop restart` after edits (install air for auto)'})
    elif re.search(r'fastapi|uvicorn', _read(root / 'pyproject.toml') + _read(root / 'requirements.txt'), re.I):
        app = next((p for p in ('app/main.py', 'main.py', 'src/main.py', 'app.py') if (root / p).is_file()), 'main.py')
        cfg.update(kind='python-api', command=f'uvicorn {app[:-3].replace("/", ".")}:app --reload --port 8000',
                   ready={'type': 'http', 'url': 'http://127.0.0.1:8000/docs'}, reload={'python': 'uvicorn --reload'})
    if not cfg['command']:
        notes.append('no dev command detected: set "command" in emad-project/devloop.json by hand')
    cfg['notes'] = notes
    return cfg


def load(root: Path) -> dict:
    p = paths(root)['config']
    if not p.is_file():
        raise SystemExit('emad-project/devloop.json missing: run `python3 tools/devloop.py detect --write` (emad-setup does this)')
    return json.loads(p.read_text(encoding='utf-8'))


def state(root: Path) -> dict:
    p = paths(root)['state']
    try:
        return json.loads(p.read_text(encoding='utf-8')) if p.is_file() else {}
    except json.JSONDecodeError:
        return {}


def alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def discovered_url(root: Path) -> str | None:
    urls = URL_RE.findall(_read(paths(root)['log'])[-200_000:])
    return urls[-1].rstrip('/.,)') if urls else None


def http_ok(url: str) -> bool:
    try:
        with urllib.request.urlopen(url.replace('0.0.0.0', '127.0.0.1'), timeout=3) as r:
            return r.status < 500
    except Exception as exc:  # urllib raises many types; an HTTP 4xx still proves the server is up
        return bool(getattr(exc, 'code', 0)) and exc.code < 500


def ready(root: Path, cfg: dict) -> tuple[bool, str]:
    r = cfg.get('ready', {})
    if r.get('type') == 'cdp':
        port = int(r.get('port', cfg.get('cdp_port') or DEFAULT_CDP))
        return (True, f'cdp:{port}') if cdp.reachable(port) else (False, f'waiting for CDP on {port}')
    url = r.get('url') or discovered_url(root) or r.get('fallback_url')
    if not url:
        return False, 'waiting for a URL in the dev log'
    return (True, url) if http_ok(url) else (False, f'waiting for {url}')


def ensure_gitignore(root: Path) -> None:
    gi = root / '.gitignore'
    line = 'emad-project/.devloop/'
    text = _read(gi)
    if line not in text.splitlines():
        with gi.open('a', encoding='utf-8') as fh:
            fh.write(('' if not text or text.endswith('\n') else '\n') + line + '\n')


def cmd_start(root: Path) -> int:
    cfg = load(root)
    st = state(root)
    if alive(st.get('pid')):
        ok, where = ready(root, cfg)
        print(f"{'READY' if ok else 'STARTING'}: dev loop already running (pid {st['pid']}) {where}")
        return 0
    if not cfg.get('command'):
        raise SystemExit('devloop.json has no command')
    p = paths(root)
    p['dir'].mkdir(parents=True, exist_ok=True)
    ensure_gitignore(root)
    log = p['log'].open('w', encoding='utf-8')
    env = {**os.environ, **{k: str(v) for k, v in cfg.get('env', {}).items()}}
    env.pop('ELECTRON_RUN_AS_NODE', None)  # inherited from Electron-hosted terminals, breaks `electron`
    proc = subprocess.Popen(cfg['command'], shell=True, cwd=root / cfg.get('cwd', '.'), stdout=log, stderr=subprocess.STDOUT,
                            stdin=subprocess.DEVNULL, env=env, start_new_session=True)
    log.close()  # the child keeps its own handle
    p['state'].write_text(json.dumps({'pid': proc.pid, 'command': cfg['command'], 'started': time.strftime('%Y-%m-%dT%H:%M:%S')}) + '\n',
                          encoding='utf-8')
    deadline = time.time() + int(cfg.get('startup_timeout', 240))
    where = ''
    while time.time() < deadline:
        if proc.poll() is not None:
            print(f'FAIL: dev command exited with {proc.returncode}. Last log lines:\n' + tail(root, 40))
            return 1
        ok, where = ready(root, cfg)
        if ok:
            print(f'READY: {where} (pid {proc.pid}). Leave it running; edits hot-reload. Use `restart` only for main/server-process changes.')
            return 0
        time.sleep(2)
    if cfg.get('kind') == 'electron':
        print('RUNNING_NO_CDP: the app runs but the live window cannot be inspected yet. ' + ' '.join(cfg.get('notes', [])[:1]))
        return 3
    print(f'TIMEOUT: {where}. Last log lines:\n' + tail(root, 30))
    return 1


def cmd_stop(root: Path) -> int:
    st = state(root)
    pid = st.get('pid')
    if not alive(pid):
        print('not running')
        paths(root)['state'].unlink(missing_ok=True)
        return 0
    for sig, wait in ((signal.SIGTERM, 8), (signal.SIGKILL, 2)):
        try:
            os.killpg(pid, sig)
        except OSError:
            break
        t0 = time.time()
        while time.time() - t0 < wait and alive(pid):
            time.sleep(0.2)
        if not alive(pid):
            break
    paths(root)['state'].unlink(missing_ok=True)
    print(f'stopped dev loop (pid {pid})')
    return 0


def tail(root: Path, n: int = 80) -> str:
    return '\n'.join(_read(paths(root)['log']).splitlines()[-n:])


def cmd_status(root: Path) -> dict:
    cfg = load(root)
    st = state(root)
    running = alive(st.get('pid'))
    ok, where = ready(root, cfg) if running else (False, 'stopped')
    return {'running': running, 'ready': ok, 'where': where, 'pid': st.get('pid'), 'kind': cfg.get('kind'), 'command': cfg.get('command')}


def main(argv: list[str]) -> int:
    root = Path.cwd()
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 0
    sub = argv[0]
    if sub == 'detect':
        cfg = detect(root)
        p = paths(root)['config']
        if '--write' in argv:
            if p.is_file() and '--force' not in argv:
                print(f'{p} exists (owner-editable); use --force to replace')
            else:
                p.parent.mkdir(exist_ok=True)
                p.write_text(json.dumps(cfg, indent=2) + '\n', encoding='utf-8')
                print(f'wrote {p}')
        print(json.dumps(cfg, indent=2))
        return 0
    if sub == 'start':
        return cmd_start(root)
    if sub == 'stop':
        return cmd_stop(root)
    if sub == 'restart':
        cmd_stop(root)
        return cmd_start(root)
    if sub == 'status':
        s = cmd_status(root)
        print(json.dumps(s, indent=2))
        return 0 if s['ready'] else 1
    if sub == 'logs':
        print(tail(root, int(argv[argv.index('-n') + 1]) if '-n' in argv else 80))
        return 0
    if sub == 'url':
        s = cmd_status(root)
        print(s['where'] if s['ready'] else '')
        return 0 if s['ready'] else 1
    raise SystemExit(f'unknown subcommand {sub!r}')


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
