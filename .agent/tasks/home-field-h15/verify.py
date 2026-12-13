"""Read-only H15 proof checks from Mushroom root."""
import hashlib
import json
from pathlib import Path
from subprocess import check_output

tasks = Path('.agent/tasks')
raw = tasks / 'home-field-h15/raw'
base = '147f1295c6d71c37601e13787118fe4c65cb9f05'
for stage in ['h13-recheck', 'h14']:
    previous = tasks / ('home-field-' + stage)
    v = json.loads((previous / 'verdict.json').read_text())
    assert v['verdict'] == 'PASS'
    manifest = (previous / v['reviewedFiles']).read_bytes()
    assert hashlib.sha256(manifest).hexdigest() == v['manifestSha256']
    if stage == 'h14':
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
            for state in 'library article mixed long large recipes recipe ingredient zoom stress stressDetail'.split():
                stem = f'{width}-{lang}-{state}'
                path = raw / phase / (stem+'.json')
                assert json.loads(path.read_text())['viewport'] == dict(width=width,height=height)
                prefix = f'{width} {lang} {state} '
                row, = [r for r in rows if r.startswith(prefix)]
                m = json.loads(row[len(prefix):])
                if phase == 'after':
                    assert not m['issues'] and len(set(m['icons'])) <= 1, row
                    if state in ['recipes','zoom','stress']:
                        assert len(m['controls']) == 7 and len(m['icons']) == 2
                    assert all(c['width'] <= c['room'] for c in m['controls'])
                elif stem == '348-ru-long':
                    assert len(set(m['icons'])) == 2
                elif stem == '348-ru-recipes':
                    assert 'Поиск по предметам clipped' in m['issues']
    assert sum('library article mixed and recipe chain PASS' in line for line in rows) == 8
    print(phase,'88 screenshots and measurements')

shots = list(raw.rglob('*.png'))
for shot in shots:
    d = json.loads(shot.with_suffix('.json').read_text())
    assert not (d['overflowX'] or d['brokenImages'] or d['rawStatusTokens'] or d['document']['scrollY']), shot
    assert shot.stat().st_size > 10000 and shot.name == d['screenshot']
print(len(shots),'sidecars')
for font in ['AlegreyaRoman-Bold','Nunito-Bold','Nunito-Medium']:
    assert log('after.log').count(font) >= 16
for line in log('fonts.sha256').splitlines():
    digest, name = line.split()
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == digest
    assert digest in log('after.sha256') and digest not in log('ordinary.sha256')
for label in ['ordinary Classic and link','forceFallback Classic','disabled Classic','unsupported Classic']:
    assert log('after.log').count(label+' PASS') == 2
assert 'source-serif-4.woff2' in log('ordinary-fonts.log')
assert '# pass 678' in log('unit.log') and '# fail 0' in log('unit.log')
assert '14 passed' in log('browser.log')
for label in ['В рюкзаке ×1','В магазине ×1','Equipped ×1','In shop ×1']:
    assert label in log('browser.log')
assert 'Escape PASS' in log('dev.log')
print('H13-recheck, H14, glyphs, payload, units, dev and browser PASS')
