"""Local SHA-256 inventory, run only after reports are final."""
from pathlib import Path
import hashlib,subprocess
f=Path('.agent/tasks/ui-h24')
r=f/'raw'
m=r/'reviewed.sha256'
inputs=set()
def add(path):
    assert path.is_file() and not path.is_symlink(),path
    inputs.add(path)
for path in f.iterdir():
    if path.is_file() and path.name!='verdict.json':add(path)
for p in r.rglob('*'):
    if 'stage' in p.relative_to(r).parts or p==m or not p.is_file():continue
    if p.name.endswith(('.sqlite','.sqlite-wal','.sqlite-shm')):continue
    add(p)
for source in ['source','h23']:
    for line in (r/(source+'.sha256')).read_text().splitlines():
        add(Path(line.split('  ',1)[1]))
for p in ['package.json','package-lock.json','web/index.html','web/home-field-pilot.js','web/vite.config.js','AGENTS.md','.agent/workflows/ui-design.md','docs/woodland-surfaces.md','docs/design-requirements.md','docs/home-field-sessions.md','docs/immersive-game-sessions.md','docs/ui-and-frame-sessions.md','docs/frame-shop-plan.md','vendor/backpack-game-core/src/vue/styles/index.css']:
    add(Path(p))
for folder,names in [('ui-h23','read stress classic windows verify'),('home-field-h18-5','devices live recap verify'),('ui-a3-recovery','live'),('home-field-h13-recheck','loading transition'),('ui-c6','focus probe extra'),('field-catalog','check-build')]:
    for name in names.split():add(f.parent/folder/(name+('.py' if name=='verify' else '.mjs')))
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
m.write_text(''.join(f'{digest(p)}  {p}\n' for p in sorted(inputs)))
subprocess.run(['shasum','-a','256','-c',str(m)],check=True,stdout=subprocess.DEVNULL)
print(len(inputs),digest(m))
