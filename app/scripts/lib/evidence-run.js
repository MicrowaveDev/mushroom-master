import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { repoRoot } from '../../shared/repo-root.js';

export function evidence(...args) {
  return execFileSync('python3', ['-B', 'app/scripts/operations/evidence.py', ...args],
    { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

export function scratch(task) {
  const id = evidence('begin', task);
  const raw = path.join(repoRoot, '.agent/cache/runs', id, 'raw');
  console.log('Evidence:', raw);
  return { raw, finish: ok => evidence('finish', id, ok ? 'passed' : 'failed') };
}
