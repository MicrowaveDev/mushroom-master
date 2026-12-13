"""Run from mushroom-master. Verify historical input and local captures without writing."""
from pathlib import Path
from hashlib import sha256
from subprocess import check_output
import json
import re

base = '7dc2da3025a557d92f4f30879dfbcae44f1af7f4'
task = Path('.agent/tasks/home-field-h6-fix')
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
prior = task.with_name('home-field-h12-fix')
info = json.loads((prior/'verdict.json').read_text())
manifest = prior/'raw/reviewed.sha256'
assert info['verdict']=='PASS' and sha256(manifest.read_bytes()).hexdigest()==info['manifestSha256']
assert len(manifest.read_text().splitlines())==info['verifiedFiles']==99
for line in manifest.read_text().splitlines():
    digest, name = line.split('  ',1)
    if sha256(Path(name).read_bytes()).hexdigest()!=digest:
        assert not name.startswith('.agent/')
        assert sha256(check_output(['git','show','b14ddac:'+name])).hexdigest()==digest
print('H12-fix PASS',info['verifiedFiles'])
for phase in ('before','build'):
    log=(raw/(phase+'.log')).read_text()
    for kind in ('ordinary','pilot'):
        assert 'built in' in (raw/f'{phase}-{kind}.log').read_text()
    baseline=phase=='before'
    labels=['friends','placement','selection']
    if not baseline:
        labels+=['settled','home','restored','placed']
    for width,height in [(390,844),(375,667),(1280,800),(1440,900)]:
        lang='ru' if width<720 else 'en'
        prefix=f'{width} {lang}'
        assert f'DONE {prefix}' in log
        for pending in ('true','false'):
            count=2 if baseline and pending=='false' else 1
            assert f'HOME {prefix} {{ pending: {pending}, count: {count}, peak: {count} }}' in log
        areas=json.loads(re.search(rf'^MENU {prefix} (.+)$',log,re.M).group(1))
        if not baseline:
            assert areas==[]
        elif width==390:
            assert len(areas)==2 and min(areas)>0
        for label in labels:
            path=raw/phase/f'{width}-{lang}-{label}.json'
            data=json.loads(path.read_text())
            assert data['screenshot']==path.with_suffix('.png').name and data['description']
            assert not data['brokenImages'] and not data['overflowX'] and not data['rawStatusTokens'],path
            if label in ('friends','home','settled'):
                assert data['document']['scrollY']==0,path
            assert data['viewport']==dict(width=width,height=height)
            png=path.with_suffix('.png').read_bytes()
            assert [int.from_bytes(png[i:i+4],'big') for i in [16,20]]==[width,height]
        if not baseline:
            def heads(label):
                return json.loads((raw/phase/f'{width}-{lang}-{label}.json').read_text())['headings']
            assert heads('placement')==heads('restored')
            assert len(heads('selection'))==1 and len(heads('restored'))==2
            assert heads('placed')!=heads('restored')
        print(phase,prefix,'pairs',len(labels),'menu overlap',areas)
for name in ['unit','classic','field','session']:
    log=(raw/(name+'.log')).read_text()
    match=re.search(r'# pass (\d+)\n# fail 0' if name=='unit' else r'(\d+) passed \(',log)
    assert match and not re.search(r'[1-9]\d* (failed|flaky)',log),name
    print(name,match[1])
