from pathlib import Path
import json,hashlib
r=Path(__file__).parent/'raw'
digest=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
for name in ('desktop','mobile'):
    data=json.loads((r/(name+'.json')).read_text())
    assert data['build']==digest(r/'build.sha256')
    rows=data['rounds']
    assert [x['n'] for x in rows]==list(range(11))+['disposed']
    assert not data['errors'] and not data['warnings']
    assert data['pause']['hidden']==0 and data['pause']['resumed']>0
    assert len(data['prep'])==10 and len(set(data['prep']))==1
    assert data['back']['active']==0 and data['back']['hero']=='thalla'
    assert [p for _,method,p in data['requests'] if method=='POST' and p.startswith('/api/game-run/')]==['/api/game-run/start','/api'+data['prep'][0]+'/abandon']
    for i,row in enumerate(rows):
        expected=int(i<11)
        assert row['canvas']==expected and row['properties']
        for key,event in [('visibility','.HIDDEN'),('blur','.BLUR'),('focus','.FOCUS')]:
            assert sum(event in src for src in row[key])==expected
        if i in (0,5,10,11):assert len(row['instances'])==expected
        if 1<=i<=10:
            paths=[p for phase,method,p in data['requests'] if phase=='trip'+str(i)]
            assets=[p.split('?')[0] for p in paths if p.startswith('/home-field/')]
            assert len(assets)==len(set(assets))==14
            if i==10:
                assert paths.count('/api/bootstrap')==2
                assert [p for p in paths if p.startswith('/home-field/') or p=='/api/bootstrap'][:2]==['/api/bootstrap']*2
    print(name,'PASS',data['pause'],'usedSize',[x['heap']['usedSize'] for x in rows])
assert '31 passed' in (r/'e2e.log').read_text()
assert '# pass 673' in (r/'unit.log').read_text()
assert 'teardown PASS' in (r/'dev.log').read_text()
assert 'mountField' not in (r/'build.log').read_text()
assert 'home-field validation: PASS' in (r/'closed.log').read_text()
assert (r/'build-check.log').read_text().count(': OK')==len((r/'build.sha256').read_text().splitlines())
print('checks PASS')
