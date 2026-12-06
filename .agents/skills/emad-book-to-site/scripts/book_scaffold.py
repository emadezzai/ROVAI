#!/usr/bin/env python3
"""Create the multi-page site skeleton from an extracted book (output of book_extract.py).

For each chapter it writes pages/ch-NN.html with one <section data-src-section=... data-status="pending"> per
source section, carrying the source page range and the ids of the figures and code listings that section must
cover. It copies every non-decorative figure into assets/, syncs the theme and scripts, and writes index.html.
Pages are always regenerated: built chapters come back from content/ch-NN.json, so nothing hand-made is kept.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
DESIGN_VERSION = 'book-design-v3'
KIND_AR = {'book': 'كتاب', 'article': 'مقال', 'docs': 'توثيق', 'video': 'فيديو', 'course': 'كورس', 'playlist': 'قائمة تشغيل', 'language': 'كورس لغة'}


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def book_no(ch: dict) -> str | None:
    m = re.match(r'^\s*(\d+)\.\s', ch['title'])
    return m.group(1) if m else None


def clean_title(ch: dict) -> str:
    return re.sub(r'^\s*\d+\.\s+', '', ch['title'])


def ch_label(ch: dict) -> str:
    n = book_no(ch)
    if not n:
        return clean_title(ch)
    return f'الوحدة {n}' if ch.get('unit') == 'language' else f'الفصل {n}'


def sec_label(ch: dict, s: dict) -> str:
    n = book_no(ch)
    k = s['id'].split('.')[1]
    return f'{n}.{k}' if n else s['id']


def pages_span(a, b) -> str:
    return f'<span class="en" dir="ltr">{a}-{b}</span>'


# How a location in the source is called, per source type: (section pill, chapter opener, contents row)
UNIT_TEXT = {
    'book': ('الكتاب ص', 'صفحات الكتاب', 'ص'),
    'docs': ('صفحة', 'صفحات التوثيق', 'صفحة'),
    'article': ('من المقال', 'من المقال', 'المقال'),
    'video': ('الدقيقة', 'الدقائق', 'دقيقة'),
    'course': ('درس', 'الدروس', 'درس'),
    'playlist': ('فيديو', 'الفيديوهات', 'فيديو'),
    'language': ('الكتاب ص', 'صفحات الكتاب', 'ص'),
}


def where(ch: dict, a, b, form: int = 0) -> str:
    unit = ch.get('unit', 'book')
    label = UNIT_TEXT.get(unit, UNIT_TEXT['book'])[form]
    return label if unit == 'article' else f'{label} {pages_span(a, b)}'


def sec_where(ch: dict, s: dict) -> str:
    """Location pill of a section: its source pages, or its own label when it has no page (a video, a test)."""
    return esc(s['label']) if s.get('label') else where(ch, s['start_page'], s['end_page'])


def ch_where(ch: dict, form: int) -> str:
    if ch.get('unit') == 'language' and not ch.get('start_page'):
        return 'ملحق'
    return where(ch, ch['start_page'], ch['end_page'], form)


def body_attrs(ch: dict | None) -> str:
    """Language courses get their own design world (lesson player, unit colour); other items keep the book design."""
    if not ch or ch.get('unit') != 'language':
        return ''
    return f' class="lang-course" data-hue="{int(ch.get("id") or 0) % 12}"'


def head(title: str, pid: str, depth: str, attrs: str = '') -> str:
    return f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{esc(title)}</title>
  <meta name="book-design" content="{DESIGN_VERSION}" />
  <link rel="stylesheet" href="{depth}shared/book-theme.css" />
</head>
<body data-project-id="{esc(pid)}"{attrs}>
'''


def nav_items(ch: dict, titles_ar: dict[str, str] | None = None) -> str:
    rows = []
    for s in ch['sections']:
        slug = 's-' + s['id'].replace('.', '-')
        ar = (titles_ar or {}).get(s['id']) or esc(s['title'])
        rows.append(f'''        <li>
          <a class="nav-item" href="#{slug}"><span class="nav-num">{sec_label(ch, s)}</span><span class="nav-text"><span class="nav-ar">{ar}</span><span class="nav-en">{esc(s['title'])}</span></span></a>
          <input type="checkbox" data-complete-id="{ch['key']}-{s['id']}" title="علّم القسم ده كمفهوم" />
        </li>''')
    return '\n'.join(rows)


def chapter_page(ch: dict, chapters: list[dict], pid: str, book_title: str, images: dict) -> str:
    idx = chapters.index(ch)
    prev_ch = chapters[idx - 1] if idx > 0 else None
    next_ch = chapters[idx + 1] if idx + 1 < len(chapters) else None
    body = []
    for s in ch['sections']:
        slug = 's-' + s['id'].replace('.', '-')
        need_img = ' '.join(i for i in s['images'] if i in images and not images[i]['decorative'] and not images[i].get('optional'))
        need_media = f''' data-src-media="{' '.join(s['media'])}"''' if s.get('media') else ''
        body.append(f'''      <section class="lesson-section book-section" id="{slug}" data-src-section="{s['id']}" data-src-pages="{s['start_page']}-{s['end_page']}" data-src-images="{need_img}" data-src-code="{' '.join(s['code'])}"{need_media} data-status="pending">
        <div class="section-header">
          <h2 class="section-title"><span class="sec-num">{sec_label(ch, s)}</span>{esc(s['title'])}</h2>
          <span class="pill-badge">{sec_where(ch, s)}</span>
        </div>
        <!-- Replaced by book_render.py from content/ch-NN.json. -->
      </section>''')
    nav = []
    if prev_ch:
        nav.append(f'<a class="btn" href="{prev_ch["key"]}.html">→ الفصل السابق</a>')
    nav.append('<a class="btn" href="../index.html">فهرس الكتاب</a>')
    if next_ch:
        nav.append(f'<a class="btn primary" href="{next_ch["key"]}.html">الفصل التالي ←</a>')
    num = book_no(ch)
    data_num = f' data-num="{int(num):02d}"' if num else ''
    return head(f"{ch['title']} · {book_title}", pid, '../../', body_attrs(ch)) + f'''
  <header class="top-navbar">
    <a class="brand-area" href="../../index.html">
      <span class="brand-dot"></span>
      <span class="brand-title">المكتبة · {esc(book_title)} · {esc(ch_label(ch))}</span>
    </a>
    <div class="progress-container">
      <div class="progress-track"><div class="progress-fill"></div></div>
      <span class="progress-label">0% (0/{len(ch['sections'])})</span>
    </div>
  </header>

  <div class="app-layout">
    <aside class="sidebar">
      <div class="sidebar-head">
        <span class="sidebar-kicker">CONTENTS</span>
        <span class="sidebar-title">{esc(clean_title(ch))}</span>
        <a class="sidebar-home" href="../index.html">← فهرس الكتاب</a>
      </div>
      <input type="search" class="sidebar-search" placeholder="ابحث في الفصل" />
      <ul class="nav-list">
{nav_items(ch)}
      </ul>
    </aside>

    <main class="main-stage">
      <section class="hero-card"{data_num}>
        <span class="pill-badge">{esc(ch_label(ch))} · {ch_where(ch, 1)}</span>
        <h1>{esc(clean_title(ch))}</h1>
        <p class="hero-subtitle"></p>
      </section>

{chr(10).join(body)}

      <section class="lesson-section chapter-footer">
        <label><input type="checkbox" data-complete-id="{ch['key']}" /> خلصت الفصل ده</label>
        <div class="footer-nav">{' '.join(nav)}</div>
      </section>
    </main>
  </div>

  <script src="../../shared/interactive-engine.js"></script>
  <script src="../../shared/book-nav.js"></script>
</body>
</html>
'''


def index_page(chapters: list[dict], pid: str, book_title: str, titles_ar: dict | None = None) -> str:
    rows = []
    for i, ch in enumerate(chapters):
        num = book_no(ch)
        shown = f'{int(num):02d}' if num else '·'
        rows.append(f'''      <a class="toc-row" href="pages/{ch['key']}.html" data-chapter-card="{ch['key']}">
        <span class="toc-num">{shown}</span>
        <span class="toc-title">{(titles_ar or {}).get(ch['id']) or esc(clean_title(ch))}<span class="en">{esc(clean_title(ch))}</span></span>
        <span class="toc-meta">{ch_where(ch, 2)} <span class="toc-done" data-chapter-status="{ch['key']}"></span></span>
      </a>''')
    return head(book_title, pid, '../', ' class="lang-course lang-index"' if chapters and chapters[0].get('unit') == 'language' else '') + f'''
  <header class="top-navbar">
    <a class="brand-area" href="../index.html">
      <span class="brand-dot"></span>
      <span class="brand-title">المكتبة · {esc(book_title)}</span>
    </a>
    <div class="progress-container">
      <div class="progress-track"><div class="progress-fill"></div></div>
      <span class="progress-label">0% (0/{len(chapters)})</span>
    </div>
  </header>
  <main class="main-stage index-stage">
    <section class="cover">
      <span class="kicker">{KIND_AR.get(chapters[0].get('unit', 'book'), 'كتاب') if chapters else 'كتاب'} · بالشرح التفاعلي</span>
      <h1>{esc(book_title)}</h1>
      <p>{len(chapters)} جزء بنفس ترتيب المصدر. اقرأهم بالترتيب، وعلّم على اللي خلصته، وتقدمك بيتحفظ في المتصفح.</p>
    </section>
    <section class="toc">
      <div class="toc-head"><h2>المحتويات</h2><span>CONTENTS</span></div>
      <nav>
{chr(10).join(rows)}
      </nav>
    </section>
  </main>
  <script src="../shared/interactive-engine.js"></script>
  <script>
  /* Overall progress from the localStorage key the engine uses on chapter pages. */
  (function () {{
    var state = {{ completed: {{}} }};
    try {{ state = JSON.parse(localStorage.getItem('emad_web_explainer_{pid}') || '{{"completed":{{}}}}'); }} catch (_) {{}}
    var keys = {json.dumps([c['key'] for c in chapters])};
    var done = 0;
    keys.forEach(function (k) {{
      var el = document.querySelector('[data-chapter-status="' + k + '"]');
      if (state.completed[k]) {{ done += 1; if (el) el.textContent = '✔ خلصت'; }}
    }});
    var pct = Math.round(done / keys.length * 100);
    var fill = document.querySelector('.progress-fill'); if (fill) fill.style.width = pct + '%';
    var label = document.querySelector('.progress-label'); if (label) label.textContent = pct + '% (' + done + '/' + keys.length + ')';
  }})();
  </script>
</body>
</html>
'''


def load_book(work: Path, site: Path) -> tuple[list[dict], dict, str, str]:
    """Chapters (with 'key'), images by id, project id, display title. Shared with render and the design gate."""
    chapters = json.loads((work / 'chapters.json').read_text(encoding='utf-8'))
    images = {i['id']: i for i in json.loads((work / 'images.json').read_text(encoding='utf-8'))}
    meta = json.loads((work / 'meta.json').read_text(encoding='utf-8'))
    manifest_path = site / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.is_file() else {}
    for ch in chapters:
        ch['key'] = f"ch-{ch['id']:02d}"
        ch['unit'] = meta.get('source_type', 'book')
    return chapters, images, site.name, manifest.get('title') or meta['title']


def load_media(work: Path) -> dict:
    f = work / 'media.json'
    return json.loads(f.read_text(encoding='utf-8')) if f.is_file() else {}


def used_ids(work: Path) -> set[str]:
    """Image ids the authored content points at (fig, vocab img, ex img, page), so optional images ship only when used."""
    ids: set[str] = set()
    for f in (work / 'content').glob('ch-*.json'):
        ids |= set(re.findall(r'"((?:img-\d{4})|(?:page-[a-z0-9-]+-\d{4}))"', f.read_text(encoding='utf-8')))
    return ids


def copy_used_assets(work: Path, site: Path, images: dict) -> tuple[int, int]:
    """Everything a page shows lives inside the item: required figures, used images, and every audio/video file."""
    (site / 'assets').mkdir(exist_ok=True)
    used = used_ids(work)
    copied = 0
    for im in images.values():
        if (im['decorative'] or im.get('optional')) and im['id'] not in used:
            continue
        src = work / im['file']
        dest = site / 'assets' / src.name
        if src.is_file() and (not dest.is_file() or dest.stat().st_size != src.stat().st_size):
            shutil.copy2(src, dest)
        copied += src.is_file()
    moved = 0
    media = load_media(work)
    if media:
        (site / 'media').mkdir(exist_ok=True)
        for m in media.values():
            src, dest = work / m['file'], site / m['file']
            if src.is_file() and (not dest.is_file() or dest.stat().st_size != src.stat().st_size):
                shutil.copy2(src, dest)
            moved += dest.is_file()
    return copied, moved


def chapter_titles_ar(work: Path) -> dict[int, str]:
    out: dict[int, str] = {}
    for f in sorted((work / 'content').glob('ch-*.json')):
        m = re.match(r'ch-(\d+)', f.name)
        data = json.loads(f.read_text(encoding='utf-8'))
        if m and data.get('title_ar'):
            out[int(m.group(1))] = data['title_ar']
    return out


def sync_assets(site: Path) -> None:
    """Books share one copy of the theme and scripts at <library>/shared; a book has no css/ or js/ of its own."""
    import book_library
    book_library.sync_shared(site.parent)
    for d in ('css', 'js'):
        if (site / d).is_dir():
            shutil.rmtree(site / d)


def main() -> int:
    ap = argparse.ArgumentParser(description='Scaffold chapter pages, index and assets from an extracted book.')
    ap.add_argument('work')
    ap.add_argument('site', help='Book folder created by book_init.py (inside the library)')
    ap.add_argument('--force', action='store_true', help='Kept for compatibility; pages are always regenerated from content JSON')
    ap.add_argument('--chapter', type=int, default=None, help='Only scaffold this chapter id')
    args = ap.parse_args()

    work, site = Path(args.work).expanduser().resolve(), Path(args.site).expanduser().resolve()
    if not (work / 'chapters.json').is_file() or not site.is_dir():
        sys.exit('Run book_extract.py and book_init.py first.')
    chapters, images, pid, title = load_book(work, site)
    manifest_path = site / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8')) if manifest_path.is_file() else {}

    sync_assets(site)
    (site / 'pages').mkdir(exist_ok=True)
    copied, moved = copy_used_assets(work, site, images)
    media = load_media(work)
    import book_render  # local import: book_render imports this module
    written = 0
    for ch in chapters:
        if args.chapter is not None and ch['id'] != args.chapter:
            continue
        page = chapter_page(ch, chapters, pid, title, images)
        content = book_render.load_content(work / 'content', ch['id'])
        if content is not None:
            page = book_render.render_chapter(page, ch, content, images, media)
        (site / 'pages' / f"{ch['key']}.html").write_text(page, encoding='utf-8')
        written += 1
    (site / 'index.html').write_text(index_page(chapters, pid, title, chapter_titles_ar(work)), encoding='utf-8')
    manifest.update({'id': pid, 'title': title, 'pages': ['index.html'] + [f"pages/{c['key']}.html" for c in chapters], 'book_work': str(work),
                     'chapters': sum(1 for c in chapters if not c['optional'])})
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    import book_library
    book_library.write_index(site.parent)
    print(f'Generated {written} chapter pages (chapters with content/ch-NN.json are rendered from it), copied {copied} figures into assets/'
          + (f', {moved} audio/video files into media/' if media else ''))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
