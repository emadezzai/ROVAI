"""Make one skill set work in Claude Code, Codex, Devin and Antigravity.

Single source of truth: `.agents/skills/<name>/SKILL.md` (open Agent Skills format) + `AGENTS.md`.
  - Codex:        reads AGENTS.md and .agents/skills natively.
  - Devin:        reads AGENTS.md (first 16 KiB only) and .agents/skills natively.
  - Antigravity:  reads AGENTS.md and .agents/skills natively; slash workflows from .agents/workflows/*.md.
  - Claude Code:  reads CLAUDE.md and .claude/skills; we symlink .claude/skills/<name> -> .agents/skills/<name>.

Usage (from a project root):
  python3 tools/agents_setup.py install     # create Claude symlinks + Antigravity workflows (idempotent, never overwrites foreign files)
  python3 tools/agents_setup.py check       # per-agent PASS/WARN/FAIL; exit 1 on FAIL
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

MARK = '<!-- emad-workflow-kit: generated -->'
DEVIN_LIMIT = 16 * 1024
CODEX_LIMIT = 32 * 1024
DESC_LIMIT = 1024
WORKFLOWS = {
    'emad-status': ('Show Emad workflow state and the next command', [
        'Run `python3 tools/emad.py status` and report each FAIL with its fix in plain English.',
        'If BLOCKED, run the `emad-setup` skill until status prints READY.']),
    'emad-ask': ('Route any request through the Emad workflow', [
        'Run `python3 tools/emad.py route "<the request>"`.',
        'Run the printed `recall` command and read the matching memories.',
        'Execute the skill named in `stage` (follow `reverse_required` and `fix_track`).']),
    'emad-design': ('Stage 01: interview and write the feature design', [
        'Run `python3 tools/emad.py enter design <NNN-slug>` and obey BLOCKED.',
        'Follow `.agents/skills/emad-01-design/SKILL.md`.']),
    'emad-plan': ('Stage 02: architecture, verification plan and task cards', [
        'Run `python3 tools/emad.py enter plan <NNN-slug>` and obey BLOCKED.',
        'Follow `.agents/skills/emad-02-plan/SKILL.md`.']),
    'emad-action': ('Stage 03: implement, verify with real evidence, finish gate', [
        'Run `python3 tools/emad.py enter action <NNN-slug>` and obey BLOCKED.',
        'Start the live app once: `python3 tools/devloop.py start` (never package the app to verify).',
        'Follow `.agents/skills/emad-03-action/SKILL.md`; finish only when `python3 tools/emad.py finish <NNN-slug>` prints READY.']),
}


def skills(root: Path) -> list[Path]:
    d = root / '.agents' / 'skills'
    return sorted(p for p in d.iterdir() if (p / 'SKILL.md').is_file()) if d.is_dir() else []


def frontmatter(p: Path) -> dict:
    m = re.match(r'---\n(.*?)\n---', p.read_text(encoding='utf-8'), re.S)
    out = {}
    for line in (m.group(1).splitlines() if m else []):
        k, _, v = line.partition(':')
        out[k.strip()] = v.strip().strip('"')
    return out


def install(root: Path) -> list[str]:
    log = []
    cdir = root / '.claude' / 'skills'
    cdir.mkdir(parents=True, exist_ok=True)
    for s in skills(root):
        link = cdir / s.name
        rel = os.path.relpath(s, cdir)
        if link.is_symlink():
            if os.readlink(link) != rel:
                link.unlink()
                link.symlink_to(rel, target_is_directory=True)
                log.append(f'relinked .claude/skills/{s.name}')
            continue
        if link.exists():
            log.append(f'SKIP .claude/skills/{s.name}: a real folder already exists (not ours); merge by hand')
            continue
        try:
            link.symlink_to(rel, target_is_directory=True)
            log.append(f'linked .claude/skills/{s.name} -> {rel}')
        except OSError as exc:  # e.g. Windows without symlink rights
            log.append(f'FAIL .claude/skills/{s.name}: {exc} (enable Developer Mode or copy the folder)')
    for link in cdir.iterdir():  # prune our dangling links (removed skills)
        if link.is_symlink() and not link.exists() and '.agents/skills' in os.readlink(link):
            link.unlink()
            log.append(f'pruned dangling .claude/skills/{link.name}')
    wdir = root / '.agents' / 'workflows'
    wdir.mkdir(parents=True, exist_ok=True)
    for name, (desc, steps) in WORKFLOWS.items():
        p = wdir / f'{name}.md'
        if p.is_file() and MARK not in p.read_text(encoding='utf-8'):
            log.append(f'SKIP .agents/workflows/{name}.md: owner-written file exists')
            continue
        body = f'---\ndescription: {desc}\n---\n{MARK}\n\n' + '\n'.join(f'{i}. {s}' for i, s in enumerate(steps, 1)) + '\n'
        if not p.is_file() or p.read_text(encoding='utf-8') != body:
            p.write_text(body, encoding='utf-8')
            log.append(f'wrote .agents/workflows/{name}.md')
    return log


def check(root: Path) -> list[tuple[str, str, str]]:
    rows = []
    sk = skills(root)
    bad = []
    for s in sk:
        fm = frontmatter(s / 'SKILL.md')
        if fm.get('name') != s.name:
            bad.append(f'{s.name}: frontmatter name {fm.get("name")!r} differs from folder')
        if not fm.get('description') or len(fm.get('description', '')) > DESC_LIMIT:
            bad.append(f'{s.name}: description missing or > {DESC_LIMIT} chars')
    rows.append(('all', 'FAIL' if bad else 'PASS', '; '.join(bad[:4]) or f'{len(sk)} skills in .agents/skills (Agent Skills format)'))
    agents_md = root / 'AGENTS.md'
    data = agents_md.read_bytes() if agents_md.is_file() else b''
    has_block = b'**Emad workflow:**' in data
    pos = data.find(b'**Emad workflow:**')
    rows.append(('codex', 'PASS' if has_block and len(data) <= CODEX_LIMIT else 'WARN' if has_block else 'FAIL',
                 'AGENTS.md has the Emad block' + (f' but is {len(data)} bytes (> 32 KiB default; raise project_doc_max_bytes)' if len(data) > CODEX_LIMIT else '')
                 if has_block else 'AGENTS.md missing the Emad block (run install.sh)'))
    rows.append(('devin', 'PASS' if has_block and 0 <= pos < DEVIN_LIMIT - 2000 else 'WARN' if has_block else 'FAIL',
                 'Emad block inside the first 16 KiB Devin reads' if has_block and pos < DEVIN_LIMIT - 2000
                 else 'Emad block starts past ~14 KiB: Devin truncates AGENTS.md at 16 KiB; move it to the top' if has_block else 'AGENTS.md missing the Emad block'))
    wf = [n for n in WORKFLOWS if (root / '.agents' / 'workflows' / f'{n}.md').is_file()]
    rows.append(('antigravity', 'PASS' if has_block and len(wf) == len(WORKFLOWS) else 'WARN',
                 f'AGENTS.md + .agents/skills + {len(wf)}/{len(WORKFLOWS)} slash workflows (/emad-ask, /emad-action, ...)'))
    claude_md = root / 'CLAUDE.md'
    cblock = claude_md.is_file() and '**Emad workflow:**' in claude_md.read_text(encoding='utf-8', errors='ignore')
    linked = [s.name for s in sk if (root / '.claude' / 'skills' / s.name).resolve() == s.resolve()]
    rows.append(('claude-code', 'PASS' if cblock and len(linked) == len(sk) else 'WARN' if cblock or linked else 'FAIL',
                 f'CLAUDE.md block: {"yes" if cblock else "no"}; .claude/skills links: {len(linked)}/{len(sk)}'
                 + ('' if len(linked) == len(sk) else ' (run python3 tools/agents_setup.py install)')))
    return rows


def main(argv: list[str]) -> int:
    root = Path.cwd()
    sub = argv[0] if argv else 'check'
    if sub == 'install':
        for line in install(root):
            print(line)
        sub = 'check'
    if sub == 'check':
        rows = check(root)
        for agent, status, detail in rows:
            print(f'{status:5s} {agent:12s} {detail}')
        return 1 if any(s == 'FAIL' for _, s, _ in rows) else 0
    print(__doc__)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
