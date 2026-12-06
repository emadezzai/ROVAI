#!/usr/bin/env python3
"""Add a new book to the library: ~/Desktop/Library/NNN-<book-name>/.

Each book gets its own folder, numbered in order (001-..., 002-...) by the folders already in the library.
Extraction files live outside the library in ~/Desktop/.book-work/NNN-<book-name>/, so the library holds only
finished websites. The library card (Arabic title, author, blurb, 3-8 tags) is set here or later with
book_library.py meta.
"""
from __future__ import annotations

import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path


def slugify(text: str) -> str:
    return re.sub(r'[^a-zA-Z0-9؀-ۿ]+', '-', text.strip().lower()).strip('-') or 'book'


def next_number(root: Path) -> int:
    top = 0
    for p in root.iterdir():
        m = re.match(r'^(\d{3})-', p.name)
        if p.is_dir() and m:
            top = max(top, int(m.group(1)))
    return top + 1


def main() -> int:
    ap = argparse.ArgumentParser(description='Create ~/Desktop/Library/NNN-<book-name>/ for a new book.')
    ap.add_argument('name', help='Book name, e.g. "AI Engineering" or "The Skill"')
    ap.add_argument('--title', default=None, help='Display title (default: the name as given)')
    ap.add_argument('--source-ref', default='', help='Original book path')
    ap.add_argument('--type', default='book', choices=['book', 'article', 'docs', 'video', 'course', 'playlist', 'language'], help='Source type (shown on the cover)')
    ap.add_argument('--title-ar', default='', help='Arabic title for the library card')
    ap.add_argument('--author', default='')
    ap.add_argument('--blurb', default='', help='One Arabic sentence for the library card (max 220 chars)')
    ap.add_argument('--tags', default='', help='3-8 comma separated lowercase English kebab-case tags')
    ap.add_argument('--folder', default='', help='Library folder (shelf) this item starts in, e.g. "Language Hub"; the reader can move it by drag and drop')
    ap.add_argument('--root', default=None, help='Library folder (default ~/Desktop/Library)')
    ap.add_argument('--work-root', default=None, help='Where extraction work dirs go (default ~/Desktop/.book-work)')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    root = Path(args.root).expanduser().resolve() if args.root else Path.home() / 'Desktop' / 'Library'
    root.mkdir(parents=True, exist_ok=True)
    n = next_number(root)
    folder = f'{n:03d}-{slugify(args.name)}'
    site = root / folder
    work = (Path(args.work_root).expanduser().resolve() if args.work_root else (root.parent / '.book-work')) / folder
    for d in (site / 'assets', site / 'pages', work):
        d.mkdir(parents=True, exist_ok=True)
    (site / 'manifest.json').write_text(json.dumps({
        'id': folder, 'sequence': f'{n:03d}', 'title': args.title or args.name, 'source_type': args.type, 'source_ref': args.source_ref,
        'created_at': datetime.now(timezone.utc).isoformat(), 'pages': ['index.html'], 'book_work': str(work),
        'title_ar': args.title_ar, 'author': args.author, 'blurb': args.blurb,
        'tags': [t.strip().lower() for t in args.tags.split(',') if t.strip()], 'chapters': 0,
        **({'folder': args.folder.strip()} if args.folder.strip() else {}),
    }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import book_library
    book_library.sync_shared(root)
    book_library.write_index(root)
    out = {'site_dir': str(site), 'work_dir': str(work), 'folder': folder}
    print(json.dumps(out, ensure_ascii=False) if args.json else f'Site: {site}\nWork: {work}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
