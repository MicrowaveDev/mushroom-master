from pathlib import Path
import json, struct, sys, re, hashlib, subprocess
task = Path('.agent/tasks/ui-c1')
raw = task / 'raw'
expected = {f'{lang}-{size}-{scale}-{tab}' for lang in ['ru','en']
            for size in ['348-620','375-667','390-844','1280-900','1440-900']
            for scale in [100,125] for tab in ['Overview','Season','Awards','History','Record']}
for phase in ['before','after']:
    assert {p.stem for p in (raw/phase).glob('*.png')} == expected
    log = (raw/f'{phase}.log').read_text()
    rows = {name:json.loads(data) for name,data in re.findall(r'^((?:ru|en)-\S+) (\{.*\})$',log,re.M)}
    assert set(rows) == expected
    if phase == 'after':
        assert log.count('Classic PASS') == 8
        for name,r in rows.items():
            assert not r['issues'] and r['top']>=34 and r['bottom']>=22 and r['side']>=14, name
for folder,count in [('flow',84),('menu',5)]:
    assert len(list((raw/folder).glob('*.png'))) == count, folder
for p in raw.glob('*/*.png'):
    meta=json.loads(p.with_suffix('.json').read_text())
    assert not meta['brokenImages'] and not meta['overflowX'], p
    with p.open('rb') as handle:
        size=struct.unpack('>II',handle.read(24)[16:])
    assert size==(meta['viewport']['width'],meta['viewport']['height']), p
assert '# pass 679' in (raw/'unit.log').read_text()
assert '15 passed' in (raw/'browser.log').read_text()
if '--gallery' in sys.argv:
    html=['''<!doctype html><meta charset="utf-8"><title>C1 · Журнал</title>
<style>body{margin:2rem auto;width:94%;background:#0b302b;color:#fff6da;font:16px system-ui}a,h2{color:#ffdf91}section{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;flex:1;min-width:min(320px,100%)}img{display:block;width:100%;max-width:max-content}figcaption{margin:10px 0}</style>
<h1>C1 · Журнал</h1>До 7012552 · После fc4838e + C1 · 125% с длинным именем
<p><a href="#menu">Вход</a> · <a href="#flow">Запись, ошибки и возврат</a></p>''']
    def card(path):
        return f'<figure><figcaption>{path} · <a href="{path}.json">JSON</a></figcaption><a href="{path}.png"><img loading="lazy" src="{path}.png" alt="{path}"></a></figure>'
    for name in sorted(expected,key=lambda k:(k.split('-')[0],int(k.split('-')[1]),k)):
        html.append(f'<h2 id="{name}">{name}</h2><section>'+card('before/'+name)+card('after/'+name)+'</section>')
    for folder in ['menu','flow']:
        html.append(f'<h2 id="{folder}">{folder}</h2>')
        files=sorted((raw/folder).glob('*.png'))
        for i in range(0,len(files),2):
            html.append('<section>'+''.join(card(folder+'/'+p.stem) for p in files[i:i+2])+'</section>')
    (raw/'gallery.html').write_text('\n'.join(html))
files=[Path(p) for p in ['web/src/home-field/FieldJournal.js','web/src/home-field/field-journal.css','web/src/home-field/journal-copy.js','tests/game/home-field-journal.spec.js','tests/game/journal-copy.test.js']]
manifest=raw/'reviewed.sha256'
files.extend(p for p in task.rglob('*') if p.is_file() and p.name not in ['verdict.json',manifest.name])
listing=''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p)+'\n' for p in sorted(files))
if '--freeze' in sys.argv:
    with manifest.open('x') as out: out.write(listing)
assert manifest.read_text()==listing
subprocess.run(['git','diff','--check'],check=True)
print(len(files),'hashes verified,',len(list(raw.glob('*/*.png'))),'pairs')
