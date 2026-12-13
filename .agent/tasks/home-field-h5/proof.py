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


for stage in ['h4','h3a','h3-icons', 'h3', 'h2', 'h1', 'g7']:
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
        repo, rev, path = '.', {'h4':'349e3d9c','h3a':'2ea4f375','h3':'99575eda7aef3121a8cd1e830465e500e8a2c920','h2':base}.get(stage, older), name
        if name.startswith(core + '/'):
            repo, rev, path = core, '319c45d' if stage == 'h3' else core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')


# Sizes and names carry the scenario, language and form factor.
for group, count in [('before',3), ('after',30), ('pilot',24), ('frames',80)]:
    images = sorted((raw / group).glob('*.png'))
    assert len(images) == count, (group,len(images))
    for png in images:
        meta = json.loads(png.with_suffix('.json').read_text())
        assert meta['screenshot'] == png.name and meta['description']
        assert not meta['brokenImages'] and not meta['overflowX'] and not meta['document']['scrollY'], png
        data = png.read_bytes()
        width, height = [int.from_bytes(data[i:i+4], 'big') for i in (16,20)]
        assert meta['viewport'] == dict(width=width, height=height)
        # These are localized English copy in runOutcomeAbandoned and bronze badge lore.
        allowed = {'awards':['accepted'], 'history':['abandoned'], 'record':['abandoned']}
        key = png.stem.split('-')[-1]
        assert not meta['rawStatusTokens'] or ('-en-' in png.name and meta['rawStatusTokens'] == allowed.get(key)), png
    print(group,count,'PASS')

for width in (375,390,1440,1280):
    for lang in ('ru','en'):
        for state in ['overview','season','awards','history','record','replay','finish','bags',
                      'retry' if lang=='ru' else 'unavailable']:
            meta = json.loads((raw/'frames'/f'{width}-{lang}-{state}.json').read_text())
            assert meta['viewport']['width'] == width
            assert meta['headings'][0] in (['Журнал','Итог игры','Повтор'] if lang=='ru' else ['Journal','Game Summary','Replay'])
for log, match in [('after','anchors 375'),('core','# pass 528'),('unit','# pass 675'),('build','built in'),('pilot','built in'),
                   ('modes','closed-pilot 390 run → replay → focus PASS'), ('verified','4 passed'),
                   ('browser','46 passed'),('classic','30 passed')]:
    content = (raw/(log+'.log')).read_text()
    assert match in content, log
    if log in ['core','unit']:
        assert '# fail 0' in content
    if log == 'verified':
        assert all(content.count(key + ':') >= 8 for key in ['faceClear','aboveName','tailInside'])
    print(log,match)
