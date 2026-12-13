"""Check evidence integrity after H12-fix and H6-fix. This does not issue acceptance."""
from pathlib import Path
import hashlib,json,re
r=Path(__file__).parent/'raw'
def digest(file):return hashlib.sha256(file.read_bytes()).hexdigest()
def read(file):return json.loads(file.read_text())
def log(name):return (r/(name+'.log')).read_text()
def lines(name):return (r/(name+'.sha256')).read_text().splitlines()
assert log('before')==log('after') and log('before').count(' PASS')==17
assert 'h13 5246 CHANGES' in log('before')
assert 'h6-fix 108 PASS' in log('before') and 'h12-fix 99 PASS' in log('before')
assert all(sha in log('host') for sha in ('5156b0ccf85b1036bb212ee7d37280fb003a79cb','7b832090a98b0f5f401b92b90a02312eef62e869'))
for name in ['production','validation']:assert 'home-field validation: PASS' in log(name)
for name in ['build','ordinary']:
 assert log(name+'-check').count(': OK')==len(lines(name))
 print(name,len(lines(name)),digest(r/(name+'.sha256')))
assert not any('/mountField-' in s or '/atlases/main.json' in s for s in lines('ordinary'))
assert any('thalla/spritesheet' in s and s.startswith('4a55ad50') for s in lines('build'))
served=log('served').splitlines()
assert served[:-1]==[s.replace('  tmp/closed-pilot/dist/',' ') for s in lines('build') if not ('/gacha-plan/' in s or '/.DS_Store' in s)]
for job,value in [('core',532),('unit',678),('all-unit',1212)]:
 assert f'# pass {value}' in log(job) and '# fail 0' in log(job) and '# skipped 0' in log(job)
 print(job,value)
assert len(lines('final'))==35
for line in lines('final'):
 expected,name=line.split('  ',1)
 assert digest(Path(name))==expected
assert digest(r.parent/'pilot.sha256') in served[-1]
assert [s.replace('  ',' ',1) for s in (r.parent/'pilot.sha256').read_text().splitlines()]==served[:-1]
assert '2 passed' in log('final-camera') and '1 passed' in log('final-candidate')
assert 'PASS' in log('dev') and 'PASS' in log('pilot')
assert all(s in log('pilot') for s in ['no selection','approved','disabled query','fresh rollback','unsupported','unapproved','ordinary build with enabled server and query'])
assert 'PASS' in log('performance')
build=digest(r/'build.sha256')
assert '150 PNG' in log('gallery')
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
for job,labels in [('h12-fix',['normal','bootstrap503','retry','summary503','summary']),('h6-fix',['friends','settled','home','placement','selection','restored','placed'])]:
 for width,height in [(375,667),(390,844),(1440,900)]+([(1280,800)] if job=='h6-fix' else []):
  lang='en' if width>=720 else 'ru'
  for mode in (['pilot-','ordinary-'] if job=='h12-fix' else ['']):
   prefix=f'{mode}{width}-{lang}-'
   for label in labels:
    p=r/job/(prefix+label+'.json')
    m=read(p)
    assert m['description'] and m['screenshot']==p.with_suffix('.png').name and p.with_suffix('.png').is_file()
    assert m['viewport']==dict(width=width,height=height)
    assert not m['brokenImages'] and not m['overflowX']
    assert not set(m['rawStatusTokens'])-({'abandoned'} if lang=='en' and label=='summary' else set())
   if mode:
    assert f'SUMMARY PASS {mode[:-1]} {width} retry, interrupted profile and fast profile, starts 1' in log(job)
    rows=[json.loads(s[7:]) for s in log(job).splitlines() if s.startswith('RESULT ')]
    group=[x for x in rows if x['mode']==mode[:-1] and x['width']==width]
    assert [x['label'] for x in group]==['normal','retry']
    assert all(x['client'] and not x['auth'] and x['prep'] and x['sameRun'] and x['round']==x['starts']==1 and x['pieces'] and x['shop'] for x in group)
   else:
    for pending in ['true','false']:
     assert f'HOME {width} {lang} {{ pending: {pending}, count: 1, peak: 1 }}' in log(job)
    assert f'MENU {width} {lang} []' in log(job) and f'DONE {width} {lang}' in log(job)
   print(job,prefix,len(labels),'shots and controls PASS')
assert log('sessions').count('4 passed')==2 and all('SESSION PASS '+x in log('sessions') for x in ['ordinary','pilot'])
rows=[json.loads(s[7:]) for s in log('reselect').splitlines() if s.startswith('RESULT ')]
for width in [375,390,1440]:
 group=[x for x in rows if x['width']==width]
 assert [x['delay'] for x in group]==[0,0,0,600,'slow']
 assert all(x['writes']==['lomie','thalla'] and x['active']=='thalla' and x['fields']==1 and not x['starts'] for x in group),group
assert '6 passed' in log('community')
assert log('final-check').count(': OK')==log('optins-input').count(': OK')==35
assert 'Total: 199 tests in 35 files' in log('final-list')
counts={key:sum(map(int,re.findall(r'(\d+) '+key+r'\b',log('final')))) for key in ['passed','skipped','failed','flaky']}
print('full suite',counts)
assert sum(counts.values())==199 and counts['skipped']==1 and not counts['failed']
assert read(r/'final/test-results/.last-run.json')['status']=='passed'
assert 'overflowX' not in log('scan') and 'missing' not in log('scan')
states=[json.loads(line[6:]) for line in log('pending-home').splitlines() if line.startswith('STATE ')]
assert len(states)==18
for width in [375,390,1440]:
 for selected in [False,True]:
  samples=[s for s in states if s['width']==width and s['selected']==selected]
  assert [s['phase'] for s in samples]==['bootstrap','friends','done']
  assert [s['fields'] for s in samples]==[0,0,1]
  assert all(not (s['classic'] or s['action'] or s['rows'] or s['writes']) for s in samples)
assert log('clone-check').count(': OK')==35
assert log('community').count('["field-dialog"]')>=6
print('Pending routes and immutable test copies verified')
assert log('previous-check').count(': OK')==700
for version in ['previous','current']:
 traces=log('transition-'+version)
 for width in [375,390,1440]:
  group=[json.loads(s.split(' ',3)[3]) for s in traces.splitlines() if s.startswith('TRACE '+str(width)+' ')]
  assert len(group)==3 and all(any(a['status']=='reachable Classic' for a in row) for row in group)
  click=next(json.loads(s.split(' ',3)[3]) for s in traces.splitlines() if s.startswith(f'CLICK {version} {width} '))
  assert click==dict(starts=1,active=True,workshop=True,field=0)
print('Transient Classic confirmed in both clients, see problems.md')
