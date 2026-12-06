#!/usr/bin/env python3
"""Initialize a new sequentially numbered interactive website under ~/Desktop/websites/NNN-<slug>/."""
from __future__ import annotations

import argparse
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

SKILL_ROOT = Path(__file__).resolve().parents[1]
TEMPLATES_DIR = SKILL_ROOT / 'templates'


def slugify(text: str) -> str:
    slug = re.sub(r'[^a-zA-Z0-9\u0600-\u06FF]+', '-', text.strip().lower()).strip('-')
    return slug or 'topic'


def resolve_websites_root(custom_root: str | None = None) -> Path:
    if custom_root:
        return Path(custom_root).expanduser().resolve()
    return (Path.home() / 'Desktop' / 'websites').resolve()


def next_sequence_number(websites_root: Path) -> int:
    websites_root.mkdir(parents=True, exist_ok=True)
    max_num = 0
    for item in websites_root.iterdir():
        if item.is_dir():
            m = re.match(r'^(\d{3,})[-_\s]', item.name)
            if m:
                max_num = max(max_num, int(m.group(1)))
    return max_num + 1


def create_website_project(
    idea_name: str,
    mode: str = 'spa',
    source_type: str = 'resource',
    source_ref: str = '',
    websites_root: Path | None = None,
) -> Path:
    root = websites_root or resolve_websites_root()
    seq = next_sequence_number(root)
    slug = slugify(idea_name)
    folder_name = f'{seq:03d}-{slug}'
    project_dir = root / folder_name

    (project_dir / 'assets').mkdir(parents=True, exist_ok=True)
    (project_dir / 'css').mkdir(parents=True, exist_ok=True)
    (project_dir / 'js').mkdir(parents=True, exist_ok=True)
    if mode == 'multipage':
        (project_dir / 'pages').mkdir(parents=True, exist_ok=True)

    shutil.copy2(TEMPLATES_DIR / 'zapier-theme.css', project_dir / 'css' / 'zapier-theme.css')
    shutil.copy2(TEMPLATES_DIR / 'interactive-engine.js', project_dir / 'js' / 'interactive-engine.js')

    manifest = {
        'id': folder_name,
        'sequence': f'{seq:03d}',
        'title': idea_name,
        'slug': slug,
        'mode': mode,
        'source_type': source_type,
        'source_ref': source_ref,
        'created_at': datetime.now(timezone.utc).isoformat(),
        'assets': [],
        'pages': ['index.html'],
    }
    (project_dir / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    return project_dir


def main() -> int:
    parser = argparse.ArgumentParser(description='Create next ~/Desktop/websites/NNN-<slug>/ project folder.')
    parser.add_argument('name', help='Topic or resource name (e.g. "python-async-deep-dive" or "odoo-18-orm")')
    parser.add_argument('--mode', choices=['spa', 'multipage'], default='spa', help='spa or multipage layout')
    parser.add_argument('--source-type', default='resource', help='video | documentation | book | article | language | code')
    parser.add_argument('--source-ref', default='', help='Original URL or file path')
    parser.add_argument('--root', default=None, help='Override ~/Desktop/websites root directory (for testing)')
    parser.add_argument('--json', action='store_true', help='Output JSON summary')
    args = parser.parse_args()

    project_dir = create_website_project(
        idea_name=args.name,
        mode=args.mode,
        source_type=args.source_type,
        source_ref=args.source_ref,
        websites_root=resolve_websites_root(args.root),
    )
    if args.json:
        print(json.dumps({'project_dir': str(project_dir), 'folder': project_dir.name, 'mode': args.mode}, ensure_ascii=False))
    else:
        print(f'Created interactive website project: {project_dir}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
