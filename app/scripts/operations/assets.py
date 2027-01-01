"""Only new, reproducible Mushroom --fit candidates can be retired."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time
import uuid

LIB = Path(__file__).resolve().parents[1]/'lib'
sys.path.insert(0, str(LIB))
from asset_inventory import content, digest, domain, fail, regular, status, workspace
from evidence.archive import git
from evidence.store import DAY, check, matches, parent_fd, safe, snapshot, tracked

ROOT = workspace('artifact')
DRAFTS = ROOT/'processed/drafts'
AGE = 14*DAY


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()


def create(path, data):
    with parent_fd(path) as fd:
        with os.fdopen(os.open(path.name, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW,
                               0o600, dir_fd=fd), 'wb') as out:
            out.write(data)
            out.flush()
            os.fsync(out)


def fitted(raw, key):
    # Use the same native-alpha transform as game:artifacts:produce -- --fit.
    return subprocess.check_output(['node', '--input-type=module', '-e', """
        import fs from 'node:fs';
        const { checkArtifactAlpha, fitArtifact } = await import(process.argv[1]);
        const { artifacts } = await import(process.argv[2]);
        const item = artifacts.find(a => !a.isCharacter && a.id === process.argv[3]);
        if (!item) throw new Error('unknown artifact');
        process.stdout.write(fitArtifact(checkArtifactAlpha(fs.readFileSync(0), item.id, true), item));
    """, (LIB/'artifact-native-alpha.js').as_uri(), (LIB.parents[1]/'server/game-data.js').as_uri(),
        key], input=content(raw))


def locations(key, attempt):
    check(re.fullmatch('[a-z0-9_]+', key) and re.fullmatch('[a-z0-9][a-z0-9-]{0,63}', attempt),
          'invalid artifact ID or attempt')
    folder = DRAFTS/key/attempt
    return ROOT/'raw'/key/(attempt+'.source.png'), folder/f'{key}.{attempt}.fit.png'


def pinned(path):
    return next((p for p in path.parents if os.path.lexists(p/'.keep')), None)


def guard(path, index):
    safe(path)
    check(pinned(path) is None, f'pinned: {path}')
    for parent in path.parents:
        check(not os.path.lexists(parent/'.git') or parent == Path('.'), parent)
    for name in index:
        check(not name.casefold().startswith(str(path.parent).casefold()+'/'), f'tracked: {name}')


def draft(key, attempt):
    raw, path = locations(key, attempt)
    guard(path, tracked())
    source = snapshot(raw)
    png = fitted(raw, key)
    check(source == snapshot(raw) and source['sha256'] != digest(png), 'need distinct stable original')
    path.parent.mkdir(parents=True)
    create(path, png)
    return dict(path=str(path), sha256=digest(png), source=source)


def replacement(key):
    rows = [r for r in domain('artifact') if r['id'] == key]
    check(len(rows) == 1 and rows[0]['approved'] and rows[0]['output'] == 'verified'
          and rows[0]['sourceCheck'] in ('verified', 'unverified'), f'no verified replacement: {key}')
    check(Path(rows[0]['path']).lstat().st_nlink == 1, 'linked replacement')
    return rows[0]


def references(items):
    # One bounded-memory pass for all versions. Retention records reference their own PNG.
    needles = {}
    for item in items:
        path = Path(item['path'])
        for value in (path.name, path.parent, item['sha256']):
            needles.setdefault(str(value).lower().encode(), set()).add(path)
    if not needles:
        return
    targets = {str(p.absolute()).casefold() for item in items for p in
               (Path(item['path']), *Path(item['path']).parents) if p != Path('.')}
    pattern = re.compile(b'|'.join(map(re.escape, needles)))
    overlap = max(map(len, needles))*2
    for root, dirs, names in os.walk('.', onerror=fail):
        dirs[:] = [d for d in dirs if d not in ('.git', 'node_modules') and Path(root)/d != Path('vendor')]
        for name in dirs + names:
            other = Path(root)/name
            if other.is_symlink():
                target = os.path.abspath(other.parent/os.readlink(other)).casefold()
                check(target not in targets, f'referenced by symlink {other}')
                continue
            if other.is_relative_to(DRAFTS) and len(other.relative_to(DRAFTS).parts) == 3 and (
                    re.fullmatch('retired-[0-9a-f]{64}[.]json', name) or name == 'removed.json'):
                continue
            if other.suffix.lower() in ('.png', '.jpg', '.jpeg', '.gif', '.webp', '.webm', '.mp4',
                                       '.sqlite', '.zip', '.pdf', '.woff2'):
                continue
            if not stat.S_ISREG(other.lstat().st_mode):
                continue
            with regular(other) as stream:
                tail = b''
                while block := stream.read(131072):
                    data = tail + block
                    normalized = data.lower().replace(b'\\\\', b'/').replace(b'\\/', b'/')
                    for match in pattern.finditer(normalized):
                        for path in needles[match.group()]:
                            check(other.parent == path.parent, f'{path} referenced by {other}')
                    tail = data[-overlap:]


def verify(key, attempt, index, retired=None):
    raw, path = locations(key, attempt)
    guard(path, index)
    current = replacement(key)
    source = snapshot(raw)
    sha = digest(fitted(raw, key))
    check(sha not in (source['sha256'], current['sha256']), 'original or current output')
    item = snapshot(path) if path.exists() else None
    if item:
        check(item['sha256'] == sha, f'not reproducible: {path}')
    check(item or retired, path)
    if not item:
        check(retired['file']['path'] == str(path) and retired['file']['sha256'] == sha, path)
    return dict(family='artifact', id=key, attempt=attempt, original=source, replacement=current,
                file=item or retired['file'])


def retire(key, attempt):
    _, path = locations(key, attempt)
    check(set(safe(path.parent).iterdir()) == {path}, 'expected one active fitted PNG')
    record = verify(key, attempt, tracked())
    references([record['file']])
    record['retiredAt'] = int(time.time())
    data = canonical(record)
    create(path.parent/f'retired-{digest(data)}.json', data)
    return record


def records():
    if not safe(DRAFTS).exists():
        return
    for root, dirs, names in os.walk(DRAFTS, onerror=fail):
        for name in sorted(names):
            if name.startswith('retired-'):
                yield Path(root)/name


def eligible(record, index):
    data = content(record)
    row = json.loads(data)
    key, attempt = row['id'], row['attempt']
    _, path = locations(key, attempt)
    seal = digest(data)
    check(record == path.parent/f'retired-{seal}.json' and canonical(row) == data, record)
    guard(path, index)
    identity = snapshot(record)
    when = row.pop('retiredAt')
    check(type(when) is int and 0 < when <= time.time() and abs(record.stat().st_ctime - when) < 60, record)
    check(row['file']['path'] == str(path), record)
    receipt = path.parent/'removed.json'
    members = set(path.parent.iterdir())
    stages = [p for p in members if re.fullmatch(r'[.]removing-[a-f0-9]{32}', p.name)]
    check(len(stages) <= 1, record)
    stage = stages[0] if stages else None
    staged = False
    if stage:
        children = set(safe(stage).iterdir())
        check(not children or children == {stage/path.name}, stage)
        staged = bool(children)
        if staged:
            check(path not in members, 'conflicting original, keep staging')
            with parent_fd(stage/path.name) as fd:
                matches(row['file'], fd, path.name)
    if receipt in members:
        check(not staged and members == {record, receipt, *stages}
              and snapshot(receipt) and content(receipt) == data, receipt)
        if not stage:
            return None
    missing = path not in members and not staged
    allowed = {record, *stages, path, receipt}
    check((not missing or stage) and members <= allowed, path)
    check(row == verify(key, attempt, index, row), f'changed attempt or approval: {record}')
    mature = time.time() >= when + AGE
    check(not stage or mature, record)
    return dict(file=row['file'], record=identity, seal=seal, eligible=mature, stage=stage.name if stage else None,
                staged=staged, missing=missing, received=receipt in members,
                reason='complete interrupted receipt' if missing else
                'retired fitted PNG, verified replacement' if mature else 'retained for 14 days',
                expiresAt=when+AGE, bytes=0 if missing else row['file']['size'])


def remove(record, item):
    folder = record.parent
    path = folder/Path(item['file']['path']).name
    stage = folder/(item['stage'] or ('.removing-'+uuid.uuid4().hex))
    with parent_fd(record) as src:
        matches(item['record'], src, record.name)
        if not item['stage']:
            os.mkdir(stage.name, mode=0o700, dir_fd=src)
        with parent_fd(stage/path.name) as dest:
            if not item['missing']:
                if not item['staged']:
                    check(not os.listdir(dest), stage)
                    os.rename(path.name, path.name, src_dir_fd=src, dst_dir_fd=dest)
                try:
                    guard(path, tracked())
                    check(not os.path.lexists(path) and os.listdir(dest) == [path.name], stage)
                    matches(item['file'], dest, path.name)
                except Exception:
                    # Restore without replacing a concurrently recreated original.
                    os.link(path.name, path.name, src_dir_fd=dest, dst_dir_fd=src, follow_symlinks=False)
                    os.unlink(path.name, dir_fd=dest)
                    raise
                os.unlink(path.name, dir_fd=dest)
            check(not os.path.lexists(path), path)
            if not item['received']:
                data = content(record)
                check(digest(data) == item['seal'], record)
                create(folder/'removed.json', data)
        os.rmdir(stage.name, dir_fd=src)


def cleanup(token):
    index = tracked()
    plan, held = {}, []
    for record in sorted(records()):
        if pinned(record) is not None:
            held.append(dict(path=str(record), reason='pinned by .keep'))
        elif item := eligible(record, index):
            plan[record] = item
    references([item['file'] for item in plan.values()])
    preview = digest(canonical(list(plan.values())))
    if token:
        check(token == preview, 'stale preview, repeat --dry-run')
        for record, item in plan.items():
            if not item['eligible']:
                continue
            check(eligible(record, tracked()) == item, record)
            remove(record, item)
    return dict(preview=preview, held=held, files=list(plan.values()), applied=bool(token),
                bytes=sum(i['bytes'] for i in plan.values() if i['eligible']))


def attempts(key):
    if not safe(DRAFTS).exists():
        return []
    result = []
    for root, dirs, names in os.walk(DRAFTS, onerror=fail):
        folder = Path(root)
        parts = folder.relative_to(DRAFTS).parts
        if len(parts) != 2 or (key and key != parts[0]):
            continue
        records_here = [name for name in names if name.startswith('retired-')]
        reason = 'active draft'
        if pinned(folder/'file') is not None:
            reason = 'pinned by .keep'
        elif 'removed.json' in names:
            reason = 'removed, receipt retained'
        elif any(d.startswith('.removing-') for d in dirs):
            reason = 'interrupted, preview again'
        elif records_here:
            try:
                when = json.loads(content(folder/records_here[0]))['retiredAt']
                reason = 'retained for 14 days' if time.time() < when + AGE else 'requires cleanup verification'
            except (OSError, KeyError, TypeError, ValueError):
                reason = 'invalid record'
        result.append(dict(id=parts[0], attempt=parts[1], path=str(folder),
                           state='archive' if records_here else 'draft', reason=reason))
    return sorted(result, key=lambda a: a['path'])


def main():
    parser = argparse.ArgumentParser(allow_abbrev=False)
    commands = parser.add_subparsers(required=True, dest='action')
    commands.add_parser('status').add_argument('--id')
    for action in ('draft', 'retire'):
        command = commands.add_parser(action)
        command.add_argument('family', choices=['artifact'])
        command.add_argument('id')
        command.add_argument('attempt')
    mode = commands.add_parser('cleanup', allow_abbrev=False).add_mutually_exclusive_group(required=True)
    mode.add_argument('--dry-run', action='store_true')
    mode.add_argument('--apply', metavar='PREVIEW')
    args = parser.parse_args()
    if args.action == 'status':
        return dict(attempts=attempts(args.id), **status(args.id))
    check(git('rev-parse', '--show-prefix').strip() == b'', 'run from Git root')
    fd = os.open('.', os.O_DIRECTORY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if args.action == 'cleanup':
            return cleanup(args.apply)
        return (draft if args.action == 'draft' else retire)(args.id, args.attempt)
    finally:
        os.close(fd)


if __name__ == '__main__':
    try:
        print(json.dumps(main(), indent=2))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, subprocess.CalledProcessError) as error:
        sys.exit(f'asset retention stopped: {error}')
