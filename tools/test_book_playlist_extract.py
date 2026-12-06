"""Playlist extraction contract using real assembly/output and mocked remote transcripts."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

SK = Path(__file__).resolve().parents[1] / '.agents/skills/emad-book-to-site/scripts'
spec = importlib.util.spec_from_file_location('playlist_source_extract', SK / 'source_extract.py')
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)


class PlaylistExtractionTest(unittest.TestCase):
    def extract(self, work, entries=None, changed=False, fail=False):
        collection = {'id': 'PL-test', 'title': 'Eric Tech', 'entries': entries if entries is not None else [
            {'id': 'one'}, {'id': 'two'}]}
        def transcript(url, is_url, tmp, args, warnings):
            if fail:
                raise SystemExit('No transcript')
            return [(0, 'First idea ' * 50), (70, ('Changed idea ' if changed else 'Second idea ') * 50)], {
                'title': url.rsplit('=', 1)[-1], 'duration': 120,
                'chapters': [{'start_time': 0, 'end_time': 60, 'title': 'Intro'},
                             {'start_time': 60, 'end_time': 120, 'title': 'Practice'}]}
        argv = ['source_extract', 'https://www.youtube.com/watch?v=one&list=PL-test',
                '--out', str(work), '--frame-every', '0']
        response = SimpleNamespace(returncode=0, stdout=json.dumps(collection))
        with patch.object(extractor.sys, 'argv', argv), patch.object(extractor.shutil, 'which', return_value='/yt-dlp'), \
             patch.object(extractor, 'run', return_value=response), patch.object(extractor, 'video_transcript', side_effect=transcript), \
             contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            extractor.main()
        return json.loads((work / 'chapters.json').read_text()), json.loads((work / 'meta.json').read_text())

    def test_detection_and_one_video_per_chapter(self):
        self.assertEqual(extractor.detect('https://youtube.com/watch?v=a&list=PLx'), 'playlist')
        self.assertEqual(extractor.detect('https://youtube.com/watch?v=a'), 'video')
        with tempfile.TemporaryDirectory() as tmp:
            chapters, meta = self.extract(Path(tmp))
            self.assertEqual(len(chapters), 2)
            self.assertEqual([c['source_id'] for c in chapters], ['one', 'two'])
            self.assertEqual([len(c['sections']) for c in chapters], [2, 2])
            self.assertEqual(meta['playlist_id'], 'PL-test')
            self.assertEqual(meta['source_type'], 'playlist')
            self.assertEqual(meta['videos'][0]['chapter_id'], chapters[0]['id'])
            self.assertTrue((Path(tmp) / chapters[0]['file']).is_file())

    def test_fingerprints_are_stable_and_change_with_transcript(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            first, _ = self.extract(work)
            again, _ = self.extract(work)
            changed, _ = self.extract(work, changed=True)
            self.assertEqual(first[0]['source_fingerprint'], again[0]['source_fingerprint'])
            self.assertNotEqual(first[0]['source_fingerprint'], changed[0]['source_fingerprint'])

    def test_duplicates_keep_first_occurrence(self):
        with tempfile.TemporaryDirectory() as tmp:
            chapters, meta = self.extract(Path(tmp), [{'id': 'one'}, {'id': 'one'}, {'id': 'two'}])
            self.assertEqual(len(chapters), 2)
            self.assertEqual([c['source_position'] for c in chapters], [1, 3])
            self.assertIn('Duplicate', ' '.join(meta['warnings']))

    def test_failed_extraction_preserves_previous_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            self.extract(work)
            before = {str(p.relative_to(work)): p.read_bytes() for p in work.rglob('*') if p.is_file()}
            for entries, fail in [([{'id': 'one'}, None], False), (None, True)]:
                with self.assertRaises(SystemExit):
                    self.extract(work, entries, fail=fail)
                after = {str(p.relative_to(work)): p.read_bytes() for p in work.rglob('*') if p.is_file()}
                self.assertEqual(before, after)


if __name__ == '__main__':
    unittest.main()
