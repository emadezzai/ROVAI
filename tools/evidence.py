"""Evidence engine: verification artifacts the agent cannot hand-write.

Every artifact is produced by this tool (it runs the command itself), fingerprinted with SHA-256, and
bound to a fingerprint of the source tree it ran against. `verify` detects hand-written, edited, or
stale evidence (code changed after the evidence was captured).

Usage (from a project root; <dir> is emad-project/<NNN-slug>/verification/<NN>-<ac-slug>):
  python3 tools/evidence.py run --dir <dir> [--name run] [--timeout 900] -- <command...>
  python3 tools/evidence.py snapshot --dir <dir> --label before -- <read-only query command>
  python3 tools/evidence.py snapshot --dir <dir> --label after [--expect changed|unchanged] -- <same query>
  python3 tools/evidence.py screenshot --dir <dir> --url <url> [--name screenshot] [--full-page]
  python3 tools/evidence.py screenshot --dir <dir> --cdp 9222 [--match <window url/title>]   # live Electron/Chromium app
  python3 tools/evidence.py attach --dir <dir> <file...>      # files produced by Playwright etc.
  python3 tools/evidence.py verify <feature-folder> [--fresh]
  python3 tools/evidence.py owner-proof <feature-folder>      # draft 04-owner-proof.md from manifests
  python3 tools/evidence.py tree                              # print current source-tree fingerprint

A single command string containing spaces after `--` runs through the shell (pipes, &&, env vars).
"""
from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

PROTOCOL = 'emad-evidence/1'
MANIFEST = 'manifest.json'
IMAGE_EXTS = ('.png', '.jpg', '.jpeg', '.webp')
TREE_SKIP = {'.git', 'node_modules', '.venv', 'venv', '__pycache__', '.next', 'dist', 'build', 'emad-project', 'work', 'coverage', 'target'}


def now() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()


def _git(root: Path, *args: str, env: dict | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(['git', *args], cwd=root, capture_output=True, text=True, timeout=120, env=env)


def project_root(start: Path) -> Path:
    for p in [start, *start.parents]:
        if (p / 'emad-project').is_dir() or (p / '.git').exists():
            return p
    return start


def tree_fingerprint(root: Path) -> dict:
    """Content fingerprint of the working tree (tracked + untracked, .gitignore respected, emad-project/ excluded).

    Survives `git commit` (content unchanged) but changes on any source edit. Falls back to hashing files.
    """
    try:
        if _git(root, 'rev-parse', '--is-inside-work-tree').stdout.strip() == 'true':
            head = _git(root, 'rev-parse', 'HEAD').stdout.strip() or None
            real_index = Path(_git(root, 'rev-parse', '--git-path', 'index').stdout.strip())
            if not real_index.is_absolute():
                real_index = root / real_index
            with tempfile.TemporaryDirectory() as tmp:
                idx = Path(tmp) / 'index'
                if real_index.is_file():
                    shutil.copy2(real_index, idx)
                env = {**os.environ, 'GIT_INDEX_FILE': str(idx)}
                _git(root, 'add', '-A', '--', '.', env=env)
                _git(root, 'rm', '-r', '--cached', '-q', '--ignore-unmatch', '--', 'emad-project', env=env)
                tree = _git(root, 'write-tree', env=env).stdout.strip()
            head_tree = _git(root, 'rev-parse', 'HEAD^{tree}').stdout.strip() if head else ''
            if tree:
                return {'tree': 'git:' + tree, 'head': head, 'dirty': bool(head_tree) and tree != head_tree}
    except (OSError, subprocess.SubprocessError):
        pass
    h = hashlib.sha256()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in TREE_SKIP)
        for f in sorted(filenames):
            p = Path(dirpath) / f
            h.update(p.relative_to(root).as_posix().encode())
            try:
                h.update(sha256(p).encode())
            except OSError:
                pass
    return {'tree': 'fs:' + h.hexdigest(), 'head': None, 'dirty': None}


def load_manifest(d: Path) -> dict:
    p = d / MANIFEST
    if p.is_file():
        return json.loads(p.read_text(encoding='utf-8'))
    return {'protocol': PROTOCOL, 'entries': [], 'files': {}}


def save_manifest(d: Path, m: dict) -> None:
    (d / MANIFEST).write_text(json.dumps(m, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def record(d: Path, entry: dict, produced: list[str]) -> dict:
    m = load_manifest(d)
    hashes = {name: sha256(d / name) for name in produced if (d / name).is_file()}
    entry['files'] = hashes
    m['entries'].append(entry)
    m['files'].update(hashes)
    save_manifest(d, m)
    return m


def snapshot_files(d: Path) -> dict[str, float]:
    return {p.name: p.stat().st_mtime for p in d.iterdir() if p.is_file() and p.name != MANIFEST} if d.is_dir() else {}


def _exec(cmd: list[str], cwd: Path, timeout: int) -> tuple[int, str, float]:
    shell = len(cmd) == 1 and ' ' in cmd[0]
    t0 = time.monotonic()
    try:
        p = subprocess.run(cmd[0] if shell else cmd, cwd=cwd, shell=shell, capture_output=True, text=True, timeout=timeout)
        out, code = (p.stdout or '') + (('\n[stderr]\n' + p.stderr) if p.stderr else ''), p.returncode
    except subprocess.TimeoutExpired as exc:
        out, code = f'{exc.stdout or ""}\n[timeout after {timeout}s]', 124
    except FileNotFoundError as exc:
        out, code = f'[command not found] {exc}', 127
    return code, out, time.monotonic() - t0


def cmd_run(d: Path, cmd: list[str], name: str = 'run', timeout: int = 900) -> int:
    d.mkdir(parents=True, exist_ok=True)
    root = project_root(d.resolve())
    before = snapshot_files(d)
    fp = tree_fingerprint(root)
    started = now()
    code, out, secs = _exec(cmd, root, timeout)
    log = d / f'{name}.log'
    header = (f'$ {" ".join(cmd)}\n# cwd: {root}\n# started: {started}  duration: {secs:.2f}s  exit: {code}\n'
              f'# tree: {fp["tree"]}  head: {fp["head"]}  dirty: {fp["dirty"]}\n')
    separator = '\n' if log.is_file() and log.stat().st_size else ''
    with log.open('a', encoding='utf-8') as fh:
        fh.write(separator + header + out.rstrip() + f'\n# exit: {code}\n')
    after = snapshot_files(d)
    produced = [log.name] + [n for n, t in after.items() if n != log.name and (n not in before or before[n] != t)]
    record(d, {'kind': 'run', 'name': name, 'command': cmd, 'started': started, 'finished': now(), 'exit': code, **fp}, produced)
    print(f'{"PASS" if code == 0 else "FAIL"}: exit {code} in {secs:.1f}s -> {log}' + (f' (+{len(produced) - 1} new files)' if len(produced) > 1 else ''))
    return code


def cmd_snapshot(d: Path, label: str, cmd: list[str], expect: str = 'changed', timeout: int = 300) -> int:
    if label not in ('before', 'after'):
        raise SystemExit('--label must be before or after')
    d.mkdir(parents=True, exist_ok=True)
    root = project_root(d.resolve())
    code, out, _ = _exec(cmd, root, timeout)
    if code != 0:
        print(f'FAIL: snapshot query exited {code}:\n{out[-2000:]}')
        return code
    state = d / f'state-{label}.txt'
    state.write_text(out, encoding='utf-8')
    fp = tree_fingerprint(root)
    produced = [state.name]
    entry = {'kind': 'snapshot', 'label': label, 'command': cmd, 'at': now(), **fp}
    if label == 'after':
        prev = d / 'state-before.txt'
        if not prev.is_file():
            raise SystemExit('run `snapshot --label before` first (before the action under test)')
        before_txt = prev.read_text(encoding='utf-8')
        changed = before_txt != out
        verdict = 'PASS' if changed == (expect == 'changed') else 'FAIL'
        diff = list(difflib.unified_diff(before_txt.splitlines(), out.splitlines(), 'before', 'after', lineterm='', n=1))
        proof = {'protocol': PROTOCOL, 'query': cmd, 'expect': expect, 'changed': changed, 'verdict': verdict,
                 'before': before_txt[-4000:], 'after': out[-4000:], 'diff': diff[:200], 'captured': now()}
        (d / 'db-proof.json').write_text(json.dumps(proof, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        produced.append('db-proof.json')
        entry['verdict'] = verdict
        print(f'{verdict}: state {"changed" if changed else "unchanged"} (expected {expect}) -> {d / "db-proof.json"}')
        for line in diff[2:14]:
            print('   ', line)
    record(d, entry, produced)
    return 0 if label == 'before' or entry.get('verdict') == 'PASS' else 1


def valid_image(path: Path) -> tuple[bool, str]:
    try:
        data = path.read_bytes()[:16]
        size = path.stat().st_size
    except OSError:
        return False, f'missing: {path}'
    if size < 1024:
        return False, f'image too small to be a real screenshot ({size} bytes): {path.name}'
    if data.startswith(b'\x89PNG\r\n\x1a\n') or data.startswith(b'\xff\xd8\xff') or (data[:4] == b'RIFF' and data[8:12] == b'WEBP'):
        return True, 'ok'
    return False, f'not a PNG/JPEG/WEBP image: {path.name}'


def cmd_screenshot(d: Path, url: str | None, name: str = 'screenshot', full_page: bool = False,
                   cdp_port: int | None = None, match: str | None = None) -> int:
    target = d / f'{name}.png'
    if cdp_port:  # live Electron/Chromium app from the dev loop: no packaging, no browser launch
        cmd = [sys.executable, str(Path(__file__).resolve().parent / 'cdp.py'), 'screenshot', '--port', str(cdp_port),
               '--out', str(target.resolve())] + (['--match', match] if match else []) + (['--full-page'] if full_page else [])
        code = cmd_run(d, cmd, name=f'{name}-capture', timeout=60)
        if code == 0:
            ok, detail = valid_image(target)
            if not ok:
                print(f'FAIL: {detail}')
                return 1
            print(f'Inspect it now (open the image) before claiming the UI is correct: {target}')
        return code
    if not url:
        raise SystemExit('screenshot needs --url <url> or --cdp <port>')
    if shutil.which('npx'):
        base = ['npx', '--yes', 'playwright', 'screenshot']
    elif shutil.which('playwright'):
        base = ['playwright', 'screenshot']
    else:
        print('BLOCKED: no Playwright CLI (install Node + `npx playwright install chromium`, or `pip install playwright && playwright install chromium`)')
        return 2
    cmd = base + (['--full-page'] if full_page else []) + ['--wait-for-timeout', '1500', url, str(target.resolve())]
    code = cmd_run(d, cmd, name=f'{name}-capture', timeout=180)
    if code == 0:
        ok, detail = valid_image(target)
        if not ok:
            print(f'FAIL: {detail}')
            return 1
        print(f'Inspect it now (open the image) before claiming the UI is correct: {target}')
    return code


def cmd_attach(d: Path, paths: list[str]) -> int:
    d.mkdir(parents=True, exist_ok=True)
    root = project_root(d.resolve())
    names = []
    for raw in paths:
        src = Path(raw).resolve()
        if not src.is_file():
            print(f'FAIL: {raw} does not exist')
            return 1
        dst = d / src.name
        if src != dst.resolve():
            shutil.copy2(src, dst)
        if dst.suffix.lower() in IMAGE_EXTS:
            ok, detail = valid_image(dst)
            if not ok:
                print(f'FAIL: {detail}')
                return 1
        names.append(dst.name)
    record(d, {'kind': 'attach', 'sources': paths, 'at': now(), **tree_fingerprint(root)}, names)
    print(f'attached {len(names)} file(s) to {d / MANIFEST}')
    return 0


def verify_dir(d: Path, current_tree: str | None = None) -> list[str]:
    """Integrity (+ optional freshness) of one evidence folder."""
    issues = []
    mp = d / MANIFEST
    if not mp.is_file():
        return [f'{d.name}: no {MANIFEST} — evidence was not produced by tools/evidence.py']
    try:
        m = json.loads(mp.read_text(encoding='utf-8'))
    except json.JSONDecodeError as exc:
        return [f'{d.name}: {MANIFEST} is not valid JSON ({exc})']
    if m.get('protocol') != PROTOCOL or not m.get('entries'):
        return [f'{d.name}: {MANIFEST} has no recorded entries']
    for name, digest in m.get('files', {}).items():
        p = d / name
        if not p.is_file():
            issues.append(f'{d.name}/{name}: listed in manifest but missing')
        elif sha256(p) != digest:
            issues.append(f'{d.name}/{name}: content changed after capture (hand-edited evidence)')
    proof = d / 'db-proof.json'
    if proof.is_file():
        try:
            data = json.loads(proof.read_text(encoding='utf-8'))
            if data.get('verdict') != 'PASS':
                issues.append(f'{d.name}/db-proof.json: verdict {data.get("verdict")} (expected {data.get("expect")}, changed={data.get("changed")})')
        except json.JSONDecodeError:
            issues.append(f'{d.name}/db-proof.json: invalid JSON')
    if current_tree:
        last = [e for e in m['entries'] if e.get('kind') in ('run', 'snapshot')]
        if last and last[-1].get('tree') != current_tree:
            issues.append(f'{d.name}: STALE — source changed after this evidence was captured; re-run it')
    return issues


def file_in_manifest(folder: Path, rel: str) -> str | None:
    """Return an issue string when an evidence path is not tool-produced, else None."""
    p = folder / rel
    if not rel.startswith('verification/'):
        return None
    d, name = p.parent, p.name
    if name == MANIFEST:
        return None
    mp = d / MANIFEST
    if not mp.is_file():
        return f'{rel}: not produced by tools/evidence.py (no {MANIFEST} in {d.name}/)'
    try:
        files = json.loads(mp.read_text(encoding='utf-8')).get('files', {})
    except json.JSONDecodeError:
        return f'{rel}: {MANIFEST} invalid JSON'
    if name not in files:
        return f'{rel}: not recorded in {d.name}/{MANIFEST} (hand-written evidence)'
    if p.is_file() and sha256(p) != files[name]:
        return f'{rel}: edited after capture (hash mismatch)'
    return None


def verify_feature(folder: Path, fresh: bool = False) -> list[str]:
    vroot = folder / 'verification'
    if not vroot.is_dir():
        return [f'{folder.name}: no verification/ folder']
    tree = tree_fingerprint(project_root(folder.resolve()))['tree'] if fresh else None
    issues = []
    for d in sorted(p for p in vroot.iterdir() if p.is_dir()):
        issues += verify_dir(d, tree)
    return issues


OWNER_SECTIONS = ('## What you asked for', '## What changed', '## See it yourself', '## The proof', '## How to check it yourself',
                  '## Security', '## Not verified / risks')


def cmd_owner_proof(folder: Path) -> int:
    target = folder / '04-owner-proof.md'
    if target.exists():
        print(f'exists: {target} (edit it; never regenerate over human-reviewed text)')
        return 0
    rows, shots, proofs = [], [], []
    vroot = folder / 'verification'
    for d in sorted(p for p in vroot.iterdir() if p.is_dir()) if vroot.is_dir() else []:
        m = load_manifest(d)
        for e in m['entries']:
            if e['kind'] == 'run':
                rows.append(f"| `{' '.join(e['command'])[:90]}` | {'✅ passed' if e['exit'] == 0 else '❌ failed'} (exit {e['exit']}) | verification/{d.name}/{e['name']}.log |")
        shots += [f'verification/{d.name}/{n}' for n in m['files'] if n.lower().endswith(IMAGE_EXTS)]
        if (d / 'db-proof.json').is_file():
            data = json.loads((d / 'db-proof.json').read_text(encoding='utf-8'))
            proofs.append((d.name, data))
    lines = [f'# {folder.name} — Proof for the owner', '', 'Status: DRAFT', '',
             '## What you asked for', '', '<one or two plain sentences, no jargon>', '',
             '## What changed', '', '<plain-English list of visible behavior changes; no file names unless asked>', '',
             '## See it yourself', '']
    lines += [f'![screen](./{s})' for s in shots] or ['No screenshot (no screen changed) — say why in one sentence.']
    lines += ['', '## The proof', '', '### Records before and after', '']
    for name, data in proofs:
        lines += [f'**{name}** — expected `{data["expect"]}`, result **{data["verdict"]}**', '', '```diff', *data['diff'][:40], '```', '']
    if not proofs:
        lines += ['No database record was expected to change.', '']
    lines += ['### Checks that ran', '', '| Check | Result | Log |', '|---|---|---|', *rows, '',
              '## How to check it yourself', '', '1. <exact click path or URL a non-developer can follow>', '',
              '## Security', '', '<security gate status line from security-report.md>', '',
              '## Not verified / risks', '', '<honest list, or "None">', '']
    target.write_text('\n'.join(lines), encoding='utf-8')
    print(f'drafted {target} — replace every <...> line in plain English, then set Status: READY')
    return 0


def check_owner_proof(folder: Path) -> list[str]:
    p = folder / '04-owner-proof.md'
    if not p.is_file():
        return [f'{folder.name}: 04-owner-proof.md missing (python3 tools/evidence.py owner-proof {folder})']
    text = p.read_text(encoding='utf-8')
    issues = [f'{folder.name}/04-owner-proof.md: missing section {s}' for s in OWNER_SECTIONS if s not in text]
    if re.search(r'<[a-z][^>\n]{3,}>', text):
        issues.append(f'{folder.name}/04-owner-proof.md: unfilled <placeholder> text')
    if 'Status: READY' not in text:
        issues.append(f'{folder.name}/04-owner-proof.md: Status is not READY')
    for rel in re.findall(r'\]\(\./?(verification/[^)\s]+)\)', text):
        if not (folder / rel).is_file():
            issues.append(f'{folder.name}/04-owner-proof.md: linked file missing: {rel}')
    return issues


def _split(argv: list[str]) -> tuple[list[str], list[str]]:
    if '--' in argv:
        i = argv.index('--')
        return argv[:i], argv[i + 1:]
    return argv, []


def _opt(args: list[str], flag: str, default=None):
    return args[args.index(flag) + 1] if flag in args else default


def main(argv: list[str]) -> int:
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 0
    sub, rest = argv[0], argv[1:]
    args, cmd = _split(rest)
    if sub == 'tree':
        print(json.dumps(tree_fingerprint(Path.cwd())))
        return 0
    if sub in ('verify', 'owner-proof'):
        folder = Path(next(a for a in args if not a.startswith('--')))
        if sub == 'owner-proof':
            return cmd_owner_proof(folder)
        issues = verify_feature(folder, fresh='--fresh' in args)
        for i in issues:
            print('FAIL:', i)
        if not issues:
            print(f'PASS: evidence in {folder} is tool-produced, unmodified' + (' and fresh' if '--fresh' in args else ''))
        return 1 if issues else 0
    d = Path(_opt(args, '--dir') or '')
    if not str(d) or str(d) == '.':
        raise SystemExit('--dir <emad-project/NNN-slug/verification/NN-ac-slug> is required')
    if sub == 'run':
        if not cmd:
            raise SystemExit('usage: run --dir D -- <command>')
        return cmd_run(d, cmd, _opt(args, '--name', 'run'), int(_opt(args, '--timeout', 900)))
    if sub == 'snapshot':
        if not cmd:
            raise SystemExit('usage: snapshot --dir D --label before|after -- <read-only query>')
        return cmd_snapshot(d, _opt(args, '--label', ''), cmd, _opt(args, '--expect', 'changed'))
    if sub == 'screenshot':
        return cmd_screenshot(d, _opt(args, '--url'), _opt(args, '--name', 'screenshot'), '--full-page' in args,
                              int(_opt(args, '--cdp')) if _opt(args, '--cdp') else None, _opt(args, '--match'))
    if sub == 'attach':
        files = [a for i, a in enumerate(args) if not a.startswith('--') and (i == 0 or args[i - 1] != '--dir')]
        return cmd_attach(d, files)
    raise SystemExit(f'unknown subcommand {sub!r}\n{__doc__}')


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
