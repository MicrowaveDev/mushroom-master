"""Generate a deterministic list from Mushroom root, excluding the verdict that cites it."""
import hashlib
from pathlib import Path

task = Path('.agent/tasks/home-field-h17')
paths = [Path(p) for p in [
    'docs/reference/home-field/thalla-young-concepts/B.png','web/public/portraits/thalla/default.png',
    'app/shared/run-achievements.json','web/src/home-field/eligibility.js',
    'docs/user-flows.md','docs/design-requirements.md','docs/run-recap-chibi.md',
    'docs/home-field-chibi-style-reference.md',
    'tests/game/home-field-rewards.spec.js','tests/game/home-field-journal.spec.js',
    'tests/game/home-field-community.spec.js','tests/game/home-field-tutorial.spec.js',
    'tests/game/home-field-book.spec.js','tests/game/tutorial-journey.js',
    'tests/game/library-layout.js','tests/game/playwright.config.js',
    'web/home-field-pilot.js','web/vite.config.js','web/src/pages/RunCompleteScreen.js',
    'web/src/home-field/rewards.css','web/src/home-field/woodland-type.css','web/src/i18n.js',
    '.agent/tasks/home-field-h15/read.mjs','.agent/tasks/home-field-h16/read.mjs'
]]
for folder in ['fonts','recap']:
    paths.extend(p for p in Path('web/src/home-field',folder).iterdir() if p.is_file())
paths.extend(p for p in task.rglob('*') if p.is_file() and p.name not in {'reviewed.sha256','verdict.json','.DS_Store'})
for p in sorted(paths):
    print(hashlib.sha256(p.read_bytes()).hexdigest(), p, sep='  ')
