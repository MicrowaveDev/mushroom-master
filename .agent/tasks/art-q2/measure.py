"""Audit captured postrender traces against the actual candidate alpha."""
import hashlib
import json
import statistics
from pathlib import Path
from PIL import Image

here = Path(__file__).resolve().parent
raw = here / 'raw'
registry = json.loads((here.parent/'art-q/evidence.json').read_text())['assets']
variants = ['A', 'B128', 'C']
read = lambda name: json.loads((raw/(name+'.json')).read_text())
digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()


def intervals(times):
    gaps = sorted(y-x for x,y in zip(times,times[1:]))
    return dict(n=len(gaps), p50=round(statistics.median(gaps),2),
                p95=round(gaps[int(.95*len(gaps))],2),
                over33=sum(x>1000/30 for x in gaps), maximum=round(max(gaps),2))


def source(variant):
    info = read('390-1-'+variant)['info']
    file = Path(info['file'])
    assert digest(file) == registry[variant]['sha256'] == info['sha256']
    image = Image.open(file).convert('RGBA')
    n = info['cell']
    boxes = []
    weak = 0
    for x,y,w,h in info['rects']:
        alpha = image.crop((x,y,x+w,y+h)).getchannel('A')
        bounds = alpha.point(lambda a: 255 if a>=32 else 0).getbbox()
        assert bounds[0]>0 and bounds[1]>0 and bounds[2]<n and bounds[3]<n
        boxes.append(bounds)
        edge = [alpha.getpixel((u,v)) for u in range(n) for v in range(n)
                if u in (0,n-1) or v in (0,n-1)]
        weak = max(weak, max(edge))
    return dict(file=str(file),sha256=info['sha256'],pngBytes=file.stat().st_size,
                estimatedRGBA=image.width*image.height*4,cell=n,maxBorderAlpha=weak,
                boundsAlpha32=boxes,oldCropLostFrames=[i for i,b in enumerate(boxes)
                if b[0]<n/8 or b[2]>7*n/8])


def trace(name, src):
    data = read(name)
    info, frames = data['info'], data['frames']
    assert info['sha256']==src['sha256'] and sorted(data['slots'])==list(range(33))
    assert all(f[9] and f[10]<.1 and f[11]==['down','up','left','right'][f[1]//8] for f in frames)
    assert len(set(f[7] for f in frames))==1
    assert info['rootFont']=='20px' if name.startswith('348') else info['rootFont']=='16px'
    height = frames[0][7]
    factor = height*64/(56*src['cell'])
    bounds = src['boundsAlpha32']
    visible = [(b[3]-b[1])*factor for b in bounds]
    margin = min(min(f[4]+(b[0]-src['cell']/2)*factor,
                     info['buffer'][0]-f[4]-(b[2]-src['cell']/2)*factor,
                     f[5]+(b[1]-62*src['cell']/64)*factor,
                     info['buffer'][1]-f[5]-(b[3]-62*src['cell']/64)*factor)
                 for f in frames for b in [bounds[f[1]]])
    assert margin>0
    for pose in ['spawn','stop','turn']:
        snap=read(name+'-'+pose)
        assert not snap['brokenImages'] and not snap['overflowX']
    return dict(buffer=info['buffer'],dpr=info['dpr'],font=info['rootFont'],renderer=info['renderer'],
                first=round(info['first'],1),full=round(info['full'],1),poses=32,
                blinkSamples=sum(f[8] for f in frames),nominal=round(height,2),
                visibleRange=[round(min(visible),2),round(max(visible),2)],minCanvasMargin=round(margin,2),
                maxProjectionError=round(max(f[10] for f in frames),6),
                maxFootDelta=round(max(abs(b[3]-src['cell']*62/64)*factor for b in bounds),3),
                frameMs=intervals([f[0] for f in frames]))


def speed(v):
    runs = [read(order+'-'+v) for order in ['ABC','BCA','CAB']]
    return [dict(first=round(i['first'],1),full=round(i['full'],1),
                 pngMs=round(i['pngEnd']-i['pngStart'],1),frameMs=intervals(run['times']))
            for run in runs for i in [run['info']]]


sources={v:source(v) for v in variants}
matrix={m+'-'+v:trace(m+'-'+v,sources[v]) for m in ['348-1','390-1','390-2','1440-1'] for v in variants}
print(json.dumps(matrix,indent=2))
timings={v:speed(v) for v in variants}
pilot='home-field/characters/thalla/spritesheet.png'
assert digest(raw/'production'/pilot)==digest(here.parents[2]/'web/public'/pilot)
assert not (raw/'production/home-field/atlases/main.json').exists()
for mode in ['production','closed-pilot']:
    blocked = {sources[v]['sha256'] for v in ['B128','C']}
    assert all(digest(p) not in blocked for p in (raw/mode).rglob('*.png'))
assert digest(raw/'closed-pilot'/pilot)==sources['A']['sha256']
for v in variants:
    for mode in ['system','app']:
        frames=read(v+'-'+mode)['frames']
        assert set(f[1] for f in frames)=={8,24} and all(not f[8] and not f[12] for f in frames)
controls={}
for v in ['A','C']:
    run=read('flag-'+v)
    info=run['info']
    assert info['pilot']==(v=='A') and info['rects'][0][2]==(48 if v=='A' else 128)
    controls[v]=dict(first=round(info['first'],1),full=round(info['full'],1),frameMs=intervals(run['times']))
for v in variants:
    for size in [76,92]:
        shot=read(v+'-'+str(size))
        assert not shot['brokenImages'] and not shot['overflowX']
videos=read('videos')
assert len(videos)==6 and all(v['duration']>10 for v in videos)
proof={p.name:digest(p) for p in sorted(raw.iterdir()) if p.suffix in ('.png','.webm','.json')}
(here/'metrics.json').write_text(json.dumps(dict(sources=sources,matrix=matrix,timings=timings,
    controls=controls,videos=videos,proof=proof),indent=2,ensure_ascii=False)+'\n')
