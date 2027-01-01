import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { repoRoot } from '../../app/shared/repo-root.js';

test('worker diagnostics share the runner capture directory', async ({}, info) => {
  const run = process.env.MUSHROOM_CAPTURE_RUN;
  expect(run).toMatch(/^[a-f0-9]{32}$/);
  expect(info.project.outputDir).toBe(path.join(repoRoot, '.agent/cache/runs', run, 'raw/results'));
  const diagnostic = info.outputPath('worker.json');
  fs.writeFileSync(diagnostic, JSON.stringify({ run }), { flag: 'wx' });
  expect(fs.realpathSync(diagnostic)).toBe(diagnostic);
});
