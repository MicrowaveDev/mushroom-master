import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('[Req 1-G, 7-A/B/G, 9-A, 14-F] resume a pre-roster session across upgrades and parallel solo runs', t => {
  const dir = mkdtempSync(join(tmpdir(), 'roster-upgrade-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = fileURLToPath(new URL('./roster-upgrade.js', import.meta.url));
  for (const phase of ['prepare', 'seed', 'upgrade', 'restart', 'resume']) {
    execFileSync(process.execPath, [script, phase, dir], {
      env: { ...process.env, DATABASE_URL: '', NODE_ENV: 'development', SQLITE_STORAGE: join(dir, 'profile.sqlite') }
    });
  }
});
