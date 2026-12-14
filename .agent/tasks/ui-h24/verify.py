"""From Mushroom root. Read only unless --gallery or --freeze is supplied."""
import hashlib, json, re, sqlite3, sys
from pathlib import Path

task=Path('.agent/tasks/ui-h24')
raw=task/'raw'
manifest=raw/'reviewed.sha256'
def data(path):
    return json.loads(path.read_text())
def log(key):
    return (raw/(key+'.log')).read_text()

assert log('empty').count('picker PASS')==2 and len(list((raw/'stress').glob('*.png')))==42
assert log('classic').count('Classic PASS')==8
for job in ('ordinary','pilot'):
    assert 'built in' in log(job)
decoded={int(line.split()[1]):json.loads(line.split(' ',2)[2]) for line in log('decode').splitlines() if line.startswith('DECODE ')}
assert set(decoded)=={375,390,1440}
for p in raw.glob('*/*.png'):
    info=data(p.with_suffix('.json'))
    assert info['screenshot']==p.name and not info.get('overflowX','element' not in info),p
    if p.parent.name=='loading':
        # Immediate bootstrap capture before image decode. Require the exact
        # URLs to decode successfully and a separate clean settled frame.
        w=info['viewport']['width']
        assert [i['src'] for i in info['brokenImages']]==[i['src'] for i in decoded[w]]
        assert all(i['width']>0 and i['height']>0 for i in decoded[w])
        assert not data(raw/'decoded'/f'{w}-ready.json')['brokenImages']
    else:
        assert not info['brokenImages'],p
    if p.parent.name in ['after','before']:
        with p.open('rb') as file:
            header=file.read(24)
        assert [int.from_bytes(header[i:i+4],'big') for i in [16,20]]==[info['viewport'][k] for k in ('width','height')]
        assert '?' not in info['url'] and info.get('box',{}).get('hit',True),p

summary=[]
for job in ('before','after'):
    dbpath=next(Path(line) for line in log(job).splitlines() if line.endswith('.sqlite'))
    db=None
    if '--sqlite' in sys.argv:
        assert dbpath.resolve().parent==Path('tmp').resolve()
        db=sqlite3.connect(dbpath.as_uri()+'?mode=ro',uri=True)
        assert db.execute('select count(*) from game_runs').fetchone()==(2,)
    for lang in ('ru','en'):
        d=raw/job
        t=data(d/(lang+'-trace.json'))
        assert t['job']==job and not t['errors']
        assert not t['initial']['runs'] and t['initial']['wallet']==t['initial']['mycelium']==0
        assert t['final']==t['returned']==t['rounds'][-1]
        assert t['hero']=='thalla' and t['hero'] in t['roster']
        assert (t['readyHero']['player'] or t['readyHero']['lastRound'])==t['hero']
        assert t['arrival']['images'][0][0]=='recap-chibi' and t['arrival']['images'][0][1]>0
        assert 'thalla-'+t['tone']+'-' in t['arrival']['art']
        for tone in ['cleared','eliminated']:
            assert any('thalla-'+tone+'-' in url and status==200 for url,status in t['arrival']['assets'])
        run,=t['started']['runs']
        key=run['game_run_id']
        assert t['posts'].count('/api/game-run/start')==1 and t['used']==1
        assert t['posts'].count('/api/game-run/'+key+'/ready')==len(t['rounds'])
        entry=t['entry']
        assert entry['visits']==['/game-run/'+key] and not any(r['navigation'] for r in entry['requests'])
        assert not any(status==409 for _,status in entry['responses'])
        assert len(t['uiOffer'])==5
        methods=[r['method']+' '+r['path'] for r in entry['requests']]
        if job=='after':
            assert methods==['POST /api/game-run/start','GET /api/bootstrap']
            assert ['/api/bootstrap',200] in entry['responses']
            assert t['response']==200 and t['pending']==t['started']
            assert t['committed']==dict(id=key,offer=t['uiOffer'])
            assert t['restoredStart']==dict(id=key,offer=t['uiOffer'],used=1)
            assert t['restored']==t['chosen'] and t['sessionChanged'] and 'refresh' not in t
        else:
            assert methods==['POST /api/game-run/start'] and t['refresh']['art']==t['arrival']['art']
        bought,=[item for item in t['chosen']['items'] if item['x']==-1 and item['artifact_id']=='spore_needle']
        assert any(it['id']==bought['id'] and it['x']>=0 for it in t['rounds'][0]['items'])
        for n,s in enumerate(t['rounds'],1):
            current,=s['runs']
            assert current['game_run_id']==key and current['completed_rounds']==n
            assert [r['round_number'] for r in s['rounds']]==list(range(1,n+1))
            assert len({r['battle_id'] for r in s['rounds']})==n
            final=n==len(t['rounds'])
            assert current['status']==('completed' if final else 'active')
            wins=sum(r['outcome']=='win' for r in s['rounds'])
            assert current['wins']==wins and current['losses']==n-wins
            bonus,xp=(0,0) if not final or wins<3 else (5,2) if wins<5 else (10,5) if wins<7 else (20,10)
            assert len(s['tx'])==n+int(bonus>0) and len({x['source_id'] for x in s['tx']})==len(s['tx'])
            for row,tx in zip(s['rounds'],s['tx']):
                spore,mycelium=(2,15) if row['outcome']=='win' else (1,5)
                assert [row['spore_awarded'],row['mycelium_awarded']]==[spore,mycelium]
                assert tx['reason']=='run_round_reward' and tx['delta']==spore
                assert tx['source_id'].startswith(key+':'+str(row['round_number'])+':')
            assert s['wallet']==sum(x['delta'] for x in s['tx'])==n+wins+bonus
            assert s['mycelium']==n*5+wins*10+xp
        assert len(s['season'])==1 and s['season'][0]['game_run_id']==key
        totals=[s['mycelium'],s['wallet']]
        assert list(map(int,t['earnings']))==list(map(int,re.findall(r'\d+',t['wallet'])))==totals
        assert t['live']==t['replay'] and all(t['live']) and len(t['live'])>2
        assert t['battle']==s['rounds'][-1]['battle_id']
        assert [e['event_index'] for e in t['events']]==list(range(len(t['live'])))
        if db:
            daily=db.execute('''select p.completed_rounds,d.battle_starts,b.balance,m.mycelium
                from game_run_players p join daily_rate_limits d using(player_id)
                join player_wallet_balances b using(player_id)
                join player_mushrooms m using(player_id,mushroom_id)
                where currency_code='soft_coin' and game_run_id=?''',(key,)).fetchall()
            assert daily==[(n,1,s['wallet'],s['mycelium'])]
            assert db.execute('select count(*) from player_season_runs where game_run_id=?',(key,)).fetchone()==(1,)
            assert db.execute('select battle_id from game_rounds where game_run_id=? order by round_number',(key,)).fetchall()==[(r['battle_id'],) for r in s['rounds']]
            assert db.execute('select event_index,event_type from battle_events where battle_id=? order by event_index',(t['battle'],)).fetchall()==[(e['event_index'],e['event_type']) for e in t['events']]
            assert db.execute('select count(*),sum(delta) from player_wallet_transactions where source_id like ?',(key+'%',)).fetchone()==(len(s['tx']),s['wallet'])
        for state in ('01-home','05-workshop','05-offer','05-long','09-fight','10-result','12-recap','13-replay'):
            for width,height in [(348,620),(375,667),(390,844),(1280,900),(1440,900)]:
                for zoom in (100,125):
                    p=d/f'{lang}-{state}-{width}-{zoom}.json'
                    assert data(p)['viewport']==dict(width=width,height=height) and data(p)['box']['hit']
                    if state=='12-recap':
                        hero=data(p)['hero']
                        assert hero['width']>0 and hero['height']>0 and hero['x']>=0 and hero['y']>=0
                        assert hero['x']+hero['width']<=width+1 and hero['y']+hero['height']<=height+1
        assert len(t['shots'])==len(list(d.glob(lang+'-*.png')))
        summary.append(dict(job=job,lang=lang,run=key,start=methods,hero=t["tone"],rounds=n,wins=wins,mycelium=totals[0],spore=totals[1],events=len(t['live']),frames=len(t['shots'])))
        print(summary[-1])
    if db: db.close()

from PIL import Image
for lang in ['ru','en']:
    for width in [348,375,390,1280,1440]:
        assert f"RETURN {lang} {width} [ [ true, '1', '1', true ] ]" in log('windows')
        assert f'EXIT {lang} rgb(255, 241, 166) solid 3px' in log('windows')
        for scale in [100,125]:
            def shot(state):
                return raw/'after'/f'{lang}-{state}-{width}-{scale}.png'
            h=data(shot('01-home').with_suffix('.json'))
            assert not h['headings']
            layout=h['layout']
            assert layout['left']['x']+layout['left']['width']+3<=layout['right']['x']
            offer=data(shot('05-offer').with_suffix('.json'))['layout']
            assert len(offer)==5 and all(p['hit'] and p['end']<=p['bottom'] and p['top']<=p['y'] for p in offer)
            assert not data(shot('08-placed').with_suffix('.json'))['overflowX']
            with Image.open(shot('01-frame')) as pic:
                # The forest beside the glass should have tonal variation.
                region=pic.convert('RGB').crop((0,0,12,pic.height))
                assert region.getextrema()[1][1]-region.getextrema()[1][0]>10,shot('01-frame')
    for state in ['workshop','offer']:
        name=f'{lang}-05-{state}-348-125'
        old,new=[data(raw/folder/(name+'.json')) for folder in ('before','after')]
        # Only the recovery path taps the arrow and focuses offer 1.
        # Core src/vue/styles/index.css:9152–9155 lifts the focused card by 1px.
        expected=dict(old['box'])
        if state=='offer': expected['y']-=1
        assert old['document']==new['document'] and expected==new['box'],name
        with Image.open(raw/'after'/(name+'.png')) as pic:
            assert pic.crop((22,0,326,28)).convert('RGB').getcolors(1),name
            if state=='workshop':
                assert pic.crop((22,603,326,620)).convert('RGB').getcolors(1),name
        print(name,new['document'])
for folder,expected in [('web/dist',False),('tmp/closed-pilot/dist',True)]:
    assets=Path(folder)/'assets'
    for pattern in ['mountField-*.js','*.woff2','thalla-cleared-*.png','thalla-eliminated-*.png']:
        assert any(assets.glob(pattern))==expected,(folder,pattern)
    assert any('Woodland Nunito' in p.read_text() for p in assets.glob('*.css'))==expected
import subprocess,struct
def git(*args):
    return subprocess.check_output(['git',*args],text=True).strip()
assert git('rev-parse','HEAD')=='641410c97dd9fd7c46e6ecfec35ef43e86bb5cd8'
assert git('-C','vendor/backpack-game-core','rev-parse','HEAD')=='ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2'
assert not git('diff','HEAD') and not git('-C','vendor/backpack-game-core','status','--porcelain')
for key,n in [('game:test',700),('repeat',1241),('core',539)]:
    assert f'# pass {n}\n# fail 0\n# cancelled 0\n# skipped 0' in log(key)
for name in ('before','after','victory','windows','stress','classic','devices','recap','live','empty'):
    assert ' '+name+' 0\n' in (raw/'pilot-jobs.txt').read_text(),name
for art in 'ABC':
    source=Path('web/src/home-field/woodland/frames/'+art+'.png')
    assert hashlib.sha256(source.read_bytes()).hexdigest() in Path('docs/frame-shop-plan.md').read_text()
    assert [p.read_bytes() for p in Path('tmp/closed-pilot/dist/assets').glob(art+'-*.png')]==[source.read_bytes()]
for test,marker in [('devices','devices PASS'),('live','PASS 60'),('recap','PASS 540')]:
    assert marker in log(test)
r=raw
for lang in ['ru','en']:
    live_log = (r/'live.log').read_text()
    assert lang+' matrix PASS' in live_log and lang+' loading, error' in live_log
    receipt = json.loads(live_log.split(lang+' synthetic PASS ')[1].splitlines()[0])
    assert [receipt[k] for k in ['ledger','grants','slots','balance']] == [1,1,1,35]
    a,b,c = receipt['writes'][:3]
    assert a['key'] != b['key'] == c['key']
checks = json.loads((r/'shop/after/checks.json').read_text())
assert len(checks)==60
assert {(x['lang'],x['label']) for x in checks} == {(l,f'{w}-{s}-{a}') for l in ['ru','en']
    for w in [348,375,390,1280,1440] for s in [100,125] for a in 'ABC'}
for row in checks:
    assert not row['motion'] and not row['overflow']
    buttons = row['buttons']
    assert len(buttons)==6 and all(b['hit'] and min(b['width'],b['height'])>=44 for b in buttons)
    for i,b in enumerate(buttons):
        for other in buttons[i+1:]:
            assert b['bottom']<=other['top'] or b['right']<=other['left'] or other['right']<=b['left'], row
import re
assert int(re.search(r'offline ms (\d+)',(r/'devices.log').read_text())[1])>=65000
for file in Path('web/dist/assets').glob('*'):
    assert not re.match('^[ABC]-.*png$',file.name) and 'RecapFrame' not in file.name
    if file.suffix in ('.js','.css'):
        assert all(word not in file.read_text() for word in ['recap-trim','windowFrames','mushroom_edge','.recap-frame','Грибная кромка'])
rows=json.loads((r/'shop/recap/checks.json').read_text())
assert len(rows)==len(set(x['label'] for x in rows))==540
titles={}
for x in rows:
    lang,w,outcome,art,mode,scale=x['label'].split('-')
    key=lang,w,outcome,mode,scale
    assert x['titleBox']==titles.setdefault(key,x['titleBox']),key
    assert not x['motion'] and not x['overflow'] and len(x['trim'])==2
    assert all(b['hit'] and min(b['width'],b['height'])>=44 for b in x['buttons'])
    assert all('forest' in bg and 'props/' not in bg for bg in x['bg'])
assert len(titles)==180
clicks=[json.loads(line.split(' ',3)[3]) for line in log('transition').splitlines() if line.startswith('CLICK ')]
assert clicks==[dict(starts=1,active=True,workshop=True,field=0)]*8
assert log('transition').count('TRACE ')==24
keyboard=[json.loads(line.split(' ',3)[3]) for line in log('extra').splitlines() if line.startswith('TAB ')]
assert len(keyboard)==56 and all(k['hit'] and all(k['edges']) for k in keyboard)
assert 'PASS 40 4' in log('victory')
for language in ('ru','en'):
    observed=data(raw/'throttled'/(language+'.json'))
    assert [s['status'] for s in observed['states']]==['waiting','canvas']
    assert not observed['errors'] and not any('/game-run/start' in s for s in observed['posts'])
    assert len(observed['results'])==3 and all(b['hit'] for row in observed['results'] for b in row['boxes'])
    assert language+' PASS' in log('extra')
    for tone in ['cleared','eliminated']:
        for w in [348,375,390,1280,1440]:
            for scale in [100,125]:
                assert (raw/'victory-after'/f'{language}-{tone}-{w}-{scale}.png').is_file()
for line in (raw/'art.txt').read_text().splitlines():assert line.endswith(' 0')
assert len((raw/'art.txt').read_text().splitlines())==4
assert log('artifacts:validate_--_--all').count('OK   ')==131
assert log('season:validate_--_--all').count('OK   ')==31
assert log('h23').count(': OK')==51
assert 'FieldCatalog-' in log('isolation') and 'web/dist []' in log('isolation')
for sha in ['bundles','source','h23']:
    subprocess.run(['shasum','-a','256','-c',str(raw/(sha+'.sha256'))],stdout=subprocess.DEVNULL,check=True)
if '--gallery' in sys.argv:
    assert not manifest.exists()
    (raw/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    subprocess.run([sys.executable,str(task/'gallery.py')],check=True)
if '--pilot-only' not in sys.argv:
    registry=data(task/'tests.json')
    for key in ('full','camera','candidate','playground','screens'):
        suite=registry[key]
        assert suite['total']==len(suite['tests'])==sum(suite['result'].values())
        assert suite['result']['skipped']==int(key=='full')
        assert suite['result']['failed']==suite['result']['interrupted']==suite['result']['did not run']==0
        assert f"{suite['result']['passed']} passed" in log(key)
        assert log(key+'-input').count(': OK')==len((r/'source.sha256').read_text().splitlines())
    assert len(registry['full']['files'])==40 and registry['full']['total']==245
    assert registry['candidate']['result']['passed']==1 and registry['camera']['result']['passed']==2
    assert 'home-field-candidate-preview.spec.js' in registry['candidate']['files']
    assert 'home-field-preview.spec.js' in registry['playground']['files']
    assert 'screenshots.spec.js' in registry['screens']['files']
    if manifest.exists():
        subprocess.run(['shasum','-a','256','-c',str(manifest)],stdout=subprocess.DEVNULL,check=True)
print('H24 checks complete')
