#!/usr/bin/env python3
"""Refresh an existing library item without replacing its identity or completed chapters."""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path


def load(path, default=None):
    return json.loads(path.read_text(encoding='utf-8')) if path.is_file() else default


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def resolve_item(root: Path, name: str) -> Path:
    matches = []
    for manifest in root.glob('[0-9][0-9][0-9]-*/manifest.json'):
        m = load(manifest, {})
        names = [manifest.parent.name, m.get('id', ''), m.get('title', ''),
                 m.get('title_ar', ''), m.get('source_ref', ''), *m.get('aliases', [])]
        if name.strip().casefold() in [str(n).strip().casefold() for n in names if n]:
            matches.append(manifest.parent)
    if len(matches) != 1:
        raise ValueError('No matching book; provide its exact title or saved source URL.' if not matches else
                         'Ambiguous book name: ' + ', '.join(p.name for p in matches))
    return matches[0]


def fingerprint(work, ch):
    return ch.get('source_fingerprint') or hashlib.sha256((work / ch['file']).read_bytes()).hexdigest()


def merge_extraction(work: Path, fresh: Path) -> dict:
    """Stage all writes, then swap work directories; retain a complete rollback copy."""
    old = load(work / 'chapters.json', [])
    incoming = load(fresh / 'chapters.json', [])
    meta = load(fresh / 'meta.json', {})
    if not incoming:
        raise ValueError('Empty source extraction; existing book was preserved.')
    playlist = meta.get('source_type') == 'playlist'
    if playlist and any(not c.get('source_id') for c in old + incoming):
        raise ValueError('Legacy playlist has no video identities. Map existing chapters to source_id before updating; book preserved.')
    identity = lambda ch: str(ch.get('source_id') or ch['id'])
    if (len({identity(c) for c in incoming}) != len(incoming) or
            len({identity(c) for c in old}) != len(old)):
        raise ValueError('Duplicate source identities; book preserved.')
    known = {identity(c): c for c in old}
    next_id = max((c['id'] for c in old), default=0)
    report = {'added': [], 'changed': [], 'unchanged': [], 'unavailable': []}
    progress = load(work / 'progress.json', {})
    images = load(work / 'images.json', [])
    codes = load(work / 'code.json', [])
    image_num = max((int(x['id'].split('-')[-1]) for x in images), default=0)
    code_num = max((int(x['id'].split('-')[-1]) for x in codes), default=0)
    fresh_images = {x['id']: x for x in load(fresh / 'images.json', [])}
    fresh_codes = {x['id']: x for x in load(fresh / 'code.json', [])}
    stage = Path(tempfile.mkdtemp(prefix=work.name + '-update-', dir=work.parent))
    try:
        shutil.copytree(work, stage, dirs_exist_ok=True)
        merged = []
        replaced_ids = set()
        for raw in incoming:
            source_id = identity(raw)
            previous = known.get(source_id)
            if previous and fingerprint(work, previous) == fingerprint(fresh, raw):
                kept = copy.deepcopy(previous)
                for key in ('source_position', 'source_title', 'source_url'):
                    if key in raw:
                        kept[key] = raw[key]
                merged.append(kept)
                report['unchanged'].append(kept['id'])
                continue
            ch = copy.deepcopy(raw)
            if previous:
                cid = previous['id']
                replaced_ids.add(cid)
                report['changed'].append(cid)
                for path in (stage / 'content').glob(f'ch-{cid:02d}*.json'):
                    if re.fullmatch(rf'ch-{cid:02d}(?:\.part\d+)?\.json', path.name):
                        path.unlink()
            else:
                next_id += 1
                cid = next_id
                report['added'].append(cid)
            original_id = ch['id']
            ch['id'] = cid
            ch['file'] = f'chapters/ch-{cid:02d}.md'
            ch.pop('key', None)
            replacements = {}
            for section in ch['sections']:
                before = section['id']
                after = f"{cid}.{before.split('.', 1)[1]}"
                replacements[f'[{before}]'] = f'[{after}]'
                section['id'] = after
                for kind, records in (('images', fresh_images), ('code', fresh_codes)):
                    ids = []
                    for identifier in section[kind]:
                        if identifier not in replacements:
                            record = copy.deepcopy(records[identifier])
                            if kind == 'images':
                                image_num += 1
                                new = f'img-{image_num:04d}'
                                src = fresh / record['file']
                                suffix = Path(record['file']).suffix
                                record['file'] = f'images/{new}{suffix}'
                                (stage / 'images').mkdir(exist_ok=True)
                                shutil.copy2(src, stage / record['file'])
                                images.append(record)
                            else:
                                code_num += 1
                                new = f'code-{code_num:04d}'
                                codes.append(record)
                            record.update(id=new, chapter=cid, section=after)
                            replacements[identifier] = new
                        ids.append(replacements[identifier])
                    section[kind] = ids
            markdown = (fresh / raw['file']).read_text(encoding='utf-8')
            replacements[f'# [{original_id}]'] = f'# [{cid}]'
            # One simultaneous replacement avoids collisions between old and new IDs.
            if replacements:
                pattern = '|'.join(re.escape(k) for k in sorted(replacements, key=len, reverse=True))
                markdown = re.sub(pattern, lambda m: replacements[m.group()], markdown)
            (stage / ch['file']).parent.mkdir(exist_ok=True)
            (stage / ch['file']).write_text(markdown, encoding='utf-8')
            progress[str(cid)] = 'pending'
            merged.append(ch)
        incoming_ids = {identity(c) for c in incoming}
        for ch in old:
            if identity(ch) not in incoming_ids:
                merged.append(ch)
                report['unavailable'].append(ch['id'])
        # Remove obsolete records only for rebuilt chapters; retained chapters keep their asset IDs.
        images = [x for x in images if x.get('chapter') not in replaced_ids or
                  any(x['id'] in s['images'] for c in merged if c['id'] in replaced_ids for s in c['sections'])]
        codes = [x for x in codes if x.get('chapter') not in replaced_ids or
                 any(x['id'] in s['code'] for c in merged if c['id'] in replaced_ids for s in c['sections'])]
        merged.sort(key=lambda c: c['id'])
        dropped = load(stage / 'dropped.json', {})
        if replaced_ids and isinstance(dropped, dict):
            old_assets = {x['id'] for name in ('images.json', 'code.json')
                          for x in load(work / name, []) if x.get('chapter') in replaced_ids}
            dropped = {k: v for k, v in dropped.items() if k not in old_assets and
                       not any(k == str(cid) or k.startswith(str(cid) + '.') for cid in replaced_ids)}
            save(stage / 'dropped.json', dropped)
        meta['chapters'] = len(merged)
        if 'videos' in meta:
            chapters_by_source = {identity(c): c for c in merged}
            for video in meta['videos']:
                if str(video.get('id')) in chapters_by_source:
                    video['chapter_id'] = chapters_by_source[str(video['id'])]['id']
        for name, value in [('chapters.json', merged), ('images.json', images), ('code.json', codes),
                            ('meta.json', meta), ('progress.json', progress), ('update-report.json', report)]:
            save(stage / name, value)
        lines = [f"# Book map: {meta.get('title', '')}", '',
                 '| # | Chapter | Source | State |', '|---|---|---|---|']
        lines.extend(f"| {c['id']} | {c['title']} | {c.get('source_url', '')} | {progress.get(str(c['id']), 'pending')} |" for c in merged)
        (stage / 'book-map.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
        backup = work.with_name(work.name + '-backup-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%f'))
        work.rename(backup)
        try:
            stage.rename(work)
        except BaseException:
            backup.rename(work)
            raise
        report['backup'] = str(backup)
        return report
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('name', help='Exact saved title, Arabic title, alias, folder or source URL')
    ap.add_argument('--root', type=Path, default=Path.home() / 'Desktop' / 'Library')
    ap.add_argument('--source', help='Explicitly replace the saved source URL')
    args = ap.parse_args()
    try:
        site = resolve_item(args.root.expanduser(), args.name)
        m = load(site / 'manifest.json', {})
        source = args.source or m.get('source_ref')
        if not source or not m.get('book_work'):
            raise ValueError('Saved source_ref/book_work missing; provide source or restore the work directory.')
        work = Path(m['book_work']).expanduser()
        if not (work / 'chapters.json').is_file():
            raise ValueError('Saved work directory is unavailable; existing book preserved.')
        with tempfile.TemporaryDirectory(prefix='book-source-update-') as tmp:
            fresh = Path(tmp)
            command = [sys.executable, str(Path(__file__).with_name('source_extract.py')), source,
                       '--out', str(fresh), '--title', m.get('title', site.name)]
            if not args.source and m.get('source_type'):
                command += ['--type', m['source_type']]
            subprocess.run(command, check=True)
            report = merge_extraction(work, fresh)
        if args.source:
            m['source_ref'] = args.source
        m['updated_at'] = datetime.now(timezone.utc).isoformat()
        save(site / 'manifest.json', m)
        print(json.dumps({'site_dir': str(site), 'work_dir': str(work), **report}, ensure_ascii=False))
        return 0
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
