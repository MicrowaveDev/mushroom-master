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


for stage in ['h7','h6','h5','h4','h3a','h3-icons', 'h3', 'h2', 'h1', 'g7']:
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
        repo, rev, path = '.', {'h7':'a92abc75','h6':'67dd5433','h5':'9f0ef300','h4':'349e3d9c','h3a':'2ea4f375','h3':'99575eda7aef3121a8cd1e830465e500e8a2c920','h2':base}.get(stage, older), name
        if name.startswith(core + '/'):
            repo, rev, path = core, '4a70f67' if stage=='h7' else 'aab1671' if stage=='h6' else 'd226439' if stage=='h5' else '319c45d' if stage == 'h3' else core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')


for group, count in [('before',3), ('pilot',12), ('frames',35), ('navigation',60), ('windows',22)]:
    images = sorted((raw / group).rglob('*.png'))
    assert len(images) == count, (group,len(images))
    for png in images:
        meta = json.loads(png.with_suffix('.json').read_text())
        assert meta['screenshot'] == png.name and meta['description']
        assert not meta['brokenImages'] and not meta['overflowX'] and not meta['document']['scrollY'], png
        data = png.read_bytes()
        width, height = [int.from_bytes(data[i:i+4], 'big') for i in (16,20)]
        assert meta['viewport'] == dict(width=width, height=height)
        assert not meta['rawStatusTokens'], (png, meta['rawStatusTokens'])
    print(group,count,'PASS')

for width,height in [(375,667),(390,844),(1440,900)]:
    for lang in ('ru','en'):
        for state in ('wallet','skins','confirm','low'):
            meta = json.loads((raw/'frames'/f'{width}-{lang}-{state}.json').read_text())
            assert meta['viewport'] == dict(width=width,height=height)
            title = ('Кошелёк','Wallet') if state in ['wallet','skins'] else ('Подтверждение','Confirm')
            assert meta['headings'][0] == title[lang == 'en']
    for state in ('wallet','confirm'):
        assert (raw/'pilot'/f'closed-pilot-{width}-{state}.png').is_file()

for log, match in [('unit','# pass 675'),('build','built in'),('pilot','built in'),
                   ('modes','closed-pilot entry, menu, wallet, browser Back, Classic PASS'),
                   ('verified','9 passed'), ('browser','21 passed'), ('classic','5 passed')]:
    content = (raw/(log+'.log')).read_text()
    assert match in content, log
    if log == 'unit':
        assert '# fail 0' in content
    if log == 'verified':
        assert content.count('blocked: []') == 35
    if log == 'modes':
        for case in ['forceFallback','unsupported','disabled']:
            assert 'closed-pilot '+case+' Classic home PASS' in content
        assert 'production Classic with enabled server PASS' in content
    print(log,match)
