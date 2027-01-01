import { removeRuntime } from './qa-runtime.js';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

const dir = path.dirname(path.resolve(process.env.SQLITE_STORAGE));
const parent = path.join(repoRoot, '.agent/cache/runtime');
if (path.dirname(dir) !== parent || !/^[a-f0-9]{32}$/.test(path.basename(dir)) ||
    path.resolve(process.env.GACHA_PLAN_PUBLIC_ROOT) !== path.join(dir,'uploads')) throw Error('Unsafe test runtime');
for (const part of ['.agent','.agent/cache','.agent/cache/runtime']) {
  const target = path.join(repoRoot, part);
  if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
  if (fs.realpathSync(target) !== target) throw Error(target);
}
fs.mkdirSync(dir, { mode: 0o700 });
const identity = fs.statSync(dir);
fs.writeFileSync(path.join(dir,'owner.json'), JSON.stringify({ pid: process.pid, runner: Number(process.env.QA_RUNNER),
  dir, ino: identity.ino, dev: identity.dev, task: process.env.EVIDENCE_TASK || 'playwright' }), { flag:'wx' });
process.once('exit', () => {
  removeRuntime(dir, process.pid);
});
for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => process.exit(0));
await import('../../app/server/start.js');
