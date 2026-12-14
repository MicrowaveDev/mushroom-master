"""Run from the root of the reviewed clone. Only --seal writes files."""
import hashlib, html, json, struct, subprocess, sys
from pathlib import Path
d = Path('.agent/tasks/home-field-h18-5')
r = d / 'raw'
base = '878a4da5342713d12a342fb8499f5e4dc33423f4'
def out(*args):
    return subprocess.check_output(args, text=True).strip()
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
assert out('git','rev-parse','HEAD') == base
assert out('git','-C','vendor/backpack-game-core','rev-parse','HEAD') == 'ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2'
assert not out('git','-C','vendor/backpack-game-core','status','--porcelain')
subprocess.check_call(['git','diff','--check'])
for art in 'ABC':
    original = Path('web/src/home-field/woodland/frames/'+art+'.png')
    assert [sha(p) for p in Path('tmp/closed-pilot/dist/assets').glob(art+'-*.png')] == [sha(original)]
    assert sha(original) in Path('docs/frame-shop-plan.md').read_text()
subprocess.check_call(['node','.agent/tasks/field-catalog/check-build.mjs'])
for log, marker in [('unit','# pass 685'),('unit','# fail 0'),('core','# pass 539'),('frames','# pass 5'),('ordinary','built in'),
                    ('pilot','built in'),('devices','devices PASS'),('recap','PASS 540'),('after','PASS 60')]:
    assert marker in (r/(log+'.log')).read_text(), log
assert (r/'classic.log').read_text().count('Classic PASS') == 8
for lang in ['ru','en']:
    log = (r/'after.log').read_text()
    assert lang+' matrix PASS' in log and lang+' loading, error' in log
    receipt = json.loads(log.split(lang+' synthetic PASS ')[1].splitlines()[0])
    assert [receipt[k] for k in ['ledger','grants','slots','balance']] == [1,1,1,35]
    a,b,c = receipt['writes'][:3]
    assert a['key'] != b['key'] == c['key']
checks = json.loads((r/'after/checks.json').read_text())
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
assert '# cancelled 0' in (r/'unit.log').read_text()
browser=(r/'browser.log').read_text()
assert '52 passed' in browser or ('50 passed' in browser and 'Port 4815 is already in use' in browser and '2 passed' in (r/'repeat.log').read_text())
for file in Path('web/dist/assets').glob('*'):
    assert not re.match('^[ABC]-.*png$',file.name) and 'RecapFrame' not in file.name
    if file.suffix in ('.js','.css'):
        assert all(word not in file.read_text() for word in ['recap-trim','windowFrames','mushroom_edge','.recap-frame','Грибная кромка'])
rows=json.loads((r/'recap/checks.json').read_text())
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
pics = sorted(r.glob('*/*.png'))
for p in pics:
    data = json.loads(p.with_suffix('.json').read_text())
    assert not data["document"]["scrollY"],p
    if data.get("rawStatusTokens"):
        assert data["rawStatusTokens"]==["accepted"] and p.parent.name=="recap" and p.name.startswith("en-") and any("Bronze Spore" in h for h in data["headings"]),p
        assert "The Deep Ring accepted the first spore of your season." in Path("app/shared/run-achievements.json").read_text()
    assert data['screenshot']==p.name and not data['brokenImages'] and not data['overflowX'],p
    assert struct.unpack('>II',p.read_bytes()[16:24])==tuple(data['viewport'][k] for k in ('width','height')),p
print('pairs',len(pics))
seen=set()
def figure(p):
    seen.add(p)
    path=str(p.relative_to(r))
    label=html.escape(p.parent.name+" · "+p.stem)
    return f'<figure><a href="{path}"><img loading="lazy" src="{path}" alt="{label}"></a><figcaption>{label} · <a href="{path[:-4]}.json">JSON</a></figcaption></figure>'
body=['''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Рамки · A5</title><style>
body{max-width:1180px;margin:auto;padding:20px;color:#fff4d7;background:#092e29;font:16px/1.45 system-ui}h1,h2{font-family:Georgia}a{color:#ffdf91}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}figure{margin:0 0 16px;overflow-wrap:anywhere}img{width:100%;height:auto;max-height:620px;object-fit:contain;background:#051e22;border-radius:12px}figcaption{font-size:14px}nav{display:flex;gap:14px;flex-wrap:wrap}</style>
<h1>Магазин · A5</h1><p>Слева бесплатная C и примерка A. Справа тот же забег и магазин после покупки и нового входа на 878a4da. Цены рамок видны только в тестовом каталоге. Нажмите на кадр для просмотра в полном размере.</p>
<nav><a href="#devices">Разрыв сети</a><a href="#recap">Все исходы</a><a href="#ru">RU</a><a href="#en">EN</a><a href="#after">Примерка и тестовые операции</a><a href="#wallet">Кошелёк</a><a href="#navigation">Переходы</a><a href="#squad">Отряд</a><a href="#rewards">Итоги</a><a href="after/checks.json">Геометрия</a></nav>''']
for lang in ('ru','en'):
    body.append(f'<h2 id="{lang}">{lang.upper()} · до и после</h2><section>')
    for p in sorted((r/'before').glob(lang+'-*.png')):
        other=r/'return'/p.name
        assert other in pics
        body.extend([figure(p),figure(other)])
    body.append('</section>')
for folder,title in [('devices','Потеря ответа'),('recap','Итоги и откат'),('after','Примерка и тестовые операции'),('wallet','Кошелёк и облики'),
                     ('navigation','Переходы'),('squad','Отряд'),('rewards','Итоги')]:
    body.append(f'<h2 id="{folder}">{title}</h2><section>')
    body.extend(figure(p) for p in pics if p.parent.name==folder and p not in seen)
    body.append('</section>')
assert seen==set(pics)
gallery='\n'.join(body)+'\n</html>\n'
manifest=r/'reviewed.sha256'
if '--seal' in sys.argv:
    assert not manifest.exists()
    (r/'gallery.html').write_text(gallery)
assert (r/'gallery.html').read_text()==gallery
assert not out('git','diff','--name-only',base)
files={Path(s) for s in out('git','ls-files','web/src/home-field','app/shared/run-achievements.json','app/server/services/window-frame-service.js','app/server/create-app.js','web/vite.config.js','tests/game/home-field-*.spec.js','tests/game/window-frames.test.js','tests/game/wallet-purchase-ui.spec.js','tests/game/home-field-wallet.test.js','tests/game/screenshot-capture.js','tests/game/frame-server.js','package.json','docs/frame-shop-plan.md','docs/ui-and-frame-sessions.md','docs/game-requirements.md','docs/user-flows.md').splitlines() if not s.endswith(('.png','.webp','.jpg','.woff2'))}
for root in ('web/dist','tmp/closed-pilot/dist'):
    files.add(Path(root)/'index.html')
    files.update(x for x in (Path(root)/'assets').glob('*') if x.suffix in ('.js','.css'))
files.update(Path('vendor/backpack-game-core/src/modules/assets').glob('*.js'))
files.update(Path(s) for s in out('git','ls-files','--others','--exclude-standard','web','tests','docs','app').splitlines())
files.update(Path('web/src/home-field/woodland/frames').glob('*.png'))
files.update([Path('web/src/home-field/RecapFrame.js'),Path('.agent/tasks/field-catalog/check-build.mjs')])
files.update(p for p in d.rglob('*') if p.is_file() and p not in [manifest,d/'verdict.json'])
listing=''.join(f'{sha(p)}  {p}\n' for p in sorted(files))
if '--seal' in sys.argv:manifest.write_text(listing)
assert manifest.read_text()==listing
print('verified',len(files),sha(manifest))
