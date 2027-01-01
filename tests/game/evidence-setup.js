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
    const active = JSON.parse(fs.readFileSync(path.join(repoRoot, '.agent/cache/runs', id, 'active.json')));
    process.env.MUSHROOM_REVISION = active.revision;
    process.env.MUSHROOM_SEQUENCE = String(active.sequence);
    process.env.MUSHROOM_CAPTURE_RUN = id;
    process.env.MUSHROOM_CAPTURE_PARENT = String(process.pid);
    console.log('Evidence:', path.join('.agent/cache/runs', id));
  }
  return () => {
    if (config.metadata.forestEdge) return;
    if (!config.reporter.some(([file]) => file.endsWith('/evidence-reporter.js'))) {
      evidence('discard-build', id);
      evidence('finish', id, 'unconfirmed');
    }
  };
}
