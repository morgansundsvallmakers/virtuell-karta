import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Octree } from 'three/addons/math/Octree.js';
import { init as initPlayer } from '../js/player.js';
import { init as initCollision } from '../js/collision.js';
import { runFrame } from '../js/frame.js';

function setup({ wall = false } = {}) {
  const elements = new Map(),
    world = new THREE.Group();
  function box(x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
    mesh.position.set(x, y, z);
    world.add(mesh);
  }
  box(0, -0.1, 0, 20, 0.2, 20);
  if (wall) box(0.31, 1, 0, 0.2, 3, 10);
  const ctx = {
    THREE,
    Capsule,
    world,
    mode: 'walk',
    tree: new Octree().fromGraphNode(world),
    doors: [],
    placed: new Map(),
    bounds: new THREE.Box3().setFromObject(world),
    spawn: new THREE.Vector3(0, 1.7, 0),
    camera: new THREE.PerspectiveCamera(),
    yaw: 0,
    pitch: 0,
    vy: 0,
    grounded: false,
    roofs: [],
    orbit: { update() {} },
    $(id) {
      if (!elements.has(id)) elements.set(id, { value: 'normal', style: {}, setAttribute() {} });
      return elements.get(id);
    },
    status() {},
    animateDoors() {},
    updateInteraction() {},
    updateRadiation() {},
    renderFrame() {}
  };
  initPlayer(ctx);
  initCollision(ctx);
  ctx.reset();
  return ctx;
}
function frame(ctx, dt = 1 / 60) {
  runFrame(ctx, 1000, dt);
}
function tick(ctx, n) {
  for (let i = 0; i < n; i++) frame(ctx);
}
function probes(ctx) {
  const original = ctx.collision;
  let calls = 0;
  ctx.collision = (c) => {
    if (c.radius === 0.08) calls++;
    return original(c);
  };
  return () => calls;
}

test('frame has eight physics substeps and one camera update before interactions', () => {
  const events = [],
    ctx = setup();
  const original = ctx.step,
    cam = ctx.updateCamera;
  ctx.animateDoors = (dt) => events.push(['door', dt]);
  ctx.step = (dt) => {
    events.push(['step', dt]);
    original(dt);
  };
  ctx.updateCamera = (dt) => {
    events.push(['camera', dt]);
    cam(dt);
  };
  ctx.updateInteraction = () => events.push(['interact']);
  ctx.updateRadiation = () => events.push(['radiation']);
  ctx.renderFrame = () => events.push(['render']);
  frame(ctx, 0.05);
  assert.deepEqual(events, [
    ...Array.from({ length: 8 }, () => [
      ['door', 0.05 / 8],
      ['step', 0.05 / 8]
    ]).flat(),
    ['camera', 0.05],
    ['interact'],
    ['radiation'],
    ['render']
  ]);
});

test('no lean probes during walking, sprinting, or when centered', () => {
  const ctx = setup(),
    count = probes(ctx);
  tick(ctx, 10);
  ctx.keys.add('KeyW');
  tick(ctx, 20);
  ctx.keys.add('ShiftLeft');
  tick(ctx, 20);
  assert.equal(count(), 0);
  assert.ok(ctx.player.start.z < -1);
  assert.equal(ctx.camera.position.x, ctx.player.end.x);
  assert.ok(ctx.camera.position.y <= ctx.player.end.y + ctx.player.radius);
});

test('lean is still swept against walls and decays smoothly to no probes', () => {
  const ctx = setup({ wall: true }),
    count = probes(ctx);
  tick(ctx, 10);
  ctx.keys.add('KeyT');
  tick(ctx, 12);
  assert.ok(count() > 0 && count() <= 12 * 8);
  assert.ok(ctx.camera.position.x > 0 && ctx.camera.position.x < 0.14);
  assert.ok(ctx.camera.rotation.z < 0);
  ctx.keys.delete('KeyT');
  tick(ctx, 12);
  assert.equal(ctx.camera.position.x, ctx.player.end.x);
  assert.equal(Math.abs(ctx.camera.rotation.z), 0);
  const centered = count();
  tick(ctx, 10);
  assert.equal(count(), centered);
});

test('bob remains downward-only and can be disabled; sprint increases amplitude', () => {
  const ctx = setup();
  tick(ctx, 10);
  ctx.keys.add('KeyW');
  function maxBob() {
    let max = 0;
    for (let i = 0; i < 50; i++) {
      frame(ctx);
      const offset = ctx.player.end.y + ctx.player.radius - ctx.camera.position.y;
      assert.ok(offset >= -1e-8);
      max = Math.max(max, offset);
    }
    return max;
  }
  const walk = maxBob();
  assert.ok(walk > 0.01 && walk <= 0.03);
  ctx.keys.add('ShiftLeft');
  assert.ok(maxBob() > walk);
  ctx.$('headBob').value = 'off';
  ctx.$('headBob').onchange();
  assert.equal(maxBob(), 0);
});

test('diagnostic timings and collision counts are opt-in and overview skips physics', (t) => {
  const ctx = setup();
  let time = 0;
  const timer = t.mock.method(performance, 'now', () => ++time);
  frame(ctx);
  assert.equal(timer.mock.callCount(), 0);
  let sample;
  ctx.diagnosticsFrame = (now, metrics) => {
    sample = metrics;
  };
  frame(ctx);
  assert.ok(sample.physicsMs > 0 && sample.cameraMs > 0 && sample.renderMs > 0);
  assert.ok(sample.collisionCalls >= 16);
  assert.ok(sample.collisionMs > 0 && sample.collisionMs <= sample.physicsMs + sample.cameraMs);
  assert.equal(ctx.frameMetrics, null);
  ctx.mode = 'overview';
  frame(ctx);
  assert.equal(sample.physicsMs, 0);
  assert.equal(sample.collisionCalls, 0);
  assert.equal(sample.collisionMs, 0);
  assert.ok(sample.cameraMs > 0);
  ctx.diagnosticsFrame = null;
  const calls = timer.mock.callCount();
  frame(ctx);
  assert.equal(timer.mock.callCount(), calls);
});
