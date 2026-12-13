from PIL import Image
from pathlib import Path
import hashlib,json
d=Path(__file__).parent
w=Path('.agent/home-field-workspace')
q=(d/'queue.txt').read_text()
s=Image.open(d/'thalla.png').convert('RGBA')
assert s.size==(512,256)
def check(path):
 h=hashlib.sha256(path.read_bytes()).hexdigest()
 assert h not in q
 return h
for path in sorted((w/'supplied').glob('thalla_stride_6825060_*.png'))+[d/'thalla.png']:
 print(check(path),path)
m=json.loads((w/'review/candidate-evidence.manifest.json').read_text())
def visit(x):
 if isinstance(x,list):
  for o in x:visit(o)
 if isinstance(x,dict):
  if 'path' in x and 'sha256' in x and x['sha256']:
   assert hashlib.sha256(Path(x['path']).read_bytes()).hexdigest()==x['sha256'],x['path']
  for o in x.values():visit(o)
visit(m['entries']);visit(m['previews'])
print('candidate evidence and previews match')
for row,name in enumerate(['down','up','left','right']):
 for i in range(8):
  tile=s.crop((64*i,64*row,64*i+64,64*row+64))
  split=Image.open(w/'raw'/f"thalla_chibi.frame_{'idle' if i<2 else 'walk'}_{name}_{i if i<2 else i-2}.source.png").convert('RGBA')
  assert split.size==(64,64)
  a=tile.getchannel('A'); l,t,r,b=a.getbbox()
  assert b==62 and min(t,l,64-r)>0
  pts={(x,y) for y in range(64) for x in range(64) if a.getpixel((x,y))}
  todo=[pts.pop()]
  while todo:
   x,y=todo.pop()
   for u in range(x-1,x+2):
    for v in range(y-1,y+2):
     if (u,v) in pts:pts.remove((u,v));todo.append((u,v))
  assert not pts
  print(name,i,'height',b-t,'bottom',b,'one component','lowest pixels x', [x for x in range(64) if a.getpixel((x,61))])
