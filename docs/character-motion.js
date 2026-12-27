'use strict';

const byId = id => document.getElementById(id);
const source = byId('source');
const direction = byId('direction');
const cycle = byId('cycle');
const speed = byId('speed');
const link = byId('link');
const frames = byId('frames');
const pose = byId('pose');
const idle = byId('idle');
const play = byId('play');
const sheets = {
  selected: {
    path: '../.agent/home-field-workspace/candidates/art-q-v1/latest/C.png',
    cell: 128,
    status: 'Ориентир пропорций. Ходьба ещё не принята.'
  },
  pilot: {
    path: '../web/src/home-field/dev/thalla-draft.png',
    cell: 64,
    status: 'Закрытый пилот B3. В игре видны центральные 48 × 64 px.'
  },
  arena: {
    path: '../web/src/home-field/duel/thalla.png',
    cell: 128,
    status: 'Пять боевых поз. Показаны без перемещения по арене.'
  }
};
const fieldCycles = {
  idle: { name: 'Стойка', slots: [0, 1], ms: 600 },
  walk: { name: 'Ходьба', slots: [2, 3, 4, 5, 6, 7], ms: 150 }
};
// arena.css, data-motion=full. Starts are percentages of the replay event.
const arenaCycles = {
  attack: { name: 'Атака', slots: [1, 2, 1, 0], starts: [0, 33, 69, 87] },
  block: { name: 'Полный блок', slots: [0, 3, 0], starts: [0, 25, 82] },
  guard: { name: 'Частичный блок', slots: [0, 3, 4, 0], starts: [0, 25, 50, 80] },
  recoil: { name: 'Урон без блока', slots: [0, 4, 0], starts: [0, 42, 82] },
  poses: { name: 'Обзор 5 поз', slots: [0, 1, 2, 3, 4], ms: 600 }
};
const names = ['Стойка', 'Замах', 'Контакт', 'Защита', 'Отдача'];
let arena = false;
let sheet, image, sequence, timer;
let index = 0;
let ready = false;

function pause() {
  clearTimeout(timer);
  timer = null;
  play.textContent = '▶ Играть';
}

function duration() {
  const { ms, starts } = sequence;
  return ms ?? ((starts[index + 1] ?? 100) - starts[index]) * Number(speed.value) / 100;
}

function advance() {
  show(index + 1);
  timer = setTimeout(advance, duration());
}

function seek(to) {
  pause();
  show(to);
}

function draw(canvas, slot) {
  // Isolate each cell at source resolution before the browser scales it.
  const size = sheet.cell;
  const inset = sheet === sheets.pilot ? 8 : 0;
  const row = arena ? 0 : Number(direction.value);
  canvas.width = canvas.height = size;
  canvas.getContext('2d').drawImage(image,
    slot * size + inset, row * size, size - inset * 2, size,
    inset, 0, size - inset * 2, size);
}

function resize() {
  const sizes = {
    game: arena ? 'clamp(80px, 14dvh, 104px)' : 80 * 64 / 56 + 'px',
    native: sheet.cell + 'px',
    large: matchMedia('(max-width: 740px)').matches ? '172px' : '256px'
  };
  const scale = byId('scale').value;
  const actors = byId('actors');
  actors.style.setProperty('--size', sizes[scale] ?? Number(scale) * 64 / 56 + 'px');
  idle.hidden = !byId('compare').checked;
  // y=124/128 and y=62/64 share the same distance from the bottom.
  actors.style.setProperty('--baseline', pose.getBoundingClientRect().height / 32 + 'px');
}

function show(to) {
  const { slots } = sequence;
  index = (to + slots.length) % slots.length;
  const slot = slots[index];
  draw(pose, slot);
  const view = arena ? 'arena' : source.value;
  link.href = '#' + [view, arena ? speed.value : direction.value, cycle.value, index].join('/');
  link.hidden = false;
  byId('frame').textContent = 'Кадр ' + (arena ? slot : direction.value * 8 + slot);
  byId('step').textContent = (arena ? names[slot] : sequence.name) + ' · ' + (index + 1) + ' из ' + slots.length;
  byId('timing').textContent = (sequence.starts ? sequence.starts[index] + '% · ' : '') + duration() + ' мс';
  Array.from(frames.children).forEach((button, i) => button.setAttribute('aria-pressed', i === index));
}

function reset(start = 0) {
  pause();
  if (!ready) return;
  sequence = (arena ? arenaCycles : fieldCycles)[cycle.value];
  speed.disabled = !sequence.starts;
  draw(idle, 0);
  frames.replaceChildren();
  sequence.slots.forEach((slot, i) => {
    const button = document.createElement('button');
    const canvas = document.createElement('canvas');
    draw(canvas, slot);
    const label = arena ? names[slot] : 'Кадр ' + (direction.value * 8 + slot);
    button.setAttribute('aria-label', 'Шаг ' + (i + 1) + ', ' + label);
    button.append(canvas, arena ? label : String(direction.value * 8 + slot));
    button.onclick = () => seek(i);
    frames.append(button);
  });
  const row = Number(direction.value) * 8;
  byId('hint').textContent = arena
    ? cycle.value === 'poses' ? 'Порядок ячеек в листе. Для проверки движения выберите боевой цикл.'
      : 'Проверьте хват и возврат в стойку. На один цикл отведено ' + speed.value + ' мс.'
    : cycle.value === 'walk' ? `Проверьте смену опорной ноги и стык кадров ${row + 7} → ${row + 2}. Следите за рукой с фонарём. Здесь кадры идут с постоянным интервалом. На поляне Тхалла меняет позу по пройденному расстоянию.`
      : 'Сверьте лицо и плечи. Проверьте, остаются ли обе стопы на линии.';
  show(start);
  resize();
}

function load(start = 0) {
  // A retry must reopen the linked step, even when the initial image was missing.
  index = start;
  link.hidden = true;
  pause();
  ready = false;
  sheet = sheets[arena ? 'arena' : source.value];
  byId('status').textContent = sheet.status;
  byId('pivot').textContent = 'Стопы · y = ' + sheet.cell * 31 / 32;
  frames.replaceChildren();
  for (const id of ['step', 'timing', 'frame', 'hint']) byId(id).textContent = '';
  byId('actors').hidden = byId('failure').hidden = true;
  const controls = [play, byId('prev'), byId('next'), byId('compare'), byId('scale')];
  controls.forEach(control => control.disabled = true);
  const request = new Image();
  image = request;
  request.onload = request.onerror = () => {
    if (image !== request) return;
    if (image.naturalWidth !== sheet.cell * (arena ? 5 : 8) ||
        image.naturalHeight !== sheet.cell * (arena ? 1 : 4)) {
      byId('error').textContent = (sheet === sheets.selected
        ? 'ART-Q2 C недоступен или имеет неверный размер. Восстановите файл или выберите «Пилот B3» в списке листов. '
        : 'Не удалось открыть лист. Проверьте файл и его размер. ') + sheet.path;
      byId('failure').hidden = false;
      return;
    }
    byId('actors').hidden = false;
    controls.forEach(control => control.disabled = false);
    ready = true;
    reset(index);
  };
  request.src = sheet.path;
}

function scene(combat, key, start) {
  arena = combat;
  byId('field').setAttribute('aria-pressed', !arena);
  byId('arena').setAttribute('aria-pressed', arena);
  byId('sourceLabel').hidden = byId('directionLabel').hidden = arena;
  byId('speedLabel').hidden = byId('combat').hidden = !arena;
  cycle.replaceChildren(...Object.entries(arena ? arenaCycles : fieldCycles)
    .map(([key, value]) => new Option(value.name, key)));
  if (Object.hasOwn(arena ? arenaCycles : fieldCycles, key)) cycle.value = key;
  load(start);
}

byId('field').onclick = () => { if (arena) scene(false); };
byId('arena').onclick = () => { if (!arena) scene(true); };
source.onchange = byId('retry').onclick = () => load(index);
direction.onchange = cycle.onchange = () => { index = 0; reset(); };
speed.onchange = () => reset(index);
byId('scale').onchange = byId('compare').onchange = resize;
window.addEventListener('resize', resize);
byId('prev').onclick = () => seek(index - 1);
byId('next').onclick = () => seek(index + 1);
play.onclick = () => {
  if (timer) return pause();
  play.textContent = 'Ⅱ Пауза';
  timer = setTimeout(advance, duration());
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function openFrame() {
  const [view, setting, key, step] = location.hash.slice(1).split('/');
  if (!Object.hasOwn(sheets, view)) return false;
  if (view === 'arena') {
    speed.value = setting === '1200' ? setting : '600';
  } else {
    source.value = view;
    direction.value = /^[0-3]$/.test(setting) ? setting : '3';
  }
  scene(view === 'arena', key, /^[0-5]$/.test(step) ? Number(step) : 0);
  return true;
}

link.onclick = pause;
window.addEventListener('hashchange', openFrame);
if (!openFrame()) scene(false);

// Two 96-unit panels. The standing silhouette spans 80 drawing units.
byId('contact-size').onchange = event => {
  const height = Number(event.target.value);
  byId('contact-pair').style.width = height ? (192 * height / 80) + 'px' : 'min(100%, 768px)';
};
byId('monochrome').onchange = event => {
  byId('contact-pair').style.filter = event.target.checked ? 'grayscale(1)' : '';
};

function showFinals() {
  const id = byId('final-hero').value;
  const prefix = id === 'corven'
    ? 'reference/home-field/corven/fin'
    : '../web/src/home-field/duel/finals/' + id;
  for (const side of ['left', 'right']) {
    byId('final-' + side).src = prefix + '-' + side + '.png';
  }
}
byId('final-hero').addEventListener('change', showFinals);
showFinals();
