import { formatStatDelta } from '@microwavedev/backpack-game-core/client-view-model';
import { STAT_LABELS } from '../artifacts/labels.js';
import { ARTIFACT_ROLE_CLASSES } from '../../../app/shared/artifact-visual-classification.js';

export function contributionValue(key, value) {
  return formatStatDelta(value, { suffix: key === 'stunChance' ? '%' : '' });
}

export function replayContributions(event, getArtifact, lang) {
  const attribution = event?.artifactAttribution;
  if (!attribution || event.type !== 'action' || !getArtifact) return [];
  const labels = STAT_LABELS[lang] || STAT_LABELS.en;
  return [
    { key: 'damage', label: labels.damage, role: 'damage', items: attribution.damage || [] },
    { key: 'stunChance', label: labels.stunChance, role: 'stun', items: attribution.stunChance || [] },
    { key: 'armor', label: labels.armor, role: 'armor', items: attribution.armor || [] }
  ]
    .map((group) => ({
      ...group,
      roleClass: ARTIFACT_ROLE_CLASSES[group.role],
      total: group.items.reduce((sum, item) => sum + (Number(item.value) || 0), 0),
      items: group.items
        .map((entry) => {
          const artifact = getArtifact(entry.artifactId);
          if (!artifact) return null;
          return {
            ...entry,
            name: artifact.name?.[lang] || artifact.name?.en || entry.artifactId
          };
        })
        .filter(Boolean)
    }))
    .filter((group) => group.items.length && group.total);
}
