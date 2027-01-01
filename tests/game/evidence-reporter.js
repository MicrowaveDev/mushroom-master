import { reapRuntime } from './qa-runtime.js';
import { evidence } from '../../app/scripts/lib/evidence-run.js';
import { openScenes, promote } from '../../app/scripts/lib/scenes.js';
import { repoRoot } from '../../app/shared/repo-root.js';
import { inventory, changes, watchBoundaries } from './qa-boundaries.js';

export default class EvidenceReporter {
  attempts = new Set();
  leaks = [];

  version() { return 'v2'; }

  onConfigure(config) {
    if (config.listOnly || process.argv.includes('--list')) return;
    this.run = config.metadata.run;
    process.env.MUSHROOM_SEQUENCE = evidence('reserve');
    reapRuntime();
    this.boundaries = { run: this.run, strict: !!process.env.CI };
    this.stop = watchBoundaries(() => { this.changed = true; }, repoRoot, this.boundaries);
    this.before = inventory(repoRoot, this.boundaries);
  }

  onTestEnd(test, result) {
    if (result.status === 'passed' && test.expectedStatus === 'passed')
      this.attempts.add([test.id, result.retry, test.repeatEachIndex].join('-'));
    if (this.changed) this.check(test.title);
    this.last = test.title;
  }

  check(label) {
    this.changed = false;
    const next = inventory(repoRoot, this.boundaries);
    if (this.before) this.leaks.push(...changes(this.before, next, label));
    this.before = next;
  }

  async onEnd({ status }) {
    const run = process.env.MUSHROOM_CAPTURE_RUN;
    this.stop?.();
    if (!this.run) return;
    try {
      evidence('discard-build', this.run);
    } catch (error) {
      console.error(this.last || 'startup', error);
      status = 'failed';
    }
    if (!run || run !== this.run) return { status };
    try {
      if (!(Number(process.env.MUSHROOM_SEQUENCE) > 0)) status = 'failed';
      this.check(this.last || 'teardown');
      if (this.leaks.length) {
        console.error('Unexpected writes', this.leaks);
        status = 'failed';
      }
      const seal = evidence('finish', run, status);
      if (status === 'passed') {
        const db = openScenes();
        try { promote(db, repoRoot, run, Number(process.env.MUSHROOM_SEQUENCE), this.attempts, seal); }
        finally { db.close(); }
      }
      return { status };
    } catch (error) {
      console.error(error);
      return { status: 'failed' };
    }
  }
}
