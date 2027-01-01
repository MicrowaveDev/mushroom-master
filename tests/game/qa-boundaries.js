import { owner, allowedRuntimeFile, runtimeEntries } from './qa-runtime.js';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

export function inventory(root = repoRoot) {
  const result = new Map();
  function visit(name) {
    const file = path.join(root, name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory()) {
      if (name.startsWith('.agent/cache/runtime/')) result.set(name, String(stat.ino));
      for (const child of fs.readdirSync(file)) {
        if (name === 'tmp' && /^playwright-[0-9a-f-]{36}$/.test(child)) {
          const marker = path.join(root,'.agent/cache/builds', child.slice(11).replaceAll('-','') + '.json');
          if (fs.existsSync(marker) && fs.realpathSync(marker) === marker) {
            const record = JSON.parse(fs.readFileSync(marker));
            if (record.root === root && record.identity[1] === fs.lstatSync(path.join(file,child)).ino) continue;
          }
        }
        visit(path.join(name, child));
      }
    } else result.set(name, [stat.ino, stat.size, stat.ctimeMs].join('/'));
  }
  for (const name of ['web/public','web/dist','tmp','.agent/tasks', ...fs.readdirSync(path.join(root,'.agent'))
    .filter(n => n.includes('workspace') || n.includes('archive')).map(n => '.agent/' + n)]) visit(name);
  const runtime = path.join(root,'.agent/cache/runtime');
  if (fs.existsSync(runtime) && fs.realpathSync(runtime) === runtime) {
    for (const id of fs.readdirSync(runtime)) {
      const dir = path.join(runtime,id);
      try {
        owner(dir);
        for (const {name,stat} of runtimeEntries(dir)) {
          if (stat.isDirectory() ? /^uploads(\/[\w-]+)?$/.test(name) :
              stat.isFile() && stat.nlink === 1 && allowedRuntimeFile(name)) continue;
          visit(path.relative(root,path.join(dir,name)));
        }
      } catch { visit(path.relative(root,dir)); }
    }
  }
  return result;
}

export function changes(before, after, label) {
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter(name => before.get(name) !== after.get(name)).map(name => label + ' · ' + name);
}

// Attribute changes to the running test. A final full scan also catches
// dropped filesystem notifications and changes during server startup.
export function watchBoundaries(mark, root = repoRoot) {
  const handles = [];
  for (const dir of ['web','tmp','.agent']) {
    const target = path.join(root,dir);
    if (!fs.existsSync(target)) continue;
    handles.push(fs.watch(target, { recursive:true, persistent:false }, (_, name) => {
      if (dir === '.agent' && name?.startsWith('cache/runtime/') && allowedRuntimeFile(name.split('/').slice(3).join('/'))) return;
      if (!name || (dir === 'web' && /^(public|dist)\//.test(name)) ||
          (dir === '.agent' && /^(cache\/runtime|tasks|[^/]*(workspace|archive)[^/]*)\//.test(name)) ||
          (dir === 'tmp' && !/^playwright-[0-9a-f-]{36}/.test(name))) mark();
    }));
  }
  return () => handles.forEach(handle => handle.close());
}
