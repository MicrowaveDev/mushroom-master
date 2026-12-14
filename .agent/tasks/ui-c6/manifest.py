from pathlib import Path
import hashlib,subprocess
f=Path('.agent/tasks/ui-c6')
paths={p for p in f.rglob('*') if p.is_file() and p.name not in ['verdict.json','reviewed.sha256']}
for base in ['web/src/home-field','tests/game','app/server','web/src/components']:
 paths.update(Path(s) for s in subprocess.check_output(['git','ls-files',base],text=True).splitlines() if s.endswith(('.js','.css','.vue','.ts')))
for name in 'ui-b1 ui-b3 ui-b4 ui-c1 ui-c2 ui-c3 ui-c5 home-field-h18-3 home-field-h18-4'.split():
 paths.update((f.parent/name).glob('*.mjs'))
paths.update(Path(s) for s in ['package.json','web/vite.config.js','AGENTS.md','.agent/workflows/ui-design.md','app/scripts/runners/run-game-playwright.js'])
paths.update(Path('docs/'+s+'.md') for s in 'game-requirements design-requirements user-flows ui-and-frame-sessions frame-shop-plan woodland-surfaces immersive-game-sessions home-field-sessions'.split())
paths.update(Path('web/src/home-field/woodland/frames').rglob('*.png'))
with (f/'raw/reviewed.sha256').open('w') as out:
 for p in sorted(paths):print(hashlib.sha256(p.read_bytes()).hexdigest(),str(p),sep='  ',file=out)
