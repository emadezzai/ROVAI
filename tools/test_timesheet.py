import csv
from datetime import datetime, timedelta, timezone
import io
import json
from pathlib import Path
import tempfile
import subprocess
import sys
import unittest
from unittest.mock import patch

import timesheet


class TimesheetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'log.jsonl'
        self.base = datetime(2026, 11, 8, tzinfo=timezone.utc)

    def event(self, minute, kind, **values):
        with patch.object(timesheet, 'now', return_value=self.base + timedelta(minutes=minute)):
            return timesheet.append_event(self.path, kind, **values)

    def start(self, minute, **values):
        return self.event(minute, 'start', task='task', skill='skill', owner='action', actor='ai', **values)['id']

    def report(self, minute=100):
        with patch.object(timesheet, 'now', return_value=self.base + timedelta(minutes=minute)):
            return timesheet.summarize(self.path)


    def test_cli_roundtrip_and_rejected_stop_preserves_log(self):
        command = [sys.executable, '-B', str(Path(timesheet.__file__).resolve()), '--file', str(self.path)]
        def run(*args):
            return subprocess.run(command + list(args), capture_output=True, text=True)
        started = run('start', '--task', 'workflow-review', '--skill', 'emad-review', '--owner', 'action',
                      '--human-estimate-minutes', '20', '--estimate-source', 'AI estimate: ordinary developer review')
        self.assertEqual(started.returncode, 0, started.stderr)
        key = json.loads(started.stdout)['id']
        self.assertEqual(run('pause', key).returncode, 0)
        self.assertEqual(run('resume', key).returncode, 0)
        self.assertEqual(run('stop', key).returncode, 0)
        before = self.path.read_bytes()
        rejected = run('stop', key)
        self.assertEqual(rejected.returncode, 2)
        self.assertEqual(self.path.read_bytes(), before)
        exported = run('report', '--format', 'csv')
        self.assertEqual(exported.returncode, 0, exported.stderr)
        row = next(csv.DictReader(io.StringIO(exported.stdout)))
        self.assertEqual(row['task'], 'workflow-review')
        self.assertEqual(row['state'], 'stopped')
        self.assertEqual(float(row['human_estimate_minutes']), 20)
        self.assertGreaterEqual(float(row['active_seconds']), 0)
        summary = json.loads(run('report').stdout)
        self.assertEqual(summary['totals']['human_wall_seconds'], 0)

    def test_pause_excludes_wait_and_human_estimate_stays_separate(self):
        key = self.start(0, human_estimate_minutes=90, estimate_source='user')
        self.event(2, 'pause', id=key)
        self.event(12, 'resume', id=key)
        self.event(15, 'stop', id=key)
        row = self.report()['sessions'][0]
        self.assertEqual(row['active_seconds'], 300)
        self.assertEqual(row['human_estimate_minutes'], 90)
        self.assertEqual(self.report()['totals']['human_wall_seconds'], 0)

    def test_nested_and_parallel_spans_do_not_inflate_wall_time(self):
        parent = self.start(0, human_estimate_minutes=60, estimate_source='user')
        child = self.start(1, parent=parent, human_estimate_minutes=15, estimate_source='user')
        parallel = self.start(2, parent=parent)
        self.event(4, 'stop', id=child)
        self.event(6, 'stop', id=parallel)
        self.event(10, 'stop', id=parent)
        data = self.report()
        self.assertEqual(data['sessions'][0]['exclusive_seconds'], 300)
        self.assertEqual(data['totals']['ai_wall_seconds'], 600)
        self.assertEqual(data['totals']['human_estimate_minutes'], 60)

    def test_invalid_transition_preserves_log(self):
        key = self.start(0)
        before = self.path.read_bytes()
        with self.assertRaises(ValueError):
            self.event(1, 'resume', id=key)
        self.assertEqual(before, self.path.read_bytes())

    def test_estimate_requires_source_and_finite_nonnegative_value(self):
        for value, source in [(1, None), (-1, 'user'), (float('nan'), 'user'),
                              (float('inf'), 'user'), (True, 'user'), (1, 123)]:
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    self.start(0, human_estimate_minutes=value, estimate_source=source)
        self.assertEqual(self.path.read_text(), '')

    def test_parent_cannot_stop_before_child(self):
        parent = self.start(0)
        self.start(1, parent=parent)
        with self.assertRaises(ValueError):
            self.event(2, 'stop', id=parent)

    def test_unknown_session_and_backwards_clock_rejected(self):
        key = self.start(3)
        for minute, item in [(4, 'unknown'), (2, key)]:
            with self.assertRaises(ValueError):
                self.event(minute, 'stop', id=item)

    def test_human_actual_is_measured_independently(self):
        key = self.event(0, 'start', task='manual', skill='design', owner='design', actor='human')['id']
        self.event(7, 'stop', id=key)
        self.assertEqual(self.report()['totals']['human_wall_seconds'], 420)
        self.assertIsNone(self.report()['sessions'][0]['human_estimate_minutes'])

    def test_csv_escapes_formulas_and_quotes_fields(self):
        key = self.event(0, 'start', task=' =SUM(A1:A3)', skill='s', owner='o', actor='ai')['id']
        self.event(1, 'stop', id=key)
        row = next(csv.DictReader(io.StringIO(timesheet.csv_report(self.report()))))
        self.assertEqual(row['task'], "' =SUM(A1:A3)")

    def test_running_session_provisional_time(self):
        self.start(0)
        report = self.report(5)
        self.assertEqual(report['sessions'][0]['state'], 'running')
        self.assertEqual(report['totals']['ai_wall_seconds'], 300)

    def test_corrupt_log_is_not_replaced(self):
        self.path.write_text('{invalid json}\n')
        before = self.path.read_bytes()
        with self.assertRaises(ValueError):
            self.start(0)
        self.assertEqual(self.path.read_bytes(), before)

    def test_append_handles_valid_last_line_without_newline(self):
        key = self.start(0)
        self.path.write_text(self.path.read_text().rstrip('\n'))
        self.event(2, 'stop', id=key)
        self.assertEqual(self.report()['totals']['ai_wall_seconds'], 120)

    def test_child_cannot_predate_parent(self):
        parent = self.start(4)
        with self.assertRaises(ValueError):
            self.start(2, parent=parent)

    def test_missing_estimates_and_paused_spans_make_report_incomplete(self):
        key = self.start(0)
        self.event(1, 'pause', id=key)
        report = self.report()
        self.assertFalse(report['complete'])
        self.assertEqual(report['totals']['missing_human_estimate_count'], 1)
        self.assertEqual(report['totals']['unfinished_session_count'], 1)
        row = next(csv.DictReader(io.StringIO(timesheet.csv_report(report))))
        self.assertEqual(row['estimate_status'], 'missing')
        self.assertEqual(row['state'], 'paused')

    def test_finished_span_with_estimate_is_complete(self):
        key = self.start(0, human_estimate_minutes=10, estimate_source='AI estimate: review task')
        self.event(1, 'stop', id=key)
        report = self.report()
        self.assertTrue(report['complete'])
        self.assertEqual(report['totals']['missing_human_estimate_count'], 0)
        self.assertEqual(report['totals']['unfinished_session_count'], 0)


if __name__ == '__main__':
    unittest.main()
