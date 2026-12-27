import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../../shared/repo-root.js';

export const generationQueuePath = 'app/shared/home-field/home-field-generation-queue.json';

export function readThallaQueueItem() {
  const queue = JSON.parse(fs.readFileSync(path.join(repoRoot, generationQueuePath), 'utf8'));
  const item = queue.items.find(entry => entry.id === 'thalla-stage1-chibi-proof');
  if (!item) throw new Error('Missing Thalla queue item');
  return item;
}

// A renamed original or a rejected repair candidate is still the same artwork.
export function matchChibiRejection({ sourceGate, sourceGateRecovery }, sha256) {
  if (!sha256) return {};
  const blockedGate = [sourceGate, ...(sourceGate?.additionalFailures || [])].find(gate =>
    gate?.sourceSha256 === sha256 && /blocked|exhausted|failed/i.test(gate.status));
  const exhaustedRepair = sourceGateRecovery?.exhaustedRepairSources?.find(source =>
    source.sourceSha256 === sha256 || source.candidateSha256 === sha256);
  return { blockedGate, exhaustedRepair };
}

// A contact proof may exist even after geometry checks failed. It cannot
// replace the reviewed handoff passed to preflight and staging.
export function assertNotPanelPreview(input) {
  const resolved = path.resolve(repoRoot, input);
  if (!fs.existsSync(resolved)) return;
  const parts = fs.realpathSync(resolved).split(path.sep).join('/');
  if (parts.includes('/.agent/home-field-workspace/directions/')) {
    throw Error('Review-only direction panel output cannot be staged: ' + input);
  }
}
