#!/usr/bin/env python3
"""Code-enforced router, scope/evidence gate, and project tool detector for emad-reverse.

Usage:
  python3 tools/reverse_gate.py route --hint "<task>" [--project-root DIR] [--write-scope] [--out-dir DIR] [--json]
  python3 tools/reverse_gate.py verify-case <work/case> [--require-strict] [--json]
  python3 tools/reverse_gate.py detect-tools [--project-root DIR] [--json]
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / 'vendor' / 'reverse-skill'
ROUTING_JSON = VENDOR / 'skills' / 'config' / 'routing.json'
MANIFEST_JSON = VENDOR / 'skills' / 'scripts' / 'bootstrap-manifest.json'
TOOL_INDEX_JSON = VENDOR / 'skills' / 'tool-index.json'
CASE_GUARD_SH = VENDOR / 'skills' / 'scripts' / 'case-guard.sh'
REVIEW_CASE_PY = VENDOR / 'skills' / 'case-review' / 'scripts' / 'review_case.py'

SKIP_DIRS = {'.git', 'node_modules', 'vendor', '.venv', 'venv', '__pycache__', '.next', 'dist', 'build', 'work'}
NETWORK_MODES = {'offline', 'lab_only', 'authorized_target_only', 'unrestricted_lab'}
OFFLINE_CUE_RE = re.compile(r'sample|offline.?path|\.apk\b|\.ipa\b|\.bin\b|\.exe\b|\.dll\b|\.so\b', re.I)
EXTERNAL_REFERENCE_RE = re.compile(
    r'\b(?:feature|workflow|screen|behavior|functionality)\b.{0,100}\b(?:in|from|like|as)\b.{0,60}\b(?:another|other|existing|[A-Z][\w-]*)\s+(?:app|program|software|tool|product|site)\b|'
    r'\b(?:same|similar)\b.{0,100}\b(?:as|in)\b.{0,60}\b(?:app|program|software|tool|product|site)\b', re.I)

DESIGN_CUES_RE = re.compile(
    r'\b('
    r'rebuild|reconstruct|reimplement|clone|replicate|mimic|emulate|port\s+a?\s*feature|'
    r'reverse[- ]design|deconstruct|redesign|inspired\s+by|feature\s+parity|parity\s+with|'
    r'exists\s+in\s+another|from\s+another\s+(?:app|program|software|tool|site|product|system)|'
    r'like\s+(?:in\s+)?another\s+(?:app|program|software|tool|site)|'
    r'feature\s+(?:from|in|like)\s+(?:another|an\s+existing)|'
    r'(?:feature|workflow|screen|behavior|functionality)\b.{0,100}\b(?:from|in|like|as)\b.{0,60}\b(?:app|program|software|tool|product|site)\b|'
    r'\b(?:same|similar)\b.{0,100}\b(?:as|in)\b.{0,60}\b(?:app|program|software|tool|product|site)\b|'
    r'\b(?:feature|workflow|screen|behavior)\b.{0,80}\b(?:exists|available|present)\b.{0,50}\b(?:another|other|existing)\b|'
    r'extract\s+(?:the\s+)?(?:feature|workflow|behavior|ux|ui|logic)\s+from|'
    r'product\s+spec|feature\s+breakdown|competitor\s+teardown|reference\s+app'
    r')\b',
    re.I,
)
KNOWN_PRODUCTS = (
    'trello', 'notion', 'slack', 'jira', 'asana', 'figma', 'shopify', 'airbnb', 'uber', 'linear', 'github', 'gitlab',
    'discord', 'whatsapp', 'telegram', 'instagram', 'tiktok', 'youtube', 'netflix', 'spotify', 'canva', 'miro',
    'salesforce', 'hubspot', 'zendesk', 'intercom', 'calendly', 'zoom', 'gmail', 'google docs', 'google sheets', 'excel',
    'odoo', 'monday', 'clickup', 'airtable', 'dropbox', 'amazon', 'ebay', 'pinterest', 'twitter', 'linkedin', 'facebook',
    'messenger', 'snapchat', 'duolingo', 'chatgpt', 'claude', 'cursor', 'vercel', 'webflow', 'wix', 'framer', 'loom',
    'superhuman', 'todoist', 'evernote', 'obsidian', 'mailchimp', 'typeform', 'paypal', 'revolut', 'stripe dashboard',
    'talabat', 'careem', 'noon', 'swvl', 'instapay', 'fawry', 'vodafone cash', 'anghami', 'jumia', 'deliveroo',
)
_KNOWN = r'(?i:\b(?:' + '|'.join(re.escape(p) for p in KNOWN_PRODUCTS) + r')\b)'
_PRODUCT = r'(?:\b[A-Z][\w.+-]{2,}|' + _KNOWN + r')'
_APP_EN = r'(?i:app|application|program|software|tool|product|site|website|platform|system)'
_APP_AR = r'(?:\u062a\u0637\u0628\u064a\u0642|\u0628\u0631\u0646\u0627\u0645\u062c|\u0645\u0648\u0642\u0639|\u0627\u0628\u0644\u0643\u064a\u0634\u0646|\u0623\u0628\u0644\u0643\u064a\u0634\u0646|\u0627\u0628\u0644\u064a\u0643\u064a\u0634\u0646|\u0645\u0646\u0635\u0629|\u0633\u064a\u0633\u062a\u0645|\u0633\u064a\u0633\u062a\u064a\u0645)'
# Egyptian/MSA reference cues: zay, zay elli fi, mithl, nafs, shabah, yushbih, ala gharar, kama fi, elli fi, mawgood fi
_CUE_AR = (r'(?:\u0632\u064a|\u0632\u0649|\u0645\u062b\u0644|\u0646\u0641\u0633|\u0634\u0628\u0647|\u064a\u0634\u0628\u0647|'
           r'\u0639\u0644\u0649 \u063a\u0631\u0627\u0631|\u0643\u0645\u0627 \u0641\u064a|\u0627\u0644\u0644\u064a \u0641\u064a|'
           r'\u0645\u0648\u062c\u0648\u062f[\u0629\u0647]? \u0641\u064a|\u0627\u0644\u0645\u0648\u062c\u0648\u062f[\u0629\u0647]? \u0641\u064a)')
EXTERNAL_REF_RE = re.compile(
    r'(?i:\blike\s+(?:in|on|what)\s+|\b(?:same|similar)\b.{0,60}?\b(?:as|to|in|on)\s+|\binspired\s+by\s+|\bthe\s+way\s+|'
    r'\b(?:copy|clone|replicate|mimic|match)\s+(?:the\s+)?(?:\w+\s+){0,3}(?:from|of|in)\s+)' + r'(?:the\s+)?' + _PRODUCT
    + r'|' + _KNOWN + r"(?:'s)?\s+(?i:has|have|does|uses|style|-style)\b"
    + r'|' + _KNOWN + r'[\s-]+(?i:like|style)\b'
    + r'|' + _CUE_AR + r'.{0,40}?(?:' + _APP_AR + r'|' + _PRODUCT + r'|' + _APP_EN + r')'
)
EXPLICIT_REVERSE_RE = re.compile(r'(?i:reverse[- ]?engineer|\breverse\b|decompil|deconstruct)|\u0631\u064a\u0641\u0631\u0633|\u0647\u0646\u062f\u0633\u0629 \u0639\u0643\u0633\u064a\u0629')


def external_reference(hint: str) -> str | None:
    """Return the matched phrase when the request cites a feature in another app/program (EN + AR)."""
    m = EXTERNAL_REF_RE.search(hint) or EXTERNAL_REFERENCE_RE.search(hint)
    return m.group(0).strip() if m else None


PLAN_CUES_RE = re.compile(
    r'\b(architecture|threat\s*model|api\s+contract|protocol\s+spec|verification\s+plan|migration|design\s+contract)\b',
    re.I,
)

# Map routing.json route IDs -> suggested bootstrap-manifest capability names
ROUTE_CAPABILITIES: dict[str, tuple[str, ...]] = {
    'R1': ('jadx', 'apktool', 'frida', 'adb'),
    'R2': ('frida', 'adb', 'reqable-mcp'),
    'R3': ('jshookmcp', 'anything-analyzer', 'agent-browser'),
    'R6': ('idalib-mcp', 'r2'),
    'R7': ('r2', 'rabin2'),
    'R8': ('binwalk',),
    'R9': ('yara', 'r2'),
    'R11': ('nmap', 'burpsuite-mcp'),
    'R15': ('pwn',),
    'R16': ('ghidra-mcp',),
    'R18': ('reqable-mcp', 'agent-browser'),
    'R21': ('pwn',),
    'R22': ('r2',),
    'R29': ('r2',),
}

# Project artifact / manifest signals -> capability recommendations
EXT_SIGNAL_CAPS: list[tuple[str, str, tuple[str, ...]]] = [
    ('.apk', 'Android APK artifact', ('jadx', 'apktool', 'frida', 'adb')),
    ('.ipa', 'iOS IPA artifact', ('frida', 'reqable-mcp')),
    ('.exe', 'Windows PE binary', ('r2', 'ghidra-mcp', 'yara')),
    ('.dll', 'Windows DLL binary', ('r2', 'ghidra-mcp', 'yara')),
    ('.so', 'Native shared library (.so)', ('r2', 'ghidra-mcp')),
    ('.elf', 'ELF binary', ('r2', 'ghidra-mcp', 'pwntools')),
    ('.bin', 'Firmware / raw binary image', ('binwalk', 'r2')),
    ('.img', 'Disk / firmware image', ('binwalk',)),
    ('.pcap', 'Packet capture (.pcap)', ('reqable-mcp',)),
    ('.pcapng', 'Packet capture (.pcapng)', ('reqable-mcp',)),
]

MANIFEST_SIGNAL_CAPS: list[tuple[str, str, tuple[str, ...]]] = [
    ('package.json', 'JavaScript / Node / Web project', ('jshookmcp', 'agent-browser')),
    ('androidmanifest.xml', 'Android project manifest', ('jadx', 'apktool', 'adb', 'frida')),
    ('go.mod', 'Go project', ('r2',)),
    ('cargo.toml', 'Rust project', ('r2',)),
]


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding='utf-8-sig'))


def infer_emad_stage(hint: str, route_id: str) -> str:
    """Choose the default Emad primary stage (Design / Plan / Action) for a routed task."""
    if DESIGN_CUES_RE.search(hint) or external_reference(hint):
        return 'emad-01-design'
    if PLAN_CUES_RE.search(hint) or route_id in {'R27'}:
        return 'emad-02-plan'
    return 'emad-03-action'


def match_route(hint: str, routing_path: Path = ROUTING_JSON) -> dict:
    if not routing_path.is_file():
        raise FileNotFoundError(f'routing.json not found at {routing_path}')
    config = load_json(routing_path)
    routes = config.get('routes', {})
    priority = config.get('priority', [])
    fallback = config.get('meta', {}).get('fallbackId', 'R0')
    text = hint.lower()

    scores: dict[str, int] = {}
    selected_order: list[str] = []

    def matches(pattern: str) -> bool:
        return bool(re.search(pattern, text, flags=re.IGNORECASE))

    for route_id, route in routes.items():
        for rule in route.get('keywords', []):
            must = rule.get('must')
            hit = bool(must and matches(must))
            must_all = rule.get('mustAll') or []
            if isinstance(must_all, str):
                must_all = [must_all]
            if hit and any(not matches(p) for p in must_all):
                hit = False
            exclude = rule.get('exclude')
            if hit and exclude and matches(exclude):
                hit = False
            if hit:
                scores[route_id] = scores.get(route_id, 0) + 1
                if route_id not in selected_order:
                    selected_order.append(route_id)

    primary = None
    max_score = -1
    for route_id in priority:
        score = scores.get(route_id)
        if score is not None and score > max_score:
            primary = route_id
            max_score = score

    if primary is None:
        primary = fallback
        confidence = 'low'
    else:
        confidence = 'high' if len(selected_order) == 1 else 'medium'

    route_info = routes[primary]
    secondary = [f"skills/{routes[rid]['skill']}" for rid in selected_order if rid != primary]
    return {
        'primary_route': primary,
        'primary_label': route_info['label'],
        'primary_skill': f"skills/{route_info['skill']}",
        'confidence': confidence,
        'secondary_skills': secondary,
        'emad_stage': infer_emad_stage(hint, primary),
        'external_reference': external_reference(hint),
        'reverse_required': bool(external_reference(hint) or EXPLICIT_REVERSE_RE.search(hint) or primary != fallback),
        'suggested_capabilities': list(ROUTE_CAPABILITIES.get(primary, ())),
    }


def write_route_scope(result: dict, hint: str, project_root: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    sec = ', '.join(result['secondary_skills']) if result['secondary_skills'] else '(none)'
    note = 'No strong keyword hit; open routing.md full matrix' if result['confidence'] == 'low' else '(none)'
    lines = [
        '# reverse-skill Master route (PRIMARY)',
        f"- created: {datetime.datetime.now(datetime.timezone.utc).astimezone().isoformat()}",
        '- package: reverse-skill',
        f"- hint: {hint}",
        f"- primary: {result['primary_route']}",
        f"- primary_label: {result['primary_label']}",
        f"- primary_skill: {result['primary_skill']}",
        f"- confidence: {result['confidence']}",
        f"- emad_stage: {result['emad_stage']}",
        f"- project_root: {project_root.resolve()}",
        f"- secondary: {sec}",
        '',
        '## MUST open next',
        '',
        '1. skills/MASTER-ROUTING.md',
        f"2. {result['primary_skill']}",
        '',
        '## Notes',
        f'- {note}',
    ]
    out_path = out_dir / 'route-scope.md'
    out_path.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return out_path


def section_field(scope_text: str, section_name: str, field_name: str) -> str:
    active = False
    field_re = re.compile(rf'^\s*-\s+{re.escape(field_name)}:\s*(.*)$')
    for line in scope_text.splitlines():
        if line.startswith('## '):
            heading = line[3:].strip().lower()
            active = heading == section_name.lower()
            continue
        if active:
            m = field_re.match(line)
            if m:
                return m.group(1).strip()
    return ''


def has_in_scope_asset(scope_text: str) -> bool:
    in_scope = False
    in_assets = False
    for line in scope_text.splitlines():
        if line.startswith('## '):
            in_scope = line[3:].strip().lower() == 'in_scope'
            in_assets = False
            continue
        if not in_scope:
            continue
        if re.match(r'^\s*-\s+assets:', line):
            in_assets = True
            inline = line.split('assets:', 1)[1].strip()
            if inline and not inline.startswith('['):
                return True
            continue
        if in_assets:
            m = re.match(r'^\s+-\s+(.+)$', line)
            if m and not m.group(1).strip().startswith('['):
                return True
            if re.match(r'^\s*-\s+[a-z_]+:', line):
                in_assets = False
    return False


def scope_assets(scope_text: str) -> list[str]:
    match = re.search(r'(?ms)^## in_scope\s*\n(.*?)(?=^## |\Z)', scope_text)
    if not match:
        return []
    assets = re.search(r'(?ms)^- assets:\s*\n(.*?)(?=^- [a-z_]+:|\Z)', match.group(1))
    return [m.strip() for m in re.findall(r'^\s{2,}- (.+)$', assets.group(1), re.M)] if assets else []


def live_approval_issues(case_root: Path, scope_text: str) -> list[str]:
    """Require an approval record outside the agent-editable case package for live targets."""
    raw = os.environ.get('EMAD_REVERSE_APPROVAL_FILE', '')
    if not raw:
        return ['live target requires EMAD_REVERSE_APPROVAL_FILE outside the case package']
    path = Path(raw).expanduser().resolve()
    project_root = case_root.resolve().parent.parent
    if path.is_relative_to(ROOT.resolve()) or path.is_relative_to(project_root) or not path.is_file():
        return ['live approval file must exist outside the project repository']
    try:
        approval = load_json(path)
    except (OSError, ValueError):
        return ['live approval file is unreadable or invalid JSON']
    assets = scope_assets(scope_text)
    if approval.get('status') != 'granted' or sorted(approval.get('assets', [])) != sorted(assets) or not assets:
        return ['live approval must grant the exact in-scope assets']
    if not approval.get('approved_by') or not approval.get('approved_at'):
        return ['live approval requires approved_by and approved_at']
    return []


def strict_evidence_hash_issues(case_root: Path) -> list[str]:
    """Strict mode: every Evidence record must carry a SHA-256 content_hash and artifact_path.

    review_case.py tolerates content_hash: n/a, which would let unverified evidence pass.
    """
    out: list[str] = []
    ev_dir = case_root / 'evidence'
    files = sorted(p for p in ev_dir.glob('E-*.md') if p.name != 'INDEX.md') if ev_dir.is_dir() else []
    if not files:
        return ['strict: no Evidence records found under evidence/']
    for p in files:
        text = p.read_text(encoding='utf-8-sig')
        vals = {}
        for line in text.splitlines():
            m = re.match(r'^\s*-\s+(content_hash|artifact_path):\s*(.*)$', line)
            if m:
                vals[m.group(1)] = m.group(2).strip()
        h = vals.get('content_hash', '').lower().removeprefix('sha256:')
        if not re.fullmatch(r'[0-9a-f]{64}', h):
            out.append(f'strict: {p.name} lacks a SHA-256 content_hash (n/a is not accepted)')
        elif not vals.get('artifact_path'):
            out.append(f'strict: {p.name} has content_hash but no artifact_path to verify')
    return out


def verify_case(case_root: Path, require_strict: bool = False) -> dict:
    """Enforce scope.md hard gates + SHA-256 evidence review (never bypassable)."""
    issues: list[str] = []
    if not case_root.is_dir():
        return {'status': 'FAIL', 'case_root': str(case_root), 'issues': [f'case directory missing: {case_root}']}

    scope_path = case_root / 'scope.md'
    if not scope_path.is_file():
        return {'status': 'FAIL', 'case_root': str(case_root), 'issues': [f'scope.md missing under {case_root}']}

    scope_text = scope_path.read_text(encoding='utf-8-sig')
    auth_status = section_field(scope_text, 'auth', 'status').lower()
    if auth_status != 'granted':
        issues.append(f'auth.status must be granted, got {auth_status or "(empty)"}')

    net_mode = section_field(scope_text, 'network_profile', 'mode').split()[0] if section_field(scope_text, 'network_profile', 'mode') else ''
    if net_mode not in NETWORK_MODES:
        issues.append(f'network_profile.mode missing or unsupported: {net_mode or "(empty)"}')
    elif net_mode == 'offline' and not OFFLINE_CUE_RE.search(scope_text):
        issues.append('network_profile.mode is offline without offline sample path cue')

    if not has_in_scope_asset(scope_text):
        issues.append('in_scope.assets is empty')

    if net_mode == 'offline':
        assets = scope_assets(scope_text)
        if not assets or any(
            asset.startswith(('http://', 'https://'))
            or not ((case_root / asset).exists() or (case_root.parent.parent / asset).exists() or Path(asset).is_file())
            for asset in assets
        ):
            issues.append('offline scope requires existing local sample assets, not live targets')
    if net_mode != 'offline':
        issues.extend(live_approval_issues(case_root, scope_text))

    bash_bin = shutil.which('bash')
    if bash_bin and CASE_GUARD_SH.is_file():
        guard = subprocess.run(
            [bash_bin, str(CASE_GUARD_SH), '--case-root', str(case_root), '--quiet'],
            capture_output=True,
            text=True,
        )
        if guard.returncode != 0:
            detail = (guard.stderr or guard.stdout or '').strip()
            issues.append(f'case-guard failed (exit {guard.returncode}): {detail}')

    review_report = None
    if REVIEW_CASE_PY.is_file():
        cmd = [sys.executable, str(REVIEW_CASE_PY), str(case_root), '--format', 'json', '--verify-hashes']
        if require_strict:
            cmd.append('--strict')
        rev = subprocess.run(cmd, capture_output=True, text=True)
        try:
            review_report = json.loads(rev.stdout)
        except json.JSONDecodeError:
            issues.append(f'review_case.py output invalid (exit {rev.returncode}): {rev.stderr.strip()}')
        else:
            if rev.returncode != 0 or review_report.get('status') == 'FAIL':
                for item in review_report.get('issues', []):
                    if item.get('level') == 'error' or require_strict:
                        issues.append(f"[{item.get('code')}] {item.get('path')}: {item.get('message')}")
                if not review_report.get('issues'):
                    issues.append(f"review_case.py returned status={review_report.get('status')}")
    else:
        issues.append(f'review_case.py missing at {REVIEW_CASE_PY}')

    if require_strict:
        issues.extend(strict_evidence_hash_issues(case_root))

    return {
        'status': 'PASS' if not issues else 'FAIL',
        'case_root': str(case_root),
        'auth_status': auth_status,
        'network_mode': net_mode,
        'strict': require_strict,
        'issues': issues,
        'review_summary': review_report.get('summary') if review_report else None,
    }


def detect_tools(project_root: Path) -> dict:
    """Detect reverse capabilities relevant to project_root and report installed vs missing."""
    signals: list[str] = []
    cap_order: list[str] = []

    def add_caps(caps: tuple[str, ...], reason: str) -> None:
        if reason not in signals:
            signals.append(reason)
        for cap in caps:
            if cap not in cap_order:
                cap_order.append(cap)

    proj_md = project_root / 'emad-project' / 'PROJECT.md'
    if proj_md.is_file():
        text = proj_md.read_text(encoding='utf-8', errors='ignore').lower()
        if any(k in text for k in ('node', 'typescript', 'javascript', 'react', 'next', 'vue')):
            add_caps(('jshookmcp', 'agent-browser'), 'PROJECT.md web/JS stack')
        if any(k in text for k in ('android', 'apk', 'kotlin')):
            add_caps(('jadx', 'apktool', 'frida', 'adb'), 'PROJECT.md Android stack')
        if any(k in text for k in ('fastapi', 'django', 'flask', 'api', 'http', 'odoo')):
            add_caps(('nmap', 'reqable-mcp'), 'PROJECT.md backend/API stack')

    root_depth = len(project_root.resolve().parts)
    for cur_root, dirs, files in os.walk(project_root.resolve()):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        depth = len(Path(cur_root).parts) - root_depth
        if depth > 2:
            dirs[:] = []
        for fname in files:
            low = fname.lower()
            for mf, reason, caps in MANIFEST_SIGNAL_CAPS:
                if low == mf:
                    add_caps(caps, reason)
            for ext, reason, caps in EXT_SIGNAL_CAPS:
                if low.endswith(ext):
                    add_caps(caps, reason)

    manifest = load_json(MANIFEST_JSON) if MANIFEST_JSON.is_file() else {'capabilities': []}
    cap_meta = {c['name']: c for c in manifest.get('capabilities', [])}

    installed: list[str] = []
    missing_auto: list[str] = []
    missing_manual: list[str] = []

    for cap in cap_order:
        meta = cap_meta.get(cap, {})
        verify_cmd = meta.get('verifyCommand')
        # The index is a discovery hint, not proof that a tool is still installed.
        avail = bool(verify_cmd and shutil.which(verify_cmd))
        if avail:
            installed.append(cap)
        elif meta.get('canAutoInstall'):
            missing_auto.append(cap)
        else:
            missing_manual.append(cap)

    bootstrap_cmd = (
        f"bash vendor/reverse-skill/skills/scripts/bootstrap-reverse.sh {' '.join(missing_auto)}"
        if missing_auto
        else ''
    )
    return {
        'project_root': str(project_root.resolve()),
        'signals': signals,
        'recommended': cap_order,
        'installed': installed,
        'missing_auto_installable': missing_auto,
        'missing_manual': missing_manual,
        'bootstrap_command': bootstrap_cmd,
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description='Emad Reverse code-enforced router and gate')
    sub = parser.add_subparsers(dest='cmd', required=True)

    p_route = sub.add_parser('route', help='Route a reverse/security/deconstruction task')
    p_route.add_argument('--hint', required=True)
    p_route.add_argument('--project-root', default='.')
    p_route.add_argument('--out-dir', default='')
    p_route.add_argument('--write-scope', action='store_true')
    p_route.add_argument('--json', action='store_true')

    p_ver = sub.add_parser('verify-case', help='Enforce scope.md and SHA-256 evidence fixity')
    p_ver.add_argument('case_root')
    p_ver.add_argument('--require-strict', action='store_true')
    p_ver.add_argument('--json', action='store_true')

    p_det = sub.add_parser('detect-tools', help='Detect project-relevant reverse tools')
    p_det.add_argument('--project-root', default='.')
    p_det.add_argument('--json', action='store_true')

    args = parser.parse_args(argv)

    if args.cmd == 'route':
        res = match_route(args.hint)
        proj = Path(args.project_root).resolve()
        if args.write_scope or args.out_dir:
            ts = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
            out_dir = Path(args.out_dir) if args.out_dir else proj / 'work' / f'master-route-{ts}'
            res['route_scope_path'] = str(write_route_scope(res, args.hint, proj, out_dir))
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            print(f"PRIMARY -> {res['primary_skill']} ({res['primary_route']}: {res['primary_label']})")
            print(f"EMAD_STAGE -> {res['emad_stage']} | confidence: {res['confidence']}")
            if 'route_scope_path' in res:
                print(f"WROTE -> {res['route_scope_path']}")
        return 0

    if args.cmd == 'verify-case':
        res = verify_case(Path(args.case_root), require_strict=args.require_strict)
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            print(f"{res['status']}: {res['case_root']}")
            for item in res['issues']:
                print(f"FAIL: {item}")
        return 0 if res['status'] == 'PASS' else 2

    if args.cmd == 'detect-tools':
        res = detect_tools(Path(args.project_root))
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            print('SIGNALS:', ', '.join(res['signals']) or '(none)')
            print('INSTALLED:', ', '.join(res['installed']) or '(none)')
            print('MISSING_AUTO:', ', '.join(res['missing_auto_installable']) or '(none)')
            if res['bootstrap_command']:
                print('BOOTSTRAP:', res['bootstrap_command'])
        return 0

    return 2


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1:]))

