from pathlib import Path
import json,collections
root=Path('.agent/tasks/ui-c6/raw')
out={}
for d in sorted(root.iterdir()):
 if not d.is_dir():continue
 clips=collections.Counter();small=collections.Counter();miss=collections.Counter();focus=[];n=0;mx=0
 for p in sorted(d.rglob('*.probe.json')):
  n+=1
  data=json.loads(p.read_text());w,h=data['viewport'];mx=max(mx,data['dialogs'])
  for a in data['clips']: clips[str(a[0])]+=1
  for t in data['targets']:
   x,y,b,c=t['rect'];k=str(t['key']).split(' ')[0]
   if t['focus'] and not t['hit']:focus.append([p.stem,k])
   if not (x>=0 and y>=0 and x+b<=w and y+c<=h and b and c) or t.get('disabled'):continue
   if min(b,c)<44:small[k]+=1
   if not t['hit']:miss[k]+=1
 if n:
  out[d.name]=dict(n=n,dialogs=mx,clips=clips,small=small,miss=miss,hiddenFocus=focus)
  print(d.name,n,mx,clips.most_common(5),small.most_common(5),miss.most_common(5),len(focus),focus[:2])
(root/'analysis.json').write_text(json.dumps(out,indent=1))
