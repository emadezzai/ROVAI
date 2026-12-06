#!/usr/bin/env python3
"""Render authored chapter content (JSON) into the scaffolded chapter page.

The agent writes only <work>/content/ch-NN.json (or ch-NN.partK.json files, merged in name order). All markup
comes from this file, so every book looks the same whoever writes it. book_design_gate.py re-runs
render_chapter() on a fresh scaffold and fails on any difference, so never hand-edit the HTML.

{
  "title_ar": "...", "hero": "one-sentence promise", "recap": ["...", "..."],
  "sections": {"2.1": {"title_ar": "...", "blocks": [ <block>, ... ]}}
}

Blocks. Text fields allow only inline markup: <span class='en'>term</span>, <mark class='hl|hl-green|hl-blue|hl-amber'>,
<b>, <strong>, <code>, <br>, <sub>, <sup>. Sim state bodies may also use <p>, <ul>, <ol>, <li>. No emoji, no style.
  {"t":"p","x":"..."}                                  paragraph
  {"t":"h","x":"..."}                                  sub-heading
  {"t":"list","items":["...", ...]}                    numbered list (items may start with <b>label:</b>)
  {"t":"callout","kind":"analogy|center-meaning|pro-tip|warning","title":"...","x":"..."}
  {"t":"fig","id":"img-0003","x":"how to read this figure"}
  {"t":"table","head":[...],"rows":[[...]],"note":"..."}
  {"t":"quiz","q":"...","opts":[["text",1,"why"],["text",0,"why"]]}
  {"t":"sim","title":"...","states":[["key","button label","body html"], ...]}
  {"t":"runner","lang":"python|html|vue","id":"code-0007","title":"...","code":"...","out":"expected output"}
  {"t":"builder","ids":["code-0001"],"title":"...","file":"x.py","lang":"Python","blocks":[{"title","why","steps":[...],"alternative","code"}]}
  {"t":"mermaid","x":"flowchart TD ..."}
Language blocks (audio, video, vocab, ex, dialogue, grammar, teacher, phrases, page) are documented in lang_blocks.py.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import book_scaffold as scaffold  # noqa: E402
import lang_blocks  # noqa: E402

E = html.escape


def render_block(b: dict, images: dict, media: dict | None = None) -> str:
    t = b['t']
    if t in lang_blocks.FIELDS:
        return lang_blocks.render(b, images, media or {})
    if t == 'p':
        return f"<p>{b['x']}</p>"
    if t == 'h':
        return f"<h3 class=\"section-subtitle\">{b['x']}</h3>"
    if t == 'list':
        li = ''.join(f'<li><span class="chunk-num">{i}</span><div>{x}</div></li>' for i, x in enumerate(b['items'], 1))
        return f'<ul class="chunk-list">{li}</ul>'
    if t == 'callout':
        return f"<div class=\"callout {b.get('kind', 'analogy')}\"><div class=\"callout-title\">{b['title']}</div><p>{b['x']}</p></div>"
    if t == 'fig':
        im = images[b['id']]
        cap = f'<figcaption class="figure-caption">{E(im["caption"])}</figcaption>' if im.get('caption') else ''
        return (f'<figure class="figure-card" data-img-id="{b["id"]}"><img src="{lang_blocks.asset(im)}" alt="{E(im.get("caption") or b["id"])}" loading="lazy" />'
                f'{cap}<p>{b["x"]}</p></figure>')
    if t == 'table':
        head = ''.join(f'<th>{h}</th>' for h in b['head'])
        rows = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in b['rows'])
        note = f'<div class="table-note">{b["note"]}</div>' if b.get('note') else ''
        return f'<div class="book-table-wrap"><table class="book-table"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table>{note}</div>'
    if t == 'quiz':
        opts = ''.join(
            f'<button type="button" class="quiz-option" data-correct="{"true" if o[1] else "false"}" data-explanation="{E(o[2], quote=True)}">{o[0]}</button>'
            for o in b['opts'])
        return f'<div class="quiz-card"><div class="quiz-question">{b["q"]}</div><div class="quiz-options">{opts}</div><div class="quiz-feedback"></div></div>'
    if t == 'sim':
        btns = ''.join(f'<button type="button" class="btn{" active" if i == 0 else ""}" data-sim-state="{k}">{lbl}</button>' for i, (k, lbl, _) in enumerate(b['states']))
        views = ''.join(f'<div data-sim-view="{k}"{"" if i == 0 else " hidden"}>{h}</div>' for i, (k, _, h) in enumerate(b['states']))
        return (f'<div class="interactive-widget" data-simulator><div class="widget-header">{b["title"]}</div>'
                f'<div class="widget-controls">{btns}</div><div class="simulator-stage">{views}</div></div>')
    if t == 'runner':
        did = f' data-code-id="{b["id"]}"' if b.get('id') else ''
        out = f' data-fallback-output="{E(b["out"], quote=True)}"' if b.get('out') else ''
        run_btn = 'شغّل الكود' if b['lang'] == 'python' else 'حدّث المعاينة'
        preview = '<pre class="live-output-pane">اضغط «شغّل» وشوف الناتج هنا</pre>' if b['lang'] == 'python' else '<iframe class="live-preview-iframe" title="Live Preview"></iframe>'
        return (f'<div class="live-runner" data-lang="{b["lang"]}"{did}{out}><div class="live-runner-header"><div><span class="pill-badge">جرّب بنفسك</span> <strong>{b.get("title", "")}</strong></div>'
                f'<div><button type="button" class="btn sage" data-run-code>{run_btn}</button> <button type="button" class="btn" data-reset-code>رجّع الأصلي</button></div></div>'
                f'<div class="live-runner-grid"><textarea class="live-editor" spellcheck="false" dir="ltr">{E(b["code"])}</textarea>{preview}</div></div>')
    if t == 'builder':
        data = json.dumps(b['blocks'], ensure_ascii=False).replace('</', '<\\/')
        return (f'<div class="code-builder" data-code-id="{" ".join(b["ids"])}"><div class="code-builder-header"><div><span class="pill-badge">نبني الكود خطوة خطوة</span>'
                f'<h3>{b["title"]}</h3></div><div class="footer-nav">'
                '<button type="button" class="btn" data-builder-prev>→ السابقة</button><button type="button" class="btn primary" data-builder-next>التالية ←</button>'
                '<button type="button" class="btn" data-builder-copy>انسخ الكود كامل</button></div></div><div class="block-stepper"></div>'
                '<div class="code-builder-body"><div class="builder-explanation-pane"><div class="builder-subtabs">'
                '<button type="button" class="builder-subtab active" data-subtab="why-how">ليه وإزاي</button>'
                '<button type="button" class="builder-subtab" data-subtab="alternative">البديل</button>'
                '<button type="button" class="builder-subtab" data-subtab="assembled">الكود لحد هنا</button></div><div class="builder-explanation-content"></div></div>'
                f'<div class="builder-code-pane" dir="ltr"><div class="builder-code-toolbar"><span class="builder-code-title">{E(b.get("file", ""))}</span><span>{E(b.get("lang", ""))}</span></div>'
                f'<pre class="builder-code-pre"></pre></div></div><script type="application/json" class="builder-data">{data}</script></div>')
    if t == 'mermaid':
        return f'<div class="diagram-box"><pre class="mermaid">\n{b["x"]}\n</pre></div>'
    raise ValueError(f'unknown block type {t!r}')


def render_section(page: str, sid: str, spec: dict, src: dict, images: dict, ch: dict, media: dict | None = None) -> str:
    pat = re.compile(r'(<section\b[^>]*data-src-section="%s"[^>]*>)(.*?)(</section>)' % re.escape(sid), re.S)
    m = pat.search(page)
    if not m:
        raise SystemExit(f'section {sid} not found in page (run book_scaffold.py first)')
    opening = re.sub(r'data-status="[^"]*"', 'data-status="done"', m.group(1))
    title_ar = spec.get('title_ar') or E(src['title'])
    sec_en = f'<span class="sec-en">{E(src["title"])}</span>' if spec.get('title_ar') else ''
    if ch.get('unit') == 'language':  # lesson player: clean bilingual title, blocks grouped into stations
        ar, en = lang_blocks.split_title(title_ar)
        title_ar = lang_blocks.isolate(ar)
        sec_en = f'<span class="sec-en">{E(en or src["title"])}</span>'
        header = (f'<div class="section-header"><h2 class="section-title"><span class="sec-num">{scaffold.sec_label(ch, src)}</span>{title_ar}{sec_en}</h2>'
                  f'<span class="pill-badge">{scaffold.sec_where(ch, src)}</span></div>')
        body = lang_blocks.isolate(lang_blocks.stations(spec['blocks'], lambda b: render_block(b, images, media)))
        header = lang_blocks.fix_dir(header)
        return page[:m.start()] + opening + '\n' + header + '\n' + body + '\n' + m.group(3) + page[m.end():]
    header = (f'<div class="section-header"><h2 class="section-title"><span class="sec-num">{scaffold.sec_label(ch, src)}</span>{title_ar}{sec_en}</h2>'
              f'<span class="pill-badge">{scaffold.sec_where(ch, src)}</span></div>')
    body = '\n'.join(render_block(b, images, media) for b in spec['blocks'])
    return page[:m.start()] + opening + '\n' + header + '\n' + body + '\n' + m.group(3) + page[m.end():]


def render_chapter(page: str, ch: dict, content: dict, images: dict, media: dict | None = None) -> str:
    """Pure function: scaffolded page + content JSON -> finished page."""
    src_secs = {s['id']: s for s in ch['sections']}
    for sid, spec in content['sections'].items():
        if sid not in src_secs:
            raise SystemExit(f'content has unknown section {sid}')
        page = render_section(page, sid, spec, src_secs[sid], images, ch, media)
    if content.get('hero'):
        hero = lang_blocks.isolate(content['hero']) if ch.get('unit') == 'language' else content['hero']
        page = re.sub(r'(<p class="hero-subtitle">).*?(</p>)', lambda m: m.group(1) + hero + m.group(2), page, count=1, flags=re.S)
    if content.get('title_ar'):
        shown = content['title_ar']
        if ch.get('unit') == 'language':
            shown = lang_blocks.isolate(lang_blocks.split_title(shown)[0])
        page = re.sub(r'(<section class="hero-card"[^>]*>.*?<h1>).*?(</h1>)',
                      lambda m: m.group(1) + f'{shown}<span class="title-en"{" dir=" + chr(34) + "ltr" + chr(34) if ch.get("unit") == "language" else ""}>{E(scaffold.clean_title(ch))}</span>' + m.group(2), page, count=1, flags=re.S)
        page = re.sub(r'(<span class="sidebar-title">).*?(</span>)', lambda m: m.group(1) + shown + m.group(2), page, count=1, flags=re.S)
    if content.get('recap'):
        items = ''.join(f'<li>{x}</li>' for x in content['recap'])
        recap = (f'<section class="lesson-section" data-recap><div class="section-header"><h2 class="section-title">خلاصة الفصل بالترتيب'
                 f'<span class="sec-en">Chapter recap</span></h2></div><ol class="recap-list">{items}</ol></section>\n')
        page = page.replace('<section class="lesson-section chapter-footer">', recap + '      <section class="lesson-section chapter-footer">', 1)
    titles = {sid: spec['title_ar'] for sid, spec in content['sections'].items() if spec.get('title_ar')}
    if ch.get('unit') == 'language':
        titles = {sid: lang_blocks.isolate(lang_blocks.split_title(t)[0]) for sid, t in titles.items()}
    page = re.sub(r'(<ul class="nav-list">).*?(</ul>)', lambda m: m.group(1) + '\n' + scaffold.nav_items(ch, titles) + '\n      ' + m.group(2), page, count=1, flags=re.S)
    return page


def load_content(folder: Path, chapter: int) -> dict | None:
    """ch-NN.json and/or ch-NN.partK.json, merged in name order (sections union, later files win)."""
    files = sorted(folder.glob(f'ch-{chapter:02d}.part*.json'))
    whole = folder / f'ch-{chapter:02d}.json'
    if not files and whole.is_file():
        files = [whole]
    if not files:
        return None
    merged: dict = {'sections': {}}
    for f in files:
        data = json.loads(f.read_text(encoding='utf-8'))
        merged['sections'].update(data.pop('sections', {}))
        merged.update(data)
    return merged


def main() -> int:
    ap = argparse.ArgumentParser(description='Render <work>/content/ch-NN.json into the site chapter page.')
    ap.add_argument('work')
    ap.add_argument('site')
    ap.add_argument('chapter', type=int)
    args = ap.parse_args()
    work, site = Path(args.work).expanduser().resolve(), Path(args.site).expanduser().resolve()
    chapters, images, pid, title = scaffold.load_book(work, site)
    ch = next(c for c in chapters if c['id'] == args.chapter)
    content = load_content(work / 'content', args.chapter)
    if content is None:
        sys.exit(f'No content for chapter {args.chapter} in {work / "content"}')
    fresh = scaffold.chapter_page(ch, chapters, pid, title, images)
    (site / 'pages' / f"{ch['key']}.html").write_text(render_chapter(fresh, ch, content, images, scaffold.load_media(work)), encoding='utf-8')
    scaffold.copy_used_assets(work, site, images)
    (site / 'index.html').write_text(scaffold.index_page(chapters, pid, title, scaffold.chapter_titles_ar(work)), encoding='utf-8')
    print(f'Rendered {len(content["sections"])} sections into {ch["key"]}.html (from a fresh scaffold) and refreshed index.html')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
