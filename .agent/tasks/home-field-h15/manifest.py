"""Print checksums from Mushroom root. Verdict refers to the digest of this output."""
from pathlib import Path
import hashlib

task = Path('.agent/tasks/home-field-h15')
paths = [Path(name) for name in [
    'docs/user-flows.md', 'tests/game/home-field-book.spec.js', 'tests/game/library-layout.js',
    'web/home-field-pilot.js', 'web/vite.config.js', 'web/src/home-field/FieldBook.js',
    'web/src/home-field/woodland-type.css', 'web/src/home-field/book.css'
]]
paths.extend(Path('web/src/home-field/fonts').iterdir())
paths.extend(task.rglob('*'))
for p in sorted(paths):
    if p.is_file() and p.name not in {'reviewed.sha256', 'verdict.json', '.DS_Store'}:
        print(hashlib.sha256(p.read_bytes()).hexdigest(), p, sep='  ')
