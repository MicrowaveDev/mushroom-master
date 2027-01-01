import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../shared/repo-root.js';

function fail(reason) {
  console.log(JSON.stringify({ ok: false, reason }));
  process.exitCode = 2;
}

async function main([a, b, scene, action, destination, ...extra]) {
  const review = action === '--review';
  const validAction = action === undefined || (review && destination === undefined) ||
    (action === '--export' && destination && !destination.startsWith('-'));
  if (![a, b].every(id => /^[a-f0-9]{32}$/.test(id)) || !scene || extra.length || !validAction)
    return fail('Usage: evidence:compare -- RUN_A RUN_B SCENE.png [--review | --export NEW_DIR]');

  let directory;
  if (destination) {
    directory = path.resolve(destination);
    const parent = realpathSync(path.dirname(directory));
    directory = path.join(parent, path.basename(directory));
    if (directory.toLowerCase().split(path.sep).includes('.agent')) return fail('Export outside .agent');
  }
  let comparePair;
  try {
    ({ comparePair } = await import('../../../../app-master/examples/compare/pair.js'));
  } catch {
    return fail('Initialize sibling app-master and run npm ci in its examples/compare directory');
  }
  const inputs = JSON.parse(execFileSync('python3', ['-B', 'app/scripts/operations/evidence.py',
    'pair', a, b, scene], {
    cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: 'pipe'
  }));
  if (inputs.error) return fail(inputs.error);
  const [{ png: left, ...reference }, { png: right, ...actual }] = inputs;
  const result = await comparePair(Buffer.from(left, 'base64'), Buffer.from(right, 'base64'), { review, directory });
  const scrollMismatch = reference.scrollY == null || actual.scrollY == null
    ? null : reference.scrollY !== actual.scrollY;
  console.log(JSON.stringify({ reference, actual, scrollMismatch, ...result }));
  if (!result.ok) process.exitCode = result.reason?.startsWith('invalid-') ? 2 : 1;
}

main(process.argv.slice(2)).catch(error => fail(error.code === 'EEXIST' ? 'destination-exists' : 'Check arguments, evidence, Chromium and export parent'));
