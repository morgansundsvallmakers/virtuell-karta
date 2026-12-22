import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { init } from '../js/controls.js';

function fixture({ saved = null, blocked = false } = {}) {
  const elements = new Map(),
    events = {},
    pointer = {};
  const ctx = {
    THREE,
    mode: 'walk',
    world: {},
    yaw: 0,
    pitch: 0,
    camera: new THREE.PerspectiveCamera(),
    canvas: {
      addEventListener(name, fn) {
        pointer[name] = fn;
      },
      setPointerCapture() {}
    },
    $(id) {
      if (!elements.has(id)) elements.set(id, { value: '', checked: false });
      return elements.get(id);
    }
  };
  const globals = {
    addEventListener() {},
    document: {
      pointerLockElement: ctx.canvas,
      querySelectorAll: () => [],
      addEventListener(name, fn) {
        events[name] = fn;
      }
    },
    localStorage: {
      getItem() {
        if (blocked) throw Error('blocked');
        return saved;
      },
      setItem(key, value) {
        if (blocked) throw Error('blocked');
        saved = value;
      }
    }
  };
  const previous = Object.fromEntries(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  );
  for (const [key, value] of Object.entries(globals))
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    init(ctx);
    const mouse = (x, y) => events.mousemove({ movementX: x, movementY: y });
    const touch = (x, y) => {
      globals.document.pointerLockElement = null;
      pointer.pointerdown({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 });
      pointer.pointermove({ pointerId: 1, clientX: x, clientY: y });
      pointer.pointerup();
    };
    return {
      ctx,
      mouse,
      touch,
      $: ctx.$,
      saved: () => JSON.parse(saved),
      restore() {
        for (const [key, descriptor] of Object.entries(previous)) {
          if (descriptor) Object.defineProperty(globalThis, key, descriptor);
          else delete globalThis[key];
        }
      }
    };
  } catch (err) {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    throw err;
  }
}

test('mouse defaults retain existing movement', () => {
  const f = fixture();
  try {
    assert.equal(Number(f.$('mouseSensitivity').value), 100);
    assert.equal(f.$('invertMouseY').checked, false);
    f.mouse(10, 20);
    assert.equal(f.ctx.yaw, -0.03);
    assert.equal(f.ctx.pitch, -0.06);
  } finally {
    f.restore();
  }
});

test('mouse preferences persist and apply to mouse but not touch', () => {
  const f = fixture({ saved: '{"sensitivity":200,"invertY":true}' });
  try {
    assert.equal(f.$('mouseSensitivityValue').textContent, '200 %');
    f.mouse(10, 20);
    assert.equal(f.ctx.yaw, -0.06);
    assert.equal(f.ctx.pitch, 0.12);
    f.$('mouseSensitivity').value = '150';
    f.$('mouseSensitivity').oninput();
    f.$('invertMouseY').checked = false;
    f.$('invertMouseY').onchange();
    assert.deepEqual(f.saved(), { sensitivity: 150, invertY: false });
    f.ctx.yaw = f.ctx.pitch = 0;
    f.touch(10, 20);
    assert.equal(f.ctx.yaw, -0.03);
    assert.equal(f.ctx.pitch, -0.06);
  } finally {
    f.restore();
  }
});

test('storage blocked or invalid does not prevent mouse settings', () => {
  for (const options of [
    { blocked: true },
    { saved: 'malformed' },
    { saved: '{"sensitivity":"bad","invertY":"false"}' }
  ]) {
    const f = fixture(options);
    try {
      assert.equal(Number(f.$('mouseSensitivity').value), 100);
      assert.equal(f.$('invertMouseY').checked, false);
      f.$('invertMouseY').checked = true;
      f.$('invertMouseY').onchange();
      f.mouse(0, 10000);
      assert.equal(f.ctx.pitch, 1.45);
    } finally {
      f.restore();
    }
  }
});
