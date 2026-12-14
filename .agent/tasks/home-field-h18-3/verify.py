from pathlib import Path
import hashlib, json, subprocess, sys, struct, html
d=Path('.agent/tasks/home-field-h18-3')
r=d/'raw'
base='762a44e329ea73b6ad1eb026b16fccfe6ba03e3e'
def out(*args): return subprocess.check_output(args,text=True).strip()
assert out('git','rev-parse','HEAD')==base
assert out('git','-C','vendor/backpack-game-core','rev-parse','HEAD')=='ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2'
assert not out('git','-C','vendor/backpack-game-core','status','--porcelain')
subprocess.check_call(['git','diff','--check'])
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for art in 'ABC':
    original=Path('web/src/home-field/woodland/frames/'+art+'.png')
    assert sha(original) in Path('docs/frame-shop-plan.md').read_text()
    assert [sha(p) for p in Path('tmp/closed-pilot/dist/assets').glob(art+'-*.png')]==[sha(original)]
    assert not list(Path('web/dist/assets').glob(art+'-*.png'))
for p in Path('web/dist/assets').glob('*'):
    assert 'RecapFrame' not in p.name
    if p.suffix in ('.js','.css'):
        assert all(word not in p.read_text() for word in ['recap-trim','windowFrames','mushroom_edge','.recap-frame','Грибная кромка'])
for stage,n in [('before',30),('after',540)]:
    checks=json.loads((r/stage/'checks.json').read_text())
    assert len(checks)==len(set(x['label'] for x in checks))==n
    assert 'PASS '+str(n) in (r/(stage+'.log')).read_text()
    for c in checks:
        assert not c['motion'] and not c['overflow']
        assert all(b['hit'] and min(b['width'],b['height'])>=44 for b in c['buttons'])
        if stage=='after':
            assert len(c['trim'])==2 and all('forest' in bg and 'props/' not in bg for bg in c['bg'])
    print(stage,n)
for key in ['second account','preview 3 PNG','standalone replay','Telegram Back','hero Classic','meadow no PNG']:
    assert (r/'after.log').read_text().count(key)==2,key
for log,token in [('unit','# fail 0'),('browser','26 passed'),('focused','# pass 5'),('ordinary','built in'),('pilot','built in')]:
    assert token in (r/(log+'.log')).read_text(),log
pics=sorted(r.glob('*/*.png'))
print('PNG + JSON',len(pics))
for p in pics:
    data=json.loads(p.with_suffix('.json').read_text())
    assert data['screenshot']==p.name and not data['brokenImages'] and not data['overflowX'],p
    assert struct.unpack('>II',p.read_bytes()[16:24])==tuple(data['viewport'][k] for k in ('width','height')),p
def figure(p):
    path=str(p.relative_to(r))
    label=html.escape(p.stem)
    return f'<figure><a href="{path}"><img loading="lazy" src="{path}" alt="{label}"></a><figcaption>{label} · <a href="{path[:-4]}.json">JSON</a></figcaption></figure>'
body=['''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Рамка итогов · A3</title><style>
body{max-width:1200px;margin:auto;padding:24px;color:#173831;background:#faf4df;font:16px/1.45 system-ui}h1,h2{font-family:Georgia}a{color:#125a4b}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}figure{margin:0 0 16px;overflow-wrap:anywhere}img{width:100%;height:auto;max-height:630px;object-fit:contain;background:#e0e2cc;border-radius:12px}figcaption{font-size:13px}nav{display:flex;gap:14px;flex-wrap:wrap}</style>
<h1>Итоги забега · A3</h1><p>Слева исходный экран, справа грибная кромка. В каждой партии сервер считает награды отдельно. Для полного прохождения в локальной базе увеличен запас жизней. A и B доступны только тестовым профилям. Выберите кадр для просмотра в полном размере.</p>
<nav><a href="#ru">RU</a><a href="#en">EN</a><a href="#details">Чтение и 125%</a><a href="#faults">Сбои и откат</a><a href="#rewards">Переходы</a><a href="#wallet">Кошелёк</a><a href="after/checks.json">Геометрия</a></nav>''']
before=sorted((r/'before').glob('*.png'))
for lang in ['ru','en']:
    body.append(f'<h2 id="{lang}">{lang.upper()} · до и после</h2><section>')
    for p in before:
        if p.name.startswith(lang): body.extend([figure(p),figure(r/'after'/p.name)])
    body.append('</section>')
more=[p for p in (r/'after').glob('*.png') if not (r/'before'/p.name).exists()]
for name,title,items in [('details','Рамки и раскрытия при 125%',[p for p in more if '125' in p.name]),('faults','Сеть, восстановление и Classic',[p for p in more if '125' not in p.name]),('rewards','Переходы и пустой список',(r/'rewards').glob('*.png')),('wallet','Проверки кошелька и обликов',(r/'wallet').glob('*.png'))]:
    body.append(f'<h2 id="{name}">{title}</h2><section>')
    body.extend(map(figure,sorted(items)))
    body.append('</section>')
gallery='\n'.join(body)+'\n</html>\n'
assert gallery.count('<figure>')==len(pics)
manifest=r/'reviewed.sha256'
if '--seal' in sys.argv:
    assert not manifest.exists()
    (r/'gallery.html').write_text(gallery)
assert (r/'gallery.html').read_text()==gallery
files={Path(s) for s in out('git','diff','--name-only',base).splitlines()}
files.update(Path('web/src/home-field/woodland/frames').glob('*.png'))
files.add(Path('web/src/home-field/RecapFrame.js'))
files.add(Path('.agent/tasks/field-catalog/check-build.mjs'))
assert 'web/dist []' in (r/'catalog.log').read_text()
assert not out('git','diff',base,'--','web/src/home-field/FieldPage.js','web/src/home-field/FieldCatalog.js','web/src/home-field/FieldWallet.js')
files.update(p for p in d.rglob('*') if p.is_file() and p not in [manifest,d/'verdict.json'])
listing=''.join(f'{sha(p)}  {p}\n' for p in sorted(files))
if '--seal' in sys.argv:manifest.write_text(listing)
assert manifest.read_text()==listing
print('verified',len(files),sha(manifest))
