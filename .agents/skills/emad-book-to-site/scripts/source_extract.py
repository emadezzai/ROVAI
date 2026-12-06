#!/usr/bin/env python3
"""Extract ANY source into the same work-dir contract as book_extract.py, so the rest of the pipeline
(scaffold, render, design gate, coverage gate, library) is identical for every source.

Source types (auto-detected, or forced with --type):
  book     .pdf / .epub                      -> delegates to book_extract.py
  article  one web page URL, or a local .html/.md/.txt file
           chapter = the article, sections = its <h2> headings, images downloaded in order
  docs     a documentation site (start URL); crawls same-site pages under the start path in link order
           (robots.txt respected). <=40 pages: one chapter per page. More: chapters = top-level path groups,
           sections = pages
  video    YouTube / any yt-dlp URL, or a local video file, any length (24h is fine)
           transcript from subtitles (manual > auto), local files: sidecar .srt/.vtt, embedded subs, or
           whisper.cpp with --whisper-model. Chapters = the video's own chapters, else --chapter-minutes
           chunks; sections = --section-minutes slices. Frames every --frame-every seconds when ffmpeg
           can reach the video (stream URL, no full download). No frames -> transcript only.
  playlist remote playlist/course URL: one video = one chapter, source order and stable identity.
  course   a local folder: subfolders = chapters, files = lessons (sections), natural sort order.
           Videos (transcript + frames), PDFs/EPUBs (text + images), .md/.txt/.html, .ipynb, code files,
           screenshots/images. Unknown files are listed as warnings.

Output: chapters.json, chapters/ch-NN.md, images/, images.json, code.json, meta.json (with source_type and
page_unit), book-map.md, progress.json. "page" means: pdf page (book), page index (docs), minute (video),
lesson number (course), 1 (article).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import urllib.robotparser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import book_extract as bx  # noqa: E402

UA = 'Mozilla/5.0 (compatible; source-to-site/1.0)'
VIDEO_EXT = {'.mp4', '.mkv', '.mov', '.webm', '.m4v', '.avi', '.flv', '.wmv', '.mp3', '.m4a', '.wav'}
IMAGE_EXT = {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'}
CODE_EXT = {'.py', '.js', '.ts', '.tsx', '.jsx', '.java', '.c', '.cpp', '.h', '.cs', '.go', '.rs', '.rb', '.php', '.sql', '.sh', '.kt', '.swift', '.css', '.scss', '.xml', '.yaml', '.yml', '.json', '.toml'}
VIDEO_HOSTS = ('youtube.com', 'youtu.be', 'vimeo.com', 'dailymotion.com', 'twitch.tv', 'facebook.com', 'tiktok.com', 'loom.com', 'wistia', 'udemy.com', 'coursera.org')
HSIZE_LEVEL = {24.0: 1, 18.0: 2, 14.0: 3, 12.0: 3, 11.0: 3}


def natural_key(p):
    name = p if isinstance(p, str) else p.name
    return [(0, int(t), '') if t.isdigit() else (1, 0, t.lower()) for t in re.split(r'(\d+)', name)]


def clean_name(stem: str) -> str:
    s = re.sub(r'[_]+', ' ', stem)
    s = re.sub(r'^\s*\d+[\s.\-_)]*', '', s).strip()
    return s or stem


def text_item(text: str, page: int, *, mono=False, size=10.0, x=0.0, t0=None) -> dict:
    it = {'t': 'text', 'text': text, 'size': size, 'bold': size > 10, 'mono': mono, 'x': x, 'y': 0, 'h': 12, 'page': page, 'margin': False, 'para': not mono}
    if t0 is not None:
        it['t0'] = t0
    return it


def hms(sec: float) -> str:
    sec = int(sec)
    return f'{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}'


# --------------------------------------------------------------------------- web


class Fetcher:
    def __init__(self, delay: float = 0.3):
        self.cache: dict[str, tuple[bytes, str, str] | None] = {}
        self.robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
        self.delay = delay

    def allowed(self, url: str) -> bool:
        parts = urllib.parse.urlsplit(url)
        root = f'{parts.scheme}://{parts.netloc}'
        if root not in self.robots:
            rp = urllib.robotparser.RobotFileParser(root + '/robots.txt')
            try:
                got = self.get(root + '/robots.txt')
                # RobotFileParser.read() uses the default urllib UA, which WAFs
                # (e.g. Cloudflare) answer with 403 -> disallow_all. Fetch with
                # our own headers instead; unreachable robots means allow all.
                rp.parse(decode(got[0], got[1]).splitlines()) if got else setattr(rp, 'allow_all', True)
            except Exception:
                rp = None
            self.robots[root] = rp
        rp = self.robots[root]
        return True if rp is None else rp.can_fetch(UA, url)

    def get(self, url: str, limit: int = 15_000_000) -> tuple[bytes, str, str] | None:
        if url in self.cache:
            return self.cache[url]
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read(limit + 1)
                res = None if len(data) > limit else (data, r.headers.get('Content-Type', ''), r.geturl())
        except Exception:
            res = None
        self.cache[url] = res
        time.sleep(self.delay)
        return res


def decode(data: bytes, ctype: str) -> str:
    m = re.search(r'charset=([\w-]+)', ctype or '')
    for enc in ([m.group(1)] if m else []) + ['utf-8', 'cp1256', 'latin-1']:
        try:
            return data.decode(enc)
        except (LookupError, UnicodeDecodeError):
            continue
    return data.decode('utf-8', 'replace')


def page_title(html_text: str) -> str:
    import html as _h
    for pat in (r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)', r'<h1[^>]*>(.*?)</h1>', r'<title[^>]*>(.*?)</title>'):
        m = re.search(pat, html_text, re.S | re.I)
        if m:
            t = re.sub(r'\s+', ' ', _h.unescape(re.sub(r'<[^>]+>', '', m.group(1)))).strip()
            if t:
                return t[:150]
    return 'Untitled'


def main_content(html_text: str) -> str:
    arts = re.findall(r'<article\b.*?</article>', html_text, re.S | re.I)
    if arts:
        return max(arts, key=len)
    m = re.search(r'<main\b.*</main>', html_text, re.S | re.I)
    if m:
        return m.group(0)
    m = re.search(r'<div[^>]+role=["\']main["\'].*', html_text, re.S | re.I)
    if m:
        return m.group(0)
    m = re.search(r'<body\b.*</body>', html_text, re.S | re.I)
    return m.group(0) if m else html_text


def ext_from(url: str, ctype: str) -> str:
    ct = (ctype or '').split(';')[0].strip().lower()
    by_type = {'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg'}
    if ct in by_type:
        return by_type[ct]
    return Path(urllib.parse.urlsplit(url).path).suffix.lstrip('.').lower() or 'png'


def parse_html(html_text: str, base: str, page: int, ctx: dict, fetcher: Fetcher | None) -> list[dict]:
    def loader(src: str):
        if fetcher is None:  # local file
            p = (Path(base).parent / urllib.parse.unquote(src.split('#')[0].split('?')[0])).resolve()
            return (p.read_bytes(), p.suffix.lstrip('.')) if p.is_file() else None
        url = urllib.parse.urljoin(base, src)
        got = fetcher.get(url)
        if not got:
            return None
        ext = ext_from(url, got[1])
        return (got[0], ext) if got[1].lower().startswith('image') or ext in bx.IMG_EXT else None
    parser = bx.EpubDoc(loader, page, ctx['img_dir'], ctx['images'], ctx['seen'], skip_extra={'nav', 'footer', 'aside', 'form', 'button', 'select', 'iframe'})
    parser.feed(main_content(html_text))
    parser.flush()
    for it in parser.out:  # permalink marks docs sites append to headings
        if it['t'] == 'text' and not it['mono']:
            it['text'] = re.sub(r'\s*(¶|#|🔗|Link to this heading|Permalink)\s*$', '', it['text']).strip()
    return [it for it in parser.out if it['t'] != 'text' or it['text']]


def doc_bounds(items: list[dict], offset: int, title: str, chap_level: int, consumed: set[int], subs: dict[int, int]) -> list[dict]:
    """Bounds for one web/html doc whose items start at global index `offset`.
    chap_level=1: doc is a chapter (h2 -> sections). chap_level=2: doc is a section (h2/h3 -> sub-headings)."""
    bounds = [{'level': chap_level, 'title': title, 'idx': offset, 'span': 0, 'page': items[0]['page'] if items else 1}]
    h1_done = False
    for k, it in enumerate(items):
        if it['t'] != 'text' or it['mono']:
            continue
        lvl = HSIZE_LEVEL.get(it['size'])
        if lvl == 1 and not h1_done:
            consumed.add(offset + k)
            h1_done = True
        elif lvl == 2 and chap_level == 1:
            bounds.append({'level': 2, 'title': it['text'], 'idx': offset + k, 'span': 1, 'page': it['page']})
        elif lvl in (1, 2, 3):
            subs[offset + k] = 2
    return bounds


def crawl_docs(start: str, fetcher: Fetcher, max_pages: int) -> list[tuple[str, str]]:
    parts = urllib.parse.urlsplit(start)
    prefix_path = parts.path if parts.path.endswith('/') else parts.path.rsplit('/', 1)[0] + '/'
    scope = f'{parts.scheme}://{parts.netloc}{prefix_path}'
    order, seen, pages = [start.split('#')[0]], {start.split('#')[0]}, []
    i = 0
    while i < len(order) and len(pages) < max_pages:
        url = order[i]
        i += 1
        if not fetcher.allowed(url):
            continue
        got = fetcher.get(url)
        if not got or 'html' not in got[1].lower():
            continue
        html_text = decode(got[0], got[1])
        pages.append((url, html_text))
        for href in re.findall(r'<a\b[^>]*href=["\']([^"\'#]+)', html_text, re.I):
            nxt = urllib.parse.urljoin(url, href).split('#')[0].split('?')[0]
            if nxt.startswith(scope) and nxt not in seen and not re.search(r'\.(png|jpe?g|gif|svg|webp|pdf|zip|css|js|xml|json|txt)$', nxt, re.I):
                seen.add(nxt)
                order.append(nxt)
    return pages


def extract_web(source: str, kind: str, ctx: dict, args) -> tuple[list, list, list, int, str]:
    fetcher = Fetcher()
    stream: list[dict] = []
    bounds: list[dict] = []
    consumed: set[int] = set()
    subs: dict[int, int] = {}
    warnings: list[str] = []
    if kind == 'article':
        if Path(source).expanduser().is_file():
            p = Path(source).expanduser().resolve()
            raw = p.read_text(encoding='utf-8', errors='replace')
            if p.suffix.lower() in ('.md', '.txt'):
                items, subs_local = text_file_items(raw, 1, p.suffix.lower() == '.md')
                title = args.title or clean_name(p.stem)
                stream.extend(items)
                bounds.append({'level': 1, 'title': title, 'idx': 0, 'span': 0, 'page': 1})
                for k, lvl in subs_local.items():
                    if lvl == 2:
                        bounds.append({'level': 2, 'title': items[k]['text'], 'idx': k, 'span': 1, 'page': 1})
                    else:
                        subs[k] = 2
                return stream, bounds, [consumed, subs], 1, 'article'
            items = parse_html(raw, str(p), 1, ctx, None)
            title = args.title or page_title(raw)
        else:
            if not fetcher.allowed(source):
                sys.exit(f'robots.txt disallows fetching {source}')
            got = fetcher.get(source)
            if not got:
                sys.exit(f'Could not fetch {source}')
            raw = decode(got[0], got[1])
            items = parse_html(raw, got[2], 1, ctx, fetcher)
            title = args.title or page_title(raw)
        stream.extend(items)
        bounds += doc_bounds(items, 0, title, 1, consumed, subs)
        return stream, bounds, [consumed, subs], 1, 'web-page'

    pages = crawl_docs(source, fetcher, args.max_pages)
    if not pages:
        sys.exit(f'No documentation pages fetched from {source}')
    if len(pages) >= args.max_pages:
        warnings.append(f'Stopped at --max-pages {args.max_pages}; raise it to include more of the site.')
    grouped = len(pages) > 40
    scope_path = urllib.parse.urlsplit(source).path
    scope_path = scope_path if scope_path.endswith('/') else scope_path.rsplit('/', 1)[0] + '/'
    last_group = None
    for n, (url, raw) in enumerate(pages, 1):
        items = parse_html(raw, url, n, ctx, fetcher)
        if not items:
            continue
        title = page_title(raw)
        off = len(stream)
        stream.extend(items)
        if grouped:
            rel = urllib.parse.urlsplit(url).path[len(scope_path):].strip('/')
            group = rel.split('/')[0] if '/' in rel else '(overview)'
            if group != last_group:
                bounds.append({'level': 1, 'title': clean_name(group).replace('-', ' ').title() if group != '(overview)' else 'Overview', 'idx': off, 'span': 0, 'page': n})
                last_group = group
            bounds += doc_bounds(items, off, title, 2, consumed, subs)
        else:
            bounds += doc_bounds(items, off, title, 1, consumed, subs)
    ctx['warnings'] += warnings
    return stream, bounds, [consumed, subs], len(pages), 'web-page'


def text_file_items(raw: str, page: int, markdown: bool) -> tuple[list[dict], dict[int, int]]:
    items: list[dict] = []
    subs: dict[int, int] = {}
    in_code, para = False, []

    def flush():
        if para:
            items.append(text_item(' '.join(para), page))
            para.clear()
    for line in raw.splitlines():
        if markdown and line.strip().startswith('```'):
            flush()
            in_code = not in_code
            continue
        if in_code:
            if line.strip():
                items.append(text_item(line.rstrip(), page, mono=True, x=(len(line) - len(line.lstrip())) * 6.0))
            continue
        m = re.match(r'^(#{1,4})\s+(.*)', line) if markdown else None
        if m:
            flush()
            subs[len(items)] = 2 if len(m.group(1)) <= 2 else 3
            items.append(text_item(m.group(2).strip(), page, size=18.0))
        elif not line.strip():
            flush()
        else:
            para.append(line.strip())
    flush()
    return items, subs


# --------------------------------------------------------------------------- video


def run(cmd: list[str], timeout: int = 900) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def parse_vtt(text: str) -> list[tuple[float, str]]:
    """Cues as (start_seconds, line). Rolling auto-captions are de-duplicated."""
    def secs(ts: str) -> float:
        p = ts.replace(',', '.').split(':')
        p = [float(x) for x in p]
        return p[0] * 3600 + p[1] * 60 + p[2] if len(p) == 3 else p[0] * 60 + p[1]
    out: list[tuple[float, str]] = []
    last = ''
    for block in re.split(r'\n\s*\n', text.replace('\r', '')):
        m = re.search(r'(\d{1,2}:?\d{2}:\d{2}[.,]\d{3})\s*-->', block)
        if not m:
            continue
        start = secs(m.group(1))
        lines = block.split('\n')[block.split('\n').index(next(l for l in block.split('\n') if '-->' in l)) + 1:]
        for ln in lines:
            ln = re.sub(r'<[^>]+>', '', ln).strip()
            ln = re.sub(r'\s+', ' ', ln)
            if ln and ln != last:
                out.append((start, ln))
                last = ln
    return out


def video_transcript(source: str, is_url: bool, tmp: Path, args, warnings: list[str]) -> tuple[list[tuple[float, str]], dict]:
    meta: dict = {}
    if is_url:
        if not shutil.which('yt-dlp'):
            sys.exit('Video URLs need yt-dlp (brew install yt-dlp).')
        info = run(['yt-dlp', '-J', '--no-warnings', '--no-playlist', source], timeout=180)
        if info.returncode != 0:
            sys.exit(f'yt-dlp could not read {source}: {info.stderr.strip()[:300]}')
        meta = json.loads(info.stdout)
        manual = set((meta.get('subtitles') or {}).keys()) - {'live_chat'}
        auto = set((meta.get('automatic_captions') or {}).keys())
        orig = meta.get('language') or next((k[:-5] for k in auto if k.endswith('-orig')), None) or 'en'
        base = orig.split('-')[0]
        # original language first (manual, then auto), then English, then Arabic; never an auto-translation if avoidable
        plan = [('--write-subs', l) for l in (orig, base) if l in manual] + \
               [('--write-auto-subs', l) for l in (f'{orig}-orig', orig, base) if l in auto] + \
               [('--write-subs', l) for l in ('en', 'ar') if l in manual] + [('--write-auto-subs', 'en')]
        chosen = None
        for flag, lang in plan:
            run(['yt-dlp', '--skip-download', flag, '--sub-langs', lang, '--sub-format', 'vtt/srt/best', '--convert-subs', 'vtt',
                 '--no-playlist', '-o', str(tmp / 'video.%(ext)s'), source], timeout=300)
            subs = sorted(tmp.glob('video*.vtt'))
            if subs:
                chosen = subs[0]
                if flag == '--write-auto-subs':
                    warnings.append(f'Transcript comes from automatic captions ({lang}); names and terms may be misspelled.')
                if not lang.startswith(base):
                    warnings.append(f'No subtitles in the original language ({orig}); used {lang}.')
                break
        if chosen is None:
            vid_id = meta.get('id')
            if not vid_id:
                m = re.search(r'(?:v=|/)([0-9A-Za-z_-]{11})', source)
                vid_id = m.group(1) if m else None
            if vid_id:
                try:
                    from youtube_transcript_api import YouTubeTranscriptApi
                    fetched = YouTubeTranscriptApi().fetch(vid_id)
                    if fetched:
                        cues = [(float(item.start), item.text.replace('\n', ' ')) for item in fetched]
                        meta['transcript_language'] = 'en'
                        warnings.append('Transcript fetched via youtube-transcript-api fallback.')
                        return cues, meta
                except Exception as ex:
                    warnings.append(f'youtube-transcript-api fallback failed: {ex}')
            sys.exit('This video has no subtitles or automatic captions. Download it and run again with --whisper-model.')
        meta['transcript_language'] = lang
        return parse_vtt(chosen.read_text(encoding='utf-8', errors='replace')), meta
    p = Path(source).expanduser().resolve()
    probe = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:format_tags=title', '-show_chapters', '-of', 'json', str(p)], timeout=60) if shutil.which('ffprobe') else None
    if probe and probe.returncode == 0:
        pj = json.loads(probe.stdout)
        meta = {'title': (pj.get('format', {}).get('tags') or {}).get('title') or clean_name(p.stem), 'duration': float(pj.get('format', {}).get('duration') or 0),
                'chapters': [{'start_time': float(c['start_time']), 'end_time': float(c['end_time']), 'title': (c.get('tags') or {}).get('title', '')} for c in pj.get('chapters', [])]}
    else:
        meta = {'title': clean_name(p.stem), 'duration': 0, 'chapters': []}
    for side in (p.with_suffix('.vtt'), p.with_suffix('.srt'), *sorted(p.parent.glob(p.stem + '*.vtt')), *sorted(p.parent.glob(p.stem + '*.srt'))):
        if side.is_file():
            return parse_vtt(side.read_text(encoding='utf-8', errors='replace')), meta
    if shutil.which('ffmpeg'):
        emb = tmp / 'embedded.vtt'
        r = run(['ffmpeg', '-y', '-v', 'error', '-i', str(p), '-map', '0:s:0', str(emb)], timeout=300)
        if r.returncode == 0 and emb.is_file() and emb.stat().st_size > 20:
            return parse_vtt(emb.read_text(encoding='utf-8', errors='replace')), meta
    model = args.whisper_model
    wcli = shutil.which('whisper-cli') or shutil.which('whisper-cpp')
    if model and wcli and shutil.which('ffmpeg'):
        wav = tmp / 'audio.wav'
        run(['ffmpeg', '-y', '-v', 'error', '-i', str(p), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', str(wav)], timeout=3600)
        r = run([wcli, '-m', str(Path(model).expanduser()), '-f', str(wav), '-ovtt', '-of', str(tmp / 'whisper'), '-l', args.language], timeout=6 * 3600)
        out = tmp / 'whisper.vtt'
        if out.is_file():
            warnings.append('Transcript made locally with whisper.cpp; check names and terms.')
            return parse_vtt(out.read_text(encoding='utf-8', errors='replace')), meta
        sys.exit(f'whisper.cpp failed: {r.stderr.strip()[:300]}')
    sys.exit(f'No transcript for {p.name}: add a .srt/.vtt next to it, or pass --whisper-model /path/to/ggml-base.bin (whisper.cpp is {"installed" if wcli else "not installed"}).')


def grab_frames(source: str, is_url: bool, times: list[float], ctx: dict, page_of, warnings: list[str]) -> dict[float, str]:
    if not times or not shutil.which('ffmpeg'):
        return {}
    target = str(Path(source).expanduser().resolve()) if not is_url else None
    if is_url:
        r = run(['yt-dlp', '-g', '-f', 'bv*[height<=480]/b[height<=480]/bv*/b', '--no-playlist', source], timeout=120)
        target = r.stdout.strip().splitlines()[0] if r.returncode == 0 and r.stdout.strip() else None
        if not target:
            warnings.append('Could not get a video stream for frames; the site will use the transcript only.')
            return {}
    got: dict[float, str] = {}
    fails = 0
    with tempfile.TemporaryDirectory() as td:
        for t in times:
            f = Path(td) / f'f{int(t)}.jpg'
            try:
                r = run(['ffmpeg', '-y', '-v', 'error', '-ss', str(t), '-i', target, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', str(f)], timeout=30)
                if r.returncode == 0 and f.is_file() and f.stat().st_size > 2000:
                    iid = bx.save_image(f.read_bytes(), 'jpg', ctx['images'], ctx['seen'], ctx['img_dir'], page_of(t), w=960, h=540)
                    ctx['images'][iid]['kind'] = 'frame'
                    ctx['images'][iid]['caption'] = f'Frame at {hms(t)}'
                    got[t] = iid
                else:
                    fails += 1
            except subprocess.TimeoutExpired:
                fails += 1
            if fails >= 3 and not got:
                warnings.append('Frame capture keeps failing; continuing with the transcript only.')
                break
    return got


def extract_video(source: str, ctx: dict, args, chapter_offset: int = 0, page_base: int | None = None) -> tuple[list, list, dict]:
    """Returns (stream, bounds, meta). page = minute (or page_base for course lessons)."""
    is_url = bool(re.match(r'https?://', source))
    with tempfile.TemporaryDirectory() as td:
        cues, vmeta = video_transcript(source, is_url, Path(td), args, ctx['warnings'])
    if not cues:
        sys.exit('Transcript is empty.')
    duration = float(vmeta.get('duration') or cues[-1][0] + 5)

    def page_of(t: float) -> int:
        return page_base if page_base is not None else int(t // 60)
    frame_times = [] if args.frame_every <= 0 else [float(t) for t in range(30, int(duration), args.frame_every)][:args.max_frames]
    frames = grab_frames(source, is_url, frame_times, ctx, page_of, ctx['warnings']) if frame_times else {}

    stream: list[dict] = []
    para: list[str] = []
    p_start = cues[0][0]
    pending_frames = sorted(frames.items())
    for t, line in cues + [(duration + 1, '')]:
        while pending_frames and pending_frames[0][0] <= t and not para:
            ft, iid = pending_frames.pop(0)
            stream.append({'t': 'img', 'id': iid, 'page': page_of(ft), 'y': 0, 't0': ft})
        if para and (t - p_start >= args.paragraph_seconds or not line):
            stream.append(text_item(f'[{hms(p_start)}] ' + ' '.join(para), page_of(p_start), t0=p_start))
            para = []
            while pending_frames and pending_frames[0][0] <= t:
                ft, iid = pending_frames.pop(0)
                stream.append({'t': 'img', 'id': iid, 'page': page_of(ft), 'y': 0, 't0': ft})
        if line:
            if not para:
                p_start = t
            para.append(line)

    def idx_at(sec: float) -> int:
        return next((i for i, it in enumerate(stream) if it.get('t0', 0) >= sec), len(stream))
    chapters = [c for c in (vmeta.get('chapters') or []) if c.get('end_time', 0) > c.get('start_time', 0)]
    if not chapters:
        step = args.chapter_minutes * 60
        chapters = [{'start_time': s, 'end_time': min(s + step, duration), 'title': f'Part {k + 1} ({hms(s)}-{hms(min(s + step, duration))})'}
                    for k, s in enumerate(range(0, int(duration) + 1, step)) if s < duration]
    bounds: list[dict] = []
    for c in chapters:
        a, z = float(c['start_time']), float(c['end_time'])
        bounds.append({'level': 1, 'title': c.get('title') or f'{hms(a)}-{hms(z)}', 'idx': idx_at(a), 'span': 0, 'page': page_of(a)})
        sec_len = args.section_minutes * 60
        if z - a > sec_len * 1.5:
            for s in range(int(a), int(z - sec_len / 2), sec_len):
                bounds.append({'level': 2, 'title': f'{hms(s)}-{hms(min(s + sec_len, z))}', 'idx': idx_at(s), 'span': 0, 'page': page_of(s)})
    bounds.sort(key=lambda b: (b['idx'], b['level']))
    dedup, seen_idx = [], set()
    for b in bounds:
        key = (b['idx'], b['level'])
        if key not in seen_idx and b['idx'] < len(stream):
            seen_idx.add(key)
            dedup.append(b)
    vmeta['duration'] = duration
    return stream, dedup, vmeta


def extract_playlist(source: str, ctx: dict, args) -> tuple[list, list, dict]:
    """Enumerate the whole collection in source order; never quietly drop a lesson."""
    if not shutil.which('yt-dlp'):
        sys.exit('Playlist URLs need yt-dlp (brew install yt-dlp).')
    result = run(['yt-dlp', '--flat-playlist', '-J', '--no-warnings', '--yes-playlist', source], timeout=300)
    if result.returncode != 0:
        sys.exit(f'Cannot enumerate playlist: {result.stderr.strip()[:300]}')
    collection = json.loads(result.stdout)
    entries = collection.get('entries')
    if entries is None:
        sys.exit('This URL is a single video, not a playlist; use --type video.')
    stream, bounds, videos, identities = [], [], [], set()
    for position, entry in enumerate(entries, 1):
        if not entry or not entry.get('id'):
            sys.exit(f'Playlist entry {position} is unavailable; extraction incomplete. Existing book must be preserved.')
        identity = str(entry['id'])
        if identity in identities:
            ctx['warnings'].append(f'Duplicate playlist video {identity} at position {position}; kept its first occurrence.')
            continue
        identities.add(identity)
        url = entry.get('webpage_url') or entry.get('url') or ''
        if not url.startswith(('https://', 'http://')):
            host = urllib.parse.urlsplit(source).hostname or ''
            if host == 'youtu.be' or host == 'youtube.com' or host.endswith('.youtube.com'):
                url = 'https://www.youtube.com/watch?v=' + urllib.parse.quote(identity, safe='')
            else:
                sys.exit(f'Playlist entry {position} has no usable video URL.')
        try:
            items, video_bounds, metadata = extract_video(url, ctx, args, page_base=position)
        except SystemExit as error:
            sys.exit(f'Playlist video {position} ({identity}) incomplete: {error}. Existing book must be preserved.')
        title = metadata.get('title') or entry.get('title') or identity
        offset = len(stream)
        bounds.append({'level': 1, 'title': title, 'idx': offset, 'span': 0, 'page': position})
        # A video's chapters become sections; it always remains exactly one book chapter.
        section_indices = set()
        for bound in video_bounds:
            if bound['idx'] not in section_indices:
                bounds.append({**bound, 'level': 2, 'idx': offset + bound['idx']})
                section_indices.add(bound['idx'])
        canonical = {'title': title, 'duration': metadata.get('duration'),
                     'text': [(item.get('t0'), item['text']) for item in items if item['t'] == 'text'],
                     'chapters': metadata.get('chapters') or []}
        fingerprint = hashlib.sha256(json.dumps(canonical, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
        videos.append({'id': identity, 'url': url, 'title': title, 'position': position,
                       'chapter_id': len(videos) + 1, 'fingerprint': fingerprint})
        stream.extend(items)
    if not videos:
        sys.exit('Playlist is empty; existing book must be preserved.')
    return stream, bounds, {'title': collection.get('title') or 'Playlist',
                            'playlist_id': collection.get('id') or source,
                            'playlist_url': source, 'videos': videos}


# --------------------------------------------------------------------------- course folder


def lesson_items(f: Path, page: int, ctx: dict, args, subs: dict[int, int], offset: int) -> list[dict]:
    ext = f.suffix.lower()
    w = ctx['warnings']
    if ext == '.pdf':
        if not _has_fitz():
            w.append(f'{f.name}: PDF skipped (PyMuPDF missing: run book_setup.py --for course)')
            return []
        stream, images, _, _, _, warn = bx.read_pdf(f, ctx['img_dir'], args)
        _merge_images(images, ctx)
        w += warn
        items = bx.drop_margins(stream)
    elif ext == '.epub':
        stream, images, *_ = bx.read_epub(f, ctx['img_dir'], args)
        _merge_images(images, ctx)
        items = stream
    elif ext in VIDEO_EXT:
        try:
            items, _, _ = extract_video(str(f), ctx, args, page_base=page)
        except SystemExit as e:
            w.append(f'{f.name}: {e}')
            return []
    elif ext in ('.srt', '.vtt'):
        if any(f.with_suffix(v).is_file() for v in VIDEO_EXT):
            return []
        items = [text_item(f'[{hms(t)}] {line}', page) for t, line in parse_vtt(f.read_text(encoding='utf-8', errors='replace'))]
    elif ext in ('.md', '.txt', '.markdown'):
        items, local = text_file_items(f.read_text(encoding='utf-8', errors='replace'), page, ext != '.txt')
        for k in local:
            subs[offset + k] = 2
    elif ext in ('.html', '.htm'):
        items = parse_html(f.read_text(encoding='utf-8', errors='replace'), str(f), page, ctx, None)
    elif ext in IMAGE_EXT:
        iid = bx.save_image(f.read_bytes(), ext.lstrip('.').replace('jpeg', 'jpg'), ctx['images'], ctx['seen'], ctx['img_dir'], page, w=0, h=0)
        ctx['images'][iid]['caption'] = ctx['images'][iid]['caption'] or clean_name(f.stem)
        items = [{'t': 'img', 'id': iid, 'page': page, 'y': 0}]
    elif ext == '.ipynb':
        nb = json.loads(f.read_text(encoding='utf-8', errors='replace'))
        items = []
        for cell in nb.get('cells', []):
            src = ''.join(cell.get('source', []))
            if cell.get('cell_type') == 'code':
                items += [text_item(l.rstrip(), page, mono=True, x=(len(l) - len(l.lstrip())) * 6.0) for l in src.splitlines() if l.strip()]
            else:
                md, local = text_file_items(src, page, True)
                for k in local:
                    subs[offset + len(items) + k] = 2
                items += md
    elif ext in CODE_EXT:
        lines = f.read_text(encoding='utf-8', errors='replace').splitlines()
        items = [text_item(l.rstrip(), page, mono=True, x=(len(l) - len(l.lstrip())) * 6.0) for l in lines if l.strip()]
    else:
        w.append(f'{f.relative_to(ctx["root"])}: unsupported file type, skipped')
        return []
    for it in items:
        it['page'] = page
    return items


def _has_fitz() -> bool:
    try:
        import fitz  # noqa: F401
        return True
    except ImportError:
        return False


def _merge_images(images: dict, ctx: dict) -> None:
    for k, v in images.items():
        ctx['images'].setdefault(k, v)


def extract_course(folder: Path, ctx: dict, args) -> tuple[list, list, list, int]:
    ctx['root'] = folder
    stream: list[dict] = []
    bounds: list[dict] = []
    subs: dict[int, int] = {}
    skip = re.compile(r'^(\.|__MACOSX|thumbs\.db|desktop\.ini)', re.I)
    dirs = sorted([d for d in folder.iterdir() if d.is_dir() and not skip.match(d.name)], key=natural_key)
    loose = sorted([f for f in folder.iterdir() if f.is_file() and not skip.match(f.name)], key=natural_key)
    groups = ([(folder.name if not dirs else 'Introduction', loose)] if loose else []) + \
             [(d.name, sorted([f for f in d.rglob('*') if f.is_file() and not any(skip.match(x) for x in f.relative_to(d).parts)], key=lambda p, d=d: [natural_key(x) for x in p.relative_to(d).parts])) for d in dirs]
    lesson = 0
    for gname, files in groups:
        first = True
        for f in files:
            if f.suffix.lower() in ('.srt', '.vtt') and any(f.with_suffix(v).exists() for v in VIDEO_EXT):
                continue
            lesson += 1
            off = len(stream)
            items = lesson_items(f, lesson, ctx, args, subs, off)
            if not items:
                lesson -= 1
                continue
            stream.extend(items)
            if first:
                bounds.append({'level': 1, 'title': clean_name(gname), 'idx': off, 'span': 0, 'page': lesson})
                first = False
            bounds.append({'level': 2, 'title': clean_name(f.stem), 'idx': off, 'span': 0, 'page': lesson})
            print(f'  lesson {lesson}: {f.relative_to(folder)} ({len(items)} items)', file=sys.stderr)
    return stream, bounds, [set(), subs], lesson


# --------------------------------------------------------------------------- main


def detect(source: str) -> str:
    if re.match(r'https?://', source):
        host = (urllib.parse.urlsplit(source).hostname or '').lower()
        if (host == 'youtube.com' or host.endswith('.youtube.com') or host == 'youtu.be') and urllib.parse.parse_qs(urllib.parse.urlsplit(source).query).get('list'):
            return 'playlist'
        if any(h in host for h in VIDEO_HOSTS):
            return 'video'
        path = urllib.parse.urlsplit(source).path.lower()
        if host.startswith(('docs.', 'developer.', 'developers.')) or '/docs' in path or '/documentation' in path or '/reference' in path or '/guide' in path:
            return 'docs'
        return 'article'
    p = Path(source).expanduser()
    if p.is_dir():
        return 'course'
    ext = p.suffix.lower()
    if ext in ('.pdf', '.epub'):
        return 'book'
    if ext in VIDEO_EXT:
        return 'video'
    if ext in ('.html', '.htm', '.md', '.txt', '.markdown'):
        return 'article'
    sys.exit(f'Cannot detect the source type of {source}; pass --type.')


UNITS = {'article': 'web-page', 'docs': 'web-page', 'video': 'minute', 'course': 'lesson', 'playlist': 'lesson'}


def main() -> int:
    ap = argparse.ArgumentParser(description='Extract a book, article, docs site, video or course folder into a work dir.')
    ap.add_argument('source', help='File, folder or URL')
    ap.add_argument('--out', required=True, help='Work dir (book_init.py prints it)')
    ap.add_argument('--type', choices=['auto', 'book', 'article', 'docs', 'video', 'course', 'playlist'], default='auto')
    ap.add_argument('--title', default=None)
    ap.add_argument('--max-pages', type=int, default=200, help='docs: crawl limit')
    ap.add_argument('--chapter-minutes', type=int, default=30, help='video without chapters: chapter length')
    ap.add_argument('--section-minutes', type=int, default=10, help='video: section length inside a chapter')
    ap.add_argument('--paragraph-seconds', type=int, default=45, help='video: transcript paragraph length')
    ap.add_argument('--frame-every', type=int, default=300, help='video: seconds between frames (0 = no frames)')
    ap.add_argument('--max-frames', type=int, default=200)
    ap.add_argument('--whisper-model', default=None, help='local video without subtitles: whisper.cpp ggml model path')
    ap.add_argument('--language', default='auto', help='whisper language code')
    ap.add_argument('--min-image-px', type=int, default=60)
    ap.add_argument('--dpi', type=int, default=170)
    ap.add_argument('--no-vector', action='store_true')
    ap.add_argument('--chapters-json', default=None)
    ap.add_argument('--fallback-pages', type=int, default=20)
    args = ap.parse_args()

    kind = detect(args.source) if args.type == 'auto' else args.type
    if kind == 'course':
        import lang_course
        if lang_course.find_levels(Path(args.source).expanduser().resolve()):
            sys.exit('This folder is a language course (it has a Student\'s Book). Use scripts/lang_course.py scan/extract/build '
                     '(see references/language-course.md): one level becomes one all-in-one book.')
    if kind == 'book':
        cmd = [sys.executable, str(Path(__file__).with_name('book_extract.py')), args.source, '--out', args.out]
        if args.title:
            cmd += ['--title', args.title]
        r = subprocess.run(cmd)
        if r.returncode == 0:
            meta_p = Path(args.out).expanduser() / 'meta.json'
            meta = json.loads(meta_p.read_text(encoding='utf-8'))
            meta['source_type'] = 'book'
            meta_p.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        return r.returncode

    out = Path(args.out).expanduser().resolve()
    (out / 'images').mkdir(parents=True, exist_ok=True)
    ctx = {'img_dir': out / 'images', 'images': {}, 'seen': {}, 'warnings': []}
    print(f'Source type: {kind}', file=sys.stderr)
    extra_meta: dict = {}
    if kind in ('article', 'docs'):
        stream, bounds, (consumed, subs), units, unit = extract_web(args.source, kind, ctx, args)
        title = args.title or next((b['title'] for b in bounds if b['level'] == 1), 'Untitled')
        if kind == 'docs':
            title = args.title or urllib.parse.urlsplit(args.source).netloc
    elif kind == 'playlist':
        stream, bounds, extra_meta = extract_playlist(args.source, ctx, args)
        consumed, subs, units = set(), {}, len(extra_meta['videos'])
        title = args.title or extra_meta.pop('title')
    elif kind == 'video':
        stream, bounds, vmeta = extract_video(args.source, ctx, args)
        consumed, subs, units = set(), {}, int(vmeta['duration'] // 60) + 1
        title = args.title or vmeta.get('title') or 'Video'
        extra_meta = {'duration_seconds': int(vmeta['duration']), 'url': args.source if args.source.startswith('http') else '',
                      'uploader': vmeta.get('uploader') or vmeta.get('channel') or '', 'video_id': vmeta.get('id', '')}
    else:
        folder = Path(args.source).expanduser().resolve()
        stream, bounds, (consumed, subs), units = extract_course(folder, ctx, args)
        title = args.title or clean_name(folder.name)
    if not any(x['t'] == 'text' for x in stream) and not ctx['images']:
        sys.exit('Nothing extracted from the source.')
    chapters, codes = bx.assemble(stream, bounds, consumed, subs)
    if kind == 'playlist':
        if len(chapters) != len(extra_meta['videos']):
            sys.exit('Playlist chapter count mismatch; refusing incomplete output.')
        for chapter, video in zip(chapters, extra_meta['videos']):
            chapter.update(source_id=video['id'], source_url=video['url'], source_title=video['title'],
                           source_position=video['position'], source_fingerprint=video['fingerprint'])
            chapter['optional'] = False
    bx.flag_images(ctx['images'], chapters, stream, args.min_image_px)
    meta = {'title': title, 'source': args.source, 'format': kind, 'source_type': kind, 'pages': units, 'page_unit': UNITS[kind],
            'extractor': f'source_extract/{kind}', 'chapters': len(chapters), **extra_meta}
    bx.write_outputs(out, Path(args.source.rstrip('/').split('/')[-1] or kind), chapters, codes, ctx['images'], stream, meta, ctx['warnings'])
    real = sum(1 for i in ctx['images'].values() if not i['decorative'])
    print(f"Extracted {kind}: {len(chapters)} chapters, {sum(len(c['sections']) for c in chapters)} sections, {real} images, {len(codes)} code listings -> {out}\nReview: {out / 'book-map.md'}")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
