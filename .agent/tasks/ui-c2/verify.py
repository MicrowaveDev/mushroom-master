import json,hashlib,sys,os
from pathlib import Path
f=Path('.agent/tasks/ui-c2')
r=f/'raw'
digest=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
shots=sorted(r.glob('*/*.png'))
assert len(shots)==213,len(shots)
for p in shots:
    j=json.loads(p.with_suffix('.json').read_text())
    assert j['screenshot']==p.name and not j['overflowX'] and not j['brokenImages'],p
for label,n in [('before',100),('after',100),('empty',2),('freeze',2),('movement',8),('focus',1)]:
    assert len(list((r/label).glob('*.png')))==n
log=(r/'after.log').read_text()
probe=(r/'probe.log').read_text()
for w in [348,375,390,1280,1440]:
    for l in ['ru','en']:
        for suffix in ['','-large']:
            key=f'{w}-{l}{suffix}'
            for state in ['closed','open','bell','journal','shop']:
                for phase in ['before','after']:
                    assert (r/phase/f'{key}-{state}.png').exists()
            assert key+' bell width height hits [ 46, 46, 46 ]' in log
            assert key+' return PASS' in log
            diag=json.loads(probe.split(key+' bell ')[1].splitlines()[0])
            assert diag['hits']==diag['width']==46 and diag['clearance']>=0
            report=json.loads(log.split(key+' closed ')[1].splitlines()[0])
            assert report['inset']>=16 and not report['wrapped']
            for state in ['closed','open']:
                report=json.loads(log.split(key+' '+state+' ')[1].splitlines()[0])
                assert not report['blocked'] and not report['overflow'] and report['canvas']==1
for l in ['ru','en']:
    assert l+' picker PASS' in (r/'empty.log').read_text()
for name,mark in [('browser','27 passed'),('plain','21 passed'),('unit','# pass 679')]:
    assert mark in (r/(name+'.log')).read_text()
assert (r/'classic.log').read_text().count('Classic PASS')==8
print(len(shots),'pairs checked')
if '--gallery' in sys.argv:
    assert not (r/'reviewed.sha256').exists()
    html=['''<!doctype html><html lang="ru"><meta charset=utf-8><title>C2 · 8b0e618</title>
<style>body{background:#102720;color:#fff4d9;font:16px system-ui;margin:3vw}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:14px}img{width:100%;display:block;margin:10px 0}a{color:#ffe197}article{min-width:0}</style>
<h1>C2 · нижняя панель В · 8b0e618</h1><p>До (689a764) и после (8b0e618). Large обозначает 125% с отступами Telegram, длинным именем и двумя балансами 12 345. Focus — кадр 8b0e618 до исправления фокуса. Внизу страницы движение к метке и пауза.</p>''']
    for prefix in [f'{w}-{l}{suffix}' for w in [348,375,390,1280,1440] for l in ['ru','en'] for suffix in ['','-large']]+['empty','freeze','mobile','desktop']:
        html.append(f'<h2>{prefix}</h2><section>')
        for p in sorted(shots,key=lambda p:(['ru','en','step','end'].index(p.stem.split('-')[-1]) if p.parent.name=='movement' else 4,p.stem.split('-')[-1],{'before':0,'focus':1}.get(p.parent.name,2))):
            if prefix in ('mobile','desktop') and not p.stem.startswith(prefix): continue
            if not (p.stem.startswith(prefix+'-') and p.parent.name=='movement' or p.parent.name==prefix or any(p.stem==prefix+'-'+name for name in ['closed','open','shop','bell','journal'])): continue
            q=p.relative_to(r)
            html.append(f'<article>{q.parent} · {p.stem} · <a href="{q.with_suffix(".json")}">JSON</a><a href="{q}"><img loading=lazy src="{q}"></a></article>')
        html.append('</section>')
    (r/'gallery.html').write_text(''.join(html))
    old=Path(os.environ['O'])/'.agent/tasks/ui-c2-panel/raw/after'
    comp=[(p.name,digest(p)==digest(old/p.name)) for p in (r/'after').glob('*.png') if (old/p.name).exists()]
    print(len(comp),sum(v for k,v in comp))
    (r/'panel.json').write_text(json.dumps(dict(sorted(comp)),indent=2))
