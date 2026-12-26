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

// The full H10 log spells these tags out below the hit. Keep the core
// narration for every other effect, including older, unattributed events.
export function remainingTags(row) {
  return row.effectTags?.filter(tag => tag && !supported(tag));
}

export function effectLine(tag, names, getArtifact, lang) {
  const source = getArtifact(tag.sourceArtifactId)?.name;
  const trigger = tag.trigger === 'block' ? (lang === 'ru' ? 'при блоке' : 'on block') : (lang === 'ru' ? 'при ударе' : 'on hit');
  return names[tag.owner] + ' · ' + (source?.[lang] || source?.en || tag.sourceArtifactId) +
    '\n' + tag.label + ' ' + trigger + ' → ' + names[tag.targetSide];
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

export function breakdown(row, battle, names, getArtifact, lang) {
  if (row?.type !== 'action') return '';
  const effects = taggedEffects(row, lang);
  const lines = effects.filter(tag => tag.trigger === 'block').map(tag => effectLine(tag, names, getArtifact, lang));
  const previous = battle.events[row.replayIndex - 1]?.state;
  for (const side of ['left','right']) {
    const before = previous?.[side]?.currentHealth;
    const after = row.state?.[side]?.currentHealth;
    if (after != null) lines.push(names[side] + ' · ' + (before == null ? '' : before + ' → ') + after + ' HP');
  }
  for (const tag of effects) {
    if (tag.trigger === 'hit') lines.push(effectLine(tag, names, getArtifact, lang));
  }
  for (const group of replayContributions(row, getArtifact, lang)) {
    const owner = group.key === 'armor' ? row.targetSide : row.actorSide;
    const chance = group.key === 'stunChance';
    const stat = chance ? (lang === 'ru' ? 'Шанс оглушения' : 'Stun chance') : group.label;
    for (const item of group.items) {
      lines.push(names[owner] + ' · ' + item.name + ' · ' + stat + ' +' + item.value + (chance ? '%' : ''));
    }
  }
  return lines.join('\n');
}
