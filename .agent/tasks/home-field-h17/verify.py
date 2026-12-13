"""Read-only H17 proof checks from Mushroom root."""
import hashlib
import json
import re
from struct import unpack
from pathlib import Path
from subprocess import check_output

tasks = Path('.agent/tasks')
raw = tasks / 'home-field-h17/raw'
base = 'c66540e8b164ec1e06a1e00274cf97364d6ff352'
for stage in ['h13-recheck', 'h6-fix', 'h14', 'h15','h16']:
    previous = tasks / ('home-field-' + stage)
    v = json.loads((previous / 'verdict.json').read_text())
    assert v['verdict'] == 'PASS'
    manifest = (previous / v['reviewedFiles']).read_bytes()
    assert hashlib.sha256(manifest).hexdigest() == v['manifestSha256']
    if stage == "h16":
        for row in manifest.decode().splitlines():
            digest, name = row.split('  ',1)
            if not name.startswith('.agent/'):
                assert hashlib.sha256(check_output(['git','show',base+':'+name])).hexdigest() == digest

def log(name):
    return (raw / name).read_text()


def meta(path):
    d = json.loads(path.with_suffix('.json').read_text())
    assert d['screenshot'] == path.name and not d['brokenImages'] and not d['overflowX'], path
    if d['rawStatusTokens']:
        assert d['rawStatusTokens'] == ['accepted'] and 'Bronze Spore' in str(d['headings']), path
        assert 'The Deep Ring accepted the first spore of your season.' in Path('app/shared/run-achievements.json').read_text()
    if d['document']['scrollY']:
        assert path.parent.name in ('tutorial','repeat','first-repeat') and d['viewport']['width']<=390 and path.stem.split('-')[-1] in ('placement','selection','restored','placed'),path
    with path.open('rb') as stream:
        assert unpack('>II', stream.read(24)[16:]) == (d['viewport']['width'],d['viewport']['height']),path
    return d

shots=[]
for folder in ['before','after','dev','frames','tutorial','repeat','h15','h16']:
    files=list((raw/folder).glob('*.png'))
    assert files,folder
    for path in files:
        meta(path)
    shots+=files
print(len(shots),'current PNG and JSON pairs')
for width,height in [(348,620),(375,667),(390,844),(1440,900)]:
    for lang in ['ru','en']:
        for folder,labels in [('before','recap long'),('after','recap expanded stats stats-end long large win100 win125'),('h15','library recipes recipe ingredient zoom'),('h16','pending stress')]:
            for state in labels.split():
                path=raw/folder/f'{width}-{lang}-{state}.png'
                assert meta(path)['viewport']==dict(width=width,height=height)
                if folder=='after' and not state.startswith('win'):
                    prefix=f'{width} {lang} {state} '
                    row,=[line for line in log('after.log').splitlines() if line.startswith(prefix)]
                    layout=json.loads(row[len(prefix):])
                    assert not layout['issues'] and layout['available']>=180,layout
                    if state in ('expanded','stats','stats-end','long'): assert layout['reading']>=100, layout
                    if state=='recap': assert layout['available']>=layout['total']
        for label in ['ordinary','no chibi preload','replay and return','winner Home','challenge opponent','one','mixed','many','owned','zero','forceFallback','unsupported','disabled']:
            assert f'{lang} {label} PASS' in log('after.log')
        assert f'{lang} {width} library article mixed and recipe chain PASS' in log('h15.log')
for hero in ('lomie','morga','axilin','dalamar','kirt','partial','unknown','different-round'):
    assert f'hero {hero} PASS' in log('after.log')
    assert (raw/'after'/f'hero-{hero}.png').exists()
for label in ('one','many','mixed','owned','zero','opponent',*(f'motion-{i}' for i in range(5))):
    for lang in ['ru','en']:
        assert (raw/'after'/f'{lang}-{label}.png').exists()
for line in log('art.sha256').splitlines()+log('fonts.sha256').splitlines():
    digest,name=line.split('  ',1)
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest
    if name.startswith('web/'):
        assert digest in log('closed.sha256') and digest not in log('ordinary.sha256')
    if name.endswith('.png'):
        assert digest in Path('docs/run-recap-chibi.md').read_text()
for p in ['docs/reference/home-field/thalla-young-concepts/B.png','web/public/portraits/thalla/default.png']:
    assert hashlib.sha256(Path(p).read_bytes()).hexdigest() in Path('docs/run-recap-chibi.md').read_text()
checks=log('closed.sha256').splitlines()
assert len(checks)>700 and len(checks)==len(log('dist-check.log').splitlines())
for entry in checks:
    name=entry.split('  ',1)[1]
    assert name.startswith('tmp/closed-pilot/dist/') and name+': OK' in log('dist-check.log')
html=log('gallery.html')
assert hashlib.sha256(log('closed.sha256').encode()).hexdigest() in html
assert html.count('<img ')==64
for link in re.findall(r'(?:href|src)="([^"#]+)"',html):
    assert (raw/link).is_file(),link
assert 'home-field validation: PASS' in log('after-pilot.log')
assert '# pass 678' in log('unit.log') and '# fail 0' in log('unit.log')
assert 'Escape PASS' in log('dev.log')
if '23 passed (' not in log('browser.log'):
    assert '22 passed (' in log('browser.log') and '1 flaky' in log('browser.log')
    assert 'waiting for fonts to load' in log('browser.log')
assert log('after.log').count(' axes ')==4
assert '4 passed (' in log('rewards.log')
if (raw/'reading/first-repeat.log').exists():
    assert '1 flaky' in log('reading/first-repeat.log') and 'tutorial-journey.js:70' in log('reading/first-repeat.log')
assert '4 passed (' in log('repeat.log')
assert log('h16.log').count('mock copy, share, invalid and Telegram Back PASS')==2
print(len(checks),'dist files, 64 gallery frames, 678 unit and 19 unaffected + 4 rewards + 4 tutorial PASS (initial screenshot retry recorded)')
