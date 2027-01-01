import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../app/shared/repo-root.js';
import { evidence } from '../../app/scripts/lib/evidence-run.js';

// CLI --reporter overrides config. Always allocate before workers launch.
// Only the status reporter can attest that a suite actually passed.
export default function setup(config) {
  const id = config.metadata.run;
  if (!config.metadata.forestEdge) {
    evidence('begin', 'suite', id);
    process.env.MUSHROOM_CAPTURE_RUN = id;
    process.env.MUSHROOM_CAPTURE_PARENT = String(process.pid);
    console.log('Evidence:', path.join('.agent/cache/runs', id));
  }
  const dist = config.metadata.mushroomDist;
  const owned = dist && path.dirname(dist) === path.join(repoRoot, 'tmp') &&
    /^playwright-[0-9a-f-]{36}$/.test(path.basename(dist)) && fs.existsSync(dist) &&
    fs.realpathSync(dist) === dist && fs.statSync(dist);
  return () => {
    if (owned && fs.existsSync(dist) && fs.realpathSync(dist) === dist &&
        fs.statSync(dist).ino === owned.ino) {
      fs.rmSync(dist, { recursive: true });
      fs.unlinkSync(path.join(repoRoot, '.agent/cache/builds', id + '.json'));
    }
    if (config.metadata.forestEdge) return;
    if (!config.reporter.some(([file]) => file.endsWith('/evidence-reporter.js'))) {
      evidence('finish', id, 'unconfirmed');
    }
  };
}
