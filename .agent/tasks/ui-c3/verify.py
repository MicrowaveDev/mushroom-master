import hashlib, json, sys
from pathlib import Path
from datetime import datetime, timezone

task = Path('.agent/tasks/ui-c3')
raw = task/'raw'
manifest = raw/'reviewed.sha256'
shots = sorted(raw.glob('*/*.png'))
for p in shots:
    info = json.loads(p.with_suffix('.json').read_text())
    assert info['screenshot'] == p.name and not info['brokenImages'] and not info['overflowX'], p
    assert not info['rawStatusTokens'] and not info['document']['scrollY'], p
    data = p.read_bytes()
    for i, field in enumerate(('width','height')):
        assert int.from_bytes(data[16+i*4:20+i*4], 'big') == info['viewport'][field], p

def log(name):
    return (raw/(name+'.log')).read_text()

pairs = []
browser = sorted((raw/'browser').glob('*.png'))
for lang in ['ru','en']:
    for size in ['348x620','375x667','390x844','1280x800','1280x900','1440x900']:
        for zoom in ['', '-large']:
            key = size+'-'+lang+zoom
            for state in ['current','preview','skins']+(['long'] if zoom else []):
                name = key+'-'+state+'.png'
                pairs.append([raw/'before'/name, raw/'after'/name])
                assert all(p.exists() for p in pairs[-1])
                m = json.loads(log('after').split(key+' '+state+' ')[1].splitlines()[0])
                assert not m['overflow'] and not m['clipped'] and m['opaque']
                assert len(set(m['axis'])) <= 1 and len(set(m['right'])) <= 1
                assert not m['misses'] or state == 'long'
        if size != '1280x800':
            for hero in ['thalla','lomie','axilin','kirt','morga','dalamar']:
                assert raw/'browser'/(size.split('x')[0]+'-'+lang+'-'+hero+'.png') in browser
    for phase in ['before','after']:
        assert lang+' PASS no writes, one canvas' in log(phase)
for lang in ['ru','en']:
    scrolled = raw/'after'/f'348x620-{lang}-large-scrolled.png'
    assert scrolled.exists()
    state = json.loads(log('after').split(f'348x620-{lang}-large scrolled ')[1].splitlines()[0])
    assert not state['misses'] and not state['overflow']
    pairs.append([scrolled])
assert len(browser) == 82 and len(shots) == 252, (len(browser),len(shots))
assert '# pass 2' in log('notes') and 'FieldCatalog-' in log('catalog')
for width in (375,390,1440):
    for state in ('owned','equipped'):
        assert raw/'browser'/f'{width}-catalog-{state}.png' in browser
assert 'home-field validation: PASS' in log('pilot')
assert not list(Path('web/dist/assets').glob('field-squad*.css'))
assert list(Path('tmp/closed-pilot/dist/assets').glob('field-squad*.css'))
assert '18 passed' in log('browser') and log('classic').count('Classic PASS') == 8
assert '# pass 682' in log('unit') and '# fail 0' in log('unit')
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
<title>C3 · Отряд</title><style>body{background:#092e29;color:#fff6da;font:16px system-ui;margin:3vw}a{color:#ffdf91}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:16px;margin:24px 0}
img{display:block;max-width:100%;margin-top:8px}article{min-width:0}</style><h1>Отряд · C3</h1>
<p>Слева исходная версия 762a44e, справа C3 на 762a44e. Scrolled показывает доступ к действиям после прокрутки. Large обозначает 125%, long — проверку переноса длинного имени. <a href="#heroes">Шесть бойцов и проверка обликов</a></p>''']
    def section(paths):
        html.append('<section>')
        for path in paths:
            q = path.relative_to(raw)
            html.append(f'<article>{q.parent} · {q.stem} · <a href="{q.with_suffix(".json")}">JSON</a><a href="{q}"><img alt="{q.stem}" loading="lazy" src="{q}"></a></article>')
        html.append('</section>')
    for pair in pairs:
        section(pair)
    html.append('<h2 id="heroes">Бойцы и облики · Playwright</h2>')
    section(browser)
    (raw/'gallery.html').write_text('\n'.join(html))
if '--freeze' in sys.argv:
    files = [Path('web/src/home-field')/name for name in ['FieldSquad.js','field-squad.css','squad-copy.js']]
    files.append(Path('tests/game/home-field-squad.spec.js'))
    files.extend(p for p in task.rglob('*') if p.is_file() and p.name not in ['verdict.json',manifest.name])
    with manifest.open('x') as out:
        for p in sorted(files):
            print(hashlib.sha256(p.read_bytes()).hexdigest(),p,sep='  ',file=out)
