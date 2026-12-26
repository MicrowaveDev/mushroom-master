// Home Field uses eight poses in each of four directions.
export function assertChibiSheetAlpha({ width, height, rgba }) {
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
