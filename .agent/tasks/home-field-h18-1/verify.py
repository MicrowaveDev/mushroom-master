"""Run from Mushroom root. No writes unless --seal is passed."""
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys

task = Path('.agent/tasks/home-field-h18-1')
raw = task / 'raw'
after = raw / 'after'
manifest = raw / 'reviewed.sha256'
source = Path('web/src/home-field')
assets = source / 'woodland/frames'
original = Path.home() / '.codex/visualizations/2026/12/12/01a26c32-71d2-7131-878a-b7d7ac684aed/trim-study'
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

for art in 'CAB':
    name = art+'.png'
    assert sha(assets/name) == sha(original/name)
    assert sha(assets/name) in Path('docs/frame-shop-plan.md').read_text()
assert '# pass 679' in (raw/'unit.log').read_text()
assert '# fail 0' in (raw/'unit.log').read_text()
for mode in ['ordinary','pilot']:
    assert not (raw/(mode+'-match.log')).read_text()
    assert 'built in' in (raw/(mode+'.log')).read_text()
assert (raw/'isolation.log').read_text().count('PASS') == 10
assert any(f'{count} passed' in (raw/'browser.log').read_text() for count in [23,24])
assert '6 passed' in (raw/'followup.log').read_text()
assert len(list(after.glob('*.png'))) == 106
assert len(list((raw/'reference').glob('*.png'))) == 12
for lang in ['ru','en']:
    rows = json.loads((after/(lang+'-matrix.json')).read_text())
    assert len(set(r['name'] for r in rows)) == 288
    assert {r['name'] for r in rows if r['save']} <= {p.stem for p in after.glob('*.png')}
pairs = []
for img in sorted((raw/'reference').glob('*.png')) + sorted(after.glob('*.png')):
    data = json.loads(img.with_suffix('.json').read_text())
    assert struct.unpack('>II',img.read_bytes()[16:24]) == (data['width'],data['height'])
    if img.parent == after:
        assert all(c['hit'] for c in data['controls'])
        assert all(c['covered']==0 for c in data['corners'])
        assert len(data['corners']) == (0 if 'plain' in img.name else 2)
    pairs.append(img)
print(len(pairs),'current pairs')
if '--seal' in sys.argv:
    assert not manifest.exists()
    html = ['''<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Итоги · примерка рамок</title>
<style>
body{margin:auto;padding:20px;max-width:1500px;background:#092922;color:#fff5d7;font:16px/1.45 system-ui}
h1,h2{font-family:Georgia,serif;color:#ffde9a}a{color:#bfe8ce}
section{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))}
figure{margin:0}img{width:100%;height:auto;border-radius:12px}figcaption{margin-bottom:6px}
</style>
<h1>Окно итогов · A1</h1>
<p>Локальная примерка. C — Грибная кромка, A — Мицелий, B — Листья и янтарь.
В крупных кадрах текст увеличен до 125% и добавлены отступы Telegram. Откройте JSON перед просмотром PNG в полном размере.</p>
<nav><a href="#compare">До и после</a> · <a href="#ru">RU</a> · <a href="#en">EN</a> · <a href="#errors">Ошибки</a></nav>''']
    def group(key,heading,images):
        html.append(f'<h2 id="{key}">{heading}</h2><section>')
        for path in images:
            rel = path.relative_to(raw)
            caption = ('До · ' if path.parent.name=='reference' else '')+path.stem
            html.append(f'<figure><figcaption>{caption} · <a href="{rel.with_suffix(".json")}">JSON</a></figcaption><a href="{rel}"><img loading="lazy" alt="{caption}" src="{rel}"></a></figure>')
        html.append('</section>')
    group('compare','До и после', [p for img in pairs if img.parent.name=='reference'
          for p in (img,after/(img.stem+'-cleared-closed-C.png'))])
    errors = [p for p in pairs if 'plain' in p.name or 'fallback' in p.name]
    for lang in ['ru','en']:
        group(lang,lang.upper(),[p for p in pairs if p.parent==after and p.name.startswith(lang) and p not in errors])
    group('errors','Временная замена и чистый кант',errors)
    (raw/'gallery.html').write_text('\n'.join(html))
    paths = [p for p in task.rglob('*') if p.is_file() and p.name!='verdict.json']
    paths += list(assets.glob('?.png'))
    paths += [source/p for p in ('RecapFrame.js','RecapFramePreview.js','recap-frame.css')]
    paths += [Path('docs/game-requirements.md'),Path('docs/user-flows.md')]
    paths += [Path('tests/game')/p for p in ('frame-preview.js','frame-server.js','home-field-frame.spec.js')]
    manifest.write_text(''.join(f'{sha(p)}  {p}\n' for p in sorted(paths)))
subprocess.run(['shasum','-a','256','-c',str(manifest)],check=True,stdout=subprocess.DEVNULL)
print(len(manifest.read_text().splitlines()),'verified',sha(manifest))
