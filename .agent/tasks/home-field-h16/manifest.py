"""Print checksums from Mushroom root. Verdict refers to the digest of this output."""
from pathlib import Path
import hashlib

task = Path('.agent/tasks/home-field-h16')
paths = [Path(name) for name in [
    'docs/user-flows.md', 'tests/game/home-field-community.spec.js', 'tests/game/tutorial-journey.js',
    'web/home-field-pilot.js', 'web/vite.config.js', 'web/src/home-field/FieldCommunity.js',
    'web/src/home-field/woodland-type.css', 'web/src/i18n.js'
]]
paths.extend(Path('web/src/home-field/fonts').iterdir())
paths.extend(task.rglob('*'))
for p in sorted(paths):
    if p.is_file() and p.name not in {'reviewed.sha256', 'verdict.json', '.DS_Store'}:
        print(hashlib.sha256(p.read_bytes()).hexdigest(), p, sep='  ')
