import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { repoRoot } from '../app/shared/repo-root.js';
import approval from '../docs/home-field-closed-pilot.json' with { type: 'json' };

// Build-only. Never place the exception in the shared public directory.
export function pilotAtlas(validate) {
  return {
    name: 'home-field-pilot',
    apply: 'build',
    buildStart() {
      const png = readFileSync(path.join(repoRoot, 'web/src/home-field/dev/thalla-draft.png'));
      const hash = createHash('sha256').update(png).digest('hex');
      if (hash !== approval.review.candidateSha256) throw new Error('Unapproved Thalla sheet');
      const image = '../characters/thalla/spritesheet.png';
      const frames = Array.from({ length: 32 }, (_, filename) => ({
        filename, rotated: false, trimmed: false,
        frame: { x: filename % 8 * 64 + 8, y: Math.floor(filename / 8) * 64, w: 48, h: 64 }
      }));
      const emit = (name, source) => this.emitFile({ type: 'asset', fileName: 'home-field/atlases/' + name, source });
      this.emitFile({ type: 'asset', fileName: 'home-field/characters/thalla/spritesheet.png', source: png });
      emit('main.json', JSON.stringify({ textures: [{ image, frames }] }));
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
