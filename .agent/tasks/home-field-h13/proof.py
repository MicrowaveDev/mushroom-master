"""Check evidence integrity including known failures. This does not issue acceptance."""
from pathlib import Path
import hashlib,json,re
r=Path(__file__).parent/'raw'
def digest(file):return hashlib.sha256(file.read_bytes()).hexdigest()
def read(file):return json.loads(file.read_text())
def log(name):return (r/(name+'.log')).read_text()
def lines(name):return (r/(name+'.sha256')).read_text().splitlines()
assert log('before')==log('after').replace('h3 superseded 99575ed tests/game/home-field-audit.spec.js\n','') and log('before').count(' PASS')==15
assert all(sha in log('host') for sha in ('6e1b2e862bd6dc585f6a3035c4442d18a3b945e1','7b832090a98b0f5f401b92b90a02312eef62e869'))
for name in ['production','validation']:assert 'home-field validation: PASS' in log(name)
for name in ['build','ordinary']:
 assert log(name+'-check').count(': OK')==len(lines(name))
 print(name,len(lines(name)),digest(r/(name+'.sha256')))
assert not any('/mountField-' in s or '/atlases/main.json' in s for s in lines('ordinary'))
assert any('thalla/spritesheet' in s and s.startswith('4a55ad50') for s in lines('build'))
served=log('served').splitlines()
assert served[:-1]==[s.replace('  tmp/closed-pilot/dist/',' ') for s in lines('build') if not ('/gacha-plan/' in s or '/.DS_Store' in s)]
for job,value in [('core',532),('unit',675),('all-unit',1209)]:
 assert f'# pass {value}' in log(job) and '# fail 0' in log(job) and '# skipped 0' in log(job)
 print(job,value)
for job,value in [('camera',2),('candidate',1),('diagnostic',3),('targeted',28)]:
 assert read(r/job/'test-results/.last-run.json')['status']=='passed'
 assert f'{value} passed' in log(job)
 print(job,value)
assert 'Distributions identical' in log('recheck-input')
assert len(lines('final'))==33
for line in lines('final'):
 expected,name=line.split('  ',1)
 assert digest(Path(name))==expected
assert digest(r.parent/'pilot.sha256') in served[-1]
assert [s.replace('  ',' ',1) for s in (r.parent/'pilot.sha256').read_text().splitlines()]==served[:-1]
for name in ['final-production','final-validation']:assert 'home-field validation: PASS' in log(name)
for name,n in [('core',532),('unit',675),('all-unit',1209)]:assert f'# pass {n}' in log('final-'+name)
assert '2 passed' in log('final-camera') and '1 passed' in log('final-candidate')
assert 'PASS' in log('dev') and 'PASS' in log('pilot')
assert all(s in log('pilot') for s in ['no selection','approved','disabled query','fresh rollback','unsupported','unapproved','ordinary build with enabled server and query'])
assert 'PASS' in log('performance')
build=digest(r/'build.sha256')
assert '114 PNG' in log('gallery')
for width,height in [(375,667),(390,844),(1440,900)]:
 folder=r/'gallery'/str(width)
 assert len(list(folder.glob('*.png')))==38
 for p in sorted(folder.glob('*.png')):
  m=read(p.with_suffix('.json'))
  assert m['description'] and m['sha256']==digest(p) and m['build']==build and m['screenshot']==p.name
  assert m['viewport']==dict(width=width,height=height)
  assert m['lang']==('en' if width==1440 else 'ru')
  assert not m['overflowX'] and not m['brokenImages'] and not m['document']['scrollY']
  allowed={'classic':{'active','accepted','abandoned'},'intro':{'active'},'recap':{'accepted'}}.get(p.stem,set()) if width==1440 else set()
  assert not set(m['rawStatusTokens'])-allowed,(p,m['rawStatusTokens'])
  assert '?' not in m['route']
  assert m['fields']==int(m['route']=='/home' and p.stem!='classic')
  assert m['starts']==(0 if p.stem.startswith('pick-') or p.stem in ['intro','auth'] else 2 if p.stem in ['again','returned','classic'] else 1)
 assert len(read(folder/'menu.json')['icons'])==8
 for stage in ['pick','squad']:
  coords=[]
  for hero in ['thalla','kirt','lomie','dalamar','axilin','morga']:
   g=read(folder/f'{stage}-{hero}.json')['geometry']
   assert g['clear'] and len(g['positions'])==7 and len(set(g['sources']))==6
   assert '/'+hero+'/' in g['portrait'] and g['fill']=='rgb(250, 244, 223)'
   coords.append(g['positions'])
  assert all(x==coords[0] for x in coords)
 for step in ['profile cold ','run-summary cold ','run-complete cold ','']:
  assert str(width)+' '+step+'PASS' in log('journey')
 print(width,'gallery and route checks complete')
for name in ['interrupt','interrupt-g7','interrupt-https']:
 rows=[(s.split(' ')[1],json.loads(s.split(' ',2)[2])) for s in log(name).splitlines() if s.startswith('RESULT ')]
 assert len(rows)==6 and all(d['valid'] for _,d in rows)
 assert rows[0][1]['summary']==1
 failures=[mode for mode,d in rows if not d['client'] and d['route']=='auth']
 assert 'fast' in failures and 'server503' in failures and 'abort' in failures
 print(name,'session lost',failures)
rows=[json.loads(s[7:]) for s in log('reconnect').splitlines() if s.startswith('RESULT ')]
assert len(rows)==8
for width in [390,1440]:
 group=[x for x in rows if x['width']==width]
 assert [x['label'] for x in group]==['normal','bootstrap503','restoredNetwork','restoreTestKey']
 for x in group:
  assert x['sameRun'] and x['round']==x['starts']==1
  assert x['client']==x['workshop']==(not x['auth'])==(x['label'] in ('normal','restoreTestKey'))
  p=r/'reconnect'/f"{width}-{x['label']}.json"
  m=read(p)
  assert p.with_suffix('.png').is_file() and not m['brokenImages'] and not m['overflowX']
 print(width,'503 and restored network require test-side key recovery')
for p in ['','-retry1']:
 result=(r/'repeat/test-results'/('home-field-community-1280--4cd29-s-and-shared-challenge-prep'+p)/'error-context.md').read_text()
 assert 'dialog "Friends"' in result and 'dialog "Choose a character and start a battle"' in result
assert '6 passed' in log('community') and log('challenge').count('friends [["field-dialog"')==3
assert log('final-check').count(': OK')==33
for name in ['list','final-list']:assert 'Total: 191 tests in 33 files' in log(name)
for job in ['full','repeat','final']:
 counts={key:sum(map(int,re.findall(r'(\d+) '+key+r'\b',log(job)))) for key in ['passed','skipped','failed','flaky']}
 print(job,counts)
 assert sum(counts.values())==191 and counts['skipped']==1
 assert read(r/job/'test-results/.last-run.json')['status']==('failed' if counts['failed'] else 'passed')
assert 'home-field-audit.spec.js:79' in log('full') and 'home-field-recovery.spec.js:178' in log('full')
assert 'home-field-community.spec.js:194' in log('repeat')
print('Evidence reconciled. Known blockers in problems.md.')
