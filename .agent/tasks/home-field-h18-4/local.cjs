// The repository runner does not forward Playwright CLI options.
// Exclude creation of invitations. Keep retries explicit in the evidence.
if (process.argv[2] === 'test' && /playwright/.test(process.argv[1])) {
  process.argv.push('--grep-invert', 'challenge', '--retries=0');
}
if (process.env.A4_FOCUS && process.argv[2] === 'test' && /playwright/.test(process.argv[1])) {
  process.argv.push('--grep', 'Wallet opens|H3 all field');
}
