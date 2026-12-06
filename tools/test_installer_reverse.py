"""Regression checks for the installer's reverse skill contract."""

import subprocess
import unittest
from pathlib import Path


INSTALLER = Path(__file__).resolve().parents[1] / 'install.sh'


class InstallerReverseTests(unittest.TestCase):
    def test_shell_syntax(self):
        subprocess.run(['bash', '-n', str(INSTALLER)], check=True)

    def test_reverse_is_unconditional_and_tools_default_on(self):
        script = INSTALLER.read_text(encoding='utf-8')
        self.assertIn('INSTALL_REVERSE_TOOLS=1', script)
        self.assertNotIn('INSTALL_REVERSE=', script)
        self.assertNotIn('if [ "$skill_name" = "emad-reverse" ]', script)
        self.assertNotIn('if [ "$vname" = "reverse-skill" ]', script)
        self.assertIn('bash vendor/reverse-skill/skills/scripts/bootstrap-reverse.sh $MISSING_CAPS "--mcp-host=$MCP_HOST"', script)
        self.assertNotIn('rm -rf tools/*', script)
        self.assertNotIn('rm -rf vendor/*', script)
        self.assertIn('SWAPPED_ITEMS=', script)

    def test_ref_must_be_full_commit_sha(self):
        result = subprocess.run(['bash', str(INSTALLER), '--ref=main'], capture_output=True, text=True, timeout=5)
        self.assertEqual(result.returncode, 2)
        self.assertIn('full 40-character Git commit SHA', result.stderr)

    def test_legacy_reverse_opt_out_rejected_before_fetch(self):
        result = subprocess.run(
            ['bash', str(INSTALLER), '--without-reverse'],
            capture_output=True,
            text=True,
            timeout=5,
        )
        self.assertEqual(result.returncode, 2)
        self.assertIn('Reverse skills are required', result.stderr)
        self.assertNotIn('Fetching kit files', result.stdout)


if __name__ == '__main__':
    unittest.main()
