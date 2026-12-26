import { expect } from '@playwright/test';
import { firstHit } from '../../web/src/home-field/navigation/routes.js';

// Sample the actual Phaser matrix, DOM and ground after ResizeObserver has
// laid out the scene. The full 128px hero frames include transparent margins.
async function geometry(stage) {
  return stage.evaluate(async el => {
    const scene = el.fieldGame.scene.scenes[0];
    await new Promise(resolve => scene.game.events.once('postrender', resolve));
    const { view, children, cameras, game, walk } = scene;
    const frame = name => view.bounds(children.getByName(name).getBounds());
    const camera = cameras.main;
    const errors = ['arena', 'journey'].map(name => {
      const sprite = children.getByName(name);
      const p = camera.matrix.transformPoint(sprite.x - camera.scrollX, sprite.y - camera.scrollY);
      const b = document.querySelector('[data-testid=gate-' + name + ']').getBoundingClientRect();
      return Math.hypot(p.x - b.x - b.width / 2, p.y - b.y - b.height / 2);
    });
    const shade = frame('clearing');
    const texture = children.getByName('clearing').texture;
    const warmth = children.getByName('lantern-trail').list.filter((_, i) => i % 2).map(dot => {
      const p = view.bounds({ x: dot.x, y: dot.y });
      const [r, g] = texture.getContext().getImageData((p.x - shade.x) * texture.width / shade.width,
        (p.y - shade.y) * texture.height / shade.height, 1, 1).data;
      return r - g;
    });
    const { collision, spawn, walkBounds } = game.fieldAssets.map;
    const b = document.querySelector('[data-testid=field-ring]').getBoundingClientRect();
    const ring = view.invert({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    return { player: frame('player'), errors, warmth, ring, spawn, foot: walk.foot, collision, walkBounds };
  });
}

export async function checkLayout(page, shot, name) {
  const ui = id => page.getByTestId(id);
  const stage = ui('home-field-stage');
  await expect.poll(() => stage.evaluate(el => el.querySelector('canvas').width)).toBe(page.viewportSize().width);
  const { player, errors, warmth, ring, spawn, foot, collision, walkBounds } = await geometry(stage);
  console.log(name, {
    heroPx: Math.round(player.height * 56 / 64), maxGateError: Math.max(...errors),
    minTrailRedMinusGreen: Math.min(...warmth)
  });
  await shot(name);
  expect(foot).toEqual(spawn);
  expect(player.height * 56 / 64).toBeGreaterThanOrEqual(40);
  expect(Math.max(...errors)).toBeLessThan(.1);
  expect(Math.min(...warmth), name + ' lantern path ' + warmth).toBeGreaterThan(0);
  expect(firstHit({ collision }, spawn, ring)).toBeGreaterThan(1);
  expect(ring.x).toBeLessThanOrEqual(walkBounds.x + walkBounds.w);
  const boxes = { hero: { x: player.x + player.width * .17, y: player.y + player.height * .09,
    width: player.width * .66, height: player.height * .89 } };
  for (const id of ['field-menu', 'field-notifications', 'field-squad', 'field-wallet', 'base-open',
    'field-action', 'field-ring', 'field-hint', 'gate-journey', 'gate-arena']) {
    const target = ui(id);
    await expect(target).toBeInViewport({ ratio: .9999 });
    const box = boxes[id] = await target.boundingBox();
    if (['field-ring', 'field-hint'].includes(id)) {
      await expect(target).toHaveCSS('pointer-events', 'none');
    } else {
      expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(44);
      expect(await target.evaluate(el => {
        const b = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      }), id).toBe(true);
    }
    if (!id.startsWith('gate-')) continue;
    const board = target.locator('.forest-board');
    await expect(board).toBeInViewport({ ratio: .9999 });
    const b = await board.boundingBox();
    expect(b.y).toBeLessThan(box.y);
    expect(b.width).toBeGreaterThan(box.width * .59);
    expect(await board.evaluate(el => {
      const b = el.getBoundingClientRect();
      return [b.x + 4, b.right - 4].every(x => el.contains(document.elementFromPoint(x, b.y + b.height / 2)));
    }), id + ' sign edges').toBe(true);
    boxes[id] = { x: Math.min(b.x, box.x), y: b.y,
      width: Math.max(b.width, box.width), height: box.y + box.height - b.y };
  }
  expect(boxes['gate-journey'].y).toBeLessThan(boxes['gate-arena'].y);
  const entries = Object.entries(boxes);
  for (const [i, [a, u]] of entries.entries()) {
    for (const [b, v] of entries.slice(i + 1)) {
      expect(u.x + u.width <= v.x + .1 || v.x + v.width <= u.x + .1 ||
        u.y + u.height <= v.y + .1 || v.y + v.height <= u.y + .1, JSON.stringify({ name, a, b, u, v })).toBe(true);
    }
  }
}

export async function tapBoard(target, right) {
  const board = target.locator('.forest-board');
  const box = await board.boundingBox();
  await board.tap({ position: { x: right ? box.width - 4 : 4, y: box.height / 2 } });
}

export async function tapGround(page, stage, x, y) {
  const p = await stage.evaluate((el, point) => el.fieldGame.scene.scenes[0].view.project(point), { x, y });
  expect(await stage.evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el.fieldGame.canvas, p)).toBe(true);
  await page.touchscreen.tap(p.x, p.y);
  await expect.poll(() => stage.evaluate((el, dest) => {
    const foot = el.fieldGame.scene.scenes[0].walk.foot;
    return Math.hypot(foot.x - dest.x, foot.y - dest.y);
  }, { x, y })).toBeLessThan(4);
}
