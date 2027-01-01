"""Mushroom art authorities and logical inventory. No expiry policy for legacy trees."""
from collections import Counter
from contextlib import contextmanager
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess

from evidence.archive import git
from evidence.store import check, parent_fd

DOMAINS = {'artifact': ('artifacts', 'artifactCount', 'artifact'),
           'season': ('entries', 'entryCount', 'entry')}
PUBLIC = Path('web/public')
AGENT = Path('.agent')


def digest(data):
    return hashlib.sha256(data).hexdigest()


@contextmanager
def regular(path):
    path = Path(path)
    check(not path.is_absolute() and '..' not in path.parts, path)
    with parent_fd(path) as fd:
        with os.fdopen(os.open(path.name, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW,
                               dir_fd=fd), 'rb') as stream:
            info = os.fstat(stream.fileno())
            check(stat.S_ISREG(info.st_mode), path)
            yield stream


def content(path):
    with regular(path) as stream:
        return stream.read()


def load(path):
    return json.loads(content(path))


def workspace(family):
    return AGENT/f'{family}-image-workspace'


def output(family, key):
    if family == 'artifact':
        return PUBLIC/'artifacts'/(key+'.png')
    prefix, _, name = key.partition('_')
    return PUBLIC/{'ach': 'achievements', 'rank': 'season-ranks'}[prefix]/(name+'.png')


def inspect(path, expected=None):
    try:
        actual = digest(content(path))
    except (OSError, ValueError):
        return 'missing or unsafe'
    if expected is None:
        return 'unverified'
    return 'verified' if expected == actual else 'hash mismatch'


def domain(family):
    entries, count, kind = DOMAINS[family]
    meta = load(f'app/shared/{family}-image-metadata.json')
    rows = meta[entries]
    stable = [dict(id=r['id'], outputPath=r['outputPath'], sha256=r['png']['sha256'],
                   status=r['status']) for r in rows]
    valid = (meta['status'] == 'approved-production-baseline' and meta['schemaVersion'] == 1
             and meta[count] == len(rows) == len({r['id'] for r in rows})
             and meta['metadataHash'] == digest(json.dumps(stable, separators=(',', ':')).encode()))
    extra = {}
    if family == 'season':
        try:
            proof = load('docs/corven-achievement-provenance.json')
            extra = {r['id']: r for r in proof['entries']}
            valid &= proof['status'] == 'approved' and len(extra) == len(proof['entries'])
        except FileNotFoundError:
            pass
    for row in rows:
        key, path, sha = row['id'], row['outputPath'], row['png']['sha256']
        review = row.get('review', {})
        source = row.get('source') or extra.get(key, {})
        accepted = (valid and re.fullmatch('[a-z0-9_]+', key) and row[kind]['id'] == key
                    and str(output(family, key)) == path and row['status'] == 'approved'
                    and row['validation']['status'] == 'passed' and review.get('decision') == 'approved'
                    and review.get('reviewer') and review.get('decidedAt') and review.get('note')
                    and review.get('sha256', sha) == sha and re.fullmatch('[a-f0-9]{64}', sha)
                    and (not row.get('source') or review.get('sha256') == sha)
                    and (key not in extra or (extra[key]['png']['sha256'] == sha
                                              and extra[key]['outputPath'] == path)))
        if source.get('gitSha'):
            rev = source['gitSha']
            source_id = source.get('sourceId', key)
            check(re.fullmatch('[a-z0-9_]+', source_id), source_id)
            raw = f'{rev}:{output(family, source_id)}'
            try:
                state = ('verified' if re.fullmatch('[a-f0-9]{40}', rev)
                         and digest(git('show', raw)) == sha else 'hash mismatch')
            except subprocess.CalledProcessError:
                state = 'missing Git source'
        else:
            fallback = key+'.source.png' if family == 'artifact' else Path(path).name
            raw = source.get('raw', str(workspace(family)/'raw'/fallback))
            state = inspect(raw, source.get('rawSha256'))
        yield dict(family=family, id=key, path=path, sha256=sha, approved=bool(accepted),
                   output=inspect(path, sha), source=raw, sourceCheck=state,
                   approval=digest(json.dumps(row, sort_keys=True).encode()))


def field():
    registry = load('app/shared/home-field/home-field-assets.json')
    reviews = load('docs/home-field-asset-review.json')['assets']
    for group, family in [('assets', 'home-field'), ('characters', 'hero')]:
        for row in registry[group]:
            signed = [r for r in reviews if r['id'] == row['id'] and r.get('accepted') is True
                      and r['verdict'] == 'approved']
            if not signed and row['status'] != 'approved':
                continue
            review = signed[0] if signed else {}
            sha = review.get('candidateSha256')
            path, raw = row['outputPath'], row['sourcePath']
            original = raw
            if row['id'] == 'corven' and review.get('candidateEvidenceManifest'):
                original = str(Path(review['candidateEvidenceManifest']).parent/'south.png')
            yield dict(family=family, id=row['id'], path=path, sha256=sha,
                       approved=len(signed) == 1 and row['status'] == 'approved',
                       output=inspect(path, sha), source=original,
                       sourceCheck=inspect(original, review.get('rawSourceSha256')),
                       registrySource=raw, registryCheck=inspect(raw, sha if original != raw else review.get('rawSourceSha256')),
                       candidateRoot=review.get('candidateRoot'),
                       evidence=inspect(review['candidateEvidenceManifest'], review.get('candidateEvidenceSha256'))
                       if review.get('candidateEvidenceManifest') else None)


    try:
        pilot = load('docs/home-field-closed-pilot.json')
    except FileNotFoundError:
        return
    review = pilot['review']
    path = review['candidateRoot']+'/'+pilot['hero']+'.png'
    yield dict(family='closed-pilot', id=pilot['hero'], path=path, sha256=review['candidateSha256'],
               approved=pilot['status'] == review['verdict'] == 'approved' and review['accepted'] is True
               and review['id'] == pilot['hero'] and pilot['scope'] == 'closed-pilot',
               output=inspect(path, review['candidateSha256']), source=review['source'],
               sourceCheck=inspect(review['source'], review['sourceSha256']),
               candidateRoot=review['candidateRoot'],
               evidence={k: inspect(Path(review['candidateRoot'])/k, sha)
                         for k, sha in review['evidenceSha256'].items()})


def fail(error):
    raise error


def files(root):
    if not stat.S_ISDIR(root.lstat().st_mode):
        raise ValueError(root)
    for folder, dirs, names in os.walk(root, onerror=fail):
        for name in dirs + names:
            path = Path(folder)/name
            info = path.lstat()
            if not stat.S_ISDIR(info.st_mode):
                yield path, info


def screenshot(path):
    try:
        sidecar = load(path.with_suffix('.json'))
        return (isinstance(sidecar, dict) and sidecar.get('screenshot') == path.name
                and isinstance(sidecar.get('viewport'), dict))
    except (OSError, ValueError):
        return False


def status(key=None):
    @lru_cache(maxsize=None)
    def pinned(folder):
        return os.path.lexists(folder/'.keep') or (folder != Path('.') and pinned(folder.parent))

    assets = [r for family in DOMAINS for r in domain(family)] + list(field())
    protected = {Path(r[k]) for r in assets for k in ('path', 'source', 'registrySource', 'candidateRoot') if r.get(k)}
    totals = {k: dict(files=0, bytes=0) for k in ('protected', 'qa', 'drafts', 'archive', 'unknown')}
    skipped = []
    for root in (AGENT, PUBLIC):
        for path, info in files(root):
            if not stat.S_ISREG(info.st_mode):
                skipped.append(str(path))
                continue
            parts = path.parts
            if (root == PUBLIC or path in protected or protected.intersection(path.parents)
                    or path.name == '.keep' or pinned(path.parent)):
                group = 'protected'
            elif parts[:3] == ('.agent', 'cache', 'runs') or (path.suffix == '.png' and screenshot(path)):
                group = 'qa'
            elif parts[1] == 'artifact-image-archives':
                group = 'archive'
            elif parts[1].endswith('-workspace') and parts[2] == 'raw':
                group = 'protected'
            elif parts[1].endswith('-workspace') and parts[2] in ('processed', 'candidates', 'review'):
                group = 'drafts'
                if parts[3:4] == ('drafts',) and any(path.parent.glob('retired-*.json')):
                    group = 'archive'
            else:
                group = 'unknown'
            totals[group]['files'] += 1
            totals[group]['bytes'] += info.st_size
    return dict(totals=totals, skipped=skipped, current=Counter(r['family'] for r in assets if r['approved']),
                sourceChecks=Counter(r['sourceCheck'] for r in assets),
                outputChecks=Counter(r['output'] for r in assets),
                assets=[r for r in assets if not key or key == r['id']])
