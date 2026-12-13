"""Read-only verification. Run from the Mushroom root before clearing local evidence."""
from pathlib import Path
from hashlib import sha256
from subprocess import check_output
import json
import sys

raw = Path(__file__).parent / 'raw'
base = 'd05646558d740979eb8eb7bb16543accd545790e'
core = 'vendor/backpack-game-core'
core_base = '881407d696937b592c7bb3941a9a6364e421c76e'
older = '9978a10eba6edaef7e811fdc1b173282fdff1fe0'


def digest(data):
    return sha256(data).hexdigest()


for stage in ['h2', 'h1', 'g7']:
    task = Path('.agent/tasks/home-field-' + stage)
    verdict = json.loads((task / 'verdict.json').read_text())
    manifest = task / 'raw/reviewed.sha256'
    assert verdict['verdict'] == 'PASS'
    assert digest(manifest.read_bytes()) == verdict['manifestSha256']
    rows = manifest.read_text().splitlines()
    for line in rows:
        expected, name = line.split('  ', 1)
        if digest(Path(name).read_bytes()) == expected:
            continue
        assert not name.startswith('.agent/'), name
        repo, rev, path = '.', base if stage == 'h2' else older, name
        if name.startswith(core + '/'):
            repo, rev, path = core, core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')

if '--inputs' in sys.argv:
    sys.exit()

for folder, count in [('before', 13), ('windows', 22), ('modes', 3), ('navigation', 60)]:
    frames = sorted((raw / folder).glob('*.png'))
    assert len(frames) == count, (folder, len(frames))
    for image in frames:
        data = json.loads(image.with_suffix('.json').read_text())
        assert data['screenshot'] == image.name and data['description']
        assert not data['overflowX'] and not data['document']['scrollY'], image
        assert not data['brokenImages'] and not data['rawStatusTokens'], image
    print(folder, len(frames), 'PASS')
