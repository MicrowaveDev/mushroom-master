import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { repoRoot } from '../../app/shared/repo-root.js';

test('Mushroom evidence retention and failure recovery', () => {
  execFileSync('python3', ['-B', 'tests/game/evidence_retention.py'], { cwd: repoRoot, stdio: 'inherit' });
});
