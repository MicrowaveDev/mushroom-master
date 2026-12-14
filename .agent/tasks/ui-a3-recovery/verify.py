from pathlib import Path
import hashlib,json,struct,subprocess,sys
d=Path('.agent/tasks/ui-a3-recovery')
r=d/'raw'
base='37543ecb7908501373e2fdb1eefd4ca4a09b6847'
def out(*args):
    return subprocess.check_output(args,text=True).strip()
assert out('git','rev-parse','HEAD')==base
assert out('git','-C','vendor/backpack-game-core','rev-parse','HEAD')=='ffd5d2f46381bed5f5ae1e83303502eeb3e6a6c2'
assert not out('git','-C','vendor/backpack-game-core','status','--porcelain')
subprocess.check_call(['git','diff','--check'])
files={Path(s) for s in out('git','diff','--name-only',base).splitlines()}
assert files=={Path('web/src/pages/RunCompleteScreen.js'), Path('tests/game/home-field-rewards.spec.js')}
files.add(Path('tests/game/run-recap-hero.test.js'))
digest=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
for stage in ['before','after']:
    data=json.loads((r/stage/'checks.json').read_text())
    assert len(data['checks'])==40 and not data['errors']
    assert len({x['label'] for x in data['checks']})==40
    for row in data['checks']:
        assert bool(row.get('hero'))==(stage=='after')
        assert not row['overflow'] and not row['animation']
        assert all(b['hit'] and min(b['width'],b['height'])>=44 for b in row['buttons'])
    assert {x['prefix'] for x in data['recaps']}=={lang+'-'+tone for lang in ['ru','en'] for tone in ['cleared','eliminated']}
    for x in data['recaps']:
        assert x['readyPlayer'] is None and x['readyRound']==x['saved']=='thalla'
        assert 'thalla-'+x['prefix'].split('-')[1]+'-' in x['reload']
        if stage=='before':assert not x['arrival'] and not x['src']
        else:
            assert x['src']==x['reload'] and x['src'] in x['arrival']
            assert all(any('thalla-'+tone+'-' in p for p in x['arrival']) for tone in ['cleared','eliminated'])
    assert 'PASS 40 4' in (r/(stage+'.log')).read_text()
    assert 'web/dist []' in (r/(stage+'-isolation.log')).read_text()
    for mode in ['ordinary','pilot']:assert 'built in' in (r/(stage+'-'+mode+'.log')).read_text()
    print(stage,len(data['checks']),len(data['recaps']))
for tone in ['cleared','eliminated']:
    original=Path('web/src/home-field/recap/thalla-'+tone+'.png')
    files.add(original)
    assert not list(Path('web/dist/assets').glob(original.stem+'-*.png'))
    assert digest(original) in [digest(p) for p in Path('tmp/closed-pilot/dist/assets').glob(original.stem+'-*.png')]
for log,token in [('unit','# fail 0'),('focused','# pass 2'),('browser','6 passed')]:
    assert token in (r/(log+'.log')).read_text()
assert (r/'after.log').read_text().count('Telegram Back PASS')==4
assert (r/'after.log').read_text().count('rollback, unsupported PASS')==2
pics=sorted(r.glob('*/*.png'))
for p in pics:
    j=json.loads(p.with_suffix('.json').read_text())
    assert j['screenshot']==p.name and not j['brokenImages'] and not j['overflowX'],p
    assert struct.unpack('>II',p.read_bytes()[16:24])==(j['viewport']['width'],j['viewport']['height']),p
print(len(pics),'pairs')
body=['''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Тхалла · переход из боя</title><style>
body{max-width:1160px;margin:auto;padding:20px;background:#faf4df;color:#163932;font:16px/1.45 system-ui}a{color:#145344}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}figure{margin:0;overflow-wrap:anywhere}figcaption{font-size:14px}img{background:#e2e4d7;object-fit:contain;max-height:610px;width:100%;border-radius:12px}nav{display:flex;flex-wrap:wrap;gap:16px}h1,h2{font-family:Georgia}</style>
<h1>Тхалла на итогах · #11</h1>
<p>Прямой переход с последнего боя. Слева до исправления, справа после. Цифры зависят от партии. Начальные жизни в тестовой базе заданы для проверки обоих исходов. Каждый снимок открывается в полном размере.</p>
<nav><a href="#ru">RU</a><a href="#en">EN</a><a href="#more">Повторный вход и ошибки</a><a href="#rewards">E2E</a><a href="before/checks.json">Запросы до</a><a href="after/checks.json">Запросы после</a></nav>''']
used=set()
def render(p):
    used.add(p)
    url=str(p.relative_to(r))
    return f'<figure><a href="{url}"><img loading="lazy" src="{url}" alt="{p.stem}"></a><figcaption>{url[:-4]} · <a href="{url[:-4]}.json">JSON</a></figcaption></figure>'
for lang in ['ru','en']:
    body.append(f'<h2 id="{lang}">{lang.upper()}</h2>')
    for tone,title in [('eliminated','Поражение'),('cleared','Полный круг')]:
        body.append('<h3>'+title+'</h3><section>')
        for w in [390,1440,348,375,1280]:
            for scale in [100,125]:
                for stage in ['before','after']:
                    body.append(render(r/stage/f'{lang}-{tone}-{w}-{scale}.png'))
        body.append('</section>')
for key,title,items in [('more','Последний бой, перезагрузка, портреты и Classic',[p for p in pics if p not in used and p.parent.name!='rewards']),('rewards','Переходы и управление',[p for p in pics if p.parent.name=='rewards'])]:
    body.append(f'<h2 id="{key}">{title}</h2><section>')
    body.extend(map(render,items))
    body.append('</section>')
assert used==set(pics)
gallery='\n'.join(body)+'\n</html>\n'
manifest=r/'reviewed.sha256'
if '--seal' in sys.argv:
    assert not manifest.exists()
    (r/'gallery.html').write_text(gallery)
assert gallery==(r/'gallery.html').read_text()
files.update(p for p in d.rglob('*') if p.is_file() and p not in [manifest,d/'verdict.json'])
listing=''.join(f'{digest(p)}  {p}\n' for p in sorted(files))
if '--seal' in sys.argv:manifest.write_text(listing)
assert manifest.read_text()==listing
print(len(files),'hashes',digest(manifest))
