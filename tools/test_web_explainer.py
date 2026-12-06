"""Unit and integration tests for the standalone emad-web-explainer skill."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL_DIR = ROOT / '.agents' / 'skills' / 'emad-web-explainer'
INIT_SCRIPT = SKILL_DIR / 'scripts' / 'init_website.py'
EXTRACT_SCRIPT = SKILL_DIR / 'scripts' / 'extract_assets.py'
VERIFY_SCRIPT = SKILL_DIR / 'scripts' / 'verify_website.py'
SAMPLE_HTML = SKILL_DIR / 'examples' / 'sample-interactive-page.html'


class TestEmadWebExplainer(unittest.TestCase):
    def test_auto_increment_numbering_and_verification(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            websites_root = Path(tmp) / 'websites'

            # 1. Create first idea -> 001-python-async
            res1 = subprocess.run(
                [sys.executable, str(INIT_SCRIPT), 'Python Async', '--mode', 'spa', '--root', str(websites_root), '--json'],
                capture_output=True,
                text=True,
                check=True,
            )
            data1 = json.loads(res1.stdout)
            p1 = Path(data1['project_dir'])
            self.assertEqual(p1.name, '001-python-async')
            self.assertTrue((p1 / 'assets').is_dir())
            self.assertTrue((p1 / 'css' / 'zapier-theme.css').is_file())
            self.assertTrue((p1 / 'js' / 'interactive-engine.js').is_file())

            # 2. Create second idea -> 002-odoo-18-orm
            res2 = subprocess.run(
                [sys.executable, str(INIT_SCRIPT), 'Odoo 18 ORM', '--mode', 'multipage', '--root', str(websites_root), '--json'],
                capture_output=True,
                text=True,
                check=True,
            )
            data2 = json.loads(res2.stdout)
            p2 = Path(data2['project_dir'])
            self.assertEqual(p2.name, '002-odoo-18-orm')
            self.assertTrue((p2 / 'pages').is_dir())

            # 3. Populate index.html from sample-interactive-page.html (adjusting relative paths to css/js)
            sample_content = SAMPLE_HTML.read_text(encoding='utf-8')
            sample_content = sample_content.replace('../templates/zapier-theme.css', 'css/zapier-theme.css')
            sample_content = sample_content.replace('../templates/interactive-engine.js', 'js/interactive-engine.js')
            (p1 / 'index.html').write_text(sample_content, encoding='utf-8')

            # 4. Run verify_website.py on 001-python-async
            ver = subprocess.run(
                [sys.executable, str(VERIFY_SCRIPT), str(p1), '--json'],
                capture_output=True,
                text=True,
                check=True,
            )
            vdata = json.loads(ver.stdout)
            self.assertTrue(vdata['ok'], vdata.get('problems'))

    def test_extract_assets_preserves_order(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            # Create two dummy PNG files
            img1 = tmp_path / 'arch.png'
            img2 = tmp_path / 'flow.png'
            img1.write_bytes(b'\x89PNG\r\n\x1a\n1111')
            img2.write_bytes(b'\x89PNG\r\n\x1a\n2222')

            doc_html = tmp_path / 'doc.html'
            doc_html.write_text(
                '<html><body>'
                '<h2>Section 1</h2><img src="arch.png" alt="System Architecture" />'
                '<h2>Section 2</h2><img src="flow.png" alt="Request Flow" />'
                '</body></html>',
                encoding='utf-8',
            )

            project_dir = tmp_path / '001-docs'
            project_dir.mkdir()
            res = subprocess.run(
                [sys.executable, str(EXTRACT_SCRIPT), str(doc_html), '--project-dir', str(project_dir)],
                capture_output=True,
                text=True,
                check=True,
            )
            out = json.loads(res.stdout)
            self.assertEqual(out['extracted_count'], 2)
            self.assertEqual(out['assets'][0]['order'], 1)
            self.assertIn('fig-001-system-architecture.png', out['assets'][0]['file'])
            self.assertEqual(out['assets'][1]['order'], 2)
            self.assertIn('fig-002-request-flow.png', out['assets'][1]['file'])
            self.assertTrue((project_dir / out['assets'][0]['file']).is_file())
            self.assertTrue((project_dir / out['assets'][1]['file']).is_file())


if __name__ == '__main__':
    unittest.main()
