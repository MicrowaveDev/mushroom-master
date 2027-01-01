import { compareFrames } from './scene-pair.js';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { PNG } from 'pngjs';
import { repoRoot } from '../../shared/repo-root.js';

export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const sceneKey = conditions => hash(JSON.stringify(conditions));

function regular(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || fs.realpathSync(file) !== file) throw Error('Unsafe file ' + file);
  return file;
}

export function openScenes(root = repoRoot, readOnly = false) {
  const dir = path.join(root, '.agent/cache');
  const file = path.join(dir, 'scenes.sqlite');
  if (readOnly && !fs.lstatSync(file, { throwIfNoEntry:false })) return null;
  if (fs.realpathSync(dir) !== dir) throw Error('Unsafe cache');
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    if (fs.lstatSync(file + suffix, { throwIfNoEntry: false })) regular(file + suffix);
  }
  if (readOnly) return new DatabaseSync(file, { readOnly });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout=30000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS images (sha TEXT PRIMARY KEY, png BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS scenes (
      key TEXT PRIMARY KEY, seq INTEGER, sha TEXT REFERENCES images, meta TEXT
    );
    CREATE TABLE IF NOT EXISTS baselines (key TEXT PRIMARY KEY, sha TEXT REFERENCES images, meta TEXT);
    CREATE TABLE IF NOT EXISTS comparisons (
      key TEXT PRIMARY KEY, reference TEXT, actual TEXT, result TEXT, diff BLOB
    );
  `);
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function validate(meta, png) {
  const c = meta.conditions;
  if (meta.schema !== 1 || !c || meta.key !== sceneKey(c) || c.state !== meta.screenshot ||
      !meta.description?.trim() || meta.sha !== hash(png) || !Array.isArray(meta.brokenImages) || meta.brokenImages.length ||
      meta.overflowX !== false || !Array.isArray(meta.rawStatusTokens) || meta.rawStatusTokens.length ||
      !c.scenario || !['ru','en','und'].includes(c.language) ||
      ![1, 1.5, 2, 3].includes(c.dpr) || !['width','height'].every(k =>
        Number.isInteger(c[k]) && c[k] > 0 && c[k] <= 4096 && c[k] === meta.viewport[k]))
    throw Error('Invalid scene metadata or UI diagnostics');
  const frame = PNG.sync.read(png);
  if (frame.width !== meta.pixels.width || frame.height !== meta.pixels.height)
    throw Error('PNG dimensions disagree');
  return frame;
}

export function publish(db, meta, png) {
  return commitFrame(db, meta, png, validate(meta, png));
}

function commitFrame(db, meta, png, frame) {
  return transaction(db, () => {
    const old = db.prepare('SELECT seq FROM scenes WHERE key=?').get(meta.key);
    if (old && old.seq >= meta.seq) return false;
    db.prepare('INSERT OR IGNORE INTO images VALUES(?,?)').run(meta.sha, png);
    db.prepare('INSERT OR REPLACE INTO scenes(key,seq,sha,meta) VALUES(?,?,?,?)')
      .run(meta.key, meta.seq, meta.sha, JSON.stringify(meta));
    refresh(db, meta, frame);
    return true;
  });
}

// Read only sealed bytes belonging to the actual successful attempt.
export function promote(db, root, run, seq, attempts, seal) {
  if (!/^[a-f0-9]{32}$/.test(run)) throw Error('Invalid run');
  const dir = '.agent/cache/runs/' + run;
  const bytes = fs.readFileSync(regular(path.join(root, dir, 'manifest.json')));
  if (hash(bytes) !== seal) throw Error('Run seal mismatch');
  const manifest = JSON.parse(bytes);
  if (manifest.result !== 'passed' || manifest.run !== run || manifest.sequence !== seq || !(seq > 0)) return;
  const read = file => {
    const bytes = fs.readFileSync(regular(path.join(root, file)));
    if (hash(bytes) !== manifest.files[file]) throw Error('Seal mismatch');
    return bytes;
  };
  for (const file of Object.keys(manifest.files)) {
    if (!file.startsWith(dir + '/raw/') || !file.endsWith('.png')) continue;
    const [, attempt, name] = file.slice(dir.length).split('/').slice(1);
    if (!attempts.has(attempt) || !/^[\w-]+$/.test(attempt) || !/^[\w.-]+\.png$/.test(name) ||
        file !== dir + '/raw/' + attempt + '/' + name) continue;
    let meta, png, frame;
    try {
      meta = JSON.parse(read(file.slice(0,-4) + '.json'));
      if (meta.screenshot !== name || meta.run !== run || meta.seq !== seq ||
          meta.revision !== manifest.revision || attempt !== [meta.testId, meta.retry, meta.repeat].join('-'))
        throw Error('Attempt mismatch');
      png = read(file);
      frame = validate(meta, png);
    } catch (error) {
      if (error.code && error.code !== 'ENOENT' && !error.code.startsWith('Z_')) throw error;
      console.warn('Skipped latest', file, error.message);
      continue;
    }
    commitFrame(db, meta, png, frame);
  }
}

// Both callers hold the write transaction until the new pair and its
// derived result are visible together. A delayed writer cannot attach a
// result computed against a superseded baseline.
function refresh(db, meta, frame) {
  const base = db.prepare('SELECT * FROM baselines JOIN images USING(sha) WHERE key=?').get(meta.key);
  let result = { reason: 'missing-baseline' }, diff = null;
  if (base) {
    try {
      const prior = JSON.parse(base.meta);
      if (prior.key !== meta.key || prior.sha !== base.sha) throw Error('Incompatible baseline');
      ({ result, diff } = compareFrames(validate(prior, Buffer.from(base.png)), frame));
    } catch (error) {
      result = { reason: 'comparison-error', message: error.message };
    }
  }
  db.prepare('INSERT OR REPLACE INTO comparisons VALUES(?,?,?,?,?)')
    .run(meta.key, base?.sha ?? null, meta.sha, JSON.stringify(result), diff);
  db.exec('DELETE FROM images WHERE sha NOT IN (SELECT sha FROM scenes UNION SELECT sha FROM baselines)');
}

export function approve(db, key, run, sha) {
  transaction(db, () => {
    const row = db.prepare('SELECT * FROM scenes JOIN images USING(sha) WHERE key=?').get(key);
    if (!row || row.sha !== sha) throw Error('Expected the reviewed latest hash');
    const meta = JSON.parse(row.meta);
    if (meta.run !== run || meta.key !== key || meta.sha !== sha) throw Error('Reviewed scene changed');
    const frame = validate(meta, Buffer.from(row.png));
    db.prepare('INSERT OR REPLACE INTO baselines VALUES(?,?,?)').run(key, sha, row.meta);
    refresh(db, meta, frame);
  });
}

export function listScenes(db) {
  return db.prepare(`SELECT s.meta, b.sha AS baselineSha, b.meta AS baseline, c.result FROM scenes s
    LEFT JOIN baselines b USING(key)
    LEFT JOIN comparisons c ON c.key=s.key AND c.actual=s.sha AND c.reference IS b.sha
    ORDER BY json_extract(s.meta,'$.screenshot'),s.key`).all().map(row => ({
      ...JSON.parse(row.meta), baseline: JSON.parse(row.baseline), baselineSha: row.baselineSha,
      result: JSON.parse(row.result) ?? { reason: 'comparison-unavailable' }
    }));
}

export function images(db, scene) {
  const row = db.prepare(`SELECT a.png latest, r.png baseline, c.diff FROM scenes s
    JOIN images a ON a.sha=s.sha LEFT JOIN baselines b ON s.key=b.key
    LEFT JOIN images r ON r.sha=b.sha
    LEFT JOIN comparisons c ON c.key=s.key AND c.actual=s.sha AND c.reference IS b.sha
    WHERE s.key=? AND s.sha=? AND s.seq=? AND json_extract(s.meta,'$.run')=?
      AND b.sha IS ? AND json_extract(b.meta,'$.seq') IS ? AND json_extract(b.meta,'$.run') IS ?`)
    .get(scene.key, scene.sha, scene.seq, scene.run, scene.baselineSha,
      scene.baseline?.seq ?? null, scene.baseline?.run ?? null);
  if (!row || hash(row.latest) !== scene.sha || (row.baseline && hash(row.baseline) !== scene.baselineSha))
    throw Error('Scene changed or damaged. Reopen review.');
  return row;
}
