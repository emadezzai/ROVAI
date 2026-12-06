#!/usr/bin/env python3
"""Extract a whole book (PDF or EPUB) into a structured, resumable working directory.

Output layout (``--out``):
  meta.json        source, page count, extractor, warnings
  chapters.json    chapters -> sections with page ranges, word counts, image/code ids
  chapters/ch-NN.md  chapter text in reading order (page markers, headings, code fences, image markers)
  images/          every figure (raster and vector) as PNG/JPG
  images.json      id, file, page, chapter, section, size, caption, decorative flag
  code.json        every code listing: id, chapter, section, page, language guess, text
  book-map.md      human-readable map to review before building the site
  progress.json    per-chapter build status (pending|building|done)

PDF needs PyMuPDF (installed by book_setup.py); EPUB needs only the standard library.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import posixpath
import re
import sys
import zipfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

CAPTION_RE = re.compile(r'^\s*(figure|fig\.?|table|listing|exhibit|diagram|chart|شكل|جدول|صورة|مخطط)\s*[\dIVX]+[\d.\-–:]*', re.I)
OPTIONAL_RE = re.compile(r'^\s*(index|copyright|table of contents|contents|colophon|about the authors?|فهرس|المحتويات)\s*$', re.I)
BULLET_RE = re.compile(r'^\s*([•●▪◦‣∙·*\-–—]|\d{1,3}[.)])\s+')
IMG_EXT = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'}


def norm(text: str) -> str:
    return re.sub(r'[^\w]+', '', text.lower())


def slugify(text: str) -> str:
    return re.sub(r'[^a-zA-Z0-9؀-ۿ]+', '-', text.strip().lower()).strip('-')[:40] or 'book'


def words_of(text: str) -> int:
    return len(re.findall(r'\w+', text))


# --------------------------------------------------------------------------- readers
# A reader returns (stream, images, toc, page_count, page_unit, warnings).
# stream items: {"t":"text",...} | {"t":"img","id":..,"page":..} | {"t":"table","md":..,"page":..}


def save_image(data: bytes, ext: str, images: dict, seen: dict, out_dir: Path, page: int, **extra) -> str:
    digest = hashlib.sha1(data).hexdigest()
    if digest in seen:
        iid = seen[digest]
        if page not in images[iid]['pages']:
            images[iid]['pages'].append(page)
        return iid
    iid = f'img-{len(images) + 1:04d}'
    seen[digest] = iid
    fname = f'{iid}.{ext}'
    (out_dir / fname).write_bytes(data)
    images[iid] = {'id': iid, 'file': f'images/{fname}', 'page': page, 'pages': [page], 'bytes': len(data),
                   'caption': '', 'decorative': False, 'reason': '', 'kind': 'raster', **extra}
    return iid


def read_pdf(path: Path, img_dir: Path, args) -> tuple:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        sys.exit('PDF extraction needs PyMuPDF. Run: python3 scripts/book_setup.py --for book  (EPUB works without it)')
    doc = fitz.open(path)
    stream: list[dict] = []
    images: dict[str, dict] = {}
    seen: dict[str, str] = {}
    warnings: list[str] = []
    empty_pages = 0
    for pno in range(len(doc)):
        page = doc[pno]
        n = pno + 1
        H, W = page.rect.height, page.rect.width
        d = page.get_text('dict')
        extras: list[tuple[float, dict]] = []
        consumed: list = []
        raster_rects = [fitz.Rect(b['bbox']) for b in d['blocks'] if b['type'] == 1]

        try:
            for t in page.find_tables().tables:
                rows = [[(c or '').replace('\n', ' ').strip() for c in r] for r in t.extract()]
                if len(rows) >= 2 and max(len(r) for r in rows) >= 2:
                    md = '\n'.join('| ' + ' | '.join(r) + ' |' for r in rows)
                    md = md.replace('\n', '\n', 1)
                    head_sep = '| ' + ' | '.join('---' for _ in rows[0]) + ' |'
                    lines = md.split('\n')
                    lines.insert(1, head_sep)
                    extras.append((t.bbox[1], {'t': 'table', 'md': '\n'.join(lines), 'page': n}))
                    consumed.append(fitz.Rect(t.bbox))
        except Exception:
            pass

        if not args.no_vector:
            try:
                drawings = page.get_drawings()
                for r in page.cluster_drawings():
                    if r.width < 90 or r.height < 55 or (r.width > 0.97 * W and r.height > 0.97 * H):
                        continue
                    if any(r.intersects(c) for c in consumed) or any((r & x).get_area() > 0.4 * r.get_area() for x in raster_rects):
                        continue
                    if sum(1 for p in drawings if fitz.Rect(p['rect']).intersects(r)) < 4:
                        continue
                    clip = fitz.Rect(r.x0 - 6, r.y0 - 6, r.x1 + 6, r.y1 + 6) & page.rect
                    png = page.get_pixmap(clip=clip, dpi=args.dpi).tobytes('png')
                    iid = save_image(png, 'png', images, seen, img_dir, n, w=int(clip.width * args.dpi / 72), h=int(clip.height * args.dpi / 72))
                    images[iid]['kind'] = 'vector'
                    images[iid]['_rect'] = clip
                    extras.append((r.y0, {'t': 'img', 'id': iid, 'page': n}))
                    consumed.append(clip)
            except Exception as exc:  # vector detection is best effort
                warnings.append(f'page {n}: vector figure detection failed ({exc})')

        page_lines: list[dict] = []
        for b in d['blocks']:
            if b['type'] == 1:
                w, h = b.get('width', 0), b.get('height', 0)
                data, ext = b.get('image'), (b.get('ext') or 'png').lower()
                if not data:
                    continue
                try:
                    if ext not in IMG_EXT:
                        pix = fitz.Pixmap(data)
                        if pix.n - pix.alpha >= 4:
                            pix = fitz.Pixmap(fitz.csRGB, pix)
                        data, ext = pix.tobytes('png'), 'png'
                    if ext == 'jpeg':
                        ext = 'jpg'
                    iid = save_image(data, ext, images, seen, img_dir, n, w=w, h=h)
                    page_lines.append({'t': 'img', 'id': iid, 'page': n, 'y': b['bbox'][1]})
                except Exception as exc:
                    warnings.append(f'page {n}: could not extract an image ({exc})')
                continue
            for ln in b.get('lines', []):
                spans = [s for s in ln['spans'] if s['text']]
                text_all = ''.join(s['text'] for s in spans)
                if not text_all.strip():
                    continue
                x0, y0, x1, y1 = ln['bbox']
                center = fitz.Point((x0 + x1) / 2, (y0 + y1) / 2)
                if any(c.contains(center) for c in consumed if c not in [images[i].get('_rect') for i in images]):
                    continue  # inside a table: already rendered as markdown
                inner = next((i for i in images.values() if i.get('_rect') is not None and i['page'] == n and i['_rect'].contains(center)), None)
                if inner is not None:
                    inner.setdefault('inner_text', []).append(text_all.strip())
                    continue
                mono_chars = sum(len(s['text'].strip()) for s in spans if s['flags'] & 8)
                all_chars = sum(len(s['text'].strip()) for s in spans) or 1
                mono = mono_chars / all_chars >= 0.7
                if mono:
                    text = text_all.rstrip()
                else:
                    text = ''.join(f"`{s['text'].strip()}`" if s['flags'] & 8 and s['text'].strip() else s['text'] for s in spans).strip()
                top = max(spans, key=lambda s: len(s['text']))
                bold_chars = sum(len(s['text']) for s in spans if s['flags'] & 16 or 'bold' in s['font'].lower())
                page_lines.append({
                    't': 'text', 'text': text, 'size': round(top['size'], 1), 'bold': bold_chars >= 0.6 * len(text_all),
                    'mono': mono, 'x': x0, 'y': y0, 'h': max(y1 - y0, 1.0), 'page': n,
                    'margin': y0 < 0.07 * H or y1 > 0.93 * H,
                })
        if sum(1 for x in page_lines if x['t'] == 'text') == 0:
            empty_pages += 1
        for y, item in extras:  # splice tables / vector figures at their vertical position
            pos = next((i for i, x in enumerate(page_lines) if x['y'] > y + 1), len(page_lines))
            item['y'] = y
            page_lines.insert(pos, item)
        stream.extend(page_lines)
    if len(doc) and empty_pages / len(doc) > 0.3:
        warnings.append(f'{empty_pages}/{len(doc)} pages have no text layer: this looks scanned. Run `ocrmypdf` on the PDF first, then re-extract.')
    toc = [(lvl, title.strip(), pg) for lvl, title, pg in doc.get_toc(simple=True)] or None
    for i in images.values():
        i.pop('_rect', None)
    return stream, images, toc, len(doc), 'pdf-page', warnings


class EpubDoc(HTMLParser):
    BLOCK = {'p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'tr', 'blockquote', 'figcaption', 'dt', 'dd', 'section', 'article', 'br'}
    HSIZE = {'h1': 24.0, 'h2': 18.0, 'h3': 14.0, 'h4': 12.0, 'h5': 11.0, 'h6': 11.0}

    SKIP = {'script', 'style', 'head', 'noscript', 'svg', 'template'}

    def __init__(self, loader, page_no: int, img_dir: Path, images: dict, seen: dict, skip_extra: set[str] | None = None):
        """loader(src) -> (bytes, ext) or None resolves an <img src> relative to the document."""
        super().__init__(convert_charrefs=True)
        self.loader, self.n, self.img_dir, self.images, self.seen = loader, page_no, img_dir, images, seen
        self.skip_tags = self.SKIP | (skip_extra or set())
        self.out: list[dict] = []
        self.buf: list[str] = []
        self.tag_stack: list[str] = []
        self.skip = 0
        self.pre = False
        self.cur_size = 10.0
        self.row: list[str] | None = None
        self.table_rows: list[list[str]] = []
        self.cell: list[str] | None = None

    def flush(self):
        text = ''.join(self.buf)
        self.buf = []
        if self.pre:
            for ln in text.split('\n'):
                if ln.strip():
                    self.out.append({'t': 'text', 'text': ln.rstrip(), 'size': 10.0, 'bold': False, 'mono': True, 'x': 0.0 + (len(ln) - len(ln.lstrip())) * 6, 'y': 0, 'h': 12, 'page': self.n, 'margin': False})
            return
        text = re.sub(r'\s+', ' ', text).strip()
        if text:
            tag = next((t for t in reversed(self.tag_stack) if t in self.HSIZE), None)
            self.out.append({'t': 'text', 'text': text, 'size': self.HSIZE.get(tag, 10.0), 'bold': tag is not None, 'mono': False, 'x': 0.0, 'y': 0, 'h': 12, 'page': self.n, 'margin': False, 'para': True})

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in self.skip_tags:
            if tag not in ('img', 'br', 'hr', 'meta', 'link', 'input'):
                self.skip += 1
            return
        if self.skip:
            return
        if tag in self.BLOCK:
            self.flush()
        if tag == 'pre':
            self.pre = True
        if tag == 'table':
            self.table_rows = []
        if tag == 'tr':
            self.row = []
        if tag in ('td', 'th'):
            self.cell = []
        if tag == 'code' and not self.pre:
            self.buf.append('`')
        if tag in ('img', 'image'):
            src = a.get('data-src') or a.get('src') or a.get('xlink:href') or a.get('href')
            if not src and a.get('srcset'):
                src = a['srcset'].split(',')[0].split()[0]
            if src:
                self.add_image(src, a.get('alt', ''))
        if tag not in ('br', 'img', 'image', 'hr', 'meta', 'link'):
            self.tag_stack.append(tag)

    def handle_endtag(self, tag):
        if tag in self.skip_tags:
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag in ('td', 'th') and self.cell is not None and self.row is not None:
            self.row.append(re.sub(r'\s+', ' ', ''.join(self.cell)).strip())
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.table_rows.append(self.row)
            self.row = None
        elif tag == 'table' and self.table_rows:
            rows = [r for r in self.table_rows if any(r)]
            if len(rows) >= 2:
                lines = ['| ' + ' | '.join(r) + ' |' for r in rows]
                lines.insert(1, '| ' + ' | '.join('---' for _ in rows[0]) + ' |')
                self.out.append({'t': 'table', 'md': '\n'.join(lines), 'page': self.n, 'y': 0})
            self.table_rows = []
        if tag == 'code' and not self.pre:
            self.buf.append('`')
        if tag in self.BLOCK:
            self.flush()
        if tag == 'pre':
            self.pre = False
        if self.tag_stack and tag in self.tag_stack:
            while self.tag_stack and self.tag_stack.pop() != tag:
                pass

    def handle_data(self, data):
        if self.skip:
            return
        if self.cell is not None:
            self.cell.append(data)
            return
        if self.row is not None:
            return
        self.buf.append(data)

    def add_image(self, src: str, alt: str):
        self.flush()
        if src.startswith('data:'):
            return
        got = self.loader(src)
        if not got:
            return
        data, ext = got
        ext = ext.lower().replace('jpeg', 'jpg')
        if ext not in IMG_EXT or not data:
            return
        iid = save_image(data, ext, self.images, self.seen, self.img_dir, self.n, w=0, h=0)
        self.images[iid]['caption'] = self.images[iid]['caption'] or alt.strip()
        self.out.append({'t': 'img', 'id': iid, 'page': self.n, 'y': 0})


def read_epub(path: Path, img_dir: Path, args) -> tuple:
    zf = zipfile.ZipFile(path)
    container = zf.read('META-INF/container.xml').decode('utf-8', 'replace')
    opf_path = re.search(r'full-path="([^"]+)"', container).group(1)
    opf = zf.read(opf_path).decode('utf-8', 'replace')
    base = posixpath.dirname(opf_path)
    manifest = {m.group(1): m.group(2) for m in re.finditer(r'<item\b[^>]*?\bid="([^"]+)"[^>]*?\bhref="([^"]+)"', opf)}
    manifest.update({m.group(2): m.group(1) for m in re.finditer(r'<item\b[^>]*?\bhref="([^"]+)"[^>]*?\bid="([^"]+)"', opf) if m.group(2) not in manifest})
    spine = re.findall(r'<itemref\b[^>]*?\bidref="([^"]+)"', opf)
    stream: list[dict] = []
    images: dict[str, dict] = {}
    seen: dict[str, str] = {}
    for i, idref in enumerate(spine, 1):
        href = manifest.get(idref)
        if not href or not href.lower().endswith(('.xhtml', '.html', '.htm')):
            continue
        full = posixpath.normpath(posixpath.join(base, href))

        def loader(src: str, _doc=full):
            if src.startswith(('http://', 'https://')):
                return None
            path = posixpath.normpath(posixpath.join(posixpath.dirname(_doc), src.split('#')[0]))
            try:
                return zf.read(path), path.rsplit('.', 1)[-1]
            except KeyError:
                return None
        parser = EpubDoc(loader, i, img_dir, images, seen)
        parser.feed(zf.read(full).decode('utf-8', 'replace'))
        parser.flush()
        stream.extend(parser.out)
    return stream, images, None, len(spine), 'epub-spine-document', []


# --------------------------------------------------------------------------- structure


def drop_margins(stream: list[dict]) -> list[dict]:
    margin_counts = Counter(norm(re.sub(r'\d+', '', x['text'])) for x in stream if x['t'] == 'text' and x.get('margin'))
    kept = []
    for x in stream:
        if x['t'] == 'text' and x.get('margin'):
            if not re.search(r'[^\W\d_]', x['text']) or margin_counts[norm(re.sub(r'\d+', '', x['text']))] >= 3:
                continue
        kept.append(x)
    return kept


def body_font_size(stream: list[dict]) -> float:
    c: Counter = Counter()
    for x in stream:
        if x['t'] == 'text' and not x['mono']:
            c[x['size']] += len(x['text'])
    return c.most_common(1)[0][0] if c else 10.0


def find_headings(stream: list[dict], body: float) -> list[dict]:
    """Heading candidates by font size/weight. Adjacent lines of one class merge (multi-line titles)."""
    repeated = Counter(norm(x['text']) for x in stream if x['t'] == 'text')
    heads: list[dict] = []
    for i, x in enumerate(stream):
        if x['t'] != 'text' or x['mono'] or len(x['text']) > 120 or not re.search(r'[^\W\d_]', x['text']):
            continue
        if CAPTION_RE.match(x['text']) or repeated[norm(x['text'])] >= 4:
            continue
        big = x['size'] >= body * 1.2
        boldish = x['bold'] and x['size'] >= body * 1.05 and len(x['text']) <= 80 and not re.search(r'[.,;:]$', x['text']) and len(x['text'].split()) <= 12
        if not (big or boldish):
            continue
        cls = (round(x['size'] * 2) / 2, x['bold'])
        prev = heads[-1] if heads else None
        if prev and prev['cls'] == cls and prev['end'] == i - 1 and prev['page'] == x['page']:
            prev['title'] += ' ' + x['text']
            prev['end'] = i
            continue
        heads.append({'cls': cls, 'title': x['text'], 'start': i, 'end': i, 'page': x['page']})
    return heads


def plan_levels(heads: list[dict], pages: int) -> tuple[dict, dict]:
    counts = Counter(h['cls'] for h in heads)
    ordered = sorted(counts, key=lambda c: (-c[0], not c[1]))
    chapter_cls = next((c for c in ordered if counts[c] >= 3), None) or next((c for c in ordered if counts[c] >= 2), None)
    levels: dict = {}
    if chapter_cls is not None:
        levels[chapter_cls] = 1
        smaller = [c for c in ordered if (c[0], not c[1]) > (chapter_cls[0], not chapter_cls[1])]
        smaller = [c for c in ordered if c != chapter_cls and (c[0] < chapter_cls[0] or (c[0] == chapter_cls[0] and not c[1]))]
        for lvl, c in enumerate(smaller[:2], 2):
            levels[c] = lvl
    return levels, counts


def toc_boundaries(toc: list[tuple], stream: list[dict], first_idx: dict[int, int], max_page: int) -> list[dict]:
    level_counts = Counter(l for l, _, _ in toc)
    chap_level = next((l for l in sorted(level_counts) if level_counts[l] >= 3), min(level_counts))
    bounds: list[dict] = []
    last_idx = 0
    for lvl, title, page in toc:
        if lvl < chap_level or page < 1:
            continue
        page = min(page, max_page)
        lo = first_idx.get(page)
        if lo is None:
            nxt = [p for p in first_idx if p >= page]
            lo = first_idx[min(nxt)] if nxt else len(stream)
        hi_page = next((p for p in range(page + 1, max_page + 2) if p in first_idx), None)
        hi = first_idx[hi_page] if hi_page else len(stream)
        nt, hit, span = norm(title), None, 1
        for k in range(lo, min(hi, len(stream))):
            if stream[k]['t'] != 'text':
                continue
            for w in (1, 2, 3):
                parts = [s['text'] for s in stream[k:k + w] if s['t'] == 'text']
                nl = norm(' '.join(parts))
                if len(nl) >= 4 and (nl == nt or (len(nl) >= 8 and (nt.startswith(nl) or nl.startswith(nt))) or nt.endswith(nl)):
                    hit, span = k, w
                    break
            if hit is not None:
                break
        idx = hit if hit is not None else lo
        idx = max(idx, last_idx)
        last_idx = idx
        bounds.append({'level': min(lvl - chap_level + 1, 3), 'title': title, 'idx': idx, 'span': span if hit is not None else 0, 'page': page})
    return bounds


def heading_boundaries(heads: list[dict], levels: dict) -> list[dict]:
    return [{'level': levels[h['cls']], 'title': h['title'], 'idx': h['start'], 'span': h['end'] - h['start'] + 1, 'page': h['page']}
            for h in heads if h['cls'] in levels]


def manual_boundaries(spec: list[dict], first_idx: dict[int, int], stream_len: int) -> list[dict]:
    bounds = []
    for ch in spec:
        bounds.append({'level': 1, 'title': ch['title'], 'idx': first_idx.get(ch['start_page'], stream_len), 'span': 0, 'page': ch['start_page']})
        for sec in ch.get('sections', []):
            bounds.append({'level': 2, 'title': sec['title'], 'idx': first_idx.get(sec['start_page'], stream_len), 'span': 0, 'page': sec['start_page']})
    return sorted(bounds, key=lambda b: b['idx'])


def fallback_boundaries(first_idx: dict[int, int], pages: int, size: int) -> list[dict]:
    return [{'level': 1, 'title': f'Part {k // size + 1} (pages {k + 1}-{min(k + size, pages)})', 'idx': first_idx.get(k + 1, 0), 'span': 0, 'page': k + 1}
            for k in range(0, pages, size) if first_idx.get(k + 1) is not None]


# --------------------------------------------------------------------------- rendering


def guess_language(code: str) -> str:
    rules = [
        ('python', r'^\s*(def |import |from \w+ import |class \w+.*:|print\(|if __name__)'),
        ('javascript', r'(\bfunction\b|\bconst\b|\blet\b|=>|console\.log|require\()'),
        ('html', r'^\s*<(!DOCTYPE|html|div|body|head|span|script|p|ul)\b'),
        ('css', r'^\s*[.#\w-]+\s*\{[^}]*:|^\s*[\w-]+:\s*[^;]+;'),
        ('sql', r'^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE)\b'),
        ('bash', r'^\s*(\$ |sudo |cd |npm |pip |git |docker |curl )'),
        ('java', r'(public (static )?(class|void)|System\.out\.)'),
        ('c', r'(#include|int main\(|printf\()'),
        ('xml', r'^\s*<\?xml|<record\b|<odoo>'),
    ]
    for lang, pat in rules:
        if re.search(pat, code, re.M | re.I):
            return lang
    return 'text'


def render_slice(items: list[dict], stream_base: int, drop: set[int], sub_heading: dict[int, int]) -> tuple[str, list[str], list[dict]]:
    """Render stream items to markdown. Returns (md, image_ids, raw_code_blocks)."""
    out: list[str] = []
    para: list[str] = []
    code: list[dict] = []
    code_blocks: list[dict] = []
    img_ids: list[str] = []
    prev: dict | None = None

    def flush_para():
        nonlocal para
        if para:
            out.append('\n'.join(para) if all(BULLET_RE.match(p) for p in para) else ' '.join(para))
            para = []

    def flush_code():
        nonlocal code
        if not code:
            return
        if len(code) == 1 and len(code[0]['text']) < 30:
            para.append('`' + code[0]['text'].strip() + '`')
        else:
            size = min(c['size'] for c in code if c['size'])
            minx = min(c['x'] for c in code)
            lines, last = [], None
            for c in code:
                if last is not None and last['page'] == c['page'] and c['y'] - last['y'] > last['h'] * 1.8 and c['y'] > 0:
                    lines.append('')
                lead = len(c['text']) - len(c['text'].lstrip())
                indent = max(int(round((c['x'] - minx) / (size * 0.6))) if size else 0, lead)
                lines.append(' ' * indent + c['text'].lstrip())
                last = c
            body = '\n'.join(lines).strip('\n')
            code_blocks.append({'page': code[0]['page'], 'text': body})
            flush_para()
            out.append(f'@@CODE{len(code_blocks) - 1}@@')
        code = []

    for off, it in enumerate(items):
        gi = stream_base + off
        if gi in drop:
            continue
        if it['t'] == 'img':
            flush_code(); flush_para()
            img_ids.append(it['id'])
            out.append(f"[[IMG {it['id']}]]")
            prev = None
            continue
        if it['t'] == 'table':
            flush_code(); flush_para()
            out.append(it['md'])
            prev = None
            continue
        if gi in sub_heading:
            flush_code(); flush_para()
            out.append('#' * (sub_heading[gi] + 1) + ' ' + it['text'])
            prev = None
            continue
        if it['mono']:
            flush_para()
            code.append(it)
            prev = it
            continue
        flush_code()
        text = it['text']
        if CAPTION_RE.match(text):
            flush_para()
            out.append(f'> Caption: {text}')
            prev = None
            continue
        new_para = prev is None or prev.get('mono') or (it['page'] == prev['page'] and it['y'] - prev['y'] > prev['h'] * 1.9 and it['y'] > 0) \
            or bool(BULLET_RE.match(text)) or (it.get('para') and prev.get('para'))
        if new_para:
            flush_para()
            para.append(text)
        elif para and para[-1].endswith('-') and text[:1].islower():
            para[-1] = para[-1][:-1] + text
        elif para:
            para[-1] += ' ' + text
        else:
            para.append(text)
        prev = it
    flush_code(); flush_para()
    return '\n\n'.join(out), img_ids, code_blocks


# --------------------------------------------------------------------------- main pipeline


def build(stream: list[dict], images: dict, toc, page_count: int, args) -> tuple[list[dict], list[dict], list[str]]:
    warnings: list[str] = []
    stream = drop_margins(stream)
    body = body_font_size(stream)
    first_idx: dict[int, int] = {}
    for i, x in enumerate(stream):
        first_idx.setdefault(x['page'], i)
    heads = find_headings(stream, body)
    levels, _ = plan_levels(heads, page_count)

    if args.chapters_json:
        bounds = manual_boundaries(json.loads(Path(args.chapters_json).read_text(encoding='utf-8')), first_idx, len(stream))
        mode = 'manual'
    elif toc and len(toc) >= 3:
        bounds = toc_boundaries(toc, stream, first_idx, page_count)
        mode = 'toc'
    elif levels:
        bounds = heading_boundaries(heads, levels)
        mode = 'headings'
    else:
        bounds = fallback_boundaries(first_idx, page_count, args.fallback_pages)
        mode = 'fallback'
        warnings.append(f'No chapter structure detected: split into {args.fallback_pages}-page parts. Review book-map.md and pass --chapters-json to fix.')
    warnings.append(f'structure source: {mode}')

    consumed: set[int] = set()
    for b in bounds:
        for k in range(b['idx'], b['idx'] + max(b.get('span', 0), 0)):
            consumed.add(k)
    sub_heading: dict[int, int] = {}
    bound_idx = {b['idx'] for b in bounds if b['level'] <= 2}
    if mode in ('toc', 'headings'):
        for b in bounds:
            if b['level'] >= 3:
                sub_heading[b['idx']] = 2
        if mode == 'headings':
            for h in heads:
                if h['cls'] not in levels and h['start'] not in bound_idx:
                    sub_heading[h['start']] = 2
                    consumed.difference_update(range(h['start'], h['end'] + 1))
    chapters, codes = assemble(stream, bounds, consumed, sub_heading)
    return chapters, codes, warnings


def assemble(stream: list[dict], bounds: list[dict], consumed: set[int], sub_heading: dict[int, int]) -> tuple[list[dict], list[dict]]:
    """Cut the stream at level-1 (chapter) and level-2 (section) boundaries and render each piece to markdown.
    Shared by every source type: books, articles, docs sites, videos and course folders."""
    chapter_bounds = [b for b in bounds if b['level'] == 1]
    if not chapter_bounds:
        chapter_bounds = [{'level': 1, 'title': 'Book', 'idx': 0, 'span': 0, 'page': 1}]
    section_bounds = [b for b in bounds if b['level'] == 2]

    chapters: list[dict] = []
    codes: list[dict] = []
    edges = [b['idx'] for b in chapter_bounds] + [len(stream)]
    if edges[0] > 0:
        chapter_bounds = [{'level': 1, 'title': 'Front matter', 'idx': 0, 'span': 0, 'page': 1, 'front': True}] + chapter_bounds
        edges = [0] + edges
    code_counter = 0
    for ci, cb in enumerate(chapter_bounds):
        lo, hi = edges[ci], edges[ci + 1]
        if hi <= lo and not cb.get('front'):
            continue
        cid = ci if chapter_bounds[0].get('front') else ci + 1
        secs = [b for b in section_bounds if lo <= b['idx'] < hi and b['idx'] > lo]
        lead = next((b for b in section_bounds if b['idx'] == lo), None)  # a section that starts with the chapter
        cuts = [(lo, lead)] + [(b['idx'], b) for b in secs] + [(hi, None)]
        sections: list[dict] = []
        md_parts: list[str] = []
        for si in range(len(cuts) - 1):
            a, z = cuts[si][0], cuts[si + 1][0]
            sb = cuts[si][1]
            text_md, img_ids, raw_codes = render_slice(stream[a:z], a, consumed, sub_heading)
            sid = f'{cid}.{si}'
            title = sb['title'] if sb else ('Introduction' if secs else cb['title'])
            code_ids: list[str] = []
            for bi, blk in enumerate(raw_codes):
                code_counter += 1
                kid = f'code-{code_counter:04d}'
                code_ids.append(kid)
                codes.append({'id': kid, 'chapter': cid, 'section': sid, 'page': blk['page'], 'language': guess_language(blk['text']),
                              'lines': blk['text'].count('\n') + 1, 'text': blk['text']})
                text_md = text_md.replace(f"@@CODE{bi}@@", f"```{codes[-1]['language']}\n[[{kid}]]\n{blk['text']}\n```")
            prose = re.sub(r'```.*?```', '', text_md, flags=re.S)
            wcount = words_of(re.sub(r'\[\[IMG[^\]]*\]\]', '', prose))
            pages_in = [x['page'] for x in stream[a:z] if 'page' in x]
            if not pages_in and not text_md.strip():
                continue
            if sb is None and secs and wcount < 40 and not img_ids and not code_ids and si == 0:
                continue
            sections.append({'id': sid, 'title': title, 'start_page': min(pages_in) if pages_in else cb['page'], 'end_page': max(pages_in) if pages_in else cb['page'],
                             'words': wcount, 'images': img_ids, 'code': code_ids})
            md_parts.append(f'## [{sid}] {title}\n\n{text_md}'.rstrip())
        if not sections:
            continue
        chapter_md = f"# [{cid}] {cb['title']}\n\n" + '\n\n'.join(md_parts) + '\n'
        pages_all = [s['start_page'] for s in sections] + [s['end_page'] for s in sections]
        chapters.append({
            'id': cid, 'title': cb['title'], 'start_page': min(pages_all), 'end_page': max(pages_all),
            'words': sum(s['words'] for s in sections), 'sections': sections,
            'optional': bool(cb.get('front') or OPTIONAL_RE.match(cb['title'])), 'markdown': chapter_md,
        })
    return chapters, codes


def flag_images(images: dict, chapters: list[dict], stream: list[dict], min_px: int) -> None:
    for ch in chapters:
        for s in ch['sections']:
            for iid in s['images']:
                images[iid].setdefault('chapter', ch['id'])
                images[iid].setdefault('section', s['id'])
    items = [x for x in stream if x['t'] in ('img', 'text')]
    for i, x in enumerate(items):
        if x['t'] != 'img' or images[x['id']]['caption']:
            continue
        around = [y for y in items[i + 1:i + 4] if y['t'] == 'text' and y['page'] == x['page']] + \
                 [y for y in reversed(items[max(0, i - 3):i]) if y['t'] == 'text' and y['page'] == x['page']]
        cap = next((y['text'] for y in around if CAPTION_RE.match(y['text'])), '')
        images[x['id']]['caption'] = cap
    for k, (iid, im) in enumerate(images.items()):
        im.setdefault('chapter', None)
        im.setdefault('section', None)
        w, h = im.get('w') or 0, im.get('h') or 0
        if len(im['pages']) >= 3:
            im['decorative'], im['reason'] = True, f"repeats on {len(im['pages'])} pages (logo/ornament)"
        elif w and h and (w < min_px or h < min_px) and not (im['caption'] or '').strip():
            im['decorative'], im['reason'] = True, f'tiny ({w}x{h}px)'
        elif not (w and h) and im['bytes'] < 600:
            im['decorative'], im['reason'] = True, 'tiny file'


def write_outputs(out: Path, src: Path, chapters, codes, images, stream, meta, warnings):
    (out / 'chapters').mkdir(parents=True, exist_ok=True)
    for ch in chapters:
        md = ch.pop('markdown')
        for iid in re.findall(r'\[\[IMG (img-\d+)\]\]', md):
            im = images[iid]
            tag = f"[[IMG {iid} | p.{im['page']} | {im['kind']}{' | DECORATIVE' if im['decorative'] else ''}"
            tag += f" | {im['caption']}]]" if im['caption'] else ']]'
            md = md.replace(f'[[IMG {iid}]]', tag)
        ch['file'] = f"chapters/ch-{ch['id']:02d}.md"
        (out / ch['file']).write_text(md, encoding='utf-8')
    (out / 'chapters.json').write_text(json.dumps(chapters, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (out / 'images.json').write_text(json.dumps(list(images.values()), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (out / 'code.json').write_text(json.dumps(codes, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    meta['warnings'] = warnings
    (out / 'meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    prog = out / 'progress.json'
    if not prog.exists():
        prog.write_text(json.dumps({str(c['id']): 'pending' for c in chapters}, indent=2) + '\n', encoding='utf-8')
    real = [i for i in images.values() if not i['decorative']]
    lines = [f"# Book map: {meta['title']}", '',
             f"Source: `{src.name}` · {meta['pages']} {meta['page_unit']}s · {sum(c['words'] for c in chapters):,} words · {len(real)} figures · {len(codes)} code listings", '',
             '| # | Chapter | Pages | Words | Sections | Figures | Code | Optional |', '|---|---|---|---|---|---|---|---|']
    for c in chapters:
        nimg = sum(len([i for i in s['images'] if not images[i]['decorative']]) for s in c['sections'])
        ncode = sum(len(s['code']) for s in c['sections'])
        lines.append(f"| {c['id']} | {c['title']} | {c['start_page']}-{c['end_page']} | {c['words']:,} | {len(c['sections'])} | {nimg} | {ncode} | {'yes' if c['optional'] else ''} |")
    lines += ['', '## Sections', '']
    for c in chapters:
        lines.append(f"### {c['id']}. {c['title']}")
        for s in c['sections']:
            lines.append(f"- `{s['id']}` {s['title']} (p.{s['start_page']}-{s['end_page']}, {s['words']} words, {len(s['images'])} img, {len(s['code'])} code)")
        lines.append('')
    if warnings:
        lines += ['## Warnings', ''] + [f'- {w}' for w in warnings] + ['']
    (out / 'book-map.md').write_text('\n'.join(lines), encoding='utf-8')


def main() -> int:
    ap = argparse.ArgumentParser(description='Extract a PDF/EPUB book into chapters, sections, images and code listings.')
    ap.add_argument('book', help='Path to .pdf or .epub')
    ap.add_argument('--out', default=None, help='Working directory (default: ./book-work/<slug>)')
    ap.add_argument('--title', default=None)
    ap.add_argument('--chapters-json', default=None, help='Manual structure override: [{"title","start_page","sections":[{"title","start_page"}]}]')
    ap.add_argument('--fallback-pages', type=int, default=20)
    ap.add_argument('--min-image-px', type=int, default=60)
    ap.add_argument('--dpi', type=int, default=170, help='Render DPI for vector figures')
    ap.add_argument('--no-vector', action='store_true', help='Skip vector figure rendering')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    src = Path(args.book).expanduser().resolve()
    if not src.is_file():
        sys.exit(f'Book not found: {src}')
    out = Path(args.out).expanduser().resolve() if args.out else Path.cwd() / 'book-work' / slugify(src.stem)
    (out / 'images').mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower()
    if ext == '.pdf':
        stream, images, toc, pages, unit, warnings = read_pdf(src, out / 'images', args)
    elif ext == '.epub':
        stream, images, toc, pages, unit, warnings = read_epub(src, out / 'images', args)
    else:
        sys.exit('Unsupported format. Use .pdf or .epub (convert other formats with calibre `ebook-convert`).')
    if not any(x['t'] == 'text' for x in stream):
        sys.exit('No text found. If this is a scanned book, run `ocrmypdf in.pdf out.pdf` first.')
    stream_clean = drop_margins(stream)
    chapters, codes, w2 = build(stream, images, toc, pages, args)
    flag_images(images, chapters, stream_clean, args.min_image_px)
    meta = {'title': args.title or src.stem, 'source': str(src), 'format': ext.lstrip('.'), 'pages': pages, 'page_unit': unit,
            'extractor': 'pymupdf' if ext == '.pdf' else 'epub-stdlib', 'chapters': len(chapters)}
    write_outputs(out, src, chapters, codes, images, stream_clean, meta, warnings + w2)
    summary = {'out': str(out), 'chapters': len(chapters), 'sections': sum(len(c['sections']) for c in chapters), 'images': len(images),
               'figures_required': sum(1 for i in images.values() if not i['decorative']), 'code_blocks': len(codes), 'warnings': warnings + w2}
    print(json.dumps(summary, ensure_ascii=False, indent=2) if args.json else
          f"Extracted {summary['chapters']} chapters, {summary['sections']} sections, {summary['figures_required']} figures, {summary['code_blocks']} code listings -> {out}\nReview: {out / 'book-map.md'}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
