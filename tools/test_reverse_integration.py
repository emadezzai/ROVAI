"""Unit and gate tests for tools/reverse_gate.py and validate_feature reverse checks."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
KIT_ROOT = TOOLS_DIR.parent
sys.path.insert(0, str(TOOLS_DIR))

import reverse_gate as RG
import validate_feature as VF


def write_valid_case(root: Path, auth_status: str = 'granted', tamper_artifact: bool = False) -> Path:
    case = root / 'work' / 'sample-case'
    (case / 'evidence').mkdir(parents=True)
    (case / 'artifacts').mkdir(parents=True)
    (case / 'report').mkdir(parents=True)

    artifact = case / 'artifacts' / 'sample.js'
    artifact.write_text('function sign(x){return x+"ok"}\n', encoding='utf-8')
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    if tamper_artifact:
        artifact.write_text('function sign(x){return x+"tampered"}\n', encoding='utf-8')

    (case / 'scope.md').write_text(
        '# Scope\n\n'
        '## in_scope\n'
        '- target_type: offline_sample\n'
        '- assets:\n'
        '  - artifacts/sample.js\n\n'
        '## out_of_scope\n'
        '- assets: []\n\n'
        '## auth\n'
        f'- status: {auth_status}\n\n'
        '## network_profile\n'
        '- mode: offline\n\n'
        '## signoff\n'
        f'- ready_for_act: {"true" if auth_status == "granted" else "false"}\n',
        encoding='utf-8',
    )
    (case / 'workitems.md').write_text(
        '# Work items\n\n'
        '| ID | Title | Type | Owner | Priority | Status | Evidence | Notes |\n'
        '|---|---|---|---|---|---|---|---|\n'
        '| WI-001 | Analyze JS sample | analysis | lead | P1 | done | E-001 | offline sample |\n',
        encoding='utf-8',
    )
    (case / 'timeline.md').write_text(
        '# Timeline\n\n'
        '## 2026-11-13T10:00:00Z | Static inspection\n'
        '- actor: lead\n'
        '- evidence_ids: E-001\n'
        '- notes: offline sample static check verified\n',
        encoding='utf-8',
    )
    (case / 'evidence' / 'E-001.md').write_text(
        '### E-001\n'
        '- severity: medium\n'
        '- status: validated\n'
        '- repro_command: sha256sum artifacts/sample.js\n'
        '- linked_workitem: WI-001\n'
        '- artifact_path: artifacts/sample.js\n'
        f'- content_hash: sha256:{digest}\n'
        '- notes: offline sample static check\n',
        encoding='utf-8',
    )
    (case / 'report' / 'summary.md').write_text(
        '# Report\n\n'
        '### F-001\n'
        '- severity: medium\n'
        '- status: validated\n'
        '- confidence: high\n'
        '- location: artifacts/sample.js:1\n'
        '- evidence_ids: E-001\n\n'
        '### P-001\n'
        '- path_type: callflow\n'
        '- evidence_ids: E-001\n',
        encoding='utf-8',
    )
    return case


class ReverseIntegrationTests(unittest.TestCase):
    def test_offline_scope_rejects_live_url_disguised_as_sample(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = write_valid_case(Path(tmp))
            scope = case / 'scope.md'
            scope.write_text(scope.read_text().replace('artifacts/sample.js', 'https://example.test/sample.js'))
            result = RG.verify_case(case, require_strict=True)
            self.assertEqual(result['status'], 'FAIL')
            self.assertTrue(any('offline scope requires' in issue for issue in result['issues']))

    def test_routing_and_emad_stage_mapping(self):
        apk = RG.match_route('decompile android apk and check smali root detection')
        self.assertEqual(apk['primary_route'], 'R1')
        self.assertEqual(apk['emad_stage'], 'emad-03-action')

        rebuild = RG.match_route('rebuild and deconstruct this electron app architecture and webpack bundle')
        self.assertEqual(rebuild['emad_stage'], 'emad-01-design')

        for prompt in (
            'I want a feature that exists in another program',
            'Add a calendar feature like the one in another app',
            'Design the same scheduling feature as Acme App',
            'replicate the export workflow from another desktop app',
            'port a feature from another software tool into our app',
            'feature parity with an existing reference app',
        ):
            routed = RG.match_route(prompt)
            self.assertEqual(routed['emad_stage'], 'emad-01-design', f'{prompt} -> {routed}')

        self.assertEqual(RG.match_route('Fix the checkout bug in our app')['emad_stage'], 'emad-03-action')

        audit = RG.match_route('semgrep code-audit src/api.py hardcoded credential review')
        self.assertEqual(audit['emad_stage'], 'emad-03-action')

        binja = RG.match_route('inspect hlil in binary ninja for firmware handler')
        self.assertEqual(binja['primary_route'], 'R45')

    def test_verify_case_rejects_pending_auth_and_force_bypass(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            case = write_valid_case(root, auth_status='pending')
            res = RG.verify_case(case, require_strict=True)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('auth.status' in err for err in res['issues']))

            bash_bin = shutil.which('bash')
            guard = KIT_ROOT / 'vendor' / 'reverse-skill' / 'skills' / 'scripts' / 'case-guard.sh'
            if bash_bin and guard.is_file():
                proc = subprocess.run([bash_bin, str(guard), '--case-root', str(case), '--force'], capture_output=True, text=True)
                self.assertNotEqual(proc.returncode, 0)

    def test_verify_case_rejects_tampered_sha256_and_passes_valid_case(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad = write_valid_case(root, auth_status='granted', tamper_artifact=True)
            res_bad = RG.verify_case(bad, require_strict=True)
            self.assertEqual(res_bad['status'], 'FAIL')
            self.assertTrue(any('hash_mismatch' in err for err in res_bad['issues']))

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            good = write_valid_case(root, auth_status='granted', tamper_artifact=False)
            res_good = RG.verify_case(good, require_strict=True)
            self.assertEqual(res_good['status'], 'PASS', res_good['issues'])

    def test_strict_rejects_evidence_without_sha256(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = write_valid_case(Path(tmp))
            ev = case / 'evidence' / 'E-001.md'
            lines = ['- content_hash: n/a' if 'content_hash' in l else l for l in ev.read_text().splitlines()]
            ev.write_text('\n'.join(lines) + '\n', encoding='utf-8')
            res = RG.verify_case(case, require_strict=True)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('SHA-256' in e for e in res['issues']))

    def test_detect_tools_identifies_project_artifacts(self):
        with tempfile.TemporaryDirectory() as tmp:
            proj = Path(tmp)
            (proj / 'package.json').write_text('{"name":"demo"}\n', encoding='utf-8')
            (proj / 'app.apk').write_bytes(b'PK\x03\x04demo')
            det = RG.detect_tools(proj)
            self.assertIn('jadx', det['recommended'])
            self.assertIn('jshookmcp', det['recommended'])

    def test_validate_feature_checks_referenced_reverse_case(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'vendor' / 'reverse-skill').mkdir(parents=True)
            feat = root / 'emad-project' / '001-demo'
            feat.mkdir(parents=True)

            bad_case = write_valid_case(root, auth_status='granted', tamper_artifact=True)
            problems = VF.check_reverse_cases(feat, f'Linked package: work/{bad_case.name}')
            self.assertTrue(problems)
            self.assertTrue(any('hash_mismatch' in p for p in problems))

    def test_external_reference_requires_same_case_through_handoff(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            feat = root / 'emad-project' / '001-demo'
            feat.mkdir(parents=True)
            (feat / '001-demo-design.md').write_text('Add a feature from another app.\n- Reverse required: YES\nwork/sample-case\n')
            (feat / '02-architecture.md').write_text('work/sample-case\n')
            problems = VF.check_reverse_cases(feat, 'No reverse case in report')
            self.assertTrue(any('report has no work/<case>' in p for p in problems), problems)
            (root / 'vendor' / 'reverse-skill').mkdir(parents=True)
            write_valid_case(root)
            problems = VF.check_reverse_cases(feat, 'work/sample-case')
            self.assertEqual(problems, [], problems)

    def test_live_case_requires_external_target_bound_approval(self):
        with tempfile.TemporaryDirectory() as project, tempfile.TemporaryDirectory() as approval_dir:
            case = write_valid_case(Path(project))
            scope = case / 'scope.md'
            scope.write_text(scope.read_text().replace('mode: offline', 'mode: authorized_target_only'))
            self.assertTrue(RG.live_approval_issues(case, scope.read_text()))
            self.assertTrue(any('EMAD_REVERSE_APPROVAL_FILE' in p for p in RG.verify_case(case, require_strict=True)['issues']))
            approval = Path(approval_dir) / 'approval.json'
            approval.write_text(json.dumps({'status': 'granted', 'assets': ['wrong'], 'approved_by': 'user', 'approved_at': '2026-11-14'}))
            old = os.environ.get('EMAD_REVERSE_APPROVAL_FILE')
            os.environ['EMAD_REVERSE_APPROVAL_FILE'] = str(approval)
            try:
                self.assertTrue(RG.live_approval_issues(case, scope.read_text()))
                approval.write_text(json.dumps({'status': 'granted', 'assets': ['artifacts/sample.js'], 'approved_by': 'user', 'approved_at': '2026-11-14'}))
                self.assertEqual(RG.live_approval_issues(case, scope.read_text()), [])
            finally:
                if old is None:
                    os.environ.pop('EMAD_REVERSE_APPROVAL_FILE', None)
                else:
                    os.environ['EMAD_REVERSE_APPROVAL_FILE'] = old


if __name__ == '__main__':
    unittest.main()
