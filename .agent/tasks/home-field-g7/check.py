"""Read-only consistency check. Verify corrected lifecycle, profiles and prior hashes."""
from pathlib import Path
import hashlib, json, re
r=Path(__file__).parent/'raw'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
assert (r/'before').read_bytes()==(r/'after').read_bytes()
def log(job):return (r/(job+'.log')).read_text()
def fields(job):
 lines=(r/(job+'.sha256')).read_text().splitlines()
 return {line.split('/home-field/')[1]:line.split()[0] for line in lines if '/home-field/' in line}
for job in ('build','ordinary'):
 lines=(r/(job+'.sha256')).read_text().splitlines()
 assert len(lines)==log(job+'-check').count(': OK')
 print(job,len(lines),sha(r/(job+'.sha256')))
assets=fields('build')
assert assets==fields('f')
ordinary=fields('ordinary')
sheet='characters/thalla/spritesheet.png'
assert ordinary.pop(sheet)!=assets[sheet]
assert ordinary=={k:v for k,v in assets.items() if k not in [sheet,'atlases/main.json']}
assert 'mountField' not in (r/'ordinary.sha256').read_text()
def count(text,pattern):
 m=re.search(pattern,text)
 return int(m[1]) if m else 0
total=count(log('list'),r'Total: (\d+) tests')
assert total>0 and total==count(log('full'),r'(\d+) passed')+1
assert count(log('full'),r'(\d+) skipped')==1
assert 'home-field-candidate-preview.spec.js' in log('list')
units=count(log('unit'),r'# tests (\d+)')
assert units>0 and units==count(log('unit'),r'# pass (\d+)')
print('unit',units,log('list').splitlines()[-1])
for job in ('candidate','camera','full'):
 assert read(r/'screenshots/isolated'/job/'test-results/.last-run.json')['status']=='passed'
 assert fields(job)==assets
 assert not re.search(r'\d+ (failed|flaky)',log(job))
 print(job,count(log(job),r'(\d+) passed'),'passed')
for name in ['production','validation']:assert 'home-field validation: PASS' in log(name)
assert 'mountField' not in (r/'build.log').read_text()
assert 'PASS' in (r/'pilot.log').read_text()
for job,token in [('candidate','1 passed'),('camera','2 passed'),('dev','PASS'),('pilot','PASS')]:
 assert token in (r/(job+'.log')).read_text()
for profile in ('desktop','mobile'):
 d=read(r/(profile+'.json'))
 assert d['build']==sha(r/'build.sha256')
 assert not d['errors']
 assert d['rollback']['enabled']
 assert d['cold']['homeField']['enabled'] and not d['cold']['homeField']['forceFallback']
 assert d['cold']['homeField']==d['warm']['homeField']
 assert d['viewport']==({'width':390,'height':844} if profile=='mobile' else {'width':1440,'height':900})
 assert [a for a in d['warnings'] if a[0]=='canopy']==[['canopy','home_field_asset_failed',{'assetId':'bush_cluster_dark_01','path':'/home-field/props/bush_cluster_dark_01.png'}]]
 assert len(d['warnings'])==2
 assert [p['x'] for p in d['points'] if p['phase']=='budget']==[590,1200]*15
 for m in d['shots']:
  p=r/'screenshots'/profile/m['label']
  assert read(p.with_suffix('.json'))==m and sha(p.with_suffix('.png'))==m['sha256']
 def urls(phase):return [x for k,_,x in d['requests'] if k==phase and x.startswith('/')]
 for phase in ('cold','warm','rollback','noGL','trip1','trip10'):
  u=urls(phase)
  field=[a for a in u if a.startswith('/home-field/')]
  scene=[a for a in u if '/mountField-' in a and a.endswith('.js')]
  print(profile,phase,'bootstrap',u.count('/api/bootstrap'),'engine JS',len(scene),'field',len(field),'ready',d.get(phase,{}).get('ready'))
  if phase in ('cold','warm'):
   assert len(scene)==1 and len(field)==14 and len(set(field))==14
   assert len([a for a in u if '/mountField-' in a and a.endswith('.css')])==1
   for a in field:
    assert a.split('?')[0].split('/home-field/')[1] in assets
   assert len(set(x.split('?v=')[1] for x in field))==1
  if phase=='rollback':assert not field and not scene and d['rollback']['forceFallback']
 assert [a for a in d['warnings'] if a[0]=='rollback']==[['rollback','home_field_fallback',{'reason':'forced'}]]
 assert not urls('journey')
 mut=[x for _,method,x in d['requests'] if x.startswith('/api/game-run') and method!='GET']
 assert len(set(d['prep']))==1 and len(d['prep'])==10
 assert mut==['/api/game-run/start','/api'+d['prep'][0]+'/abandon']
 assert d['back']==dict(hero='thalla',active=0,used=1)
 assert d['noGL']['context'] and d['pause']['hidden']==0 and d['pause']['resumed']>0
 for pref,settings in [('system',[True,False]),('account',[False,True])]:
  a,b,c=d[pref]['pixels']
  assert d[pref]['settings']==settings and a!=b==c
 b=d['budget'];t=b['times']
 assert b['elapsed']>=30000 and len(b['commands'])==30
 assert abs(b['fps']-1000*(len(t)-1)/(t[-1]-t[0]))<.001
 print('render',len(t),*[b[x] for x in ('elapsed','fps','p50','p95','max')],d['pause'],d['warnings'])
 rows=d['rounds']
 assert [x['canvas'] for x in rows]==[1]*11+[0,0]
 counts=[sum('.HIDDEN' in s and '.VISIBLE' in s for s in x['visibility']) for x in rows]
 print('Phaser',counts,'heap bytes',[x['heap']['usedSize'] for x in rows])
 assert counts==[1]*11+[0,0]
 for key,n in [(profile,10),('long-'+profile,50)]:
  trace=read(r/(key+'.json'))
  assert trace['build']==d['build'] and not trace['errors']
  assert len(trace['prep'])==n and len(set(trace['prep']))==1
  assert [p for _,method,p in trace['requests'] if method!='GET' and p.startswith('/api/game-run')]==['/api/game-run/start','/api'+trace['prep'][0]+'/abandon']
  assert trace['back']==d['back']
  assert len(trace['actions'])==n and len(set(a[0] for a in trace['actions'][:-1]))==1
  assert trace['actions'][0][0]!=trace['actions'][-1][0] and all('1 / 10' in a[1] for a in trace['actions'])
  assert trace['pause']['hidden']==0 and trace['pause']['resumed']>0
  rows=trace['rounds']
  assert [row['n'] for row in rows]==list(range(n+1))+['disposed']+(['classic'] if n==10 else [])
  instances=[]
  for j,row in enumerate(rows):
   expected=int(j<=n)
   assert row['properties'] and row['canvas']==expected
   assert len(row['visibility'])==expected+1
   for kind,token in [('visibility','.HIDDEN'),('visibility','.VISIBLE'),('blur','.BLUR'),('focus','.FOCUS')]:
    assert sum(token in s for s in row[kind])==expected
   if j%5==0 or j==n+1:
    assert len(row['instances'])==expected
    instances.extend(x['id'] for x in row['instances'])
   if 0<j<=n:
    paths=[p for phase,_,p in trace['requests'] if phase=='trip'+str(j)]
    trip_assets=[p.split('?')[0] for p in paths if p.startswith('/home-field/')]
    assert len(trip_assets)==len(set(trip_assets))==14
    assert not any('mountField-' in p for p in paths)
    if j==n:
     assert paths.count('/api/bootstrap')==2
     assert [p for p in paths if p.startswith('/home-field/') or p=='/api/bootstrap'][:2]==['/api/bootstrap']*2
  assert len(set(instances))==len(instances)
  snapshots=[x for x in rows if 'instances' in x]
  for metric in ['native WebGLTexture','object ArrayBuffer']:
   counts=[x['totals'].get(metric,{}).get('count',0) for x in snapshots]
   print(key,metric,counts)
   assert counts[0]>0 and len(set(counts[:-1]))==1 and counts[-1]<counts[0]
   if metric=='native WebGLTexture':assert not counts[-1]
  if n==50:
   print('GC 15 → 45 heap delta',rows[45]['heap']['usedSize']-rows[15]['heap']['usedSize'])
   for metric in ['code','object','array','closure']:
    print(metric,'shallow bytes at 15/45',[rows[j]['totals'][metric]['bytes'] for j in [15,45]])
   print('steady DOM counts',set((x['dom']['nodes'],x['dom']['jsEventListeners']) for x in rows[5:50]))
   print('settled Classic',trace['settledClassic'])
  if n==50:
   resize=trace['resize']
   assert [x['i'] for x in resize]==[0,1,10,20]
   for x in resize:
    assert x['instances'][0]['id']==instances[-1] and len(x['instances'])==1
    assert all(x['v'][a]==x['box'][a] for a in ['width','height'])
   for k in ['native WebGLTexture','object ArrayBuffer']:
    counts=[x['totals'][k]['count'] for x in resize]
    print('resize',k,counts)
    assert counts[0]==counts[2]==counts[3]==rows[n]['totals'][k]['count']
   assert not trace['warnings'] and not trace['settledClassic']['instances']
  print(key,n,'trips, 14 paths each, one listener per type, no retained game at disposal')
  print('snapshots n, instances, bytes, nodes, listeners',[(x['n'],len(x['instances']),x['heap']['usedSize'],x['dom']['nodes'],x['dom']['jsEventListeners']) for x in rows if 'instances' in x])
 out=r/'screenshots/isolated/full/tasks'
 frames=read(out/'home-field-e2a/raw'/(profile+'.json'))
 assert all(f['grounded'] for f in frames)
 assert {'left','right'}<={f['facing'] for f in frames if f['walking'] and f['behind']}
 print('isolated movement frames',len(frames),'behind',sum(f['behind'] for f in frames))
 print('isolated run',read(out/'home-field-e1/raw'/(profile+'.json')))
 for key in ['limited','moderate','severe']:
  path=r/'screenshots'/profile/key
  a=read(path.with_suffix('.json'))
  assert a['build']==d['build'] and sha(path.with_suffix('.png'))==a['sha256']
  assert a['canvas']==int(key!='severe')
  if key=='severe':
   assert a['stages'][-2][0]=='true' and a['stages'][-1][0]=='classic'
   assert 5000<=a['stages'][-1][1]-a['stages'][-2][1]<5500
  assert a['events']==([{'reason':'timeout'}] if key=='severe' else [])
  print(key,a['stages'][-2:],a['events'])
 depth=read(r/('depth-'+profile+'.json'))
 assert depth['build']==d['build'] and not depth['errors'] and not depth['warnings']
 assert [p['x'] for p in depth['points']]==[732,900]
 assert len(depth['shots'])==6
 for m in depth['shots']:
  p=r/'screenshots'/depth['name']/m['label']
  assert read(p.with_suffix('.json'))==m and sha(p.with_suffix('.png'))==m['sha256']
 assert b['fps']>=60
 dt=sorted(y-x for x,y in zip(t,t[1:]))
 assert b['p50']==dt[len(dt)//2] and b['p95']==dt[int(len(dt)*.95)] and b['max']==max(dt)
 assert len(set((x['dom']['nodes'],x['dom']['jsEventListeners']) for x in rows[5:50]))==1
 assert trace['settledClassic']['instances']==[]
 run=read(out/'home-field-e1/raw'/(profile+'.json'))
 assert run['balances']==['0','0','1 / 10'] and run['spawn']==dict(x=896,y=760,facing='up')
 assert run['prep'].split('?')[0]==run['resumed']
 assert run['mutations']==['/api/game-run/start','/api'+run['resumed']+'/abandon']
from statistics import median
loaded=read(r/'paired-loaded.json')
paired=read(r/'paired.json')
assert loaded['builds']==paired['builds'] and len(loaded['rows'])==32
assert sha(r/'f.sha256')==sha(r.parent.parent/'home-field-f-recheck/raw/build.sha256')
assert log('f-check').count(': OK')==len((r/'f.sha256').read_text().splitlines())
assert len(paired['rows'])==32
for key in ('f','build'):
 assert paired['builds'][key]['hash']==sha(r/(key+'.sha256'))
 for mobile in [False,True]:
  group=[x for x in paired['rows'] if x['key']==key and x['mobile']==mobile]
  assert [x['pair'] for x in group]==list(range(8))
  assert all(x['coldStatus']==200 and x['warmStatus'] in (200,304) for x in group)
  print('paired medians',key,mobile,*[median(x[phase] for x in group) for phase in ('cold','warm')])
print('PASS')
