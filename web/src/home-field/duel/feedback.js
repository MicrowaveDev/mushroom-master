import { BATTLE_EFFECTS } from '@microwavedev/backpack-game-core/client';
import { replayContributions } from '../../replay/contributions.js';

const labels = {
  burn: ['Ожог', 'Burn'],
  freeze: ['Заморозка', 'Freeze'],
  biostasis: ['Биостаз', 'Biostasis']
};

function supported(tag) {
  return tag?.sourceArtifactId && ['hit','block'].includes(tag.trigger) &&
    ['left','right'].includes(tag.targetSide) && Object.hasOwn(labels, tag.id);
}

// A block can retaliate against the attacker. Ownership follows trigger,
// while the visual always follows the explicit target of each tag.
export function taggedEffects(event, lang) {
  if (event?.type !== 'action') return [];
  return (event.effectTags || []).filter(supported).map(tag => ({
    ...tag, label: labels[tag.id][lang === 'ru' ? 0 : 1],
    owner: tag.trigger === 'hit' ? event.actorSide : event.targetSide
  }));
}

export function effectLabel(id, lang) {
  return labels[id]?.[lang === 'ru' ? 0 : 1] || BATTLE_EFFECTS[id]?.label?.[lang] || id;
}

export function effectLine(tag, names, getArtifact, lang) {
  const source = getArtifact(tag.sourceArtifactId)?.name;
  const trigger = tag.trigger === 'block' ? (lang === 'ru' ? 'при блоке' : 'on block') : (lang === 'ru' ? 'при ударе' : 'on hit');
  return names[tag.owner] + ' · ' + (source?.[lang] || source?.en || tag.sourceArtifactId) +
    '\n' + tag.label + ' ' + trigger + (lang === 'ru' ? ' · Цель — ' : ' · Target — ') + names[tag.targetSide];
}

export function fxFor(event, side, effects) {
  if (event?.type !== 'action') return [];
  const active = new Set();
  if (event.targetSide === side) {
    if (event.damage > 0) active.add('contact');
    if (event.blockedDamage > 0) active.add('guard');
  }
  for (const tag of effects) if (tag.targetSide === side) active.add(tag.id);
  return [...active];
}

export function breakdown(row, getArtifact, lang) {
  const effects = taggedEffects(row, lang);
  const other = (row.effectTags || []).filter(tag => tag?.id && !supported(tag)).map(tag => effectLabel(tag.id, lang));
  if (row.stunned && row.state?.[row.targetSide]?.currentHealth !== 0) other.push(lang === 'ru' ? 'Оглушение' : 'Stun');
  // Pair each trigger with a single contribution. Repeated copies stay distinct.
  const items = [];
  for (const group of replayContributions(row, getArtifact, lang)) {
    const owner = group.key === 'armor' ? row.targetSide : row.actorSide;
    const chance = group.key === 'stunChance';
    const stat = chance ? (lang === 'ru' ? 'Шанс оглушения' : 'Stun chance') : group.label;
    for (const item of group.items) {
      items.push({ ...item, owner, stat: stat + ' +' + item.value + (chance ? '%' : '') });
    }
  }
  for (const tag of effects) {
    const { owner, sourceArtifactId: artifactId } = tag;
    const match = items.find(item => !item.tag && item.owner === owner && item.artifactId === artifactId);
    if (match) match.tag = tag;
    else {
      const name = getArtifact(artifactId)?.name;
      items.push({ owner, artifactId, name: name?.[lang] || name?.en || artifactId, tag });
    }
  }
  const priority = item => item.tag?.trigger === 'block' ? 0 : item.tag ? 1 : 2;
  items.sort((a, b) => priority(a) - priority(b));
  return { items, other: [...new Set(other)].join(' · ') };
}
