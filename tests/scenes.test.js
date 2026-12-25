import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../js/scenes.js';
import { normalizeLight } from '../js/local-lights.js';

function fixture({ data = new ArrayBuffer(8), errorAt, save = true } = {}) {
  const elements = new Map(),
    reads = [],
    writes = [],
    loaded = [],
    messages = [],
    environments = [];
  const saved = {
    id: 'current',
    baseId: 'private',
    objects: [
      { id: 'a', modelId: 'one', position: [1, 2, 3], rotation: 0 },
      { id: 'b', modelId: 'two', position: [2, 3, 4], rotation: 0 }
    ]
  };
  const ctx = {
    $(id) {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    },
    world: null,
    sceneRecord: null,
    libraryReady: Promise.resolve(),
    models: new Map([['demo-makerspace-v5', { id: 'demo-makerspace-v5' }]]),
    placed: new Map(),
    async getRecord(store, key) {
      reads.push([store, key]);
      if (errorAt === 'storage') throw Error('storage error');
      if (store === 'world') return data;
      if (key === 'current') return save ? saved : undefined;
      return undefined;
    },
    async putRecord(...args) {
      writes.push(args);
    },
    async modelData() {
      return 'demo-data';
    },
    async load(base) {
      if (errorAt === 'base') throw Error('base error');
      loaded.push(base);
      ctx.world = {};
    },
    clearObjects() {
      ctx.placed.clear();
    },
    async makeInstance(rec) {
      if (rec.id === errorAt) throw Error('object error');
      ctx.placed.set(rec.id, rec);
    },
    async restoreEnvironment() {
      environments.push(ctx.sceneRecord?.environment || { mode: 'gray', rotation: 0 });
    },
    async asset() {
      return { id: 'migrated' };
    },
    status(msg) {
      messages.push(msg);
    },
    async guard(fn) {
      try {
        await fn();
      } catch (e) {
        ctx.status(e.message);
      }
    },
    info() {},
    refreshModels() {}
  };
  init(ctx);
  return {
    ctx,
    reads,
    writes,
    loaded,
    messages,
    environments,
    saved,
    start: (query = '') => ctx.startScene(new URLSearchParams(query))
  };
}

test('normal start restores private world and all objects without saving', async () => {
  const f = fixture();
  await f.start();
  assert.equal(f.loaded.length, 1);
  assert.deepEqual(f.ctx.sceneRecord, f.saved);
  assert.deepEqual([...f.ctx.placed.keys()], ['a', 'b']);
  assert.deepEqual(f.writes, []);
  assert.equal(f.messages.at(-1), 'Egen värld inläst.');
});

test('first visit remains empty; explicit local request reports missing world', async () => {
  const f = fixture({ data: null });
  await f.start();
  assert.equal(f.ctx.world, null);
  assert.deepEqual(f.messages, []);
  assert.deepEqual(f.writes, []);
  await f.start('local');
  assert.match(f.messages.at(-1), /Ingen sparad/);
});

test('demo link takes precedence and does not read private scene', async () => {
  const f = fixture();
  await f.start('demo&local');
  assert.deepEqual(f.loaded, ['demo-data']);
  assert.equal(f.ctx.sceneRecord.id, 'demo-makerspace');
  assert.deepEqual(f.reads, [['scenes', 'demo-makerspace']]);
  assert.ok(f.writes.every(([, scene]) => scene.id === 'demo-makerspace'));
});

test('automatic startup does not replace a loaded world', async () => {
  const f = fixture();
  f.ctx.world = {};
  await f.start();
  assert.deepEqual(f.loaded, []);
  assert.deepEqual(f.reads, []);
});

test('failed startup cannot save a partially restored private scene', async () => {
  for (const errorAt of ['storage', 'base', 'b']) {
    const f = fixture({ errorAt });
    await f.start();
    assert.match(f.messages.at(-1), /error/);
    assert.equal(f.ctx.sceneRecord, null);
    assert.equal(f.ctx.placed.size, 0);
    await assert.rejects(() => f.ctx.persist(), /Läs in en värld först/);
    assert.deepEqual(f.writes, []);
  }
});

test('Alhambra has its own scene and leaves private and makerspace records alone', async () => {
  const f = fixture();
  f.ctx.models.set('demo-alhambra-v5', { id: 'demo-alhambra-v5' });
  await f.start('alhambra&local');
  assert.equal(f.ctx.sceneRecord.id, 'demo-alhambra');
  assert.equal(f.ctx.sceneRecord.baseId, 'demo-alhambra-v5');
  assert.deepEqual(f.reads, [['scenes', 'demo-alhambra']]);
  assert.ok(f.writes.every(([, scene]) => scene.id === 'demo-alhambra'));
  await f.ctx.demo();
  assert.equal(f.ctx.sceneRecord.id, 'demo-makerspace');
});
test('first Alhambra visit fetches and caches the correct world', async (t) => {
  const f = fixture();
  f.ctx.modelMeta = ({ id, name }) => ({ id, name });
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, './worlds/alhambra-v5.gltf');
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
  });
  await f.start('alhambra');
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(f.loaded[0].byteLength, 16);
  assert.equal(f.writes[0][0], 'models');
  assert.equal(f.writes[0][1].id, 'demo-alhambra-v5');
  assert.equal(f.ctx.sceneRecord.id, 'demo-alhambra');
});
test('upgrading Alhambra v1 retains placed objects in the same scene', async () => {
  const f = fixture();
  f.ctx.models.set('demo-alhambra-v5', { id: 'demo-alhambra-v5' });
  const record = {
    id: 'demo-alhambra',
    baseId: 'demo-alhambra-v1',
    objects: [{ id: 'placed', modelId: 'one', position: [1, 0, 3], rotation: 0 }]
  };
  f.ctx.getRecord = async (store, key) => {
    assert.equal(store, 'scenes');
    assert.equal(key, 'demo-alhambra');
    return record;
  };
  await f.start('alhambra');
  assert.equal(f.ctx.sceneRecord.baseId, 'demo-alhambra-v5');
  assert.deepEqual([...f.ctx.placed.keys()], ['placed']);
  assert.deepEqual(f.ctx.sceneRecord.objects[0].position, [1, 0, 3]);
});

test('environment settings belong to each scene and switch with it', async () => {
  const f = fixture();
  f.saved.environment = { mode: 'sky', rotation: 0 };
  await f.start();
  assert.deepEqual(f.environments.at(-1), f.saved.environment);
  await f.ctx.demo();
  assert.deepEqual(f.environments.at(-1), { mode: 'gray', rotation: 0 });
  assert.equal(f.writes.at(-1)[1].id, 'demo-makerspace');
  await f.ctx.latest();
  assert.deepEqual(f.environments.at(-1), f.saved.environment);
});

test('export contains environment, embedded image and lighting, import restores them', async (t) => {
  const f = fixture();
  const environment = { mode: 'panorama', rotation: 123, panorama: 'data:image/jpeg;base64,AAAA' };
  f.saved.environment = environment;
  const lighting = { mode: 'auto', shadows: true, quality: 2048, azimuth: 180, elevation: 35 };
  f.saved.lighting = lighting;
  const light = normalizeLight({ type: 'spot', defaultOn: true, position: [0, 1, 0] });
  f.saved.objects[0].lightOn = false;
  await f.start();
  for (const [id, kind] of [
    ['private', 'world'],
    ['one', 'object'],
    ['two', 'object']
  ])
    f.ctx.models.set(id, { id, name: id, kind });
  f.ctx.models.get('one').light = light;
  f.ctx.models.get('one').collisionType = 'box';
  f.ctx.modelData = async () => new Uint8Array([1, 2, 3]).buffer;
  let exported;
  t.mock.method(URL, 'createObjectURL', (blob) => {
    exported = blob;
    return 'blob:test';
  });
  t.mock.method(URL, 'revokeObjectURL', () => {});
  t.mock.method(globalThis, 'setTimeout', () => 0);
  const oldDoc = globalThis.document;
  globalThis.document = { createElement: () => ({ click() {} }) };
  t.after(() => {
    if (oldDoc === undefined) delete globalThis.document;
    else globalThis.document = oldDoc;
  });
  await f.ctx.$('exportScene').onclick();
  const payload = JSON.parse(await exported.text());
  assert.deepEqual(payload.scene.environment, environment);
  assert.deepEqual(payload.scene.lighting, lighting);
  assert.equal(payload.scene.objects[0].lightOn, false);
  assert.equal('lightOn' in payload.scene.objects[1], false);
  assert.deepEqual(payload.models.find((m) => m.id === 'one').light, light);
  assert.equal(payload.models.find((m) => m.id === 'one').collisionType, 'box');
  assert.equal(payload.version, 1);
  f.ctx.uid = () => Math.random().toString(36);
  f.ctx.placementType = () => 'horizontal';
  f.ctx.modelMeta = (m) => m;
  f.ctx.GLTFLoader = class {
    async parseAsync() {
      return { scene: {} };
    }
  };
  f.ctx.disposeGraph = () => {};
  f.ctx.save = async () => {};
  f.ctx.$('sceneFile').files = [{ text: async () => JSON.stringify(payload) }];
  await f.ctx.$('sceneFile').onchange();
  assert.deepEqual(f.ctx.sceneRecord.environment, environment);
  assert.deepEqual(f.ctx.sceneRecord.lighting, lighting);
  const [lamp, plain] = f.ctx.sceneRecord.objects;
  assert.equal(lamp.lightOn, false);
  assert.equal('lightOn' in plain, false);
  assert.deepEqual(f.ctx.models.get(lamp.modelId).light, light);
  assert.equal(f.ctx.models.get(lamp.modelId).collisionType, 'box');
  assert.equal(f.ctx.models.get(plain.modelId).collisionType, 'detailed');
  assert.deepEqual(f.environments.at(-1), environment);
  assert.deepEqual(
    f.writes.filter(([store]) => store === 'scenes').at(-1)[1].environment,
    environment
  );
  payload.models.find((m) => m.id === 'one').collisionType = 'none';
  payload.models.find((m) => m.id === 'two').collisionType = 'invalid';
  f.ctx.$('sceneFile').files = [{ text: async () => JSON.stringify(payload) }];
  await f.ctx.$('sceneFile').onchange();
  const [newLamp, newPlain] = f.ctx.sceneRecord.objects;
  assert.equal(f.ctx.models.get(newLamp.modelId).collisionType, 'none');
  assert.equal(f.ctx.models.get(newPlain.modelId).collisionType, 'detailed');
});
