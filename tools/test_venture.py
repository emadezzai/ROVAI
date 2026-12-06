"""End-to-end tests for tools/new_feature.py + tools/venture.py on a real temporary project."""
from contextlib import redirect_stdout
from pathlib import Path
import io
import json
import subprocess
import sys
import tempfile
import unittest

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))
import evidence as EV  # noqa: E402
import venture  # noqa: E402

TESTS_TABLE = '\n## Tests Added or Updated\n\n| AC | Type | Test file | Action |\n|---|---|---|---|\n| AC-01 | unit | tests/test_works.py | created |\n'
DONE_LEDGER_ROWS = ''.join(f'| {i} | Domain {i} | COVERED | 8 | - |\n' for i in range(1, 13))


class VentureTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.scaffold('--venture', 'auth-and-tenancy', 'billing', 'dashboard')
        self.bp = self.root / 'emad-project' / '000-venture-blueprint'

    def tearDown(self):
        self.tmp.cleanup()

    def scaffold(self, *args):
        subprocess.run([sys.executable, str(TOOLS / 'new_feature.py'), *args], cwd=self.root, check=True, capture_output=True)

    def run_cmd(self, *args):
        out = io.StringIO()
        with redirect_stdout(out):
            code = venture.main(['venture.py', *args], root=self.root)
        return code, out.getvalue()

    def catalog(self):
        return json.loads((self.bp / 'features.json').read_text())

    def edit_catalog(self, fn):
        data = self.catalog()
        fn(data)
        (self.bp / 'features.json').write_text(json.dumps(data))

    def write(self, rel, text):
        path = self.root / 'emad-project' / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def confirm_blueprint(self):
        self.write('000-venture-blueprint/00-venture-vision-and-prfaq.md',
                   'Status: CONFIRMED\n\n| ID | Metric | Target | Event | Counter-Metric |\n|---|---|---|---|---|\n| SM-01 | Activation | 40% | workspace_created | churn |\n')
        self.write('000-venture-blueprint/01-market-and-competitor-report.md',
                   'Status: CONFIRMED\n\n| Competitor | Pricing | Source |\n|---|---|---|\n| Acme | $10 | https://acme.example/pricing (2026-11-01) |\n')
        self.write('000-venture-blueprint/02-interview-and-idea-ledger.md',
                   'Status: CONFIRMED\n\n| # | Domain | Coverage | Questions | Open Gaps |\n|---|---|---|---|---|\n' + DONE_LEDGER_ROWS
                   + '\n| ID | Conflict | Resolution | State |\n|---|---|---|---|\n| - | - | - | - |\n\nD-001 tenancy is row-level.\n')
        self.write('000-venture-blueprint/03-ux-design-and-experience.md', 'Status: CONFIRMED\n')
        self.write('000-venture-blueprint/04-feature-roadmap-and-catalog.md', 'Status: CONFIRMED\n')
        self.write('000-venture-blueprint/06-assumptions-and-experiments.md',
                   'Status: CONFIRMED\n\n| ID | Assumption | Risk | Test | Kill Criterion | State |\n|---|---|---|---|---|---|\n| A-01 | SMBs pay $20 | High | landing page | <2% signup | VALIDATED |\n')

        def deps(d):
            d['status'] = 'CONFIRMED'
            d['features'][0]['decisions'] = ['D-001']
            d['features'][1]['depends_on'] = ['001']
            d['features'][2]['depends_on'] = ['001', '002']
        self.edit_catalog(deps)

    def design(self, fid, slug, refs=''):
        self.write(f'{fid}-{slug}/{fid}-{slug}-design.md', f'Status: CONFIRMED\n\nDepends on: {refs}\n\nAC-01: works — Given x When y Then z\n')

    def plan(self, fid, slug):
        self.write('000-venture-blueprint/05-architecture-spine.md', 'Status: CONFIRMED\n\nAD-01: row-level tenant isolation.\n')
        self.write(f'{fid}-{slug}/02-architecture.md', 'Inherits AD-01.\n')
        self.write(f'{fid}-{slug}/02-task-cards.md', 'T-01\n')
        self.write(f'{fid}-{slug}/02-verification-plan.md',
                   '| AC | Risk | Required | Method | Driver |\n|---|---|---|---|---|\n| AC-01 | R1 | V2 | unit | pytest |\n')

    def report(self, fid, slug, status='PASS'):
        self.write(f'{fid}-{slug}/03-execution-log.md', '# Execution Log\n\nT-01: DONE\n')
        self.write(f'{fid}-{slug}/verification/01-works/log.txt', 'ok\n')
        EV.record(self.root / 'emad-project' / f'{fid}-{slug}/verification/01-works', {'kind': 'attach'}, ['log.txt'])
        self.write(f'{fid}-{slug}/03-verification-report.md',
                   f'| AC | Required | Achieved | Status | Evidence |\n|---|---|---|---|---|\n| AC-01 | V2 | V2 | {status} | verification/01-works/log.txt |\n'
                   + TESTS_TABLE)
        (self.root / 'tests').mkdir(exist_ok=True)
        (self.root / 'tests' / 'test_works.py').write_text('def test_works():\n    assert True\n')

    def test_scaffold_registers_every_folder_and_draft_passes(self):
        self.assertEqual([f['id'] for f in self.catalog()['features']], ['001', '002', '003'])
        for name in venture.BLUEPRINT_FILES:
            self.assertTrue((self.bp / name).is_file(), name)
        self.assertEqual(self.run_cmd('check')[0], 0)
        self.scaffold('billing', 'reports')
        self.assertEqual([f['slug'] for f in self.catalog()['features']], ['auth-and-tenancy', 'billing', 'dashboard', 'reports'])

    def test_structural_errors(self):
        self.edit_catalog(lambda d: d['features'][0].update(depends_on=['003']) or d['features'][2].update(depends_on=['001']))
        self.assertIn('cycle', self.run_cmd('check')[1])
        self.edit_catalog(lambda d: d['features'][0].update(depends_on=['999']))
        self.assertIn('unknown feature', self.run_cmd('check')[1])
        self.edit_catalog(lambda d: d['features'][0].update(depends_on=['002']) or d['features'][1].update(phase=2))
        self.assertIn('later-phase', self.run_cmd('check')[1])
        self.edit_catalog(lambda d: d['features'][0].update(depends_on=[]) or d['features'][1].update(phase=1))
        (self.root / 'emad-project' / '009-orphan').mkdir()
        self.assertIn('not registered', self.run_cmd('check')[1])

    def test_confirmed_gates_block_shallow_blueprints(self):
        self.edit_catalog(lambda d: d.update(status='CONFIRMED'))
        code, out = self.run_cmd('check')
        self.assertEqual(code, 1)
        for needle in ('still Status: DRAFT', "coverage is 'OPEN'", 'Competitor | Source', 'Kill Criterion', 'Metric | Event'):
            self.assertIn(needle, out)
        self.confirm_blueprint()
        self.assertEqual(self.run_cmd('check'), (0, self.run_cmd('check')[1]))
        self.write('000-venture-blueprint/06-assumptions-and-experiments.md',
                   'Status: CONFIRMED\n\n| ID | Assumption | Risk | Test | Kill Criterion | State |\n|---|---|---|---|---|---|\n| A-01 | x | High | y | z | UNTESTED |\n')
        self.assertIn('High-risk assumption is UNTESTED', self.run_cmd('check')[1])

    def test_feature_lifecycle_dependency_gate_and_stale(self):
        code, out = self.run_cmd('set', '001', 'DESIGNED')
        self.assertIn('not CONFIRMED', out)
        self.confirm_blueprint()
        self.design('001', 'auth-and-tenancy')
        self.design('002', 'billing')
        self.assertIn('does not reference its dependency 001-auth-and-tenancy', self.run_cmd('set', '002', 'DESIGNED')[1])
        self.design('002', 'billing', '001-auth-and-tenancy')
        for fid in ('001', '002'):
            self.assertEqual(self.run_cmd('set', fid, 'DESIGNED')[0], 0)
        self.plan('001', 'auth-and-tenancy')
        self.plan('002', 'billing')
        for fid in ('001', '002'):
            self.assertEqual(self.run_cmd('set', fid, 'PLANNED')[0], 0)
        self.assertEqual(self.run_cmd('next', '--all')[1].split()[0], '001-auth-and-tenancy')
        self.assertIn('must be VERIFIED first', self.run_cmd('set', '002', 'IN_PROGRESS')[1])
        self.report('001', 'auth-and-tenancy', 'FAIL')
        self.assertIn('all ACs must be PASS or WAIVED', self.run_cmd('set', '001', 'VERIFIED')[1])
        self.report('001', 'auth-and-tenancy')
        self.assertEqual(self.run_cmd('set', '001', 'VERIFIED')[0], 0)
        self.assertTrue(self.run_cmd('next')[1].startswith('002-billing'))
        self.assertEqual(self.run_cmd('check')[0], 0)
        code, out = self.run_cmd('stale', 'D-001')
        self.assertIn('STALE: 001-auth-and-tenancy (review dependents: 002,003)', out)
        self.assertEqual(self.run_cmd('next')[1].split()[0], '001-auth-and-tenancy')

    def test_order_follows_dependencies(self):
        self.edit_catalog(lambda d: d['features'][0].update(depends_on=['003']))
        lines = self.run_cmd('order')[1].splitlines()
        self.assertEqual([l.split()[0] for l in lines], ['002-billing', '003-dashboard', '001-auth-and-tenancy'])


if __name__ == '__main__':
    unittest.main()

