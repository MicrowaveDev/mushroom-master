import path from 'node:path';
import base from './playwright.config.js';
import { forestEdgeEnv } from './forest-edge-env.js';

const { output, mode } = forestEdgeEnv();

export default {
  ...base,
  metadata: { ...base.metadata, forestEdge: true },
  // This opt-in journey stays out of normal *.spec.js discovery.
  testMatch: 'forest-edge.preview.js',
  webServer: [base.webServer[1]], // home-field-test build + strict loopback preview. Express runs in the worker.
  outputDir: path.join(output, 'results'),
  retries: 0,
  reporter: 'list',
  use: {
    ...base.use,
    headless: mode === 'check',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    serviceWorkers: 'block',
    launchOptions: { ...base.use.launchOptions, args: ['--disable-webgl'] }
  }
};
