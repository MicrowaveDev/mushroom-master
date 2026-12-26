// Loaded only by the local home-field-test fixture. ART-P visible bounds
// (alpha > 16), ART-Q2 full cells and eyelids in 64-unit coordinates.
import { grid } from '../../../../app/shared/home-base/index.js';
import { grass } from './grass.js';
import { yardRhythm } from './rhythm.js';

export const lids = [[-9.5, -36.5], [1, -38]];
const props = {
  velvet_spore_mat: [23, 84, 210, 93, 0, 136],
  oyster_bench: [36, 64, 189, 128, 47 * 128 / 189, 123],
  mushroom_house: [15, 52, 482, 444, 100, 276],
  mushroom_lantern: [36, 23, 184, 226, 56, 107]
};

export function prepare(atlas) {
  const sheet = atlas.textures[0];
  sheet.image = '../../__estate__/C.png';
  sheet.frames.forEach(({ frame }, i) => Object.assign(frame, { x: i % 8 * 128, y: Math.floor(i / 8) * 128, w: 128, h: 128 }));
}

export const icon = id => '/__estate__/' + id + '.png';

export function preload(scene) {
  if (window.estateFiles?.includes('d.png')) {
    scene.game.fieldAssets.grass = grass;
    scene.game.fieldAssets.critical.add(grass.key);
    scene.load.image(grass.key, icon('d'));
  }
  const trees = window.estateForest
    ? ['spruce_01', 'spruce_02', 'birch_01', 'birch_02', 'willow_01', 'willow_02'] : [];
  for (const id of [...Object.keys(props), ...trees]) {
    if (id === 'velvet_spore_mat' && !window.estateMoss) continue;
    if (id === 'oyster_bench' && !window.estateShop) continue;
    scene.game.fieldAssets.critical.add(id);
    scene.load.image(id, icon(id));
  }
}

export function prop(scene, { objectId, row }, preview) {
  const moss = objectId === 'velvet_spore_mat';
  const bench = objectId === 'oyster_bench';
  const house = objectId === 'mushroom_house';
  const [left, top, w, h, minHeight, width] = props[objectId];
  const shape = scene.add.container().setName((preview ? 'preview-' : '') + objectId);
  const texture = scene.textures.get(objectId);
  if (!texture.has('visible')) texture.add('visible', 0, left, top, w, h);
  // Keep even the faint alpha beyond the measured bounds of both small cutouts.
  const sprite = bench || moss
    ? scene.add.image(0, 0, objectId, '__BASE').setOrigin((left + w / 2) / 256, (top + h) / 256)
    : scene.add.image(0, 0, objectId, 'visible').setOrigin(0.5, 1);
  if (moss) {
    // Ground cover sits under the hero and their shadow, with no light or raised base.
    shape.add(sprite).setScale(width / w).setSize(w, h).setAlpha(preview ? 0.64 : 1);
    return { shape, ground: true };
  }
  const shadow = scene.add.ellipse(0, -h * 0.025, w * 0.9, h * 0.14, 0x182b1e, 0.35);
  const glow = !bench && scene.add.image(house ? -w * 0.19 : 0, house ? -h * 0.42 : -h * 0.51, 'gold')
    .setDisplaySize(w * 0.21, w * 0.21).setAlpha(house ? 0.56 : 0.26);
  if (glow && !house) shape.add(scene.add.image(0, 0, 'gold').setDisplaySize(w * 1.65, h * 0.46).setAlpha(0.31));
  shape.add(glow ? [shadow, sprite, glow] : [shadow, sprite]).setSize(w, h).setAlpha(preview ? 0.64 : 1);
  return {
    shape, glow,
    resize(zoom) {
      // Fit the study silhouettes into square cells, retaining their mobile
      // readability floors while walking. Rear benches clear the next lamp.
      const scale = Math.max(width / w, scene.game.editing ? 0 : minHeight / (h * zoom));
      if (bench) {
        const rear = grid.y + (row + 1) * grid.h;
        const pitch = scene.view.worldY(rear + grid.h) - scene.view.worldY(rear);
        const [, , lw, lh, min, lampWidth] = props.mushroom_lantern;
        const lampHeight = Math.max(lh * lampWidth / lw, scene.game.editing ? 0 : min / zoom);
        sprite.y = Math.min(0, pitch - lampHeight - 3 / zoom) / scale;
        shadow.y = sprite.y - h * 0.025;
      }
      shape.setScale(scale);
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
        const y = view.worldY(544);
        copy.resize(view.zoom);
        copy.shape.setPosition(1544, y).setDepth(y).setVisible(!game.editing);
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
