#!/usr/bin/env python3
"""Prove the site covers the book: every section, figure and code listing is explained, nothing skipped.

Compares the extraction (chapters.json, images.json, code.json) with the built pages/ch-NN.html and fails when:
  - a chapter page or section is missing, still data-status="pending", or far shorter than its source section
  - a figure from the book is neither placed (data-img-id) nor listed in dropped.json
  - a code listing is missing, or only partly reproduced (<90% of its lines) in its builder / runner / pre
  - a code listing of 12+ lines is not delivered through a step-by-step .code-builder, or a step is too big
  - a section is mostly non-Arabic prose or has no interactive element
  - an image, audio or video file is missing from the item, or points outside it (the item must stay whole after the
    source is deleted)
  - language courses (source_type "language"):
      * an audio/video file of the section is not placed (data-media-id) or waived
      * fewer interactive exercises than the book's lettered SB / WB exercises (75%, src "SB 1.2 B" / "WB 1.2 A")
      * a lesson with Teacher's Book notes has no teacher block; a lesson page has too few pictures
      * a unit wordlist word has no vocab card; exercise answers are not found in the answer keys (unless "own")
  - (--full) the site breaks the locked design (book_design_gate.py)

Waivers go in <work>/dropped.json as {"img-0003": "reason", "code-0004": "reason", "2.3": "reason"}.
Exit code 1 on any failure. --update-progress writes per-chapter status into progress.json.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

VOID = {'img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
INTERACTIVE = ('quiz-card', 'interactive-widget', 'live-runner', 'code-builder', 'bilingual-card', 'ex-card', 'dialogue-card')
SRC_TAGS = {'img', 'audio', 'video', 'source', 'track'}
ARABIC = re.compile(r'[؀-ۿ]')
LATIN = re.compile(r'[A-Za-z]')


def norm_line(line: str) -> str:
    return re.sub(r'\s+', ' ', line.strip())


def code_lines(text: str) -> list[str]:
    return [n for n in (norm_line(x) for x in text.splitlines()) if len(n) >= 3 and re.search(r'\w', n)]


class PageParser(HTMLParser):
    def __init__(self, skip_buttons: bool = False):
        super().__init__(convert_charrefs=True)
        self.skip_buttons = skip_buttons
        self.stack: list[dict] = []
        self.sections: dict[str, dict] = {}
        self.page_imgs: set[str] = set()
        self.containers: list[dict] = []
        self.page_interactive = 0
        self.quiz_cards = 0
        self.script_buf: list[str] | None = None
        self.script_owner: dict | None = None
        self.media: set[str] = set()
        self.srcs: list[str] = []

    def cur_section(self):
        for f in reversed(self.stack):
            if f.get('section'):
                return self.sections[f['section']]
        return None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get('class') or '').split()
        frame = {'tag': tag, 'classes': classes}
        if a.get('data-src-section'):
            sid = a['data-src-section']
            frame['section'] = sid
            self.sections[sid] = {
                'status': a.get('data-status', ''), 'words': 0, 'ar': 0, 'lat': 0, 'interactive': 0, 'imgs': set(),
                'need_img': a.get('data-src-images', '').split(), 'need_code': a.get('data-src-code', '').split(),
                'builder_blocks': [], 'need_media': a.get('data-src-media', '').split(),
            }
        sec = self.cur_section() if 'section' not in frame else self.sections[frame['section']]
        if a.get('data-media-id'):
            self.media.add(a['data-media-id'])
        if tag in SRC_TAGS and a.get('src'):
            self.srcs.append(a['src'])
        if a.get('data-alt-src'):
            self.srcs.append(a['data-alt-src'])
        for c in INTERACTIVE:
            if c in classes:
                self.page_interactive += 1
                self.quiz_cards += c in ('quiz-card', 'ex-card', 'dialogue-card')
                if sec is not None:
                    sec['interactive'] += 1
        if 'data-simulator' in a and sec is not None:
            sec['interactive'] += 1
            self.page_interactive += 1
        ids = []
        if a.get('data-img-id'):
            ids.append(a['data-img-id'])
        if tag == 'img' and a.get('src'):
            m = re.search(r'(img-\d{4})', a['src'])
            if m:
                ids.append(m.group(1))
        for i in ids:
            self.page_imgs.add(i)
            if sec is not None:
                sec['imgs'].add(i)
        if a.get('data-code-id'):
            kind = 'builder' if 'code-builder' in classes else 'runner' if 'live-runner' in classes else 'pre'
            cont = {'ids': a['data-code-id'].split(), 'kind': kind, 'lines': [], 'blocks': []}
            self.containers.append(cont)
            frame['container'] = cont
        if tag == 'script' and 'builder-data' in classes:
            self.script_buf = []
            self.script_owner = next((f['container'] for f in reversed(self.stack) if f.get('container')), None)
            self.script_section = sec
        if tag not in VOID:
            self.stack.append(frame)

    def handle_endtag(self, tag):
        if tag == 'script' and self.script_buf is not None:
            try:
                blocks = json.loads(''.join(self.script_buf))
            except ValueError:
                blocks = []
            text_words = 0
            for b in blocks:
                text_words += len(re.findall(r'\w+', re.sub(r'<[^>]+>', ' ', ' '.join([b.get('why', ''), b.get('alternative', ''), *b.get('steps', [])]))))
                if self.script_owner is not None:
                    self.script_owner['lines'] += code_lines(b.get('code', ''))
                    self.script_owner['blocks'].append(b)
            sec = self.script_section
            if sec is not None:
                sec['words'] += text_words
                sec['builder_blocks'] += blocks
            self.script_buf = self.script_owner = None
        for k in range(len(self.stack) - 1, -1, -1):
            if self.stack[k]['tag'] == tag:
                del self.stack[k:]
                break

    def handle_data(self, data):
        if self.script_buf is not None:
            self.script_buf.append(data)
            return
        tags = [f['tag'] for f in self.stack]
        if 'script' in tags or 'style' in tags or (self.skip_buttons and 'button' in tags):  # control labels are not explanation
            return
        in_code = any(t in ('pre', 'textarea', 'code') for t in tags)
        cont = next((f['container'] for f in reversed(self.stack) if f.get('container')), None)
        if in_code:
            if cont is not None:
                cont['lines'] += code_lines(data)
            return
        sec = self.cur_section()
        if sec is None:
            return
        sec['words'] += len(re.findall(r'\w+', data))
        if not any(('en' in f['classes'] or 'ltr-block' in f['classes']) for f in self.stack):
            sec['ar'] += len(ARABIC.findall(data))
            sec['lat'] += len(LATIN.findall(data))


def load_verifier(skill_root: Path):
    path = skill_root.parent / 'emad-web-explainer' / 'scripts' / 'verify_website.py'
    if not path.is_file():
        return None
    spec = importlib.util.spec_from_file_location('verify_website', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def check_chapter(ch: dict, site: Path, images: dict, codes: dict, dropped: dict, args) -> tuple[list[str], dict]:
    problems: list[str] = []
    page = site / 'pages' / f"ch-{ch['id']:02d}.html"
    stats = {'sections': len(ch['sections']), 'built': 0}
    if not page.is_file():
        return [f'{page.relative_to(site)} does not exist (run book_scaffold.py)'], stats
    parser = PageParser(skip_buttons=getattr(args, 'language', False))
    parser.feed(page.read_text(encoding='utf-8', errors='replace'))
    for s in ch['sections']:
        sid = s['id']
        if sid in dropped:
            continue
        got = parser.sections.get(sid)
        if got is None:
            problems.append(f'section {sid} "{s["title"]}" (book p.{s["start_page"]}-{s["end_page"]}) has no <section data-src-section="{sid}">')
            continue
        if got['status'] != 'done':
            problems.append(f'section {sid}: data-status is "{got["status"]}", must be "done"')
            continue
        stats['built'] += 1
        need = max(args.min_words, math.ceil(args.min_ratio * s['words']))
        if s['words'] >= 40 and got['words'] < need:
            problems.append(f'section {sid}: only {got["words"]} explanation words for {s["words"]} source words (need >= {need}); the section is too thin')
        if s['words'] >= 150 and got['interactive'] == 0:
            problems.append(f'section {sid}: no interactive element (quiz-card, interactive-widget, live-runner, code-builder, ex-card, dialogue-card)')
        for mid in got['need_media']:
            if mid not in parser.media and mid not in dropped:
                problems.append(f'section {sid}: {mid} is not placed where the book plays it (audio/video/ex/dialogue block with this id) or waived in dropped.json')
        total_letters = got['ar'] + got['lat']
        if total_letters >= 120 and got['ar'] / total_letters < args.min_arabic:
            problems.append(f'section {sid}: explanation is only {got["ar"] * 100 // total_letters}% Arabic letters outside .en/code; write it in Egyptian Arabic, do not paste the source language')
        for iid in got['need_img']:
            if iid not in parser.page_imgs and iid not in dropped:
                problems.append(f'section {sid}: figure {iid} ({images[iid]["file"]}, book p.{images[iid]["page"]}) is not placed (add data-img-id="{iid}") or waived in dropped.json')
    for src in parser.srcs:
        if re.match(r'^(?:[a-z]+:|/|\\)', src, re.I):
            problems.append(f'{src}: points outside the item; every image, audio and video must be a file inside it')
            continue
        target = (page.parent / src.split('#')[0].split('?')[0]).resolve()
        if site.resolve() not in target.parents:
            problems.append(f'{src}: points outside the item folder')
        elif not target.is_file():
            problems.append(f'{src}: file is missing from the item (run book_scaffold.py to copy assets and media)')
    if ch['words'] >= 300 and parser.quiz_cards < max(1, len(ch['sections']) // 2):
        problems.append(f'chapter has {parser.quiz_cards} quiz-card(s); need >= {max(1, len(ch["sections"]) // 2)}')
    for s in ch['sections']:
        for kid in s['code']:
            if kid in dropped:
                continue
            src = codes[kid]
            src_lines = code_lines(src['text'])
            conts = [c for c in parser.containers if kid in c['ids']]
            if not conts:
                problems.append(f'{kid} ({src["lines"]} lines, book p.{src["page"]}) is not on the page (add data-code-id="{kid}" to its .code-builder / .live-runner / pre)')
                continue
            have = {l for c in conts for l in c['lines']}
            missing = [l for l in src_lines if l not in have]
            if src_lines and (len(src_lines) - len(missing)) / len(src_lines) < args.min_code:
                problems.append(f'{kid}: only {len(src_lines) - len(missing)}/{len(src_lines)} source lines reproduced (first missing: {missing[0][:60]!r})')
            if len(src_lines) >= args.builder_min_lines and not any(c['kind'] == 'builder' for c in conts):
                problems.append(f'{kid}: {len(src_lines)} lines must be taught through a step-by-step .code-builder, not one block')
            for c in conts:
                for n, b in enumerate(c['blocks'], 1):
                    nl = len(code_lines(b.get('code', '')))
                    if nl > args.max_step_lines:
                        problems.append(f'{kid} builder step {n} "{b.get("title", "")}" has {nl} lines; max is {args.max_step_lines}. Split it')
                    if not b.get('steps'):
                        problems.append(f'{kid} builder step {n} "{b.get("title", "")}" has no line-by-line explanation (steps)')
    return problems, stats


def answer_norm(text: str) -> str:
    text = re.sub(r'<[^>]+>', ' ', str(text)).lower().replace('’', "'").replace("'", '')
    return ' ' + re.sub(r'[^a-z0-9]+', ' ', text).strip() + ' '


EX_SHARE = 0.9       # interactive + waived exercises must reach 90% of the source's lettered exercises
WAIVER_SHARE = 0.25  # and waivers may cover at most a quarter of them
WAIVER_KINDS = ('pair-speaking', 'open-writing', 'duplicate', 'miscount')


def exercise_waivers(dropped: dict, sid: str, book: str) -> tuple[list[str], list[str]]:
    """Per-exercise waivers "2.2:WB C" / "2.2:WB Grammar B" with a typed reason ("pair-speaking: ..."). Blanket
    section waivers are not accepted any more: an agent once waived 118 of them to skip the Workbook and tests."""
    ok, bad = [], []
    for k, v in dropped.items():
        if not k.startswith(f'{sid}:{book.upper()} '):
            continue
        reason = str(v).strip()
        kind = reason.split(':', 1)[0].strip().lower()
        (ok if kind in WAIVER_KINDS and len(reason.split(':', 1)[-1].strip()) >= 15 else bad).append(k)
    return ok, bad


def language_checks(ch: dict, work: Path, dropped: dict, docs: dict) -> list[str]:
    """Language-course rules that need the authored blocks, not only the page: exercises, teacher notes, pictures,
    wordlist and answer keys."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import book_render
    content = book_render.load_content(work / 'content', ch['id']) or {'sections': {}}
    problems: list[str] = []
    key_text = ''  # every answer key of the course: hub and review keys often sit on pages of other units
    for did, d in docs.items():
        if d.get('role', '').endswith('_key'):
            for pg in range(1, d.get('pages', 0) + 1):
                f = work / 'text' / f'{did}-{pg:04d}.txt'
                if f.is_file():
                    key_text += ' ' + f.read_text(encoding='utf-8', errors='replace')
    key_norm = answer_norm(key_text) if key_text.strip() else ''
    vocab_words: set[str] = set()
    for s in ch['sections']:
        sid = s['id']
        if sid in dropped:
            continue
        blocks = (content['sections'].get(sid) or {}).get('blocks') or []
        if not blocks:
            continue
        roles = {docs.get(d, {}).get('role') for d in s.get('docs', {})}
        kinds = [b.get('t') for b in blocks]
        ex = [b for b in blocks if b.get('t') in ('ex', 'dialogue')]
        names = {'sb': "Student's Book", 'wb': 'Workbook', 'ws': 'worksheet', 'vw': 'video worksheet', 'test': 'test'}
        for book, label in names.items():
            src_n = (s.get('exercises') or {}).get(book, 0)
            if f'{sid}:{book}-exercises' in dropped:
                problems.append(f'section {sid}: blanket waiver "{sid}:{book}-exercises" is not accepted; waive single exercises '
                                f'("{sid}:{book.upper()} C": "pair-speaking: ...") or build them')
            if not src_n:
                continue
            have = len({str(b.get('src', '')).strip().lower() for b in ex if str(b.get('src', '')).strip().lower().startswith(book + ' ')})
            waived, bad = exercise_waivers(dropped, sid, book)
            problems += [f'section {sid}: waiver "{k}" needs a reason that starts with one of {", ".join(WAIVER_KINDS)} and explains it' for k in bad]
            want = math.ceil(EX_SHARE * src_n)
            cap = max(1, math.ceil(WAIVER_SHARE * src_n))
            if len(waived) > cap:
                problems.append(f'section {sid}: {len(waived)} {label} exercises waived, at most {cap} of ~{src_n} may be; build the rest')
            if have + min(len(waived), cap) < want:
                problems.append(f'section {sid}: {have} interactive {label} exercise(s) (+{len(waived)} waived) for about {src_n} in the source '
                                f'(A, B, C...); need {want}. Turn each into an ex/dialogue block with src "{book.upper()} {sid} <part> <letter>" '
                                f'(speaking tasks become dialogue blocks), or waive one exercise at a time with a typed reason')
        if 'tb' in roles and s.get('kind') in ('opener', 'lesson', 'part', 'review') and 'teacher' not in kinds and f'{sid}:teacher' not in dropped:
            problems.append(f'section {sid}: the Teacher\'s Book has notes for this part; add a teacher block (what the teacher does, how you benefit), or waive "{sid}:teacher"')
        sb_pages = [p for d, pages in s.get('docs', {}).items() if docs.get(d, {}).get('role') == 'sb' for p in pages]
        pics = sum(1 for b in blocks if b.get('t') in ('fig', 'page')) + sum(1 for b in blocks if b.get('t') == 'ex' and b.get('img')) + \
            sum(1 for b in blocks if b.get('t') == 'vocab' for it in b.get('items', []) if it.get('img'))
        want_pics = math.ceil(len(sb_pages) / 2)
        if s.get('kind') in ('lesson', 'part', 'review', 'opener') and pics < want_pics and f'{sid}:images' not in dropped:
            problems.append(f'section {sid}: {pics} picture(s) for {len(sb_pages)} book page(s); cut the book\'s pictures with '
                            f'lang_course.py crop and frame them (fig / vocab img / ex img), or waive "{sid}:images"')
        for b in blocks:
            if b.get('t') == 'vocab':
                vocab_words |= {answer_norm(it.get('en', '')).strip() for it in b.get('items', [])}
            if b.get('t') != 'ex' or b.get('own') or not key_norm or not str(b.get('src', '')).strip().upper().startswith(('SB', 'WB')):
                continue
            answers: list[list[str]] = []
            for it in b.get('items', []):
                if b['kind'] == 'gap':
                    answers += [a.split('|') for a in it.get('a', [])]
                elif b['kind'] == 'choose' and isinstance(it.get('a'), int) and it.get('opts'):
                    answers.append([it['opts'][it['a']]])
                elif b['kind'] == 'order':
                    answers.append([it.get('a', '')])
            if len(answers) < 2:
                continue
            found = sum(1 for alts in answers if any(answer_norm(a) in key_norm for a in alts if answer_norm(a).strip()))
            if found / len(answers) < 0.6:
                problems.append(f'section {sid} {b.get("src")}: only {found}/{len(answers)} answers appear in the course answer keys; '
                                f'copy the answers from the key, or set "own" with the reason (open task, own example)')
    words = [w for w in ch.get('wordlist', []) if w]
    if words and f'{ch["id"]}:wordlist' not in dropped:
        missing = [w for w in words if answer_norm(w).strip() not in vocab_words]
        if len(missing) > 0.1 * len(words):
            problems.append(f'unit wordlist: {len(missing)}/{len(words)} words have no vocab card in this unit (e.g. {", ".join(missing[:12])})')
    return problems


def main() -> int:
    ap = argparse.ArgumentParser(description='Check that the built site covers the whole book.')
    ap.add_argument('work', help='book_extract.py output directory')
    ap.add_argument('site', help='Website project directory')
    ap.add_argument('--chapter', type=int, action='append', help='Check only this chapter id (repeatable)')
    ap.add_argument('--min-ratio', type=float, default=None, help='explanation words / source words per section (default 0.25; 0.15 for video transcripts)')
    ap.add_argument('--min-words', type=int, default=35)
    ap.add_argument('--min-arabic', type=float, default=0.35)
    ap.add_argument('--min-code', type=float, default=0.9)
    ap.add_argument('--max-step-lines', type=int, default=8)
    ap.add_argument('--builder-min-lines', type=int, default=12)
    ap.add_argument('--full', action='store_true', help='Also require index.html and run the web-explainer site verifier')
    ap.add_argument('--update-progress', action='store_true')
    ap.add_argument('--json', action='store_true')
    args = ap.parse_args()

    work, site = Path(args.work).expanduser().resolve(), Path(args.site).expanduser().resolve()
    chapters = json.loads((work / 'chapters.json').read_text(encoding='utf-8'))
    images = {i['id']: i for i in json.loads((work / 'images.json').read_text(encoding='utf-8'))}
    codes = {c['id']: c for c in json.loads((work / 'code.json').read_text(encoding='utf-8'))}
    if args.min_ratio is None:
        meta = json.loads((work / 'meta.json').read_text(encoding='utf-8')) if (work / 'meta.json').is_file() else {}
        args.min_ratio = 0.15 if meta.get('source_type') in ('video', 'playlist') else 0.25
    meta_all = json.loads((work / 'meta.json').read_text(encoding='utf-8')) if (work / 'meta.json').is_file() else {}
    is_language = meta_all.get('source_type') == 'language'
    args.language = is_language  # language pages: button labels never count as explanation words
    docs = json.loads((work / 'docs.json').read_text(encoding='utf-8')) if (work / 'docs.json').is_file() else {}
    dropped_path = work / 'dropped.json'
    dropped = json.loads(dropped_path.read_text(encoding='utf-8')) if dropped_path.is_file() else {}
    for extra in sorted((work / 'dropped.d').glob('*.json')) if (work / 'dropped.d').is_dir() else []:
        dropped.update(json.loads(extra.read_text(encoding='utf-8')))  # one file per chapter, so parallel builders never collide
    bad_waivers = [k for k, v in dropped.items() if not str(v).strip()]

    report: dict = {'chapters': {}, 'site': []}
    status: dict[str, str] = {}
    for ch in chapters:
        if args.chapter and ch['id'] not in args.chapter:
            continue
        page = site / 'pages' / f"ch-{ch['id']:02d}.html"
        if ch['optional'] and not page.is_file():
            report['chapters'][ch['id']] = {'title': ch['title'], 'ok': True, 'problems': [], 'note': 'optional chapter skipped'}
            status[str(ch['id'])] = 'skipped'
            continue
        problems, stats = check_chapter(ch, site, images, codes, dropped, args)
        if is_language and page.is_file():
            problems += language_checks(ch, work, dropped, docs)
        report['chapters'][ch['id']] = {'title': ch['title'], 'ok': not problems, 'problems': problems, **stats}
        status[str(ch['id'])] = 'done' if not problems else ('building' if page.is_file() else 'pending')
    if bad_waivers:
        report['site'].append(f'dropped.json waivers without a reason: {", ".join(bad_waivers)}')
    if args.full:
        if not (site / 'index.html').is_file():
            report['site'].append('index.html missing')
        verifier = load_verifier(Path(__file__).resolve().parents[1])
        if verifier is not None:  # optional extra checks when emad-web-explainer sits next to this skill
            report['site'] += verifier.verify_project(site)
        import subprocess
        gate = subprocess.run([sys.executable, str(Path(__file__).with_name('book_design_gate.py')), str(work), str(site), '--json'], capture_output=True, text=True)
        try:
            report['site'] += [f'design: {p}' for p in json.loads(gate.stdout)['problems']]
        except (ValueError, KeyError):
            report['site'].append(f'design gate did not run: {gate.stderr.strip()[:200]}')
    if args.update_progress:
        prog_path = work / 'progress.json'
        prog = json.loads(prog_path.read_text(encoding='utf-8')) if prog_path.is_file() else {}
        prog.update(status)
        prog_path.write_text(json.dumps(prog, indent=2) + '\n', encoding='utf-8')
    ok = all(c['ok'] for c in report['chapters'].values()) and not report['site']
    report['ok'] = ok
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        for cid, c in report['chapters'].items():
            mark = 'PASS' if c['ok'] else 'FAIL'
            print(f"{mark} chapter {cid}: {c['title']}" + (f" ({c.get('built', 0)}/{c.get('sections', 0)} sections built)" if 'sections' in c else f" [{c.get('note', '')}]"))
            for p in c['problems']:
                print(f'   - {p}')
        for p in report['site']:
            print(f'FAIL site: {p}')
        done = sum(1 for c in report['chapters'].values() if c['ok'])
        print(f"\n{done}/{len(report['chapters'])} chapters pass. {'BOOK FULLY COVERED' if ok and done == len(chapters) else 'Not done yet.'}")
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
