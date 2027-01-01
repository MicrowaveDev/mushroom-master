"""Mushroom Playwright captures and legacy task decisions."""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'lib'))
from evidence import builds, store
from evidence.archive import decision, git
from evidence.store import (authorize, CACHE, RUNS, apply, automatic, check, locked, pins, preview,
                            read, recover, safe, snapshot, verify_files, write)


def ident(value):
    check(value and re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}', value), 'invalid task/run')
    return value


def revision():
    return git('rev-parse', 'HEAD').decode().strip()


def begin(scratch=None, run_id=None):
    automatic()
    check(scratch in (None, 'home-field', 'artifact-thumbnails', 'forest-edge'), 'unknown scratch')
    check(run_id is None or re.fullmatch('[a-f0-9]{32}', run_id), 'invalid run id')
    run = RUNS/(run_id or uuid.uuid4().hex)
    run.mkdir()
    (run/'raw').mkdir()
    record = dict(
        task=ident(os.getenv('EVIDENCE_TASK') or scratch or 'playwright'),
        owner=os.getppid(), scratch=scratch, revision=revision(), started=time.time(), run=run.name,
        ac=os.getenv('EVIDENCE_AC', 'regression'), purpose='temporary',
        command=os.getenv('EVIDENCE_COMMAND') or 'npm run ' + os.getenv('npm_lifecycle_event', 'game:test:e2e'),
        retention={'afterCloseDays': 7, 'afterReplacementHours': 48})
    if run_id and not scratch:
        record['sequence'] = int(os.getenv('MUSHROOM_SEQUENCE', '0'))
    write(run/'active.json', record)
    print(run.name)


def finish(run, result, abandoned=False):
    path = run/'manifest.json'
    check(not path.exists() and result in store.FAILURES | {'passed'}, result)
    m = read(run/'active.json')
    check(m['run'] == run.name, run)
    files = {}
    for p in sorted(safe(run/'raw').rglob('*')):
        if not safe(p).is_dir():
            files[str(p)] = snapshot(p)['sha256']
    check(abandoned or m['revision'] == revision(), 'revision changed')
    if result == 'passed' and store.routine(m):
        m['retention']['afterCloseDays'] = 1
    if m['task'] != 'playwright' and m['task'] != m.get('scratch'):
        m['retention']['afterCloseDays'] = None
    write(path, dict(m, files=files, result=result, ended=time.time()))
    seal = snapshot(path)['sha256']
    if result == 'passed' and (m['task'] == 'playwright' or m['task'] == m.get('scratch')):
        write(run/'closed.json', dict(at=time.time(), seal=seal,
              reason='expired run', suite=True))
    automatic()
    if m.get('sequence'):
        print(seal)


def verify(args):
    target = ident(args.target)
    if args.history:
        task = Path('.agent/tasks')/target
        if not safe(task/'manifest.json').exists():
            result, rows, seal = decision(target)
            print(json.dumps(dict(decision=result, seal=seal, entries=len(rows), bytesChecked=False)))
            return
        verdict = read(task/'verdict.json')
        manifest = task/'manifest.json'
        check(verdict['manifestSha256'] == snapshot(manifest)['sha256'], 'decision mismatch')
        for f in (manifest, task/'verdict.json'):
            check(git('show', 'HEAD:' + str(f)) == f.read_bytes(), 'uncommitted history')
        print(json.dumps(dict(decision=verdict['verdict'], bytesChecked=False)))
        return
    task_manifest = safe(Path('.agent/tasks')/target/'manifest.json')
    run = RUNS/target
    if task_manifest.exists():
        target = ident(read(task_manifest)['run'])
        run = RUNS/target
    m = read(run/'manifest.json') or read(task_manifest)
    if m:
        check(m['run'] == target and m['files'], 'empty or invalid run')
        bundle = safe(Path('.agent/tasks')/ident(m['task'])/'manifest.json')
        if bundle.exists() and read(bundle)['run'] == target:
            if (run/'manifest.json').exists():
                check(snapshot(bundle)['sha256'] == snapshot(run/'manifest.json')['sha256'], 'seal mismatch')
            verdict = read(bundle.parent/'verdict.json')
            if verdict:
                check(verdict['manifestSha256'] == snapshot(bundle)['sha256'], 'decision mismatch')
        rows = m['files']
    else:
        _, rows, _ = decision(target)
        rows = {k:v for k,v in rows.items() if k.startswith(f'.agent/tasks/{target}/raw/')}
        check(rows, 'no local raw records')
    statuses = verify_files(rows)
    print(json.dumps(dict(counts=Counter(statuses.values()), files=statuses)))
    check(set(statuses.values()) == {'verified'}, 'current bytes unavailable or changed')


def close(run, replacement):
    manifest = run/'manifest.json'
    m = read(manifest)
    check(m and m['result'] == 'passed' and m['files'] and not (run/'closed.json').exists(), run)
    check(set(verify_files(m['files']).values()) == {'verified'}, 'incomplete run')
    seal = snapshot(manifest)['sha256']
    authorize(m, seal, replacement)
    write(run/'closed.json', dict(at=time.time(), seal=seal, replacement=replacement,
          reason='superseded draft' if replacement else 'final acceptance'))
    automatic()


def resolve(run):
    check(re.fullmatch('[a-f0-9]{32}', run.name) and not (run/'closed.json').exists(), run)
    m = read(run/'manifest.json')
    if m is None:
        m = read(run/'active.json')
        check(m and store.inactive(m['owner']), 'owner still active')
        if m.get('scratch') == 'forest-edge':
            check(store.inactive(read(run/'child.json'), group=True), 'preview still active')
        check(not store.bundle(m).exists() and not {run.name, m['task']} & pins(), 'protected')
        finish(run, 'interrupted', abandoned=True)
        m = read(run/'manifest.json')
    check(m['run'] == run.name and m['result'] in store.FAILURES and
          not store.bundle(m).exists() and not {run.name, m['task']} & pins(), 'protected')
    check(all(v == 'verified' for v in verify_files(m['files']).values()), 'incomplete run')
    write(run/'closed.json', dict(at=time.time(), seal=snapshot(run/'manifest.json')['sha256'],
          reason='expired run', resolved=True, afterResolveDays=1))


def status():
    runs = {}
    for run in RUNS.iterdir():
        try:
            runs[run.name] = read(run/'closed.json') or (read(run/'manifest.json') or {}).get('result', 'open')
        except store.RECORD_ERRORS as error:
            store.warn(f'{run}: {error}')
            runs[run.name] = 'damaged'
    size = store.cache_size()
    print(json.dumps(dict(bytes=size, overBudget=size > store.LIMIT, pins=sorted(pins()), runs=runs)))


def cleanup(args):
    store.cache_size()
    report = CACHE/('migration.json' if args.legacy else 'cleanup.json')
    plan = preview(args.legacy, args.routine, args.resolved)
    if args.resolved:
        plan['resolved'] = True
    if args.routine:
        plan['routine'] = True
    if args.dry_run:
        write(report, plan)
    else:
        check(read(report) == plan, 'preview missing or stale, repeat dry-run')
        apply(plan)
    print(json.dumps(dict(report=str(report), builds=len(plan['builds']), files=len(plan['files']),
          bytes=sum(f['size'] for f in plan['files']), kept=Counter(f['reason'] for f in plan['kept']))))


def main():
    # Private read-only bridge. Never enter locked(), which can initialize the cache.
    if sys.argv[1:2] == ['pair']:
        from evidence.comparison import pair
        try:
            print(json.dumps(pair(*sys.argv[2:])))
        except (OSError, KeyError, TypeError, ValueError, AttributeError) as error:
            reason = str(error) if type(error) is ValueError else 'missing, linked or malformed evidence'
            print(json.dumps(dict(error=reason)))
        return
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices='discard-build reserve begin prepare build resolve finish status verify close replace pin cleanup'.split())
    parser.add_argument('target', nargs='?')
    parser.add_argument('value', nargs='?')
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument('--legacy', action='store_true')
    scope.add_argument('--resolved', action='store_true', help='expire only explicitly resolved failures now')
    scope.add_argument('--routine', action='store_true', help='include older default passing regressions after 24 hours')
    modes = parser.add_mutually_exclusive_group()
    for flag in ('dry-run','apply','recover','history','fresh'):
        modes.add_argument('--'+flag, action='store_true')
    args = parser.parse_intermixed_args()
    if args.action == 'prepare' and not CACHE.exists():
        return
    check(Path(git('rev-parse','--show-toplevel').decode().strip()).resolve() == Path.cwd(), 'use repo root')
    if args.action == 'verify' and args.fresh:
        subprocess.run(['npm','run','game:test:e2e'], check=True)
        return
    with locked(wait=args.action in ('reserve', 'begin', 'finish', 'build', 'discard-build')):
        if args.action == 'discard-build':
            builds.finish_owned(args.target)
        elif args.action == 'reserve':
            sequence = read(CACHE/'sequence.json', 0) + 1
            write(CACHE/'sequence.json', sequence)
            print(sequence)
        elif args.action == 'begin':
            begin(None if args.target == 'suite' else args.target, args.value)
        elif args.action == 'build':
            if args.value:
                automatic()
                builds.register(args.target, args.value)
            else:
                builds.seal(args.target)
        elif args.action == 'prepare':
            automatic()
        elif args.action == 'resolve':
            resolve(RUNS/ident(args.target))
        elif args.action == 'status':
            status()
        elif args.action == 'cleanup':
            if args.recover:
                recover(CACHE/ident(args.target))
                return
            check(args.dry_run or args.apply, 'choose --dry-run or --apply')
            cleanup(args)
        elif args.action == 'pin':
            write(CACHE/'pins.json', sorted(pins() | {ident(args.target)}))
        elif args.action == 'verify':
            verify(args)
        elif args.action == 'finish':
            finish(RUNS/ident(args.target), args.value)
        else:
            close(RUNS/ident(args.target), ident(args.value) if args.action == 'replace' else None)


if __name__ == '__main__':
    main()
