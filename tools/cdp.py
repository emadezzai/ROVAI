"""Minimal Chrome DevTools Protocol client (stdlib only): screenshot / evaluate a RUNNING Chromium app.

Works with any Electron app, Chrome, Edge, or Chromium-based dev build started with a remote-debugging port,
so verification looks at the live dev app (hot reload) instead of a packaged build.

Usage:
  python3 tools/cdp.py targets [--port 9222]
  python3 tools/cdp.py screenshot --out shot.png [--port 9222] [--match <url-or-title-substring>] [--full-page]
  python3 tools/cdp.py eval "<js expression>" [--port 9222] [--match ...]     # prints the JSON value (state readback)
  python3 tools/cdp.py wait [--port 9222] [--timeout 60]                     # until a page target exists
"""
from __future__ import annotations

import base64
import json
import os
import socket
import struct
import sys
import time
import urllib.request
from urllib.parse import urlparse


def http_json(port: int, path: str, host: str = '127.0.0.1', timeout: float = 3.0):
    with urllib.request.urlopen(f'http://{host}:{port}{path}', timeout=timeout) as r:
        return json.loads(r.read().decode())


def page_targets(port: int, host: str = '127.0.0.1') -> list[dict]:
    items = http_json(port, '/json/list', host)
    return [t for t in items if t.get('type') in ('page', 'webview') and not str(t.get('url', '')).startswith('devtools://')
            and t.get('webSocketDebuggerUrl')]


def pick(port: int, match: str | None, host: str = '127.0.0.1') -> dict:
    pages = page_targets(port, host)
    if match:
        pages = [t for t in pages if match.lower() in (t.get('url', '') + ' ' + t.get('title', '')).lower()]
    if not pages:
        raise SystemExit(f'no page target on {host}:{port}' + (f' matching {match!r}' if match else ''))
    return pages[0]


class WebSocket:
    def __init__(self, url: str, timeout: float = 30.0):
        u = urlparse(url)
        self.sock = socket.create_connection((u.hostname, u.port or 80), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (f'GET {u.path or "/"} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
               f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n')
        self.sock.sendall(req.encode())
        head = b''
        while b'\r\n\r\n' not in head:
            chunk = self.sock.recv(1024)
            if not chunk:
                raise ConnectionError('websocket handshake closed')
            head += chunk
        if b' 101 ' not in head.split(b'\r\n', 1)[0]:
            raise ConnectionError(f'websocket handshake failed: {head[:120]!r}')
        self.buf = head.split(b'\r\n\r\n', 1)[1]

    def _read(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 16)
            if not chunk:
                raise ConnectionError('websocket closed')
            self.buf += chunk
        data, self.buf = self.buf[:n], self.buf[n:]
        return data

    def send(self, text: str, opcode: int = 1) -> None:
        payload = text.encode() if isinstance(text, str) else text
        head = bytes([0x80 | opcode])
        n = len(payload)
        if n < 126:
            head += bytes([0x80 | n])
        elif n < 1 << 16:
            head += bytes([0x80 | 126]) + struct.pack('>H', n)
        else:
            head += bytes([0x80 | 127]) + struct.pack('>Q', n)
        mask = os.urandom(4)
        self.sock.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))

    def recv(self) -> str:
        message = b''
        while True:
            b1, b2 = self._read(2)
            fin, opcode = b1 & 0x80, b1 & 0x0F
            n = b2 & 0x7F
            if n == 126:
                n = struct.unpack('>H', self._read(2))[0]
            elif n == 127:
                n = struct.unpack('>Q', self._read(8))[0]
            mask = self._read(4) if b2 & 0x80 else None
            data = self._read(n)
            if mask:
                data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
            if opcode == 9:
                self.send(data, opcode=10)
                continue
            if opcode == 8:
                raise ConnectionError('websocket closed by peer')
            message += data
            if fin:
                return message.decode('utf-8', errors='replace')

    def close(self) -> None:
        try:
            self.sock.close()
        except OSError:
            pass


def call(ws: WebSocket, method: str, params: dict | None = None, _id=[0]) -> dict:
    _id[0] += 1
    mid = _id[0]
    ws.send(json.dumps({'id': mid, 'method': method, 'params': params or {}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get('id') == mid:
            if 'error' in msg:
                raise RuntimeError(f"{method}: {msg['error']}")
            return msg.get('result', {})


def screenshot(port: int, out: str, match: str | None = None, full_page: bool = False, host: str = '127.0.0.1') -> dict:
    t = pick(port, match, host)
    ws = WebSocket(t['webSocketDebuggerUrl'])
    try:
        params: dict = {'format': 'png'}
        if full_page:
            m = call(ws, 'Page.getLayoutMetrics')
            size = m.get('cssContentSize') or m.get('contentSize') or {}
            params.update({'captureBeyondViewport': True,
                           'clip': {'x': 0, 'y': 0, 'width': size.get('width', 1280), 'height': size.get('height', 800), 'scale': 1}})
        res = call(ws, 'Page.captureScreenshot', params)
    finally:
        ws.close()
    data = base64.b64decode(res['data'])
    with open(out, 'wb') as fh:
        fh.write(data)
    return {'target': t.get('url'), 'title': t.get('title'), 'bytes': len(data), 'out': out}


def evaluate(port: int, expression: str, match: str | None = None, host: str = '127.0.0.1'):
    t = pick(port, match, host)
    ws = WebSocket(t['webSocketDebuggerUrl'])
    try:
        res = call(ws, 'Runtime.evaluate', {'expression': expression, 'returnByValue': True, 'awaitPromise': True})
    finally:
        ws.close()
    if res.get('exceptionDetails'):
        raise SystemExit(f"JS exception: {res['exceptionDetails'].get('text')} {res['exceptionDetails'].get('exception', {}).get('description', '')}")
    return res.get('result', {}).get('value')


def reachable(port: int, host: str = '127.0.0.1') -> bool:
    try:
        return bool(page_targets(port, host))
    except (OSError, ValueError):
        return False


def _opt(argv, flag, default=None):
    return argv[argv.index(flag) + 1] if flag in argv else default


def main(argv: list[str]) -> int:
    if not argv or argv[0] in ('-h', '--help'):
        print(__doc__)
        return 0
    port = int(_opt(argv, '--port', os.environ.get('EMAD_CDP_PORT', 9222)))
    host = _opt(argv, '--host', '127.0.0.1')
    match = _opt(argv, '--match')
    sub = argv[0]
    try:
        if sub == 'targets':
            for t in page_targets(port, host):
                print(f"{t.get('type'):8s} {t.get('title', '')[:50]:50s} {t.get('url')}")
            return 0
        if sub == 'wait':
            deadline = time.time() + float(_opt(argv, '--timeout', 60))
            while time.time() < deadline:
                if reachable(port, host):
                    print(f'READY: CDP page target on {host}:{port}')
                    return 0
                time.sleep(1)
            print(f'TIMEOUT: no CDP page target on {host}:{port}')
            return 1
        if sub == 'screenshot':
            out = _opt(argv, '--out') or 'screenshot.png'
            info = screenshot(port, out, match, '--full-page' in argv, host)
            print(f"screenshot {info['bytes']} bytes of {info['title']!r} <{info['target']}> -> {out}")
            return 0
        if sub == 'eval':
            expr = next(a for i, a in enumerate(argv[1:], 1) if not a.startswith('--') and argv[i - 1] not in ('--port', '--match', '--host'))
            print(json.dumps(evaluate(port, expr, match, host), ensure_ascii=False, indent=2))
            return 0
    except (OSError, ConnectionError) as exc:
        print(f'CDP not reachable on {host}:{port}: {exc}. Start the app with the dev loop (python3 tools/devloop.py start).')
        return 2
    raise SystemExit(f'unknown subcommand {sub!r}')


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
