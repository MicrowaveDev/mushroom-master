import { owner, allowedRuntimeFile, runtimeEntries } from './qa-runtime.js';
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';

// Only isolated CI can attribute every shared workspace change to this suite.
export function boundaryScope(name, { run, strict = true } = {}) {
  if (/^web\/(public|dist)(\/|$)/.test(name) ||
      /^tmp\/playwright-[0-9a-f-]{36}(\/|$)/.test(name)) return 'protected';
  if (/^\.agent\/cache\/runtime(\/|$)/.test(name)) {
    const id = name.split('/')[3];
    return strict || !run || !id || id === run ? 'protected' : 'shared';
  }
  if (/^(tmp|\.agent\/(tasks|[^/]*(workspace|archive)[^/]*))(\/|$)/.test(name))
    return strict ? 'protected' : 'shared';
}

export function inventory(root = repoRoot, options) {
  const result = new Map();
  function visit(name) {
    const file = path.join(root, name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory()) {
      if (name.startsWith('.agent/cache/runtime/')) result.set(name, String(stat.ino));
      for (const child of fs.readdirSync(file)) {
        if (name === 'tmp' && boundaryScope(path.join(name,child), options) !== 'protected') continue;
        if (name === 'tmp' && /^playwright-[0-9a-f-]{36}$/.test(child)) {
          const marker = path.join(root,'.agent/cache/builds', child.slice(11).replaceAll('-','') + '.json');
          if (fs.existsSync(marker) && fs.realpathSync(marker) === marker) {
            const record = JSON.parse(fs.readFileSync(marker));
            if (record.root === root && record.identity[1] === fs.lstatSync(path.join(file,child), { throwIfNoEntry:false })?.ino) continue;
          }
        }
        visit(path.join(name, child));
      }
    } else result.set(name, [stat.ino, stat.size, stat.ctimeMs].join('/'));
  }
  for (const name of ['web/public','web/dist','tmp','.agent/tasks', ...fs.readdirSync(path.join(root,'.agent'))
    .filter(n => n.includes('workspace') || n.includes('archive')).map(n => '.agent/' + n)]) {
    if (name === 'tmp' || boundaryScope(name, options) === 'protected') visit(name);
  }
  const runtime = path.join(root,'.agent/cache/runtime');
  if (fs.existsSync(runtime) && fs.realpathSync(runtime) === runtime) {
    for (const id of fs.readdirSync(runtime)) {
      const dir = path.join(runtime,id);
      const relative = path.relative(root,dir);
      if (boundaryScope(relative, options) !== 'protected') continue;
      try {
        owner(dir);
      } catch (error) {
        if (!fs.lstatSync(dir, { throwIfNoEntry:false })) continue;
        console.warn('Invalid QA runtime owner', relative, error.message);
        visit(relative);
        continue;
      }
      for (const {name,stat} of runtimeEntries(dir)) {
        if (stat.isDirectory() ? /^uploads(\/[\w-]+)?$/.test(name) :
            stat.isFile() && stat.nlink === 1 && allowedRuntimeFile(name)) continue;
        visit(path.join(relative,name));
      }
    }
  }
  return result;
}

export function changes(before, after, label) {
  return [...new Set([...before.keys(), ...after.keys()])]
    .filter(name => before.get(name) !== after.get(name)).map(name => label + ' · ' + name);
}

// A notification identifies a time window, not the process that wrote a file.
// Summarize shared activity once per directory without crawling unrelated trees.
export function watchBoundaries(mark, root = repoRoot, options) {
  const handles = [];
  const warned = new Set();
  for (const dir of ['web','tmp','.agent']) {
    const target = path.join(root,dir);
    if (!fs.existsSync(target)) continue;
    handles.push(fs.watch(target, { recursive:true, persistent:false }, (_, name) => {
      if (!name) return mark();
      const file = path.join(dir,name);
      const scope = boundaryScope(file, options);
      if (scope === 'shared') {
        const folder = file.split('/').slice(0, file.startsWith('.agent/cache/') ? 4 : 2).join('/');
        if (!warned.has(folder)) console.warn('Shared QA path changed during local run', folder);
        warned.add(folder);
      } else if (scope === 'protected') {
        if (file.startsWith('.agent/cache/runtime/') && allowedRuntimeFile(file.split('/').slice(4).join('/'))) return;
        mark();
      }
    }));
  }
  return () => handles.forEach(handle => handle.close());
}
