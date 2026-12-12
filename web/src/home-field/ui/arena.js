// Receives the normalized Home bootstrap. Never infer selection from a run.
export function arenaState(bootstrap) {
  const hero = bootstrap.characters.find(c => c.id === bootstrap.activeCharacterId);
  const run = hero && bootstrap.activeGameRuns.find(r => r.characterId === hero.id);
  const { used = 0, limit, unlimited } = bootstrap.battleLimit || {};
  const finite = !unlimited && limit != null && Number(limit) < Number.MAX_SAFE_INTEGER;
  const locked = finite && Number(used) >= Number(limit);
  return {
    hero, run, locked,
    allowance: finite ? used + ' / ' + limit : null,
    label: locked ? 'homeArenaDailyLimit' : !hero ? 'homeArenaPickMushroom'
      : run ? 'homeArenaContinue' : 'homeArenaEnter'
  };
}

export function arenaIntent({ hero, run }) {
  return run ? { type: 'resume-run', heroId: hero.id, run }
    : { type: 'start-run', heroId: hero.id, mode: 'solo' };
}
