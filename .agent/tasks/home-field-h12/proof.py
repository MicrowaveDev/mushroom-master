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


for stage in ['h11','h10','h9','h8','h7','h6','h5','h4','h3a','h3-icons', 'h3', 'h2', 'h1', 'g7']:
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
        repo, rev, path = '.', {'h11':'efb35275','h10':'b0aa6720','h9':'f0714dd8','h8':'f1938d6a','h7':'a92abc75','h6':'67dd5433','h5':'9f0ef300','h4':'349e3d9c','h3a':'2ea4f375','h3':'99575eda7aef3121a8cd1e830465e500e8a2c920','h2':base}.get(stage, older), name
        if name.startswith(core + '/'):
            repo, rev, path = core, '7b83209' if stage=='h11' else '4a70f67' if stage in ('h7','h8','h9','h10') else 'aab1671' if stage=='h6' else 'd226439' if stage=='h5' else '319c45d' if stage == 'h3' else core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')



for group, count in [('before', 18), ('pilot', 36), ('entry', 13)]:
    images = sorted((raw / group).glob('*.png'))
    assert len(images) == count, (group,len(images))
    for png in images:
        meta = json.loads(png.with_suffix('.json').read_text())
        assert meta['description'] and meta['screenshot'] == png.name
        assert not meta['brokenImages'] and not meta['overflowX'], png
        # English introduction describes an "active skill".
        allowed = {'active'} if '-intro-' in png.name and '-en.' in png.name else set()
        assert not set(meta['rawStatusTokens']) - allowed, png
        assert png.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
        if group != 'before':
            assert (meta['document']['scrollY'] > 0) == (png.stem == 'tutorial-shop'), png
    print(group, count, 'sidecars PASS')

for width,height in [(375,667),(390,844),(1440,900)]:
    for lang in ['ru','en']:
        for stage in ['auth','intro','pick']:
            for mode in ['closed-pilot','development']:
                meta = json.loads((raw/'pilot'/f'{mode}-{stage}-{width}-{lang}.json').read_text())
                assert meta['viewport'] == dict(width=width,height=height)
                assert meta['document']['scrollHeight'] <= height and meta['headings']
                if stage == 'pick':
                    assert meta['headings'][1] == ('Тхалла' if lang=='ru' else 'Thalla')
for name, expected in {
    'unit': ['# pass 675','# fail 0'],
    'classic': ['35 passed'], 'field': ['23 passed'], 'entry': ['4 passed'],
    'build': ['built in'], 'pilot': ['home-field validation: PASS','built in'],
    'modes': ['closed-pilot /characters disabled, cached returning player, delayed friends PASS'] + [mode+' first run PASS []' for mode in ['development','production','closed-pilot']]
}.items():
    log = (raw/(name+'.log')).read_text()
    for marker in expected:
        assert marker in log, (name,marker)
    print(name,'PASS')
