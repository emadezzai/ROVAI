"""Unit and gate tests for tools/visual_e2e_gate.py and validate_feature UI enforcement."""
import sys
import json
import struct
import tempfile
import unittest
import zlib
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS_DIR))

import evidence as EV
import validate_feature as VF
import visual_e2e_gate as VG


def seal(d: Path) -> None:
    """Record every file in d as tool-produced evidence (fixtures stand in for tools/evidence.py runs)."""
    EV.record(d, {'kind': 'attach', 'sources': ['fixture']}, [p.name for p in d.iterdir() if p.is_file() and p.name != 'manifest.json'])

def png(width: int, height: int) -> bytes:
    def chunk(kind, payload):
        return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload))
    pixels = b''.join(b'\x00' + b'\xff\xff\xff' * width for _ in range(height))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(pixels)) + chunk(b'IEND', b'')


PLAYWRIGHT_REPORT = {
    'config': {'projects': [{'name': 'chromium'}]},
    'suites': [{'specs': [{'tests': [{'status': 'expected', 'results': [{'status': 'passed'}]}]}]}],
}


def write_ui_feature(
    root: Path,
    include_screenshot: bool = True,
    valid_png: bool = True,
    include_log: bool = True,
    include_visual_loop: bool = True,
    max_pass: int = 2,
) -> Path:
    proj = root / 'emad-project'
    feat = proj / '001-ui-dashboard'
    vdir = feat / 'verification' / '01-dashboard-e2e'
    vdir.mkdir(parents=True)

    (proj / 'PROJECT.md').write_text(
        '# Project\n\n## Surface\n- Stack: nextjs-react Web UI\n',
        encoding='utf-8',
    )
    (feat / '001-ui-dashboard-design.md').write_text(
        '# Design\n\nAC-001: User can submit dashboard form and see saved item after reload\n',
        encoding='utf-8',
    )
    (feat / '02-verification-plan.md').write_text(
        '# Verification Plan\n\n'
        '| AC | Risk | Required | Method | Driver | Target |\n|---|---|---|---|---|---|\n'
        '| AC-001 | R2 | V3 | Real browser E2E + visual loop | emad-live-testing | verification/01-dashboard-e2e/ |\n',
        encoding='utf-8',
    )

    ev_parts = []
    if include_log:
        (vdir / 'run.log').write_text('E2E browser flow passed: item persisted after reload\n', encoding='utf-8')
        ev_parts.append('verification/01-dashboard-e2e/run.log')
    if include_screenshot:
        (vdir / 'screenshot.png').write_bytes(png(128, 128) if valid_png else b'not-a-real-png')
        ev_parts.append('verification/01-dashboard-e2e/screenshot.png')
    (vdir / 'playwright-report.json').write_text(json.dumps(PLAYWRIGHT_REPORT), encoding='utf-8')
    ev_parts.append('verification/01-dashboard-e2e/playwright-report.json')
    seal(vdir)
    (root / 'tests' / 'e2e').mkdir(parents=True, exist_ok=True)
    (root / 'tests' / 'e2e' / 'dashboard.spec.ts').write_text("test('dashboard', async () => {})\n")

    visual_section = ''
    if include_visual_loop:
        rows = '| Pass 1 | 1280x800, 390x844 | Alignment issue on submit button | Fixed padding | FIXED |\n'
        if max_pass == 2:
            rows += '| Pass 2 | 1280x800, 390x844 | None | None | PASS |\n'
        elif max_pass >= 3:
            rows += '| Pass 3 | 1280x800 | Extra loop | None | PASS |\n'
        visual_section = (
            '\n## Visual Loop Feedback\n\n'
            '| Pass | Viewports / States | Defects Found | Fix Applied | Verdict |\n'
            '|---|---|---|---|---|\n'
            + rows
        )

    (feat / '03-verification-report.md').write_text(
        '# Verification Report\n\n'
        '| AC | Required | Achieved | Status | Evidence |\n|---|---|---|---|---|\n'
        f"| AC-001 | V3 | V3 | PASS | {'; '.join(ev_parts) or 'N/A'} |\n"
        + visual_section
        + '\n## Tests Added or Updated\n\n| AC | Type | Test file | Action |\n|---|---|---|---|\n| AC-001 | e2e | tests/e2e/dashboard.spec.ts | created |\n',
        encoding='utf-8',
    )
    return feat


class VisualE2EGateTests(unittest.TestCase):
    def test_valid_ui_feature_passes_gate_and_validate_feature(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp))
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'PASS', res['issues'])
            self.assertEqual(VF.main([__file__, str(feat)]), 0)

    def test_rejects_missing_or_fake_screenshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp), include_screenshot=False)
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('screenshot' in i for i in res['issues']))

        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp), include_screenshot=True, valid_png=False)
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('magic bytes' in i or 'small' in i for i in res['issues']))

    def test_rejects_missing_e2e_log_and_missing_visual_loop_section(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp), include_log=False, include_visual_loop=False)
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('E2E execution log' in i for i in res['issues']))
            self.assertTrue(any('Visual Loop Feedback' in i for i in res['issues']))
            self.assertEqual(VF.main([__file__, str(feat)]), 1)

    def test_rejects_unbounded_visual_loop_pass_3(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp), max_pass=3)
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('2-pass' in i for i in res['issues']))

    def test_rejects_fake_browser_report_and_tiny_screenshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp))
            vdir = feat / 'verification' / '01-dashboard-e2e'
            (vdir / 'playwright-report.json').write_text('{"passed": true}', encoding='utf-8')
            (vdir / 'screenshot.png').write_bytes(png(1, 1))
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertTrue(any('Playwright JSON' in i for i in res['issues']))
            self.assertTrue(any('dimensions' in i for i in res['issues']))

    def test_generic_v3_row_cannot_bypass_ui_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp))
            (feat / '03-verification-report.md').write_text(
                '# Verification Report\n\n'
                '| AC | Required | Achieved | Status | Evidence |\n|---|---|---|---|---|\n'
                '| AC-002 | V3 | V3 | PASS | verification/generic.txt |\n'
                '| AC-001 | V3 | V2 | PASS | N/A |\n'
                '\n## Visual Loop Feedback\n\nPass 1: PASS\n', encoding='utf-8')
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'FAIL')
            self.assertEqual(res['e2e_ac_count'], 0)

    def test_ui_detection_uses_design_surface_not_only_plan_keywords(self):
        with tempfile.TemporaryDirectory() as tmp:
            feat = write_ui_feature(Path(tmp))
            (feat / '02-verification-plan.md').write_text(
                '| AC | Risk | Required | Method | Driver |\n|---|---|---|---|---|\n'
                '| AC-001 | R2 | V3 | Functional check | custom |\n', encoding='utf-8')
            (feat / '03-verification-report.md').write_text(
                '| AC | Required | Achieved | Status | Evidence |\n|---|---|---|---|---|\n'
                '| AC-001 | V3 | V3 | PASS | N/A |\n', encoding='utf-8')
            (feat / '001-ui-dashboard-design.md').write_text('Dashboard accepts a new item.\n', encoding='utf-8')
            (feat.parent / 'PROJECT.md').write_text('## Surface\n- Stack: Python service\n', encoding='utf-8')
            self.assertTrue(VG.is_ui_feature(feat))
            self.assertEqual(VG.verify_feature(feat)['status'], 'FAIL')

    def test_skips_non_ui_backend_feature_unless_forced(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            proj = root / 'emad-project'
            feat = proj / '001-cli-tool'
            (feat / 'verification' / '01-cli').mkdir(parents=True)
            (feat / 'verification' / '01-cli' / 'run.log').write_text('CLI ok\n', encoding='utf-8')
            seal(feat / 'verification' / '01-cli')
            (root / 'tests').mkdir()
            (root / 'tests' / 'test_cli.py').write_text('def test_cli():\n    assert True\n')
            (proj / 'PROJECT.md').write_text('# Project\n\n## Surface\n- Stack: Python CLI\n', encoding='utf-8')
            (feat / '001-cli-tool-design.md').write_text('AC-001: CLI prints version\n', encoding='utf-8')
            (feat / '02-verification-plan.md').write_text(
                '| AC | Risk | Required | Method | Driver |\n|---|---|---|---|---|\n'
                '| AC-001 | R1 | V2 | Unit test | unittest |\n',
                encoding='utf-8',
            )
            (feat / '03-verification-report.md').write_text(
                '| AC | Required | Achieved | Status | Evidence |\n|---|---|---|---|---|\n'
                '| AC-001 | V2 | V2 | PASS | verification/01-cli/run.log |\n'
                '\n## Tests Added or Updated\n\n| AC | Type | Test file | Action |\n|---|---|---|---|\n| AC-001 | unit | tests/test_cli.py | created |\n',
                encoding='utf-8',
            )
            res = VG.verify_feature(feat)
            self.assertEqual(res['status'], 'SKIP')
            self.assertEqual(VF.main([__file__, str(feat)]), 0)
            self.assertEqual(VF.main([__file__, str(feat), '--require-visual-loop']), 1)


if __name__ == '__main__':
    unittest.main()

