"""Read-only unless --gallery is requested in a fresh evidence directory."""
from pathlib import Path
import json
import sys

r = Path('.agent/tasks/ui-c2-recovery/raw')
widths = {348: 620, 375: 667, 390: 844, 1280: 900, 1440: 900}
html = ['''<!doctype html><html lang="ru"><meta charset=utf-8><title>Старт с поляны · #11</title>
<style>body{margin:3vw;background:#102720;color:#fff4d9;font:16px system-ui}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:16px}
img{display:block;width:100%;margin-top:.6em}a{color:#ffe197}</style>
<h1>Потеря ответа после создания забега</h1>
<p>До исправления повторный POST возвращал 409. После исправления клиент читает состояние и открывает мастерскую без перезагрузки. Последний кадр каждой группы показывает первое предложение после прокрутки.</p>''']
seen = set()
for lang in ['ru', 'en']:
    html.append(f'<h2>{lang.upper()}</h2>')
    for job in ['before', 'after']:
        trace = json.loads((r/job/f'{lang}-trace.json').read_text())
        assert not trace['initial']['runs'] and trace['status'] == 200 and not trace['errors']
        assert trace['pending'] == trace['final'] and trace['used'] == 1
        assert [x['game_run_id'] for x in trace['final']['runs']] == [trace['run']]
        assert trace['posts'].count('/api/game-run/start') == (2 if job=='before' else 1)
        if job == 'before':
            assert trace['retry'] == 409 and trace['history'] == []
        else:
            assert trace['history'] == ['/game-run/'+trace['run']] and not trace.get('reload')
            assert len(trace['offer']) == 5 and trace['offer'] == trace['uiOffer']
        html.append(f'<a href="{job}/{lang}-trace.json">{job} · SQLite и запросы</a> ')
    for w,h in widths.items():
        for zoom in [100,125]:
            html.append(f'<h3>{w} × {h} · {zoom}%</h3><section>')
            for job, states in [('before',['home','loading','lost','retry']),('after',['home','loading','workshop','offer'])]:
                for state in states:
                    if state in ['loading','lost'] and (w,zoom)!=(390,100):
                        continue
                    p = Path(job)/f'{lang}-{state}-{w}-{zoom}.png'
                    info = json.loads((r/p.with_suffix('.json')).read_text())
                    assert info['viewport'] == {'width':w,'height':h} and info['zoom']==zoom
                    assert info['screenshot']==p.name and (r/p).stat().st_size>10000
                    assert not info['overflowX'] and not info['brokenImages'],p
                    if state in ['home','retry','lost','offer']:
                        assert info['box']['hit'] and min(info['box']['width'],info['box']['height'])>=44,p
                    seen.add(r/p)
                    html.append(f'<article>{job} · {state} <a href="{p.with_suffix(".json")}">JSON</a><a href="{p}"><img loading=lazy src="{p}" alt="{p.stem}"></a></article>')
            html.append('</section>')
assert seen == set(r.glob('*/*.png')) and len(seen)==106
print(len(seen),'pairs and four recovery traces checked')
if '--gallery' in sys.argv:
    assert not (r/'reviewed.sha256').exists()
    (r/'gallery.html').write_text(''.join(html))
