import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../../app/server/create-app.js';
import { freshDb } from './helpers.js';
import { isOpenVaporFrame, visitOpenVapor } from '../../web/src/openvapor.js';

test('OpenVapor embeds only the game root and reads the public card without a session', async () => {
  await freshDb();
  const app = await createApp();
  // A clean checkout may not have a compiled index yet.
  const root = await request(app).get('/');
  assert.equal(root.headers['x-frame-options'], undefined);
  assert.equal(root.headers['content-security-policy'], "frame-ancestors 'self' https://openvapor.app");
  const { body, headers } = await request(app).get('/_gamer/platform').expect(200).expect('Content-Type', /json/);
  assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
  assert.equal(body.gamerstack, 1);
  assert.match(body.key, /^[a-zA-Z0-9_-]{43}$/);
  assert.deepEqual(body.achievements, []);
  assert.equal(body.about.title, 'Mushroom Battles');
  assert.ok(body.about.pictures.length > 0 && body.about.pictures.length <= 8);
  for (const picture of body.about.pictures) {
    assert.match(picture, /^\/marketing\/openvapor\/[a-z]+\.jpg$/);
    const { width, height } = await sharp('web/public' + picture).metadata();
    assert.deepEqual([width, height], [1280, 720]);
  }
});

test('platform hint requires both the OpenVapor origin and the actual parent', async () => {
  const host = new EventTarget();
  host.parent = host;
  assert.equal(await visitOpenVapor(host), null);
  const origin = 'https://openvapor.app';
  const calls = [];
  host.parent = { postMessage: (...args) => calls.push(args) };
  const result = visitOpenVapor(host);
  assert.deepEqual(calls, [[{ openvapor: 1, t: 'hello' }, origin]]);
  const send = (source, from, language) => host.dispatchEvent(Object.assign(new Event('message'), {
    source, origin: from, data: { openvapor: 1, url: origin, language }
  }));
  send({}, origin, 'en');
  send(host.parent, 'https://example.org', 'en');
  send(host.parent, origin, 'ru');
  assert.equal(await result, 'ru');
});

test('guest entry is scoped to the catalog frame even before publication', () => {
  const host = { parent: {}, location: {}, document: { referrer: 'https://openvapor.app/game' } };
  assert.equal(isOpenVaporFrame(host), true);
  host.document.referrer = 'https://openvapor.app.example.org/';
  assert.equal(isOpenVaporFrame(host), false);
  host.location.ancestorOrigins = ['https://openvapor.app'];
  assert.equal(isOpenVaporFrame(host), true);
  host.parent = host;
  assert.equal(isOpenVaporFrame(host), false);
});
