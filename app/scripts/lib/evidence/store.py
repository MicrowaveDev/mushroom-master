"""All local mutations share the cache directory lock. Paths are repo-relative."""
import contextlib
import fcntl
import hashlib
import json
import math
import os
import stat
import sys
import subprocess
import re
import time
import uuid
from pathlib import Path
from .archive import TASKS, git, migration

CACHE = Path('.agent/cache')
RUNS = CACHE/'runs'
LOG = CACHE/'expiry'
DAY = 86400
FAILURES = {'failed', 'timedout', 'interrupted', 'unconfirmed'}
RECORD_ERRORS = (ValueError, KeyError, OSError, TypeError, AttributeError, RuntimeError, OverflowError)
LIMIT = 2_000_000_000
ELIGIBLE = {'expired reviewed capture', 'superseded draft', 'expired run'}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def safe(path):
    path = Path(path)
    check(not path.is_absolute() and '..' not in path.parts and path.parts[:1] == ('.agent',), path)
    check(path.resolve() == path.absolute() and not path.is_symlink(), path)
    return path


@contextlib.contextmanager
def locked(wait=False):
    for path in (CACHE.parent, CACHE, RUNS):
        safe(path).mkdir(exist_ok=True)
    fd = os.open(CACHE, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
        yield
    finally:
        os.close(fd)


def write(path, data):
    tmp = safe(path).with_name('.' + uuid.uuid4().hex)
    with tmp.open('x') as out:
        json.dump(data, out, sort_keys=True, indent=2)
        out.write('\n')
        out.flush()
        os.fsync(out)
    tmp.replace(path)


def read(path, default=None):
    return json.loads(safe(path).read_bytes()) if path.exists() else default


def fingerprint(fd, path):
    s = os.fstat(fd)
    check(stat.S_ISREG(s.st_mode) and s.st_nlink == 1, path)
    h = hashlib.sha256()
    for block in iter(lambda: os.read(fd, 1024*1024), b''):
        h.update(block)
    end = os.fstat(fd)
    check((s.st_size, s.st_mtime_ns) == (end.st_size, end.st_mtime_ns), path)
    return dict(path=str(path), sha256=h.hexdigest(), size=s.st_size, inode=s.st_ino,
                device=s.st_dev, mtime=s.st_mtime_ns)


def snapshot(path):
    fd = os.open(safe(path), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        return fingerprint(fd, path)
    finally:
        os.close(fd)


def tracked():
    names = set()
    for args in (('ls-files', '-z'), ('ls-tree', '-rz', '--name-only', 'HEAD')):
        names.update(git(*args, '--', '.agent').decode().split('\0'))
    return names


def receipts():
    if not safe(LOG).exists():
        return set()
    result = set()
    for batch in LOG.glob('*.json'):
        record = read(batch)
        check(record['id'] == batch.stem and record['files'], batch)
        for row in record['files']:
            check(re.fullmatch('[a-f0-9]{64}', row['sha256']), batch)
            result.add((row['path'], row['sha256']))
    return result


def verify_files(rows):
    expired = receipts()
    result = {}
    for name, sha in rows.items():
        path = safe(name)
        if path.exists():
            status = 'verified' if snapshot(path)['sha256'] == sha else 'corrupt'
        else:
            status = 'expired' if (name, sha) in expired else 'missing'
        result[name] = status
    return result


def pins():
    values = read(safe(CACHE/'pins.json'), [])
    check(isinstance(values, list) and all(isinstance(v, str) for v in values), 'invalid pins')
    return set(values)


def warn(message):
    print(f'evidence warning: {message}', file=sys.stderr)


def cache_size():
    size = 0
    for root, _, names in os.walk(CACHE, onerror=warn):
        for name in names:
            try:
                entry = (Path(root)/name).lstat()
                if stat.S_ISREG(entry.st_mode):
                    size += entry.st_size
            except OSError as error:
                warn(error)
    if size > LIMIT:
        warn(f'managed cache exceeds 2 GB ({size} bytes), inspect npm run evidence:status')
    return size


def retained(at, days):
    check(type(at) in (float, int) and math.isfinite(at) and at > 0, 'invalid retention timestamp')
    return at + days*DAY > time.time()


def inactive(pid, group=False):
    check(type(pid) is int and pid > 1, 'missing owner')
    try:
        os.kill(-pid if group else pid, 0)
    except ProcessLookupError:
        return True
    return False


def bundle(m):
    check(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.-]*', m['task']), 'task')
    return safe(Path('.agent/tasks')/m['task']/'manifest.json')


def authorize(m, seal, replacement):
    check(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.-]*', m['task']), 'task')
    if replacement:
        check(re.fullmatch('[a-f0-9]{32}', replacement), 'replacement')
        newer = read(RUNS/replacement/'manifest.json')
        check(newer and newer['run'] == replacement and newer['task'] == m['task'] and newer['ac'] == m['ac']
              and newer['started'] > m['started'] and newer['result'] == 'passed'
              and all(safe(name).is_relative_to(RUNS/replacement/'raw') for name in newer['files'])
              and set(verify_files(newer['files']).values()) == {'verified'}, 'invalid replacement')
        current = bundle(m)
        if current.exists():
            check(snapshot(current)['sha256'] == snapshot(RUNS/replacement/'manifest.json')['sha256'],
                  'review bundle differs from replacement')
    else:
        task = safe(Path('.agent/tasks')/m['task'])
        v = read(task/'verdict.json')
        check(v and v['verdict'] == 'PASS' and v['reviewer'] and v['manifestSha256'] == seal
              and v['criteria'][m['ac']]['status'] == 'PASS'
              and snapshot(task/'manifest.json')['sha256'] == seal, 'independent PASS required')
        for name in ('manifest.json','verdict.json','spec.md','evidence.json','evidence.md'):
            path = safe(task/name)
            check(git('show', 'HEAD:' + str(path)) == path.read_bytes(), path)


def routine(m):
    scratch = m.get('scratch')
    return m.get('ac') == 'regression' and (
        (scratch is None and m['task'] == 'playwright') or
        (scratch in ('home-field', 'artifact-thumbnails', 'forest-edge') and m['task'] == scratch))


def inventory(legacy, short=False, resolved=False):
    protected, index = pins(), tracked()
    if legacy:
        groups = list(migration(snapshot, index, protected))
        references = {f.get('replacement') for _, group in groups for f in group}
        for batch in safe(LOG).glob('*.json'):
            references.update(f.get('replacement') for f in read(batch)['files'])
        for reason, group in groups:
            if any(f['path'] in references for f in group):
                reason = 'draft replacement'
            yield reason, group
        return
    expired = receipts()
    for run in sorted(RUNS.iterdir()):
        try:
            reason, items = inspect_run(run, protected, index, expired, short, resolved)
        except RECORD_ERRORS as error:
            warn(f'keeping {run}: {error}')
            reason, items = 'damaged or unsafe run', [{'path': str(run)}]
        if items:
            yield reason, items


def inspect_run(run, protected, index, expired, short=False, resolved=False):
    kept = [{'path': str(run)}]
    manifest = safe(run/'manifest.json')
    m = read(manifest)
    state = read(run/'closed.json')
    if m is None:
        active = read(run/'active.json')
        check(state is None and active and active['run'] == run.name, 'missing manifest or active record')
        return ('stopped owner' if inactive(active['owner']) else 'active'), kept
    check(re.fullmatch('[a-f0-9]{32}', run.name) and m['run'] == run.name and
          isinstance(m['files'], dict) and m['purpose'] == 'temporary', manifest)
    if resolved and (not state or state.get('resolved') is not True):
        return None, []
    if state is None or run.name in protected or m['task'] in protected:
        return 'open or pinned', kept
    if all((name, sha) in expired and not os.path.lexists(name) for name, sha in m['files'].items()):
        return None, []
    reason = state['reason']
    check(reason in ('expired run', 'superseded draft', 'final acceptance'), manifest)
    if reason == 'final acceptance':
        check(not state.get('suite') and not state.get('resolved'), run)
    if state.get('resolved'):
        check(state['resolved'] is True and not state.get('suite') and not state.get('replacement')
              and reason == 'expired run' and m['result'] in FAILURES, run)
    elif not state.get('suite') and reason in ('expired run', 'final acceptance'):
        # Only close() creates this record, after verifying the committed PASS.
        check(m['result'] == 'passed' and not state.get('replacement')
              and state['seal'] == snapshot(manifest)['sha256'], run)
        return 'final acceptance', kept
    days = 7 if reason == 'expired run' else 2
    # Never infer a shorter review window from size or filenames. Older
    # manifests require an explicit operator preview for the new policy.
    if (state.get('suite') is True and not state.get('resolved') and
            reason == 'expired run' and m['result'] == 'passed' and routine(m)
            and ((short and m.get('scratch') is None) or m.get('retention', {}).get('afterCloseDays') == 1)):
        days = 1
    if state.get('resolved'):
        window = state.get('afterResolveDays', 7)
        check(type(window) is int and window in (1, 7), run)
        days = 0 if resolved else window
    within_window = retained(state['at'], days)
    if within_window:
        return 'within retention', kept
    check(state['seal'] == snapshot(manifest)['sha256'], manifest)
    if state.get('resolved'):
        check(not bundle(m).exists(), run)
    elif state.get('suite'):
        check(m['result'] == 'passed' and reason == 'expired run' and
              (m['task'] == 'playwright' or m.get('scratch') == m['task']) and not bundle(m).exists(), run)
    else:
        check(m['result'] == 'passed' and bool(state.get('replacement')) == (reason == 'superseded draft'), run)
        try:
            authorize(m, state['seal'], state.get('replacement'))
        except (ValueError, KeyError, OSError, TypeError, subprocess.CalledProcessError) as error:
            warn(f'keeping {run}: {error}')
            return 'review or replacement unavailable', kept
    items = []
    for name, sha in m['files'].items():
        path = safe(name)
        check(path.is_relative_to(run/'raw') and raw_file(path), path)
        if not path.exists() and (name, sha) in expired:
            continue
        f = snapshot(path)
        check(name not in index and sha == f['sha256'], name)
        items.append(f)
    return reason, items


def raw_file(path):
    return path.suffix in ('.png', '.json', '.jpg', '.webm') or (
        path.parts[:3] == RUNS.parts and len(path.parts) > 6 and path.parts[5] in ('results', 'forest-edge') and
        path.suffix in ('.sqlite', '.sqlite-shm', '.sqlite-wal', '.sqlite-journal', '.zip', '.md', '.txt', '.log', '.jpeg'))


def preview(legacy, short=False, resolved=False):
    files, kept = [], []
    for reason, group in inventory(legacy, short, resolved):
        for f in group:
            (files if reason in ELIGIBLE else kept).append(dict(f, reason=reason))
    from . import builds
    return dict(files=files, kept=kept, builds=[] if legacy or resolved else list(builds.preview()), legacy=legacy, root=os.getcwd(), revision=git('rev-parse','HEAD').decode().strip())


@contextlib.contextmanager
def parent_fd(path):
    fd = os.open('.', os.O_DIRECTORY)
    try:
        for part in path.parent.parts:
            child = os.open(part, os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def matches(item, fd, name):
    handle = os.open(name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW, dir_fd=fd)
    try:
        actual = fingerprint(handle, item['path'])
        check(all(item[k] == v for k, v in actual.items()), item['path'])
    finally:
        os.close(handle)


def recover(staging):
    # A committed batch owns the moved files. Otherwise put them back
    # without replacing anything recreated at their original names.
    check(staging.parent == CACHE and re.fullmatch('pending-[a-f0-9]{32}', staging.name), staging)
    if staging.exists():
        records = read(safe(staging)/'batch.json')
        if not records:
            check(not list(staging.iterdir()), 'incomplete staging ' + str(staging))
            staging.rmdir()
            return
        check(records['root'] == os.getcwd() and records['id'] == staging.name and records['files'], staging)
        index = tracked()
        check(not any(p.startswith(str(staging)+'/') for p in index), staging)
        receipt = safe(LOG/staging.with_suffix('.json').name)
        committed = receipt.exists()
        if committed:
            check(read(receipt) == records, receipt)
        conflicts = []
        with parent_fd(staging/'batch.json') as dest:
            for i, item in enumerate(records['files']):
                name = str(i)
                if not os.path.lexists(staging/name):
                    continue
                path = safe(item['path'])
                parts = path.parts
                check((parts[:2] == ('.agent','tasks') and parts[2] in TASKS and parts[3] == 'raw')
                      or (parts[:3] == RUNS.parts and parts[4] == 'raw'), path)
                check(raw_file(path), path)
                if not committed:
                    with parent_fd(path) as src:
                        try:
                            os.link(name, path.name, src_dir_fd=dest, dst_dir_fd=src, follow_symlinks=False)
                        except FileExistsError:
                            if not os.path.samestat(os.stat(name, dir_fd=dest, follow_symlinks=False),
                                                    os.stat(path.name, dir_fd=src, follow_symlinks=False)):
                                conflicts.append(str(path))
                                continue
                else:
                    matches(item, dest, name)
                os.unlink(name, dir_fd=dest)
        check(not conflicts, f'conflicting originals, retained in {staging}: {conflicts}')
        (staging/'batch.json').unlink()
        staging.rmdir()


def apply(plan):
    check(not list(CACHE.glob('pending-*')), 'pending transaction, use --recover')
    from . import builds
    for build in plan['builds']:
        builds.remove(build)
    if not plan['files']:
        return
    safe(LOG).mkdir(exist_ok=True)
    staging = CACHE/('pending-' + uuid.uuid4().hex)
    staging.mkdir(mode=0o700)
    batch = dict(id=staging.name, root=os.getcwd(), expiredAt=time.time(), files=plan['files'], revision=plan['revision'])
    write(staging/'batch.json', batch)
    try:
        with parent_fd(staging/'batch.json') as dest:
            for i, item in enumerate(batch['files']):
                path = safe(item['path'])
                with parent_fd(path) as src:
                    os.rename(path.name, str(i), src_dir_fd=src, dst_dir_fd=dest)
                matches(item, dest, str(i))
        check(not ({f['path'] for f in batch['files']} & tracked()), 'new tracked files')
        check(git('rev-parse','HEAD').decode().strip() == plan['revision'], 'revision changed')
        check(not any(os.path.lexists(f['path']) for f in batch['files']), 'original recreated')
        # Atomic expiry point for the complete batch, before any unlink.
        write(LOG/(staging.name + '.json'), batch)
    finally:
        recover(staging)


def automatic():
    cache_size()
    try:
        plan = preview(False)
    except RECORD_ERRORS as error:
        warn(f'automatic cleanup skipped: {error}')
        return
    if plan['files'] or plan['builds']:
        apply(plan)
