"""From Mushroom root. Read only unless --gallery or --freeze is supplied."""
import hashlib, json, re, sqlite3, sys
from pathlib import Path

task=Path('.agent/tasks/ui-b5')
raw=task/'raw'
manifest=raw/'reviewed.sha256'
def data(path):
    return json.loads(path.read_text())
def log(key):
    return (raw/(key+'.log')).read_text()

assert '# pass 685' in log('unit') and '# fail 0' in log('unit')
assert '23 passed' in log('browser') and 'failed' not in log('browser')
assert log('classic').count('Classic PASS')==8
for job in ('ordinary','pilot'):
    assert 'built in' in log(job)
for p in raw.glob('*/*.png'):
    info=data(p.with_suffix('.json'))
    assert info['screenshot']==p.name and not info.get('overflowX','element' not in info) and not info['brokenImages'],p
    if p.parent.name in ['after','before','direct']:
        with p.open('rb') as file:
            header=file.read(24)
        assert [int.from_bytes(header[i:i+4],'big') for i in [16,20]]==[info['viewport'][k] for k in ('width','height')]
        assert '?' not in info['url'] and info.get('box',{}).get('hit',True),p

summary=[]
for job in ('direct','before','after'):
    dbpath=next(Path(line) for line in log(job).splitlines() if line.endswith('.sqlite'))
    db=None
    if '--sqlite' in sys.argv:
        assert dbpath.resolve().parent==Path('tmp').resolve()
        db=sqlite3.connect(dbpath.as_uri()+'?mode=ro',uri=True)
        assert db.execute('select count(*) from game_runs').fetchone()==(2,)
    for lang in ('ru','en'):
        d=raw/job
        t=data(d/(lang+'-trace.json'))
        assert t['job']==('after' if job=='direct' else job) and not t['errors']
        assert not t['initial']['runs'] and t['initial']['wallet']==t['initial']['mycelium']==0
        assert t['final']==t['returned']==t['rounds'][-1]
        if job!='direct':
            assert t['hero']=='thalla' and t['hero'] in t['roster']
            assert not t['arrival']['images'] and not t['arrival']['assets']
            assert t['refresh']['images'][0][0]=='recap-chibi' and t['refresh']['images'][0][1]>0
            print('AC5 FAIL',lang,'missing Thalla at first recap')
        run,=t['started']['runs']
        key=run['game_run_id']
        assert t['posts'].count('/api/game-run/start')==(2 if job!='before' else 1)
        assert t['posts'].count('/api/game-run/'+key+'/ready')==len(t['rounds'])
        if job!='before':
            assert t['response']==200 and t['retry']['status']==409 and t['retry']['body']['success']==False
            assert t['pending']==t['retry']['db']==t['started']
            assert t['restored']==t['chosen'] and t['sessionChanged']
            print('AC2 FAIL',lang,t['retry']['body']['error'])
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
            assert db.execute('select battle_id from game_rounds where game_run_id=? order by round_number',(key,)).fetchall()==[(r['battle_id'],) for r in s['rounds']]
            assert db.execute('select event_index,event_type from battle_events where battle_id=? order by event_index',(t['battle'],)).fetchall()==[(e['event_index'],e['event_type']) for e in t['events']]
            assert db.execute('select count(*),sum(delta) from player_wallet_transactions where source_id like ?',(key+'%',)).fetchone()==(len(s['tx']),s['wallet'])
        for state in ('01-home','05-workshop','05-long','09-fight','10-result','12-recap','13-replay'):
            for width,height in [(348,620),(375,667),(390,844),(1280,900),(1440,900)]:
                for zoom in (100,125):
                    p=d/f'{lang}-{state}-{width}-{zoom}.json'
                    assert data(p)['viewport']==dict(width=width,height=height) and data(p)['box']['hit']
        summary.append(dict(job=job,lang=lang,run=key,rounds=n,wins=wins,mycelium=totals[0],spore=totals[1],events=len(t['live']),frames=len(t['shots'])))
        print(summary[-1])
    if db: db.close()

if '--gallery' in sys.argv:
    assert not manifest.exists()
    (raw/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>B5 · Забег</title>
<style>body{background:#0b241e;color:#fff4d4;font:16px/1.5 system-ui;max-width:1180px;margin:auto;padding:16px}a{color:#ffd886}div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}img{width:100%;max-height:70vh;object-fit:contain;display:block;margin:10px auto}figure{margin:0;background:#14362c;padding:10px}h2{border-top:1px solid #76988e;padding-top:20px}nav{position:sticky;top:0;background:#0b241e;padding:10px}</style>
<h1>B5 · Забег на f77a32e</h1><p>До — обычный проход. После — потерян ответ 200, повтор старта получил 409. Вход через обновлённую поляну восстанавливает забег. Независимые бои, одинаковая версия.</p>
<nav><a href="#retry">Сбой</a> · <a href="#ru">RU</a> · <a href="#en">EN</a> · <a href="summary.json">Сводка</a></nav>"""
    def frame(p,caption):
        path=p.relative_to(raw)
        return f'<figure>{caption} · <a href="{path.with_suffix(".json")}">JSON</a><a href="{path}"><img loading="lazy" src="{path}" alt="{p.stem}"></a></figure>'
    html+='<h2 id="retry">Повторный старт и восстановление</h2>'
    for state in ['03-loading','04-lost','04-retry','04-continue','07-restored']:
        html+=f'<h3>{state}</h3><div>'+''.join(frame(raw/'after'/f'{lang}-{state}-390-100.png',lang) for lang in ['ru','en'])+'</div>'
    html+='<h2>Итоги · до и после обновления страницы</h2>'
    for lang in ['ru','en']:
        html+='<div>'+''.join(frame(raw/'after'/f'{lang}-12-{state}-390-100.png',state) for state in ['recap','refreshed'])+'</div>'
        html+='<h3>Прямой проход без обновления итогов</h3><div>'+''.join(frame(raw/'direct'/f'{lang}-{state}-390-100.png',state) for state in ['12-recap','13-replay','14-return'])+'</div>'
    for lang in ['ru','en']:
        html+=f'<h2 id="{lang}">{lang.upper()}</h2>'
        for p in sorted((raw/'before').glob(lang+'-*.png')):
            html+=f'<h3>{p.stem}</h3><div>'+frame(p,'До')+frame(raw/'after'/p.name,'После')+'</div>'
    (raw/'gallery.html').write_text(html)
if '--freeze' in sys.argv:
    assert not manifest.exists()
    files=[p for p in task.rglob('*') if p.is_file() and 'b5-debug' not in p.parts and p.name!='verdict.json']
    files+=list(Path('tests/game').glob('home-field-*.spec.js'))
    files+=list(map(Path,['web/src/home-field/HomeField.js','web/src/pages/HomeScreen.js','web/src/composables/useGameRun.js',
        'web/src/main.js','vendor/backpack-game-core/src/client/view-model.js','web/src/home-field/ArenaStage.js','web/src/pages/RunCompleteScreen.js','tests/game/e2e-helpers.js','tests/game/screenshot-capture.js',
        'app/scripts/runners/run-game-playwright.js','vendor/backpack-game-core/src/server/ports/mushroom/gameplay/run-service.js']))
    manifest.write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p)+'\n' for p in sorted(files)))
print('Proof checks complete. Product CHANGES for AC2 and AC5.')
