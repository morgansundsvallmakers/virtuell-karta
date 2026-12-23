import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../js/scenes.js';

function fixture({ data = new ArrayBuffer(8), errorAt, save = true } = {}) {
  const elements = new Map(),
    reads = [],
    writes = [],
    loaded = [],
    messages = [];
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
  f.ctx.models.set('demo-alhambra-v2', { id: 'demo-alhambra-v2' });
  await f.start('alhambra&local');
  assert.equal(f.ctx.sceneRecord.id, 'demo-alhambra');
  assert.equal(f.ctx.sceneRecord.baseId, 'demo-alhambra-v2');
  assert.deepEqual(f.reads, [['scenes', 'demo-alhambra']]);
  assert.ok(f.writes.every(([, scene]) => scene.id === 'demo-alhambra'));
  await f.ctx.demo();
  assert.equal(f.ctx.sceneRecord.id, 'demo-makerspace');
});
test('first Alhambra visit fetches and caches the correct world', async (t) => {
  const f = fixture();
  f.ctx.modelMeta = ({ id, name }) => ({ id, name });
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, './worlds/alhambra-v2.gltf');
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
  });
  await f.start('alhambra');
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(f.loaded[0].byteLength, 16);
  assert.equal(f.writes[0][0], 'models');
  assert.equal(f.writes[0][1].id, 'demo-alhambra-v2');
  assert.equal(f.ctx.sceneRecord.id, 'demo-alhambra');
});
test('upgrading Alhambra v1 retains placed objects in the same scene', async () => {
  const f = fixture();
  f.ctx.models.set('demo-alhambra-v2', { id: 'demo-alhambra-v2' });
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
  assert.equal(f.ctx.sceneRecord.baseId, 'demo-alhambra-v2');
  assert.deepEqual([...f.ctx.placed.keys()], ['placed']);
  assert.deepEqual(f.ctx.sceneRecord.objects[0].position, [1, 0, 3]);
});
