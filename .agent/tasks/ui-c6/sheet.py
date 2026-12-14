import sys,pathlib as p
from PIL import Image,ImageDraw
root=p.Path('.agent/tasks/ui-c6/raw')
files=[f for pattern in sys.argv[1:] for f in sorted(root.glob(pattern))]
print(len(files))
for j in range(0,len(files),15):
 a=Image.new('RGB',(1150,405*((min(15,len(files)-j)+4)//5)),'#202020')
 for i,f in enumerate(files[j:j+15]):
  b=Image.open(f);b.thumbnail((228,380));x=i%5*230;y=i//5*405;a.paste(b,(x,y));ImageDraw.Draw(a).text((x,y+380),f.stem,fill='white')
 a.save(root/('sheet'+str(j//15)+'.jpg'),quality=85)
