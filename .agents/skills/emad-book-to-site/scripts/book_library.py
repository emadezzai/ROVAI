#!/usr/bin/env python3
"""The book library: every book site lives in one folder and is served on one port.

Layout (default root ~/Desktop/Library):
  index.html              library home: a cover per book, search, tag filter, reading progress
  shared/                 the ONE copy of book-theme.css, book-nav.js, interactive-engine.js, library.js
  001-<book>/             a book: index.html, pages/, assets/, manifest.json (no css/ or js/ of its own)
  002-<book>/ ...

Commands:
  build                   sync shared/ and the Docker files from the skill templates, regenerate index.html
  install-skill           copy this skill to ~/.agents/skills, ~/.claude/skills and the library project's
                          .agents/skills and .claude/skills (run after every change to the skill in the repo)
  meta BOOK_DIR ...       set the library card: --title-ar --author --blurb --tags "a, b, c"
  check                   fail unless shared/ matches the templates, index.html is current, and every book
                          has valid card metadata (3-8 kebab-case English tags, Arabic title, blurb)
  serve [--port 10001]    serve the whole library on http://127.0.0.1:PORT without Docker (localhost only)

With Docker: `docker compose up -d` in the library folder serves it on http://localhost:10001 and keeps it up.
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import html
import http.server
import json
import re
import shutil
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
DEFAULT_ROOT = Path.home() / 'Desktop' / 'Library'
SHARED = {
    'book-theme.css': SKILL / 'templates' / 'book-theme.css',
    'book-nav.js': SKILL / 'templates' / 'book-nav.js',
    'library.js': SKILL / 'templates' / 'library.js',
    'interactive-engine.js': SKILL / 'templates' / 'interactive-engine.js',
}
KIND_AR = {'book': 'كتاب', 'article': 'مقال', 'docs': 'توثيق', 'video': 'فيديو', 'course': 'كورس', 'playlist': 'قائمة تشغيل', 'language': 'كورس لغة'}
TAG_RE = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
E = html.escape


def books(root: Path) -> list[Path]:
    return sorted(p for p in root.iterdir() if p.is_dir() and re.match(r'^\d{3}-', p.name)) if root.is_dir() else []


def manifest(book: Path) -> dict:
    f = book / 'manifest.json'
    return json.loads(f.read_text(encoding='utf-8')) if f.is_file() else {}


PROJECT = {
    'docker-compose.yml': SKILL / 'templates' / 'docker-compose.yml',
    'docker/nginx.conf': SKILL / 'templates' / 'docker' / 'nginx.conf',
    'docker/state_server.py': SKILL / 'templates' / 'docker' / 'state_server.py',
}


GITIGNORE_LINES = ['*/media/']  # audio/video copied into items: large, kept on the user's backups instead of git


def ensure_gitignore(root: Path) -> None:
    """Add the library's ignore lines to its .gitignore, keeping whatever is already there."""
    f = root / '.gitignore'
    have = f.read_text(encoding='utf-8').splitlines() if f.is_file() else []
    missing = [ln for ln in GITIGNORE_LINES if ln not in have]
    if missing:
        text = '\n'.join(have).rstrip('\n')
        f.write_text((text + '\n' if text else '') + '\n'.join(missing) + '\n', encoding='utf-8')


def sync_shared(root: Path) -> None:
    ensure_gitignore(root)
    (root / 'shared').mkdir(parents=True, exist_ok=True)
    for name, src in SHARED.items():
        shutil.copy2(src, root / 'shared' / name)
    for rel, src in PROJECT.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, root / rel)


def install_targets(root: Path) -> list[Path]:
    """Where the skill lives besides the repo: global for every project, and inside the library project."""
    home = Path.home()
    return [home / '.agents' / 'skills' / SKILL.name, home / '.claude' / 'skills' / SKILL.name,
            root / '.agents' / 'skills' / SKILL.name, root / '.claude' / 'skills' / SKILL.name]


def is_this_skill(folder: Path) -> bool:
    f = folder / 'SKILL.md'
    return f.is_file() and re.search(r'^name: ' + re.escape(SKILL.name) + r'$', f.read_text(encoding='utf-8'), re.M) is not None


def install_skill(root: Path, targets: list[Path] | None = None) -> list[str]:
    """Copy this skill (the repo version is the source of truth) to every target. Never touches a folder that is
    a symlink or holds a different skill."""
    root.mkdir(parents=True, exist_ok=True)
    report = []
    for dest in targets or install_targets(root):
        if dest.resolve() == SKILL.resolve():
            report.append(f'skip {dest} (this is the source)')
            continue
        if dest.is_symlink() or (dest.exists() and not is_this_skill(dest)):
            report.append(f'REFUSED {dest}: exists and is not a copy of {SKILL.name}')
            continue
        if dest.exists():
            shutil.rmtree(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(SKILL, dest, ignore=shutil.ignore_patterns('__pycache__', '*.pyc', '.DS_Store'))
        report.append(f'installed {dest}')
    legacy = root / SKILL.name  # older layout kept the copy at the library root
    if legacy.is_dir() and is_this_skill(legacy) and legacy.resolve() != SKILL.resolve():
        shutil.rmtree(legacy)
        report.append(f'removed old copy {legacy}')
    for name in ('AGENTS.md', 'CLAUDE.md'):
        tpl = SKILL / 'templates' / f'library-{name}'
        if tpl.is_file() and not (root / name).exists():
            shutil.copy2(tpl, root / name)
            report.append(f'wrote {root / name}')
    return report


def card_problems(book: Path) -> list[str]:
    m = manifest(book)
    p = []
    tags = m.get('tags') or []
    if not 3 <= len(tags) <= 8:
        p.append(f'{book.name}: needs 3-8 tags (has {len(tags)}); set them with: book_library.py meta {book} --tags "a, b, c"')
    for t in tags:
        if not TAG_RE.match(t) or len(t) > 24:
            p.append(f'{book.name}: tag {t!r} must be lowercase English kebab-case, max 24 chars (e.g. "machine-learning")')
    if (m.get('source_type') or 'book') not in KIND_AR:
        p.append(f'{book.name}: source_type must be one of {sorted(KIND_AR)}')
    for key in ('title', 'title_ar', 'blurb'):
        if not (m.get(key) or '').strip():
            p.append(f'{book.name}: manifest.json is missing "{key}" (library card)')
    if len(m.get('blurb') or '') > 220:
        p.append(f'{book.name}: blurb is longer than 220 characters')
    for d in ('css', 'js'):
        if (book / d).exists():
            p.append(f'{book.name}/{d}/ must not exist; books use the shared/ files')
    return p


def library_index(root: Path) -> str:
    items = [(b, manifest(b)) for b in books(root)]
    all_tags: dict[str, int] = {}
    all_kinds: dict[str, int] = {}
    for _, m in items:
        k = m.get('source_type') or 'book'
        all_kinds[k] = all_kinds.get(k, 0) + 1
        for t in m.get('tags') or []:
            all_tags[t] = all_tags.get(t, 0) + 1
    kind_pills = ''.join(
        f'<button type="button" class="kind-chip" data-kind="{E(k)}">{E(KIND_AR.get(k, k))} <span>{n}</span></button>'
        for k, n in sorted(all_kinds.items(), key=lambda kv: (-kv[1], kv[0]))
    )
    chips = ''.join(f'<button type="button" class="tag-chip" data-tag="{E(t)}">{E(t)} <span>{n}</span></button>'
                    for t, n in sorted(all_tags.items(), key=lambda kv: (-kv[1], kv[0])))
    cards = []
    for b, m in items:
        tags = m.get('tags') or []
        kind = m.get('source_type') or 'book'
        num = b.name[:3]
        folder = f' data-folder="{E(m["folder"])}"' if m.get('folder') else ''
        cards.append(f'''      <a class="book-card" href="{E(b.name)}/index.html" data-pid="{E(b.name)}" data-kind="{E(kind)}" data-tags="{E(' '.join(tags))}" data-chapters="{m.get('chapters', 0)}"{folder}>
        <div class="book-cover">
          <span class="cover-num">{num}</span>
          <span class="cover-kind">{E(KIND_AR.get(kind, 'كتاب'))}</span>
          <span class="cover-title">{E(m.get('title') or b.name)}</span>
          <span class="cover-ar">{E(m.get('title_ar') or '')}</span>
          <span class="cover-author">{E(m.get('author') or '')}</span>
        </div>
        <div class="book-info">
          <p class="book-blurb">{E(m.get('blurb') or '')}</p>
          <div class="book-tags">{''.join(f'<span class="tag">{E(t)}</span>' for t in tags)}</div>
          <div class="book-progress"><div class="progress-track"><div class="progress-fill"></div></div><span class="book-progress-label">0 / {m.get('chapters', 0)}</span></div>
        </div>
      </a>''')
    return f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="book-design" content="library" />
  <title>المكتبة</title>
  <link rel="stylesheet" href="shared/book-theme.css" />
</head>
<body class="library-body">
  <header class="top-navbar">
    <a class="brand-area" href="index.html"><span class="brand-dot"></span><span class="brand-title">المكتبة</span></a>
    <span class="progress-label">{len(items)} items</span>
  </header>
  <main class="library">
    <section class="library-hero">
      <div class="library-hero-head">
        <div class="library-hero-copy">
          <span class="kicker">LIBRARY</span>
          <h1>مكتبتي</h1>
          <p>{len(items)} مصدر متشرحين بالعامية (كتب، مقالات، توثيق، فيديوهات، كورسات) — اختار واحد أو فلتر.</p>
        </div>
        <div class="library-hero-controls">
          <input type="search" class="library-search" placeholder="ابحث باسم الكتاب أو الـ tag" />
        </div>
      </div>
      <div class="library-filters">
        <div class="kind-bar" role="group" aria-label="نوع المصدر"><button type="button" class="kind-chip active" data-kind="">الكل <span>{len(items)}</span></button>{kind_pills}</div>
        <div class="tag-picker">
          <button type="button" class="tag-picker-btn" aria-expanded="false">الـ tags <span>({len(all_tags)})</span></button>
          <button type="button" class="tag-clear" hidden aria-label="إلغاء فلتر الـ tag">×</button>
        </div>
      </div>
      <div class="tag-panel" hidden>
        <input type="search" class="tag-filter-input" placeholder="دوّر جوه الـ tags..." aria-label="ابحث في الـ tags" />
        <div class="tag-bar"><button type="button" class="tag-chip active" data-tag="">الكل <span>{len(items)}</span></button>{chips}</div>
      </div>
    </section>
    <section class="folder-bar" aria-label="المجلدات">
      <nav class="folder-crumbs"></nav>
      <div class="folder-grid"></div>
      <div class="folder-tools"><button type="button" class="btn" data-new-folder>+ مجلد جديد</button><span class="folder-hint">اسحب أي كارت وحطّه على مجلد، أو دوس «نقل» على الكارت.</span></div>
    </section>
    <div class="shelf">
{chr(10).join(cards)}
    </div>
    <p class="library-empty" hidden>مفيش كتاب بالفلتر ده.</p>
  </main>
  <script src="shared/library.js"></script>
</body>
</html>
'''


def write_index(root: Path) -> None:
    (root / 'index.html').write_text(library_index(root), encoding='utf-8')


def check(root: Path) -> list[str]:
    problems = []
    for name, src in SHARED.items():
        f = root / 'shared' / name
        if not f.is_file():
            problems.append(f'shared/{name} missing (run: book_library.py build)')
        elif hashlib.sha256(f.read_bytes()).digest() != hashlib.sha256(src.read_bytes()).digest():
            problems.append(f'shared/{name} differs from the skill template (run: book_library.py build)')
    for rel, src in PROJECT.items():
        f = root / rel
        if not f.is_file() or f.read_bytes() != src.read_bytes():
            problems.append(f'{rel} missing or edited (run: book_library.py build)')
    extra = [p.name for p in (root / 'shared').glob('*') if p.name not in SHARED] if (root / 'shared').is_dir() else []
    problems += [f'shared/{n}: extra file' for n in extra]
    for b in books(root):
        problems += card_problems(b)
    idx = root / 'index.html'
    if not idx.is_file() or idx.read_text(encoding='utf-8') != library_index(root):
        problems.append('library index.html is stale or hand-edited (run: book_library.py build)')
    return problems


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main() -> int:
    ap = argparse.ArgumentParser(description='Book library: shared assets, home page, checks, one-port server.')
    ap.add_argument('--root', default=str(DEFAULT_ROOT))
    sub = ap.add_subparsers(dest='cmd', required=True)
    sub.add_parser('build')
    sub.add_parser('check')
    sub.add_parser('install-skill')
    sub.add_parser('export-skill', help='alias of install-skill')
    sv = sub.add_parser('serve')
    sv.add_argument('--port', type=int, default=10001)
    mt = sub.add_parser('meta')
    mt.add_argument('book')
    mt.add_argument('--title-ar')
    mt.add_argument('--author')
    mt.add_argument('--blurb')
    mt.add_argument('--tags', help='comma separated, lowercase English kebab-case')
    mt.add_argument('--folder', help='library folder the item starts in ("" = none)')
    args = ap.parse_args()
    root = Path(args.root).expanduser().resolve()

    if args.cmd == 'build':
        root.mkdir(parents=True, exist_ok=True)
        sync_shared(root)
        write_index(root)
        print(f'Library built: {root} ({len(books(root))} books)')
        return 0
    if args.cmd in ('install-skill', 'export-skill'):
        root.mkdir(parents=True, exist_ok=True)
        lines = install_skill(root)
        print('\n'.join(lines))
        return 1 if any(x.startswith('REFUSED') for x in lines) else 0
    if args.cmd == 'meta':
        book = Path(args.book).expanduser().resolve()
        m = manifest(book)
        if args.title_ar is not None:
            m['title_ar'] = args.title_ar
        if args.author is not None:
            m['author'] = args.author
        if args.blurb is not None:
            m['blurb'] = args.blurb
        if args.folder is not None:
            if args.folder.strip():
                m['folder'] = args.folder.strip()
            else:
                m.pop('folder', None)
        if args.tags is not None:
            m['tags'] = [t.strip().lower() for t in args.tags.split(',') if t.strip()]
        (book / 'manifest.json').write_text(json.dumps(m, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        write_index(book.parent)
        probs = card_problems(book)
        for p in probs:
            print('FAIL:', p)
        print('Card updated' + ('' if not probs else ' with problems'))
        return 1 if probs else 0
    if args.cmd == 'check':
        probs = check(root)
        for p in probs:
            print('FAIL library:', p)
        print(f'{"PASS" if not probs else "FAIL"}: library {root} ({len(books(root))} books, {len(probs)} problem(s))')
        return 1 if probs else 0
    if args.cmd == 'serve':
        sys.path.insert(0, str(SKILL / 'templates' / 'docker'))
        import state_server

        class Serve(state_server.StateApiMixin, Quiet):
            state_dir = root / '.state'

            def do_GET(self):
                if self.path.split('?')[0].startswith('/.'):
                    return self.send_error(404)
                return super().do_GET()

        handler = functools.partial(Serve, directory=str(root))
        with http.server.ThreadingHTTPServer(('127.0.0.1', args.port), handler) as srv:
            print(f'Library on http://127.0.0.1:{args.port}/  (Ctrl+C to stop)', flush=True)
            srv.serve_forever()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
