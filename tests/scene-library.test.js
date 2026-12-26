import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { initSceneLibrary } from '../js/scene-library.js';
import { normalizePortals } from '../js/portal-data.js';
import { referencedModels } from '../js/scene-files.js';

const item = {
  id: 'mug1',
  modelId: 'mug',
  position: [1, 0, 2],
  rotation: 0,
  variant: 0,
  lightOn: false
};
const a = {
  id: 'a',
  name: 'Hemma',
  baseId: 'base-a',
  objects: [item],
  portals: [
    {
      id: 'p',
      position: [1, 1.74, 2],
      yaw: 0,
      name: 'Hiss',
      links: [
        { sceneId: 'a', portalId: 'q' },
        { sceneId: 'b', portalId: 'p' }
      ]
    }
  ]
};
const b = {
  id: 'b',
  name: 'Verkstad',
  baseId: 'base-b',
  objects: [],
  environment: { mode: 'sky' },
  portals: []
};
function fixture() {
  const saved = new Map([
      ['a', structuredClone(a)],
      ['b', structuredClone(b)]
    ]),
    events = [];
  let index = 0,
    active = 'a';
  const ctx = {
    sceneRecord: structuredClone(a),
    world: {},
    pending: null,
    player: { start: new THREE.Vector3(1, 0.23, 2), radius: 0.19 },
    eye: 1.7,
    yaw: 0,
    libraryReady: Promise.resolve(),
    models: new Map([['mug', { portable: true }]]),
    placed: new Map([['mug1', structuredClone(item)]]),
    uid: () => 'new-' + ++index,
    async getRecord(_, id) {
      return structuredClone(saved.get(id));
    },
    async putRecord(_, record) {
      saved.set(record.id, structuredClone(record));
    },
    async commitSceneRecords(records, id) {
      for (const rec of records) saved.set(rec.id, structuredClone(rec));
      active = id;
    },
    async modelData(id) {
      return id;
    },
    async load(id) {
      events.push('load:' + id);
      ctx.world = {};
    },
    clearObjects() {
      ctx.pending = null;
      ctx.placed.clear();
      events.push('clear');
    },
    unloadWorld() {
      ctx.world = null;
      events.push('unload');
    },
    async restoreEnvironment() {
      events.push('env:' + ctx.sceneRecord.id);
    },
    async makeInstance(rec) {
      ctx.placed.set(rec.id, structuredClone(rec));
      return ctx.placed.get(rec.id);
    },
    isPortable: (model) => model.portable,
    async holdObject(modelId, original) {
      ctx.pending = { modelId, original, variant: original.variant };
    },
    arriveAt(position) {
      ctx.player.start.set(position[0], position[1] - 1.7 + 0.19, position[2]);
      events.push('arrive');
    },
    status() {},
    info() {},
    refreshPortals() {}
  };
  initSceneLibrary(ctx, {
    snapshot: () => ({
      ...ctx.sceneRecord,
      objects: [...ctx.placed.values()].map((o) => structuredClone(o))
    }),
    restoreDoors() {}
  });
  return { ctx, saved, events, active: () => active };
}
test('copy and switch named scenes share base IDs, preserve independent placements and retarget internal links', async () => {
  const { ctx, saved, events, active } = fixture();
  const copy = await ctx.copyScene('Kopia');
  assert.equal(copy.baseId, a.baseId);
  assert.equal(copy.portals[0].links[0].sceneId, copy.id);
  assert.equal(copy.portals[0].links[1].sceneId, 'b');
  ctx.placed.get('mug1').position = [5, 0, 5];
  await ctx.openSavedScene('a');
  assert.deepEqual(ctx.placed.get('mug1').position, [1, 0, 2]);
  assert.deepEqual(saved.get(copy.id).objects[0].position, [5, 0, 5]);
  assert.equal(active(), 'a');
  assert.ok(events.indexOf('unload') < events.indexOf('load:base-a'));
  await ctx.openSavedScene('b');
  assert.equal(ctx.placed.size, 0);
  assert.equal(ctx.sceneRecord.environment.mode, 'sky');
});
test('carried item moves atomically once; portal failure restores original scene and item', async () => {
  const { ctx, saved, active } = fixture();
  await ctx.holdObject('mug', ctx.placed.get('mug1'));
  const arrival = { position: [4, 1.74, 3], yaw: 0 };
  await ctx.openSavedScene('b', { arrival, carry: true });
  assert.equal(saved.get('a').objects.length, 0);
  assert.equal(saved.get('b').objects.length, 1);
  assert.equal(ctx.pending.modelId, 'mug');
  assert.equal(active(), 'b');
  ctx.commitSceneRecords = async () => {
    throw Error('Storage full');
  };
  await assert.rejects(ctx.openSavedScene('a', { arrival, carry: true }), /Storage full/);
  assert.equal(ctx.sceneRecord.id, 'b');
  assert.equal(ctx.pending.modelId, 'mug');
  assert.equal(saved.get('a').objects.length, 0);
  assert.equal(saved.get('b').objects.length, 1);
});
test('blocked arrival or missing destination leaves records and original scene intact', async () => {
  const { ctx, saved } = fixture();
  await assert.rejects(ctx.openSavedScene('missing'), /saknas/);
  assert.equal(ctx.sceneRecord.id, 'a');
  ctx.arriveAt = () => {
    throw Error('Ankomsten är blockerad.');
  };
  await assert.rejects(
    ctx.openSavedScene('b', { arrival: { position: [1, 2, 3], yaw: 0 } }),
    /blockerad/
  );
  assert.equal(ctx.sceneRecord.id, 'a');
  assert.equal(ctx.placed.size, 1);
  assert.equal(saved.get('a').objects.length, 1);
});
test('portal records reject invalid geometry and duplicate IDs, and shared assets appear only once', () => {
  const p = {
    id: 'p',
    name: 'Hiss',
    position: [0, 1.74, 0],
    yaw: 0,
    preview: true,
    links: [{ sceneId: 'a', portalId: 'q' }, null]
  };
  const result = normalizePortals([p, p, { ...p, id: 'bad', position: [0, NaN, 0] }]);
  assert.equal(result.length, 1);
  assert.equal(result[0].preview, true);
  assert.equal(result[0].links.length, 1);
  assert.deepEqual(
    [...referencedModels([a, { ...a, id: 'copy' }, b])],
    ['base-a', 'mug', 'base-b']
  );
});

test('library export and import preserve linked scenes, deduplicate assets and remap internal links', async (t) => {
  const { initSceneFiles } = await import('../js/scene-files.js');
  const elements = new Map(),
    records = [structuredClone(a), { ...structuredClone(b), baseId: a.baseId }];
  let imported, opened, blob;
  const bytes = new Uint8Array([1, 2, 3]).buffer;
  const ctx = {
    $(id) {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    },
    sceneRecord: records[0],
    models: new Map([
      ['base-a', { id: 'base-a', name: 'World', kind: 'world' }],
      ['mug', { id: 'mug', name: 'Mug', kind: 'object', collisionType: 'detailed' }]
    ]),
    async persist() {},
    async guard(fn) {
      await fn();
    },
    async allRecords() {
      return records;
    },
    async modelData() {
      return bytes;
    },
    uid: (() => {
      let n = 0;
      return () => 'new-id-' + ++n;
    })(),
    GLTFLoader: class {
      async parseAsync() {
        return { scene: {} };
      }
    },
    disposeGraph() {},
    modelMeta: (m) => m,
    async putRecord() {},
    async commitSceneRecords(r) {
      imported = r;
    },
    async openSavedScene(id) {
      opened = id;
    },
    async getActiveSceneId() {
      return 'old';
    },
    refreshModels() {},
    status() {}
  };
  initSceneFiles(ctx, {});
  t.mock.method(URL, 'createObjectURL', (b) => {
    blob = b;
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
  await ctx.$('exportSceneLibrary').onclick();
  const data = await blob.text(),
    payload = JSON.parse(data);
  assert.equal(payload.scenes.length, 2);
  assert.equal(payload.models.length, 2);
  ctx.$('sceneFile').files = [{ text: async () => data }];
  await ctx.$('sceneFile').onchange();
  assert.equal(imported.length, 2);
  assert.equal(imported[0].baseId, imported[1].baseId);
  assert.equal(imported[0].portals[0].links[1].sceneId, imported[1].id);
  assert.equal(imported[0].portals[0].links[0].sceneId, imported[0].id);
  assert.equal(opened, imported[0].id);
});
