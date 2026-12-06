#!/usr/bin/env python3
"""Extract and download images/diagrams in exact sequential order into a website project's assets/ directory."""
from __future__ import annotations

import argparse
import hashlib
import html.parser
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path


class OrderedImageParser(html.parser.HTMLParser):
    """Extract <img> tags in exact document order along with alt text and nearby heading context."""

    def __init__(self, base_url: str = '') -> None:
        super().__init__()
        self.base_url = base_url
        self.images: list[dict[str, str]] = []
        self._in_heading = False
        self._current_heading = ''

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or '') for k, v in attrs}
        if tag.lower() in ('h1', 'h2', 'h3', 'h4'):
            self._in_heading = True
            self._current_heading = ''
        elif tag.lower() == 'img':
            src = (
                attr_map.get('src')
                or attr_map.get('data-src')
                or attr_map.get('data-original')
                or ''
            ).strip()
            if not src or src.startswith('data:image/gif'):
                return
            if self.base_url:
                src = urllib.parse.urljoin(self.base_url, src)
            self.images.append({
                'src': src,
                'alt': attr_map.get('alt', '').strip(),
                'title': attr_map.get('title', '').strip(),
                'section': self._current_heading.strip(),
            })

    def handle_data(self, data: str) -> None:
        if self._in_heading:
            self._current_heading += data

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in ('h1', 'h2', 'h3', 'h4'):
            self._in_heading = False


def safe_ext(url_or_path: str, content_type: str = '') -> str:
    parsed = urllib.parse.urlparse(url_or_path).path.lower()
    for ext in ('.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.avif'):
        if parsed.endswith(ext):
            return ext
    if 'svg' in content_type:
        return '.svg'
    if 'webp' in content_type:
        return '.webp'
    if 'jpeg' in content_type or 'jpg' in content_type:
        return '.jpg'
    return '.png'


def slugify_label(text: str) -> str:
    s = re.sub(r'[^a-zA-Z0-9]+', '-', text.lower()).strip('-')
    return s[:36] or 'figure'


def extract_from_url_or_html(source: str, assets_dir: Path) -> list[dict[str, str]]:
    assets_dir.mkdir(parents=True, exist_ok=True)
    if source.startswith(('http://', 'https://')):
        req = urllib.request.Request(source, headers={'User-Agent': 'Mozilla/5.0 (EmadWebExplainer/1.0)'})
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw_html = resp.read().decode('utf-8', errors='replace')
        base_url = source
    else:
        p = Path(source).expanduser().resolve()
        raw_html = p.read_text(encoding='utf-8', errors='replace')
        base_url = p.parent.as_uri() + '/'

    parser = OrderedImageParser(base_url=base_url)
    parser.feed(raw_html)

    saved: list[dict[str, str]] = []
    seen_srcs: set[str] = set()
    seq = 1
    for item in parser.images:
        src = item['src']
        if src in seen_srcs:
            continue
        seen_srcs.add(src)
        label = slugify_label(item['alt'] or item['title'] or Path(urllib.parse.urlparse(src).path).stem)
        try:
            if src.startswith(('http://', 'https://')):
                req = urllib.request.Request(src, headers={'User-Agent': 'Mozilla/5.0 (EmadWebExplainer/1.0)'})
                with urllib.request.urlopen(req, timeout=20) as r:
                    data = r.read()
                    ctype = r.headers.get('Content-Type', '')
                ext = safe_ext(src, ctype)
            else:
                local_path = Path(urllib.parse.unquote(urllib.parse.urlparse(src).path))
                data = local_path.read_bytes()
                ext = safe_ext(str(local_path))
            filename = f'fig-{seq:03d}-{label}{ext}'
            out_path = assets_dir / filename
            out_path.write_bytes(data)
            saved.append({
                'order': seq,
                'file': f'assets/{filename}',
                'original_src': src,
                'alt': item['alt'],
                'section': item['section'],
                'sha256': hashlib.sha256(data).hexdigest()[:16],
            })
            seq += 1
        except Exception as exc:
            saved.append({
                'order': seq,
                'file': '',
                'original_src': src,
                'alt': item['alt'],
                'section': item['section'],
                'error': str(exc),
            })
            seq += 1
    return saved


def main() -> int:
    parser = argparse.ArgumentParser(description='Extract ordered images from a URL or HTML file into assets/.')
    parser.add_argument('source', help='URL or local HTML file path')
    parser.add_argument('--project-dir', required=True, help='Path to ~/Desktop/websites/NNN-<slug>')
    args = parser.parse_args()

    project_dir = Path(args.project_dir).expanduser().resolve()
    assets_dir = project_dir / 'assets'
    results = extract_from_url_or_html(args.source, assets_dir)

    manifest_path = project_dir / 'manifest.json'
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    else:
        manifest = {}
    manifest['assets'] = results
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'extracted_count': len(results), 'assets': results}, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
