import { blocksHero, grid, placementGeometry, withHomeBase } from '../../../../app/shared/home-base/index.js';

export const plot = {
  x: grid.x + grid.cols * grid.w / 2, y: grid.y + grid.rows * grid.h / 2,
  width: grid.cols * grid.w, height: grid.rows * grid.h
};

// Pilot silhouettes only. Anchor by the south edge, just like the collision.
function silhouette(scene, placement, preview) {
  const shape = scene.add.graphics().setName((preview ? 'preview-' : '') + placement.objectId);
  const house = placement.objectId === 'mushroom_house';
  const w = house ? 284 : 48;
  const h = house ? 154 : 94;
  shape.fillStyle(0x182b1e, 0.4).fillEllipse(0, -6, w * 1.15, 24);
  shape.fillStyle(0x643a20).fillRoundedRect(-w / 2, -h, w, h, 14);
  shape.fillStyle(0xffdb73).fillRoundedRect(-w / 2 + 6, -h + 8, w - 12, h - 24, 10);
  if (house) shape.fillStyle(0x68351f).fillRoundedRect(-36, -78, 72, 82, 16);
  shape.fillStyle(0xb64925).fillEllipse(0, -h, house ? w * 1.25 : 96, house ? h * 0.66 : 36);
  return shape.setAlpha(preview ? 0.64 : 1);
}

export function estateLayer(scene, map, walk) {
  const terrain = { ...map };
  let saved = [];
  let ghost;
  function position({ shape, anchor, preview }) {
    const y = scene.view.worldY(anchor.y);
    // A blocked preview must not hide the object or hero explaining the refusal.
    shape.setPosition(anchor.x, y).setDepth(preview ? 1 : y);
  }
  function draw(placement, preview) {
    const item = { preview, shape: silhouette(scene, placement, preview), anchor: placementGeometry(placement).anchor };
    position(item);
    return item;
  }
  return {
    layout() {
      saved.forEach(position);
      if (ghost) position(ghost);
      const { project } = scene.view;
      const start = project(grid);
      const end = project({ x: grid.x + plot.width, y: grid.y + plot.height });
      return { left: start.x + 'px', top: start.y + 'px', width: end.x - start.x + 'px', height: end.y - start.y + 'px' };
    },
    apply(placements) {
      scene.game.events.emit('field-covered');
      map.collision = withHomeBase(terrain, placements).collision;
      if (blocksHero(placements, walk.foot)) Object.assign(walk.foot, map.spawn);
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
