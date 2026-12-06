"""Language-learning blocks: markup (used by book_render.py) and schema checks (used by book_design_gate.py).

Every book type may use them; language courses depend on them. English that the learner reads, hears or answers
sits in .ltr-block / .en containers, so the coverage gate measures the Arabic explanation around it, not the
exercise text. Answers live in data attributes and are checked in the browser by interactive-engine.js.

  {"t":"audio","id":"aud-sb-1-7","x":"what to listen for (Arabic)","script":"optional transcript (English)"}
  {"t":"video","id":"vid-cafehub-u1","x":"...","script":"optional transcript"}
  {"t":"vocab","title":"...","items":[{"en":"architect","ar":"مهندس معماري","say":"آركيتكت","img":"img-0003","ex":"She's an architect."}]}
      say = how an Egyptian reads the WORD in Arabic letters. Words only (max 3 words), never sentences.
  {"t":"ex","kind":"gap|choose|tf|match|order|stress|sort","src":"SB 1.1 B","title":"...","x":"instructions",
   "items":[...], "bank":["optional word bank"], "groups":["for sort"], "audio":"aud-..", "img":"img-..",
   "note":"shown after checking", "own":"why the answers are not from the answer key (open tasks only)"}
      gap    {"q":"I'm from ___.","a":["China"]}           one answer per ___; alternatives "I'm|I am"
      choose {"q":"Keira / Emma is new.","opts":["Keira","Emma"],"a":0}
      tf     {"q":"Anna is from Spain.","a":true}
      match  {"l":"1 five, one, six","r":"516"}              right side is shuffled in the browser
      order  {"words":["name","My","is","Ali"],"a":"My name is Ali"}
      stress {"w":"Ar-gen-ti-na","a":2}                      syllables split by "-", a = stressed index
      sort   {"w":"Brazil","a":1}                            a = index in the block's "groups"
  {"t":"dialogue","src":"SB 1.1 A","title":"...","x":"...","roles":{"A":"Victor","B":"Anna"},"audio":"aud-..",
   "lines":[{"who":"A","en":"Hi, I'm Victor.","ar":"أهلًا، أنا فيكتور.","opts":["Bye, Victor."],"accept":["hi","victor"]}]}
      opts = wrong replies shown next to the right one; accept = words a typed/spoken answer must contain.
  {"t":"grammar","title":"...","x":"the rule in Egyptian Arabic","table":{"head":[...],"rows":[[...]]},
   "examples":[["I'm from Spain.","أنا من إسبانيا."]],"watch":"the trap to avoid"}
  {"t":"teacher","src":"TB p.23","title":"...","x":"what the teacher's book does here","tip":"how you use it / CELTA note"}
  {"t":"phrases","title":"...","items":[["Nice to meet you.","تشرفنا."]]}
  {"t":"page","id":"page-sb-0012","x":"why to look at the original page"}
"""
from __future__ import annotations

import html
import json
import re
from pathlib import Path

E = html.escape
ARABIC_WORD = re.compile(r'^[؀-ۿً-ٰٟ\s\-ـ]+$')
EX_KINDS = {'gap', 'choose', 'tf', 'match', 'order', 'stress', 'sort'}
KIND_AR = {'gap': 'كمّل', 'choose': 'اختار', 'tf': 'صح ولا غلط', 'match': 'وصّل', 'order': 'رتّب', 'stress': 'فين الضغط', 'sort': 'صنّف'}
SRC_AR = {'SB': 'كتاب الطالب', 'WB': 'الورك بوك', 'WS': 'ورقة عمل', 'VW': 'ورقة الفيديو', 'TEST': 'الاختبار'}


def src_parts(src: str) -> tuple[str, str]:
    """'SB 2.1 Reading A' -> ('A', 'كتاب الطالب · Reading A'): the letter tile and a readable source line."""
    words = str(src).split()
    letter = next((w for w in reversed(words) if re.fullmatch(r'[A-H]', w)), '')
    book = SRC_AR.get(words[0].upper(), words[0]) if words else ''
    rest = ' '.join(w for w in words[1:] if not re.fullmatch(r'\d+(\.\d+)?', w))
    return letter, f'{book} · <span class="en">{E(rest)}</span>' if rest else book


SCRIPT_ICON = ('<svg class="script-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/></svg>'
               '<svg class="script-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>')


def script_html(script: str, label: str) -> str:
    """A transcript as readable lines: one line per speaker turn or numbered item, the speaker beside the words."""
    text = re.sub(r'\s*<br\s*/?>\s*', '\n', script.strip())
    lines = [ln.strip() for ln in text.split('\n') if ln.strip()]
    if len(lines) == 1:  # "1 Open your book. 2 Listen and repeat." -> one line per number
        parts = re.split(r'(?:(?<=[.!?])|^)\s*(?=\b\d{1,2}\s+[A-Z])', lines[0])
        parts = [x.strip() for x in parts if x.strip()]
        if len(parts) > 1:
            lines = parts
    rows = []
    for ln in lines:
        m = re.match(r'^([A-Z][A-Za-z .’\']{0,24}?):\s*(.+)$', ln) or re.match(r'^(\d{1,2})[.)]?\s+(.+)$', ln)
        if m:
            rows.append(f'<li><span class="script-who">{m.group(1)}</span><span class="script-text">{m.group(2)}</span></li>')
        else:
            rows.append(f'<li><span class="script-text">{ln}</span></li>')
    return (f'<details class="media-script"><summary>{SCRIPT_ICON}<span>{label}</span></summary>'
            f'<ol class="script-lines ltr-block">{"".join(rows)}</ol></details>')


def ex_head(src: str, kind_label: str, title: str) -> str:
    letter, line = src_parts(src)
    tile = f'<span class="ex-letter en">{letter}</span>' if letter else '<span class="ex-letter ex-letter-dot" aria-hidden="true"></span>'
    return (f'<div class="ex-head">{tile}<div class="ex-head-text"><h4 class="ex-title">{title or kind_label}</h4>'
            f'<span class="ex-src">{kind_label} · {line}</span></div></div>')

FIELDS = {
    'audio': ({'id'}, {'x', 'script'}),
    'video': ({'id'}, {'x', 'script'}),
    'vocab': ({'items'}, {'title'}),
    'ex': ({'kind', 'src', 'items'}, {'title', 'x', 'bank', 'groups', 'audio', 'img', 'note', 'own'}),
    'dialogue': ({'src', 'lines'}, {'title', 'x', 'roles', 'audio'}),
    'grammar': ({'title', 'x'}, {'table', 'examples', 'watch'}),
    'teacher': ({'x'}, {'src', 'title', 'tip'}),
    'phrases': ({'items'}, {'title'}),
    'page': ({'id'}, {'x'}),
}


def asset(im: dict) -> str:
    return '../assets/' + Path(im['file']).name


def J(value) -> str:
    return E(json.dumps(value, ensure_ascii=False), quote=True)


# ------------------------------------------------------------------------------------- language page shell

LATIN_RUN = re.compile(r"[A-Za-z][A-Za-z0-9'’.,!?:;&/+\- ]*[A-Za-z0-9.!?’']|[A-Za-z]")
SKIP_CLASSES = {'en', 'ltr-block', 'sec-en', 'title-en'}
SKIP_TAGS = {'code', 'pre', 'script', 'style', 'textarea', 'audio', 'video', 'svg'}
VOID = {'img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'track', 'wbr', 'col', 'area', 'base', 'embed', 'param'}


def isolate(markup: str) -> str:
    """Wrap English runs inside Arabic text in <span class="en"> so brackets and punctuation stop flipping."""
    out, stack = [], []
    for part in re.split(r'(<[^>]+>)', markup):
        if part.startswith('<'):
            out.append(part)
            m = re.match(r'<\s*(/)?\s*([a-zA-Z0-9]+)([^>]*)>', part)
            if not m:
                continue
            closing, tag, rest = m.group(1), m.group(2).lower(), m.group(3)
            if closing:
                for k in range(len(stack) - 1, -1, -1):
                    if stack[k][0] == tag:
                        del stack[k:]
                        break
            elif tag not in VOID and not rest.rstrip().endswith('/'):
                cls = re.search(r'class\s*=\s*["\']([^"\']*)', rest)
                skip = tag in SKIP_TAGS or bool(cls and set(cls.group(1).split()) & SKIP_CLASSES) or 'dir="ltr"' in rest
                stack.append((tag, skip))
            continue
        if not part or any(sk for _, sk in stack) or not re.search('[\u0600-\u06FF]', part):
            out.append(part)
            continue
        out.append(LATIN_RUN.sub(lambda mm: f'<span class="en" dir="ltr">{mm.group(0)}</span>', part))
    return fix_dir(''.join(out))


def fix_dir(markup: str) -> str:
    """Every English island carries dir="ltr" in the HTML itself, so its punctuation can never flip in any browser,
    with or without the engine."""
    markup = re.sub(r'<span class=(["\'])en\1>', '<span class="en" dir="ltr">', markup)
    return re.sub(r'<span class="(sec-en|station-en|title-en|media-label en|ex-letter en)">', r'<span class="\1" dir="ltr">', markup)


def split_title(title: str) -> tuple[str, str]:
    """'الدرس 2.1: هما منين؟ (Where are they from?)' -> ('هما منين؟', 'Where are they from?')."""
    t = re.sub(r'^\s*(?:الدرس|الوحدة|الجزء)\s*[\d.]+\s*[:：-]\s*', '', title.strip())
    m = re.match(r'^(.*?[\u0600-\u06FF].*?)\s*\(([^()]*[A-Za-z][^()]*)\)\s*$', t)
    return (m.group(1).strip(), m.group(2).strip()) if m else (t, '')


def stations(blocks: list[dict], render_one) -> str:
    """Group a lesson's blocks into stations at each sub-heading; the engine shows one station at a time."""
    groups: list[tuple[str, list[dict]]] = []
    for b in blocks:
        if b.get('t') == 'h':
            groups.append((b['x'], []))
        else:
            if not groups:
                groups.append(('', []))
            groups[-1][1].append(b)
    groups = [g for g in groups if g[1]]
    out = []
    for i, (title, items) in enumerate(groups, 1):
        if not title:
            kinds = {b.get('t') for b in items}
            title = 'الدرس من كتاب الطالب' if len(groups) > 1 else 'الدرس'
            if kinds <= {'video', 'ex', 'p', 'teacher', 'dialogue'} and 'video' in kinds:
                title = 'الفيديو'
        ar, en = split_title(title)
        en_html = f'<span class="station-en">{E(en)}</span>' if en else ''
        body = '\n'.join(render_one(b) for b in items)
        heading = f'<h3 class="station-title"><span class="station-ar">{ar}</span>{en_html}</h3>' if len(groups) > 1 else ''
        out.append(f'<div class="station" data-station="{i}">{heading}\n{body}\n</div>')
    return '<div class="stations">' + '\n'.join(out) + '</div>'


def media_player(m: dict, compact: bool = False) -> str:
    if m['kind'] == 'video':
        return ''
    return f'<audio controls preload="metadata" src="../{m["file"]}"></audio>'  # the engine draws the player


def render(b: dict, images: dict, media: dict) -> str:
    t = b['t']
    if t == 'audio':
        m = media[b['id']]
        x = f'<p>{b["x"]}</p>' if b.get('x') else ''
        script = script_html(b['script'], 'نص التسجيل') if b.get('script') else ''
        return (f'<div class="media-card audio-card" data-media-id="{b["id"]}"><div class="media-head">'
                f'<span class="media-label en">{E(m.get("label") or b["id"])}</span></div>{x}{media_player(m)}{script}</div>')
    if t == 'video':
        m = media[b['id']]
        alt = media.get(m.get('alt') or '')
        alt_attr = f' data-alt-src="../{alt["file"]}"' if alt else ''
        alt_btn = '<button type="button" class="btn" data-video-alt>بالترجمة على الشاشة</button>' if alt else ''
        x = f'<p>{b["x"]}</p>' if b.get('x') else ''
        script = script_html(b['script'], 'نص الفيديو') if b.get('script') else ''
        return (f'<div class="media-card video-card" data-media-id="{b["id"]}"><div class="media-head">'
                f'<span class="media-label en">{E(m.get("label") or b["id"])}</span></div>{x}'
                f'<video controls preload="metadata" playsinline src="../{m["file"]}"{alt_attr}></video>'
                f'<div class="media-tools"><button type="button" class="btn" data-speed="0.75">أبطأ</button><button type="button" class="btn active" data-speed="1">عادي</button>{alt_btn}</div>{script}</div>')
    if t == 'vocab':
        cards = []
        for it in b['items']:
            img = ''
            if it.get('img'):
                im = images[it['img']]
                img = f'<img src="{asset(im)}" alt="{E(re.sub(r"<[^>]+>", "", it["en"]))}" loading="lazy" data-img-id="{it["img"]}" />'
            ex = f'<div class="vocab-ex ltr-block">{it["ex"]}</div>' if it.get('ex') else ''
            cards.append(f'<div class="vocab-card" data-vocab-en="{E(re.sub(r"<[^>]+>", "", it["en"]).lower(), quote=True)}">{img}'
                         f'<div class="vocab-word"><span class="en">{it["en"]}</span></div>'
                         f'<div class="vocab-say">{it["say"]}</div><div class="vocab-ar">{it["ar"]}</div>{ex}</div>')
        title = f'<h4 class="block-title">{b["title"]}</h4>' if b.get('title') else ''
        return f'<div class="vocab-block">{title}<div class="vocab-grid">{"".join(cards)}</div></div>'
    if t == 'ex':
        return render_ex(b, images, media)
    if t == 'dialogue':
        roles = b.get('roles') or {}
        whos = list(dict.fromkeys(ln['who'] for ln in b['lines']))
        role_btns = ''.join(f'<button type="button" class="btn" data-role="{E(w, quote=True)}">أنا <span class="en">{E(w)}</span>{(" · " + E(roles[w])) if roles.get(w) else ""}</button>' for w in whos)
        lines = []
        for ln in b['lines']:
            ar = f'<div class="dlg-ar">{ln["ar"]}</div>' if ln.get('ar') else ''
            name = roles.get(ln['who']) or ln['who']
            lines.append(f'<li class="dlg-line" data-who="{E(ln["who"], quote=True)}" data-en="{E(re.sub(r"<[^>]+>", "", ln["en"]), quote=True)}" '
                         f'data-opts="{J(ln.get("opts", []))}" data-accept="{J(ln.get("accept", []))}"><span class="dlg-who en">{E(name)}</span>'
                         f'<div class="dlg-body"><div class="dlg-en ltr-block">{ln["en"]}</div>{ar}</div></li>')
        audio = ''
        if b.get('audio'):
            audio = f'<div class="ex-media" data-media-id="{b["audio"]}">{media_player(media[b["audio"]], True)}</div>'
        x = f'<p class="ex-x">{b["x"]}</p>' if b.get('x') else ''
        return (f'<div class="dialogue-card" data-src="{E(b["src"], quote=True)}">{ex_head(b["src"], "محادثة", b.get("title", ""))}{x}{audio}'
                f'<div class="dlg-roles"><span>اتدرّب بدور:</span>{role_btns}<button type="button" class="btn" data-dlg-all>الحوار كامل</button></div>'
                f'<div class="dlg-stage" hidden></div><ol class="dlg-lines">{"".join(lines)}</ol></div>')
    if t == 'grammar':
        table = ''
        if b.get('table'):
            head = ''.join(f'<th>{h}</th>' for h in b['table']['head'])
            rows = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in b['table']['rows'])
            table = f'<div class="book-table-wrap"><table class="book-table"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>'
        ex = ''
        if b.get('examples'):
            ex = '<ul class="grammar-examples">' + ''.join(
                f'<li><span class="ltr-block">{en}</span><span class="grammar-ar">{ar}</span></li>' for en, ar in b['examples']) + '</ul>'
        watch = f'<div class="grammar-watch"><b>خلّي بالك:</b> {b["watch"]}</div>' if b.get('watch') else ''
        return (f'<div class="grammar-card"><div class="grammar-head"><h4>{b["title"]}</h4></div>'
                f'<p>{b["x"]}</p>{table}{ex}{watch}</div>')
    if t == 'teacher':
        src = f' <span class="en">{E(b["src"])}</span>' if b.get('src') else ''
        tip = f'<div class="teacher-tip"><b>تستفيد منها إزاي:</b> {b["tip"]}</div>' if b.get('tip') else ''
        return (f'<details class="teacher-corner"><summary><svg class="teacher-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v11H3zM8 21l4-6 4 6M7 8h6M7 11h10"/></svg>'
                f'<span class="teacher-label">ركن المدرّس</span> <span class="teacher-title">{b.get("title", "إزاي المدرّس بيدرّس الجزء ده")}</span>{src}</summary>'
                f'<p>{b["x"]}</p>{tip}</details>')
    if t == 'phrases':
        items = ''.join(f'<li><span class="ltr-block">{en}</span><span class="phrase-ar">{ar}</span></li>' for en, ar in b['items'])
        title = f'<h4 class="block-title">{b["title"]}</h4>' if b.get('title') else ''
        return f'<div class="phrase-card">{title}<ul class="phrase-list">{items}</ul></div>'
    if t == 'page':
        im = images[b['id']]
        x = f'<p>{b["x"]}</p>' if b.get('x') else ''
        return (f'<details class="book-page" data-img-id="{b["id"]}"><summary>صفحة الكتاب الأصلية <span class="en">{E(im.get("caption") or "")}</span></summary>'
                f'{x}<img src="{asset(im)}" alt="{E(im.get("caption") or b["id"])}" loading="lazy" /></details>')
    raise ValueError(t)


def render_ex(b: dict, images: dict, media: dict) -> str:
    kind = b['kind']
    items = []
    if kind == 'gap':
        for it in b['items']:
            parts = it['q'].split('___')
            q = parts[0]
            for k, ans in enumerate(it['a']):
                width = max(4, min(18, max(len(a) for a in ans.split('|')) + 1))
                q += f'<input type="text" class="ex-gap" size="{width}" autocomplete="off" autocapitalize="off" spellcheck="false" data-a="{E(ans, quote=True)}" />' + parts[k + 1]
            items.append(f'<li class="ex-item"><div class="ex-q ltr-block">{q}</div><span class="ex-mark"></span></li>')
    elif kind in ('choose', 'tf', 'sort', 'stress'):
        for it in b['items']:
            if kind == 'choose':
                q, opts, a = it['q'], it['opts'], it['a']
            elif kind == 'tf':
                q, opts, a = it['q'], ['صح', 'غلط'], 0 if it['a'] else 1
            elif kind == 'sort':
                q, opts, a = it['w'], b['groups'], it['a']
            else:
                q, opts, a = '', it['w'].split('-'), it['a']
            btns = ''.join(f'<button type="button" class="ex-opt{" en" if kind != "tf" else ""}" data-i="{i}">{o}</button>' for i, o in enumerate(opts))
            qd = f'<div class="ex-q ltr-block">{q}</div>' if q else ''
            items.append(f'<li class="ex-item" data-a="{a}">{qd}<div class="ex-opts{" syllables" if kind == "stress" else ""}">{btns}</div><span class="ex-mark"></span></li>')
    elif kind == 'match':
        left = ''.join(f'<li class="ex-item"><button type="button" class="ex-left ltr-block" data-k="{i}">{it["l"]}</button><span class="ex-mark"></span></li>' for i, it in enumerate(b['items']))
        right = ''.join(f'<button type="button" class="ex-right ltr-block" data-k="{i}">{it["r"]}</button>' for i, it in enumerate(b['items']))
        items.append(f'<li class="ex-match-wrap"><ol class="ex-match-left">{left}</ol><div class="ex-match-right" data-shuffle>{right}</div></li>')
    elif kind == 'order':
        for it in b['items']:
            words = ''.join(f'<button type="button" class="ex-word">{E(w)}</button>' for w in it['words'])
            items.append(f'<li class="ex-item" data-a="{E(it["a"], quote=True)}"><div class="ex-built ltr-block"></div><div class="ex-words ltr-block">{words}</div><span class="ex-mark"></span></li>')
    bank = ''
    if b.get('bank'):
        bank = '<div class="ex-bank ltr-block">' + ''.join(f'<button type="button" class="ex-chip">{E(w)}</button>' for w in b['bank']) + '</div>'
    extra = ''
    if b.get('audio'):
        extra += f'<div class="ex-media" data-media-id="{b["audio"]}">{media_player(media[b["audio"]], True)}</div>'
    if b.get('img'):
        im = images[b['img']]
        extra += f'<figure class="ex-fig" data-img-id="{b["img"]}"><img src="{asset(im)}" alt="{E(b["src"])}" loading="lazy" /></figure>'
    x = f'<p class="ex-x">{b["x"]}</p>' if b.get('x') else ''
    note = f'<div class="ex-note" hidden>{b["note"]}</div>' if b.get('note') else ''
    tag = 'ol' if kind != 'match' else 'ul'
    return (f'<div class="ex-card" data-ex-kind="{kind}" data-src="{E(b["src"], quote=True)}">{ex_head(b["src"], KIND_AR[kind], b.get("title", ""))}{x}{extra}{bank}'
            f'<{tag} class="ex-items">{"".join(items)}</{tag}>'
            '<div class="ex-foot"><button type="button" class="btn primary" data-ex-check>صحّح</button>'
            '<button type="button" class="btn" data-ex-reveal>وريني الإجابات</button><button type="button" class="btn" data-ex-reset>من الأول</button>'
            f'<span class="ex-score" aria-live="polite"></span></div>{note}</div>')


# ------------------------------------------------------------------------------------------- schema

def check(b: dict, w: str, images: dict, media: dict, check_text, blocky) -> list[str]:
    t = b['t']
    errs: list[str] = []

    def txt(v, where, allowed=None):
        return check_text(v, where) if allowed is None else check_text(v, where, allowed)

    def need_media(mid, kind=None, where='audio'):
        if mid not in media:
            return [f'{w}: unknown media id {mid!r} (see media.json)']
        if kind and media[mid]['kind'] != kind:
            return [f'{w}: {where} {mid} is a {media[mid]["kind"]}, not {kind}']
        return []

    def need_img(iid):
        return [] if iid in images else [f'{w}: unknown image id {iid!r}']

    if t in ('audio', 'video'):
        errs += need_media(b.get('id'), t)
        if b.get('x') is not None:
            errs += txt(b['x'], w)
        if b.get('script') is not None:
            errs += txt(b['script'], f'{w} script')
    elif t == 'vocab':
        if not b.get('items'):
            errs.append(f'{w}: needs items')
        for k, it in enumerate(b.get('items', []), 1):
            ww = f'{w} item {k}'
            if not isinstance(it, dict) or {'en', 'ar', 'say'} - set(it):
                errs.append(f'{ww}: needs en, ar and say')
                continue
            if set(it) - {'en', 'ar', 'say', 'img', 'ex'}:
                errs.append(f'{ww}: unexpected {sorted(set(it) - {"en", "ar", "say", "img", "ex"})}')
            for key in ('en', 'ar', 'say', 'ex'):
                if key in it:
                    errs += txt(it[key], f'{ww} {key}')
            plain_en = re.sub(r'<[^>]+>', '', str(it['en']))
            if len(plain_en.split()) > 5:
                errs.append(f'{ww}: "{plain_en}" is a sentence; vocab cards hold words or short phrases (max 5 words). Put sentences in "ex" or a phrases block')
            say = re.sub(r'<[^>]+>', '', str(it['say'])).strip()
            if not ARABIC_WORD.match(say) or not say:
                errs.append(f'{ww}: say {say!r} must be the pronunciation in Arabic letters only')
            elif len(say.split()) > 3:
                errs.append(f'{ww}: say {say!r} is too long; Arabic pronunciation is for words, not sentences')
            if it.get('img'):
                errs += need_img(it['img'])
        if 'title' in b:
            errs += txt(b['title'], f'{w} title')
    elif t == 'ex':
        kind = b.get('kind')
        if kind not in EX_KINDS:
            return [f'{w}: kind must be one of {sorted(EX_KINDS)}']
        errs += txt(b.get('src'), f'{w} src')
        for key in ('title', 'x', 'note', 'own'):
            if key in b:
                errs += txt(b[key], f'{w} {key}')
        if b.get('audio'):
            errs += need_media(b['audio'], 'audio')
        if b.get('img'):
            errs += need_img(b['img'])
        items = b.get('items') or []
        if not items:
            errs.append(f'{w}: needs items')
        shape = {'gap': ({'q', 'a'}, set()), 'choose': ({'q', 'opts', 'a'}, set()), 'tf': ({'q', 'a'}, set()), 'match': ({'l', 'r'}, set()),
                 'order': ({'words', 'a'}, set()), 'stress': ({'w', 'a'}, set()), 'sort': ({'w', 'a'}, set())}[kind]
        if kind == 'sort' and len(b.get('groups') or []) < 2:
            errs.append(f'{w}: sort needs "groups" (2 or more)')
        if kind == 'match' and len(items) < 2:
            errs.append(f'{w}: match needs 2+ pairs')
        for k, it in enumerate(items, 1):
            ww = f'{w} item {k}'
            if not isinstance(it, dict) or shape[0] - set(it):
                errs.append(f'{ww}: needs {sorted(shape[0])}')
                continue
            if set(it) - shape[0]:
                errs.append(f'{ww}: unexpected {sorted(set(it) - shape[0])}')
            if kind == 'gap':
                errs += txt(it['q'], ww)
                if not isinstance(it['a'], list) or it['q'].count('___') != len(it['a']) or not it['a']:
                    errs.append(f'{ww}: q has {it["q"].count("___")} "___" gap(s) but a has {len(it["a"]) if isinstance(it["a"], list) else "no list of"} answer(s)')
            elif kind == 'choose':
                errs += txt(it['q'], ww)
                if not isinstance(it['opts'], list) or len(it['opts']) < 2 or not isinstance(it['a'], int) or not 0 <= it['a'] < len(it['opts']):
                    errs.append(f'{ww}: needs 2+ opts and a = index of the right one')
                for o in it.get('opts') or []:
                    errs += txt(o, f'{ww} option')
            elif kind == 'tf':
                errs += txt(it['q'], ww)
                if not isinstance(it['a'], bool):
                    errs.append(f'{ww}: a must be true or false')
            elif kind == 'match':
                errs += txt(it['l'], ww) + txt(it['r'], ww)
            elif kind == 'order':
                if not isinstance(it['words'], list) or len(it['words']) < 2:
                    errs.append(f'{ww}: order needs 2+ words')
                elif sorted(re.sub(r'\s+', ' ', ' '.join(it['words'])).split()) != sorted(re.sub(r'\s+', ' ', str(it['a'])).split()):
                    errs.append(f'{ww}: the words do not build the answer {it["a"]!r}')
            elif kind == 'stress':
                syl = str(it['w']).split('-')
                if len(syl) < 2 or not isinstance(it['a'], int) or not 0 <= it['a'] < len(syl):
                    errs.append(f'{ww}: write syllables with "-" and a = index of the stressed one')
            elif kind == 'sort':
                if not isinstance(it['a'], int) or not 0 <= it['a'] < len(b.get('groups') or []):
                    errs.append(f'{ww}: a must be an index into groups')
                errs += txt(it['w'], ww)
        for g in b.get('groups') or []:
            errs += txt(g, f'{w} group')
        for word in b.get('bank') or []:
            if not isinstance(word, str):
                errs.append(f'{w}: bank entries are plain text')
    elif t == 'dialogue':
        errs += txt(b.get('src'), f'{w} src')
        for key in ('title', 'x'):
            if key in b:
                errs += txt(b[key], f'{w} {key}')
        if b.get('audio'):
            errs += need_media(b['audio'], 'audio')
        lines = b.get('lines') or []
        if len(lines) < 2 or len({ln.get('who') for ln in lines if isinstance(ln, dict)}) < 2:
            errs.append(f'{w}: a dialogue needs 2+ lines and 2+ speakers')
        for k, ln in enumerate(lines, 1):
            ww = f'{w} line {k}'
            if not isinstance(ln, dict) or {'who', 'en'} - set(ln):
                errs.append(f'{ww}: needs who and en')
                continue
            if set(ln) - {'who', 'en', 'ar', 'opts', 'accept'}:
                errs.append(f'{ww}: unexpected {sorted(set(ln) - {"who", "en", "ar", "opts", "accept"})}')
            errs += txt(ln['en'], ww)
            if 'ar' in ln:
                errs += txt(ln['ar'], f'{ww} ar')
            for o in ln.get('opts', []):
                errs += txt(o, f'{ww} option')
        if b.get('roles') is not None and not isinstance(b['roles'], dict):
            errs.append(f'{w}: roles maps speaker -> name')
    elif t == 'grammar':
        errs += txt(b.get('title'), f'{w} title') + txt(b.get('x'), w)
        if 'watch' in b:
            errs += txt(b['watch'], f'{w} watch')
        for pair in b.get('examples') or []:
            if not isinstance(pair, list) or len(pair) != 2:
                errs.append(f'{w}: examples are [english, arabic] pairs')
                continue
            errs += txt(pair[0], f'{w} example') + txt(pair[1], f'{w} example')
        if b.get('table'):
            for c in b['table'].get('head', []):
                errs += txt(c, f'{w} head')
            for r in b['table'].get('rows', []):
                for c in r:
                    errs += txt(c, f'{w} cell')
    elif t == 'teacher':
        errs += txt(b.get('x'), w)
        for key in ('src', 'title', 'tip'):
            if key in b:
                errs += txt(b[key], f'{w} {key}')
    elif t == 'phrases':
        for pair in b.get('items') or []:
            if not isinstance(pair, list) or len(pair) != 2:
                errs.append(f'{w}: items are [english, arabic] pairs')
                continue
            errs += txt(pair[0], f'{w} phrase') + txt(pair[1], f'{w} phrase')
        if 'title' in b:
            errs += txt(b['title'], f'{w} title')
    elif t == 'page':
        errs += need_img(b.get('id'))
        if 'x' in b:
            errs += txt(b['x'], w)
    return errs
