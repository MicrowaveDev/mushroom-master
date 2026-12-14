import hashlib, json, sys
from pathlib import Path
from datetime import datetime, timezone

task = Path('.agent/tasks/ui-b4')
raw = task/'raw'
manifest = raw/'reviewed.sha256'
shots = sorted(raw.glob('*/*.png'))
for p in shots:
    info = json.loads(p.with_suffix('.json').read_text())
    assert info['screenshot'] == p.name and not info['brokenImages'] and not info['overflowX'], p
    assert not info['rawStatusTokens'], p
    data = p.read_bytes()
    for i, field in enumerate(('width','height')):
        assert int.from_bytes(data[16+i*4:20+i*4], 'big') == info['viewport'][field], p

def log(name):
    return (raw/(name+'.log')).read_text()

pairs = []
browser = sorted((raw/'browser').glob('*.png'))
for lang in ['ru','en']:
    for size in ['348x620','375x667','390x844','1280x800','1280x900','1440x900']:
        for zoom in (100,125):
            for state in ('buy','selected','placed'):
                key = f'{lang}-{size.replace("x","-")}-{zoom}-{state}'
                pairs.append([raw/phase/(key+'.png') for phase in ('before','after')])
                assert all(p.exists() for p in pairs[-1])
                boxes = json.loads(log('after').split(key+' ')[1].splitlines()[0])
                assert len(boxes)>=6 and all(b[6] and b[7]<=1 for b in boxes)
                assert boxes[0][4] >= (26 if zoom==125 else 21)
    for mode, extra in [('auto',['placed']), ('manual',['placed','paused']), ('restore',['loading','error','friends','item','escape','restored','placed']), ('bag',['expanded'])]:
        for state in ['buy','chosen',*extra]:
            assert raw/'browser'/f'{lang}-{mode}-{state}.png' in browser
    assert (raw/'after'/f'{lang}-long.png').exists()
    pre, post = [json.loads(log('after').split(f'LONG {lang} {phase} ')[1].splitlines()[0]) for phase in ('pre','post')]
    assert pre==post and pre['hit'] and not pre['overflow'] and pre['font']=='20px'
    assert pre['top']<=pre['y']<pre['bottom']<=pre['bar'] and pre['height']>=44
assert len(browser)==38 and len(shots)==184, (len(browser),len(shots))
assert 'home-field validation: PASS' in log('pilot')
assert '8 passed' in log('browser') and log('classic').count('Classic PASS') == 8
assert '# pass 684' in log('unit') and '# fail 0' in log('unit')
for build in ('ordinary','pilot','baseline'):
    assert 'built in' in log(build)
print(len(shots),'PNG/JSON pairs checked')
if '--gallery' in sys.argv:
    assert not manifest.exists()
    freshness = {}
    for phase, build_log in [('before','baseline'), ('after','pilot'), ('browser','pilot')]:
        files = sorted((raw/phase).glob('*.png'))
        times = [p.stat().st_mtime for image in files for p in (image,image.with_suffix('.json'))]
        build_time = (raw/(build_log+'.log')).stat().st_mtime
        assert min(times)>build_time
        iso = lambda t: datetime.fromtimestamp(t,timezone.utc).isoformat()
        freshness[phase] = dict(pairs=len(files), build=iso(build_time), start=iso(min(times)), end=iso(max(times)))
    (raw/'freshness.json').write_text(json.dumps(freshness,indent=2)+'\n')
    html = ['''<!doctype html><html lang="ru"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">
<title>B4 · Обучение</title><style>body{background:#092e29;color:#fff6da;font:16px system-ui;margin:3vw}a{color:#ffdf91}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:16px;margin:24px 0}
img{display:block;max-width:100%;margin-top:8px}article{min-width:0}</style><h1>Обучение · B4</h1>
<p>Слева исходная версия 4c8d08d, справа B4 на 4c8d08d. В имени файла указаны локаль, ширина, высота и масштаб текста. После изменения размера подсказка прокручена в поле зрения. Ниже показан естественный ход игры. <a href="#flows">Состояния и сохранение</a></p>''']
    def section(paths):
        html.append('<section>')
        for path in paths:
            q = path.relative_to(raw)
            html.append(f'<article>{q.parent} · {q.stem} · <a href="{q.with_suffix(".json")}">JSON</a><a href="{q}"><img alt="{q.stem}" loading="lazy" src="{q}"></a></article>')
        html.append('</section>')
    for pair in pairs:
        section(pair)
    html.append('<h2 id="flows">Покупка и переходы · Playwright</h2>')
    section(sorted((raw/'after').glob('*long.png')))
    section(browser)
    (raw/'gallery.html').write_text('\n'.join(html))
if '--freeze' in sys.argv:
    files = [Path('web/src')/name for name in ['components/prep/WorkshopTutorial.js','components/prep/WorkshopMenu.js','home-field/workshop.css','pages/PrepScreen.js','main.js']]
    files.append(Path('tests/game/home-field-tutorial-pilot.spec.js'))
    files.extend(p for p in task.rglob('*') if p.is_file() and p.name not in ['verdict.json',manifest.name])
    with manifest.open('x') as out:
        for p in sorted(files):
            print(hashlib.sha256(p.read_bytes()).hexdigest(),p,sep='  ',file=out)
