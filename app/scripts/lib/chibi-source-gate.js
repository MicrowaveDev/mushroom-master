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
