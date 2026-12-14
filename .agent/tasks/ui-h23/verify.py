"""From Mushroom root. Read only unless --gallery or --freeze is supplied."""
import hashlib, json, re, sqlite3, sys
from pathlib import Path

task=Path('.agent/tasks/ui-h23')
raw=task/'raw'
manifest=raw/'reviewed.sha256'
def data(path):
    return json.loads(path.read_text())
def log(key):
    return (raw/(key+'.log')).read_text()

assert '# pass 700' in log('unit') and '# fail 0' in log('unit')
for i in range(1,31):
    one=log('level-'+str(i))
    assert 'solo run shop includes character item at level 5' in one and 'character item appears in all three solo offer phases' in one and '# pass 2' in one and '# skipped 0' in one and '# fail 0' in one
assert 'level: 5' in log('levels') and 'level: 9' in log('levels')
if '--partial' not in sys.argv:
    run=log('browser')
    count=int(re.search(r'Running (\d+) tests',run)[1])
    assert count==80 and str(count)+' passed' in run and not re.search(r'\d+ failed\b',run)
    print('Registered E2E',count)
assert log('empty').count('picker PASS')==2 and len(list((raw/'stress').glob('*.png')))==42
assert log('classic').count('Classic PASS')==8
for job in ('ordinary','pilot'):
    assert 'built in' in log(job)
for p in raw.glob('*/*.png'):
    info=data(p.with_suffix('.json'))
    assert info['screenshot']==p.name and not info.get('overflowX','element' not in info) and not info['brokenImages'],p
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
        assert f"RETURN {lang} {width} [ [ true, '1', '1', true ] ]" in log('windows-after')
        assert f'EXIT {lang} rgb(255, 241, 166) solid 3px' in log('windows-after')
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
        old,new=[data(raw/folder/(name+'.json')) for folder in ('gaps','after')]
        assert old['document']==new['document'] and old['box']==new['box'],name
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
print('pairs',len(list(raw.rglob('*.png'))))
if '--gallery' in sys.argv:
    assert not manifest.exists() and '--sqlite' in sys.argv
    (raw/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    html="""<!doctype html><html lang="ru"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>H23 · Проверка интеграции</title>
<style>body{background:#0b241e;color:#fff4d4;font:16px/1.5 system-ui;max-width:1180px;margin:auto;padding:16px}a{color:#ffd886}div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}img{width:100%;max-height:70vh;object-fit:contain;display:block;margin:10px auto}figure{margin:0;background:#14362c;padding:10px;overflow-wrap:anywhere}h2{border-top:1px solid #76988e;padding-top:20px;scroll-margin-top:5em}nav{position:sticky;top:0;background:#0b241e;padding:10px}@media(max-width:600px){div{grid-template-columns:1fr}}</style>
<h1>H23 · Закрытый пилот</h1><p>Слева контрольный проход на 867e953, справа проверяемая версия. Во втором проходе ответ старта теряется после записи. Цена рамки относится к тестовому каталогу. Покупку отменили. Каждый кадр открывается целиком.</p>
<nav><a href="#small">348 px</a> · <a href="#hud">Окна</a> · <a href="#ru">RU</a> · <a href="#en">EN</a> · <a href="#tests">E2E</a> · <a href="summary.json">Забеги</a></nav>"""
    def frame(p,caption):
        path=p.relative_to(raw)
        return f'<figure>{caption} · <a href="{path.with_suffix(".json")}">JSON</a><a href="{path}"><img loading="lazy" src="{path}" alt="{p.stem}"></a></figure>'
    def section(title,key,paths):
        global html
        html+=f'<h2 id="{key}">{title}</h2><div>'
        for p in paths:
            baseline=raw/p.parent.name.replace('after','before')/p.name
            pair=p!=baseline and baseline.exists()
            if pair: html+=frame(baseline,'До · '+p.stem)
            html+=frame(p,('После · ' if pair else '')+p.stem)
        html+='</div>'
    section('Увеличение до 125%','small',[raw/'after'/f'{l}-{s}-348-125.png' for l in ['ru','en'] for s in ['01-home','05-workshop','05-offer','12-recap']])
    section('Возврат фокуса, отряд, подтверждения','hud',sorted((raw/'windows-after').glob('*.png')))
    for lang in ['ru','en']:
        section(lang.upper(),lang,sorted((raw/'after').glob(lang+'-*.png')))
    section('Промежуточная проверка просветов','gaps',sorted((raw/'gaps').glob('*.png')))
    section('Обновление итогов до изменений','refresh',sorted((raw/'before').glob('*12-refreshed*.png')))
    html+='<h2 id="tests">Профильные проверки</h2>'
    for d in sorted(raw.iterdir()):
        if d.is_dir() and d.name not in ['before','after','gaps','windows-before','windows-after']:
            section(d.name,d.name,sorted(d.glob('*.png')))
    (raw/'gallery.html').write_text(html+'</html>')
if (raw/'gallery.html').exists():
    for path in re.findall(r'(?:href|src)="([^"#]+)"',(raw/'gallery.html').read_text()):
        assert (raw/path).is_file(),path
if '--freeze' in sys.argv:
    assert not manifest.exists() and '--partial' not in sys.argv
    files=[p for p in task.rglob('*') if p.is_file() and p.name!='verdict.json']
    files+=list(Path('tests/game').glob('home-field-*.spec.js'))
    files+=list(map(Path,(task/'transfer.txt').read_text().splitlines()))
    files+=list(map(Path,['web/src/home-field/HomeField.js','web/src/pages/HomeScreen.js','web/src/composables/useGameRun.js',
      'web/src/home-field/ArenaStage.js','web/src/pages/RunCompleteScreen.js','tests/game/e2e-helpers.js','tests/game/screenshot-capture.js',
      'tests/game/run-recap-hero.test.js','tests/web/field-start-recovery.test.js','app/scripts/runners/run-game-playwright.js','tests/game/round-resolution.test.js','tests/game/helpers.js']))
    manifest.write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p)+'\n' for p in sorted(set(files))))
print('H23 proof checks complete.')
