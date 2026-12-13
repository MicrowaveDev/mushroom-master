from pathlib import Path
import hashlib, json, subprocess, tempfile, os
raw = Path(__file__).parent / 'raw'
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
for id in ['e1','c','c/stride-6825060','e2a-dev']:
    f = Path('.agent/tasks/home-field-' + id) / 'verdict.json'
    data = json.loads(f.read_text())
    print(f, digest(f), data['verdict'])
    assert data['verdict'] == ('BLOCKED' if id.startswith('c') else 'PASS')
    if id.endswith('6825060') or id == 'e2a-dev':
        manifest = f.parent / 'raw/reviewed.sha256'
        assert digest(manifest) == data['manifestSha256']
        lines = manifest.read_text().splitlines()
        for line in lines:
            sha, name = line.split('  ',1)
            if name == 'web/src/home-field/mountField.js' or name == 'docs/user-flows.md':
                assert hashlib.sha256(subprocess.check_output(['git','show','cebd2687:'+name])).hexdigest() == sha
            else:
                assert digest(Path(name)) == sha, name
        print('Verified base manifest', len(lines))
review = json.loads(Path('docs/home-field-closed-pilot.json').read_text())['review']
for name,sha in review['evidenceSha256'].items():
    assert digest(Path(review['candidateRoot'])/name) == sha
assert review['sourceSha256']+'  '+review['source'] in (Path(review['candidateRoot'])/'capture3.txt').read_text()
print('15-V source record and six reviewed files match')
dist = Path('tmp/closed-pilot/dist')
hero = Path('home-field/characters/thalla/spritesheet.png')
atlas = Path('home-field/atlases/main.json')
png = dist / hero
assert digest(png) == digest(Path('web/src/home-field/dev/thalla-draft.png')) == '4a55ad5004863821e82051f1205c86cff0ba444a1f43c7ac81d780b2f11163e5'
assert digest(dist / atlas) == digest(Path('tmp/playwright-4374/dist') / atlas)
assert digest(png) == digest(Path('tmp/playwright-4374/dist') / hero)
print('Test and pilot identical', digest(png), digest(dist / atlas))
assert not (Path('web/dist') / atlas).exists()
assert not list(Path('web/dist/assets').glob('mountField*'))
assert len(list((dist/'assets').glob('mountField-*.js'))) == 1
with tempfile.TemporaryDirectory() as temp:
    for file in [hero, atlas]:
        (Path(temp)/file).parent.mkdir(parents=True)
        (Path(temp)/file).write_bytes((dist/file).read_bytes())
    for file, error in [(hero,'sheet hash mismatch'),(atlas,'Invalid closed pilot Thalla MultiAtlas')]:
        f = Path(temp)/file
        f.write_bytes(f.read_bytes()+b'x' if file == hero else b'{"textures":[]}')
        result = subprocess.run(['npm','run','game:home-field:validate','--','--production','--closed-pilot'],
            env=dict(os.environ, HOME_FIELD_PILOT_DIR=temp), capture_output=True, text=True)
        assert result.returncode and error in result.stderr
        print('Rejected', file, error)
shots = list((raw/'screenshots').rglob('*.json'))
for f in shots:
    data = json.loads(f.read_text())
    assert f.with_suffix('.png').is_file()
    assert not data['brokenImages'] and not data['overflowX'] and not data['document']['scrollY'] and not data['rawStatusTokens'], f
print(len(shots), 'sidecars OK')
for f in ['mobile','desktop','mobile-back','desktop-back','interrupt','system','app']:
    frames = json.loads((raw/(f+'.json')).read_text())
    print(f, len(frames), 'frames, duration ms', round(frames[-1]['time']-frames[0]['time']), 'blink',sum(a['blink'] for a in frames),'behind',sum(a['behind'] for a in frames))
