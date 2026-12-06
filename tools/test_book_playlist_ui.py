"""Real Playwright regression: update one playlist book without losing its chapters or reading progress.
Run: python3 -m unittest tools.test_book_playlist_ui -v (requires Node + Playwright Chromium).
"""
from __future__ import annotations

import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest

SK = Path(__file__).resolve().parents[1] / '.agents/skills/emad-book-to-site/scripts'


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False), encoding='utf-8')


def extraction(work, count):
    chapters = []
    for n in range(1, count + 1):
        chapter = {'id': n, 'title': f'{n}. Video {n}', 'start_page': n, 'end_page': n,
                   'optional': False, 'words': 15, 'source_id': f'video-{n}',
                   'source_url': f'https://www.youtube.com/watch?v=video-{n}',
                   'source_fingerprint': f'unchanged-{n}', 'source_position': n,
                   'file': f'chapters/ch-{n:02d}.md',
                   'sections': [{'id': f'{n}.1', 'title': 'Example', 'start_page': n, 'end_page': n,
                                 'words': 15, 'images': [], 'code': []}]}
        chapters.append(chapter)
        target = work / chapter['file']
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(f'# Video {n}\nExample source transcript.', encoding='utf-8')
    write_json(work / 'chapters.json', chapters)
    write_json(work / 'images.json', [])
    write_json(work / 'code.json', [])
    write_json(work / 'progress.json', {str(n): 'pending' for n in range(1, count + 1)})
    write_json(work / 'meta.json', {'title': 'Eric Tech', 'source_type': 'playlist', 'format': 'playlist',
               'source': 'https://www.youtube.com/playlist?list=fixture', 'pages': count, 'page_unit': 'lesson',
               'chapters': count, 'videos': [{'id': c['source_id'], 'chapter_id': c['id'],
                                            'fingerprint': c['source_fingerprint']} for c in chapters]})
    (work / 'book-map.md').write_text('# Eric Tech', encoding='utf-8')
    (work / 'images').mkdir(exist_ok=True)


def author(work, n):
    write_json(work / 'content' / f'ch-{n:02d}.json', {
        'title_ar': f'شرح الفيديو {n}', 'hero': 'شرح مكتوب بالمصري مع تجربة تفاعلية',
        'sections': {f'{n}.1': {'title_ar': 'التجربة', 'blocks': [
            {'t': 'p', 'x': f'المثال الأصلي للفيديو {n} محفوظ هنا بالتفصيل.'},
            {'t': 'quiz', 'q': 'هل كل فيديو فصل؟', 'opts': [['أيوه', 1, 'صحيح، كل فيديو له فصل مستقل.'],
                                                        ['لأ', 0, 'راجع تقسيم الكتاب.']]}
        ]}}})


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class PlaylistUI(unittest.TestCase):
    def test_update_keeps_book_and_existing_reading_progress(self):
        node = shutil.which('node')
        candidates = list((Path.home() / '.npm/_npx').glob('*/node_modules/playwright/package.json'))
        if not node or not candidates:
            self.skipTest('Node and installed Playwright required')
        with tempfile.TemporaryDirectory(prefix='playlist-ui-') as tmp:
            root = Path(tmp)
            library, work, fresh = root / 'Library', root / 'work', root / 'fresh'
            site = library / '001-eric-tech'
            write_json(site / 'manifest.json', {'id': site.name, 'title': 'Eric Tech', 'title_ar': 'إريك تك',
                       'blurb': 'شرح فيديوهات القناة', 'tags': ['video', 'tech', 'learning'], 'source_type': 'playlist',
                       'source_ref': 'https://www.youtube.com/playlist?list=fixture', 'book_work': str(work)})
            extraction(work, 2)
            author(work, 1)
            author(work, 2)
            write_json(work / 'progress.json', {'1': 'done', '2': 'done'})
            subprocess.run([sys.executable, str(SK / 'book_scaffold.py'), str(work), str(site)], check=True, capture_output=True)
            old_content = (work / 'content/ch-01.json').read_bytes()
            extraction(fresh, 3)
            update = root / 'apply.py'
            update.write_text(f"import sys\nsys.path.insert(0, {str(SK)!r})\nfrom pathlib import Path\nimport book_update, book_scaffold\nimport importlib.util\nspec = importlib.util.spec_from_file_location('ui_fixture', {str(Path(__file__).resolve())!r})\nfixture = importlib.util.module_from_spec(spec)\nspec.loader.exec_module(fixture)\nbook_update.merge_extraction(Path({str(work)!r}), Path({str(fresh)!r}))\nfixture.author(Path({str(work)!r}), 3)\nsys.argv = ['book_scaffold.py', {str(work)!r}, {str(site)!r}]\nbook_scaffold.main()\n", encoding='utf-8')
            server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(library)))
            threading.Thread(target=server.serve_forever, daemon=True).start()
            evidence = Path(tempfile.mkdtemp(prefix='book-playlist-ui-evidence-'))
            env = dict(os.environ, PLAYWRIGHT_MODULE=str(candidates[-1].parent),
                       SITE_URL=f'http://127.0.0.1:{server.server_port}', PYTHON=sys.executable,
                       UPDATE_SCRIPT=str(update), EVIDENCE=str(evidence))
            try:
                result = subprocess.run([node, '-e', BROWSER_TEST], env=env, text=True, capture_output=True, timeout=90)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual((work / 'content/ch-01.json').read_bytes(), old_content)
                self.assertEqual(json.loads((work / 'progress.json').read_text())['1'], 'done')
                print(f'Playwright screenshot: {evidence / "updated-playlist.png"}')
            finally:
                server.shutdown()
                server.server_close()


BROWSER_TEST = r"""
const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
const { execFileSync } = require('child_process');
const assert = require('assert/strict');
(async () => {
  const browser = await chromium.launch({headless: true});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 900}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://**/*', route => route.abort());
    const home = process.env.SITE_URL;
    await page.goto(home);
    assert.equal(await page.locator('.book-card').count(), 1);
    await page.locator('.book-card').click();
    assert.equal(await page.locator('[data-chapter-card]').count(), 2);
    await page.locator('[data-chapter-card="ch-01"]').click();
    assert.match(await page.locator('.main-stage').innerText(), /المثال الأصلي للفيديو 1/);
    await page.locator('.quiz-option').first().click();
    assert.match(await page.locator('.quiz-feedback').innerText(), /صحيح/);
    await page.locator('[data-complete-id="ch-01"]').check();
    execFileSync(process.env.PYTHON, [process.env.UPDATE_SCRIPT]);
    await page.goto(home);
    assert.equal(await page.locator('.book-card').count(), 1);
    await page.locator('.book-card').click();
    assert.equal(await page.locator('[data-chapter-card]').count(), 3);
    assert.match(await page.locator('.cover .kicker').innerText(), /قائمة تشغيل/);
    assert.match(await page.locator('[data-chapter-card="ch-03"] .toc-meta').innerText(), /فيديو/);
    assert.match(await page.locator('[data-chapter-status="ch-01"]').innerText(), /خلصت/);
    await page.screenshot({path: process.env.EVIDENCE + '/updated-playlist.png', fullPage: true});
    await page.locator('[data-chapter-card="ch-01"]').click();
    assert.match(await page.locator('.main-stage').innerText(), /المثال الأصلي للفيديو 1/);
    await page.waitForFunction(() => document.querySelector('[data-complete-id="ch-01"]').checked);
    await page.goto(home + '/001-eric-tech/index.html');
    await page.locator('[data-chapter-card="ch-03"]').click();
    assert.match(await page.locator('.main-stage').innerText(), /المثال الأصلي للفيديو 3/);
    await page.locator('.quiz-option').first().click();
    assert.match(await page.locator('.quiz-feedback').innerText(), /صحيح/);
    await page.setViewportSize({width: 390, height: 844});
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({path: process.env.EVIDENCE + '/updated-playlist-mobile.png', fullPage: true});
    assert.deepEqual(errors, []);
    console.log('PASS playlist update: one book, three chapters, old explanation and progress retained, quiz works, mobile fits');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
"""

if __name__ == '__main__':
    unittest.main()
