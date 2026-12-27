// Receives the normalized Home bootstrap. Never infer selection from a run.
export function arenaState(bootstrap) {
  const hero = bootstrap.characters.find(c => c.id === bootstrap.activeCharacterId);
  const run = hero && bootstrap.activeGameRuns.find(r => r.characterId === hero.id);
  return {
    hero, run,
    label: !hero ? 'homeArenaPickMushroom'
      : run ? 'homeArenaContinue' : 'homeArenaEnter'
  };
}

export function arenaIntent({ hero, run }) {
  return run ? { type: 'resume-run', heroId: hero.id, run }
    : { type: 'start-run', heroId: hero.id, mode: 'solo' };
}
