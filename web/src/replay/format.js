import { formatReplayEvent as formatCoreEvent } from '@microwavedev/backpack-game-core/client';

// The engine has already applied these amounts. Keep them out of speech,
// item attribution and the damage/block totals used by the result sheet.
function characterNotes(event, ru) {
  const notes = {};
  if (!Array.isArray(event.characterEffects)) return notes;
  for (const effect of event.characterEffects) {
    if (effect?.characterId !== 'corven') continue;
    const { sourceSide, skill, phase, amount, absorbed } = effect;
    if (!['left', 'right'].includes(sourceSide) || !Number.isFinite(amount)) continue;
    if (skill === 'black_requiem' && phase === 'attack' && sourceSide === event.actorSide) {
      notes[sourceSide] = ru ? `+${amount} к урону до брони` : `+${amount} damage before armor`;
    }
    if (skill !== 'echo_of_ash' || sourceSide !== event.targetSide) continue;
    if (phase === 'grant') {
      notes[sourceSide] = ru ? `Эхо Пепла · +${amount} брони на следующий удар`
        : `Echo of Ash · +${amount} armor against the next hit`;
    }
    if (phase === 'consume' && Number.isFinite(absorbed)) {
      notes[sourceSide] = ru ? `Эхо Пепла израсходовано · поглощено ${absorbed} из ${amount}`
        : `Echo of Ash spent · absorbed ${absorbed} of ${amount}`;
    }
  }
  return notes;
}

export function formatReplayEvent(event, battle, resolveName, resolveActionName, lang = 'ru') {
  const display = formatCoreEvent(event, battle, resolveName, resolveActionName, lang);
  if (event?.type !== 'action') return display;
  const notes = characterNotes(event, lang === 'ru');
  if (event.armorWear > 0) {
    const wear = lang === 'ru' ? `Износ брони · −${event.armorWear}` : `Armor wear · −${event.armorWear}`;
    notes[event.targetSide] = [wear, notes[event.targetSide]].filter(Boolean).join(' · ');
  }
  if (!Object.keys(notes).length) return display;
  return { ...display, characterNotes: notes };
}
