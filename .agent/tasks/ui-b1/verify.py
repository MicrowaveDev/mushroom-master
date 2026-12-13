from pathlib import Path
import hashlib, json, sys, struct

task=Path('.agent/tasks/ui-b1')
raw=task/'raw'
manifest=raw/'reviewed.sha256'
files=[Path(p) for p in '''
docs/user-flows.md
web/src/pages/PrepScreen.js
web/src/components/prep/WorkshopMenu.js
web/src/components/prep/BackpackZone.js
web/src/components/prep/RunHud.js
web/src/components/prep/StorageZone.js
web/src/home-field/workshop.css
tests/game/home-field-workshop.spec.js
tests/game/home-field-rewards.spec.js
tests/game/woodland-surfaces.js
'''.split()]
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
if '--seal' in sys.argv:
    assert not manifest.exists()
    files.extend(p for p in task.rglob('*') if p.is_file() and p!=task/'verdict.json')
    manifest.write_text(''.join(f'{digest(p)}  {p}\n' for p in sorted(files)))
elif '--gallery' in sys.argv:
    assert not manifest.exists()
    html=['''<!doctype html><html lang="ru"><meta charset="UTF-8"><meta name="viewport" content="width=device-width">
    <title>B1 · Мастерская</title><style>
    body{margin:2vw auto;background:#082e28;color:#fff6da;font:16px system-ui;max-width:1440px;padding:12px}
    h1,h2{font-family:Georgia;color:#ffdf91}section{display:flex;flex-wrap:wrap;gap:16px;padding-bottom:24px;border-bottom:1px solid #78a48d}
    article{width:min(100%,680px)}img{max-width:100%;display:block;margin:12px 0}a{color:#c7eed6}
    nav{position:sticky;top:0;background:#082e28;padding:12px;display:flex;gap:12px;flex-wrap:wrap}h2{scroll-margin-top:5rem}
    </style><h1>B1 · Мастерская</h1><p>5cd65af → 689a764 + B1 · Закрытый пилот · Нажмите на кадр для исходного размера.</p>''']
    states={'panel':'Поляна','shop':'Магазин','place':'Размещение','menu':'Меню','manual':'Вручную','details':'Подробнее','long':'Длинная строка','loading':'Загрузка','error':'Ошибка','empty':'После повтора'}
    html.append('<nav>'+''.join(f'<a href="#{k}">{v}</a>' for k,v in states.items())+'</nav>')
    n=0
    for state,title in states.items():
        html.append(f'<h2 id="{state}">{title}</h2>')
        for p in sorted((raw/'after').glob(f'*-{state}-*.png'),key=lambda p:(int(p.stem.split('-')[2]),p.stem)):
            html.append('<h3>'+p.stem+'</h3><section>')
            for stage,label in [('before','До'),('after','После')]:
                img=raw/stage/p.name
                if not img.exists():
                    assert state not in ('shop','place')
                    continue
                j=json.loads(img.with_suffix('.json').read_text())
                assert j['screenshot']==p.name and not j['brokenImages']
                assert struct.unpack('>II',img.read_bytes()[16:24])==(j['viewport']['width'],j['viewport']['height'])
                if stage=='after': assert not j['overflowX']
                u=f'{stage}/{p.stem}'
                html.append(f'<article>{label} · <a href="{u}.json">JSON</a> · <a href="{u}.rect.json">Геометрия</a><a href="{u}.png"><img loading="lazy" src="{u}.png" alt="{p.stem}"></a></article>')
                n+=1
            html.append('</section>')
    assert n==104,n
    (raw/'gallery.html').write_text('\n'.join(html)+'</html>')
    print(n,'pairs')
else:
    entries=[line.split('  ',1) for line in manifest.read_text().splitlines()]
    assert set(map(str,files)) <= {p for _,p in entries}
    for sha,p in entries: assert digest(Path(p))==sha,p
    print(len(entries),'hashes OK')
