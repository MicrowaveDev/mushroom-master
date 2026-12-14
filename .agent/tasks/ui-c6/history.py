from pathlib import Path
from PIL import Image,ImageDraw
import hashlib,json
r=Path('.agent/tasks/ui-c6/raw')
old=Path('/Users/microwavedev/workspace/microwave-hub/mushroom-master/.agent/tasks')
sketch=Path.home()/'.codex/visualizations/2026/12/12/01a26c32-71d2-7131-878a-b7d7ac684aed'
refs={}
def contact(name,paths):
 im=Image.new('RGB',(len(paths)*225,425),'#102622')
 for i,(label,p) in enumerate(paths.items()):
  refs[str(p)]=hashlib.sha256(p.read_bytes()).hexdigest()
  if p.with_suffix('.json').exists():json.loads(p.with_suffix('.json').read_text())
  img=Image.open(p);img.thumbnail((222,390));im.paste(img,(225*i,20));ImageDraw.Draw(im).text((225*i+2,1),label,fill='white')
 im.save(r/(name+'.jpg'),quality=87)
contact('sketch',{k:sketch/(k+'.png') for k in ['workshop','place','bubble','aligned','hud-compositions/348-new']})
contact('historic',{'C2-entry':old/'ui-c2-entry/raw/after/348-ru-closed.png','C2-panel':old/'ui-c2-panel/raw/after/348-ru-closed.png','entry shop':old/'ui-c2-entry/raw/after/348-ru-shop.png','pre B1':old/'ui-h18.0/raw/before/ru-workshop-348-620-100.png','pre B2':old/'ui-h18.0/raw/before/ru-arena-348-620-100.png','pre A3':old/'home-field-h18-3/raw/before/ru-348-eliminated-C-closed-100.png'})
contact('catalog',{'5fa8f12':old/'field-catalog/raw/checkout-ui/1440-ru-catalog-thalla.png','C6':r/'wallet/1440-ru-catalog-thalla.png'})
for p in ['audit.html','compare.html','hud-study.html','trim-study/gallery.html']:refs[str(sketch/p)]=hashlib.sha256((sketch/p).read_bytes()).hexdigest()
(r/'references.json').write_text(json.dumps(refs,indent=2))
