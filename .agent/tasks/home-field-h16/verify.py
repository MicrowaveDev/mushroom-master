"""Read-only H16 proof checks from Mushroom root."""
import hashlib
import json
from pathlib import Path
from subprocess import check_output

tasks = Path('.agent/tasks')
raw = tasks / 'home-field-h16/raw'
base = 'dfab09db07e0d5de984acd69052eb870a72ff606'
for stage in ['h13-recheck', 'h6-fix', 'h14', 'h15']:
    previous = tasks / ('home-field-' + stage)
    v = json.loads((previous / 'verdict.json').read_text())
    assert v['verdict'] == 'PASS'
    manifest = (previous / v['reviewedFiles']).read_bytes()
    assert hashlib.sha256(manifest).hexdigest() == v['manifestSha256']
    if stage == "h15":
        for row in manifest.decode().splitlines():
            digest, name = row.split('  ',1)
            if not name.startswith('.agent/'):
                assert hashlib.sha256(check_output(['git','show',base+':'+name])).hexdigest() == digest

def log(name):
    return (raw / name).read_text()

for phase in ['before','after']:
    rows = log(phase+'.log').splitlines()
    for width, height in [(348,620),(375,667),(390,844),(1440,900)]:
        for lang in ['ru','en']:
            for state in ['pending','stress']:
                stem = f'{width}-{lang}-{state}'
                for suffix in ['', '-codes']:
                    path = raw / phase / (stem+suffix+'.json')
                    assert json.loads(path.read_text())['viewport'] == dict(width=width,height=height)
                prefix = f'{width} {lang} {state} '
                row, = [r for r in rows if r.startswith(prefix)]
                m = json.loads(row[len(prefix):])
                if phase == 'before':
                    assert {'label','priority','digits .friends-code-value'} <= set(m['issues'])
                else:
                    assert not m['issues'], (stem, m['issues'])
                    assert m['colors'][0] != m['colors'][1]
                    for entry in m['digits']:
                        assert len(set(entry['widths'])) == 1 and entry['needed'] <= entry['room']
                    if width == 348 and state == 'stress':
                        assert m['scroll'] > 0
    print(phase,'32 screenshots and 16 measurements')
shots = list(raw.rglob('*.png'))
for shot in shots:
    d = json.loads(shot.with_suffix('.json').read_text())
    assert not (d['overflowX'] or d['brokenImages'] or d['rawStatusTokens']), shot
    if d['document']['scrollY']:
        # The existing workshop journey follows the item and scrolls to the tutorial.
        assert shot.parent.name in ('tutorial','repeat') and shot.stem.split('-')[-1] in (
            'placement','selection','restored','placed') and d['viewport']['width'] <= 390, shot
    assert shot.stat().st_size > 10000 and shot.name == d['screenshot']
print(len(shots),'sidecars')
for font in ['AlegreyaRoman-Bold','Nunito-Bold','Nunito-Medium']:
    assert log('after.log').count(font) >= 4
for line in log('fonts.sha256').splitlines():
    digest, name = line.split()
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == digest
    assert digest in log('after.sha256') and digest not in log('ordinary.sha256')
for label in ['ordinary Classic and link','forceFallback Classic','disabled Classic','unsupported Classic']:
    assert log('after.log').count(label+' PASS') == 2
assert 'source-serif-4.woff2' in log('ordinary-fonts.log')
assert '# pass 678' in log('unit.log') and '# fail 0' in log('unit.log')
assert 'Escape PASS' in log('dev.log')
assert log('after.log').count('mock copy, share, invalid and Telegram Back PASS') == 2
assert '23 passed (' in log('browser.log') or (
    '22 passed (' in log('browser.log') and '1 flaky' in log('browser.log')
    and 'tutorial-journey.js:70' in log('browser.log'))
assert '4 passed (' in log('repeat.log')
for folder, source in [('frames','browser.log'), ('tutorial','browser.log'), ('repeat','repeat.log')]:
    files = list((raw/folder).glob('*.png'))
    assert files and all(p.stat().st_mtime >= (raw/source).stat().st_mtime for p in files)
assert 'home-field validation: PASS' in log('after-pilot.log')
for lang in ['ru','en']:
    for state in ['invalid', 'invalid-mobile']:
        assert (raw / 'after' / f'{lang}-{state}.png').exists()
for size in ['390-ru', '1440-en', '375-ru', '1280-en']:
    for state in ['friends','settled','home']:
        assert (raw / 'tutorial' / f'{size}-{state}.png').exists()
    assert (raw / 'frames' / f'{size}-friends.png').exists()
print('H13-recheck, H6-fix, H14, H15, glyphs, payload, units, dev and browser PASS')
