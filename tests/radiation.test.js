import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { init, radiationProperties, simulatedRate } from '../js/radiation.js';
import { init as modelProperties } from '../js/model-properties.js';

test('legacy metadata defaults to no source or tool; invalid data is normalized', () => {
  assert.deepEqual(radiationProperties({}), {
    radiationSource: false,
    doseRateAt1m: 1,
    toolType: 'none'
  });
  assert.equal(radiationProperties({ doseRateAt1m: -2 }).doseRateAt1m, 1);
  assert.equal(radiationProperties({ doseRateAt1m: Infinity }).doseRateAt1m, 1);
  const props = { radiationSource: true, doseRateAt1m: 12.5, toolType: 'dose-rate-meter' };
  assert.deepEqual(radiationProperties(JSON.parse(JSON.stringify(props))), props);
});

test('toy point source decreases with distance and is bounded near the source', () => {
  assert.equal(simulatedRate(4, 1), 4);
  assert.equal(simulatedRate(4, 2), 1);
  assert.ok(Math.abs(simulatedRate(4, 0) - 400) < 1e-8);
});

function meterContext(display = false) {
  const hud = { hidden: true },
    hand = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(0.046, 0.023);
  const original = new THREE.MeshBasicMaterial();
  if (display) {
    const mesh = new THREE.Mesh(geometry, original);
    mesh.name = 'instrument_display';
    hand.add(mesh);
  } else hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), original));
  const pending = { modelId: 'meter', hand };
  const source = (id, z) => {
    const node = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02));
    node.position.z = z;
    return { id, modelId: 'source', node };
  };
  const ctx = {
    THREE,
    $: () => hud,
    mode: 'walk',
    pending,
    placed: new Map([
      ['a', source('a', 1)],
      ['b', source('b', 2)]
    ]),
    models: new Map([
      ['meter', { toolType: 'dose-rate-meter' }],
      ['source', { radiationSource: true, doseRateAt1m: 4, hiddenInteraction: true }]
    ]),
    status() {}
  };
  init(ctx);
  return { ctx, hud, pending, original };
}

test('meter toggles while held, sums visible sources regardless of hidden outline, and resets on release', () => {
  const { ctx, hud, pending } = meterContext();
  ctx.updateRadiation(0);
  assert.match(hud.textContent, /av/);
  assert.equal(ctx.useHeldTool(pending), true);
  ctx.updateRadiation(1);
  assert.match(hud.textContent, /5,00/);
  pending.hand.position.z = -1;
  ctx.updateRadiation(101);
  assert.match(hud.textContent, /1,44/);
  ctx.placed.get('b').node.visible = false;
  ctx.updateRadiation(201);
  assert.match(hud.textContent, /1,00/);
  ctx.useHeldTool(pending);
  ctx.updateRadiation(202);
  assert.match(hud.textContent, /av/);
  ctx.releaseHeldTool(pending);
  assert.equal(hud.hidden, true);
});

test('named screen uses an independent texture and releases it on cancellation', () => {
  const previous = globalThis.document,
    draws = [];
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {},
        fillText(s) {
          draws.push(s);
        }
      })
    })
  };
  try {
    const { ctx, pending, original, hud } = meterContext(true);
    ctx.updateRadiation(0);
    const screen = pending.hand.getObjectByName('instrument_display');
    assert.notEqual(screen.material, original);
    assert.ok(draws.includes('AV'));
    ctx.useHeldTool(pending);
    ctx.updateRadiation(1);
    assert.ok(draws.includes('µSv/h'));
    assert.equal(hud.hidden, true);
    ctx.releaseHeldTool(pending);
    assert.equal(screen.material, original);
  } finally {
    globalThis.document = previous;
  }
});

test('model properties save one coherent metadata update', async () => {
  const elems = new Map(),
    $ = (id) => {
      if (!elems.has(id))
        elems.set(id, {
          value: '',
          checked: false,
          addEventListener() {},
          querySelector() {
            return {};
          },
          showModal() {
            this.open = true;
          },
          close() {
            this.open = false;
          }
        });
      return elems.get(id);
    };
  const model = { id: 'a', kind: 'object', name: 'test' },
    writes = [];
  const applied = [];
  let rejectSave = false;
  const ctx = {
    $,
    building: true,
    pending: null,
    models: new Map([['a', model]]),
    guard: (fn) => fn(),
    placementType: () => 'floor',
    isPortable: () => false,
    modelData: async () => new ArrayBuffer(0),
    prepareModelCollision: (id, type) => () => applied.push([id, type]),
    syncPortable() {},
    setModelProperties: async (id, properties) => {
      if (rejectSave) throw Error('Sparningen misslyckades');
      writes.push({ id, properties });
    },
    status() {}
  };
  const prev = globalThis.document;
  globalThis.document = {};
  try {
    modelProperties(ctx);
    $('modelList').value = 'a';
    await $('modelProperties').onclick();
    assert.equal($('modelPropertiesDialog').open, true);
    assert.equal($('collisionType').value, 'detailed');
    $('collisionType').value = 'box';
    $('radiationSource').checked = true;
    $('doseRateAt1m').valueAsNumber = 3;
    $('toolType').value = 'dose-rate-meter';
    $('portable').checked = true;
    await $('modelPropertiesForm').onsubmit({ preventDefault() {} });
    assert.equal(writes.length, 1);
    assert.equal(model.doseRateAt1m, 3);
    assert.equal(model.collisionType, 'box');
    assert.equal(writes[0].properties.collisionType, 'box');
    assert.equal(model.toolType, 'dose-rate-meter');
    assert.equal(model.portable, true);
    assert.equal($('modelPropertiesDialog').open, false);
    assert.deepEqual(applied, [['a', 'box']]);
    // A failed metadata transaction must leave the existing collider in place.
    await $('modelProperties').onclick();
    assert.equal($('collisionType').value, 'box');
    $('collisionType').value = 'none';
    rejectSave = true;
    await $('modelPropertiesForm').onsubmit({ preventDefault() {} });
    assert.equal(model.collisionType, 'box');
    assert.deepEqual(applied, [['a', 'box']]);
    assert.match($('propertiesError').textContent, /misslyckades/);
    rejectSave = false;
    await $('modelPropertiesForm').onsubmit({ preventDefault() {} });
    assert.equal(model.collisionType, 'none');
    assert.deepEqual(applied, [
      ['a', 'box'],
      ['a', 'none']
    ]);
  } finally {
    globalThis.document = prev;
  }
});
