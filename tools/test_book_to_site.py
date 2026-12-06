"""Tests for the standalone emad-book-to-site skill (EPUB path needs no third-party deps)."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SK = ROOT / '.agents' / 'skills' / 'emad-book-to-site' / 'scripts'
WE = ROOT / '.agents' / 'skills' / 'emad-web-explainer' / 'scripts'
PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc000000301010018dd8db00000000049454e44ae426082') + b'0' * 700


def make_epub(path: Path) -> None:
    with zipfile.ZipFile(path, 'w') as z:
        z.writestr('META-INF/container.xml', '<container><rootfiles><rootfile full-path="O/c.opf"/></rootfiles></container>')
        items = ''.join(f'<item id="c{i}" href="c{i}.xhtml"/>' for i in (1, 2, 3))
        z.writestr('O/c.opf', f'<package><manifest>{items}</manifest><spine>' + ''.join(f'<itemref idref="c{i}"/>' for i in (1, 2, 3)) + '</spine></package>')
        for i in (1, 2, 3):
            body = f'<h1>Chapter {i}</h1><p>{"intro " * 60}</p><h2>Part A</h2><p>{"alpha beta " * 40}</p>'
            if i == 2:
                body += '<pre>def f(x):\n    return x\n\nprint(f(1))</pre><p><img src="f.png" alt="Figure 2.1 A box"/></p>'
            z.writestr(f'O/c{i}.xhtml', f'<html><body>{body}</body></html>')
        z.writestr('O/f.png', PNG)


def run(*args) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, *map(str, args)], capture_output=True, text=True)


class TestBookToSite(unittest.TestCase):
    def test_extract_scaffold_coverage(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            book, work = tmp / 'b.epub', tmp / 'work'
            make_epub(book)
            r = run(SK / 'book_extract.py', book, '--out', work)
            self.assertEqual(r.returncode, 0, r.stderr)
            chapters = json.loads((work / 'chapters.json').read_text())
            self.assertEqual(len(chapters), 3)
            self.assertEqual(len(json.loads((work / 'code.json').read_text())), 1)
            self.assertTrue((work / 'book-map.md').is_file())

            lib = tmp / 'Library'
            card = ['--title-ar', 'كتاب', '--blurb', 'وصف قصير', '--tags', 'testing, books, python']
            init = run(SK / 'book_init.py', 'My Book', '--root', lib, '--work-root', tmp / 'w', '--json', *card)
            site = Path(json.loads(init.stdout)['site_dir'])
            self.assertEqual(site.name, '001-my-book')
            second = Path(json.loads(run(SK / 'book_init.py', 'Second', '--root', lib, '--work-root', tmp / 'w', '--json', *card).stdout)['site_dir'])
            self.assertEqual(second.name, '002-second')
            second.rename(tmp / 'removed-second')
            self.assertTrue((lib / 'shared' / 'book-theme.css').is_file())
            self.assertEqual(run(SK / 'book_scaffold.py', work, site).returncode, 0)
            self.assertTrue((site / 'pages' / 'ch-02.html').is_file())
            self.assertFalse((site / 'css').exists())
            self.assertIn('../../shared/book-theme.css', (site / 'pages' / 'ch-02.html').read_text())

            # Library: one home page, valid cards, shared files locked.
            self.assertEqual(run(SK / 'book_library.py', '--root', lib, 'check').returncode, 0)
            self.assertIn('001-my-book/index.html', (lib / 'index.html').read_text())
            bad = run(SK / 'book_library.py', '--root', lib, 'meta', site, '--tags', 'Only One')
            self.assertEqual(bad.returncode, 1)
            run(SK / 'book_library.py', '--root', lib, 'meta', site, '--tags', 'testing, books, python')

            # Fresh scaffold must fail the gate: everything pending.
            gate = run(SK / 'book_coverage.py', work, site)
            self.assertEqual(gate.returncode, 1)
            self.assertIn('pending', gate.stdout)

            # Design lock: a fresh scaffold passes, any hand edit or CSS change fails, re-scaffold heals it.
            self.assertEqual(run(SK / 'book_design_gate.py', work, site).returncode, 0)
            page = site / 'pages' / 'ch-01.html'
            page.write_text(page.read_text().replace('<main class="main-stage">', '<main class="main-stage" style="font-family:Arial">'))
            self.assertEqual(run(SK / 'book_design_gate.py', work, site).returncode, 1)
            css = lib / 'shared' / 'book-theme.css'
            css.write_text(css.read_text() + 'body{color:red}')
            self.assertEqual(run(SK / 'book_design_gate.py', work, site).returncode, 1)
            run(SK / 'book_scaffold.py', work, site)
            self.assertEqual(run(SK / 'book_design_gate.py', work, site).returncode, 0)

            # Content JSON with emoji or a style attribute is rejected.
            (work / 'content').mkdir()
            (work / 'content' / 'ch-01.json').write_text(json.dumps({'sections': {'1.0': {'blocks': [{'t': 'p', 'x': '<span style="color:red">hi</span> 🎉'}]}}}))
            run(SK / 'book_scaffold.py', work, site)
            gate = run(SK / 'book_design_gate.py', work, site)
            self.assertEqual(gate.returncode, 1)
            self.assertIn('emoji', gate.stdout)
            self.assertIn('style', gate.stdout)


class TestInstallSkill(unittest.TestCase):
    def test_installs_copies_and_refuses_foreign_folders(self) -> None:
        sys.path.insert(0, str(SK))
        import book_library
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            good, foreign = tmp / 'a' / 'emad-book-to-site', tmp / 'b' / 'emad-book-to-site'
            foreign.mkdir(parents=True)
            (foreign / 'SKILL.md').write_text('---\nname: something-else\n---\n')
            report = book_library.install_skill(tmp / 'lib', [good, foreign])
            self.assertTrue((good / 'SKILL.md').is_file() and book_library.is_this_skill(good))
            self.assertTrue(any(r.startswith('REFUSED') and str(foreign) in r for r in report))
            self.assertIn('something-else', (foreign / 'SKILL.md').read_text())
            self.assertTrue((tmp / 'lib' / 'AGENTS.md').is_file() and (tmp / 'lib' / 'CLAUDE.md').is_file())


class TestOtherSources(unittest.TestCase):
    """Offline checks for the non-book sources: course folder and local article share the book pipeline."""

    def test_course_and_article(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            course = tmp / 'My Course'
            (course / '01 - Basics').mkdir(parents=True)
            (course / '02 - Functions').mkdir()
            (course / '01 - Basics' / '01_intro.md').write_text('# Welcome\n\nThis course teaches Python from zero, step by step, with many small examples.\n\n```python\nprint(\"hi\")\nx = 1\n```\n')
            (course / '01 - Basics' / '02_talk.srt').write_text('1\n00:00:01,000 --> 00:00:04,000\nA variable is a name for a value.\n\n2\n00:00:04,000 --> 00:00:08,000\nYou can change it later.\n')
            (course / '02 - Functions' / 'greet.py').write_text('def greet(n):\n    return \"hi \" + n\n')
            work = tmp / 'w-course'
            r = run(SK / 'source_extract.py', course, '--out', work)
            self.assertEqual(r.returncode, 0, r.stderr)
            meta = json.loads((work / 'meta.json').read_text())
            self.assertEqual((meta['source_type'], meta['page_unit']), ('course', 'lesson'))
            chapters = json.loads((work / 'chapters.json').read_text())
            self.assertEqual([c['title'] for c in chapters], ['Basics', 'Functions'])
            self.assertEqual([s['title'] for s in chapters[0]['sections']], ['intro', 'talk'])
            self.assertEqual(len(json.loads((work / 'code.json').read_text())), 2)

            lib = tmp / 'Library'
            init = run(SK / 'book_init.py', 'My Course', '--type', 'course', '--title-ar', 'كورس', '--blurb', 'وصف', '--tags', 'python, course, basics',
                       '--root', lib, '--work-root', tmp / 'lw', '--json')
            site = Path(json.loads(init.stdout)['site_dir'])
            self.assertEqual(run(SK / 'book_scaffold.py', work, site).returncode, 0)
            self.assertIn('الدروس', (site / 'pages' / 'ch-01.html').read_text())
            self.assertEqual(run(SK / 'book_design_gate.py', work, site).returncode, 0)
            self.assertIn('cover-kind">كورس', (lib / 'index.html').read_text())
            self.assertTrue((lib / 'docker-compose.yml').is_file() and (lib / 'docker' / 'nginx.conf').is_file())

            art = tmp / 'post.html'
            art.write_text('<html><head><title>T</title></head><body><nav>menu</nav><article><h1>My Post</h1><p>Intro text here.</p>'
                           '<h2>First idea</h2><p>Body one.</p><img src="pic.png" alt="A chart"><h2>Second idea ¶</h2><p>Body two.</p></article></body></html>')
            (tmp / 'pic.png').write_bytes(PNG)
            aw = tmp / 'w-art'
            self.assertEqual(run(SK / 'source_extract.py', art, '--out', aw).returncode, 0)
            ach = json.loads((aw / 'chapters.json').read_text())
            self.assertEqual(ach[0]['title'], 'My Post')
            self.assertEqual([s['title'] for s in ach[0]['sections']][-2:], ['First idea', 'Second idea'])
            self.assertNotIn('menu', (aw / 'chapters' / 'ch-01.md').read_text())
            self.assertEqual(len(json.loads((aw / 'images.json').read_text())), 1)


if __name__ == '__main__':
    unittest.main()
