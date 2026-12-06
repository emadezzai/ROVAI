#!/usr/bin/env python3
"""Design-lock gate: every book site must look exactly like the skill's design, whoever built it.

Fails when:
  1. The library's shared/ files differ from the skill templates (SHA-256), a book carries its own css/ or js/,
     a book's library card (tags, Arabic title, blurb) is missing or invalid, or the library home is stale.
  2. A content JSON breaks the schema: unknown block type, missing or extra fields, inline HTML outside the
     allowlist (tags, classes), a style attribute, or an emoji.
  3. A chapter page or index.html differs from what book_scaffold.py + book_render.py produce from the JSON.
     Pages are regenerated in memory and compared exactly, so hand-edited HTML, extra CSS, inline styles,
     other fonts or "improved" markup all fail.

Fix by editing content/ch-NN.json and re-running book_render.py; change the design only in the skill templates.
Exit code 1 on any failure.
"""
from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import book_render as render  # noqa: E402
import book_scaffold as scaffold  # noqa: E402
import lang_blocks  # noqa: E402

import book_library  # noqa: E402

EMOJI = re.compile('[\U0001F000-\U0001FAFF\U00002600-\U000027BF\U0001F1E6-\U0001F1FF⭐⭕⏩-⏺️]')
INLINE = {'span': {'en'}, 'mark': {'hl', 'hl-green', 'hl-blue', 'hl-amber'}, 'b': set(), 'strong': set(), 'i': set(), 'em': set(), 'code': set(), 'br': set(), 'sub': set(), 'sup': set(), 'u': set()}
BLOCKY = {**INLINE, 'p': set(), 'ul': set(), 'ol': set(), 'li': set()}
FIELDS = {
    'p': ({'x'}, set()), 'h': ({'x'}, set()), 'list': ({'items'}, set()),
    'callout': ({'kind', 'title', 'x'}, set()), 'fig': ({'id', 'x'}, set()),
    'table': ({'head', 'rows'}, {'note'}), 'quiz': ({'q', 'opts'}, set()), 'sim': ({'title', 'states'}, set()),
    'runner': ({'lang', 'code'}, {'id', 'title', 'out'}), 'builder': ({'ids', 'title', 'blocks'}, {'file', 'lang'}),
    'mermaid': ({'x'}, set()),
}
CALLOUT_KINDS = {'analogy', 'center-meaning', 'pro-tip', 'warning'}


class FragmentCheck(HTMLParser):
    def __init__(self, allowed: dict[str, set[str]]):
        super().__init__(convert_charrefs=True)
        self.allowed, self.errors = allowed, []

    def handle_starttag(self, tag, attrs):
        if tag not in self.allowed:
            self.errors.append(f'tag <{tag}> not allowed')
            return
        for k, v in attrs:
            if k == 'class':
                bad = set((v or '').split()) - self.allowed[tag]
                if bad:
                    self.errors.append(f'class {sorted(bad)} not allowed on <{tag}>')
            elif k == 'dir' and tag == 'span':
                continue
            else:
                self.errors.append(f'attribute {k}= not allowed on <{tag}>')


def check_text(value, where: str, allowed=INLINE) -> list[str]:
    errs = []
    if not isinstance(value, str):
        return [f'{where}: expected text']
    if EMOJI.search(value):
        errs.append(f'{where}: emoji are not part of the design')
    p = FragmentCheck(allowed)
    p.feed(value)
    errs += [f'{where}: {e}' for e in p.errors]
    return errs


def check_content(content: dict, ch: dict, images: dict, codes: set[str], label: str, media: dict | None = None) -> list[str]:
    errs: list[str] = []
    for key in ('title_ar', 'hero'):
        if key in content:
            errs += check_text(content[key], f'{label} {key}')
    for i, r in enumerate(content.get('recap', []), 1):
        errs += check_text(r, f'{label} recap[{i}]')
    extra = set(content) - {'title_ar', 'hero', 'recap', 'sections'}
    if extra:
        errs.append(f'{label}: unknown top-level keys {sorted(extra)}')
    src = {s['id'] for s in ch['sections']}
    for sid, spec in content.get('sections', {}).items():
        where = f'{label} §{sid}'
        if sid not in src:
            errs.append(f'{where}: not a section of this chapter')
        if 'title_ar' in spec:
            errs += check_text(spec['title_ar'], f'{where} title_ar')
        if set(spec) - {'title_ar', 'blocks'}:
            errs.append(f'{where}: unknown keys {sorted(set(spec) - {"title_ar", "blocks"})}')
        for n, b in enumerate(spec.get('blocks', []), 1):
            w = f'{where} block {n} ({b.get("t")})'
            t = b.get('t')
            if t in lang_blocks.FIELDS:
                need, opt = lang_blocks.FIELDS[t]
                keys = set(b) - {'t'}
                if need - keys:
                    errs.append(f'{w}: missing {sorted(need - keys)}')
                    continue
                if keys - need - opt:
                    errs.append(f'{w}: unexpected {sorted(keys - need - opt)}')
                errs += lang_blocks.check(b, w, images, media or {}, check_text, BLOCKY)
                continue
            if t not in FIELDS:
                errs.append(f'{w}: unknown block type (allowed: {", ".join(list(FIELDS) + list(lang_blocks.FIELDS))})')
                continue
            need, opt = FIELDS[t]
            keys = set(b) - {'t'}
            if need - keys:
                errs.append(f'{w}: missing {sorted(need - keys)}')
            if keys - need - opt:
                errs.append(f'{w}: unexpected {sorted(keys - need - opt)}')
            if t in ('p', 'h'):
                errs += check_text(b.get('x'), w)
            elif t == 'list':
                for k, it in enumerate(b.get('items', []), 1):
                    errs += check_text(it, f'{w} item {k}')
            elif t == 'callout':
                if b.get('kind') not in CALLOUT_KINDS:
                    errs.append(f'{w}: kind must be one of {sorted(CALLOUT_KINDS)}')
                errs += check_text(b.get('title'), f'{w} title') + check_text(b.get('x'), w)
            elif t == 'fig':
                if b.get('id') not in images:
                    errs.append(f'{w}: unknown figure id {b.get("id")}')
                errs += check_text(b.get('x'), w)
            elif t == 'table':
                for c in b.get('head', []):
                    errs += check_text(c, f'{w} head')
                for r in b.get('rows', []):
                    for c in r:
                        errs += check_text(c, f'{w} cell')
                if 'note' in b:
                    errs += check_text(b['note'], f'{w} note')
            elif t == 'quiz':
                errs += check_text(b.get('q'), f'{w} q')
                opts = b.get('opts', [])
                if len(opts) < 2 or sum(1 for o in opts if o[1]) != 1:
                    errs.append(f'{w}: needs 2+ options and exactly one correct')
                for o in opts:
                    errs += check_text(o[0], f'{w} option') + check_text(o[2], f'{w} option why')
            elif t == 'sim':
                errs += check_text(b.get('title'), f'{w} title')
                for st in b.get('states', []):
                    if not re.fullmatch(r'[a-z0-9-]+', str(st[0])):
                        errs.append(f'{w}: state key {st[0]!r} must be [a-z0-9-]')
                    errs += check_text(st[1], f'{w} button') + check_text(st[2], f'{w} body', BLOCKY)
            elif t == 'builder':
                errs += check_text(b.get('title'), f'{w} title')
                for kid in b.get('ids', []):
                    if kid not in codes:
                        errs.append(f'{w}: unknown code id {kid}')
                for k, blk in enumerate(b.get('blocks', []), 1):
                    for key in ('title', 'why', 'alternative'):
                        if key in blk:
                            errs += check_text(blk[key], f'{w} step {k} {key}')
                    for s in blk.get('steps', []):
                        errs += check_text(s, f'{w} step {k}')
            elif t == 'runner':
                if b.get('lang') not in ('python', 'html', 'vue', 'js'):
                    errs.append(f'{w}: lang must be python|html|vue|js')
                if b.get('id') and b['id'] not in codes:
                    errs.append(f'{w}: unknown code id {b["id"]}')
    return errs


def first_diff(expected: str, actual: str) -> str:
    for line in difflib.unified_diff(expected.splitlines(), actual.splitlines(), 'expected', 'actual', n=0, lineterm=''):
        if line.startswith(('+', '-')) and not line.startswith(('+++', '---')):
            return line[:160]
    return '(whitespace or line endings)'


def main() -> int:
    ap = argparse.ArgumentParser(description='Fail unless the site matches the locked book design exactly.')
    ap.add_argument('work')
    ap.add_argument('site')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()
    work, site = Path(args.work).expanduser().resolve(), Path(args.site).expanduser().resolve()
    problems: list[str] = []

    # shared theme/scripts, every book's library card, and the library home page
    problems += [f'library: {p}' for p in book_library.check(site.parent)]

    chapters, images, pid, title = scaffold.load_book(work, site)
    media = scaffold.load_media(work)
    codes = {c['id'] for c in json.loads((work / 'code.json').read_text(encoding='utf-8'))}
    built = 0
    for ch in chapters:
        page = site / 'pages' / f"{ch['key']}.html"
        if not page.is_file():
            continue
        content = render.load_content(work / 'content', ch['id'])
        expected = scaffold.chapter_page(ch, chapters, pid, title, images)
        if content is not None:
            errs = check_content(content, ch, images, codes, f"content/{ch['key']}", media)
            problems += errs
            if errs:
                continue
            expected = render.render_chapter(expected, ch, content, images, media)
            built += 1
        actual = page.read_text(encoding='utf-8')
        if actual != expected:
            problems.append(f"pages/{ch['key']}.html differs from the rendered design (hand edit or stale render). First difference: {first_diff(expected, actual)}")
    index = site / 'index.html'
    if not index.is_file() or index.read_text(encoding='utf-8') != scaffold.index_page(chapters, pid, title, scaffold.chapter_titles_ar(work)):
        problems.append('index.html differs from the generated design (re-run book_render.py or book_scaffold.py)')

    ok = not problems
    if args.json:
        print(json.dumps({'ok': ok, 'design': scaffold.DESIGN_VERSION, 'chapters_with_content': built, 'problems': problems}, ensure_ascii=False, indent=2))
    else:
        for p in problems:
            print('FAIL design:', p)
        print(f'{"PASS" if ok else "FAIL"}: {scaffold.DESIGN_VERSION}, {built} rendered chapter(s), {len(problems)} problem(s)')
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
