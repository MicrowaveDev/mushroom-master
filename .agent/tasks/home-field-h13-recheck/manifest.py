"""Print the exact review list relative to mushroom-master, excluding post-review decisions."""
import hashlib
import subprocess
from pathlib import Path
task=Path('.agent/tasks/home-field-h13-recheck')
core=Path('vendor/backpack-game-core')
def tracked(root,*paths):
    names=subprocess.check_output(['git','-C',str(root),'ls-files','-z','--',*paths]).decode().split('\0')
    return {root/name for name in names if name and (root/name).is_file()}
files=tracked(Path('.'),'package*.json','web/src','web/index.html','web/*.js','app','tests/game','docs/user-flows.md','docs/design-requirements.md','docs/game-requirements.md','.agent/workflows/ui-design.md')
files.update(tracked(core,'package*.json','src','tests'))
files.update(p for p in task.rglob('*') if p.is_file() and p not in (task/'raw/reviewed.sha256',task/'verdict.json'))
for stage in ('h13','h12-fix','h6-fix','g7','h1','h2','h3','h3-icons','h3a',*(f'h{n}' for n in range(4,13))):
    d=task.parent/('home-field-'+stage)
    files.update([d/'handoff.md',d/'verdict.json',d/'raw/reviewed.sha256'])
for source in ['h12-fix/measure.mjs','h6-fix/measure.mjs','g7/*.mjs','h3a/study.mjs','h3a/contrast.py']:
    files.update(task.parent.glob('home-field-'+source))
for path in sorted(files,key=str):
    assert path.is_file() and not path.is_symlink(),path
    print(hashlib.sha256(path.read_bytes()).hexdigest(),path,sep='  ')
