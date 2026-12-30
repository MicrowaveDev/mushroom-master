import { fieldPose } from './fieldPose.js';
import { clearing } from './clearing.js';
import { meadowEffects } from './effects.js';
import { radius } from '../../../app/shared/home-field/geometry.js';
import { createWalk } from './navigation/walk.js';
import { bindInput } from './navigation/input.js';
import Phaser from 'phaser';
import { estateLayer, plot } from './base/scene.js';
import { plantedOrigin } from './base/contact.js';
import { rootsMap } from './rootsMap.js';
import { rootsContact } from './rootsContact.js';
import { estateMap } from './estate.js';
import original from '../../../app/shared/home-field/home-field-map.json';
import registry from '../../../app/shared/home-field/home-field-assets.json';
import { validateAll } from '../../../app/shared/home-field/home-field-validator.js';
import { fieldCamera } from './camera.js';

// Load the editor and its catalog only with the field scene.
export { BaseEditor } from './base/BaseEditor.js';
export { unlocked, change, saveBase } from './base/state.js';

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

async function verifiedBytes(url, expected, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Missing field asset');
  const bytes = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== expected) {
    throw new Error('Unexpected field asset');
  }
  return bytes;
}

export async function prepareField(config, hero, sheet, signal, expanded = false) {
  if ((hero ?? null) !== (sheet?.id ?? null)) throw new Error('Missing field sheet');
  let map = expanded && sheet ? estateMap(original) : original;
  let landscape;
  if (import.meta.env.MODE === 'home-field-test' && expanded && sheet?.pilot &&
      window.estateArt === true && window.estateLayout === 'forest-edge') {
    landscape = await import('./forest-trails.js');
    landscape.forestEdge(map);
  }
  const roots = config.roots === true && !!sheet;
  if (roots) map = rootsMap(map);
  if (config.mapVersion !== 'home_field_v' + map.version || !config.assetVersion || !validateAll(registry, map).ok) {
    throw Object.assign(new Error('Invalid field configuration'), { reason: 'schema' });
  }
  const terrain = map.layers.find(layer => layer.id === 'terrain').tiles;
  const objects = map.layers.find(layer => layer.id === 'objects').objects;
  const critical = new Set([...terrain, ...objects.filter(o => o.hotspotId)].map(item => item.assetId));
  critical.add(sheet?.key ?? marker);
  const suffix = '?v=' + encodeURIComponent(config.assetVersion + '-' + (import.meta.env.FIELD_VERSION || 'dev'));
  let atlas, image;
  if (sheet && !sheet.pilot) {
    const bytes = await verifiedBytes(sheet.url + '?v=' + sheet.hash, sheet.hash, signal);
    image = new Image();
    image.src = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    try {
      await image.decode();
      if (image.naturalWidth !== 512 || image.naturalHeight !== 256) throw new Error('Invalid field sheet size');
    } finally {
      URL.revokeObjectURL(image.src);
    }
  } else if (import.meta.env.FIELD_ATLAS_HASH && sheet?.pilot) {
    const bytes = await verifiedBytes('/home-field/atlases/main.json' + suffix, import.meta.env.FIELD_ATLAS_HASH, signal);
    atlas = JSON.parse(new TextDecoder().decode(bytes));
    atlas.textures[0].image += suffix;
  }
  let art;
  if (import.meta.env.MODE === 'home-field-test' && expanded && sheet?.pilot && window.estateArt === true) {
    art = await import('./base/art.js');
    art.prepare(atlas);
  }
  const variant = import.meta.env.MODE === 'home-field-test' && ['A', 'C'].includes(window.rootsVariant)
    ? window.rootsVariant : 'B';
  return { map, roots, variant, landscape, art, atlas, sheet, image, suffix, terrain, objects, critical, signal };
}

class Meadow extends Phaser.Scene {
  preload() {
    const { atlas, sheet, image, suffix, terrain, objects, critical, signal } = this.game.fieldAssets;
    if (signal.aborted) return;
    this.game.fieldAssets.art?.preload(this);
    const ids = new Set([...terrain, ...objects].map(item => item.assetId));
    ids.add(marker);
    const assets = registry.assets.filter(asset => ids.has(asset.id) && asset.status === 'approved');
    this.load.on('loaderror', file => {
      if (!signal.aborted && (critical.has(file.key) || !ids.has(file.key))) this.game.failField('atlas');
    });
    if (image) this.textures.addImage(sheet.key, image);
    if (import.meta.env.DEV && sheet?.pilot) this.load.image(sheet.key, '/src/home-field/dev/thalla-draft.png');
    if (import.meta.env.FIELD_ATLAS_HASH && atlas) this.load.multiatlas(sheet.key, atlas, '/home-field/atlases/');
    for (const asset of assets) this.load.image(asset.id, asset.publicPath + suffix);
  }

  create() {
    const { critical, signal } = this.game.fieldAssets;
    if (signal.aborted) return;
    for (const id of critical) {
      if (!this.textures.exists(id)) return this.game.failField('atlas');
    }
    try {
      this.drawMeadow();
    } catch {
      this.game.failField('webgl');
    }
  }

  drawMeadow() {
    const { map, terrain, objects, sheet, atlas } = this.game.fieldAssets;
    const { visibleHeight = 56, footY = 62, visibleWidth = 48 } = sheet ?? {};
    const missing = new Set();
    // Repeat the existing tile pattern beyond the proof map. Pool only
    // visible cells, with one CSS pixel of bleed at fractional camera zoom.
    const cells = [];
    const ground = (width, height, { origin, zoom }) => {
      if (this.game.fieldAssets.grass) return;
      const size = Math.max(148, map.world.tileSize * zoom);
      const columns = Math.ceil(width / size);
      const rows = Math.ceil(height / size);
      for (let i = 0; i < rows * columns; i++) {
        const tile = terrain[i % terrain.length];
        const cell = cells[i] ??= this.add.image(0, 0, tile.assetId).setOrigin(0).setDepth(-1);
        cell.setPosition(((i % columns) * size - origin.x) / zoom,
          (Math.floor(i / columns) * size - origin.y) / zoom)
          .setDisplaySize((size + 1) / zoom, (size + 1) / zoom);
      }
      while (cells.length > rows * columns) cells.pop().destroy();
    };
    const props = [];
    const shade = clearing(this, map, objects);
    light(this, 'gold', [[0, '#ffffdc'], [0.54, '#fff5ad'], [0.74, '#ffbb4ca0'], [1, '#ffae2800']]);
    light(this, 'mist', [[0, '#bfced5'], [0.6, '#8093af'], [1, '#8694c000']]);
    const gates = [];
    const sprouts = [];
    for (const obj of objects) {
      if (!this.textures.exists(obj.assetId)) {
        if (!missing.has(obj.assetId)) {
          missing.add(obj.assetId);
          const asset = registry.assets.find(asset => asset.id === obj.assetId);
          console.warn('home_field_asset_failed', { assetId: obj.assetId, path: asset.publicPath });
        }
        continue;
      }
      if (!obj.hotspotId) {
        if (this.game.fieldAssets.roots && !map.camera.followFrom) continue;
        const size = obj.size ?? (obj.id.startsWith('bush') ? 330 : obj.id.startsWith('sprout') ? 110 : obj.assetId === marker ? 118 : 184);
        const originY = obj.planted ? plantedOrigin(obj.assetId) : obj.size ? 1 : obj.y > 800 ? 0.68 : 0.5;
        const prop = this.add.image(obj.x, obj.y, obj.assetId).setOrigin(0.5, originY)
          .setDisplaySize(size, size).setDepth(obj.y).setName(obj.id);
        props.push({ prop, y: obj.y });
        if (obj.id.startsWith('sprout')) sprouts.push(prop);
        continue;
      }
      const { id, assetId, y } = obj;
      const x = obj.artX ?? obj.x;
      this.textures.get(assetId).add(id, 0, ...frames[id]);
      // Scale about the threshold, leaving the contact shadow on the ground.
      const factor = obj.archFactor ?? 1;
      const centerY = y + 141 * (1 - factor);
      if (!obj.base) this.add.ellipse(x, y + 124, 312, 54, 0x243524, 0.24).setScale(factor).setDepth(y);
      const sprite = this.add.image(x, centerY, assetId, id).setName(id).setScale((obj.scale ?? 0.86) * factor).setDepth(y + 140);
      const light = id === 'arena'
        ? this.add.image(x, centerY + 14 * factor, 'gold').setDisplaySize(164, 250)
        : this.add.image(x, centerY - 18 * factor, 'mist').setDisplaySize(66, 116);
      light.setDepth(y + 141).setName(id + '-light');
      gates.push({ sprite, light, base: obj.base, board: obj.board,
        labelKey: map.hotspots.find(h => h.id === obj.hotspotId).labelKey });
    }

    if (this.textures.exists(marker)) this.textures.get(marker).add('player', 0, ...frames.player);
    if (sheet && !atlas) {
      const texture = this.textures.get(sheet.key);
      const inset = (64 - sheet.width) / 2;
      for (let i = 0; i < 32; i++) texture.add(i, 0, (i % 8) * 64 + inset, Math.floor(i / 8) * 64, sheet.width, 64);
    }
    const { x, y } = map.spawn;
    const halo = this.add.image(x, y - 46, 'gold').setAlpha(0.45).setDepth(y - 2);
    const shadow = this.add.ellipse(x, y, 112, 26, 0x213521, 0.36).setName('shadow').setDepth(y - 1);
    const player = this.add.image(x, y, ...(sheet ? [sheet.key, 0] : [marker, 'player'])).setName('player').setOrigin(0.5, 1).setDepth(y);
    const debug = (import.meta.env.DEV || import.meta.env.MODE === 'home-field-test') &&
      new URLSearchParams(location.search).has('fieldDebug') && this.add.graphics().setDepth(20000);
    const walk = this.walk = createWalk(map, this.game.hero, (name, payload) => this.game.events.emit(name, payload));
    if (this.game.fieldAssets.roots) this.game.contact = rootsContact(this, walk);
    const yard = map.camera.followFrom && estateLayer(this, map, walk);
    const effects = this.game.effects = meadowEffects(this, player, gates, sprouts);
    this.game.unbindInput = bindInput(this, walk, effects);
    const field = this.game.canvas.closest('.field-window');
    const play = field.parentElement.querySelector('.field-play');
    let compact;
    let heroScale;
    let pose;
    const paint = (delta = 0, distance = 0, reduced = effects.reduced()) => {
      const { x, y: logicalY } = walk.foot;
      const y = this.view.worldY(logicalY);
      pose = sheet ? fieldPose(pose, distance, walk, heroScale, delta, reduced) : null;
      const frame = pose?.frame ?? 'player';
      if (delta && player.frame.name === frame && x === player.x && y === player.y) return;
      const zoom = this.view.zoom;
      field.classList.toggle('field-chibi', !!sheet);
      const scale = Math.min(52 / 150 / zoom, heroScale * 0.45);
      if (sheet) {
        if (player.texture.key !== sheet.key || player.frame.name !== frame) player.setTexture(sheet.key, frame);
        player.setOrigin(0.5, footY / 64).setScale(heroScale * 64 / player.frame.height);
      } else {
        if (player.texture.key !== marker) player.setTexture(marker, 'player');
        player.setOrigin(0.5, 1).setScale(scale);
      }
      player.setPosition(x, y).setDepth(y);
      halo.setVisible(!sheet).setPosition(x, y - 50 * scale).setScale(scale).setDepth(y - 2);
      shadow.setPosition(x, sheet ? y : y - 7 * scale).setScale(sheet ? 0.21 * heroScale : scale).setDepth(y - 1);
      // Above the gate bases the central lane passes between both signs.
      field.classList.toggle('field-near', logicalY > this.view.base && (compact || logicalY < map.spawn.y || Boolean(debug)));
      if (!debug) return;
      const line = 1.5 / this.view.zoom;
      debug.clear().lineStyle(line, 0xffffff);
      for (const sprite of [player, ...gates.map(g => g.sprite)]) debug.strokeRectShape(sprite.getBounds());
      const box = ({ x, y, w, h }) => debug.strokeRect(x, this.view.worldY(y), w, this.view.worldY(y + h) - this.view.worldY(y));
      box(map.walkBounds);
      debug.lineStyle(line, 0xff5349);
      map.collision.forEach(box);
      debug.lineStyle(line, 0x50ffff);
      for (const { rect, approach } of map.hotspots) {
        box(rect);
        debug.strokeCircle(approach.x, this.view.worldY(approach.y), 10);
      }
      debug.lineStyle(line, 0xffff00);
      box({ x: x - radius, y: logicalY - radius, w: 2 * radius, h: 2 * radius });
      debug.fillStyle(0xffff00).fillCircle(x, y, 5);
    };
    const publishGates = (cue) => {
      const view = this.view;
      const targets = gates.map(({ sprite, labelKey, board }) => ({
        id: sprite.name, labelKey, board, ...view.bounds(sprite.getBounds())
      })).filter(g => !map.camera.followFrom ||
        (g.x + g.width / 2 >= view.area.x && g.y + g.height / 2 >= view.area.y));
      if (view.reference) {
        for (const gate of targets) {
          // Anchor to the uncut arch, even when only the inner post is visible.
          const arena = gate.id === 'arena';
          const edge = gate.x + gate.width;
          const x = arena ? gate.x + 36 * view.scale : edge - 36 * view.scale;
          const y = (arena ? 138 : 143) * view.scale;
          const right = Math.min(this.scale.width, edge);
          gate.x = Math.max(0, gate.x);
          const scale = Math.max(.65, Math.min(1, view.scale * 1.25));
          gate.sign = {
            left: (x - gate.x - (arena ? 45 : 76) * scale) + 'px',
            top: (y - (arena ? 3 : 24) * scale) + 'px',
            width: (arena ? 90 : 152) * scale + 'px',
            height: (arena ? 54 : 84) * scale + 'px'
          };
          gate.width = Math.max(0, right - gate.x);
        }
      }
      this.game.events.emit('field-layout', view.reference ? targets.filter(g => g.width >= 44) : targets, cue, yard && yard.journalCue());
    };
    this.arrive = progress => {
      const view = this.view;
      view.arrive(progress);
      this.cameras.main.setZoom(view.zoom).centerOn(view.focus.x, view.focus.y);
      effects.positionVeil(view);
      publishGates();
    };
    this.events.on('update', (_, delta) => {
      const reduced = effects.reduced();
      // Consume the finite path in one update, retaining collision and gate sweeps.
      const { x, y } = walk.foot;
      // Discard catch-up time after a stall instead of jumping across the field.
      const walkDelta = Math.min(delta, 50);
      // A collision or gate entry can cancel the route inside update.
      const manual = walk.manual;
      const distance = walk.update(reduced ? Infinity : walkDelta, this.view);
      this.game.contact?.update();
      if (x !== walk.foot.x || y !== walk.foot.y) this.game.events.emit('field-walked', manual);
      const moved = walk.foot.x !== player.x || this.view.worldY(walk.foot.y) !== player.y;
      if (!this.game.editing && !this.arriving && this.view.follow(walk.foot.x, walk.foot.y, reduced ? Infinity : walkDelta)) {
        const { focus } = this.view;
        this.cameras.main.centerOn(focus.x, focus.y);
        effects.positionVeil(this.view);
        publishGates();
      } else if (yard && moved && !this.game.editing) {
        publishGates();
      }
      paint(walkDelta, distance, reduced);
      effects.update(delta, reduced, pose?.idle ?? 0, moved || !!walk.target);
    });
    let editCenter;
    function frameCenter(view) {
      const { x, y, width, height } = view.area;
      return view.invert({ x: x + width / 2, y: y + height / 2 });
    }
    const layout = ({ width, height }) => {
      const rect = play.getBoundingClientRect();
      const host = field.getBoundingClientRect();
      const area = { x: rect.x - host.x, y: rect.y - host.y, width: rect.width, height: rect.height };
      if (!area.width || !area.height) {
        if (!this.view) throw new Error('No room for field');
        return;
      }
      const normal = fieldCamera(width, height, area, map);
      const frame = this.game.editing && field.parentElement.querySelector('.base-frame').getBoundingClientRect();
      const view = this.view = frame ? fieldCamera(width, height, {
        x: frame.x - host.x, y: frame.y - host.y, width: frame.width, height: frame.height
      }, map, plot) : normal;
      this.cameras.main.setZoom(view.zoom);
      if (view.reference) ground(1440, 900, view.reference);
      else ground(width + view.travel, height + view.travelY, view);
      shade(width + view.travel, height + view.travelY, view);
      for (const { prop, y } of props) prop.setY(view.worldY(y)).setDepth(view.worldY(y));
      for (const { sprite, light, base } of gates) {
        if (!base) continue;
        const foot = view.worldY(base);
        sprite.setY(foot - sprite.displayHeight / 2).setDepth(foot);
        light.setY(sprite.y + (sprite.name === 'arena' ? 14 : -12)).setDepth(foot + 1);
      }
      const threshold = map.trails ? normal.project({ x: 0, y: normal.base }).y
        : Math.max(...gates.map(g => normal.bounds(g.sprite.getBounds())).map(b => b.y + b.height));
      const gap = normal.project(map.spawn).y - threshold;
      compact = gap < 120;
      const sideRoom = area.width - original.walkBounds.w * normal.zoom;
      const headRoom = normal.project(map.walkBounds).y - area.y;
      // On short phones the hero can stand between the arches. Keep
      // the opaque half-width (about 22 frame units) in the 92-unit gap.
      const centreRoom = map.trails ? Math.max((gap - 2) / footY, 3.9 * normal.zoom)
        : (gap - (compact ? 4 : 26)) / footY;
      heroScale = view.reference ? 62.4 / visibleHeight / view.reference.zoom
        : Math.min(80 / visibleHeight, sideRoom / visibleWidth, headRoom / footY, centreRoom) / view.zoom;
      if (frame) {
        view.center(editCenter || { x: 1832, y: map.spawn.y });
        editCenter = frameCenter(view);
      } else {
        editCenter = null;
        view.follow(walk.foot.x, walk.foot.y);
      }
      this.cameras.main.centerOn(view.focus.x, view.focus.y);
      effects.layout(view);
      if (yard) {
        const bounds = yard.layout();
        if (frame) this.game.events.emit('base-layout', bounds);
      }
      paint();
      effects.update(0, effects.reduced(), pose?.idle ?? 0);
      // Anchor both cues to the projected spawn. In shallow landscapes use
      // the grass left of the hero instead of the strip above the action.
      const feet = view.project(map.spawn);
      const room = area.y + area.height - feet.y;
      const side = room < 78 && area.width >= 400;
      // G4-C frames the hero left of centre. Keep the full movement
      // instruction within the safe area after the mushroom hint is dismissed.
      const cueX = view.reference && !side ? area.x + area.width / 2 : feet.x;
      publishGates({
        x: side ? feet.x + 60 : cueX,
        y: feet.y + (side ? 0 : Math.min(40, room - 54)),
        labelX: cueX - (side ? 118 : 0),
        labelY: feet.y + (side ? -16 : Math.min(58, room - 38)),
        side
      });
    };
    if (yard) {
      this.game.yard = yard;
      this.game.pan = (dx, dy) => {
        if (!this.game.editing || !this.view.pan(dx, dy)) return;
        editCenter = frameCenter(this.view);
        const { focus } = this.view;
        this.cameras.main.centerOn(focus.x, focus.y);
        effects.positionVeil(this.view);
        this.game.events.emit('base-layout', yard.bounds());
      };
      this.game.edit = editing => {
        this.game.events.emit('field-covered');
        this.game.editing = editing;
        if (!editing) yard.preview(null);
        layout(this.scale.gameSize);
      };
    }
    layout(this.scale.gameSize);
    this.scale.on('resize', layout);
    this.events.once('shutdown', () => this.scale.off('resize', layout));
    this.game.events.emit('field-ready');
  }
}

// Mirror the protected Phaser 3.88 Game.start sequence for a rendered game.
// Its private VisibilityHandler retains the emitter and overwrites window.onblur
// and window.onfocus. Recheck this hook when updating Phaser.
class FieldGame extends Phaser.Game {
  start() {
    this.isRunning = true;
    this.config.postBoot(this);
    this.loop.start(this.step.bind(this));
    // Textures can finish booting after Vue has already requested destruction.
    if (this.pendingDestroy) return;

    const events = Phaser.Core.Events;
    this.events.on(events.HIDDEN, this.onHidden, this);
    this.events.on(events.VISIBLE, this.onVisible, this);
    this.events.on(events.BLUR, this.onBlur, this);
    this.events.on(events.FOCUS, this.onFocus, this);
    const controller = new AbortController();
    this.visibility = controller;
    const options = { signal: controller.signal };
    const syncVisibility = () => {
      const hidden = document.hidden;
      if (hidden) {
        this.contact?.cancel();
        this.yard?.reset();
      }
      // onHidden/onVisible reset loop timing and emit pause/resume. Gate
      // Game.step too, including frames a WebView may deliver while hidden.
      this.isPaused = hidden || !!this.covered;
      this.events.emit(hidden ? events.HIDDEN : events.VISIBLE);
    };
    document.addEventListener('visibilitychange', syncVisibility, options);
    window.addEventListener('blur', () => this.events.emit(events.BLUR), options);
    window.addEventListener('focus', () => this.events.emit(events.FOCUS), options);
    if (document.hidden) syncVisibility();
  }

  destroy(...args) {
    this.visibility?.abort();
    super.destroy(...args);
  }
}

export function mountField(host, ready, layout, hero, assets, fail, baseLayout) {
  const create = type => new FieldGame({
    type,
    parent: host,
    width: host.clientWidth,
    height: host.clientHeight,
    backgroundColor: '#455f43',
    audio: { noAudio: true },
    autoFocus: false,
    banner: false,
    scene: Meadow
  });
  let game;
  const resize = new ResizeObserver(() => {
    if (game.isRunning && host.clientWidth && host.clientHeight) {
      game.scale.resize(host.clientWidth, host.clientHeight);
      // Resizing clears the backing store. Paint the frozen frame without a step.
      if (game.covered && !document.hidden) {
        game.renderer.preRender();
        game.scene.render(game.renderer);
        game.renderer.postRender();
      }
    }
  });
  try {
    game = create(Phaser.AUTO);
  } catch {
    host.replaceChildren();
    game = create(Phaser.CANVAS);
  }
  game.fieldAssets = assets;
  game.failField = fail;
  game.hero = hero;
  // Playwright observes the real Phaser loop, including after DOM removal.
  if (import.meta.env.MODE === 'home-field-test') host.fieldGame = game;
  if (baseLayout) game.events.on('base-layout', baseLayout);
  game.events.on('field-layout', layout);
  game.events.once('field-ready', ready);

  try {
    resize.observe(host);
    const shell = host.closest('.field-shell');
    resize.observe(shell);
    resize.observe(shell.querySelector('.field-play'));
  } catch (error) {
    game.destroy(true);
    throw error;
  }

  let disposed = false;
  const dispose = () => {
    disposed = true;
    game.effects = null;
    game.contact?.dispose();
    game.unbindInput?.();
    resize.disconnect();
    if (baseLayout) game.events.off('base-layout', baseLayout);
    game.events.off('field-layout', layout);
    game.events.off('field-ready', ready);
    game.destroy(true);
  };
  function cover(covered) {
    if (disposed) return;
    game.covered = covered;
    if (covered) game.events.emit('field-covered');
    game.isPaused = covered || document.hidden;
  }
  return { dispose, cover,
    rememberPress(event) {
      const scene = game.scene.scenes[0];
      if (!scene?.arriving) return;
      const rect = game.canvas.getBoundingClientRect();
      const ratio = scene.cameras.main.zoom / scene.view.zoom;
      const clientX = rect.left + rect.width / 2 + (event.clientX - rect.left - rect.width / 2) / ratio;
      const clientY = rect.top + rect.height / 2 + (event.clientY - rect.top - rect.height / 2) / ratio;
      scene.press = { event, point: scene.view.fromClient({ clientX, clientY }, rect) };
      setTimeout(() => { if (scene.press?.event === event) scene.press = null; }, 0);
    },
    reveal(plane, finished) {
      const scene = game.scene.scenes[0];
      // Keep projected DOM controls aligned with the actual Phaser camera.
      // No new textures, input delays or render loop during the approach.
      let elapsed = 0;
      let active = true;
      let held = false;
      scene.arriving = true;
      const cancel = () => {
        if (!active) return;
        active = false;
        scene.arriving = false;
        scene.events.off('update', step);
        if (!disposed && scene.view.arrive) scene.arrive(1);
        if (!disposed) scene.cameras.main.setZoom(scene.view.zoom);
        plane.style.removeProperty('transform');
        finished?.();
      };
      const step = (_, delta) => {
        if (held) return;
        elapsed += Math.min(delta, 50);
        if (elapsed >= 1450 || game.covered || game.effects.reduced()) return cancel();
        const t = Math.max(0, (elapsed - 200) / 1250);
        if (scene.view.arrive) return scene.arrive(t * t * (3 - 2 * t));
        const scale = 1 - .21 * (1 - elapsed / 1450) ** 2.4;
        scene.cameras.main.setZoom(scene.view.zoom * scale);
        plane.style.transform = 'scale(' + scale + ')';
      };
      scene.events.on('update', step);
      step(0, 0);
      return { cancel, hold(event) {
        if (!active) return;
        held = true;
        event.target.setPointerCapture(event.pointerId);
        event.target.addEventListener('lostpointercapture', () => { held = false; }, { once: true });
      } };
    },
    wake: () => game.contact?.wake() ?? Promise.resolve(false),
    cancelWake: () => game.contact?.cancel(),
    grassPoint: () => game.scene.scenes[0].view.project({ x: 945, y: 610 }),
    rootsPoint: () => game.contact?.point() ?? null,
    edit: editing => game.edit(editing),
    pan: (dx, dy) => game.pan(dx, dy),
    icon: id => assets.art?.icon(id),
    preview: p => game.yard.preview(p),
    guide: visible => game.yard?.guide(visible),
    apply: placements => game.yard.apply(placements),
    foot: () => ({ ...game.scene.scenes[0].walk.foot }),
    interrupt: () => game.effects?.interrupt(), journey: () => game.effects?.journey() };
}
