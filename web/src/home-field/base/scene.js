import { blocksHero, grid, placementGeometry, withHomeBase } from '../../../../app/shared/home-base/index.js';

export const plot = {
  x: grid.x + grid.cols * grid.w / 2, y: grid.y + grid.rows * grid.h / 2,
  width: grid.cols * grid.w, height: grid.rows * grid.h
};

// Pilot silhouettes only. Anchor by the south edge, just like the collision.
function silhouette(scene, placement, preview) {
  const shape = scene.add.graphics().setName((preview ? 'preview-' : '') + placement.objectId);
  const house = placement.objectId === 'mushroom_house';
  const w = house ? 220 : 48;
  const h = house ? 154 : 94;
  shape.fillStyle(0x182b1e, 0.4).fillEllipse(0, -6, w * 1.15, 24);
  shape.fillStyle(0x643a20).fillRoundedRect(-w / 2, -h, w, h, 14);
  shape.fillStyle(0xffdb73).fillRoundedRect(-w / 2 + 6, -h + 8, w - 12, h - 24, 10);
  if (house) shape.fillStyle(0x68351f).fillRoundedRect(-36, -78, 72, 82, 16);
  shape.fillStyle(0xb64925).fillEllipse(0, -h, house ? w * 1.25 : 96, house ? h * 0.66 : 36);
  return shape.setAlpha(preview ? 0.64 : 1);
}

export function estateLayer(scene, map, walk) {
  // Static pools on the worn trail. Use the same projection as the ground,
  // even where the camera stretches the band below the hero.
  const trail = scene.add.container().setName('lantern-trail').setVisible(false);
  const pools = map.roots ? [[1180, 756]] : scene.game.fieldAssets.landscape?.guide(map) ??
    [1120, 1200, 1296, 1410, 1530, 1660, 1794].map(x => [x, 754]);
  for (const [x] of pools) {
    trail.add(scene.add.image(x, 0, 'gold').setDisplaySize(132, 62).setAlpha(0.32));
    trail.add(scene.add.image(x, 0, 'gold').setDisplaySize(16, 12).setAlpha(0.85));
  }
  const terrain = { ...map };
  let saved = [];
  let ghost;
  const { art } = scene.game.fieldAssets;
  const details = art?.details(scene, () => saved);
  if (details) scene.game.events.on('field-covered', details.reset);
  function position({ shape, anchor, preview, resize, ground }) {
    resize?.(scene.view.zoom);
    const y = scene.view.worldY(anchor.y);
    // A blocked preview must not hide the object or hero explaining the refusal.
    shape.setPosition(anchor.x, y).setDepth(preview ? 1 : ground ? 0 : y);
  }
  function draw(placement, preview) {
    const visual = art?.prop(scene, placement, preview) || { shape: silhouette(scene, placement, preview) };
    const item = { preview, ...visual, anchor: placementGeometry(placement).anchor };
    position(item);
    return item;
  }
  return {
    guide(visible) { trail.setVisible(visible); },
    reset() { details?.reset(); },
    animate(delta, blocked) { details?.animate(delta, blocked); },
    journalCue() {
      const house = saved.find(item => item.shape.name === 'mushroom_house');
      if (!house || Math.hypot(walk.foot.x - house.anchor.x, walk.foot.y - house.anchor.y) > 4 * grid.w) return;
      const { shape } = house;
      const { x, y } = scene.view.project(house.anchor);
      const top = y - (shape.displayHeight || 180) * scene.view.zoom;
      const area = scene.view.area;
      if (x > area.x + 18 && x < area.x + area.width - 18 && top > area.y && top < area.y + area.height - 44) {
        return { x, y: Math.max(area.y + 20, top) };
      }
    },
    houseAt(point) {
      const house = saved.find(item => item.shape.name === 'mushroom_house');
      if (!house) return false;
      const y = scene.view.worldY(point.y);
      const player = scene.children.getByName('player');
      if (player.depth >= house.shape.depth && player.getBounds().contains(point.x, y)) {
        // Full C frames include transparent margins through which the window is visible.
        const px = Math.floor((point.x - player.x) / player.scaleX + player.displayOriginX);
        const py = Math.floor((y - player.y) / player.scaleY + player.displayOriginY);
        if (scene.textures.getPixelAlpha(player.flipX ? player.width - 1 - px : px,
          player.flipY ? player.height - 1 - py : py, player.texture.key, player.frame.name) > 16) return false;
      }
      if (house.contains) return house.contains(point.x, y);
      return Math.abs(point.x - house.anchor.x) <= 110 && y >= house.shape.y - 154 && y <= house.shape.y;
    },
    layout() {
      trail.list.forEach((dot, i) => { dot.y = scene.view.worldY(pools[Math.floor(i / 2)][1]); });
      details?.reset();
      saved.forEach(position);
      if (ghost) position(ghost);
      return this.bounds();
    },
    bounds() {
      const { project } = scene.view;
      const start = project(grid);
      const end = project({ x: grid.x + plot.width, y: grid.y + plot.height });
      return { left: start.x + 'px', top: start.y + 'px', width: end.x - start.x + 'px', height: end.y - start.y + 'px' };
    },
    apply(placements) {
      scene.game.events.emit('field-covered');
      map.collision = withHomeBase(terrain, placements).collision;
      if (blocksHero(placements, walk.foot)) {
        walk.cancel('blocked');
        Object.assign(walk.foot, map.spawn);
      }
      saved.forEach(item => item.shape.destroy());
      saved = placements.map(p => draw(p, false));
    },
    preview(placement) {
      ghost?.shape.destroy();
      ghost = placement && draw(placement, true);
      for (const { shape } of saved) shape.setAlpha(shape.name === placement?.objectId ? 0.35 : 1);
    }
  };
}
