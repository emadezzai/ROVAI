"""Verify or re-fetch the pristine pstack vendored copy.

The pinned revision lives in tools/pstack_catalog.py (PSTACK_COMMIT). Binary images
(.png/.jpg) are excluded and listed under excluded_binary in the manifest.

Usage:
  python3 tools/sync_pstack.py             verify the vendored copy against MANIFEST.json
  python3 tools/sync_pstack.py --fetch     re-download at the pinned commit and rebuild the manifest
  python3 tools/sync_pstack.py --fetch --commit <sha>
"""
from pathlib import Path
import hashlib, json, sys, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor

import pstack_catalog as PC

root = Path(__file__).resolve().parents[1]
vend = root / 'vendor/pstack'
API = 'https://api.github.com/repos/' + PC.PSTACK_REPO + '/git/trees/'


def git_blob_sha(data: bytes) -> str:
    return hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()


def fetch_tree(commit):
    url = API + commit + '?recursive=1'
    with urllib.request.urlopen(url, timeout=60) as r:
        tree = json.load(r)
    if tree.get('truncated'):
        raise SystemExit('GitHub returned a truncated tree; fetch needs chunking')
    return [i for i in tree['tree'] if i['path'].startswith(PC.PSTACK_PATH + '/') and i['type'] == 'blob']


def download(items, commit):
    def get(i):
        rel = i['path'][len(PC.PSTACK_PATH) + 1:]
        if rel.endswith(('.png', '.jpg')):
            return None
        url = f'https://raw.githubusercontent.com/{PC.PSTACK_REPO}/{commit}/' + urllib.parse.quote(i['path'])
        out = vend / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        for _ in range(4):
            try:
                with urllib.request.urlopen(url, timeout=60) as r:
                    data = r.read()
                out.write_bytes(data)
                return (rel, git_blob_sha(data), i['sha'])
            except Exception:
                continue
        raise SystemExit(f'download failed: {i["path"]}')
    with ThreadPoolExecutor(16) as ex:
        return [r for r in ex.map(get, items) if r]


def fetch(commit):
    if vend.exists():
        import shutil
        shutil.rmtree(vend)
    vend.mkdir(parents=True)
    items = fetch_tree(commit)
    results = download(items, commit)
    files = {rel: sha for rel, sha, _ in results}
    excluded = [i for i in items if i['path'].endswith(('.png', '.jpg'))]
    manifest = {
        'source': f'https://github.com/{PC.PSTACK_REPO}/tree/main/{PC.PSTACK_PATH}',
        'repository': PC.PSTACK_REPO, 'path': PC.PSTACK_PATH, 'commit': commit,
        'plugin_version': PC.PSTACK_VERSION,
        'license': 'MIT (Copyright (c) 2026 Lauren Tan)',
        'note': ('Pristine, byte-identical copy. Binary images are excluded and listed under excluded_binary. '
                 'Active Emad skills are generated from this directory by tools/assemble_upstream.py. '
                 'Verify or re-fetch with tools/sync_pstack.py.'),
        'files': dict(sorted(files.items())),
        'excluded_binary': [{'path': i['path'][len(PC.PSTACK_PATH) + 1:], 'git_blob_sha': i['sha'], 'size': i['size']} for i in excluded],
    }
    (vend / 'MANIFEST.json').write_text(json.dumps(manifest, indent=1) + '\n', encoding='utf-8')
    print(f'fetched {len(files)} files at {commit[:12]} ({len(excluded)} binary images excluded); MANIFEST.json rebuilt')


def verify():
    problems = []
    mp = vend / 'MANIFEST.json'
    if not mp.is_file():
        print('FAIL: vendor/pstack/MANIFEST.json is missing'); return 1
    manifest = json.loads(mp.read_text())
    if manifest.get('commit') != PC.PSTACK_COMMIT:
        problems.append(f"manifest commit {manifest.get('commit')} != pinned {PC.PSTACK_COMMIT}")
    listed = set(manifest['files'])
    ondisk = {p.relative_to(vend).as_posix() for p in vend.rglob('*') if p.is_file() and p.name != 'MANIFEST.json'}
    for rel in sorted(listed - ondisk): problems.append(f'missing file: {rel}')
    for rel in sorted(ondisk - listed): problems.append(f'unlisted file: {rel}')
    for rel, sha in manifest['files'].items():
        p = vend / rel
        if p.is_file() and git_blob_sha(p.read_bytes()) != sha:
            problems.append(f'hash mismatch: {rel}')
    for line in problems: print('FAIL:', line)
    if problems: return 1
    print(f"PASS: {len(listed)} vendored pstack files match MANIFEST.json at {manifest['commit'][:12]}")
    return 0


if __name__ == '__main__':
    argv = sys.argv[1:]
    if '--fetch' in argv:
        commit = PC.PSTACK_COMMIT
        if '--commit' in argv:
            commit = argv[argv.index('--commit') + 1]
        fetch(commit)
        raise SystemExit(verify())
    raise SystemExit(verify())
