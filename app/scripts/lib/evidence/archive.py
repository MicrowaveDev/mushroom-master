"""Finite migration of pre-15 December Mushroom QA captures. Never run automatically."""
import json
import re
import hashlib
from pathlib import Path
from subprocess import check_output

TASKS = {'home-field-' + x for x in (
    'a1-fix a2 b d e2a e2a-dev e2b g2 g3 g4 g5a g6 g7 h1 h2 h3 h3a h4 h5 h6 h6-fix '
    'h7 h8 h9 h10 h11 h12 h12-fix h13-recheck h14 h15 h16 h17 h18-1 h18-2 h18-3 h18-4 h18-5'
).split()} | {'ui-' + x for x in (
    'a3-recovery b1 b2 b3 b4 b5-recheck c1 c2 c2-entry c2-hud c2-panel c2-recovery c3 c5 c6 h18.0 h23 h24'
).split()}
DRAFTS = {
    'home-field-h1': ['try1'],
    'home-field-h5': ['iterations/' + x for x in
                      'position/frames navigation position/after pilot position/pilot windows after'.split()],
    'home-field-h6': ['iterations/after'],
    'home-field-h7': ['iterations/' + x + '1' for x in 'navigation frames windows pilot'.split()],
    'home-field-h9': ['iterations/frames', 'iterations/draft'],
    'home-field-h11': ['iterations/' + x for x in 'third draft node second rewards'.split()]
}
# history.py inputs, plus the paired comparison in ui-c2/verify.py.
REFERENCES = {
    'ui-c2-entry/raw/after/348-ru-closed.png', 'ui-c2-entry/raw/after/348-ru-shop.png',
    'ui-h18.0/raw/before/ru-workshop-348-620-100.png',
    'ui-h18.0/raw/before/ru-arena-348-620-100.png',
    'home-field-h18-3/raw/before/ru-348-eliminated-C-closed-100.png',
    'ui-c6/raw/wallet/1440-ru-catalog-thalla.png'
}
CUTOFF = 1797292800  # 2026-12-15 UTC


def git(*args):
    return check_output(['git', *args])


def decision(task):
    base = Path('.agent/tasks') / task
    verdict, seal = base/'verdict.json', base/'raw/reviewed.sha256'
    for path in (verdict, seal):
        if path.resolve() != path.absolute() or git('show', 'HEAD:' + str(path)) != path.read_bytes():
            raise ValueError(f'not committed or changed: {path}')
    v = json.loads(verdict.read_bytes())
    digest = hashlib.sha256(seal.read_bytes()).hexdigest()
    keys = ('manifestSha256', 'manifestSHA256', 'manifest', 'reviewed_sha256', 'reviewedSha256', 'sha256')
    if digest not in [v.get(k) for k in keys]:
        raise ValueError(f'invalid decision seal: {task}')
    rows = {}
    for line in seal.read_text().splitlines():
        sha, name = line.split('  ', 1)
        if not re.fullmatch('[a-f0-9]{64}', sha) or rows.setdefault(name, sha) != sha:
            raise ValueError(line)
    return v.get('verdict', v.get('decision', v.get('overall'))), rows, digest


def classify(png, task, rows, pair, tracked, pinned):
    local = png.relative_to('.agent/tasks')
    folder = str(png.parent.relative_to(Path('.agent/tasks')/task/'raw'))
    if task == 'ui-h24' or (task == 'home-field-h17' and folder in ('after', 'h15', 'h16')):
        return 'pilot acceptance gallery'
    if task in pinned or str(local) in REFERENCES or (
            task in ('ui-c2', 'ui-c2-panel') and folder == 'after'):
        return 'reference or pin'
    if set(folder.split('/')) & {'design', 'icons', 'reference', 'originals', 'failure', 'sources'}:
        return 'protected inputs'
    if any(f['path'] in tracked for f in pair):
        return 'tracked'
    if any(f['path'] in rows and f['sha256'] != rows[f['path']] for f in pair):
        return 'corrupt'
    if any(f['mtime'] >= CUTOFF * 10**9 for f in pair):
        return 'recent'
    try:
        data = json.loads(png.with_suffix('.json').read_bytes())
    except (ValueError, UnicodeError):
        return 'invalid sidecar'
    if not isinstance(data, dict) or data.get('screenshot') != png.name:
        return 'unknown sidecar'
    if data.get('brokenImages') or data.get('overflowX'):
        return 'visual issue'
    if all(f['path'] in rows for f in pair):
        return 'expired reviewed capture'
    if folder in DRAFTS.get(task, []) and not any(f['path'] in rows for f in pair):
        for name, sha in rows.items():
            if name.endswith('/' + png.name) and name.startswith(str(Path('.agent/tasks')/task/'raw') + '/'):
                other = Path(name)
                meta = other.with_suffix('.json')
                if (other.is_file() and meta.is_file() and other.resolve() == other.absolute()
                        and meta.resolve() == meta.absolute()
                        and hashlib.sha256(other.read_bytes()).hexdigest() == sha
                        and hashlib.sha256(meta.read_bytes()).hexdigest() == rows.get(str(meta))):
                    newer = json.loads(meta.read_bytes())
                    if all(data.get(k) == newer.get(k) for k in ('screenshot', 'viewport', 'description')):
                        pair[0]['replacement'] = name
                        pair[1]['replacement'] = str(meta)
                        return 'superseded draft'
        return 'no verified replacement'
    return 'unsealed'


def migration(snapshot, tracked, pinned):
    drafts = []
    for task in sorted(TASKS):
        raw = Path('.agent/tasks')/task/'raw'
        result, rows, seal = decision(task)
        closed = int(git('log', '-1', '--format=%ct', '--', str(raw.parent/'verdict.json')))
        if result != 'PASS' or closed >= CUTOFF:
            yield 'not closed before cutoff', [{'path': str(raw)}]
            continue
        for png in sorted(raw.rglob('*.png')):
            sidecar = png.with_suffix('.json')
            if not sidecar.exists():
                yield 'no paired JSON', [{'path': str(png)}]
                continue
            pair = [snapshot(p) for p in (png, sidecar)]
            reason = classify(png, task, rows, pair, tracked, pinned)
            for f in pair:
                f.update(seal=seal, closed=closed)
            if reason == 'superseded draft':
                folder = str(png.parent.relative_to(raw))
                if ((task == 'home-field-h5' and folder == 'iterations/position/frames'
                     and re.fullmatch(r'\d+-en-(record|history|awards)', png.stem))
                        or (task == 'home-field-h9' and png.stem == 'tutorial')
                        or (task == 'home-field-h11' and re.fullmatch(r'development-final-[0-9]+-en', png.stem))):
                    reason = 'outside draft inventory'
                else:
                    drafts.append(pair)
                    continue
            yield reason, pair
    # Freeze names AND contents of the 482 inspected drafts. Never expand
    # eligibility from a directory name, even on a later partial rerun.
    listing = '\n'.join(sorted(f['path'] + ' ' + f['sha256'] for pair in drafts for f in pair))
    known = hashlib.sha256(listing.encode()).hexdigest() == '1138c73b49d4a301d66958a2f7753266f95be44b7b97dc9beb026eb96a4d4506'
    for pair in drafts:
        yield 'superseded draft' if known else 'draft inventory changed', pair
