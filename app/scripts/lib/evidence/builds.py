"""Only sealed, unchanged Vite output from this checkout can be reaped."""
import hashlib
import os
from pathlib import Path
import stat
import time
import uuid

from .store import CACHE, RECORD_ERRORS, check, git, inactive, parent_fd, pins, read, retained, safe, warn, write

MARKERS = CACHE/'builds'


def directory(key):
    check(uuid.UUID(key).hex == key, 'bad build id')
    path = Path('tmp')/('playwright-' + str(uuid.UUID(key)))
    check(path.resolve() == path.absolute(), path)
    return path


def identity(path):
    entry = path.lstat()
    check(stat.S_ISDIR(entry.st_mode), path)
    return [entry.st_dev, entry.st_ino]


def contents(path):
    check(not git('ls-files', '-z', '--', str(path)) and
          not git('ls-tree', '-r', 'HEAD', '--', str(path)), 'tracked build')
    digest = hashlib.sha256()
    entries = {}
    for entry in sorted(path.rglob('*')):
        info = entry.lstat()
        check(entry.is_relative_to(path/'dist') and (
            stat.S_ISDIR(info.st_mode) or stat.S_ISREG(info.st_mode) and info.st_nlink == 1), entry)
        entries[entry] = info
        digest.update(repr((str(entry), info.st_ino, info.st_size, info.st_ctime_ns)).encode())
    return digest.hexdigest(), entries


def register(key, owner):
    path = directory(key)
    path.parent.mkdir(exist_ok=True)
    safe(MARKERS).mkdir(exist_ok=True)
    marker = MARKERS/(key+'.json')
    check(not marker.exists(), marker)
    path.mkdir(mode=0o700)
    write(marker, dict(root=os.getcwd(), id=key, owner=int(owner), group=os.getpgrp(),
                       task=os.getenv('EVIDENCE_TASK') or 'playwright', identity=identity(path)))


def seal(key):
    path = directory(key)
    marker = MARKERS/(key+'.json')
    m = read(marker)
    check(m['identity'] == identity(path) and 'seal' not in m and m['group'] == os.getpgrp(), path)
    write(marker, dict(m, at=time.time(), seal=contents(path)[0]))


def eligible(marker):
    key = marker.stem
    path = directory(key)
    m = read(marker)
    if 'seal' not in m or retained(m['at'], 7) or {key, m['task']} & pins():
        return
    check(m['root'] == os.getcwd() and m['id'] == key and m['identity'] == identity(path), path)
    if inactive(m['owner']) and inactive(m['group'], group=True):
        digest, entries = contents(path)
        check(digest == m['seal'], 'changed build')
        return m, entries


def preview():
    for marker in sorted(safe(MARKERS).glob('*.json')):
        try:
            result = eligible(marker)
            if result:
                yield result[0]
        except RECORD_ERRORS as error:
            warn(f'keeping {marker}: {error}')


def remove(m):
    marker = MARKERS/(m['id']+'.json')
    result = eligible(marker)
    check(result and result[0] == m, 'stale build')
    discard(marker, m, result[1])


def finish_owned(key):
    path = directory(key)
    marker = safe(MARKERS/(key+'.json'))
    m = read(marker)
    if not m:
        check(not path.exists(), 'unregistered build')
        return
    check(m['owner'] == os.getppid() and m['root'] == os.getcwd() and m['id'] == key
          and m['identity'] == identity(path), path)
    digest, entries = contents(path)
    check(m['seal'] == digest, f'unexpected writes to {path}')
    discard(marker, m, entries)


def discard(marker, m, entries):
    # Never recursively sweep unknown additions.
    for entry, before in reversed(entries.items()):
        with parent_fd(entry) as fd:
            now = os.stat(entry.name, dir_fd=fd, follow_symlinks=False)
            check(os.path.samestat(before, now), entry)
            if stat.S_ISDIR(now.st_mode):
                os.rmdir(entry.name, dir_fd=fd)
            else:
                check(before.st_ctime_ns == now.st_ctime_ns, entry)
                os.unlink(entry.name, dir_fd=fd)
    path = directory(m['id'])
    with parent_fd(path) as fd:
        check(identity(path) == m['identity'], path)
        os.rmdir(path.name, dir_fd=fd)
    marker.unlink()
