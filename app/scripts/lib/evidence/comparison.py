"""Read one sealed Playwright scene per run without creating cache records."""
import base64
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat

from .store import RUNS, check, parent_fd, receipts


def unique(items):
    result = dict(items)
    check(len(items) == len(result), 'duplicate JSON key')
    return result


def read_bytes(path, digest=None):
    with parent_fd(path) as parent:
        fd = os.open(path.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=parent)
        with os.fdopen(fd, 'rb') as source:
            info = os.fstat(fd)
            check(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, 'linked or invalid file')
            data = source.read()
    if digest is not None:
        check(hashlib.sha256(data).hexdigest() == digest, 'hash mismatch')
    return data


def scene(run, name, expired):
    check(re.fullmatch('[a-f0-9]{32}', run), 'invalid run ID')
    root = RUNS/run
    closed = json.loads(read_bytes(root/'closed.json'), object_pairs_hook=unique)
    check(type(closed['at']) in (int, float) and math.isfinite(closed['at']) and closed['at'] > 0
          and closed['reason'] in ('expired run', 'final acceptance', 'superseded draft')
          and (closed.get('suite') is True) == (closed['reason'] == 'expired run')
          and not closed.get('resolved') and re.fullmatch('[a-f0-9]{64}', closed['seal']), 'invalid closure')
    m = json.loads(read_bytes(root/'manifest.json', closed['seal']), object_pairs_hook=unique)
    check(m['run'] == run and m['result'] == 'passed' and m['purpose'] == 'temporary'
          and m.get('scratch') is None and re.fullmatch('[a-f0-9]{40}', m['revision']), 'invalid run')
    files = m['files']
    check(isinstance(files, dict), 'invalid files')
    for key, digest in files.items():
        path = Path(key)
        check(str(path) == key and path.is_relative_to(root/'raw') and '..' not in path.parts
              and re.fullmatch('[a-f0-9]{64}', digest), 'invalid manifest entry')
    sidecar = name[:-4] + '.json'
    selected = {}
    for filename in (name, sidecar):
        matches = [Path(key) for key in files if Path(key).name == filename]
        check(matches, 'missing scene')
        check(len(matches) == 1, 'ambiguous scene')
        path = matches[0]
        check(path.parent.parent == root/'raw' and re.fullmatch(r'[\w-]+-\d+-\d+', path.parent.name),
              'invalid capture path')
        check((str(path), files[str(path)]) not in expired, 'expired scene')
        selected[filename] = path
    check(selected[name].with_suffix('.json') == selected[sidecar], 'unpaired sidecar')

    def content(filename):
        path = selected[filename]
        return read_bytes(path, files[str(path)])

    meta = json.loads(content(sidecar), object_pairs_hook=unique)
    check(meta['screenshot'] == name and isinstance(meta['description'], str)
          and meta['description'].strip(), 'invalid scene')
    viewport = meta['viewport']
    check(all(type(viewport[k]) is int and viewport[k] > 0 for k in ('width', 'height')), 'invalid viewport')
    check(isinstance(meta['brokenImages'], list) and isinstance(meta['rawStatusTokens'], list)
          and type(meta['overflowX']) is bool, 'invalid diagnostics')
    scroll = meta.get('document', {}).get('scrollY')
    check(scroll is None or (type(scroll) in (float, int) and math.isfinite(scroll)), 'invalid scroll')
    if 'schema' in meta:
        check(meta['schema'] == 1 and meta['run'] == run and meta['revision'] == m['revision']
              and meta['sha'] == files[str(selected[name])] and meta['conditions']['state'] == name
              and meta['key'] == hashlib.sha256(json.dumps(meta['conditions'], ensure_ascii=False,
                  separators=(',', ':')).encode()).hexdigest(), 'invalid capture metadata')
    return dict(conditions=meta.get('conditions'), scrollY=scroll, run=run, revision=m['revision'], screenshot=name, description=meta['description'],
                viewport={k: viewport[k] for k in ('width', 'height')},
                brokenImages=len(meta['brokenImages']), rawStatusTokens=len(meta['rawStatusTokens']),
                overflowX=meta['overflowX'], png=base64.b64encode(content(name)).decode())


def pair(a, b, name):
    check(a != b and re.fullmatch(r'[\w-][\w.-]*\.png', name), 'expected distinct runs and a PNG basename')
    expired = receipts()
    left, right = (scene(run, name, expired) for run in (a, b))
    check(left['description'] == right['description'], 'scene mismatch')
    check(left['viewport'] == right['viewport'], 'viewport mismatch')
    check(left['conditions'] == right['conditions'], 'incompatible capture conditions')
    return [left, right]
