import './field.css';
import { radius } from '../../../app/shared/home-field/geometry.js';
import { createWalk } from './navigation/walk.js';
import { bindInput } from './navigation/input.js';
import Phaser from 'phaser';
import map from '../../../app/shared/home-field/home-field-map.json';
import registry from '../../../app/shared/home-field/home-field-assets.json';
import { fieldCamera } from './camera.js';

const terrain = map.layers.find(layer => layer.id === 'terrain').tiles;
const objects = map.layers.find(layer => layer.id === 'objects').objects;
const marker = 'mushroom_cap_red_spotted';
// Trim transparent padding for hit testing. Map gate coordinates are visual
// centers, distinct from the movement triggers (owned by navigation).
const frames = {
  arena: [56, 120, 400, 328],
  journey: [64, 150, 384, 314],
  player: [60, 50, 136, 150]
};

// Static light layers work in both Canvas and WebGL. Keep the approved
// textures untouched, including the matte inside the two portal openings.
function light(scene, key, stops) {
  const texture = scene.textures.createCanvas(key, 256, 256);
  const ctx = texture.getContext();
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  texture.refresh();
}

class Meadow extends Phaser.Scene {
  preload() {
    const ids = new Set([...terrain, ...objects].map(item => item.assetId));
    ids.add(marker);
    for (const asset of registry.assets) {
      if (ids.has(asset.id) && asset.status === 'approved') {
        this.load.image(asset.id, asset.publicPath);
      }
    }
  }

  create() {
    // One world pixel of bleed prevents hairline seams at fractional zoom.
    const cell = map.world.tileSize + 1;
    for (const tile of terrain) {
      this.add.image(tile.x, tile.y, tile.assetId).setOrigin(0).setDisplaySize(cell, cell);
    }
    light(this, 'sun', [[0, '#cedb65a8'], [1, '#c3d66000']]);
    light(this, 'gold', [[0, '#ffffdc'], [0.54, '#fff5ad'], [0.74, '#ffbb4ca0'], [1, '#ffae2800']]);
    light(this, 'mist', [[0, '#bfced5'], [0.6, '#8093af'], [1, '#8694c000']]);
    this.add.image(900, 510, 'sun').setDisplaySize(1560, 1100);
    this.add.image(735, 675, 'sun').setDisplaySize(690, 445).setAlpha(0.56);
    this.add.image(1200, 485, 'gold').setDisplaySize(540, 235).setAlpha(0.28);

    const gates = [];
    for (const obj of objects) {
      if (!obj.hotspotId) {
        const size = obj.id.startsWith('bush') ? 330 : obj.assetId === marker ? 118 : 184;
        this.add.image(obj.x, obj.y, obj.assetId).setOrigin(0.5, obj.y > 800 ? 0.68 : 0.5)
          .setDisplaySize(size, size).setDepth(obj.y);
        continue;
      }
      const { id, assetId, x, y } = obj;
      this.textures.get(assetId).add(id, 0, ...frames[id]);
      this.add.ellipse(x, y + 124, 312, 54, 0x243524, 0.24).setDepth(y);
      const sprite = this.add.image(x, y, assetId, id).setName(id).setScale(0.86).setDepth(y + 140);
      if (id === 'arena') {
        this.add.image(x, y + 14, 'gold').setDisplaySize(164, 250).setDepth(y + 141);
      } else {
        this.add.image(x, y - 18, 'mist').setDisplaySize(66, 116).setDepth(y + 141);
      }
      gates.push({ sprite, labelKey: map.hotspots.find(h => h.id === obj.hotspotId).labelKey });
    }

    this.textures.get(marker).add('player', 0, ...frames.player);
    const { x, y } = map.spawn;
    const halo = this.add.image(x, y - 46, 'gold').setAlpha(0.45).setDepth(y - 2);
    const shadow = this.add.ellipse(x, y, 112, 26, 0x213521, 0.36).setDepth(y - 1);
    const player = this.add.image(x, y, marker, 'player').setName('player').setOrigin(0.5, 1).setDepth(y);
    const debug = new URLSearchParams(location.search).has('fieldDebug') && this.add.graphics().setDepth(2000);
    const walk = this.walk = createWalk(map, this.game.hero, (name, payload) => this.game.events.emit(name, payload));
    this.game.unbindInput = bindInput(this, walk);
    const field = this.game.canvas.closest('.field-window');
    const paint = () => {
      const { x, y } = walk.foot;
      const scale = player.scale;
      player.setPosition(x, y).setDepth(y);
      halo.setPosition(x, y - 50 * scale).setScale(scale).setDepth(y - 2);
      shadow.setPosition(x, y - 7 * scale).setScale(scale).setDepth(y - 1);
      field.classList.toggle('field-near', y < 750 || Boolean(debug && (x !== map.spawn.x || y !== map.spawn.y)));
      if (!debug) return;
      const line = 1.5 / this.view.zoom;
      debug.clear().lineStyle(line, 0xffffff);
      for (const sprite of [player, ...gates.map(g => g.sprite)]) debug.strokeRectShape(sprite.getBounds());
      const box = ({ x, y, w, h }) => debug.strokeRect(x, y, w, h);
      box(map.walkBounds);
      debug.lineStyle(line, 0xff5349);
      map.collision.forEach(box);
      debug.lineStyle(line, 0x50ffff);
      for (const { rect, approach } of map.hotspots) {
        box(rect);
        debug.strokeCircle(approach.x, approach.y, 10);
      }
      debug.lineStyle(line, 0xffff00).strokeCircle(x, y, radius).fillStyle(0xffff00).fillCircle(x, y, 5);
    };
    this.events.on('update', (_, delta) => {
      walk.update(delta);
      if (walk.foot.x !== player.x || walk.foot.y !== player.y) paint();
    });
    const layout = ({ width, height }) => {
      const center = map.camera.initialTarget;
      const view = this.view = fieldCamera(width, height, center);
      this.cameras.main.setZoom(view.zoom).centerOn(center.x, center.y);
      // The development marker stays readable at phone scale.
      const scale = Phaser.Math.Clamp(52 / (150 * view.zoom), 0.62, 1.28);
      player.setScale(scale);
      paint();
      const targets = gates.map(({ sprite, labelKey }) => ({
        id: sprite.name, labelKey, ...view.bounds(sprite.getBounds())
      }));
      this.game.events.emit('field-layout', targets);
    };
    layout(this.scale.gameSize);
    this.scale.on('resize', layout);
    this.events.once('shutdown', () => this.scale.off('resize', layout));
    this.game.events.emit('field-ready');
  }
}

export function mountField(host, ready, layout, hero) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    width: host.clientWidth,
    height: host.clientHeight,
    backgroundColor: '#455f43',
    audio: { noAudio: true },
    autoFocus: false,
    banner: false,
    scene: Meadow
  });
  game.hero = hero;
  // Playwright observes the real Phaser loop, including after DOM removal.
  if (import.meta.env.MODE === 'home-field-test') host.fieldGame = game;
  game.events.on('field-layout', layout);
  game.events.once('field-ready', ready);

  const resize = new ResizeObserver(() => {
    if (game.isRunning && host.clientWidth && host.clientHeight) {
      game.scale.resize(host.clientWidth, host.clientHeight);
    }
  });
  resize.observe(host);
  const syncVisibility = () => document.hidden ? game.pause() : game.resume();
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();

  return () => {
    game.unbindInput?.();
    resize.disconnect();
    document.removeEventListener('visibilitychange', syncVisibility);
    game.events.off('field-layout', layout);
    game.events.off('field-ready', ready);
    game.destroy(true);
  };
}
