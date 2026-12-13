"""Run from Mushroom root. Default mode only reads the frozen proof."""
import hashlib
import json
from pathlib import Path
import struct
import sys

task = Path('.agent/tasks/ui-h18.0')
raw = task / 'raw'
sizes = ['348-620-100','375-667-100','390-844-100','1280-800-100','1280-900-100','1440-900-100','348-620-125']
names = [f'{lang}-{scene}-{size}' for scene in ['menu','workshop','arena']
         for lang in ['ru','en'] for size in sizes] + ['ru-long','en-long']
html = ['''<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>H18.0 · Поляна</title>
<style>body{margin:auto;padding:2vw;max-width:1500px;background:#092e29;color:#fff6da;font:16px/1.5 system-ui}
a,h1,h2{color:#ffdf91}section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
img{display:block;max-width:100%;margin:8px auto}article{text-align:center}
nav{position:sticky;top:0;padding:10px;background:#092e29}h2{scroll-margin-top:60px}
@media(max-width:640px){section{display:block}}</style>
<h1>Поляна · H18.0</h1><p>Закрытый пилот · 7e78cc9 и H18.0 с HUD. Исправлена кнопка Backpack при 125%. Размер окна и процент текста указаны в заголовке. Бои независимы. Последние две пары проверяют искусственно удлинённую подпись при 125%.</p>
<nav>''']
for key in ['ru-menu','en-menu','ru-workshop','en-workshop','ru-arena','en-arena','ru-long']:
    html.append(f'<a href="#{key}">{key}</a> ')
html.append("""<a href="#ac2">AC2 · Backpack</a></nav>
<h2 id="ac2">EN · 348×620 · 125% · совместная сборка с HUD</h2>
<section><article>До исправления · <a href="change/en-arena-348-620-125.json">JSON</a>
<img alt="Backpack в две строки" src="change/en-arena-348-620-125.png"></article>
<article>После · <a href="after/en-arena-348-620-125.json">JSON</a>
<img alt="Backpack целиком" src="after/en-arena-348-620-125.png"></article></section>
<h2>Сравнение с исходной версией H17</h2>""")
for job in ['before','after']:
    for ext in ['png','json']:
        assert {p.stem for p in (raw/job).glob('*.'+ext)} == set(names)
for name in names:
    key = name.split('-348-620-100')[0]
    html.append(f'<h2 id="{key}">{name}</h2><section>')
    for job,label in [('before','До'),('after','После')]:
        path = raw/job/name
        info = json.loads(path.with_suffix('.json').read_text())
        width,height = map(int,name.split('-')[2:4] if 'long' not in name else [348,620])
        assert info['viewport'] == dict(width=width,height=height)
        assert info['screenshot'] == name+'.png' and not info['brokenImages']
        assert struct.unpack('>II', path.with_suffix('.png').read_bytes()[16:24]) == (width,height)
        if info['overflowX']:
            assert job == 'before' and 'workshop' in name
            print('Baseline overflow:',name)
        html.append(f'<article>{label} · <a href="{job}/{name}.json">JSON</a><a href="{job}/{name}.png"><img loading="lazy" alt="{label} {name}" src="{job}/{name}.png"></a></article>')
    html.append('</section>')
gallery = '\n'.join(html) + '</html>\n'
if '--gallery' in sys.argv:
    (raw/'gallery.html').write_text(gallery)
assert (raw/'gallery.html').read_text() == gallery
print(len(names)*2,'PNG/JSON pairs')
lines = (raw/'after.log').read_text().splitlines()
menu = {line.split()[0]: json.loads(line.split(' ', 1)[1]) for line in lines
        if '-menu-' in line and line.split(' ', 1)[1].startswith('[')}
assert len(menu) == 14 and menu == json.loads((raw/'change/menu-baseline.json').read_text())
assert all(len(buttons) == 11 for buttons in menu.values())
labels = {line.split()[0]: json.loads(line.split(' backpack ', 1)[1]) for line in lines
          if '-arena-' in line and ' backpack {' in line}
assert set(labels) == {name for name in names if '-arena-' in name}
assert all(label['lines'] == 1 and label['fits'] for label in labels.values())
case = 'en-arena-348-620-125'
failure = (raw/'backpack-failure.log').read_text().splitlines()
prior = next(json.loads(line.split(' backpack ')[1]) for line in failure if line.startswith(case + ' backpack '))
assert prior['lines'] == 2
assert json.loads((raw/'change'/(case+'.json')).read_text())['screenshot'] == case+'.png'
assert struct.unpack('>II', (raw/'change'/(case+'.png')).read_bytes()[16:24]) == (348,620)
print('14 menu layouts unchanged, 14 one-line bag labels. EN 125%:', prior, '->', labels[case])
if '--gallery' in sys.argv:
    sys.exit()
paths = [Path(p) for p in ['docs/woodland-surfaces.md','web/src/home-field/woodland-surfaces.css',
    'web/src/home-field/woodland-type.css','web/src/home-field/field-hud.css','web/vite.config.js','web/src/home-field/eligibility.js',
    'tests/game/woodland-surfaces.js','tests/game/playwright.config.js','tests/game/screenshot-capture.js',
    'tests/game/e2e-helpers.js']]
paths += [Path(f'tests/game/home-field-{s}.spec.js') for s in
          'surfaces entry windows workshop arena book community rewards journal'.split()]
paths += [p for p in task.rglob('*') if p.is_file() and p.name not in ('reviewed.sha256','verdict.json','.DS_Store')]
manifest = ''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p}\n' for p in sorted(paths))
if '--freeze' in sys.argv:
    (raw/'reviewed.sha256').open('x').write(manifest)
assert (raw/'reviewed.sha256').read_text() == manifest
print(len(paths),'verified',hashlib.sha256(manifest.encode()).hexdigest())
