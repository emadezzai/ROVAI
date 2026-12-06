"""Regression checks for safe named playlist updates."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1] / '.agents/skills/emad-book-to-site/scripts'
spec = importlib.util.spec_from_file_location('book_update', SCRIPTS / 'book_update.py')
update = importlib.util.module_from_spec(spec)
spec.loader.exec_module(update)


def extraction(path, videos):
    path.mkdir(parents=True, exist_ok=True)
    chapters = []
    for number, (identity, text) in enumerate(videos, 1):
        chapter = {'id': number, 'source_id': identity, 'title': identity, 'file': f'chapters/ch-{number:02d}.md',
                   'sections': [{'id': f'{number}.0', 'images': [], 'code': []}]}
        chapters.append(chapter)
        f = path / chapter['file']
        f.parent.mkdir(exist_ok=True)
        f.write_text(f'# [{number}] {identity}\n## [{number}.0] section\n{text}')
    for name, value in [('chapters.json', chapters), ('meta.json', {'source_type': 'playlist'}),
                        ('images.json', []), ('code.json', []), ('progress.json', {str(c['id']): 'pending' for c in chapters})]:
        update.save(path / name, value)


class BookUpdateTests(unittest.TestCase):
    def test_preserve_complete_chapter_and_append(self):
        with tempfile.TemporaryDirectory() as d:
            old, fresh = Path(d) / 'old', Path(d) / 'fresh'
            extraction(old, [('a', 'original')])
            extraction(fresh, [('a', 'original'), ('b', 'new')])
            update.save(old / 'progress.json', {'1': 'done'})
            update.save(old / 'content/ch-01.json', {'title': 'شرح قديم'})
            result = update.merge_extraction(old, fresh)
            self.assertEqual(result['unchanged'], [1])
            self.assertEqual(result['added'], [2])
            self.assertEqual(update.load(old / 'progress.json'), {'1': 'done', '2': 'pending'})
            self.assertEqual(update.load(old / 'content/ch-01.json')['title'], 'شرح قديم')
            self.assertTrue(Path(result['backup']).is_dir())

    def test_changed_chapter_is_pending_and_content_backed_up(self):
        with tempfile.TemporaryDirectory() as d:
            old, fresh = Path(d) / 'old', Path(d) / 'fresh'
            extraction(old, [('a', 'original')])
            extraction(fresh, [('a', 'modified')])
            update.save(old / 'content/ch-01.json', {'title': 'old'})
            result = update.merge_extraction(old, fresh)
            self.assertEqual(result['changed'], [1])
            self.assertFalse((old / 'content/ch-01.json').exists())
            self.assertTrue((Path(result['backup']) / 'content/ch-01.json').exists())

    def test_missing_video_is_retained(self):
        with tempfile.TemporaryDirectory() as d:
            old, fresh = Path(d) / 'old', Path(d) / 'fresh'
            extraction(old, [('a', 'same'), ('b', 'same')])
            extraction(fresh, [('a', 'same')])
            self.assertEqual(update.merge_extraction(old, fresh)['unavailable'], [2])
            self.assertEqual(len(update.load(old / 'chapters.json')), 2)

    def test_empty_refresh_preserves_work(self):
        with tempfile.TemporaryDirectory() as d:
            old, fresh = Path(d) / 'old', Path(d) / 'fresh'
            extraction(old, [('a', 'original')])
            extraction(fresh, [])
            original = (old / 'chapters.json').read_bytes()
            with self.assertRaises(ValueError):
                update.merge_extraction(old, fresh)
            self.assertEqual((old / 'chapters.json').read_bytes(), original)

    def test_asset_ids_and_changed_section_waivers_are_remapped(self):
        with tempfile.TemporaryDirectory() as d:
            old, fresh = Path(d) / 'old', Path(d) / 'fresh'
            extraction(old, [('a', 'original')])
            extraction(fresh, [('a', 'modified')])
            chapter = update.load(fresh / 'chapters.json')
            chapter[0]['sections'][0].update(images=['img-0001'], code=['code-0001'])
            update.save(fresh / 'chapters.json', chapter)
            image = {'id': 'img-0001', 'chapter': 1, 'section': '1.0', 'file': 'images/img-0001.png'}
            update.save(old / 'images.json', [image])
            update.save(fresh / 'images.json', [image])
            (fresh / 'images').mkdir()
            (fresh / image['file']).write_bytes(b'new image')
            update.save(fresh / 'code.json', [{'id': 'code-0001', 'chapter': 1, 'section': '1.0', 'text': 'print(1)'}])
            update.save(old / 'dropped.json', {'1.0': 'old waiver'})
            update.merge_extraction(old, fresh)
            section = update.load(old / 'chapters.json')[0]['sections'][0]
            self.assertEqual(section['images'], ['img-0002'])
            self.assertEqual((old / 'images/img-0002.png').read_bytes(), b'new image')
            self.assertEqual(update.load(old / 'dropped.json'), {})

    def test_named_lookup_and_ambiguity(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            update.save(root / '001-eric/manifest.json', {'title': 'Eric Tech', 'source_ref': 'https://example.com/list'})
            self.assertEqual(update.resolve_item(root, 'ERIC TECH').name, '001-eric')
            self.assertEqual(update.resolve_item(root, 'https://example.com/list').name, '001-eric')
            update.save(root / '002-eric/manifest.json', {'title': 'Eric Tech'})
            with self.assertRaises(ValueError):
                update.resolve_item(root, 'Eric Tech')


if __name__ == '__main__':
    unittest.main()
