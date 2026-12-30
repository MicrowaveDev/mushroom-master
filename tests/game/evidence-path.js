import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';

// Legacy destination arguments are labels only. Retries and specs can use
// identical names without sharing files. Never follow an output override.
export function evidenceDir() {
  const id = process.env.MUSHROOM_CAPTURE_RUN;
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Use the Mushroom Playwright config');
  const root = path.join(repoRoot, '.agent/cache/runs', id);
  const info = test.info();
  const leaf = info.testId + '-' + info.retry + '-' + info.repeatEachIndex;
  if (!/^[\w-]+$/.test(leaf) || fs.existsSync(path.join(root, 'manifest.json')) ||
      !fs.existsSync(path.join(root, 'active.json'))) throw Error('Inactive capture');
  const raw = path.join(root, 'raw');
  if (fs.realpathSync(raw) !== raw) throw Error('Unsafe evidence root');
  const dir = path.join(raw, leaf);
  fs.mkdirSync(dir, { recursive: true });
  if (fs.realpathSync(dir) !== dir) throw Error('Unsafe evidence directory');
  return dir;
}

export function evidencePath(name, dir = evidenceDir()) {
  if (path.basename(name) !== name || !/\.(png|jpg|json|webm)$/.test(name)) throw Error(name);
  const file = path.join(dir, name);
  if (fs.lstatSync(file, { throwIfNoEntry: false })) throw Error('Duplicate capture ' + file);
  return file;
}
