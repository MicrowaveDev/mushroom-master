"""Read-only proof checks from the mushroom-master root."""
import hashlib
import json
from pathlib import Path

tasks = Path('.agent/tasks')
raw = tasks / 'home-field-h14/raw'
previous = tasks / 'home-field-h13-recheck'
v = json.loads((previous / 'verdict.json').read_text())
assert v['verdict'] == 'PASS'
assert hashlib.sha256((previous / v['reviewedFiles']).read_bytes()).hexdigest() == v['manifestSha256']

def log(name):
    return (raw / name).read_text()

for phase in ['before', 'after']:
    for width, height in [(348,620), (375,667), (390,844), (1440,900)]:
        for lang in ['ru','en']:
            for state in ['library','article','mixed','large','long']:
                path = raw / phase / f'{width}-{lang}-{state}.json'
                data = json.loads(path.read_text())
                assert data['viewport'] == dict(width=width,height=height)
                assert not data['overflowX'] and not data['brokenImages']
                assert path.with_suffix('.png').stat().st_size > 10000
                prefix = f'{width} {lang} {state} '
                row, = [line for line in log(phase+'.log').splitlines() if line.startswith(prefix)]
                metrics = json.loads(row[len(prefix):])
                if phase == 'after':
                    assert not metrics['issues'], row
                    if state != 'article':
                        assert len(metrics['controls']) == 6
                        assert all(c['width'] <= c['room'] for c in metrics['controls'])
                elif (width, lang, state) == (375, 'ru', 'library'):
                    assert 'Персонажи · 6 clipped' in metrics['issues']
    print(phase, '40 screenshots with sidecars and measurements')
for font in ['AlegreyaRoman-Bold','Nunito-Bold','Nunito-Medium']:
    assert log('after.log').count(font) >= 8
for line in log('fonts.sha256').splitlines():
    digest, name = line.split()
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == digest
    assert digest in log('after.sha256') and digest not in log('ordinary.sha256')
assert 'source-serif-4.woff2' in log('ordinary-fonts.log')
assert '# pass 678' in log('unit.log') and '# fail 0' in log('unit.log')
assert '14 passed' in log('browser.log')
assert 'Escape PASS' in log('dev.log')
print('H13-recheck, glyphs, payload, units, dev and browser PASS')
