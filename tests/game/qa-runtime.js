import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

export function stopped(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false;
  try { process.kill(pid, 0); return false; }
  catch (error) { return error.code === 'ESRCH'; }
}

export function owner(dir) {
  if (fs.realpathSync(dir) !== dir || !/^[a-f0-9]{32}$/.test(path.basename(dir))) throw Error(dir);
  const file = path.join(dir,'owner.json');
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1) throw Error(file);
  const record = JSON.parse(fs.readFileSync(file));
  const id = fs.statSync(dir);
  if (record.ino !== id.ino || record.dev !== id.dev || record.dir !== dir ||
      !Number.isSafeInteger(record.pid) || record.pid <= 1) throw Error(dir);
  return record;
}

export function allowedRuntimeFile(name) {
  return /^(owner\.json|game\.sqlite(-(shm|wal|journal))?|uploads\/[\w-]+\/gachaplan_[\w-]+\.(png|jpe?g|webp))$/.test(name);
}

export function* runtimeEntries(dir, prefix = '') {
  for (const child of fs.readdirSync(path.join(dir,prefix))) {
    const name = path.join(prefix, child);
    const file = path.join(dir,name);
    // SQLite can unlink a rollback journal between readdir and lstat.
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) continue;
    yield { name, file, stat };
    if (stat.isDirectory() && /^uploads(\/[\w-]+)?$/.test(name)) yield* runtimeEntries(dir, name);
  }
}

export function removeRuntime(dir, pid) {
  if (owner(dir).pid !== pid || (pid !== process.pid && !stopped(pid))) return;
  const entries = [...runtimeEntries(dir)];
  for (const {file, stat, name} of entries) {
    if (fs.realpathSync(file) !== file || !(stat.isDirectory() ? /^uploads(\/[\w-]+)?$/.test(name)
      : stat.isFile() && stat.nlink === 1 && allowedRuntimeFile(name))) throw Error(file);
  }
  // Leave the marker until all other owned files have been removed.
  entries.sort((a,b) => b.file.length - a.file.length);
  for (const {file,stat} of entries) {
    if (path.basename(file) === 'owner.json') continue;
    if (fs.realpathSync(file) !== file || fs.lstatSync(file).ino !== stat.ino) throw Error(file);
    if (stat.isDirectory()) fs.rmdirSync(file);
    else fs.unlinkSync(file);
  }
  if (owner(dir).pid !== pid) throw Error(dir);
  fs.unlinkSync(path.join(dir,'owner.json'));
  fs.rmdirSync(dir);
}

export function reapRuntime(root = repoRoot) {
  const cache = path.join(root,'.agent/cache');
  const parent = path.join(cache,'runtime');
  if (!fs.existsSync(parent) || fs.realpathSync(parent) !== parent) return;
  const pins = path.join(cache,'pins.json');
  let protectedIds = [];
  if (fs.lstatSync(pins, { throwIfNoEntry:false })) {
    try {
      if (fs.realpathSync(pins) !== pins) return;
      protectedIds = JSON.parse(fs.readFileSync(pins));
      if (!Array.isArray(protectedIds) || protectedIds.some(v => typeof v !== 'string')) return;
    } catch { return; }
  }
  for (const id of fs.readdirSync(parent)) {
    const dir = path.join(parent,id);
    try {
      const record = owner(dir);
      if (stopped(record.pid) && stopped(record.runner) && !protectedIds.includes(id) &&
          !protectedIds.includes(record.task)) removeRuntime(dir, record.pid);
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Retaining runtime', dir, error.message);
    }
  }
}
