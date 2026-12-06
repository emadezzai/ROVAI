#!/usr/bin/env python3
"""Verify that a generated interactive website in ~/Desktop/websites/NNN-<slug>/ meets all Emad Web Explainer standards."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

PLACEHOLDER_PATTERNS = (
    r'\bTODO\b',
    r'\bFIXME\b',
    r'\[placeholder\]',
    r'كتب المحتوى هنا',
    r'سيتم إضافة الشرح لاحقاً',
)


def verify_project(project_dir: Path) -> list[str]:
    problems: list[str] = []
    if not project_dir.is_dir():
        return [f'Project directory does not exist: {project_dir}']

    if not re.match(r'^\d{3}-.+', project_dir.name):
        problems.append(f'Folder name {project_dir.name!r} must start with 3-digit sequence (e.g. 001-topic-name)')

    index_html = project_dir / 'index.html'
    if not index_html.is_file():
        problems.append('Missing index.html in project root')
        return problems

    if not (project_dir / 'assets').is_dir():
        problems.append('Missing assets/ directory')
    shared = project_dir.parent / 'shared'
    theme_ok = any(p.is_file() for p in (project_dir / 'css' / 'zapier-theme.css', project_dir / 'css' / 'book-theme.css', shared / 'book-theme.css'))
    if not theme_ok:
        problems.append('Missing css/zapier-theme.css (or css/book-theme.css)')
    if not ((project_dir / 'js' / 'interactive-engine.js').is_file() or (shared / 'interactive-engine.js').is_file()):
        problems.append('Missing js/interactive-engine.js')

    html_files = [index_html]
    pages_dir = project_dir / 'pages'
    if pages_dir.is_dir():
        html_files.extend(sorted(pages_dir.glob('*.html')))

    interactive_markers = (
        'interactive-widget',
        'code-builder',
        'live-runner',
        'quiz-card',
        'data-simulator',
        'bilingual-card',
    )
    found_any_interactive = False

    for hf in html_files:
        text = hf.read_text(encoding='utf-8', errors='replace')
        rel = hf.relative_to(project_dir).as_posix()

        if 'dir="rtl"' not in text and "dir='rtl'" not in text:
            problems.append(f'{rel}: missing dir="rtl" attribute for Arabic RTL layout')

        if 'zapier-theme.css' not in text and 'book-theme.css' not in text:
            problems.append(f'{rel}: does not link the theme css (zapier-theme.css or book-theme.css)')

        if 'interactive-engine.js' not in text:
            problems.append(f'{rel}: does not include interactive-engine.js')

        if 'class="en"' not in text and 'dir="ltr"' not in text:
            problems.append(f'{rel}: missing .en or dir="ltr" bidi isolation for English terms/blocks')

        if any(m in text for m in interactive_markers):
            found_any_interactive = True

        for pat in PLACEHOLDER_PATTERNS:
            if re.search(pat, text, re.I):
                problems.append(f'{rel}: contains forbidden placeholder pattern {pat!r}')

        # Verify local asset references exist and are non-empty
        for img_src in re.findall(r'<img[^>]+src=["\']([^"\']+)["\']', text, re.I):
            if img_src.startswith(('http://', 'https://', 'data:')):
                continue
            target = (hf.parent / img_src).resolve()
            if not target.is_file():
                problems.append(f'{rel}: broken local image reference {img_src!r}')
            elif target.stat().st_size == 0:
                problems.append(f'{rel}: empty image file {img_src!r}')

    if not found_any_interactive:
        problems.append('Website must contain at least one two-way interactive component (.interactive-widget, .code-builder, .live-runner, or .quiz-card)')

    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description='Verify a generated ~/Desktop/websites/NNN-<slug>/ project.')
    parser.add_argument('project_dir', help='Path to website folder')
    parser.add_argument('--json', action='store_true', help='Output JSON report')
    args = parser.parse_args()

    pdir = Path(args.project_dir).expanduser().resolve()
    problems = verify_project(pdir)
    if args.json:
        print(json.dumps({'ok': not problems, 'project_dir': str(pdir), 'problems': problems}, ensure_ascii=False, indent=2))
    else:
        if problems:
            for p in problems:
                print('FAIL:', p)
        else:
            print(f'PASS: {pdir.name} verified (RTL/LTR bidi, Zapier theme, interactive components, assets intact)')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
