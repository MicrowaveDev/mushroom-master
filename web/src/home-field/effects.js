// One clock owned by the scene. No independent particle timers or tweens.
let visited = false;
const wave = t => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));

export function meadowEffects(scene, player, gates, sprouts) {
  const duration = visited ? 540 : 1600;
  visited = true;
  const arena = gates.find(g => g.sprite.name === 'arena').light;
  const journey = gates.find(g => g.sprite.name === 'journey').light;
  const journeyX = journey.x;
  const veil = scene.add.rectangle(0, 0, 1, 1, 0xffedbc).setOrigin(0).setDepth(18000).setName('veil');
  const ring = scene.add.circle(0, 0, 1).setDepth(19000).setName('ripple');
  const spores = Array.from({ length: 18 }, (_, i) =>
    scene.add.image(0, 0, 'gold').setDepth(12000).setName('spore-' + i));
  // Sheet 3 front idle, coordinates relative to the foot at (32,62).
  const lids = scene.add.graphics().setName('blink').setVisible(false);
  const art = scene.game.fieldAssets.art;
  for (const [x, y] of art?.lids || [[-6, -36], [5, -38]]) {
    lids.fillStyle(0xe79a5b).fillRect(x, y, 6, 5);
    lids.fillStyle(0x49271e).fillRect(x + 1, y + 3, 4, 1)
      .fillRect(x, y + 2, 1, 1).fillRect(x + 5, y + 2, 1, 1);
  }

  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => media.matches || document.documentElement.classList.contains('reduced-motion');
  let clock = 0;
  let arrival = 0;
  let ripple = Infinity;
  let rustle = Infinity;
  let leaving = 0;
  let finish;
  function interrupt() { arrival = duration; }
  function complete(proceed = true) {
    finish?.(proceed);
    finish = undefined;
  }
  function depart() {
    if (reduced() || document.hidden || !scene.sys.isActive()) return;
    leaving = 0;
    return new Promise(resolve => { finish = resolve; });
  }
  function update(delta, still, idleTime, moving) {
    if (still) {
      interrupt();
      ripple = rustle = Infinity;
      complete();
      clock = 0;
    } else {
      clock += delta;
      arrival = Math.min(duration, arrival + delta);
      ripple += delta;
      rustle += delta;
    }
    const t = arrival / duration;
    const pulse = wave((t - 0.6) / 0.4);
    const exit = finish ? Math.min(1, (leaving += delta) / 250) : 0;
    veil.setAlpha(Math.max(exit, 0.55 * Math.max(0, 1 - 3 * t)));
    player.setAlpha(Math.min(1, 4 * t));
    player.scaleY = player.scaleX * (1 - 0.04 * wave((t - 0.32) / 0.25));
    const blink = !still && player.frame.name === 0 && idleTime % 3600 >= 260 && idleTime % 3600 < 395;
    const ratio = art ? player.frame.height / 64 : 1;
    lids.setVisible(blink).setPosition(player.x, player.y).setScale(player.scaleX * ratio, player.scaleY * ratio)
      .setDepth(player.depth + 0.01).setAlpha(player.alpha);
    ring.setVisible(ripple < 300);
    if (ring.visible) ring.setScale(1 + ripple / 150).setAlpha(1 - ripple / 300);
    const breath = Math.sin(clock / 650);
    arena.setAlpha(0.88 + 0.1 * breath).setDisplaySize(164 + 12 * breath + 65 * pulse + 450 * exit,
      250 + 10 * breath + 48 * pulse + 340 * exit);
    journey.setAlpha(0.88 - 0.1 * breath);
    const shake = rustle < 480 ? Math.sin(rustle / 29) * (1 - rustle / 480) : 0;
    journey.x = journeyX + 9 * shake;
    sprouts.forEach((leaf, i) => {
      leaf.rotation = still ? 0 : 0.045 * Math.sin(clock / 760 + i) + (i === 0 ? shake * 0.25 : 0);
    });
    spores.forEach((dot, i) => {
      const gather = i < 8;
      const u = gather ? Math.min(1, t / 0.68) : (clock / 4200 + i * 0.382) % 1;
      const angle = i * 2.4 + u;
      const radius = 155 * (1 - u) + 42;
      dot.setPosition(gather ? player.x + Math.cos(angle) * radius : 430 + (i * 347) % 920 + 19 * Math.sin(angle),
        gather ? player.y - 75 + Math.sin(angle) * radius * 0.65 : 350 + (i * 149) % 490 - 145 * u)
        .setDisplaySize(gather ? 15 : 10, gather ? 15 : 10)
        .setAlpha(u === 1 ? 0 : wave(u) * (gather ? 1 : 0.76));
    });
    scene.game.yard?.animate(delta, still || moving || t < 1 || !!finish || ripple < 300 || rustle < 480);
    if (exit === 1) complete();
  }
  return {
    update, reduced, interrupt, depart, complete,
    layout(view) {
      ripple = Infinity;
      this.positionVeil(view);
    },
    positionVeil({ origin, zoom }) {
      veil.setPosition(-origin.x / zoom, -origin.y / zoom)
        .setDisplaySize(scene.scale.width / zoom, scene.scale.height / zoom);
    },
    journey() { interrupt(); rustle = 0; },
    tap(p) {
      interrupt();
      ripple = 0;
      ring.setPosition(p.x, scene.view.worldY(p.y)).setRadius(7 / scene.view.zoom).setStrokeStyle(2 / scene.view.zoom, 0xfff4ba);
    }
  };
}
