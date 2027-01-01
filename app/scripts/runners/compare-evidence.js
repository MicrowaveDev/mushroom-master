import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../shared/repo-root.js';

function fail(reason) {
  console.log(JSON.stringify({ ok: false, reason }));
  process.exitCode = 2;
}

function exportPath(destination) {
  if (!destination || destination.startsWith('-')) throw Error('Expected new directory');
  const target = path.resolve(destination);
  const directory = path.join(realpathSync(path.dirname(target)), path.basename(target));
  if (directory.toLowerCase().split(path.sep).includes('.agent')) throw Error('Export outside .agent');
  const relative = path.relative(repoRoot, directory).toLowerCase();
  if (/^web\/(public|dist)(\/|$)/.test(relative)) throw Error('Export outside game assets');
  return directory;
}

async function main(args) {
  const [a, b, scene, action, destination, ...extra] = args;
  if (a === 'latest') {
    const { latest } = await import('../lib/scene-review.js');
    return latest(args.slice(1), exportPath);
  }
  const review = action === '--review';
  const validAction = action === undefined || (review && destination === undefined) ||
    (action === '--export' && destination && !destination.startsWith('-'));
  if (![a, b].every(id => /^[a-f0-9]{32}$/.test(id)) || !scene || extra.length || !validAction)
    return fail('Usage: evidence:compare -- RUN_A RUN_B SCENE.png [--review | --export NEW_DIR]');

  const directory = destination && exportPath(destination);
  let comparePair;
  try {
    ({ comparePair } = await import('../lib/scene-pair.js'));
  } catch {
    return fail('Initialize sibling app-master and install Mushroom dev dependencies');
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

main(process.argv.slice(2)).catch(error => fail(error.code === 'EEXIST' ? 'destination-exists' : error.message));
