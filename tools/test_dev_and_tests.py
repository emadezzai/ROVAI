"""Tests for test_map, devloop, cdp, agents_setup and the tests-table validator rule."""
import base64
import hashlib
import io
import json
import os
import random
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import unittest
import zlib
from contextlib import redirect_stdout
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOLS))

import agents_setup  # noqa: E402
import cdp  # noqa: E402
import devloop  # noqa: E402
import evidence  # noqa: E402
import test_map  # noqa: E402
import validate_feature  # noqa: E402


def quiet(fn, *a, **k):
    with redirect_stdout(io.StringIO()) as buf:
        rc = fn(*a, **k)
    return rc, buf.getvalue()


def write(root: Path, rel: str, text: str) -> Path:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding='utf-8')
    return p


def noisy_png(w=64, h=64) -> bytes:
    rnd = random.Random(7)
    raw = b''.join(b'\x00' + bytes(rnd.randrange(256) for _ in range(w * 3)) for _ in range(h))
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


def mixed_project(root: Path) -> None:
    write(root, 'package.json', json.dumps({'scripts': {'test': 'vitest run --config config/vitest.config.ts',
                                                        'test:e2e': 'npx playwright test --config tests/playwright.config.ts --project=electron-headless'},
                                            'devDependencies': {'vitest': '1', '@playwright/test': '1'}}))
    write(root, 'tests/playwright.config.ts', "export default { projects: [{ name: 'electron-headless' }, { name: 'electron-headful' }] }\n")
    write(root, 'src/orders/total.ts', 'export const total = (a: number[]) => a.reduce((x, y) => x + y, 0)\n')
    write(root, 'src/orders/total.test.ts', "import { describe, it, expect } from 'vitest'\nimport { total } from './total'\n" + "it('sums', () => expect(total([1, 2])).toBe(3))\n" * 20)
    write(root, 'src/orders/tax.ts', 'export const tax = (n: number) => n * 0.14\n')
    write(root, 'src/ui/Cart.tsx', 'export function Cart() { return null }\n')
    write(root, 'src/ui/Button.test.tsx', "import { render } from '@testing-library/react'\nimport { it } from 'vitest'\n" + "it('renders', () => render(null))\n" * 20)
    write(root, 'tests/e2e/checkout.spec.ts', "import { test, _electron } from '@playwright/test'\n" + "test('checkout', async () => {})\n" * 20)
    write(root, 'addons/sale_x/__manifest__.py', "{'name': 'Sale X'}\n")
    write(root, 'addons/sale_x/models/order.py', 'from odoo import models\nclass SaleOrder(models.Model):\n    _inherit = "sale.order"\n')
    write(root, 'addons/sale_x/controllers/api.py', 'from odoo import http\n')
    write(root, 'addons/sale_x/controllers/portal.py', 'from odoo import http\n')
    write(root, 'addons/sale_x/tests/__init__.py', 'from . import test_order, test_api, test_tour\n')
    write(root, 'addons/sale_x/tests/test_order.py', 'from odoo.tests import TransactionCase\nclass T(TransactionCase):\n    def test_a(self):\n        pass\n' * 5)
    write(root, 'addons/sale_x/tests/test_api.py', 'from odoo.tests import HttpCase\nclass T(HttpCase):\n    def test_a(self):\n        self.url_open("/x")\n' * 5)
    write(root, 'addons/sale_x/tests/test_tour.py', 'from odoo.tests import HttpCase\nclass T(HttpCase):\n    def test_t(self):\n        self.start_tour("/web", "x")\n' * 5)
    write(root, 'addons/sale_x/static/tests/tours/checkout_tour.js', 'registry.category("web_tour.tours").add("x", {steps: () => []})\n')


class TestMapTests(unittest.TestCase):
    def test_detects_types_frameworks_and_project_run_commands(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mixed_project(root)
            m = test_map.scan(root)
            self.assertEqual(m['types']['db']['framework'], 'odoo-transactioncase')
            self.assertEqual(m['types']['api']['framework'], 'odoo-httpcase')
            self.assertIn(m['types']['e2e']['framework'], ('playwright-electron', 'odoo-tour', 'odoo-httpcase'))
            self.assertIn('component', m['types'])
            unit_run = m['types']['unit']['run_one']
            self.assertIn('--config config/vitest.config.ts', unit_run)
            self.assertIn('sale_x' and 'addons/sale_x', m['odoo_addons'])

    def test_for_updates_existing_or_creates_in_project_location(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mixed_project(root)
            res = {r['source']: r for r in test_map.cmd_for(root, ['src/orders/total.ts', 'src/orders/tax.ts', 'src/ui/Cart.tsx',
                                                                   'addons/sale_x/models/order.py', 'addons/sale_x/controllers/api.py', 'addons/sale_x/controllers/portal.py'])}
            self.assertEqual(res['src/orders/total.ts']['action'], 'update')
            self.assertEqual(res['src/orders/total.ts']['tests'], ['src/orders/total.test.ts'])
            self.assertEqual((res['src/orders/tax.ts']['action'], res['src/orders/tax.ts']['tests'][0]), ('create', 'src/orders/tax.test.ts'))
            self.assertEqual(res['src/orders/tax.ts']['exemplar'], 'src/orders/total.test.ts')
            self.assertEqual(res['src/ui/Cart.tsx']['tests'][0], 'src/ui/Cart.test.tsx')
            self.assertIn('addons/sale_x/tests/test_order.py', res['addons/sale_x/models/order.py']['tests'][0])
            self.assertEqual(res['addons/sale_x/controllers/api.py']['tests'], ['addons/sale_x/tests/test_api.py'])
            self.assertIn('tests/__init__.py', res['addons/sale_x/controllers/portal.py']['tests'][0])
            self.assertEqual(res['addons/sale_x/controllers/portal.py']['type'], 'api')

    def test_affected_uses_git_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            mixed_project(root)
            env = {**os.environ, 'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't', 'GIT_COMMITTER_EMAIL': 't@t'}
            for c in (['init', '-q'], ['add', '.'], ['commit', '-qm', 'i']):
                subprocess.run(['git', *c], cwd=root, check=True, capture_output=True, env=env)
            write(root, 'src/orders/total.ts', 'export const total = () => 0\n')
            self.assertEqual(test_map.changed_files(root, None), ['src/orders/total.ts'])


class DevloopTests(unittest.TestCase):
    def test_detects_electron_with_cdp_and_no_packaging(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, 'package.json', json.dumps({'scripts': {'start': 'electron-vite preview', 'dev': 'electron-vite dev', 'build': 'electron-builder'},
                                                    'devDependencies': {'electron': '30', 'electron-vite': '2'}}))
            write(root, 'pnpm-lock.yaml', '')
            cfg = devloop.detect(root)
            self.assertEqual((cfg['kind'], cfg['command'], cfg['ready']['type']), ('electron', 'pnpm run dev', 'cdp'))
            self.assertIn('appendSwitch', cfg['notes'][0])
            write(root, 'src/main/index.ts', "app.commandLine.appendSwitch('remote-debugging-port', process.env.MY_PORT)\n")
            self.assertEqual(devloop.detect(root)['env'], {'MY_PORT': '9222'})

    def test_detects_web_django_odoo(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, 'package.json', json.dumps({'scripts': {'dev': 'next dev'}, 'dependencies': {'next': '15'}}))
            self.assertEqual(devloop.detect(root)['kind'], 'web')
        with tempfile.TemporaryDirectory() as tmp:
            write(Path(tmp), 'manage.py', '')
            self.assertEqual(devloop.detect(Path(tmp))['kind'], 'django')
        with tempfile.TemporaryDirectory() as tmp:
            write(Path(tmp), 'docker-compose.yml', 'services:\n  web:\n    image: odoo:18\n')
            cfg = devloop.detect(Path(tmp))
            self.assertEqual(cfg['kind'], 'odoo')
            self.assertIn('--dev=reload', cfg['notes'][0])

    def test_start_status_stop_real_process(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sock = socket.socket()
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
            sock.close()
            write(root, 'index.html', '<h1>dev</h1>')
            cmd = f'echo "Local: http://127.0.0.1:{port}/" && exec {sys.executable} -m http.server {port} --bind 127.0.0.1'
            write(root, 'emad-project/devloop.json', json.dumps({'kind': 'web', 'command': cmd, 'ready': {'type': 'log-url'}, 'startup_timeout': 30}))
            cwd = os.getcwd()
            os.chdir(root)
            try:
                rc, out = quiet(devloop.cmd_start, root)
                self.assertEqual(rc, 0, out)
                self.assertTrue(devloop.cmd_status(root)['ready'])
                rc, out = quiet(devloop.cmd_start, root)  # idempotent: does not start a second copy
                self.assertIn('already running', out)
                self.assertIn('emad-project/.devloop/', (root / '.gitignore').read_text())
                quiet(devloop.cmd_stop, root)
                self.assertFalse(devloop.cmd_status(root)['running'])
            finally:
                quiet(devloop.cmd_stop, root)
                os.chdir(cwd)


class FakeCDP(threading.Thread):
    """Tiny DevTools endpoint: /json/list + one websocket page answering screenshot/evaluate."""

    def __init__(self, png: bytes):
        super().__init__(daemon=True)
        self.png = png
        self.srv = socket.socket()
        self.srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.srv.bind(('127.0.0.1', 0))
        self.srv.listen(5)
        self.port = self.srv.getsockname()[1]

    def run(self):
        while True:
            try:
                conn, _ = self.srv.accept()
            except OSError:
                return
            threading.Thread(target=self.handle, args=(conn,), daemon=True).start()

    def handle(self, conn):
        req = b''
        while b'\r\n\r\n' not in req:
            req += conn.recv(4096)
        head = req.decode(errors='ignore')
        if 'Upgrade: websocket' not in head:
            body = json.dumps([{'type': 'page', 'title': 'Orders', 'url': 'http://localhost:5173/orders',
                                'webSocketDebuggerUrl': f'ws://127.0.0.1:{self.port}/devtools/page/1'}]).encode()
            conn.sendall(b'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\n\r\n' % len(body) + body)
            conn.close()
            return
        key = [l.split(':', 1)[1].strip() for l in head.split('\r\n') if l.lower().startswith('sec-websocket-key')][0]
        accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        conn.sendall(f'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n'.encode())
        b1, b2 = conn.recv(2)
        n = b2 & 0x7F
        if n == 126:
            n = struct.unpack('>H', conn.recv(2))[0]
        mask = conn.recv(4)
        data = b''
        while len(data) < n:
            data += conn.recv(n - len(data))
        msg = json.loads(bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
        if msg['method'] == 'Page.captureScreenshot':
            result = {'data': base64.b64encode(self.png).decode()}
        else:
            result = {'result': {'type': 'object', 'value': {'rows': 3, 'title': 'Orders'}}}
        out = json.dumps({'id': msg['id'], 'result': result}).encode()
        hdr = bytes([0x81]) + (bytes([126]) + struct.pack('>H', len(out)) if len(out) < 65536 else bytes([127]) + struct.pack('>Q', len(out)))
        conn.sendall(hdr + out)
        conn.close()


class CdpAndEvidenceTests(unittest.TestCase):
    def test_screenshot_and_eval_of_live_app_become_evidence(self):
        srv = FakeCDP(noisy_png())
        srv.start()
        try:
            self.assertTrue(cdp.reachable(srv.port))
            self.assertEqual(cdp.evaluate(srv.port, 'state()'), {'rows': 3, 'title': 'Orders'})
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                (root / 'emad-project').mkdir()
                d = root / 'emad-project' / '001-x' / 'verification' / '01-ac01'
                cwd = os.getcwd()
                os.chdir(root)
                try:
                    rc, out = quiet(evidence.cmd_screenshot, d, None, 'screenshot', False, srv.port, 'orders')
                finally:
                    os.chdir(cwd)
                self.assertEqual(rc, 0, out)
                self.assertTrue(evidence.valid_image(d / 'screenshot.png')[0])
                self.assertIsNone(evidence.file_in_manifest(d.parent.parent, 'verification/01-ac01/screenshot.png'))
                import visual_e2e_gate
                self.assertTrue(visual_e2e_gate.cdp_capture_ok(d / 'screenshot.png'))  # CDP capture counts as live E2E proof
                (d / 'screenshot-capture.log').write_text('handmade\n')
                self.assertFalse(visual_e2e_gate.cdp_capture_ok(d / 'screenshot.png'))
        finally:
            srv.srv.close()


class AgentsSetupTests(unittest.TestCase):
    def test_install_links_claude_writes_antigravity_and_respects_foreign_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ('emad-ask', 'emad-03-action'):
                write(root, f'.agents/skills/{name}/SKILL.md', f'---\nname: {name}\ndescription: "does {name}"\n---\n# x\n')
            write(root, 'AGENTS.md', '# Guidelines\n\n> **Emad workflow:** read things\n')
            write(root, 'CLAUDE.md', '> **Emad workflow:** read things\n')
            write(root, '.agents/workflows/emad-plan.md', '# my own plan workflow\n')
            log = agents_setup.install(root)
            self.assertTrue((root / '.claude/skills/emad-ask').is_symlink())
            self.assertTrue((root / '.claude/skills/emad-ask/SKILL.md').is_file())
            self.assertIn('# my own plan workflow', (root / '.agents/workflows/emad-plan.md').read_text())
            self.assertTrue(any('SKIP .agents/workflows/emad-plan.md' in l for l in log))
            rows = {a: s for a, s, _ in agents_setup.check(root)}
            self.assertEqual((rows['all'], rows['codex'], rows['devin'], rows['claude-code']), ('PASS',) * 4)
            self.assertEqual(rows['antigravity'], 'PASS')  # the owner's own emad-plan workflow counts; it was not overwritten

    def test_devin_truncation_warning(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, 'AGENTS.md', 'x' * 20000 + '\n> **Emad workflow:** late\n')
            rows = {a: s for a, s, _ in agents_setup.check(root)}
            self.assertEqual(rows['devin'], 'WARN')


class TestsTableRuleTests(unittest.TestCase):
    def test_v2_pass_requires_project_test_in_runner_location(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            feat = root / 'emad-project' / '001-x'
            write(root, 'src/a.test.ts', 'it("a", () => {})\n')
            write(root, 'scripts/check_a.sh', 'echo ok\n')
            report_rows = [{'AC': 'AC-01', 'Achieved': 'V2', 'Status': 'PASS'}]
            lines = '## Tests Added or Updated\n\n| AC | Type | Test file | Action |\n|---|---|---|---|\n| AC-01 | unit | src/a.test.ts | created |\n'.splitlines()
            self.assertEqual(validate_feature.check_tests_table(feat, lines, report_rows), [])
            bad = [l.replace('src/a.test.ts', 'scripts/check_a.sh') for l in lines]
            self.assertTrue(any('not in a test location' in p for p in validate_feature.check_tests_table(feat, bad, report_rows)))
            self.assertTrue(any('lacks `## Tests Added or Updated`' in p for p in validate_feature.check_tests_table(feat, [], report_rows)))


if __name__ == '__main__':
    unittest.main()
