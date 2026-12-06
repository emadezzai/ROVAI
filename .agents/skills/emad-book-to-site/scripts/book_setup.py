#!/usr/bin/env python3
"""Setup gate: make sure every tool this skill needs for a source is installed, and install what is missing.

Run it first, every time, before extracting anything:

  python3 SK/scripts/book_setup.py --source "<file | folder | URL>"     # detect the source type, install what it needs
  python3 SK/scripts/book_setup.py --for language video                 # or name the types
  python3 SK/scripts/book_setup.py --for all --check                    # report only, install nothing

What each source type needs (installed with the same Python that runs the scripts):
  book (PDF), course, language   PyMuPDF                      python package
  video, playlist, course        ffmpeg + ffprobe, yt-dlp      command line tools (yt-dlp also as a Python package)
  video, playlist                youtube-transcript-api        python package, transcript fallback
  --scanned                      ocrmypdf                      scanned PDF without a text layer
  --whisper                      whisper.cpp (whisper-cli)     local video without any subtitles
  article, docs, epub            nothing beyond Python 3.10+
Serving the library: Docker is checked and reported, never installed (book_library.py serve works without it).

Python packages: `pip install --user` (or plain `pip install` inside a virtualenv); on a Python that refuses
(PEP 668, e.g. Homebrew) it retries with --break-system-packages into the user folder only. Command line tools:
Homebrew on macOS, apt-get (sudo -n) or pip on Linux, winget/pip on Windows. Anything that cannot be installed is
printed with the exact command, and the exit code is 1 so the agent stops and tells the user.
PyMuPDF has no prebuilt wheel for every new Python: pip may compile it, which takes several minutes.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent

PY = {'pymupdf': ('pymupdf', 'pymupdf'), 'youtube-transcript-api': ('youtube_transcript_api', 'youtube-transcript-api'),
      'yt-dlp-py': ('yt_dlp', 'yt-dlp')}
CLI = {
    'ffmpeg': {'bins': ['ffmpeg', 'ffprobe'], 'brew': 'ffmpeg', 'apt': 'ffmpeg', 'winget': 'Gyan.FFmpeg'},
    'yt-dlp': {'bins': ['yt-dlp'], 'brew': 'yt-dlp', 'apt': 'yt-dlp', 'winget': 'yt-dlp.yt-dlp', 'pip': 'yt-dlp'},
    'ocrmypdf': {'bins': ['ocrmypdf'], 'brew': 'ocrmypdf', 'apt': 'ocrmypdf', 'pip': 'ocrmypdf'},
    'whisper.cpp': {'bins': ['whisper-cli', 'whisper-cpp'], 'any': True, 'brew': 'whisper-cpp'},
}
NEEDS = {
    'book': ['pymupdf'], 'epub': [], 'article': [], 'docs': [],
    'video': ['ffmpeg', 'yt-dlp', 'youtube-transcript-api'], 'playlist': ['ffmpeg', 'yt-dlp', 'youtube-transcript-api'],
    'course': ['pymupdf', 'ffmpeg'], 'language': ['pymupdf'],
}
OPTIONAL = {'youtube-transcript-api'}  # a fallback: missing it is a warning, not a stop


def detect(source: str) -> list[str]:
    s = source.strip()
    if re.match(r'^https?://', s, re.I):
        if re.search(r'[?&]list=|/playlist', s):
            return ['playlist']
        if re.search(r'youtube\.com|youtu\.be|vimeo\.com', s, re.I):
            return ['video']
        return ['article', 'docs']
    p = Path(s).expanduser()
    if p.is_dir():
        sys.path.insert(0, str(SCRIPTS))
        import lang_course
        if lang_course.find_levels(p):
            return ['language']
        return ['course']
    ext = p.suffix.lower()
    if ext == '.pdf':
        return ['book']
    if ext == '.epub':
        return ['epub']
    if ext in ('.mp4', '.mkv', '.mov', '.webm', '.m4v', '.avi', '.mp3', '.m4a'):
        return ['video']
    return ['article']


def in_venv() -> bool:
    return sys.prefix != getattr(sys, 'base_prefix', sys.prefix)


def has_py(module: str) -> bool:
    """Checked in a fresh interpreter, so a package installed a moment ago (user site) is seen."""
    r = subprocess.run([sys.executable, '-c', f'import importlib.util,sys; sys.exit(0 if importlib.util.find_spec({module!r}) else 1)'],
                       capture_output=True)
    return r.returncode == 0


def has_cli(name: str) -> bool:
    spec = CLI[name]
    found = [shutil.which(b) for b in spec['bins']]
    return any(found) if spec.get('any') else all(found)


def run(cmd: list[str], timeout: int = 3600) -> tuple[bool, str]:
    print('  $ ' + ' '.join(cmd), flush=True)
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as e:
        return False, str(e)
    return r.returncode == 0, (r.stdout + r.stderr)[-1500:]


def pip_install(package: str) -> tuple[bool, str]:
    base = [sys.executable, '-m', 'pip', 'install', '--upgrade', package]
    if not in_venv():
        base.insert(4, '--user')
    ok, out = run(base)
    if not ok and ('externally-managed' in out or 'break-system-packages' in out):
        ok, out = run(base[:4] + ['--break-system-packages'] + base[4:])
    if not ok and 'No module named pip' in out:
        ok, out = run([sys.executable, '-m', 'ensurepip', '--user'])
        if ok:
            ok, out = run(base)
    return ok, out


def install_cli(name: str) -> tuple[bool, str]:
    spec = CLI[name]
    system = platform.system()
    if system == 'Darwin' and shutil.which('brew') and spec.get('brew'):
        ok, out = run(['brew', 'install', spec['brew']])
        if ok:
            return ok, out
    if system == 'Linux' and shutil.which('apt-get') and spec.get('apt'):
        prefix = [] if getattr(os, 'geteuid', lambda: 1)() == 0 else ['sudo', '-n']
        ok, out = run(prefix + ['apt-get', 'install', '-y', spec['apt']])
        if ok:
            return ok, out
    if system == 'Windows' and shutil.which('winget') and spec.get('winget'):
        ok, out = run(['winget', 'install', '-e', '--id', spec['winget'], '--accept-source-agreements', '--accept-package-agreements'])
        if ok:
            return ok, out
    if spec.get('pip'):
        ok, out = pip_install(spec['pip'])
        if ok:
            user_bin = Path(subprocess.run([sys.executable, '-c', 'import site; print(site.USER_BASE)'], capture_output=True, text=True).stdout.strip()) / 'bin'
            if not has_cli(name) and (user_bin / spec['bins'][0]).exists():
                return False, f'installed into {user_bin}, which is not on PATH: add it (export PATH="{user_bin}:$PATH")'
            return ok, out
    return False, 'no installer available on this machine'


def manual_hint(name: str) -> str:
    user = '' if in_venv() else '--user '
    spec = CLI.get(name)
    if spec is None:
        return f'{sys.executable} -m pip install {user}{PY[name][1]}'
    hints = []
    if spec.get('brew'):
        hints.append(f'brew install {spec["brew"]}')
    if spec.get('apt'):
        hints.append(f'sudo apt-get install -y {spec["apt"]}')
    if spec.get('winget'):
        hints.append(f'winget install -e --id {spec["winget"]}')
    if spec.get('pip'):
        hints.append(f'{sys.executable} -m pip install {user}{spec["pip"]}')
    return ' | '.join(hints)


def present(name: str) -> bool:
    return has_py(PY[name][0]) if name in PY else has_cli(name)


def main() -> int:
    ap = argparse.ArgumentParser(description='Check and install the tools this skill needs for a source.')
    ap.add_argument('--source', help='file, folder or URL to detect the type from')
    ap.add_argument('--for', dest='kinds', nargs='+', default=[], help=f'source types: {", ".join(NEEDS)}, all')
    ap.add_argument('--scanned', action='store_true', help='also ocrmypdf (scanned PDF)')
    ap.add_argument('--whisper', action='store_true', help='also whisper.cpp (local video without subtitles)')
    ap.add_argument('--check', action='store_true', help='report only, install nothing')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    kinds = list(args.kinds)
    if args.source:
        kinds += detect(args.source)
    if not kinds or 'all' in kinds:
        kinds = list(NEEDS)
    unknown = [k for k in kinds if k not in NEEDS]
    if unknown:
        sys.exit(f'unknown source type(s) {unknown}; use {", ".join(NEEDS)} or all')
    need: list[str] = []
    for k in kinds:
        need += [n for n in NEEDS[k] if n not in need]
    if args.scanned:
        need.append('ocrmypdf')
    if args.whisper:
        need.append('whisper.cpp')

    report = {'python': sys.executable, 'version': platform.python_version(), 'types': kinds, 'tools': {}, 'docker': bool(shutil.which('docker'))}
    if sys.version_info < (3, 10):
        report['tools']['python>=3.10'] = {'ok': False, 'hint': 'install Python 3.10 or newer and run the scripts with it'}
    for name in need:
        if present(name):
            report['tools'][name] = {'ok': True, 'installed_now': False}
            continue
        if args.check:
            report['tools'][name] = {'ok': False, 'hint': manual_hint(name)}
            continue
        if name == 'pymupdf':
            print('Installing PyMuPDF (may compile for several minutes when no wheel exists for this Python)...', flush=True)
        else:
            print(f'Installing {name}...', flush=True)
        ok, out = pip_install(PY[name][1]) if name in PY else install_cli(name)
        ok = ok and present(name)
        report['tools'][name] = {'ok': ok, 'installed_now': ok, **({} if ok else {'hint': manual_hint(name), 'error': out.strip()[-400:]})}

    blocking = [n for n, r in report['tools'].items() if not r['ok'] and n not in OPTIONAL]
    report['ok'] = not blocking
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f'Python {report["version"]} ({report["python"]}); source types: {", ".join(kinds)}')
        for n, r in report['tools'].items():
            state = 'ok (installed now)' if r.get('installed_now') else 'ok' if r['ok'] else ('MISSING (optional)' if n in OPTIONAL else 'MISSING')
            print(f'  {n:<24} {state}' + (f'\n      install: {r["hint"]}' if not r['ok'] else '') + (f'\n      error: {r["error"]}' if r.get('error') else ''))
        print(f'  {"docker":<24} {"ok" if report["docker"] else "not found: serve with book_library.py serve, or install Docker Desktop"}')
        print('READY' if report['ok'] else f'NOT READY: {", ".join(blocking)} missing. Tell the user the install command above; do not extract yet.')
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
