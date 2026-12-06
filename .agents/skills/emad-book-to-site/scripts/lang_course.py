#!/usr/bin/env python3
"""Language courses (English through Egyptian Arabic): one level = one all-in-one interactive book.

A language course folder holds some of: Student's Book (SB), Workbook (WB), answer keys, Teacher's Book (TB),
class audio, workbook audio, videos + video scripts, worksheets, tests (+ test audio), wordlists. Courses differ
in which parts exist and how folders are named, so everything here is role-based and nothing is required except
a Student's Book (or another main book PDF).

Commands
  scan    COURSE_DIR                    list the levels and the role of every file (what exists, what is missing)
  extract LEVEL_DIR --out WORK          copy EVERYTHING the site needs into WORK (page renders, page text, audio,
                                        video, docx text) and propose WORK/course-map.json. After this the source
                                        folder may be deleted: nothing later reads it again.
  build   WORK                          turn the confirmed course-map.json into the standard work-dir files
                                        (chapters.json, chapters/ch-NN.md, images.json, media.json, ...)
  crop    WORK --doc sb --page 12 --box x0,y0,x1,y1 [--section 1.2] [--site ITEM]
                                        cut a figure out of a stored page render (box = fractions 0..1 of the page)
  pages   WORK --doc sb --from 10 --to 13
                                        print the stored page image paths and text, to read a lesson exactly
  audit   WORK --section 1.1            side by side: every lettered exercise, track and page of the source part
                                        versus what the authored blocks cover (for the reviewer pass)

A unit is a chapter; its lesson, Café/video, review and test parts are sections. Each section joins, by lesson
id (e.g. "1.2"), the SB pages, the matching WB pages, TB notes, key pages, hub pages at the back of the book
(grammar/vocabulary/communication hubs, audio scripts), and every audio/video file that belongs to it.
The map is a proposal: open the page renders, fix it, then set "confirmed": true and run build.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import unicodedata
import zipfile
from pathlib import Path

PDF_EXT = {'.pdf'}
DOC_EXT = {'.docx'}
AUDIO_EXT = {'.mp3', '.m4a', '.wav', '.ogg', '.aac'}
VIDEO_EXT = {'.mp4', '.m4v', '.webm', '.mov'}
TEXT_EXT = {'.txt', '.md'}
LESSON_RE = re.compile(r'^\s*(\d{1,2})\.(\d{1,2})(?!\d)(?:\s|[A-Za-z’\'"(]|$)')
LESSON_ANY_RE = re.compile(r'(?:Lesson\s+)(\d{1,2})\.(\d{1,2})(?!\d)')
TRACK_RE = re.compile(r'(?:Track|Audio|CD\d*)[ _-]*(\d{1,2})[._-](\d{1,3})', re.I)
UNIT_IN_NAME = re.compile(r'(?:^|[^a-z])(?:u|unit)[ _-]?(\d{1,2})(?!\d)', re.I)
RANGE_IN_NAME = re.compile(r'(\d{1,2})\s*[–-]\s*(\d{1,2})')
EX_LINE = re.compile(r'^\s*([A-H])(?:\s+|(?=[A-Z]{2}))([A-Z][A-Za-z’\']+)')
POS = {'noun', 'verb', 'adjective', 'adverb', 'phrase', 'preposition', 'pronoun', 'determiner', 'conjunction',
       'exclamation', 'phrasal verb', 'noun phrase', 'verb phrase', 'adj', 'n', 'v', 'adv', 'modal verb', 'number'}
NOISE_LINE = re.compile(r'(Published by|photocopied|Teacher’s Resource Center|www\.|©|Springer Nature)', re.I)


def norm(s: str) -> str:
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def need_pymupdf():
    try:
        import pymupdf  # noqa: F401
        return pymupdf
    except ImportError:
        try:
            import fitz as pymupdf  # older PyMuPDF
            return pymupdf
        except ImportError:
            sys.exit('Language courses need PyMuPDF. Run: python3 scripts/book_setup.py --for language')


# --------------------------------------------------------------------------------------------- roles

def role_of(rel: str) -> str | None:
    """Role of one file from its path relative to the level folder. None = not part of the course."""
    p = rel.replace('\\', '/')
    low = norm(p)
    name = norm(Path(p).stem)
    ext = Path(p).suffix.lower()
    parts = [norm(x) for x in p.split('/')[:-1]]
    in_dir = lambda *keys: any(any(k == x or x.startswith(k + ' ') or x.endswith(' ' + k) or k in x.split() for k in keys) for x in parts)  # noqa: E731
    is_key = bool(re.search(r'\b(keys?|answer ?keys?|answers?)\b', name))
    if ext in AUDIO_EXT:
        if in_dir('tests', 'test', 'exams', 'exam') or re.search(r'\b(test|ect|mct|skills|exam)\b', name):
            return 'test_audio'
        if in_dir('workbook audio', 'workbook', 'wb audio') or re.search(r'\bwb\b|workbook', name):
            return 'wb_audio'
        return 'sb_audio'
    if ext in VIDEO_EXT:
        return 'video'
    if ext not in PDF_EXT | DOC_EXT | TEXT_EXT:
        return None
    if ext in TEXT_EXT:
        return None  # notes made by people or tools are not the course
    if in_dir('tests', 'test', 'exams', 'exam') or re.search(r'\b(progress test|unit test|ect|mct|skills units?|tests?)\b', name):
        if re.search(r'answer|key', name):
            return 'test_key'
        if re.search(r'audio ?scripts?', name):
            return 'test_script'
        if re.search(r'mapping', name):
            return None
        return 'test'
    if re.search(r'audio ?scripts?|tapescripts?|transcripts?', name):
        return 'wb_script' if (in_dir('workbook audio', 'workbook', 'wb audio') or re.search(r'\bwb\b|workbook', name)) else 'sb_script'
    if re.search(r'video ?scripts?', name) or (in_dir('video') and re.search(r'scripts?', name)):
        return 'video_script'
    if 'video' in low and (in_dir('worksheets', 'worksheet') or 'worksheet' in name):
        return 'video_worksheet_key' if is_key else 'video_worksheet'
    if in_dir('video'):
        return 'worksheet_key' if is_key else 'worksheet'
    if in_dir('worksheets', 'worksheet', 'photocopiables', 'resources') or 'worksheet' in name:
        return 'worksheet_key' if is_key else 'worksheet'
    if re.search(r'word ?lists?', low):
        return 'wordlist'
    if in_dir('teachers book', 'teacher s book', 'teacher book', 'teachers', 'tb') or re.search(r'\b(tb|teacher s book|teachers book|teacher book)\b', name):
        return 'tb' if not re.search(r'cefr|mapping', name) else None
    if re.search(r'\b(wb|workbook|work book|activity book)\b', name):
        return 'wb_key' if is_key else 'wb'
    if re.search(r'\b(sb|student s book|students book|student book|coursebook|course book|book)\b', name):
        return 'sb_key' if is_key else 'sb'
    return 'other'


def scan_level(level: Path) -> dict:
    files: dict[str, list[str]] = {}
    ignored: list[str] = []
    for f in sorted(level.rglob('*')):
        if not f.is_file() or any(part.startswith('.') for part in f.relative_to(level).parts):
            continue
        rel = str(f.relative_to(level))
        if f.suffix.lower() == '.zip':
            ignored.append(rel + ' (zip: unzip it into the level folder to include it)')
            continue
        r = role_of(rel)
        if r is None:
            ignored.append(rel)
            continue
        files.setdefault(r, []).append(rel)
    return {'level': level.name, 'path': str(level), 'files': files, 'ignored': ignored}


def find_levels(course: Path) -> list[Path]:
    """A level folder is any folder that directly holds a main book PDF (SB). The course root itself counts."""
    out = []
    for d in [course] + sorted(p for p in course.rglob('*') if p.is_dir() and not any(x.startswith('.') for x in p.relative_to(course).parts)):
        if any(role_of(f.name) == 'sb' for f in d.iterdir() if f.is_file() and f.suffix.lower() == '.pdf'):
            out.append(d)
    return out


ROLE_AR = {'sb': "Student's Book", 'sb_key': 'SB answer key', 'wb': 'Workbook', 'wb_key': 'WB answer key', 'tb': "Teacher's Book",
           'sb_script': 'SB audio scripts', 'wb_script': 'WB audio scripts',
           'sb_audio': 'class audio', 'wb_audio': 'workbook audio', 'video': 'videos', 'video_script': 'video scripts',
           'video_worksheet': 'video worksheets', 'video_worksheet_key': 'video worksheet keys',
           'worksheet': 'worksheets', 'worksheet_key': 'worksheet keys', 'test': 'tests', 'test_key': 'test answers',
           'test_script': 'test audio scripts', 'test_audio': 'test audio', 'wordlist': 'wordlists', 'other': 'other PDFs'}


def cmd_scan(args) -> int:
    course = Path(args.course).expanduser().resolve()
    levels = find_levels(course)
    if not levels:
        sys.exit(f'No level found under {course}: no folder holds a main book PDF (name it SB.pdf / Student Book.pdf).')
    report = [scan_level(lv) for lv in levels]
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0
    for r in report:
        print(f"\n== level {r['level']}  ({r['path']})")
        for role in ROLE_AR:
            n = len(r['files'].get(role, []))
            print(f"   {'+' if n else '-'} {ROLE_AR[role]:<20} {n}")
        for x in r['ignored'][:12]:
            print(f'   ignored: {x}')
    return 0


# --------------------------------------------------------------------------------------------- extract

def docx_text(path: Path) -> str:
    with zipfile.ZipFile(path) as z:
        xml = z.read('word/document.xml').decode('utf-8', 'replace')
    xml = re.sub(r'</w:p>', '\n', xml)
    xml = re.sub(r'<w:tab/>', '\t', xml)
    text = re.sub(r'<[^>]+>', '', xml)
    import html as _h
    return _h.unescape(text)


def doc_id_for(role: str, rel: str, taken: set[str]) -> str:
    base = {'sb': 'sb', 'wb': 'wb', 'tb': 'tb', 'sb_key': 'sbkey', 'wb_key': 'wbkey'}.get(role)
    if base is None:
        base = role.replace('_', '') + '-' + re.sub(r'[^a-z0-9]+', '-', norm(Path(rel).stem)).strip('-')[:40]
    did, n = base, 2
    while did in taken:
        did, n = f'{base}-{n}', n + 1
    taken.add(did)
    return did


def media_id(role: str, rel: str, taken: set[str]) -> tuple[str, dict]:
    stem = Path(rel).stem
    info: dict = {'role': role, 'source': rel}
    m = TRACK_RE.search(stem)
    if role in ('sb_audio', 'wb_audio') and m:
        u, t = int(m.group(1)), int(m.group(2))
        info.update(unit=u, track=f'{u}.{t}', label=f'Track {u}.{t}')
        base = f"aud-{'sb' if role == 'sb_audio' else 'wb'}-{u}-{t}"
    elif role == 'video':
        plain = re.sub(r'[ _-]*(subtitles?|captions?|subs?)\b', '', stem, flags=re.I)
        info['twin'] = plain
        um = re.search(r'(?:^|[^a-z])(?:u|unit)[ _-]?(\d{1,2})([a-z]?)(?![a-z0-9])', plain.replace('_', ' '), re.I)
        group = norm(Path(rel).parent.name) if Path(rel).parent.name not in ('', '.') else 'video'
        g2 = re.sub(r'\b(videos?|hub videos?)\b', '', norm(stem.split('_U')[0] if '_U' in stem else group))
        gname = re.search(r'(caf[eé] ?hub|video ?hub|[a-z]+ ?hub)', norm(stem)) or re.search(r'(caf[eé] ?hub|video ?hub|[a-z]+ ?hub)', group)
        gname = gname.group(1).replace(' ', '') if gname else (g2.strip().replace(' ', '') or 'video')
        info.update(group=gname, label=f"{gname} {('U' + um.group(1)) if um else ''}".strip())
        if um:
            info['unit'] = int(um.group(1))
        base = f"vid-{gname}-u{um.group(1) + um.group(2).lower() if um else re.sub(r'[^a-z0-9]+', '-', norm(plain))[:30]}"
        if re.search(r'subtitles?|captions?|\bsubs?\b', stem, re.I):
            info['subtitled'] = True
            base += '-sub'
    else:
        um = UNIT_IN_NAME.search(stem.replace('_', ' '))
        rg = RANGE_IN_NAME.search(stem)
        if rg:
            info['units'] = [int(rg.group(1)), int(rg.group(2))]
        elif um:
            info['unit'] = int(um.group(1))
        info['label'] = re.sub(r'[_]+', ' ', stem).strip()
        base = 'aud-test-' + re.sub(r'[^a-z0-9]+', '-', norm(stem)).strip('-')[:40]
    mid, n = base, 2
    while mid in taken:
        mid, n = f'{base}-{n}', n + 1
    taken.add(mid)
    return mid, info


def cmd_extract(args) -> int:
    pymupdf = need_pymupdf()
    level = Path(args.level).expanduser().resolve()
    work = Path(args.out).expanduser().resolve()
    if not level.is_dir():
        sys.exit(f'{level} is not a folder')
    scan = scan_level(level)
    if 'sb' not in scan['files']:
        sys.exit("No Student's Book PDF in this level (name it SB.pdf or *Student Book*.pdf), or pass the level folder, not the course root.")
    if len(scan['files']['sb']) > 1:
        print(f"warning: several main books {scan['files']['sb']}; using the first, the rest become 'other'", file=sys.stderr)
        scan['files'].setdefault('other', []).extend(scan['files']['sb'][1:])
        scan['files']['sb'] = scan['files']['sb'][:1]
    for d in ('pages', 'text', 'media', 'images', 'chapters', 'content', 'source'):
        (work / d).mkdir(parents=True, exist_ok=True)

    docs: dict[str, dict] = {}
    taken: set[str] = set()
    for role in ('sb', 'wb', 'tb', 'sb_key', 'wb_key', 'sb_script', 'wb_script', 'worksheet', 'worksheet_key', 'video_script',
                 'video_worksheet', 'video_worksheet_key', 'test', 'test_key', 'test_script', 'wordlist', 'other'):
        for rel in scan['files'].get(role, []):
            did = doc_id_for(role, rel, taken)
            src = level / rel
            entry = {'id': did, 'role': role, 'source': rel, 'pages': 0}
            if src.suffix.lower() in DOC_EXT:
                text = docx_text(src)
                (work / 'text' / f'{did}-0001.txt').write_text(text, encoding='utf-8')
                entry['pages'] = 1
                entry['format'] = 'docx'
                shutil.copy2(src, work / 'source' / f'{did}.docx')
            else:
                doc = pymupdf.open(src)
                entry['pages'] = doc.page_count
                entry['format'] = 'pdf'
                for i, page in enumerate(doc, 1):
                    (work / 'text' / f'{did}-{i:04d}.txt').write_text(page.get_text(), encoding='utf-8')
                    out = work / 'pages' / f'{did}-{i:04d}.jpg'
                    if not out.is_file() or args.rerender:
                        pix = page.get_pixmap(dpi=args.dpi)
                        pix.save(str(out), jpg_quality=82) if hasattr(pix, 'save') else pix.pil_save(str(out))
                if args.keep_pdfs:
                    shutil.copy2(src, work / 'source' / f'{did}.pdf')
            docs[did] = entry
            print(f'  {role:<13} {rel}  ->  {did} ({entry["pages"]} pages)', flush=True)

    media: dict[str, dict] = {}
    mtaken: set[str] = set()
    for role in ('sb_audio', 'wb_audio', 'test_audio', 'video'):
        for rel in scan['files'].get(role, []):
            mid, info = media_id(role, rel, mtaken)
            src = level / rel
            dest = work / 'media' / f'{mid}{src.suffix.lower()}'
            if not dest.is_file() or dest.stat().st_size != src.stat().st_size:
                shutil.copy2(src, dest)
            info.update(id=mid, file=f'media/{dest.name}', bytes=dest.stat().st_size,
                        kind='video' if role == 'video' else 'audio')
            media[mid] = info
    # a subtitled copy is the same video with burned-in captions: attach it to its plain twin
    plain_by_twin = {(Path(i['source']).parent, i['twin']): k for k, i in media.items() if i['kind'] == 'video' and not i.get('subtitled')}
    for mid, info in list(media.items()):
        twin = plain_by_twin.get((Path(info['source']).parent, info.get('twin')))
        if info.get('subtitled') and twin:
            media[twin]['alt'] = mid
            info['alt_of'] = twin
    print(f'  media: {sum(1 for m in media.values() if m["kind"] == "audio")} audio, {sum(1 for m in media.values() if m["kind"] == "video")} video files copied', flush=True)

    (work / 'docs.json').write_text(json.dumps(docs, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (work / 'media.json').write_text(json.dumps(media, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    extract_figures(pymupdf, level, work, docs, scan)
    cmap = propose_map(work, docs, media, args.title or level.name)
    (work / 'course-map.json').write_text(json.dumps(cmap, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (work / 'scan.json').write_text(json.dumps(scan, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    unplaced = [m for m in media if not any(m in s.get('media', []) for c in cmap['chapters'] for s in c['sections'])]
    print(f"\nProposed map: {len(cmap['chapters'])} chapters, {sum(len(c['sections']) for c in cmap['chapters'])} sections -> {work / 'course-map.json'}")
    if unplaced:
        print(f'  {len(unplaced)} media file(s) not placed yet: {", ".join(unplaced[:10])}{" ..." if len(unplaced) > 10 else ""}')
    print('Everything the site needs is now inside the work dir; the source folder is no longer read.')
    print('Next: review the map against pages/*.jpg, fix it, set "confirmed": true, then: lang_course.py build WORK')
    return 0


def extract_figures(pymupdf, level: Path, work: Path, docs: dict, scan: dict) -> None:
    """Raster figures of the SB (required) and WB (optional), cut with what is drawn over them."""
    images: list[dict] = []
    seen: dict[str, str] = {}
    for did, d in docs.items():
        if d['role'] not in ('sb', 'wb') or d.get('format') != 'pdf':
            continue
        doc = pymupdf.open(level / d['source'])
        for pno, page in enumerate(doc, 1):
            area = page.rect.width * page.rect.height
            boxes = []
            for info in page.get_image_info(xrefs=True):
                r = pymupdf.Rect(info['bbox']) & page.rect
                if r.is_empty or r.width < 55 or r.height < 55 or r.width * r.height > 0.8 * area:
                    continue
                if any(abs(r.x0 - b.x0) < 2 and abs(r.y0 - b.y0) < 2 and abs(r.x1 - b.x1) < 2 for b in boxes):
                    continue
                boxes.append(r)
            for r in boxes:
                pix = page.get_pixmap(dpi=150, clip=r)
                data = pix.tobytes('jpg', jpg_quality=85) if 'jpg_quality' in pix.tobytes.__code__.co_varnames else pix.tobytes('png')
                ext = 'jpg' if data[:2] == b'\xff\xd8' else 'png'
                h = hashlib.sha1(data).hexdigest()
                if h in seen:
                    continue
                iid = f'img-{len(images) + 1:04d}'
                seen[h] = iid
                (work / 'images' / f'{iid}.{ext}').write_bytes(data)
                images.append({'id': iid, 'file': f'images/{iid}.{ext}', 'doc': did, 'page': pno, 'pages': [pno], 'bytes': len(data),
                               'caption': '', 'decorative': d['role'] != 'sb', 'optional': d['role'] != 'sb', 'reason': '' if d['role'] == 'sb' else 'workbook figure (optional)',
                               'kind': 'figure', 'w': pix.width, 'h': pix.height,
                               'box': [round(r.x0 / page.rect.width, 4), round(r.y0 / page.rect.height, 4), round(r.x1 / page.rect.width, 4), round(r.y1 / page.rect.height, 4)]})
    (work / 'figures.json').write_text(json.dumps(images, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'  figures: {sum(1 for i in images if not i["optional"])} SB, {sum(1 for i in images if i["optional"])} WB', flush=True)


# --------------------------------------------------------------------------------------------- map

def page_text(work: Path, did: str, p: int) -> str:
    f = work / 'text' / f'{did}-{p:04d}.txt'
    return f.read_text(encoding='utf-8', errors='replace') if f.is_file() else ''


def clean_lines(text: str) -> list[str]:
    return [ln.strip() for ln in text.splitlines() if ln.strip() and not NOISE_LINE.search(ln)]


def is_toc(text: str) -> bool:
    top = ' '.join(clean_lines(text)[:6])
    return bool(re.search(r'\bCONTENTS\b', top, re.I)) or len(set(all_ids(text))) >= 6


def head_ids(text: str, top: int = 14) -> list[tuple[int, int]]:
    if is_toc(text):
        return []
    out = []
    for ln in clean_lines(text)[:top]:
        m = LESSON_RE.match(ln)
        if m and int(m.group(1)) >= 1:
            out.append((int(m.group(1)), int(m.group(2))))
    return out


def all_ids(text: str) -> list[tuple[int, int]]:
    ids = []
    for ln in clean_lines(text):
        m = LESSON_RE.match(ln) or LESSON_ANY_RE.search(ln)
        if m:
            ids.append((int(m.group(1)), int(m.group(2))))
    return ids


def marker(text: str) -> tuple[str, int | None]:
    t = ' '.join(clean_lines(text)[:10])
    m = re.search(r'\bUnit\s+(\d{1,2})\s+Review\b', t, re.I)
    if m:
        return 'review', int(m.group(1))
    if re.search(r'\bOBJECTIVES\b', t):
        return 'opener', None
    m = re.search(r'\b(Caf[eé]\s*Hub|Video\s*Hub|Speaking\s*Hub|Writing)\b', t, re.I)
    if m:
        return 'part:' + m.group(1).title(), None
    return '', None


def titled_ids(text: str) -> list[tuple[int, int]]:
    """Lesson ids printed with their title anywhere on the page ("2.1 Our music, our world"), e.g. in a side bar."""
    if is_toc(text):
        return []
    out = []
    for ln in clean_lines(text):
        m = re.match(r'^\s*(\d{1,2})\.(\d{1,2})\s+[A-Za-z][A-Za-z’\']+', ln)
        if m:
            out.append((int(m.group(1)), int(m.group(2))))
    return out


def assign_carry(work: Path, did: str, pages: int, start: int = 1, end: int | None = None) -> dict[int, tuple[int, int]]:
    """Each page -> (unit, lesson) of the last lesson id seen on a page (top first, then titled ids), carried forward."""
    cur = None
    out = {}
    for p in range(start, (end or pages) + 1):
        text = page_text(work, did, p)
        ids = head_ids(text) or titled_ids(text)
        if ids:
            cur = ids[0]
        if cur:
            out[p] = cur
    return out


def count_exercises(text: str) -> int:
    expect = 'A'
    n = 0
    for ln in clean_lines(text):
        m = EX_LINE.match(ln)
        if not m:
            continue
        letter = m.group(1)
        if letter == 'A' or letter == expect:
            n += 1
            expect = chr(ord(letter) + 1)
    return n


def unit_title(work: Path, docs: dict, sb: str, sb_pages: list[int], wb_pages: list[int], wb: str | None, min_words: int = 2) -> str:
    skip = {'VOCABULARY', 'GRAMMAR', 'PRONUNCIATION', 'READING', 'LISTENING', 'SPEAKING', 'WRITING', 'OBJECTIVES',
            'FUNCTIONAL LANGUAGE', 'COMPREHENSION', 'USEFUL PHRASES', 'SPEAKING HUB', 'LUCY', 'SAM', 'GABY', 'CONTENTS'}
    counts: dict[str, int] = {}
    for did, pages in ((sb, sb_pages), (wb, wb_pages)):
        if not did:
            continue
        for p in pages:
            for ln in clean_lines(page_text(work, did, p))[:None if min_words == 1 else 6]:
                if 4 <= len(ln) <= 40 and ln.upper() == ln and re.search(r'[A-Z]{3}', ln) and len(ln.split()) >= min_words and ln not in skip and not re.match(r'^[A-Z]\s', ln):
                    counts[ln] = counts.get(ln, 0) + 1
    if not counts:
        return ''
    best = max(counts.items(), key=lambda kv: kv[1])[0]
    return best.title().replace("’S", "’s").replace("'S", "'s")


def lesson_title(text: str, u: int, k: int) -> str:
    for ln in clean_lines(text)[:14]:
        m = LESSON_RE.match(ln)
        if m and (int(m.group(1)), int(m.group(2))) == (u, k):
            rest = re.sub(r'^\s*\d{1,2}\.\d{1,2}\s*', '', ln).strip(' |')
            if len(rest) >= 3:
                return rest[:70]
    return ''


def propose_map(work: Path, docs: dict, media: dict, title: str) -> dict:
    by_role: dict[str, list[str]] = {}
    for did, d in docs.items():
        by_role.setdefault(d['role'], []).append(did)
    sb = by_role['sb'][0]
    wb = (by_role.get('wb') or [None])[0]
    n_sb = docs[sb]['pages']

    # 1. SB core pages -> (unit, lesson); find where the back-of-book hubs start (ids go back to unit 1)
    page_ids = {p: head_ids(page_text(work, sb, p)) for p in range(1, n_sb + 1)}
    max_unit, back_start = 0, None
    for p in range(1, n_sb + 1):
        ids = page_ids[p]
        if ids:
            u = ids[0][0]
            if max_unit >= 2 and u < max_unit - 1:
                back_start = p
                break
            max_unit = max(max_unit, u)
    core_end = (back_start or n_sb + 1) - 1
    while back_start and core_end > 1 and not page_ids[core_end] and marker(page_text(work, sb, core_end))[0] == '' and len(clean_lines(page_text(work, sb, core_end))) > 3:
        core_end -= 1  # e.g. an irregular-verbs list right before the grammar hub belongs to the back matter
    first_id_page = next((p for p in range(1, n_sb + 1) if page_ids[p]), 1)
    while first_id_page > 1 and marker(page_text(work, sb, first_id_page - 1))[0] == 'opener':
        first_id_page -= 1  # the first unit's opener page comes before its first lesson id

    sections: dict[tuple[int, str], dict] = {}
    order: list[tuple[int, str]] = []

    def sec(u: int, key: str, title: str, kind: str) -> dict:
        if (u, key) not in sections:
            sections[(u, key)] = {'key': key, 'title': title, 'kind': kind, 'pages': {}, 'media': [], 'unit': u}
            order.append((u, key))
        return sections[(u, key)]

    def add_page(s: dict, did: str, p: int) -> None:
        lst = s['pages'].setdefault(did, [])
        if p not in lst:
            lst.append(p)

    cur: tuple[int, str] | None = None
    pending_opener: list[int] = []
    alias: dict[tuple[int, str], tuple[int, str]] = {}
    for p in range(first_id_page, core_end + 1):
        text = page_text(work, sb, p)
        kind, ru = marker(text)
        ids = page_ids[p]
        if kind == 'opener' and not ids:
            pending_opener.append(p)
            continue
        if ids:
            u, k = ids[0]
            if (u, str(k)) not in sections and cur and cur[0] == u and sections[cur]['kind'] == 'part' and not sections[cur].get('number'):
                sections[cur]['number'] = k  # a named part (Café Hub) that prints its lesson number on a later page
                alias[(u, str(k))] = cur
                add_page(sections[cur], sb, p)
                continue
            if (u, str(k)) in alias:
                cur = alias[(u, str(k))]
                add_page(sections[cur], sb, p)
                continue
            if pending_opener:
                o = sec(u, '0', 'Unit opener', 'opener')
                for q in pending_opener:
                    add_page(o, sb, q)
                pending_opener = []
            s = sec(u, str(k), lesson_title(text, u, k) or f'Lesson {u}.{k}', 'lesson')
            cur = (u, str(k))
            add_page(s, sb, p)
            continue
        if kind == 'review' and ru:
            s = sec(ru, 'review', f'Unit {ru} Review', 'review')
            cur = (ru, 'review')
            add_page(s, sb, p)
            continue
        if kind.startswith('part:') and cur:
            name = kind[5:]
            s = sec(cur[0], norm(name).replace(' ', ''), name, 'part')
            cur = (cur[0], s['key'])
            add_page(s, sb, p)
            continue
        if pending_opener:
            pending_opener.append(p)
            continue
        if cur:
            add_page(sections[cur], sb, p)
    # a named part that never prints a number takes the next lesson number of its unit (Café Hub = 1.3)
    for u in sorted({o[0] for o in order}):
        nums = [int(o[1]) for o in order if o[0] == u and o[1].isdigit() and sections[o]['kind'] == 'lesson'] + [sections[o].get('number', 0) for o in order if o[0] == u]
        for o in order:
            if o[0] == u and sections[o]['kind'] == 'part' and not sections[o].get('number'):
                n = max(nums + [0]) + 1
                sections[o]['number'] = n
                alias[(u, str(n))] = o
                nums.append(n)
    for key, target in alias.items():
        sections.setdefault(key, sections[target])
    front = [p for p in range(1, first_id_page) if len(clean_lines(page_text(work, sb, p))) > 8 and not re.search(r'\bCONTENTS\b', page_text(work, sb, p))]
    units = sorted({u for u, _ in order})

    # 2. back of the book: hub pages join the lesson they name; pages naming no lesson are reference
    reference_pages: list[int] = []
    for p in range(core_end + 1, n_sb + 1):
        ids = sorted(set(all_ids(page_text(work, sb, p))))
        hit = False
        for u, k in ids:
            if (u, str(k)) in sections:
                add_page(sections[(u, str(k))], sb, p)
                sections[(u, str(k))].setdefault('hub', []).append(p)
                hit = True
        if not hit and len(clean_lines(page_text(work, sb, p))) > 5:
            reference_pages.append(p)

    # 3. other books by lesson id: WB, TB, keys, worksheets (carry-forward ids; unmatched ids go to the unit's last part)
    for did in by_role.get('sb_script', []) + by_role.get('wb_script', []):
        for p in range(1, docs[did]['pages'] + 1):
            for u, k in sorted(set(all_ids(page_text(work, did, p)))):
                if (u, str(k)) in sections:
                    add_page(sections[(u, str(k))], did, p)
    for role in ('wb', 'tb', 'sb_key', 'wb_key', 'worksheet', 'worksheet_key'):
        for did in by_role.get(role, []):
            if docs[did].get('format') != 'pdf':
                continue
            for p, (u, k) in assign_carry(work, did, docs[did]['pages']).items():
                if u not in units:
                    continue
                target = sections.get((u, str(k)))
                if target is None:
                    unit_secs = [sections[o] for o in order if o[0] == u and sections[o]['kind'] in ('lesson', 'part', 'review')]
                    target = unit_secs[-1] if unit_secs else None
                if target is not None:
                    add_page(target, did, p)
                    if role == 'tb':
                        pass
            if role == 'tb':  # an opener page in the TB sits before the unit's first lesson id: give it to the opener
                for p in range(1, docs[did]['pages'] + 1):
                    t = page_text(work, did, p)
                    if re.search(r'UNIT OPENER', t) and not head_ids(t):
                        nxt = next((assign_carry(work, did, docs[did]['pages'], q, q).get(q) for q in range(p + 1, min(p + 4, docs[did]['pages'] + 1)) if head_ids(page_text(work, did, q))), None)
                        if nxt and (nxt[0], '0') in sections:
                            add_page(sections[(nxt[0], '0')], did, p)

    # 4. audio: SB/WB tracks go to the section whose pages print the track number; gaps follow track order
    for role, book in (('sb_audio', sb), ('wb_audio', wb)):
        tracks = sorted((m for m in media.values() if m['role'] == role and m.get('track')), key=lambda m: (m['unit'], int(m['track'].split('.')[1])))
        prev_sec = None
        unplaced = []
        for m in tracks:
            u = m['unit']
            cands = [o for o in order if o[0] == u]
            found = None
            for o in cands:
                s = sections[o]
                for p in s['pages'].get(book, []) if book else []:
                    lines = clean_lines(page_text(work, book, p))
                    own = f'{u}.{s["key"]}'
                    bare_header = m['track'] == own and own in lines[:3]  # a lesson id printed alone at the top is not a track
                    if lines.count(m['track']) - (1 if bare_header else 0) > 0:
                        found = o
                        break
                if found:
                    break
            if found is None:
                unplaced.append(m)
                continue
            sections[found]['media'].append(m['id'])
            prev_sec = found
        for m in unplaced:  # follow the neighbours: same section as the previous track of the same unit
            same = [mm for mm in tracks if mm['unit'] == m['unit']]
            idx = same.index(m)
            target = None
            for mm in reversed(same[:idx]):
                target = next((o for o in order if mm['id'] in sections[o]['media']), None)
                if target:
                    break
            if target is None:
                for mm in same[idx + 1:]:
                    target = next((o for o in order if mm['id'] in sections[o]['media']), None)
                    if target:
                        break
            if target is None:
                lessons = [o for o in order if o[0] == m['unit']]
                target = lessons[0] if lessons else None
            if target is not None:
                sections[target]['media'].append(m['id'])
                sections[target].setdefault('guessed', []).append(m['id'])
        _ = prev_sec

    # tracks of a welcome unit (0.x) belong to the front matter
    zero = [m['id'] for m in media.values() if m.get('unit') == 0 and m['kind'] == 'audio']

    # 5. video: a unit video joins the part with the same name (Café Hub), else its own part
    for m in sorted(media.values(), key=lambda m: m['id']):
        if m['kind'] != 'video' or m.get('alt_of') or 'unit' not in m or m['unit'] not in units:
            continue
        g = norm(m['group']).replace(' ', '')
        target = next((o for o in order if o[0] == m['unit'] and norm(sections[o]['title']).replace(' ', '') == g), None)
        if target is None:
            target = next((o for o in order if o[0] == m['unit'] and g.replace('hub', '') and g.replace('hub', '') in norm(sections[o]['title']).replace(' ', '')), None)
        if target is None:
            name = {'videohub': 'Video Hub', 'cafehub': 'Café Hub'}.get(g, m['group'])
            s = sec(m['unit'], g, name, 'video')
            target = (m['unit'], g)
        sections[target]['media'].append(m['id'])
    for did in by_role.get('video_script', []) + by_role.get('video_worksheet', []) + by_role.get('video_worksheet_key', []):
        for p in range(1, docs[did]['pages'] + 1):
            top = '\n'.join(clean_lines(page_text(work, did, p))[:8])
            for u in sorted({int(x) for x in re.findall(r'^\s*(\d{1,2})\s+[A-Z][^\n]{2,60}$', top, re.M)}):
                vids = [o for o in order if o[0] == u and any(media[mid]['kind'] == 'video' for mid in sections[o]['media'])]
                g = norm(docs[did]['source']).replace(' ', '')
                pick = next((o for o in vids if any(media[mid]['kind'] == 'video' and norm(media[mid].get('group', '')).replace(' ', '') in g for mid in sections[o]['media'])), vids[0] if vids else None)
                if pick:
                    add_page(sections[pick], did, p)

    # 6. tests: per-unit tests close their unit; range tests close the last unit of the range; the rest go to the end
    course_tests = {'pages': {}, 'media': []}
    for role in ('test', 'test_key', 'test_script'):
        for did in by_role.get(role, []):
            src = docs[did]['source']
            stem = Path(src).stem
            um, rg = UNIT_IN_NAME.search(stem.replace('_', ' ')), RANGE_IN_NAME.search(stem)
            u = int(rg.group(2)) if rg else int(um.group(1)) if um else None
            if role == 'test' and u in units:
                s = sec(u, 'test', f'Unit {u} test' if not rg else f'Skills test units {rg.group(1)}–{rg.group(2)}', 'test')
                s['pages'][did] = list(range(1, docs[did]['pages'] + 1))
            else:
                course_tests['pages'][did] = list(range(1, docs[did]['pages'] + 1))
    for m in media.values():
        if m['role'] != 'test_audio':
            continue
        u = (m.get('units') or [None, None])[1] or m.get('unit')
        t = sections.get((u, 'test')) if u else None
        (t['media'] if t else course_tests['media']).append(m['id'])

    # 7. assemble chapters in unit order, sections in a stable reading order
    kind_rank = {'opener': 0, 'lesson': 1, 'part': 2, 'review': 3, 'video': 4, 'test': 5}
    chapters = []
    if front or zero:
        chapters.append({'id': 0, 'title': 'Welcome', 'sections': [{'id': '0.1', 'title': 'Before we start', 'kind': 'front', 'pages': {sb: front}, 'media': zero}]})
    for u in units:
        keys = [o for o in order if o[0] == u]
        keys.sort(key=lambda o: (kind_rank[sections[o]['kind']], int(o[1]) if o[1].isdigit() else 99, order.index(o)))
        secs = []
        k = 0
        for o in keys:
            s = sections[o]
            if s['kind'] == 'opener':
                sid = f'{u}.0'
            elif (s['kind'] == 'lesson' and o[1].isdigit()) or (s['kind'] == 'part' and s.get('number') and not any(x['id'] == f'{u}.{s["number"]}' for x in secs)):
                n = int(o[1]) if o[1].isdigit() else s['number']
                sid = f'{u}.{n}'
                k = max(k, n)
            else:
                k += 1
                sid = f'{u}.{k}'
                while any(x['id'] == sid for x in secs):
                    k += 1
                    sid = f'{u}.{k}'
            entry = {'id': sid, 'title': s['title'], 'kind': s['kind'], 'pages': {d: sorted(v) for d, v in s['pages'].items()}, 'media': s['media']}
            if s.get('hub'):
                entry['hub_pages'] = sorted(set(s['hub']))
            if s.get('guessed'):
                entry['media_guessed'] = s['guessed']
            secs.append(entry)
        sb_p = [p for s in secs for p in s['pages'].get(sb, [])]
        wb_p = [p for s in secs for p in s['pages'].get(wb, [])] if wb else []
        opener_p = [p for s in secs if s['kind'] == 'opener' for p in s['pages'].get(sb, [])]
        chapters.append({'id': u, 'title': unit_title(work, docs, sb, opener_p, [], None, 1) or unit_title(work, docs, sb, sb_p, wb_p, wb) or f'Unit {u}', 'sections': secs})
    last = (units[-1] if units else 0) + 1
    ref_secs = []
    if reference_pages:
        ref_secs.append({'id': f'{last}.1', 'title': 'Reference', 'kind': 'reference', 'pages': {sb: reference_pages}, 'media': []})
    if course_tests['pages'] or course_tests['media']:
        ref_secs.append({'id': f'{last}.{len(ref_secs) + 1}', 'title': 'Course tests', 'kind': 'test', 'pages': course_tests['pages'], 'media': course_tests['media']})
    for did in by_role.get('other', []) + by_role.get('wordlist', []):
        if docs[did]['role'] == 'other':
            ref_secs.append({'id': f'{last}.{len(ref_secs) + 1}', 'title': Path(docs[did]['source']).stem, 'kind': 'reference', 'pages': {did: list(range(1, docs[did]['pages'] + 1))}, 'media': []})
    placed = {mid for c in chapters for s in c['sections'] for mid in s['media']} | {mid for s in ref_secs for mid in s['media']}
    left = [mid for mid, m in media.items() if mid not in placed and not m.get('alt_of')]
    if left:
        ref_secs.append({'id': f'{last}.{len(ref_secs) + 1}', 'title': 'Other audio and video', 'kind': 'reference', 'pages': {}, 'media': left})
    if ref_secs:
        chapters.append({'id': last, 'title': 'Reference and tests', 'sections': ref_secs})
    return {
        'confirmed': False,
        'title': title,
        'note': 'Proposal. Check every section against pages/*.jpg: lesson ids, WB/TB pages, media placement (media_guessed '
                'lists tracks placed by order, not by a printed number). Move pages or media freely; ids must stay N.K. '
                'Then set confirmed to true and run: lang_course.py build WORK',
        'docs': {did: {'role': d['role'], 'source': d['source'], 'pages': d['pages']} for did, d in docs.items()},
        'chapters': chapters,
    }


# --------------------------------------------------------------------------------------------- build

def wordlist_words(work: Path, did: str, pages: int) -> list[str]:
    words: list[str] = []
    for p in range(1, pages + 1):
        lines = clean_lines(page_text(work, did, p))
        for i, ln in enumerate(lines[:-1]):
            if lines[i + 1].strip().lower() in POS and 1 <= len(ln.split()) <= 5 and not ln.lower().startswith(('word', 'part of')):
                words.append(ln.strip())
    return list(dict.fromkeys(words))


def cmd_build(args) -> int:
    work = Path(args.work).expanduser().resolve()
    cmap = json.loads((work / 'course-map.json').read_text(encoding='utf-8'))
    if not cmap.get('confirmed') and not args.force:
        sys.exit('course-map.json is not confirmed. Review it against the page renders, then set "confirmed": true.')
    docs = json.loads((work / 'docs.json').read_text(encoding='utf-8'))
    media = json.loads((work / 'media.json').read_text(encoding='utf-8'))
    figures = json.loads((work / 'figures.json').read_text(encoding='utf-8'))
    old_images = {}
    if (work / 'images.json').is_file():
        old_images = {i['id']: i for i in json.loads((work / 'images.json').read_text(encoding='utf-8'))}
    crops = [i for i in old_images.values() if i.get('kind') == 'crop']
    sb = next(d for d, v in docs.items() if v['role'] == 'sb')
    problems = []

    # every media file must be placed exactly once (a subtitled twin rides along with its plain video)
    placed: dict[str, str] = {}
    for ch in cmap['chapters']:
        for s in ch['sections']:
            for mid in s.get('media', []):
                if mid not in media:
                    problems.append(f'section {s["id"]}: unknown media id {mid}')
                elif mid in placed:
                    problems.append(f'{mid} is placed twice ({placed[mid]} and {s["id"]})')
                placed[mid] = s['id']
            if not re.fullmatch(rf'{ch["id"]}\.\d+', s['id']):
                problems.append(f'section id {s["id"]} must be {ch["id"]}.K')
            for did in s.get('pages', {}):
                if did not in docs:
                    problems.append(f'section {s["id"]}: unknown doc {did}')
    for mid, m in media.items():
        if mid not in placed and not m.get('alt_of'):
            problems.append(f'{mid} ({m["source"]}) is not placed in any section')
    if problems:
        for p in problems:
            print('FAIL map:', p)
        sys.exit('Fix course-map.json and run build again.')

    wordlists: dict[int, list[str]] = {}
    for did, d in docs.items():
        if d['role'] == 'wordlist':
            um = UNIT_IN_NAME.search(Path(d['source']).stem.replace('_', ' '))
            if um:
                wordlists[int(um.group(1))] = wordlist_words(work, did, d['pages'])

    fig_by_page: dict[tuple[str, int], list[dict]] = {}
    for f in figures:
        fig_by_page.setdefault((f['doc'], f['page']), []).append(f)
    images: list[dict] = []
    chapters = []
    for ch in cmap['chapters']:
        cid = ch['id']
        md = [f'# [{cid}] {ch["title"]}\n']
        out_secs = []
        ch_sb: list[int] = []
        for s in ch['sections']:
            sid = s['id']
            sb_pages = s.get('pages', {}).get(sb, [])
            ch_sb += [p for p in sb_pages if p not in s.get('hub_pages', [])]
            md.append(f'\n## [{sid}] {s["title"]}  ({s.get("kind", "lesson")})\n')
            words = 0
            sec_imgs = []
            ex = {'sb': 0, 'wb': 0, 'ws': 0, 'vw': 0, 'test': 0}
            ex_role = {'sb': 'sb', 'wb': 'wb', 'worksheet': 'ws', 'video_worksheet': 'vw', 'test': 'test'}
            for did, pages in s.get('pages', {}).items():
                role = docs[did]['role']
                md.append(f'\n### {role.upper()} · {docs[did]["source"]}\n')
                for p in pages:
                    text = page_text(work, did, p)
                    lines = clean_lines(text)
                    md.append(f'\n[[PAGE {did} {p} | pages/{did}-{p:04d}.jpg]]\n')
                    for f in fig_by_page.get((did, p), []):
                        md.append(f'[[IMG {f["id"]} | {did} p.{p} | {"required" if not f["optional"] else "optional"}]]')
                        if f['id'] not in sec_imgs:
                            sec_imgs.append(f['id'])
                    md.append('\n'.join(lines))
                    if role in ('sb', 'wb'):
                        words += sum(len(ln.split()) for ln in lines)
                    if role in ex_role:
                        if role == 'sb' and p in s.get('hub_pages', []):
                            continue
                        ex[ex_role[role]] += count_exercises(text)
            if s.get('media'):
                md.append('\n### MEDIA (place each one where the book plays it)\n')
                for mid in s['media']:
                    m = media[mid]
                    md.append(f'- {mid}: {m.get("label", "")} ({m["kind"]}, {m["source"]})' + ('  [placed by order: check the page]' if mid in s.get('media_guessed', []) else ''))
            for f in figures:
                if f['id'] in sec_imgs:
                    img = dict(f)
                    img['chapter'], img['section'] = cid, sid
                    images.append(img)
            for c in crops:
                if c.get('section') == sid:
                    sec_imgs.append(c['id'])
            core = [p for p in sb_pages if p not in s.get('hub_pages', [])] or sb_pages
            start = min(core) if core else 0
            end = max(core) if core else 0
            label = None if sb_pages else {'video': 'فيديو', 'test': 'اختبار', 'reference': 'مراجع'}.get(s.get('kind', ''), 'ملحق')
            entry = {'id': sid, 'title': s['title'], 'kind': s.get('kind', 'lesson'), 'start_page': start, 'end_page': end, 'words': words,
                     'images': [i for i in sec_imgs if i in {x['id'] for x in figures} or i in {c['id'] for c in crops}],
                     'code': [], 'media': [m for m in s.get('media', []) if not media[m].get('alt_of')], 'exercises': ex,
                     'docs': {did: pages for did, pages in s.get('pages', {}).items()}}
            if label:
                entry['label'] = label
            out_secs.append(entry)
        numbered = cid and any(s.get('kind') in ('lesson', 'opener', 'part') for s in ch['sections'])
        title = f'{cid}. {ch["title"]}' if numbered else ch['title']
        chapters.append({'id': cid, 'title': title, 'start_page': min(ch_sb) if ch_sb else 0, 'end_page': max(ch_sb) if ch_sb else 0,
                         'words': sum(s['words'] for s in out_secs), 'sections': out_secs, 'optional': False, 'file': f'chapters/ch-{cid:02d}.md',
                         'wordlist': wordlists.get(cid, [])})
        if wordlists.get(cid):
            md.append('\n### WORDLIST (every word must be in a vocab grid of this unit)\n' + ', '.join(wordlists[cid]))
        (work / 'chapters' / f'ch-{cid:02d}.md').write_text('\n'.join(md) + '\n', encoding='utf-8')
    # page renders are images too (hidden unless a page is shown on purpose); crops stay
    for did, d in docs.items():
        for p in range(1, d['pages'] + 1):
            f = work / 'pages' / f'{did}-{p:04d}.jpg'
            if f.is_file():
                images.append({'id': f'page-{did}-{p:04d}', 'file': f'pages/{f.name}', 'doc': did, 'page': p, 'pages': [p], 'bytes': f.stat().st_size,
                               'caption': f'{docs[did]["source"]} p.{p}', 'decorative': True, 'optional': True, 'reason': 'page render', 'kind': 'page'})
    images += crops
    (work / 'images.json').write_text(json.dumps(images, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (work / 'chapters.json').write_text(json.dumps(chapters, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    (work / 'code.json').write_text('[]\n', encoding='utf-8')
    meta_path = work / 'meta.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8')) if meta_path.is_file() else {}
    meta.update({'title': cmap.get('title') or meta.get('title') or work.name, 'source_type': 'language', 'format': 'language-course',
                 'pages': docs[sb]['pages'], 'page_unit': 'sb-page', 'chapters': len(chapters),
                 'roles': sorted({d['role'] for d in docs.values()}), 'media': len(media)})
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    prog_path = work / 'progress.json'
    prog = json.loads(prog_path.read_text(encoding='utf-8')) if prog_path.is_file() else {}
    for c in chapters:
        prog.setdefault(str(c['id']), 'pending')
    prog_path.write_text(json.dumps(prog, indent=2) + '\n', encoding='utf-8')
    lines = [f'# {meta["title"]} (language course)\n', f'Roles present: {", ".join(meta["roles"])}', '']
    for c in chapters:
        lines.append(f'## {c["title"]}')
        for s in c['sections']:
            lines.append(f'- {s["id"]} {s["title"]} [{s["kind"]}] SB p.{s["start_page"]}-{s["end_page"]}; exercises ' + ' / '.join(f'{k.upper()} {v}' for k, v in s['exercises'].items() if v) + '; '
                         f'{len(s["media"])} media; {len(s["images"])} figures; docs: {", ".join(f"{d}:{len(p)}" for d, p in s["docs"].items())}')
    (work / 'book-map.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'Built {len(chapters)} chapters, {sum(len(c["sections"]) for c in chapters)} sections, {len(media)} media, '
          f'{sum(1 for i in images if i["kind"] == "figure" and not i["optional"])} required figures. Read book-map.md, then run book_scaffold.py.')
    return 0


# --------------------------------------------------------------------------------------------- crop / pages

def cmd_crop(args) -> int:
    pymupdf = need_pymupdf()
    work = Path(args.work).expanduser().resolve()
    src = work / 'pages' / f'{args.doc}-{args.page:04d}.jpg'
    pdf = work / 'source' / f'{args.doc}.pdf'
    if not src.is_file() and not pdf.is_file():
        sys.exit(f'No stored page render {src.name}')
    x0, y0, x1, y1 = (float(v) for v in args.box.split(','))
    if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
        sys.exit('--box is x0,y0,x1,y1 as fractions of the page (0..1), x0<x1, y0<y1')
    if pdf.is_file():  # the kept PDF gives a sharp crop at any size
        page = pymupdf.open(pdf)[args.page - 1]
        dpi = int(300 * args.scale)
    else:
        page = pymupdf.open(src)[0]
        dpi = int(pymupdf.Pixmap(str(src)).width / page.rect.width * 72 * args.scale)  # the stored render's full resolution
    r = page.rect
    clip = pymupdf.Rect(r.x0 + x0 * r.width, r.y0 + y0 * r.height, r.x0 + x1 * r.width, r.y0 + y1 * r.height)
    pix = page.get_pixmap(clip=clip, dpi=max(72, dpi))
    images = json.loads((work / 'images.json').read_text(encoding='utf-8')) if (work / 'images.json').is_file() else []
    n = 1 + max([int(i['id'][4:]) for i in images if re.fullmatch(r'img-\d{4}', i['id'])] +
                [int(i['id'][4:]) for i in json.loads((work / 'figures.json').read_text(encoding='utf-8')) if re.fullmatch(r'img-\d{4}', i['id'])] + [0])
    iid = f'img-{n:04d}'
    out = work / 'images' / f'{iid}.jpg'
    pix.save(str(out), jpg_quality=88)
    entry = {'id': iid, 'file': f'images/{iid}.jpg', 'doc': args.doc, 'page': args.page, 'pages': [args.page], 'bytes': out.stat().st_size,
             'caption': args.caption or '', 'decorative': False, 'optional': True, 'reason': '', 'kind': 'crop', 'w': pix.width, 'h': pix.height,
             'box': [x0, y0, x1, y1], 'section': args.section or ''}
    images.append(entry)
    (work / 'images.json').write_text(json.dumps(images, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    if args.site:
        site = Path(args.site).expanduser().resolve()
        (site / 'assets').mkdir(parents=True, exist_ok=True)
        shutil.copy2(out, site / 'assets' / out.name)
    print(json.dumps({'id': iid, 'file': str(out), 'w': pix.width, 'h': pix.height}))
    return 0


def cmd_pages(args) -> int:
    work = Path(args.work).expanduser().resolve()
    for p in range(args.start, (args.end or args.start) + 1):
        img = work / 'pages' / f'{args.doc}-{p:04d}.jpg'
        print(f'===== {args.doc} p.{p}  image: {img}')
        print(page_text(work, args.doc, p))
    return 0


def cmd_audit(args) -> int:
    work = Path(args.work).expanduser().resolve()
    chapters = json.loads((work / 'chapters.json').read_text(encoding='utf-8'))
    docs = json.loads((work / 'docs.json').read_text(encoding='utf-8'))
    s = next((x for c in chapters for x in c['sections'] if x['id'] == args.section), None)
    if s is None:
        sys.exit(f'No section {args.section}')
    cid = int(args.section.split('.')[0])
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import book_render
    content = book_render.load_content(work / 'content', cid) or {'sections': {}}
    blocks = (content['sections'].get(args.section) or {}).get('blocks', [])
    srcs = [str(b.get('src')) for b in blocks if b.get('t') in ('ex', 'dialogue')]
    placed_media = {b.get('id') for b in blocks if b.get('t') in ('audio', 'video')} | {b.get('audio') for b in blocks if b.get('audio')}
    print(f'== {s["id"]} {s["title"]} [{s["kind"]}]')
    for did, pages in s['docs'].items():
        role = docs[did]['role']
        if role not in ('sb', 'wb'):
            print(f'-- {role} {did}: pages {pages} (read them; teacher notes, keys, scripts)')
            continue
        for p in pages:
            print(f'-- {role.upper()} p.{p}  {work / "pages" / f"{did}-{p:04d}.jpg"}')
            heading = ''
            for ln in clean_lines(page_text(work, did, p)):
                if ln.isupper() and 4 <= len(ln) <= 30:
                    heading = ln.title()
                m = EX_LINE.match(ln)
                if m:
                    print(f'     {heading:<22} {m.group(1)}  {ln[:70]}')
    print('-- media:')
    for mid in s['media']:
        print(f'     {"OK " if mid in placed_media else "-- "} {mid}')
    print(f'-- authored exercise/dialogue blocks ({len(srcs)}):')
    for x in srcs:
        print(f'     {x}')
    print(f'-- other blocks: ' + ', '.join(f'{t}×{n}' for t, n in sorted({b["t"]: sum(1 for y in blocks if y["t"] == b["t"]) for b in blocks}.items())))
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description='Language course -> one all-in-one interactive book per level.')
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('scan')
    s.add_argument('course')
    s.add_argument('--json', action='store_true')
    e = sub.add_parser('extract')
    e.add_argument('level')
    e.add_argument('--out', required=True)
    e.add_argument('--title', default=None)
    e.add_argument('--dpi', type=int, default=200, help='page renders (the reading copy, and the crop source when no PDF is kept)')
    e.add_argument('--rerender', action='store_true')
    e.add_argument('--no-keep-pdfs', dest='keep_pdfs', action='store_false',
                   help='do not keep a copy of every PDF in WORK/source (kept by default: crops then come from the PDF at full quality)')
    b = sub.add_parser('build')
    b.add_argument('work')
    b.add_argument('--force', action='store_true', help='build from an unconfirmed map (tests only)')
    c = sub.add_parser('crop')
    c.add_argument('work')
    c.add_argument('--doc', required=True)
    c.add_argument('--page', type=int, required=True)
    c.add_argument('--box', required=True)
    c.add_argument('--section', default='')
    c.add_argument('--caption', default='')
    c.add_argument('--scale', type=float, default=1.0, help='1 = 300 dpi from the kept PDF, or the stored page resolution without it')
    c.add_argument('--site', default=None)
    pg = sub.add_parser('pages')
    pg.add_argument('work')
    pg.add_argument('--doc', required=True)
    pg.add_argument('--from', dest='start', type=int, required=True)
    pg.add_argument('--to', dest='end', type=int, default=None)
    au = sub.add_parser('audit')
    au.add_argument('work')
    au.add_argument('--section', required=True)
    args = ap.parse_args()
    return {'audit': cmd_audit, 'scan': cmd_scan, 'extract': cmd_extract, 'build': cmd_build, 'crop': cmd_crop, 'pages': cmd_pages}[args.cmd](args)


if __name__ == '__main__':
    raise SystemExit(main())
