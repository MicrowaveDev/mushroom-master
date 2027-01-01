import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { portraitKey } from '../app/server/lib/portrait-delivery.js';
import { repoRoot } from '../app/shared/repo-root.js';

// The buttons in field.css and field-squad.css show a small window at
// 320% zoom. Keep a generous common region for every face. Padding it
// back to the original aspect ratio lets CSS own the exact crop, even
// when the server falls back to the original on a live replacement.
function rosterFace(bytes, width) {
  const height = width * 3 / 2;
  const left = width / 4;
  const bottom = height * 5 / 8;
  return sharp(bytes).resize(width)
    .extract({ left, top: 0, width: width / 2, height: height - bottom })
    .extend({ left, right: left, top: 0, bottom, background: '#00000000' });
}

export async function* portraitAssets() {
  const root = path.join(repoRoot, 'web/public/portraits');
  for (const hero of readdirSync(root, { withFileTypes: true })) {
    if (!hero.isDirectory()) continue;
    const dir = path.join(root, hero.name);
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.png')) continue;
      const bytes = readFileSync(path.join(dir, file));
      const key = portraitKey(bytes);
      const meta = await sharp(bytes).metadata();
      const roster = file === 'default.png' && meta.width >= 768 && meta.width * 3 === meta.height * 2;
      const widths = roster ? [384, 768, null] : [null];
      for (const width of widths) {
        const image = width ? rosterFace(bytes, width) : sharp(bytes);
        const source = await image.webp({ quality: 92 }).toBuffer();
        if (source.length >= bytes.length) continue;
        const suffix = width ? '-' + width : '';
        yield { type: 'asset', fileName: 'portrait-webp/' + key + suffix + '.webp', source };
      }
    }
  }
}
