// Loaded only by the local home-field-test fixture. ART-P visible bounds
// (alpha > 16), ART-Q2 full cells and eyelids in 64-unit coordinates.
import { yardRhythm } from './rhythm.js';

export const lids = [[-9.5, -36.5], [1, -38]];
const props = {
  mushroom_house: [15, 52, 482, 444, 100],
  mushroom_lantern: [36, 23, 184, 226, 56]
};

export function prepare(objects, atlas) {
  const sheet = atlas.textures[0];
  sheet.image = '../../__estate__/C.png';
  sheet.frames.forEach(({ frame }, i) => Object.assign(frame, { x: i % 8 * 128, y: Math.floor(i / 8) * 128, w: 128, h: 128 }));
  // A second clump on the existing blocked branch, away from the return lane.
  objects.push({ id: 'yard-amber', assetId: 'mushroom_cluster_small_amber', x: 1320, y: 856 });
}

export function preload(scene) {
  for (const id of Object.keys(props)) {
    scene.game.fieldAssets.critical.add(id);
    scene.load.image(id, '/__estate__/' + id + '.png');
  }
}

export function prop(scene, { objectId }, preview) {
  const house = objectId === 'mushroom_house';
  const [left, top, w, h, height] = props[objectId];
  const shape = scene.add.container().setName((preview ? 'preview-' : '') + objectId);
  const texture = scene.textures.get(objectId);
  if (!texture.has('visible')) texture.add('visible', 0, left, top, w, h);
  const sprite = scene.add.image(0, 0, objectId, 'visible').setOrigin(0.5, 1);
  const shadow = scene.add.ellipse(0, -h * 0.025, w * 0.9, h * 0.14, 0x182b1e, 0.35);
  const glow = scene.add.image(house ? -w * 0.19 : 0, house ? -h * 0.42 : -h * 0.51, 'gold')
    .setDisplaySize(w * 0.21, w * 0.21).setAlpha(house ? 0.56 : 0.26);
  if (!house) shape.add(scene.add.image(0, 0, 'gold').setDisplaySize(w * 1.65, h * 0.46).setAlpha(0.31));
  shape.add([shadow, sprite, glow]).setSize(w, h).setAlpha(preview ? 0.64 : 1);
  return {
    shape, glow,
    resize(zoom) {
      shape.setScale(height / h / (scene.game.editing ? 0.54 : Math.min(zoom, 0.54)));
    },
    contains(x, y) {
      const px = (x - shape.x) / shape.scaleX + w / 2;
      const py = (y - shape.y) / shape.scaleY + h;
      return px >= 0 && py >= 0 && px < w && py < h &&
        scene.textures.getPixelAlpha(Math.floor(px), Math.floor(py), objectId, 'visible') > 16;
    }
  };
}

export function details(scene, items) {
  const rhythm = yardRhythm();
  // Visual-only stress study, never a placement, wall or inventory item.
  const study = window.estateDensity === 'dense'
    ? [prop(scene, { objectId: 'mushroom_lantern' }, false)] : [];
  const all = () => study.length ? [...items(), ...study] : items();
  const firefly = scene.add.image(0, 0, 'gold').setName('firefly').setTint(0xe4ff82).setDepth(11000);
  const shell = scene.game.canvas.closest('.field-shell');
  const player = scene.children.getByName('player');
  function clear() {
    firefly.setVisible(false);
    for (const item of all()) if (item.shape.name === 'mushroom_lantern') item.glow.setAlpha(0.26);
  }
  function reset() {
    rhythm.reset();
    clear();
  }
  reset();
  return {
    reset,
    animate(delta, blocked) {
      clear();
      const { view, game } = scene;
      for (const copy of study) {
        const y = view.worldY(496);
        copy.resize(view.zoom);
        copy.shape.setPosition(1530, y).setDepth(y).setVisible(!game.editing);
      }
      if (blocked || game.editing || game.covered || document.hidden || shell.querySelector('.field-hint')) {
        rhythm.reset();
        return;
      }
      const { origin, zoom, area } = view;
      const hero = view.bounds(player.getBounds());
      const points = new Map();
      function add(id, x, y, margin, glow) {
        const sx = origin.x + x * zoom;
        const sy = origin.y + y * zoom;
        if (sx < area.x + margin || sx > area.x + area.width - margin ||
            sy < area.y + margin || sy > area.y + area.height - margin) return;
        if (sx > hero.x - 12 && sx < hero.x + hero.width + 12 && sy > hero.y - 12 && sy < hero.y + hero.height + 12) return;
        points.set(id, { x, y, glow });
      }
      add('firefly', 1460, view.worldY(788), 16);
      for (const { shape, glow } of all()) {
        if (shape.name === 'mushroom_lantern') add(study.some(copy => copy.shape === shape) ? 'extra' : 'lamp', shape.x,
          shape.y + glow.y * shape.scaleY, 12, glow);
      }
      const active = rhythm.update(delta, [...points.keys()]);
      if (!active) return;
      const { id, progress } = active;
      const { x, y, glow } = points.get(id);
      const wave = Math.sin(progress * Math.PI);
      if (glow) return glow.setAlpha(0.26 + 0.09 * wave);
      firefly.setDisplaySize(6 / zoom, 6 / zoom).setVisible(true).setAlpha(wave * 0.82)
        .setPosition(x + (progress - 0.5) * 12 / zoom, y - 4 * wave / zoom);
    }
  };
}
