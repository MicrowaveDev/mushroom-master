import { createHash } from 'node:crypto';
import { readFileSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { characterId } from './morra.js';
import { repoRoot } from '../../shared/repo-root.js';

const originals = path.join(repoRoot, 'web/public/portraits');
const builds = path.join(repoRoot, 'web/dist');
const revisions = new Map();

// Bump the recipe when changing the encoder settings.
export function portraitKey(bytes) {
  return createHash('sha256').update('webp-q92-face-v2').update(bytes).digest('hex').slice(0, 24);
}

export function portraitVersion(file) {
  const stat = statSync(file, { bigint: true });
  const stamp = [stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('/');
  let revision = revisions.get(file);
  if (revision?.stamp !== stamp) {
    const key = portraitKey(readFileSync(file));
    revision = { stamp, key, version: key + stat.mtimeMs.toString(36) };
    revisions.set(file, revision);
  }
  return revision;
}

export function servePortraits(root = originals, dist = builds) {
  return (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method)) return next();
    const match = /^\/([\w-]+)\/([\w-]+\.(?:png|jpe?g|webp))$/.exec(req.path);
    if (!match) return res.sendStatus(404);
    const [, hero, name] = match;
    const source = path.join(root, characterId(hero), name);
    if (!existsSync(source)) return res.sendStatus(404);
    const { key, version } = portraitVersion(source);
    const current = req.query.v === version;
    const size = ['384', '768'].includes(req.query.face) ? '-' + req.query.face : '';
    const webp = path.join(dist, 'portrait-webp', key + size + '.webp');
    // Keep bare URLs and legacy snapshots on the original. Never serve a
    // stale dist copy when an authored file disappears or changes in place.
    const optimized = current && req.accepts('webp', name.split('.').pop()) === 'webp' &&
      req.get('Accept')?.includes('image/webp') && existsSync(webp);
    res.vary('Accept');
    res.set('Cache-Control', current ? 'public, max-age=31536000, immutable' : 'no-store');
    res.set('ETag', '"' + key + (optimized ? size + '-webp' : '-source') + '"');
    res.sendFile(optimized ? webp : source, { lastModified: false });
  };
}
