import { shoreTarget } from '../rootsArtWater.js';

const directions = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1]
};

export function bindInput(scene, walk, effects) {
  const canvas = scene.game.canvas;
  const field = canvas.closest('.field-window');
  const events = scene.game.events;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const keys = new Set();
  let pointer;
  let lastGate;
  let press;
  // Drop held keys and captured drags as well as an unfinished gate route.
  function stopForControls() {
    keys.clear();
    pointer = null;
    walk.cancel('controls');
  }
  const hud = field.parentElement.querySelector('.field-hud');
  for (const type of ['pointerdown', 'focusin', 'click']) {
    hud.addEventListener(type, stopForControls, options);
  }
  function point(event) {
    if (scene.press?.event === event) return scene.press.point;
    return scene.view.fromClient(event, canvas.getBoundingClientRect());
  }
  function aim(event, down) {
    const p = point(event);
    const hit = down && scene.press?.event === event ? event.target
      : document.elementFromPoint(event.clientX, event.clientY);
    if (hit?.closest('.field-hud, dialog')) return stopForControls();
    const gate = hit?.closest('.field-gate')?.dataset.gate;
    if (down) effects.tap(p);
    if (gate && (down || !scene.game.fieldAssets.roots)) {
      if (down || gate !== lastGate) events.emit('field-target', { gate, requestId: walk.nextId, pressed: down });
    } else {
      walk.ground(shoreTarget(scene.game.fieldAssets, scene.view, p) ?? p);
    }
    lastGate = gate;
  }
  field.addEventListener('pointerdown', event => {
    if (scene.game.covered || scene.game.editing || !event.isPrimary || event.button !== 0) return;
    field.focus({ preventScroll: true });
    if (!event.target.closest('.field-gate') && scene.game.yard?.houseAt(point(event))) {
      stopForControls();
      events.emit('field-house');
      return;
    }
    keys.clear();
    press = scene.game.fieldAssets.roots ? { x: event.clientX, y: event.clientY } : null;
    pointer = event.pointerId;
    field.setPointerCapture(pointer);
    aim(event, true);
    scene.press = null;
  }, options);
  field.addEventListener('pointermove', event => {
    if (pointer !== event.pointerId) return;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) return;
    press = null;
    aim(event, false);
  }, options);
  field.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null;
  }, options);
  function key(event) {
    if (scene.game.covered || scene.game.editing || !directions[event.code]) return;
    if (event.type === 'keydown') {
      if (event.altKey || event.metaKey || event.ctrlKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      if (event.repeat) return;
      pointer = null;
      effects.interrupt();
      keys.add(event.code);
    } else if (!keys.delete(event.code)) return;
    let x = 0;
    let y = 0;
    for (const code of keys) {
      x += directions[code][0];
      y += directions[code][1];
    }
    walk.steer(Math.sign(x), Math.sign(y));
  }
  window.addEventListener('keydown', key, options);
  window.addEventListener('keyup', key, options);
  window.addEventListener('blur', () => {
    pointer = null;
    keys.clear();
    walk.steer(0, 0);
  }, options);
  const target = intent => { if (!scene.game.covered && !scene.game.editing) walk.targetGate(intent); };
  events.on('field-target', target);
  events.on('field-covered', stopForControls);
  return () => {
    controller.abort();
    events.off('field-target', target);
    events.off('field-covered', stopForControls);
    walk.cancel('dispose');
  };
}
