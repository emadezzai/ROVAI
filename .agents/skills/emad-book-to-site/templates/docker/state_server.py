#!/usr/bin/env python3
"""Library progress state API: one JSON file per item, shared by every browser.

GET  /api/state          -> {pid: state, ...}   (library home progress)
GET  /api/state?key=PID  -> state object for one item
PUT  /api/state?key=PID  -> store the JSON object body as that item's state

Runs inside Docker behind nginx (data dir /data) and is imported by
book_library.py serve so the no-Docker path gets the same API.
"""
import http.server
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import parse_qs, urlparse

KEY_RE = re.compile(r'^[A-Za-z0-9_-]{1,120}$')
MAX_BODY = 2_000_000


class StateApiMixin:
    state_dir = Path(os.environ.get('STATE_DIR', '/data'))

    def _state_key(self):
        key = parse_qs(urlparse(self.path).query).get('key', [''])[0]
        return key if KEY_RE.match(key) else None

    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _state_get(self):
        key = self._state_key()
        if key is None:
            out = {}
            for f in self.state_dir.glob('*.json'):
                try:
                    out[f.stem] = json.loads(f.read_text(encoding='utf-8'))
                except Exception:
                    pass
            return self._json(out)
        try:
            obj = json.loads((self.state_dir / (key + '.json')).read_text(encoding='utf-8'))
        except Exception:
            obj = {}
        self._json(obj if isinstance(obj, dict) else {})

    def _state_put(self):
        key = self._state_key()
        size = int(self.headers.get('Content-Length') or 0)
        if key is None or size > MAX_BODY:
            return self._json({'error': 'bad request'}, 400)
        try:
            obj = json.loads(self.rfile.read(size) or b'{}')
        except Exception:
            return self._json({'error': 'bad json'}, 400)
        if not isinstance(obj, dict):
            return self._json({'error': 'object expected'}, 400)
        self.state_dir.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=self.state_dir, suffix='.tmp')
        with os.fdopen(fd, 'wb') as f:
            f.write(json.dumps(obj, ensure_ascii=False).encode('utf-8'))
        os.replace(tmp, self.state_dir / (key + '.json'))
        self._json({'ok': True})

    def do_GET(self):
        if self.path.startswith('/api/state'):
            return self._state_get()
        m = getattr(super(), 'do_GET', None)
        return m() if m else self.send_error(404)

    def do_PUT(self):
        if self.path.startswith('/api/state'):
            return self._state_put()
        m = getattr(super(), 'do_PUT', None)
        return m() if m else self.send_error(404)

    def do_POST(self):
        if self.path.startswith('/api/state'):
            return self._state_put()
        m = getattr(super(), 'do_POST', None)
        return m() if m else self.send_error(404)


if __name__ == '__main__':
    class Handler(StateApiMixin, http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

    Handler.state_dir = Path(os.environ.get('STATE_DIR', '/data'))
    Handler.state_dir.mkdir(parents=True, exist_ok=True)
    port = int(os.environ.get('PORT', '8000'))
    print(f'state API on :{port}, data in {Handler.state_dir}', flush=True)
    http.server.ThreadingHTTPServer(('0.0.0.0', port), Handler).serve_forever()
