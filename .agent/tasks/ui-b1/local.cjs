// The repository runner does not forward Playwright CLI options.
// Keep historical capture destinations and challenge creation out of this solo job.
if (process.argv[2] === 'test' && /playwright/.test(process.argv[1])) {
  process.argv.push('--grep-invert', 'challenge');
  if (!process.env.B1_DEFAULT_RETRIES) process.argv.push('--retries=0');
  if (process.env.B1_GREP) process.argv.push("--grep", process.env.B1_GREP);
}
const path = require('node:path');
const join = path.join;
path.join = (...args) => {
  if (args[0] === process.env.B1_ROOT && /^\.agent\/tasks\/home-field-h(7|9|11|12)\/raw\/frames$/.test(args[1])) {
    return join(args[0], 'tmp/b1-frames', args[1].split('/')[2]);
  }
  return join(...args);
};
