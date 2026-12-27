import { resizeRasterBox } from '@microwavedev/backpack-game-core/tooling/raster';

export function chibiCellSize({ width, height }) {
  if (width !== height * 2 || width < 512) {
    throw new Error(`Expected a complete 8x4 state sheet with square cells at least 64px, got ${width}x${height}`);
  }
  return width / 8;
}

// Scale the entire grid once. Rounding individual cell bounds would give
// neighbouring poses different scales. Never resample the staged source file.
function normalizeFractionalGrid({ width, height, rgba }, size, columns = 8, rows = 4) {
  const scale = size / 64;
  const pixels = Buffer.alloc(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3];
    if (!alpha) continue;
    const x = (i / 4 % width) % size;
    const y = Math.floor(i / 4 / width) % size;
    // The full footprint of every output border pixel must be clear before
    // filtering, including any source pixel straddling a fractional seam.
    if (columns > 1 && (x < scale || x + 1 > size - scale || y < scale || y + 1 > size - scale)) {
      throw new Error('Fractional 8x4 sheet needs transparent padding on every cell edge before resizing');
    }
    for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(rgba[i + c] * alpha / 255);
    pixels[i + 3] = alpha;
  }
  const sheet = resizeRasterBox({ width, height, rgba: pixels }, columns * 64, rows * 64);
  const out = sheet.rgba;
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(out[i + c] * 255 / out[i + 3]);
  }
  return sheet;
}

// An isolated review cell has no neighbouring pixels that can bleed into it.
export function resizeChibiCell(cell) {
  if (cell.width !== cell.height || cell.width < 64) throw Error('Expected a square chibi cell at least 64px');
  if (cell.width === 64) return cell;
  return normalizeFractionalGrid(cell, cell.width, 1, 1);
}

export function prepareChibiSheet(source) {
  const size = chibiCellSize(source);
  const sheet = Number.isInteger(size) ? source : normalizeFractionalGrid(source, size);
  assertCellPadding(sheet);
  return sheet;
}

export function assertChibiSheetAlpha(source) {
  prepareChibiSheet(source);
}

// Home Field uses eight poses in each of four directions.
function assertCellPadding({ width, height, rgba }) {
  const w = width / 8;
  const h = height / 4;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      let clearBorder = 0;
      let visible = false;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const alpha = rgba[((row * h + y) * width + col * w + x) * 4 + 3];
          if (alpha > 0) visible = true;
          if (!alpha && (x === 0 || y === 0 || x === w - 1 || y === h - 1)) clearBorder++;
        }
      }
      if (!visible || clearBorder < w + h - 2) {
        throw new Error(`Cell (${col},${row}) needs visible art and transparent padding (alpha 0 on at least half the perimeter). Generate with transparent_background: true.`);
      }
    }
  }
}
