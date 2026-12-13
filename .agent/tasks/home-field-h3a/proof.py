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


for stage in ['h3-icons', 'h3', 'h2', 'h1', 'g7']:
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
        repo, rev, path = '.', {'h3':'99575eda7aef3121a8cd1e830465e500e8a2c920','h2':base}.get(stage, older), name
        if name.startswith(core + '/'):
            repo, rev, path = core, '319c45d' if stage == 'h3' else core_base, name[len(core)+1:]
        blob = check_output(['git', '-C', repo, 'show', rev + ':' + path])
        assert digest(blob) == expected, name
        print(stage, 'superseded', rev[:7], name)
    print(stage, len(rows), 'PASS')

# Original manifest uses the then-current paths. Changed files now live under review1.
first = raw / 'review1'
manifest = first / 'reviewed.sha256'
assert digest(manifest.read_bytes()) == json.loads((first / 'verdict.json').read_text())['manifestSha256']
rows = manifest.read_text().splitlines()
for row in rows:
    expected,name = row.split('  ',1)
    source = Path(name).resolve()
    archived = first / (source.relative_to(raw) if raw in source.parents else source.name)
    assert digest((archived if archived.is_file() else source).read_bytes()) == expected, name
print('H3a review1',len(rows),'historical hashes PASS')

if '--inputs' in sys.argv:
    sys.exit()

for folder,count in {'before':6,'design':9,'after':15,'pilot':9,'navigation':60,'navigation-repeat':60,'windows':22,'icons':2}.items():
    frames = sorted((raw / folder).glob('*.png'))
    assert len(frames) == count, (folder,len(frames))
    for image in frames:
        data = json.loads(image.with_suffix('.json').read_text())
        assert data['screenshot']==image.name and data['description']
        assert not data['overflowX'] and not data['document']['scrollY'], image
        assert not data['brokenImages'] and not data['rawStatusTokens'], image
        dims = image.read_bytes()[16:24]
        assert [int.from_bytes(dims[i:i+4],'big') for i in (0,4)] == [data['viewport'][k] for k in ('width','height')], image
    print(folder,count,'PNG+JSON PASS')

def log(name):
    return (raw / (name+'.log')).read_text()
assert '45 passed' in log('browser') and '1 flaky' in log('browser')
assert 'TimeoutError: page.screenshot: Timeout 6000ms exceeded.' in log('browser')
assert '5 passed' in log('navigation') and 'retry #1' not in log('navigation')
assert '# fail 0' in log('unit') and '# pass 675' in log('unit')
assert 'mountField-' not in log('build') and 'mountField-' in log('pilot')
assert 'production Classic with enabled server PASS' in log('modes')
assert 'closed-pilot entry, menu, profile, browser Back, Classic PASS' in log('modes')
for size in (390,375,1440):
    assert f'closed-pilot {size} [[' in log('modes')
    assert f'{size} focus rgb(255, 246, 218) none 0px' in log('after')
assert check_output([sys.executable,str(raw.parent/'contrast.py')]).decode()==log('contrast')
print('unit, browser, build modes, focus, AA PASS')
