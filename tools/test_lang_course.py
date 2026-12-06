"""Language-course support in emad-book-to-site: roles, map build, self-contained items, language blocks and gates.

Runs with the standard library only (the PDF extraction step is covered by a hand-made work dir; with PyMuPDF
installed, test_extract_from_pdfs also runs the real extractor on generated PDFs).
Run: python3 -m unittest tools.test_lang_course -v
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SK = ROOT / '.agents' / 'skills' / 'emad-book-to-site' / 'scripts'
sys.path.insert(0, str(SK))
import lang_course  # noqa: E402

JPG = bytes.fromhex('ffd8ffe000104a46494600010100000100010000ffdb004300') + b'\x08' * 64 + bytes.fromhex('ffd9')


def run(*args, ok=True):
    r = subprocess.run([sys.executable, *map(str, args)], capture_output=True, text=True)
    if ok and r.returncode != 0:
        raise AssertionError(f'{args[0]} failed:\n{r.stdout}\n{r.stderr}')
    return r


def write(path: Path, text: str | bytes = '') -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    (path.write_bytes if isinstance(text, bytes) else path.write_text)(text)
    return path


SB_PAGES = {
    1: 'CONTENTS\n1.1 Say hello\n1.2 Jobs\n2.1 Music\n2.2 Free\n3.1 Coat\n3.2 Family',
    2: 'OBJECTIVES\nWork with a partner.\nNICE TO MEET YOU!',
    3: '1.1 Say hello\nVOCABULARY\nA SPEAK Work in pairs. Say hello.\nB Complete the greetings with names of countries.\n1.1\nC Listen and check.\n',
    4: '1.2 What’s your job?\nGRAMMAR\nA Read the examples.\nB Choose the correct options.\n1.2\n',
    5: 'Unit 1 Review\nA Complete the form.\nB Write about you.',
    6: '1.1\nSimple present be: I, you\nA Choose the correct options.\nGRAMMAR HUB',
}
WB_PAGES = {1: '1.1 Nice to meet you!\nA Complete the conversations.\nB Write the numbers.\n1.1', 2: '1.2 Nice to meet you!\nA Find the jobs.'}
KEY = {1: '1.1 Say hello\nB\n2 Mexico\n3 Brazil\n4 Argentina\n1.2 What’s your job?\nA\nis\nB\nisn’t'}
TB = {1: '1.1 Say hello\nLEAD-IN\nSmile and say Hi, I’m (your name).', 2: '1.2 What’s your job?\nLEAD-IN\nWrite job titles on the board.'}


def make_work(work: Path) -> None:
    """The work dir lang_course.py extract would leave behind (page text + renders + media), for one unit."""
    docs = {'sb': ('sb', 'SB.pdf', SB_PAGES), 'wb': ('wb', 'WB.pdf', WB_PAGES), 'sbkey': ('sb_key', 'SB key.pdf', KEY), 'tb': ('tb', 'TB.pdf', TB)}
    out = {}
    for did, (role, src, pages) in docs.items():
        for p, text in pages.items():
            write(work / 'text' / f'{did}-{p:04d}.txt', text)
            write(work / 'pages' / f'{did}-{p:04d}.jpg', JPG)
        out[did] = {'id': did, 'role': role, 'source': src, 'pages': len(pages), 'format': 'pdf'}
    write(work / 'docs.json', json.dumps(out))
    media = {}
    for mid, role, track in (('aud-sb-1-1', 'sb_audio', '1.1'), ('aud-sb-1-2', 'sb_audio', '1.2'), ('aud-wb-1-1', 'wb_audio', '1.1')):
        write(work / 'media' / f'{mid}.mp3', b'ID3' + b'\0' * 64)
        media[mid] = {'id': mid, 'role': role, 'unit': 1, 'track': track, 'label': f'Track {track}', 'source': f'x/{mid}.mp3',
                      'file': f'media/{mid}.mp3', 'kind': 'audio', 'bytes': 67}
    for mid, extra in (('vid-cafehub-u1', {'alt': 'vid-cafehub-u1-sub'}), ('vid-cafehub-u1-sub', {'alt_of': 'vid-cafehub-u1', 'subtitled': True})):
        write(work / 'media' / f'{mid}.mp4', b'\0\0\0\x18ftypmp42' + b'\0' * 32)
        media[mid] = {'id': mid, 'role': 'video', 'unit': 1, 'group': 'cafehub', 'label': 'cafehub U1', 'source': f'v/{mid}.mp4',
                      'file': f'media/{mid}.mp4', 'kind': 'video', 'bytes': 44, **extra}
    write(work / 'media.json', json.dumps(media))
    write(work / 'figures.json', '[]')
    for d in ('images', 'content', 'chapters'):
        (work / d).mkdir(parents=True, exist_ok=True)


class RolesTest(unittest.TestCase):
    def test_roles_follow_the_language_hub_layout_and_other_names(self):
        cases = {
            'SB.pdf': 'sb', 'SB key.pdf': 'sb_key', 'WB keys.pdf': 'wb_key', 'WB.pdf': 'wb', 'Teachers_Book/TB.pdf': 'tb',
            'Class_Audio/ALH_Starter_SB_Track_1.7.mp3': 'sb_audio', 'Workbook_Audio/ALH_Starter_WB_Track_9.2.mp3': 'wb_audio',
            'Workbook_Audio/Workbook_Audioscripts.pdf': 'wb_script', 'Class_Audio/ALH_Starter_Student_s_Book_Audioscripts.pdf': 'sb_script',
            'Video/Cafe Hub Videos/ALH_Starter_SB_CafeHub_U1.mp4': 'video', 'Video/CafeHub_Videoscripts.pdf': 'video_script',
            'Worksheets/Worksheets.pdf': 'worksheet', 'Worksheets/Video Hub Worksheets/ALH_Video Hub_Starter_Worksheets.pdf': 'video_worksheet',
            'Worksheets/Video Hub Worksheets/ALH_Video Hub_Starter_Worksheets_Answerkey.pdf': 'video_worksheet_key',
            'Tests/Progress Test/ALH_L0_Unit_1.pdf': 'test', 'Tests/ALH_L0_Tests_Answers.pdf': 'test_key', 'Tests/ALH_TG0_ ECT_07.mp3': 'test_audio',
            'Teachers_Book/Wordlists/ALH_Starter_Wordlist_U1.pdf': 'wordlist', 'Teachers_Book/CEFR_mapping.pdf': None, 'Unit_01_notes.md': None,
            "Student's Book.pdf": 'sb', 'Workbook.pdf': 'wb', 'Audio/Track 2-05.mp3': 'sb_audio',
        }
        for rel, want in cases.items():
            self.assertEqual(lang_course.role_of(rel), want, rel)

    def test_scan_finds_levels_and_reports_missing_parts_without_failing(self):
        with tempfile.TemporaryDirectory() as td:
            course = Path(td) / 'Course'
            for rel in ('starter/SB.pdf', 'starter/WB.pdf', 'starter/Class_Audio/X_SB_Track_1.1.mp3', 'level2/SB.pdf'):
                write(course / rel, b'%PDF-1.4' if rel.endswith('.pdf') else b'ID3')
            levels = lang_course.find_levels(course)
            self.assertEqual([p.name for p in levels], ['level2', 'starter'])
            only_sb = lang_course.scan_level(course / 'level2')
            self.assertEqual(only_sb['files'], {'sb': ['SB.pdf']})

    def test_media_ids_tracks_units_and_subtitled_twins(self):
        taken: set[str] = set()
        mid, info = lang_course.media_id('sb_audio', 'Class_Audio/ALH_Starter_SB_Track_11.6.mp3', taken)
        self.assertEqual((mid, info['track'], info['unit']), ('aud-sb-11-6', '11.6', 11))
        a, ia = lang_course.media_id('video', 'Video/ALH_Level4_SB_CafeHub_U10a.mp4', taken)
        b, ib = lang_course.media_id('video', 'Video/ALH_Level4_SB_CafeHub_U10a_subtitles.mp4', taken)
        self.assertEqual((a, b), ('vid-cafehub-u10a', 'vid-cafehub-u10a-sub'))
        self.assertEqual(ia['twin'], ib['twin'])
        self.assertTrue(ib['subtitled'])


class MapAndGatesTest(unittest.TestCase):
    def setUp(self):
        self.td = tempfile.TemporaryDirectory()
        base = Path(self.td.name)
        self.lib, self.work = base / 'Library', base / 'work'
        make_work(self.work)
        cmap = lang_course.propose_map(self.work, json.loads((self.work / 'docs.json').read_text()), json.loads((self.work / 'media.json').read_text()), 'Course Starter')
        self.cmap = cmap
        cmap['confirmed'] = True
        write(self.work / 'course-map.json', json.dumps(cmap))
        write(self.lib / '.gitignore', '.state/\n')
        out = json.loads(run(SK / 'book_init.py', 'Course Starter', '--type', 'language', '--folder', 'Course', '--title-ar', 'كورس',
                             '--blurb', 'تجربة', '--tags', 'english, language-learning, a1', '--root', self.lib, '--work-root', base / 'works', '--json').stdout)
        self.site = Path(out['site_dir'])
        run(SK / 'lang_course.py', 'build', self.work)
        run(SK / 'book_scaffold.py', self.work, self.site)

    def tearDown(self):
        self.td.cleanup()

    def sections(self):
        return {s['id']: s for c in json.loads((self.work / 'chapters.json').read_text()) for s in c['sections']}

    def test_map_joins_wb_tb_keys_hub_and_media_by_lesson_id(self):
        secs = self.sections()
        self.assertEqual(secs['1.0']['kind'], 'opener')
        self.assertIn(6, secs['1.1']['docs']['sb'], 'grammar hub page joins its lesson')
        self.assertEqual(secs['1.1']['docs']['wb'], [1])
        self.assertEqual(secs['1.2']['docs']['tb'], [2])
        self.assertIn('aud-sb-1-1', secs['1.1']['media'])
        self.assertIn('aud-sb-1-2', secs['1.2']['media'])
        self.assertIn('aud-wb-1-1', secs['1.1']['media'])
        video = [s for s in secs.values() if 'vid-cafehub-u1' in s['media']]
        self.assertEqual(len(video), 1)
        self.assertNotIn('vid-cafehub-u1-sub', video[0]['media'], 'the subtitled twin rides along, it is not placed twice')
        self.assertGreaterEqual(secs['1.1']['exercises']['sb'], 3)

    def test_build_refuses_unconfirmed_maps_and_unplaced_media(self):
        cmap = json.loads((self.work / 'course-map.json').read_text())
        cmap['confirmed'] = False
        write(self.work / 'course-map.json', json.dumps(cmap))
        self.assertNotEqual(run(SK / 'lang_course.py', 'build', self.work, ok=False).returncode, 0)
        cmap['confirmed'] = True
        for c in cmap['chapters']:
            for s in c['sections']:
                s['media'] = [m for m in s['media'] if m != 'aud-sb-1-2']
        write(self.work / 'course-map.json', json.dumps(cmap))
        r = run(SK / 'lang_course.py', 'build', self.work, ok=False)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('aud-sb-1-2', r.stdout)

    def test_item_is_self_contained_and_library_folder_and_gitignore(self):
        for f in ('aud-sb-1-1.mp3', 'vid-cafehub-u1.mp4', 'vid-cafehub-u1-sub.mp4'):
            self.assertTrue((self.site / 'media' / f).is_file(), f)
        self.assertIn('data-folder="Course"', (self.lib / 'index.html').read_text())
        self.assertIn('folder-bar', (self.lib / 'index.html').read_text())
        self.assertEqual((self.lib / '.gitignore').read_text(), '.state/\n*/media/\n')

    def content(self, **changes):
        secs = self.sections()
        lesson = [
            {'t': 'p', 'x': 'الدرس ده بيعلمك تقول اسمك وبلدك وتسأل غيرك هو منين، وهنمشي بنفس ترتيب الكتاب خطوة خطوة من غير ما نسيب تمرين. ' * 3},
            {'t': 'dialogue', 'src': 'SB 1.1 A', 'title': 'قول أهلًا', 'lines': [{'who': 'A', 'en': 'Hi, I’m Victor.', 'ar': 'أهلًا'}, {'who': 'B', 'en': 'Hello, Victor.', 'opts': ['Bye.']}]},
            {'t': 'vocab', 'items': [{'en': 'Mexico', 'say': 'مِكسيكو', 'ar': 'المكسيك'}, {'en': 'Brazil', 'say': 'برازيل', 'ar': 'البرازيل'}]},
            {'t': 'audio', 'id': 'aud-sb-1-1', 'x': 'اسمع وكرر'},
            {'t': 'ex', 'kind': 'gap', 'src': 'SB 1.1 B', 'items': [{'q': 'I’m from ___.', 'a': ['Mexico']}, {'q': 'I’m from ___.', 'a': ['Brazil']}, {'q': 'I’m from ___.', 'a': ['Argentina']}]},
            {'t': 'ex', 'kind': 'choose', 'src': 'SB 1.1 C', 'items': [{'q': 'Where is it?', 'opts': ['Egypt', 'Japan'], 'a': 0}]},
            {'t': 'ex', 'kind': 'choose', 'src': 'SB 1.1 Grammar Hub A', 'items': [{'q': 'I ___ from Madrid.', 'opts': ['am', 'are'], 'a': 0}]},
            {'t': 'teacher', 'src': 'TB p.1', 'x': 'المدرس بيبدأ بالتحية', 'tip': 'كرر الجملة بصوت عالي'},
            {'t': 'audio', 'id': 'aud-wb-1-1'},
            {'t': 'ex', 'kind': 'match', 'src': 'WB 1.1 A', 'items': [{'l': 'one', 'r': '1'}, {'l': 'two', 'r': '2'}]},
            {'t': 'ex', 'kind': 'gap', 'src': 'WB 1.1 B', 'own': 'numbers written by the learner', 'items': [{'q': '3 ___', 'a': ['three']}, {'q': '4 ___', 'a': ['four']}]},
            {'t': 'page', 'id': 'page-sb-0003', 'x': 'صفحة الكتاب'},
            {'t': 'page', 'id': 'page-sb-0006'},
        ]
        lesson += [{'t': 'p', 'x': 'شرح زيادة بالعامية عشان الكلام يبقى واضح ومفهوم للطالب اللي بيبدأ من الصفر خالص.'}] * 6
        blocks = {'1.1': lesson}
        blocks.update(changes)
        data = {'title_ar': 'الوحدة الأولى', 'sections': {sid: {'blocks': b} for sid, b in blocks.items() if sid in secs}}
        write(self.work / 'content' / 'ch-01.json', json.dumps(data, ensure_ascii=False))
        run(SK / 'book_render.py', self.work, self.site, 1, ok=False)
        design = run(SK / 'book_design_gate.py', self.work, self.site, '--json', ok=False)
        cov = run(SK / 'book_coverage.py', self.work, self.site, '--chapter', 1, '--json', ok=False)
        problems = json.loads(cov.stdout)['chapters']['1']['problems'] if cov.stdout.strip().startswith('{') else [cov.stderr]
        return json.loads(design.stdout), [p for p in problems if p.startswith('section 1.1') or '1.1' in p.split(':')[0] or 'src' in p.lower() and 'item' in p]

    def test_complete_lesson_passes_and_renders_every_block(self):
        design, problems = self.content()
        self.assertTrue(design['ok'], design['problems'])
        self.assertEqual(problems, [])
        html = (self.site / 'pages' / 'ch-01.html').read_text()
        for marker in ('class="dialogue-card"', 'class="vocab-grid"', 'data-media-id="aud-sb-1-1"', 'src="../media/aud-sb-1-1.mp3"',
                       'class="ex-gap"', 'class="teacher-corner"', 'class="ex-match-wrap"', 'src="../assets/sb-0003.jpg"'):
            self.assertIn(marker, html)
        self.assertTrue((self.site / 'assets' / 'sb-0003.jpg').is_file(), 'a used page render ships with the item')
        self.assertIn('class="lang-course" data-hue="1"', html, 'language pages get their own design world')
        self.assertIn('class="station"', html, 'a lesson is grouped into stations for the lesson player')
        self.assertNotIn('data-speak-text', html, 'no synthetic voice in language courses')
        self.assertIn('class="ex-letter en" dir="ltr">B</span>', html, 'exercises carry the book letter as a tile')

    def test_gates_catch_thin_or_wrong_lessons(self):
        design, _ = self.content(**{'1.1': [
            {'t': 'vocab', 'items': [{'en': 'Nice to meet you, how are you today', 'say': 'نايس تو ميت يو هاو آر يو', 'ar': 'x'}]},
            {'t': 'ex', 'kind': 'gap', 'src': 'SB 1.1 B', 'items': [{'q': 'I’m from ___ and ___.', 'a': ['Mexico']}]},
        ]})
        text = ' '.join(design['problems'])
        self.assertIn('is a sentence', text)
        self.assertIn('too long', text)
        self.assertIn('gap(s) but a has 1', text)

        _, problems = self.content(**{'1.1': [
            {'t': 'p', 'x': 'شرح قصير جدًا'},
            {'t': 'ex', 'kind': 'gap', 'src': 'SB 1.1 B', 'items': [{'q': 'I’m from ___.', 'a': ['Narnia']}, {'q': 'I’m from ___.', 'a': ['Atlantis']}]},
        ]})
        text = ' '.join(problems)
        self.assertIn('aud-sb-1-1 is not placed', text)
        self.assertIn("interactive Student's Book exercise", text)
        self.assertIn('teacher block', text)
        self.assertIn('answers appear in the course answer keys', text)

    def test_blanket_waivers_are_refused_and_single_waivers_need_a_typed_reason(self):
        write(self.work / 'dropped.json', json.dumps({'1.1:wb-exercises': 'extra drills', '1.1:SB Speaking D': 'too long',
                                                      '1.1:SB Writing E': 'open-writing: write about your own family, no fixed answer'}))
        _, problems = self.content()
        text = ' '.join(problems)
        self.assertIn('blanket waiver "1.1:wb-exercises" is not accepted', text)
        self.assertIn('waiver "1.1:SB Speaking D" needs a reason', text)
        self.assertNotIn('"1.1:SB Writing E" needs a reason', text)

    def test_missing_media_file_in_the_item_fails(self):
        self.content()
        (self.site / 'media' / 'aud-sb-1-1.mp3').unlink()
        cov = json.loads(run(SK / 'book_coverage.py', self.work, self.site, '--chapter', 1, '--json', ok=False).stdout)
        self.assertTrue(any('aud-sb-1-1.mp3: file is missing' in p for p in cov['chapters']['1']['problems']))


class SetupTest(unittest.TestCase):
    def test_setup_detects_the_source_type_and_lists_what_it_needs(self):
        sys.path.insert(0, str(SK))
        import book_setup
        self.assertEqual(book_setup.detect('https://www.youtube.com/playlist?list=PL1'), ['playlist'])
        self.assertEqual(book_setup.detect('https://youtu.be/abc'), ['video'])
        self.assertEqual(book_setup.detect('/x/book.pdf'), ['book'])
        with tempfile.TemporaryDirectory() as td:
            write(Path(td) / 'starter' / 'SB.pdf', b'%PDF')
            self.assertEqual(book_setup.detect(td), ['language'])
        self.assertEqual(book_setup.NEEDS['language'], ['pymupdf'])
        self.assertIn('ffmpeg', book_setup.NEEDS['video'])

    def test_check_mode_reports_and_never_installs(self):
        r = run(SK / 'book_setup.py', '--for', 'article', 'epub', '--check', '--json')
        report = json.loads(r.stdout)
        self.assertTrue(report['ok'])
        self.assertEqual(report['tools'], {})


@unittest.skipUnless(importlib.util.find_spec('pymupdf') or importlib.util.find_spec('fitz'), 'PyMuPDF not installed')
class ExtractTest(unittest.TestCase):
    def test_extract_from_pdfs_then_delete_the_source(self):
        import pymupdf
        with tempfile.TemporaryDirectory() as td:
            level = Path(td) / 'Course' / 'starter'
            for name, pages in (('SB.pdf', SB_PAGES), ('WB.pdf', WB_PAGES), ('SB key.pdf', KEY), ('Teachers_Book/TB.pdf', TB)):
                doc = pymupdf.open()
                for p in sorted(pages):
                    doc.new_page().insert_text((40, 60), pages[p], fontsize=11)
                (level / name).parent.mkdir(parents=True, exist_ok=True)
                doc.save(level / name)
            write(level / 'Class_Audio' / 'C_SB_Track_1.1.mp3', b'ID3' + b'\0' * 50)
            write(level / 'Video' / 'C_SB_CafeHub_U1.mp4', b'\0' * 40)
            write(level / 'Video' / 'C_SB_CafeHub_U1_subtitles.mp4', b'\0' * 41)
            work = Path(td) / 'work'
            run(SK / 'lang_course.py', 'extract', level, '--out', work, '--dpi', 40)
            shutil.rmtree(Path(td) / 'Course')
            media = json.loads((work / 'media.json').read_text())
            self.assertEqual(media['vid-cafehub-u1']['alt'], 'vid-cafehub-u1-sub')
            self.assertTrue((work / 'pages' / 'sb-0003.jpg').is_file())
            cmap = json.loads((work / 'course-map.json').read_text())
            cmap['confirmed'] = True
            write(work / 'course-map.json', json.dumps(cmap))
            run(SK / 'lang_course.py', 'build', work)
            crop = json.loads(run(SK / 'lang_course.py', 'crop', work, '--doc', 'sb', '--page', 3, '--box', '0,0,0.5,0.5', '--section', '1.1').stdout)
            self.assertTrue(Path(crop['file']).is_file())


if __name__ == '__main__':
    unittest.main()
