const directions = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1]
};

export function bindInput(scene, walk) {
  const canvas = scene.game.canvas;
  const field = canvas.closest('.field-window');
  const events = scene.game.events;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const keys = new Set();
  let pointer;
  let lastGate;
  const ripple = scene.add.circle(0, 0, 1).setDepth(1900).setVisible(false);
  function point(event) {
    return scene.view.fromClient(event, canvas.getBoundingClientRect());
  }
  function aim(event, down) {
    const p = point(event);
    const gate = document.elementFromPoint(event.clientX, event.clientY)?.closest('.field-gate')?.dataset.gate;
    if (down) {
      scene.tweens.killTweensOf(ripple);
      ripple.setPosition(p.x, p.y).setRadius(7 / scene.view.zoom).setStrokeStyle(2 / scene.view.zoom, 0xfff4ba)
        .setScale(1).setAlpha(1).setVisible(true);
      scene.tweens.add({ targets: ripple, scale: 2.5, alpha: 0, duration: 200 });
    }
    if (gate) {
      if (down || gate !== lastGate) events.emit('field-target', { gate, requestId: walk.nextId });
    } else {
      walk.move(p);
    }
    lastGate = gate;
  }
  field.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    keys.clear();
    pointer = event.pointerId;
    field.setPointerCapture(pointer);
    aim(event, true);
  }, options);
  field.addEventListener('pointermove', event => {
    if (pointer === event.pointerId) aim(event, false);
  }, options);
  field.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null;
  }, options);
  function key(event) {
    if (!directions[event.code]) return;
    if (event.type === 'keydown') {
      if (event.altKey || event.metaKey || event.ctrlKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      if (event.repeat) return;
      pointer = null;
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
  events.on('field-target', walk.targetGate);
  return () => {
    controller.abort();
    events.off('field-target', walk.targetGate);
    walk.cancel('dispose');
  };
}
