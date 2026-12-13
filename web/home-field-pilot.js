import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { repoRoot } from '../app/shared/repo-root.js';
import approval from '../docs/home-field-closed-pilot.json' with { type: 'json' };

import registry from '../app/shared/home-field/home-field-assets.json' with { type: 'json' };

export function contentVersion(atlas, sheet, read = readFileSync) {
  const digest = createHash('sha256').update(atlas).update(sheet);
  for (const asset of registry.assets) {
    if (asset.status === 'approved') digest.update(read(path.join(repoRoot, 'web/public', asset.publicPath)));
  }
  return digest.digest('hex').slice(0, 16);
}

// Build-only. Never place the exception in the shared public directory.
export function pilotAtlas(validate) {
  const png = readFileSync(path.join(repoRoot, 'web/src/home-field/dev/thalla-draft.png'));
  const hash = createHash('sha256').update(png).digest('hex');
  if (hash !== approval.review.candidateSha256) throw new Error('Unapproved Thalla sheet');
  const image = '../characters/thalla/spritesheet.png';
  const frames = Array.from({ length: 32 }, (_, filename) => ({
    filename, rotated: false, trimmed: false,
    frame: { x: filename % 8 * 64 + 8, y: Math.floor(filename / 8) * 64, w: 48, h: 64 }
  }));
  const atlas = JSON.stringify({ textures: [{ image, frames }] });
  const version = contentVersion(atlas, png);
  // Recap art is not an atlas texture. Emit only the reviewed stills, without a startup preload.
  const recap = ['eliminated', 'cleared'].map(tone => {
    const source = readFileSync(path.join(repoRoot, 'web/src/home-field/recap', `thalla-${tone}.png`));
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
    return { tone, fileName: `assets/thalla-${tone}-${hash}.png`, source };
  });
  const atlasHash = createHash('sha256').update(atlas).digest('hex');
  return {
    config() {
      return { define: {
        'import.meta.env.RECAP_THALLA': JSON.stringify(Object.fromEntries(recap.map(a => [a.tone, '/' + a.fileName]))),
        'import.meta.env.FIELD_VERSION': JSON.stringify(version),
        'import.meta.env.FIELD_ATLAS_HASH': JSON.stringify(atlasHash)
      } };
    },
    name: 'home-field-pilot',
    apply: 'build',
    buildStart() {
      for (const { fileName, source } of recap) this.emitFile({ type: 'asset', fileName, source });
      const emit = (name, source) => this.emitFile({ type: 'asset', fileName: 'home-field/atlases/' + name, source });
      this.emitFile({ type: 'asset', fileName: 'home-field/characters/thalla/spritesheet.png', source: png });
      emit('main.json', atlas);
      for (const family of ['alegreya', 'nunito']) {
        const fileName = 'fonts/' + family + '-LICENSE.txt';
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path.join(repoRoot, 'web/src/home-field', fileName)) });
      }
    },
    writeBundle({ dir }) {
      if (!validate) return;
      execFileSync(process.execPath, ['app/scripts/checks/validate-home-field-assets.js',
        '--production', '--closed-pilot'], {
        cwd: repoRoot, stdio: 'inherit', env: { ...process.env, HOME_FIELD_PILOT_DIR: dir }
      });
    }
  };
}
