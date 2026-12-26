import base from '../base-12/yard.config.js';
export default {
  ...base, testDir: import.meta.dirname, projects: [{ name: 'grass', testMatch: '**/grass.spec.js' }],
  use: { ...base.use, launchOptions: { ...base.use.launchOptions, args: ['--disable-webgl'] } },
  outputDir: import.meta.dirname + '/raw/results'
};
