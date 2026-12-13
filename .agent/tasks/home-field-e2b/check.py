from pathlib import Path
import hashlib, json, subprocess

base = '421a2225f670b475e394793ba9fa0b201a9283ce'
def digest(data):
    return hashlib.sha256(data).hexdigest()

for stage in ['a1','a2','b','d','e1','c','c/stride-6825060','e2a-dev','e2a']:
    task = Path('.agent/tasks/home-field-' + stage)
    data = json.loads((task/'verdict.json').read_text())
    print(stage, data['verdict'], digest((task/'verdict.json').read_bytes()))
    assert data['verdict'] == ('BLOCKED' if stage.startswith('c') else 'PASS')

manifest = task/'raw/reviewed.sha256'
assert digest(manifest.read_bytes()) == data['manifestSha256']
lines = manifest.read_text().splitlines()
for line in lines:
    sha, name = line.split('  ', 1)
    content = Path(name).read_bytes()
    if not name.startswith('.agent/'):
        content = subprocess.check_output(['git','show',base+':'+name])
    assert digest(content) == sha, name
print('E2a base and original evidence OK', len(lines))
dist = Path('tmp/closed-pilot/dist')
sheet = Path('home-field/characters/thalla/spritesheet.png')
atlas = Path('home-field/atlases/main.json')
assert digest((dist/sheet).read_bytes()) == '4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5'
for file in [sheet,atlas]:
    assert (dist/file).read_bytes() == (Path('tmp/playwright-4374/dist')/file).read_bytes()
for file in sorted((dist/'assets').glob('*')) + [dist/'index.html',dist/sheet,dist/atlas]:
    print(digest(file.read_bytes()),file)
ordinary = Path('web/dist')
assert not (ordinary/atlas).exists()
assert (ordinary/sheet).read_bytes() == subprocess.check_output(['git','show',base+':web/public/'+str(sheet)])
assert (ordinary/sheet).read_bytes() != (dist/sheet).read_bytes()
print('Unchanged pre-existing public preview sheet',digest((ordinary/sheet).read_bytes()))
assert not list((ordinary/'assets').glob('mountField*'))
assert all('home-field-stage' not in file.read_text() for file in (ordinary/'assets').glob('*.js'))
print('Ordinary build excludes field stage, lazy scene, pilot sheet and atlas')
