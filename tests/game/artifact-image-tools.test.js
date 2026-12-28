import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { artifacts } from '../../app/server/game-data.js';
import { repoRoot, encodeDeterministicPng, readPngRgba, fileSha256 } from '../../app/scripts/lib/bitmap-image-toolkit.js';
import { checkArtifactAlpha, fitArtifact } from '../../app/scripts/lib/artifact-native-alpha.js';
import { artifactTodoDescriptions, promptForArtifact } from '../../app/scripts/generation/next-artifact-image-prompts.js';

const id = 'spore_needle';
const png = `web/public/artifacts/${id}.png`;
const metadata = 'app/shared/artifact-image-metadata.json';
const raw = `.agent/artifact-image-workspace/raw/${id}.source.png`;

function run(cwd, command, args = [], failure) {
  const result = spawnSync('npm', ['run', '--silent', `game:artifacts:${command}`, '--', ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, ARTIFACT_IMAGE_WORKSPACE: '' }
  });
  if (failure) {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, failure);
  } else assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('existing IDs in request order, with native alpha and item-specific lore', () => {
  const text = run(repoRoot, 'next', ['--ids=living_bark_latch,spore_needle']);
  assert.match(text, /living_bark_latch[\s\S]*Ygg-Mycel living tissue[\s\S]*### Spore Needle/i);
  run(repoRoot, 'next', ['--ids=missing_item'], /Unknown artifact id/);
  const descriptions = artifactTodoDescriptions();
  for (const item of artifacts.filter(item => !item.isCharacter)) {
    const prompt = promptForArtifact(item, descriptions.get(item.id));
    assert.match(prompt, /transparent_background: true/);
    assert.match(prompt, /Functional check: .*\d+×\d+ px before padding/);
    assert.match(prompt, /Lore: .+\nPurpose: .+\nVisual target: .+/);
    if (item.id === 'heartwood_splinter_bow') assert.match(prompt, /straight green resin string from notch to notch.*amber bud on the grip.*Reject sag/);
    if (item.id === 'lomie_portal_dust_vial') assert.match(prompt, /visible hole on top of the cork.*Reject any stream crossing the glass wall/);
    if (item.id === 'gingerroot_filter') assert.match(prompt, /behind the front rim[\s\S]*16×32 px/);
    if (item.id === 'moss_pouch') assert.match(prompt, /32×16 px/);
    assert.ok(prompt.includes(item.description.en));
    assert.doesNotMatch(prompt, /ff00ff|chroma-key/i);
  }
});

test('manual and generated briefs preserve the working closure and material at small scale', () => {
  const latch = artifacts.find(item => item.id === 'living_bark_latch');
  const generated = promptForArtifact(latch, artifactTodoDescriptions().get(latch.id));
  const style = fs.readFileSync(path.join(repoRoot, 'docs/artifact-image-style-prompt.md'), 'utf8');
  const manual = style.split('## Prompt Attachment')[1];
  for (const prompt of [manual, generated]) {
    assert.match(prompt, /both anchors and the catch.*releases.*edges would separate/i);
    assert.match(prompt, /material works through the silhouette.*flowing curves.*local to the edge.*low-poly facets/i);
    assert.doesNotMatch(prompt, /inventory sticker|moss hinge/i);
  }
  assert.match(generated, /Visual target: .*vertical gap.*mycelium loop.*left edge.*overlapping.*right edge.*stud.*flexes.*floating ring/);
});

test('reject opaque, empty and edge-clipped RGBA input', () => {
  for (const alpha of [Array(9).fill(255), Array(9).fill(0), [0, 1, 0, 0, 255, 0, 0, 0, 0]]) {
    const rgba = Buffer.from(alpha.flatMap(a => [0, 0, 0, a]));
    assert.throws(() => checkArtifactAlpha(encodeDeterministicPng({ width: 3, height: 3, rgba }), id), /clear margins|no visible object/);
  }
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(repoRoot, 'tests/game/artifact-tools-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = name => path.join(root, name);
  const items = artifacts.filter(item => [id, 'living_bark_latch'].includes(item.id));
  for (const name of ['package.json', 'app/scripts', 'app/shared/repo-root.js',
    'app/shared/artifact-visual-classification.js', 'app/shared/bag-shape.js',
    ...items.map(item => `web/public/artifacts/${item.id}.png`)]) {
    fs.cpSync(path.join(repoRoot, name), file(name), { recursive: true });
  }
  fs.mkdirSync(file('app/server'));
  fs.writeFileSync(file('app/server/game-data.js'), `export const artifacts = ${JSON.stringify(items)};`);
  fs.mkdirSync(path.dirname(file(raw)), { recursive: true });
  fs.copyFileSync(file(png), file(raw));
  const baseline = JSON.parse(fs.readFileSync(path.join(repoRoot, metadata)));
  baseline.artifacts = baseline.artifacts.filter(item => [id, 'living_bark_latch'].includes(item.id));
  baseline.artifactCount = 2;
  return { file, baseline, cli: (command, ...args) => run(root, command, ...args) };
}

test('producer preserves original bytes and previous candidates, rejects destructive options', t => {
  const { file, cli } = fixture(t);
  const bytes = fs.readFileSync(file(raw));
  const produce = () => cli('produce', [id]).match(/Unapproved candidate (\S+) sha256=/)[1];
  const first = produce();
  assert.match(first, /^\.agent\/artifact-image-workspace\/processed\/candidate-/);
  assert.notEqual(first, produce());
  cli('produce', ['--key=#ff00ff', id], /requires --archive-chroma/);
  cli('produce', ['--normalize-detail', id], /Unknown option/);
  for (const name of [first, png, raw]) assert.deepEqual(fs.readFileSync(file(name)), bytes);
});

test('metadata requires real review evidence for each change and preserves unchanged entries', t => {
  const { file, cli, baseline } = fixture(t);
  const item = baseline.artifacts.find(item => item.id === id);
  const review = { id, sha256: item.png.sha256, reviewer: 'fixture', decision: 'approved', decidedAt: '2026-06-10', note: 'Fixture review' };
  item.png.sha256 = 'stale';
  const original = JSON.stringify(baseline);
  fs.writeFileSync(file(metadata), original);
  const generate = (record, failure) => {
    fs.writeFileSync(file('reviews.json'), JSON.stringify([record]));
    cli('provenance:generate', ['--reviews=reviews.json'], failure);
  };
  cli('provenance:generate', [], /require approved review/);
  const generated = { ...review, raw, prompt: 'Fixture prompt with native alpha' };
  generate({ ...generated, decision: 'candidate' }, /require approved review/);
  generate({ ...generated, sha256: 'wrong' }, /require approved review/);
  generate({ ...generated, decidedAt: '2026-02-31' }, /actual review date/);
  generate({ ...generated, prompt: '' }, /actual prompt/);
  generate({ ...review, gitSha: 'HEAD' }, /full Git/);
  assert.equal(fs.readFileSync(file(metadata), 'utf8'), original);
  generate({ ...generated, rawSha256: 'wrong' }, /raw SHA mismatch/);
  generate(generated, /raw SHA mismatch/);
  generate({ ...generated, rawSha256: review.sha256 });
  cli('provenance:check');
  const read = () => JSON.parse(fs.readFileSync(file(metadata))).artifacts;
  const updated = read().find(entry => entry.id === id);
  assert.equal(updated.review.reviewer, review.reviewer);
  assert.equal(updated.review.decidedAt, review.decidedAt);
  assert.equal(updated.prompt, generated.prompt);
  assert.deepEqual(read().find(entry => entry.id !== id), baseline.artifacts.find(entry => entry.id !== id));
  const saved = fs.readFileSync(file(metadata));
  cli('provenance:generate');
  assert.deepEqual(fs.readFileSync(file(metadata)), saved);

  fs.writeFileSync(file(metadata), original);
  const gitSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  fs.copyFileSync(file('web/public/artifacts/living_bark_latch.png'), file(png));
  generate({ ...review, gitSha, sha256: fileSha256(file(png)) }, /Git PNG mismatch/);
  const sourceId = 'living_bark_latch';
  generate({ ...review, gitSha, sourceId: '../outside', sha256: fileSha256(file(png)) }, /unknown source ID/);
  generate({ ...review, gitSha, sourceId, sha256: fileSha256(file(png)) });
  assert.deepEqual(read().find(entry => entry.id === id).source, { gitSha, sourceId });
  fs.writeFileSync(file(metadata), original);
  fs.copyFileSync(file(raw), file(png));
  generate({ ...review, gitSha });
  cli('provenance:check');
  assert.deepEqual(read().find(entry => entry.id === id).source, { gitSha });
});

test('fit uses horizontal moss_pouch placement and excludes hidden RGB from partial alpha', () => {
  const pouch = artifacts.find(item => item.id === 'moss_pouch');
  const width = 1536, height = 1024;
  const rgba = Buffer.alloc(width * height * 4);
  rgba.fill(Buffer.from([0, 0, 255, 0]));
  for (let y = 212; y < 812; y++) {
    rgba.fill(Buffer.from([255, 0, 0, 255]), (y * width + 168) * 4, (y * width + 1368) * 4);
  }
  rgba[4 * (212 * width + 168) + 3] = 0;
  const result = readPngRgba(fitArtifact({ width, height, rgba }, pouch));
  assert.deepEqual([result.width, result.height], [320, 160]);
  const offset = (10 * 320 + 20) * 4;
  assert.deepEqual([...result.rgba.subarray(offset, offset + 3)], [255, 0, 0]);
  assert.ok(result.rgba[offset + 3] > 0 && result.rgba[offset + 3] < 255);
});

test('accept only the exact deterministic fit and retain its original SHA', t => {
  const { file, cli, baseline } = fixture(t);
  const width = 1254;
  const rgba = Buffer.alloc(width * width * 4);
  for (let y = 100; y < width - 100; y++) {
    rgba.fill(255, (y * width + 100) * 4, (y * width + width - 100) * 4);
  }
  fs.writeFileSync(file(raw), encodeDeterministicPng({ width, height: width, rgba }));
  const rawSha256 = fileSha256(file(raw));
  const result = cli('produce', ['--fit', id]);
  const candidate = file(result.match(/Unapproved candidate (\S+) sha256=/)[1]);
  assert.equal(fileSha256(file(raw)), rawSha256);
  fs.writeFileSync(file(metadata), JSON.stringify(baseline));
  const approve = failure => {
    fs.writeFileSync(file('reviews.json'), JSON.stringify([{
      id, sha256: fileSha256(file(png)), raw, rawSha256, prompt: 'Test fixture',
      reviewer: 'fixture', decision: 'approved', decidedAt: '2026-06-10', note: 'Fixture review'
    }]));
    cli('provenance:generate', ['--reviews=reviews.json'], failure);
  };
  fs.copyFileSync(file('web/public/artifacts/living_bark_latch.png'), file(png));
  approve(/matches neither raw nor --fit/);
  fs.copyFileSync(file(raw), file(png));
  approve(/160px per displayed cell/);
  fs.copyFileSync(candidate, file(png));
  approve();
  cli('provenance:check');
  const entry = JSON.parse(fs.readFileSync(file(metadata))).artifacts.find(item => item.id === id);
  assert.deepEqual(entry.source, { raw, rawSha256, fit: true });
  assert.equal(entry.png.width, 160);
  assert.equal(entry.png.height, 160);
});

test('refuse to enlarge a small source or fit a clipped edge', () => {
  const rgba = Buffer.alloc(32 * 32 * 4);
  rgba[4 * 33 + 3] = 255;
  assert.throws(() => fitArtifact({ width:32, height:32, rgba }, artifacts.find(a=>a.id===id)), /refusing upscale/);
  rgba[3] = 2;
  const noisy = encodeDeterministicPng({width:32,height:32,rgba});
  assert.throws(() => checkArtifactAlpha(noisy,id), /clear margins/);
  assert.doesNotThrow(() => checkArtifactAlpha(noisy,id,true));
  rgba[3] = 4;
  assert.throws(() => checkArtifactAlpha(encodeDeterministicPng({width:32,height:32,rgba}),id,true), /clear margins/);
});
