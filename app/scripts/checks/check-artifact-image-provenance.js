import path from 'node:path';
import { repoRoot } from '../lib/artifact-sheet-helpers.js';
import { checkImageDomainProvenance, metadataPathFromArgs } from '../lib/image-domain-provenance.js';

const metadataPath = metadataPathFromArgs(
  process.argv.slice(2),
  path.join(repoRoot, 'app', 'shared', 'artifact-image-metadata.json')
);
const fail = (message) => {
  console.error(message);
  process.exitCode = 1;
};
const entries = checkImageDomainProvenance({
  metadataPath,
  allowedOutputPrefix: 'web/public/artifacts/',
  entriesKey: 'artifacts',
  countKey: 'artifactCount',
  onFailure: fail,
  validateEntry(entry) {
    const errors = [];
    if (!entry.visualClassification?.role?.id || !entry.visualClassification?.shine?.id) {
      errors.push('missing visual classification snapshot');
    }
    if (entry.source || entry.review?.sha256) {
      const { gitSha, raw, rawSha256, fit } = entry.source ?? {};
      const restored = /^[a-f0-9]{40}$/.test(gitSha) && !raw && entry.prompt === null;
      const generated = !gitSha && /^[a-f0-9]{64}$/.test(rawSha256)
        && (fit === true || (fit === false && rawSha256 === entry.png?.sha256))
        && raw?.startsWith('.agent/artifact-image-workspace/raw/') && entry.prompt?.trim();
      if (!restored && !generated) errors.push('missing Git restore source or raw and prompt');
      if (entry.review?.sha256 !== entry.png?.sha256 || !entry.review?.reviewer?.trim()
          || !entry.review?.note?.trim() || !entry.review?.decidedAt) errors.push('incomplete PNG review');
    } else if (!entry.prompt?.includes('Use the imagegen skill to create a production game artifact bitmap.')) {
      errors.push('missing full generation prompt');
    }
    return errors;
  }
});
if (!process.exitCode) console.log(`OK artifact image provenance: ${entries.length} approved artifacts`);
