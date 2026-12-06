"""Tests for the trust layer: project_scan, security_gate, evidence, memory, emad front door, reverse routing."""
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))

import emad  # noqa: E402
import evidence  # noqa: E402
import memory  # noqa: E402
import project_scan  # noqa: E402
import reverse_gate  # noqa: E402
import security_gate  # noqa: E402
import validate_feature  # noqa: E402

# Built by concatenation so this file never contains a literal secret.
FAKE_AWS = 'AKIA' + 'Q' * 16
FAKE_STRIPE = 'sk_' + 'live_' + 'a1B2c3D4e5F6g7H8i9J0k1L2'


def quiet(fn, *a, **k):
    with redirect_stdout(io.StringIO()) as buf:
        rc = fn(*a, **k)
    return rc, buf.getvalue()


def git(root, *args):
    subprocess.run(['git', *args], cwd=root, check=True, capture_output=True,
                   env={**os.environ, 'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't', 'GIT_COMMITTER_EMAIL': 't@t'})


def write(root: Path, rel: str, text: str) -> Path:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')
    return p


def nextjs_supabase_app(root: Path) -> None:
    write(root, 'package.json', json.dumps({'dependencies': {'next': '15.0.0', 'react': '19.0.0', '@supabase/supabase-js': '2.45.0', 'stripe': '16.0.0'},
                                            'devDependencies': {'@playwright/test': '1.48.0', 'typescript': '5.6.0'}}))
    write(root, 'next.config.mjs', 'export default {}\n')
    write(root, 'tsconfig.json', '{}')
    write(root, 'supabase/config.toml', 'project_id = "x"\n')
    write(root, 'supabase/migrations/001_init.sql',
          'create table public.profiles (id uuid primary key);\nalter table public.profiles enable row level security;\n'
          'create table public.orders (id uuid primary key, user_id uuid);\n'
          'create policy "anyone writes" on public.orders for insert with check (true);\n'
          'create policy "public read" on public.profiles for select using (true);\n')
    write(root, 'nginx/nginx.conf', 'server {\n  listen 443 ssl;\n  ssl_protocols TLSv1 TLSv1.2;\n}\n')
    write(root, 'app/page.tsx', "'use client'\nconst k = process.env.SUPABASE_SERVICE_ROLE_KEY\nconst u = process.env.NEXT_PUBLIC_SUPABASE_URL\n")
    write(root, '.env.example', 'NEXT_PUBLIC_SUPABASE_URL=\n')


class ProjectScanTests(unittest.TestCase):
    def test_detects_components_surfaces_and_missing_items(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nextjs_supabase_app(root)
            data = project_scan.scan(root)
            ids = {c['id'] for c in data['components']}
            self.assertTrue({'nextjs', 'react', 'supabase', 'nginx', 'stripe', 'playwright', 'typescript'} <= ids, ids)
            self.assertTrue(data['ui_surface'])
            self.assertIn('web-ui', data['surfaces'])
            self.assertIn('supabase', data['stack_profiles'])
            health = {r['id']: r['status'] for r in data['health']}
            self.assertEqual(health['supabase-rls'], 'FAIL')
            self.assertEqual(health['tests'], 'FAIL')
            self.assertEqual(health['backups'], 'UNKNOWN')
            self.assertIn('SUPABASE_SERVICE_ROLE_KEY', data['env']['used_not_declared'])
            self.assertIn('Data:', data['diagram'])
            md = project_scan.render_health(data, 'demo')
            self.assertIn('## Readiness scorecard', md)

    def test_scan_is_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nextjs_supabase_app(root)
            a, b = project_scan.scan(root), project_scan.scan(root)
            self.assertEqual(a, b)


class SecurityGateTests(unittest.TestCase):
    def test_blocks_secrets_rls_service_role_and_weak_tls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nextjs_supabase_app(root)
            write(root, 'lib/aws.ts', f"const key = '{FAKE_AWS}'\n")
            write(root, 'lib/pay.ts', f"const stripe = '{FAKE_STRIPE}'\n")
            rep = security_gate.run_gate(root, external=False)
            rules = {f['rule'] for f in rep['findings']}
            self.assertEqual(rep['status'], 'FAIL')
            for r in ('aws-access-key', 'stripe-live-key', 'supabase-rls-missing', 'supabase-policy-true',
                      'service-role-in-client', 'nginx-weak-tls'):
                self.assertIn(r, rules)
            public_read = [f for f in rep['findings'] if f['rule'] == 'supabase-policy-true' and 'SELECT' in f['title']]
            self.assertEqual(public_read[0]['severity'], 'medium')
            self.assertNotIn(FAKE_AWS, json.dumps(rep))  # values are redacted

    def test_placeholders_pass_and_allowlist_is_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, 'config.py', 'password = "changeme-please"\napi_key = os.environ["API_KEY"]\n')
            write(root, 'tests/fixtures.py', f"KEY = '{FAKE_AWS}'\n")
            write(root, '.emad-security-allow', 'tests/*:aws-access-key  # fake key used by parser tests\n')
            rep = security_gate.run_gate(root, external=False)
            self.assertEqual(rep['status'], 'PASS', rep['findings'])
            self.assertTrue(any(f['allowed'] for f in rep['findings']))

    def test_service_role_jwt_detected(self):
        import base64
        payload = base64.urlsafe_b64encode(json.dumps({'role': 'service_role', 'iss': 'supabase'}).encode()).decode().rstrip('=')
        header = base64.urlsafe_b64encode(json.dumps({'alg': 'HS256'}).encode()).decode().rstrip('=')
        token = header + '.' + payload + '.' + 'x' * 20  # built at runtime: no key-shaped literal in the repo
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, 'server.js', f"const k = '{token}'\n")
            rep = security_gate.run_gate(root, external=False)
            self.assertIn('supabase-service-role-jwt', {f['rule'] for f in rep['findings']})


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        git(self.root, 'init', '-q')
        write(self.root, 'app.txt', 'v1\n')
        git(self.root, 'add', '.')
        git(self.root, 'commit', '-qm', 'init')
        self.feat = self.root / 'emad-project' / '001-x'
        self.d = self.feat / 'verification' / '01-ac01'
        self.cwd = os.getcwd()
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def test_run_records_hashes_and_detects_tampering(self):
        rc, _ = quiet(evidence.cmd_run, self.d, ['echo hello'])
        self.assertEqual(rc, 0)
        self.assertEqual(evidence.verify_feature(self.feat, fresh=True), [])
        self.assertIsNone(evidence.file_in_manifest(self.feat, 'verification/01-ac01/run.log'))
        with (self.d / 'run.log').open('a') as fh:
            fh.write('PASS (forged)\n')
        self.assertTrue(any('hand-edited' in i for i in evidence.verify_feature(self.feat)))
        write(self.d, 'extra.log', 'written by hand\n')
        self.assertIn('hand-written', evidence.file_in_manifest(self.feat, 'verification/01-ac01/extra.log'))

    def test_failing_command_is_recorded_as_failure(self):
        rc, _ = quiet(evidence.cmd_run, self.d, ['exit 3; echo'])
        self.assertEqual(rc, 3)
        m = json.loads((self.d / 'manifest.json').read_text())
        self.assertEqual(m['entries'][-1]['exit'], 3)

    def test_stale_after_source_change_survives_commit(self):
        quiet(evidence.cmd_run, self.d, ['echo ok'])
        git(self.root, 'add', '.')
        git(self.root, 'commit', '-qm', 'evidence')
        self.assertEqual(evidence.verify_feature(self.feat, fresh=True), [])  # commit alone does not stale
        write(self.root, 'app.txt', 'v2\n')
        self.assertTrue(any('STALE' in i for i in evidence.verify_feature(self.feat, fresh=True)))

    def test_snapshot_proves_record_change_and_negative_path(self):
        quiet(evidence.cmd_snapshot, self.d, 'before', ['cat app.txt'])
        write(self.root, 'app.txt', 'v2\n')
        rc, out = quiet(evidence.cmd_snapshot, self.d, 'after', ['cat app.txt'])
        self.assertEqual(rc, 0, out)
        proof = json.loads((self.d / 'db-proof.json').read_text())
        self.assertEqual((proof['verdict'], proof['changed']), ('PASS', True))
        d2 = self.feat / 'verification' / '02-denied'
        quiet(evidence.cmd_snapshot, d2, 'before', ['cat app.txt'])
        write(self.root, 'app.txt', 'v3\n')  # the "forbidden" write happened anyway
        rc, _ = quiet(evidence.cmd_snapshot, d2, 'after', ['cat app.txt'], 'unchanged')
        self.assertEqual(rc, 1)
        self.assertTrue(any('db-proof' in i for i in evidence.verify_dir(d2)))

    def test_owner_proof_draft_must_be_completed(self):
        quiet(evidence.cmd_run, self.d, ['echo ok'])
        quiet(evidence.cmd_owner_proof, self.feat)
        issues = evidence.check_owner_proof(self.feat)
        self.assertTrue(any('placeholder' in i for i in issues))
        self.assertTrue(any('READY' in i for i in issues))


class MemoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        write(self.root, 'emad-project/CONSTITUTION.md', '# C\n\nStatus: RATIFIED\n')
        self.cwd = os.getcwd()
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def test_repeat_error_is_counted_recalled_and_promoted(self):
        err1 = 'Error: relation "orders" does not exist at /app/src/db.ts:42:7'
        err2 = 'Error: relation "orders" does not exist at /srv/other/db.ts:99:1'
        quiet(memory.main, ['add', '--type', 'lesson', '--title', 'Missing orders table in tests',
                            '--body', 'Run supabase db reset before tests', '--error', err1])
        self.assertEqual(memory.error_fingerprint(err1), memory.error_fingerprint(err2))
        _, out = quiet(memory.main, ['add', '--type', 'lesson', '--title', 'orders missing again', '--error', err2])
        self.assertIn('PROMOTE REQUIRED', out)
        self.assertEqual(len(memory.entries(self.root)), 1)
        _, out = quiet(memory.main, ['recall', err2])
        self.assertIn('EXACT ERROR MATCH', out)
        name = memory.entries(self.root)[0]['name']
        quiet(memory.main, ['promote', name, '--rule', 'Run supabase db reset before the test suite'])
        self.assertIn('- L-01: Run supabase db reset', (self.root / 'emad-project/CONSTITUTION.md').read_text())
        self.assertIn('[promoted]', (self.root / 'emad-project/memory/MEMORY.md').read_text())

    def test_check_flags_stale_paths(self):
        quiet(memory.main, ['add', '--type', 'gotcha', '--title', 'Enum mismatch', '--paths', 'src/gone.ts'])
        errors, notes = memory.check(self.root)
        self.assertEqual(errors, [])
        self.assertTrue(any('STALE' in n for n in notes))


class FrontDoorTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        git(self.root, 'init', '-q')
        self.cwd = os.getcwd()
        os.chdir(self.root)

    def tearDown(self):
        os.chdir(self.cwd)
        self.tmp.cleanup()

    def build_foundation(self):
        p = self.root / 'emad-project'
        write(self.root, 'emad-project/CONSTITUTION.md', '# C\n\nStatus: RATIFIED\n')
        project = (TOOLS.parent / '.agents/skills/emad-setup/references/project-template.md').read_text()
        body = project.split('```markdown\n', 1)[1].split('\n```', 1)[0]
        body = body.replace('Default environment: development | staging | production', 'Default environment: development')
        body = body.replace('- Verification skill: emad-verify-<app> | none', '- Verification skill: emad-verify-demo')
        write(self.root, 'emad-project/PROJECT.md', body)
        write(self.root, '.agents/skills/emad-verify-demo/SKILL.md', '# verify\n')
        write(self.root, 'emad-project/devloop.json', json.dumps({'kind': 'web', 'command': 'npm run dev'}))
        for f in ('CODEBASE-MAP.md', 'INDEX.md', 'ARCHITECTURE-HEALTH.md', 'TEST-MAP.md'):
            write(self.root, f'emad-project/{f}', '# x\n')
        write(self.root, 'emad-project/STACK.json', json.dumps({'ui_surface': True, 'surfaces': ['web-ui'], 'components': [{'id': 'postgres', 'category': 'data'}]}))
        quiet(memory.main, ['check', '--init'])
        return p

    def test_status_blocks_without_foundation_and_passes_with_it(self):
        rc, out = quiet(emad.cmd_status, self.root)
        self.assertEqual(rc, 1)
        self.assertIn('CONSTITUTION.md', out)
        self.build_foundation()
        rc, out = quiet(emad.cmd_status, self.root)
        self.assertEqual(rc, 0, out)

    def test_enter_plan_and_action_enforce_stage_order(self):
        self.build_foundation()
        rc, out = quiet(emad.cmd_enter, self.root, 'plan', '001-demo')
        self.assertEqual(rc, 1)
        quiet(__import__('new_feature').main, ['--fix', 'login-crash'])
        feat = self.root / 'emad-project' / '001-login-crash'
        rc, out = quiet(emad.cmd_enter, self.root, 'plan', feat.name)
        self.assertIn('not Status: CONFIRMED', out)
        rc, out = quiet(emad.cmd_enter, self.root, 'action', feat.name)
        self.assertEqual(rc, 1)
        self.assertIn('UI impact', out)  # UI project: plan must declare UI impact explicitly

    def test_plan_requires_record_proof_for_data_writes(self):
        self.build_foundation()
        feat = self.root / 'emad-project' / '001-orders'
        write(feat, '001-orders-design.md', 'Status: CONFIRMED\n\nAC-01: Given a cart When the user submits Then the order is saved\n')
        write(feat, '02-verification-plan.md', '- UI impact: YES\n\n| AC | Risk | Required | Method | Driver | Evidence |\n|---|---|---|---|---|---|\n'
                                               '| AC-01 | R2 | V3 | Drive checkout | emad-live-testing | verification/01-ac01/run.log |\n')
        problems, _ = validate_feature.check_plan(feat)
        self.assertTrue(any('record proof' in p for p in problems), problems)
        write(feat, '02-verification-plan.md', '- UI impact: YES\n\n| AC | Risk | Required | Method | Driver | Evidence |\n|---|---|---|---|---|---|\n'
                                               '| AC-01 | R2 | V3 | Drive checkout | emad-live-testing | verification/01-ac01/run.log; verification/01-ac01/db-proof.json |\n')
        self.assertEqual(validate_feature.check_plan(feat)[0], [])

    def test_explicit_declarations_beat_keyword_heuristics(self):
        import visual_e2e_gate
        feat = self.root / 'emad-project' / '001-cli'
        write(feat, '001-cli-design.md', '- Reverse required: NO\n\nUsers mention a feature from another app; the screen shows UI text.\nAC-01: x\n')
        write(feat, '02-verification-plan.md', '- UI impact: NO — command-line only, no screen exists\n\n| AC | Risk | Required | Method | Driver | Evidence |\n|---|---|---|---|---|---|\n| AC-01 | R1 | V2 | unit | unittest | verification/01/run.log |\n')
        self.assertFalse(visual_e2e_gate.is_ui_feature(feat))
        self.assertEqual(validate_feature.check_reverse_cases(feat, ''), [])
        write(feat, '02-verification-plan.md', '- UI impact: NO — cli\n\n| AC | Risk | Required | Method | Driver | Evidence |\n|---|---|---|---|---|---|\n| AC-01 | R2 | V3 | browser | emad-live-testing | verification/01/run.log |\n')
        self.assertTrue(visual_e2e_gate.is_ui_feature(feat))  # a UI driver in the plan still wins over a NO
        write(feat, '001-cli-design.md', '- Reverse required: YES\nAC-01: x\n')
        self.assertTrue(validate_feature.check_reverse_cases(feat, ''))

    def test_route_handles_reverse_video_fix_and_arabic(self):
        self.build_foundation()
        cases = {
            'I want the kanban board like in Trello': ('emad-01-design', True),
            'عايز نفس الخاصية اللي في Notion': ('emad-01-design', True),
            'the checkout page is broken after login': ('emad-03-action', False),
            'watch https://www.loom.com/share/abc and fix it': ('emad-watch', False),
            'add a settings page': ('emad-01-design', False),
        }
        for hint, (stage, rev) in cases.items():
            _, out = quiet(emad.cmd_route, self.root, hint)
            data = json.loads(out)
            self.assertEqual((data['stage'], data['reverse_required']), (stage, rev), hint)
        _, out = quiet(emad.cmd_route, self.root, 'fix the typo in README.md')
        data = json.loads(out)
        self.assertEqual(data['stage'], 'emad-03-action')
        self.assertTrue(data['micro_track'])
        self.assertEqual(data['mode'], 'micro')
        self.assertFalse(data['fix_track'])
        _, out = quiet(emad.cmd_route, self.root, 'fix the typo in the auth flow')
        data = json.loads(out)
        self.assertEqual(data['stage'], 'emad-03-action')
        self.assertFalse(data['micro_track'])

    def test_reference_detection_avoids_false_positives(self):
        for hint in ('Settings has wrong title', 'Dashboard uses too much memory', 'User like button broken'):
            self.assertIsNone(reverse_gate.external_reference(hint), hint)
        for hint in ('Shopify has a great checkout', 'Linear-style shortcuts', 'same as Notion'):
            self.assertIsNotNone(reverse_gate.external_reference(hint), hint)

    def test_hook_install_preserves_existing_hook(self):
        hook = emad.hook_path(self.root)
        hook.parent.mkdir(parents=True, exist_ok=True)
        hook.write_text('#!/bin/sh\necho mine\n')
        rc, _ = quiet(emad.cmd_hooks_install, self.root)
        self.assertEqual(rc, 0)
        self.assertIn(emad.HOOK_MARK, hook.read_text())
        self.assertIn('echo mine', hook.with_name('pre-push.local').read_text())
        self.assertIn('pre-push.local', hook.read_text())


if __name__ == '__main__':
    unittest.main()
