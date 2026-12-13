"""Run from Mushroom root. Read-only audit of historical and current inputs."""
from pathlib import Path
import hashlib
import json
import subprocess

base = '9978a10eba6edaef7e811fdc1b173282fdff1fe0'
root = Path('.agent/tasks')
raw = root / 'home-field-h2/raw'


def sha(data):
    return hashlib.sha256(data).hexdigest()


for stage in ['h1', 'g7']:
    task = root / ('home-field-' + stage)
    verdict = json.loads((task / 'verdict.json').read_text())
    manifest = task / 'raw/reviewed.sha256'
    assert verdict['verdict'] == 'PASS'
    assert sha(manifest.read_bytes()) == verdict['manifestSha256']
    rows = manifest.read_text().splitlines()
    for line in rows:
        expected, name = line.split('  ', 1)
        if sha(Path(name).read_bytes()) != expected:
            assert not name.startswith('.agent/'), name
            assert sha(subprocess.check_output(['git', 'show', base + ':' + name])) == expected, name
            print(stage, 'superseded at H2, verified against', base, name)
    print(stage, 'PASS', len(rows))

for folder in ['before', 'windows', 'modes']:
    frames = sorted((raw / folder).glob('*.png'))
    assert len(frames) >= {'before': 13, 'windows': 22, 'modes': 3}[folder]
    for image in frames:
        sidecar = json.loads(image.with_suffix('.json').read_text())
        assert sidecar['screenshot'] == image.name
        assert not sidecar['overflowX'] and not sidecar['document']['scrollY'], image
        assert not sidecar['brokenImages'] and not sidecar['rawStatusTokens'], image
    print(folder, 'PASS', len(frames))
