"""Read-only consistency check. Report the lifecycle failure separately."""
from pathlib import Path
import hashlib, json, collections
r=Path(__file__).parent/'raw'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
assert (r/'before').read_bytes()==(r/'after').read_bytes()==(r/'afterExtras').read_bytes()
assert len((r/'before').read_text().splitlines())==56
for job,token in [('full','117 passed'),('candidate','1 passed'),('camera','2 passed'),('dev','PASS'),('pilot','PASS'),('unit','# pass 673')]:
 assert token in (r/(job+'.log')).read_text()
for profile in ('desktop','mobile'):
 d=read(r/(profile+'.json'))
 assert d['build']==sha(r/'build.sha256')
 assert not d['errors']
 for m in d['shots']:
  p=r/'screenshots'/profile/m['label']
  assert read(p.with_suffix('.json'))==m and sha(p.with_suffix('.png'))==m['sha256']
 def urls(phase):return [x for k,_,x in d['requests'] if k==phase and x.startswith('/')]
 for phase in ('cold','warm','rollback','noGL','slow','slow2','trip1','trip10'):
  u=urls(phase)
  field=[a for a in u if a.startswith('/home-field/')]
  scene=[a for a in u if '/mountField-' in a and a.endswith('.js')]
  print(profile,phase,'bootstrap',u.count('/api/bootstrap'),'engine JS',len(scene),'field',len(field),'ready',d.get(phase,{}).get('ready'))
  if phase in ('cold','warm'):
   assert len(scene)==1 and len(field)==14 and len(set(field))==14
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
 print('FAIL retained Phaser handlers' if counts[-2] or max(counts)>1 else 'PASS lifecycle')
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
  assert a['events']==([{'reason':'timeout'}] if key=='severe' else [])
  print(key,a['stages'][-2:],a['events'])
