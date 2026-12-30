"""All local mutations share the cache directory lock. Paths are repo-relative."""
import contextlib
import fcntl
import hashlib
import json
import os
import stat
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
def locked():
    for path in (CACHE.parent, CACHE, RUNS):
        safe(path).mkdir(exist_ok=True)
    fd = os.open(CACHE, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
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
    return {(r['path'], r['sha256']) for batch in LOG.glob('*.json')
            for r in read(batch)['files']}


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
    return set(read(CACHE/'pins.json', []))


def authorize(m, seal, replacement):
    check(re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.-]*', m['task']), 'task')
    if replacement:
        check(re.fullmatch('[a-f0-9]{32}', replacement), 'replacement')
        newer = read(RUNS/replacement/'manifest.json')
        check(newer and newer['task'] == m['task'] and newer['ac'] == m['ac']
              and newer['started'] > m['started'] and newer['result'] == 'passed'
              and set(verify_files(newer['files']).values()) == {'verified'}, 'invalid replacement')
        check(not safe(Path('.agent/tasks')/m['task']/'manifest.json').exists(), 'review bundle exists')
    else:
        task = safe(Path('.agent/tasks')/m['task'])
        v = read(task/'verdict.json')
        check(v and v['verdict'] == 'PASS' and v['reviewer'] and v['manifestSha256'] == seal
              and v['criteria'][m['ac']]['status'] == 'PASS'
              and snapshot(task/'manifest.json')['sha256'] == seal, 'independent PASS required')
        for name in ('manifest.json','verdict.json','spec.md','evidence.json','evidence.md'):
            path = safe(task/name)
            check(git('show', 'HEAD:' + str(path)) == path.read_bytes(), path)


def inventory(legacy):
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
        manifest = safe(run/'manifest.json')
        m = read(manifest)
        state = read(run/'closed.json', {})
        if not m or not state or run.name in protected or m.get('task') in protected:
            yield 'active, unknown or pinned', [{'path': str(run)}]
            continue
        reason = state.get('reason')
        if (reason not in ('expired run', 'superseded draft') or
                m.get('run') != run.name or m.get('result') != 'passed' or
                m.get('purpose') != 'temporary' or state.get('seal') != snapshot(manifest)['sha256'] or
                state['at'] + (7 if reason == 'expired run' else 2)*DAY > time.time()):
            yield 'protected or within retention', [{'path': str(run)}]
            continue
        check(re.fullmatch('[a-f0-9]{32}', run.name), run)
        if all((name, sha) in expired and not os.path.lexists(name) for name, sha in m['files'].items()):
            continue
        if state.get('suite'):
            check(m['task'] == 'playwright' and reason == 'expired run', run)
        else:
            check(bool(state.get('replacement')) == (reason == 'superseded draft'), run)
            try:
                authorize(m, state['seal'], state.get('replacement'))
            except (ValueError, KeyError, OSError, TypeError, subprocess.CalledProcessError):
                yield 'review or replacement unavailable', [{'path': str(run)}]
                continue
        items = []
        for name, sha in m['files'].items():
            path = safe(name)
            check(path.is_relative_to(run/'raw') and path.suffix in ('.png', '.json', '.jpg', '.webm'), path)
            if not path.exists() and (name, sha) in expired:
                continue
            f = snapshot(path)
            check(name not in index and sha == f['sha256'], name)
            items.append(f)
        if items:
            yield reason, items


def preview(legacy):
    files, kept = [], []
    for reason, group in inventory(legacy):
        for f in group:
            (files if reason in ELIGIBLE else kept).append(dict(f, reason=reason))
    return dict(files=files, kept=kept, legacy=legacy, root=os.getcwd(), revision=git('rev-parse','HEAD').decode().strip())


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
                check(path.suffix in ('.png','.json','.jpg','.webm'), path)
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
    plan = preview(False)
    if plan['files']:
        apply(plan)
