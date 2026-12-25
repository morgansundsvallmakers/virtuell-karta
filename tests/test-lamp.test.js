import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init } from '../js/test-lamp.js';
import { init as properties } from '../js/model-properties.js';
test('test-lamp GLB has valid header, mesh ranges, physical size and bulb node', () => {
  const b = readFileSync(new URL('../worlds/test-lamp-v1.glb', import.meta.url));
  assert.equal(b.readUInt32LE(0), 0x46546c67);
  assert.equal(b.readUInt32LE(4), 2);
  assert.equal(b.readUInt32LE(8), b.length);
  const jsonLength = b.readUInt32LE(12);
  const gltf = JSON.parse(b.subarray(20, 20 + jsonLength));
  const binStart = jsonLength + 28;
  assert.equal(gltf.buffers[0].byteLength, b.length - binStart);
  assert.ok(gltf.nodes.some((n) => n.name === 'lamp_bulb'));
  for (const a of gltf.accessors) {
    const v = gltf.bufferViews[a.bufferView],
      stride = a.type === 'VEC3' ? 3 : 1,
      size = a.componentType === 5126 ? 4 : 2;
    assert.ok(v.byteOffset + a.count * stride * size <= gltf.buffers[0].byteLength);
  }
  const pos = gltf.accessors.filter((a) => a.type === 'VEC3' && a.min);
  assert.equal(Math.min(...pos.map((a) => a.min[1])), 0);
  assert.ok(Math.max(...pos.map((a) => a.max[1])) < 0.52);
  assert.ok(b.length < 70000);
});
test('test lamp button adds a preconfigured model once and selects it', async (t) => {
  const nodes = new Map(),
    written = [];
  const ctx = {
    building: true,
    models: new Map(),
    libraryReady: Promise.resolve(),
    $(id) {
      if (!nodes.has(id)) nodes.set(id, {});
      return nodes.get(id);
    },
    async guard(fn) {
      await fn();
    },
    GLTFLoader: class {
      async parseAsync() {
        return { scene: {} };
      }
    },
    THREE: {
      Box3: class {
        setFromObject() {
          return this;
        }
        isEmpty() {
          return false;
        }
      }
    },
    disposeGraph() {},
    async putRecord(s, m) {
      written.push(m);
    },
    modelMeta({ data, ...meta }) {
      return meta;
    },
    refreshModels() {},
    syncPortable() {},
    status() {}
  };
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(16)
  }));
  init(ctx);
  await ctx.$('testLamp').onclick();
  await ctx.$('testLamp').onclick();
  assert.equal(written.length, 1);
  assert.equal(written[0].light.defaultOn, true);
  assert.equal(ctx.$('modelList').value, written[0].id);
});
test('model properties allows creating a light and then removing it without changing unrelated properties', async (t) => {
  const elements = new Map(),
    saves = [];
  const $ = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        value: '',
        checked: false,
        addEventListener() {},
        querySelector() {
          return {};
        },
        showModal() {},
        close() {},
        get valueAsNumber() {
          return this.value === '' ? NaN : Number(this.value);
        }
      });
    return elements.get(id);
  };
  $('modelList').value = 'm';
  const model = { id: 'm', name: 'Lamp', kind: 'object' };
  const ctx = {
    $,
    models: new Map([['m', model]]),
    building: true,
    guard: async (fn) => fn(),
    placementType: () => 'floor',
    isPortable: () => true,
    modelData: async () => new ArrayBuffer(0),
    async setModelProperties(id, p) {
      saves.push(p);
    },
    syncPortable() {},
    status() {}
  };
  const old = globalThis.document;
  globalThis.document = { exitPointerLock() {} };
  t.after(() => {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  });
  properties(ctx);
  await $('modelProperties').onclick();
  assert.equal($('lightType').value, 'none');
  $('lightType').value = 'point';
  $('lightType').onchange();
  assert.equal($('lightFields').hidden, false);
  $('lightDefaultOn').checked = true;
  await $('modelPropertiesForm').onsubmit({ preventDefault() {} });
  assert.equal(saves[0].light.type, 'point');
  assert.equal(saves[0].light.defaultOn, true);
  assert.equal(saves[0].portable, true);
  await $('modelProperties').onclick();
  $('lightType').value = 'none';
  $('lightType').onchange();
  await $('modelPropertiesForm').onsubmit({ preventDefault() {} });
  assert.equal(saves[1].light, null);
});
