// The button is drawn above its world anchor. Stop alongside it so the hero
// does not disappear behind the cap. A blocked or replaced walk never blooms.
const mushroom = { x: 1080, y: 760 };

export function rootsContact(scene, walk) {
  const { game } = scene;
  let active;
  function settle(reached) {
    active?.resolve(reached);
    active = null;
  }
  function interrupted({ requestId }) {
    if (active?.id === requestId) settle(false);
  }
  function cancel() {
    if (active) {
      walk.cancel('leave-mushroom');
      settle(false);
    }
  }
  game.events.on('field-cancel', interrupted);
  return {
    point() {
      const view = scene.view;
      if (!view) return null;
      const { x, y } = view.project(mushroom);
      const area = view.area;
      if (x < area.x + 22 || x > area.x + area.width - 22 ||
          y < area.y + 44 || y > area.y + area.height - 16) return null;
      return { x, scale: view.scale, y: y - 16 * (view.scale ?? 1), below: y + 60 < area.y + area.height };
    },
    wake() {
      if (game.covered || game.editing || globalThis.document?.hidden || active) return Promise.resolve(false);
      return new Promise(resolve => {
        const id = walk.nextId;
        const gap = Math.min(130, 44 * (scene.view?.scale ?? 1) / (scene.view?.zoom || 1));
        const approach = { x: mushroom.x - gap, y: mushroom.y };
        active = { id, resolve, approach };
        walk.move(approach, null, id);
      });
    },
    update() {
      if (!active || walk.target) return;
      const { x, y } = walk.foot;
      const { approach } = active;
      settle(Math.hypot(x - approach.x, y - approach.y) < 1);
    },
    cancel,
    dispose() {
      cancel();
      game.events.off('field-cancel', interrupted);
    }
  };
}
