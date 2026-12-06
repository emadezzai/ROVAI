#!/usr/bin/env python3
"""Append-only skill timing log. Actual durations and human estimates stay separate."""
import argparse
import csv
from datetime import datetime, timezone
import fcntl
import io
import json
import math
from pathlib import Path
import uuid


def now():
    return datetime.now(timezone.utc)


def timestamp(value):
    result = datetime.fromisoformat(value)
    if result.tzinfo is None:
        raise ValueError('timestamps must include a timezone')
    return result


def load(events):
    sessions = {}
    for event in events:
        key, kind = event['id'], event['event']
        at = timestamp(event['at'])
        if kind == 'start':
            if key in sessions:
                raise ValueError('duplicate session ID')
            if any(not isinstance(event.get(field), str) or not event[field].strip()
                   for field in ('task', 'skill', 'owner')):
                raise ValueError('task, skill and owner must be nonempty text')
            if event['actor'] not in ('ai', 'human'):
                raise ValueError('actor must be ai or human')
            parent = event.get('parent')
            if parent and (parent not in sessions or sessions[parent]['state'] == 'stopped'):
                raise ValueError('parent must be an existing unfinished session')
            if parent and at < sessions[parent]['last']:
                raise ValueError('child must start after its parent')
            estimate = event.get('human_estimate_minutes')
            if estimate is not None:
                source = event.get('estimate_source')
                if (type(estimate) not in (int, float) or not math.isfinite(estimate)
                        or estimate < 0 or not isinstance(source, str) or not source.strip()):
                    raise ValueError('human estimate must be finite, nonnegative and have a source')
            sessions[key] = dict(event, state='running', last=at, active_start=at, intervals=[])
            continue
        if key not in sessions:
            raise ValueError('unknown session ID')
        session = sessions[key]
        if at < session['last']:
            raise ValueError('clock moved backwards')
        state = session['state']
        if kind == 'pause' and state == 'running':
            session['intervals'].append((session['active_start'], at))
            session['state'] = 'paused'
        elif kind == 'resume' and state == 'paused':
            session['active_start'] = at
            session['state'] = 'running'
        elif kind == 'stop' and state in ('running', 'paused'):
            if any(s.get('parent') == key and s['state'] != 'stopped' for s in sessions.values()):
                raise ValueError('stop unfinished children first')
            if state == 'running':
                session['intervals'].append((session['active_start'], at))
            session['state'] = 'stopped'
            session['ended_at'] = event['at']
        else:
            raise ValueError('invalid transition: ' + state + ' -> ' + kind)
        session['last'] = at
    return sessions


def read_events(stream):
    return [json.loads(line) for line in stream if line.strip()]


def append_event(path, kind, **values):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('a+', encoding='utf-8') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        stream.seek(0)
        original = stream.read()
        events = read_events(io.StringIO(original))
        event = dict(values, event=kind, at=now().isoformat())
        if kind == 'start':
            event['id'] = str(uuid.uuid4())
        load(events + [event])  # Validate before appending; preserve invalid files.
        stream.seek(0, 2)
        if original and not original.endswith('\n'):
            stream.write('\n')
        stream.write(json.dumps(event, ensure_ascii=False, allow_nan=False) + '\n')
        stream.flush()
        return event


def union(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]))
        else:
            merged.append((start, end))
    return merged


def seconds(intervals):
    return sum((end - start).total_seconds() for start, end in union(intervals))


def summarize(path):
    with Path(path).open(encoding='utf-8') as stream:
        fcntl.flock(stream, fcntl.LOCK_SH)
        sessions = load(read_events(stream))
    snapshot = now()
    active = {}
    for key, session in sessions.items():
        intervals = list(session['intervals'])
        if session['state'] == 'running':
            if snapshot < session['last']:
                raise ValueError('clock moved backwards')
            intervals.append((session['active_start'], snapshot))
        active[key] = union(intervals)
    rows = []
    for key, session in sessions.items():
        descendants = []
        for child, item in sessions.items():
            parent = item.get('parent')
            while parent:
                if parent == key:
                    descendants.extend(active[child])
                    break
                parent = sessions[parent].get('parent')
        overlap = [(max(a, c), min(b, d)) for a, b in active[key]
                   for c, d in union(descendants) if max(a, c) < min(b, d)]
        elapsed = seconds(active[key])
        rows.append({
            'id': key, 'parent': session.get('parent') or '',
            'task': session['task'], 'skill': session['skill'], 'owner': session['owner'],
            'actor': session['actor'], 'state': session['state'],
            'started_at': session['at'], 'ended_at': session.get('ended_at', ''),
            'active_seconds': elapsed, 'exclusive_seconds': elapsed - seconds(overlap),
            'human_estimate_minutes': session.get('human_estimate_minutes'),
            'estimate_source': session.get('estimate_source') or '',
            'estimate_status': 'missing' if session.get('human_estimate_minutes') is None else 'provided',
        })
    estimate_total = 0
    for session in sessions.values():
        if session.get('human_estimate_minutes') is None:
            continue
        parent = session.get('parent')
        while parent and sessions[parent].get('human_estimate_minutes') is None:
            parent = sessions[parent].get('parent')
        if not parent:
            estimate_total += session['human_estimate_minutes']
    totals = {actor + '_wall_seconds': seconds([interval for key, item in sessions.items()
              if item['actor'] == actor for interval in active[key]]) for actor in ('ai', 'human')}
    totals['overall_wall_seconds'] = seconds([interval for intervals in active.values() for interval in intervals])
    totals['human_estimate_minutes'] = estimate_total
    totals['missing_human_estimate_count'] = sum(row['estimate_status'] == 'missing' for row in rows)
    totals['unfinished_session_count'] = sum(row['state'] != 'stopped' for row in rows)
    return {'as_of': snapshot.isoformat(), 'sessions': rows, 'totals': totals,
            'complete': not (totals['missing_human_estimate_count'] or totals['unfinished_session_count']),
            'notes': 'Wall totals use interval union, not sums. Exclusive time excludes nested children. Human estimates are estimates, never actual hours; estimated ancestors cover descendants. Running rows are provisional; missing estimates and unfinished spans make the report incomplete.'}


def safe_cell(value):
    if isinstance(value, str) and value.lstrip().startswith(('=', '+', '-', '@', '\t', '\r')):
        return "'" + value
    return value


def csv_report(report):
    output = io.StringIO(newline='')
    fields = ['id', 'parent', 'task', 'skill', 'owner', 'actor', 'state', 'started_at',
              'ended_at', 'active_seconds', 'exclusive_seconds', 'human_estimate_minutes', 'estimate_source', 'estimate_status']
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for row in report['sessions']:
        writer.writerow({key: safe_cell(value) for key, value in row.items()})
    return output.getvalue()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--file', default='emad-project/timesheet.jsonl')
    commands = parser.add_subparsers(dest='command', required=True)
    start = commands.add_parser('start')
    for field in ('task', 'skill', 'owner'):
        start.add_argument('--' + field, required=True)
    start.add_argument('--actor', choices=('ai', 'human'), default='ai')
    start.add_argument('--parent')
    start.add_argument('--human-estimate-minutes', type=float)
    start.add_argument('--estimate-source')
    for command in ('pause', 'resume', 'stop'):
        commands.add_parser(command).add_argument('id')
    report = commands.add_parser('report')
    report.add_argument('--format', choices=('json', 'csv'), default='json')
    args = vars(parser.parse_args(argv))
    path, command = args.pop('file'), args.pop('command')
    try:
        if command == 'report':
            data = summarize(path)
            print(csv_report(data) if args['format'] == 'csv' else json.dumps(data, ensure_ascii=False, indent=2), end='\n')
        else:
            print(json.dumps(append_event(path, command, **args), ensure_ascii=False))
    except (ValueError, KeyError, TypeError, OSError) as exc:
        parser.exit(2, 'timesheet: ' + str(exc) + '\n')


if __name__ == '__main__':
    main()
