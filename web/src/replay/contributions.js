import { ARTIFACT_ROLE_CLASSES } from '../../../app/shared/artifact-visual-classification.js';

export function replayContributions(event, getArtifact, lang) {
  const attribution = event?.artifactAttribution;
  if (!attribution || event.type !== 'action' || !getArtifact) return [];
  const labels = lang === 'ru'
    ? { damage: 'Урон', stunChance: 'Оглушение', armor: 'Броня' }
    : { damage: 'Damage', stunChance: 'Stun', armor: 'Armor' };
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
