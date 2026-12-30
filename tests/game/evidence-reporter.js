import { execFileSync } from 'node:child_process';
import { repoRoot } from '../../app/shared/repo-root.js';

export function evidence(...args) {
  return execFileSync('python3', ['-B', 'app/scripts/operations/evidence.py', ...args],
    { cwd: repoRoot, encoding: 'utf8' }).trim();
}

export default class EvidenceReporter {
  async onEnd({ status }) {
    // --list and a web server failure skip globalSetup.
    if (!process.env.MUSHROOM_CAPTURE_RUN) return;
    try {
      evidence('finish', process.env.MUSHROOM_CAPTURE_RUN, status);
    } catch (error) {
      console.error(error);
      return { status: 'failed' };
    }
  }
}
