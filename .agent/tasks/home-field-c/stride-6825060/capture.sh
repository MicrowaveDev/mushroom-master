set -eu
p=.agent/tasks/home-field-c/stride-6825060
w=.agent/home-field-workspace
src=$HOME/.codex/generated_images/01a26c72-f347-7af2-bc38-ac13d3c0ad9f/exec-$2.png
dest=$w/supplied/thalla_stride_6825060_$1.png
test ! -e "$dest"
cp -n "$src" "$dest"
cmp "$src" "$dest"
{ date -u +%FT%TZ; shasum -a 256 "$src" "$dest"
python3 - "$dest" "$p" <<'PY'
from PIL import Image
from pathlib import Path
from hashlib import sha256
import sys
file=Path(sys.argv[1]);p=Path(sys.argv[2])
h=sha256(file.read_bytes()).hexdigest()
assert h not in (p/'queue.txt').read_text() and h not in (p.parent/'raw/reviewed.sha256').read_text()
im=Image.open(file);im.load();print(im.format,im.size);assert im.format=='PNG'
for j in range(4):
 for i in range(8):
  t=im.convert('RGB').crop(tuple(round(x) for x in (im.width*i/8,im.height*j/4,im.width*(i+1)/8,im.height*(j+1)/4)))
  pts=[(k%t.width,k//t.width) for k,(r,g,b) in enumerate(t.getdata()) if g>75 or b<120]
  assert pts;print(j,i,len(pts),tuple((min(a),max(a)) for a in zip(*pts)))
PY
} >$p/capture$1.txt
head -4 $p/capture$1.txt
