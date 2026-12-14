"""Run from Mushroom root. No writes unless --gallery or --freeze is given."""
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys

task = Path('.agent/tasks/ui-b2')
raw = task / 'raw'
read = lambda path: json.loads(path.read_text())
sources = [Path('web/src/home-field') / name for name in
           ['Arena.js', 'ArenaStage.js', 'arena.css', 'FieldJournal.js']]
sources += [Path('tests/game') / name for name in
            ['home-field-arena.spec.js', 'home-field-journal.spec.js', 'woodland-surfaces.js']]
assert subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip().startswith('762a44e')
assert subprocess.check_output(['git', '-C', 'vendor/backpack-game-core','rev-parse','HEAD'], text=True).startswith('ffd5d2f')
classic=(raw/'classic.log').read_text()
for lang,title in [('ru','Грибы'),('en','Mushrooms')]:
    for flag in ['ordinary','forceFallback','unsupported','disabled']:
        check=read(raw/'classic'/f'{lang}-{flag}.json')
        assert check['lang']==check['locale']==lang and check['flag']==flag
        assert check['text'].splitlines()[0]==title
        assert f'{lang} {flag} Classic PASS {title}' in classic
assert 'web/dist []' in (raw/'isolation.log').read_text()
for build in ['before-build', 'ordinary', 'after-build']:
    assert 'built in' in (raw/(build+'.log')).read_text()
cases = [f'{lang}-{mode}-{w}-{s}' for lang in ('ru','en') for w in (348,375,390,1280,1440)
         for s in (100,125) for mode in ('live','history')]
for name in cases:
    for phase in ('before','after'):
        meta=read(raw/phase/(name+'.json'))
        assert meta['speech'] and len(meta['hp']) == 2
        if phase == 'before':
            continue
        buttons=[b for b in meta['boxes'] if b['button']]
        assert len(buttons)==5 and all(b['hit'] and min(b['width'],b['height'])>=46 and not b['overflow'] for b in buttons),name
        assert next(b for b in buttons if b['id']=='arena-bags-toggle')['lines']==1
        assert meta['rootSize']==('20px' if name.endswith('125') else '16px')
        bubble=next(b for b in meta['boxes'] if b['id']=='fighter-speech-bubble')
        assert all(bubble['y']+bubble['height']+9<=b['y'] for b in meta['boxes'] if b['id']=='fighter-portrait')
        assert meta['battleId']==read(raw/phase/(name.replace('history','live')+'.json'))['battleId']
for lang in ('ru','en'):
    live=read(raw/'after'/f'{lang}-live-timeline.json')
    assert live==read(raw/'after'/f'{lang}-history-timeline.json')
    steps=live['steps']
    assert [f['index'] for f in steps]==list(range(2,len(live['events'])))
    for i,frame in enumerate(steps):
        e=live['events'][frame['index']]
        if e['type']=='step_start':
            assert frame['event']==steps[i-1]['event']
        if e['type']=='action':
            target=e['targetSide']
            hp=e['state'][target]['currentHealth']
            assert ('→' if target=='right' else '←') in frame['event']
            assert f"−{e['damage']} HP" in frame['event'] and f'{hp} HP' in frame['event']
            assert (('Оглушение' if lang=='ru' else 'Stunned') in frame['event'])==bool(e.get('stunned') and hp)
            for side,card in zip(['left','right'],frame['fighters']):
                fighter=e['state'][side]
                assert f"{fighter['currentHealth']} / {fighter['maxHealth']}" in card
    print(lang,len(steps),'matching events from first action through battle_end')
    for mode in ('live','history'):
        stress=read(raw/'after'/f'{lang}-{mode}-long.json')
        assert not stress['overflow'] and stress['speech']['bottom']+9<=stress['images'][0]['top']
        assert stress['name']['bottom']<=stress['hp'][0]['top'] and abs(stress['hp'][0]['top']-stress['hp'][1]['top'])<1
        assert read(raw/'after'/f'{lang}-{mode}-long-controls.json')['hit']
if '--matrix' in sys.argv:
    sys.exit()
assert '# pass 682' in (raw/'unit.log').read_text() and '# fail 0' in (raw/'unit.log').read_text()
assert '4 passed' in (raw/'journal.log').read_text()
assert '11 passed' in (raw/'browser.log').read_text()
assert len(list((raw/'arena').glob('crop-*.png')))==15
for name in ('cast-review','pending','lethal','bags','log','retry','standalone-home'):
    assert (raw/'arena'/(name+'.png')).is_file()
for width in (375,390,1280,1440):
    for lang in ('ru','en'):
        assert (raw/'journal'/f'{width}-{lang}-replay.png').is_file()
pngs=sorted(raw.glob('*/*.png'))
for png in pngs:
    meta=read(png.with_suffix('.json'))
    assert not meta.get('overflowX') and not meta.get('brokenImages'), png
    size=meta.get('element') or meta.get('viewport') or meta
    if 'width' in size:
        with png.open('rb') as stream:
            actual=struct.unpack('>II',stream.read(24)[16:])
        assert all(abs(a-b)<=2 for a,b in zip(actual,(size['width'],size['height']))),png
print(len([p for p in pngs if p.parent.name!='failure']),'PNG + JSON excluding historical failure')
if '--gallery' in sys.argv:
    def card(p):
        name=p.relative_to(raw)
        return f'<figure><a href="{name}.json">{name} · JSON</a><a href="{name}.png"><img alt="{name}" loading="lazy" src="{name}.png"></a></figure>'
    html=['''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>B2 · Арена и повтор</title>
<style>body{font:16px system-ui;background:#082f2a;color:#fff6da;margin:3vw}a,h2{color:#ffdf91}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr));gap:16px}figure{margin:0}img{display:block;margin-top:8px;max-width:100%;border-radius:12px}</style>
<h1>B2 · Арена и повтор</h1><p>До 77baa51 и после 762a44e + B2. Бои случайные. Внутри каждого языка и этапа live и history показывают одну запись. Нажмите на кадр для просмотра в оригинале.</p>
<p><a href="#long">Длинные строки</a> · <a href="#arena">Портреты и события</a> · <a href="#journal">История</a> · <a href="#smoke">Путь из мастерской</a> · <a href="#classic">Classic</a></p>''']
    for lang in ('ru','en'):
        html.append(f'<h2>{lang.upper()}</h2>')
        for mode in ('live','history'):
            html.append(f'<a href="after/{lang}-{mode}-timeline.json">{mode} · события и данные боя</a> ')
        for name in cases:
            if name.startswith(lang) and 'live' in name:
                html.append(f'<h3>{name.replace("live-","")}</h3><section>')
                for phase in ('before','after'):
                    for mode in ('live','history'):
                        html.append(card(raw/phase/name.replace('live',mode)))
                html.append('</section>')
    for key,title in [('long','Длинные строки'),('arena','Портреты и события'),('journal','История'),('smoke','Путь из мастерской'),('classic','Classic и откат')]:
        html.append(f'<h2 id="{key}">{title}</h2><section>')
        for p in pngs:
            if p.parent.name==key or (key=='long' and '-long' in p.name and p.parent.name=='after'):
                html.append(card(p.with_suffix('')))
        html.append('</section>')
    (raw/'gallery.html').write_text('\n'.join(html))
if '--freeze' in sys.argv:
    files=set(sources+[p for p in task.rglob('*') if p.is_file() and p.name not in ('reviewed.sha256','verdict.json')])
    manifest=''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+str(p)+'\n' for p in sorted(files))
    (raw/'reviewed.sha256').write_text(manifest)
    print(len(files),'hashes')
