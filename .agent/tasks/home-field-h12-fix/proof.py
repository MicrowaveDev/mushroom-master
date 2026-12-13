"""Run from mushroom-master. Verify historical input and local captures without writing."""
from pathlib import Path
from hashlib import sha256
from subprocess import check_output
import json
import re

base = '7dc2da3025a557d92f4f30879dfbcae44f1af7f4'
task = Path('.agent/tasks/home-field-h12-fix')
raw = task / 'raw'
previous = task.with_name('home-field-h13')
v = json.loads((previous / 'verdict.json').read_text())
assert v['verdict'] == 'CHANGES' and v['criteria']['AC7']['status'] == 'FAIL'
manifest = previous / 'raw/reviewed.sha256'
assert sha256(manifest.read_bytes()).hexdigest() == v['manifestSha256'] == 'e3114af69a3ea4e1a4b02f694cb92207f6982aecf590a1f4d092f1ecc192e91f'
files = manifest.read_text().splitlines()
assert len(files) == v['verifiedFiles'] == 5246
historical = []
for line in files:
    digest, name = line.split('  ', 1)
    if sha256(Path(name).read_bytes()).hexdigest() != digest:
        assert not name.startswith('.agent/'), name
        assert sha256(check_output(['git','show',base+':'+name])).hexdigest() == digest, name
        historical.append(name)
print('H13', len(files), 'historical:', historical)
for phase in ['before','build']:
    log = (raw / (phase+'.log')).read_text()
    results = [json.loads(line[7:]) for line in log.splitlines() if line.startswith('RESULT ')]
    baseline = phase == 'before'
    assert len(results) == (6 if baseline else 12)
    for row in results:
        ok = not baseline or row['label'] == 'normal'
        assert row['client'] == row['prep'] == ok and row['auth'] != ok
        assert row['sameRun'] and row['starts'] == row['round'] == 1
    count = 0
    for mode in ['pilot'] if baseline else ['pilot','ordinary']:
        for width,height in ([(390,844),(1440,900)] if baseline else [(390,844),(1440,900),(375,667)]):
            lang = 'en' if width == 1440 else 'ru'
            if not baseline:
                assert f'SUMMARY PASS {mode} {width} retry, interrupted profile and fast profile, starts 1' in log
            for label in ['normal','bootstrap503'] + (['restoredNetwork'] if baseline else ['retry','summary503','summary']):
                shot = raw / phase / f'{mode}-{width}-{lang}-{label}.json'
                data = json.loads(shot.read_text())
                assert data['viewport'] == dict(width=width,height=height)
                assert not data['brokenImages'] and not data['overflowX'], shot
                # runOutcomeAbandoned in the EN summary is the localized word Abandoned.
                expected = ['abandoned'] if lang == 'en' and label == 'summary' else []
                assert data['rawStatusTokens'] == expected, shot
                assert shot.with_suffix('.png').stat().st_size > 1024
                count += 1
    print(phase, count, 'pairs')
for name in ['unit','classic','field','session']:
    log = (raw / (name+'.log')).read_text()
    match = re.search(r'# pass (\d+)\n# fail 0' if name == 'unit' else r'(\d+) passed \(', log)
    assert match and not re.search(r'[1-9]\d* failed', log), name
    print(name, match[1])
