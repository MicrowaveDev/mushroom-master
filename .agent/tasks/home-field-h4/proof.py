"""Read-only verification. Run from the Mushroom root before clearing local evidence."""
from pathlib import Path
from hashlib import sha256
from subprocess import check_output
import json

raw = Path(__file__).parent / 'raw'
base = 'd05646558d740979eb8eb7bb16543accd545790e'
core = 'vendor/backpack-game-core'
core_base = '881407d696937b592c7bb3941a9a6364e421c76e'
older = '9978a10eba6edaef7e811fdc1b173282fdff1fe0'


def digest(data):
    return sha256(data).hexdigest()


for stage in ['h3a','h3-icons', 'h3', 'h2', 'h1', 'g7']:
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
        repo, rev, path = '.', {'h3a':'2ea4f375','h3':'99575eda7aef3121a8cd1e830465e500e8a2c920','h2':base}.get(stage, older), name
        if name.startswith(core + '/'):
            repo, rev, path = core, '319c45d' if stage == 'h3' else core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')

# Final captures only. Explorations and failed runs are historical.
for group, count in [('before',3), ('frames',44), ('pilot',17)]:
    paths = list((raw / group).glob('*.png'))
    assert len(paths) == count, (group,len(paths))
    for png in paths:
        data = json.loads(png.with_suffix('.json').read_text())
        assert data['screenshot'] == png.name and data['description']
        assert not data['brokenImages'] and not data['overflowX'], png
        width, height = [int.from_bytes(png.read_bytes()[i:i+4], 'big') for i in (16,20)]
        assert data['viewport'] == dict(width=width, height=height), png
    print(group,count,'PASS')

for width in (375,390,1440):
    for lang in ('ru','en'):
        for hero in ('thalla','lomie','axilin','kirt','morga','dalamar'):
            meta = json.loads((raw/'frames'/f'{width}-{lang}-{hero}.json').read_text())
            assert hero in meta['description'].lower()
            assert meta['headings'][0] == ('Отряд' if lang == 'ru' else 'Squad')
for log, match in [('build','built in'),('pilot','built in'),('modes','frames PASS'),
                   ('unit','# pass 675'),('squad-final','12 passed'),
                   ('browser','46 passed'),('navigation','5 passed')]:
    content = (raw/(log+'.log')).read_text()
    assert match in content, log
    print(log,match)
