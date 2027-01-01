import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { repoRoot } from '../../app/shared/repo-root.js';

test('Local art inventory, retirement and recovery in a private Git tree', () => {
  execFileSync('python3', ['-B', 'tests/game/asset_retention.py'], { cwd: repoRoot, stdio: 'inherit' });
});
