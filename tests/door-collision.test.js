import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Octree } from 'three/addons/math/Octree.js';
import { init as initDoors } from '../js/doors.js';
import { init as initCollision, capsuleOverlapsBounds } from '../js/collision.js';

function setup(t, parentScale = [1, 1, 1]) {
  const original = globalThis.addEventListener;
  globalThis.addEventListener = () => {};
  t.after(() => {
    if (original === undefined) delete globalThis.addEventListener;
    else globalThis.addEventListener = original;
  });
  let builds = 0;
  class CountedOctree extends Octree {
    fromGraphNode(node) {
      builds++;
      return super.fromGraphNode(node);
    }
  }
  const parent = new THREE.Group(),
    node = new THREE.Group();
  parent.position.set(3, 0.7, -4);
  parent.rotation.y = 0.35;
  parent.scale.fromArray(parentScale);
  node.position.set(1, 0, 1.5);
  node.rotation.y = 0.27;
  node.userData.openAngleDeg = 100;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.1, 0.07));
  leaf.position.set(0.525, 1.05, 0);
  node.add(leaf);
  parent.add(node);
  const ctx = {
    THREE,
    Capsule,
    Octree: CountedOctree,
    player: new Capsule(),
    doors: [],
    placed: new Map(),
    tree: {
      capsuleIntersect() {
        return false;
      }
    },
    $() {
      return {};
    },
    status() {}
  };
  initDoors(ctx);
  initCollision(ctx);
  const door = ctx.makeDoor(node);
  ctx.refreshDoor(door);
  ctx.doors.push(door);
  return { ctx, door, leaf, builds: () => builds };
}
function capsuleAt(node, x, z, radius = 0.18) {
  const start = new THREE.Vector3(x, 0.43, z).applyMatrix4(node.matrixWorld);
  const end = new THREE.Vector3(x, 1.38, z).applyMatrix4(node.matrixWorld);
  return new Capsule(start, end, radius);
}
function approx(a, b, tolerance = 1e-6) {
  assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
}
test('rotating a door reuses its octree and matches a rebuilt tree at translated/rotated world poses', (t) => {
  for (const parentScale of [
    [1, 1, 1],
    [1.5, 1.5, 1.5]
  ]) {
    const { ctx, door, builds } = setup(t, parentScale),
      reference = door.oct;
    for (const angle of [0, 0.17, 0.55, 1.1, door.open, -0.7]) {
      door.angle = angle;
      ctx.refreshDoor(door);
      assert.equal(door.oct, reference);
      const old = new Octree().fromGraphNode(door.node);
      for (const z of [-0.12, 0.12, -0.6, 0.6]) {
        const capsule = capsuleAt(door.node, 0.41, z);
        const snapshot = capsule.clone();
        const a = ctx.doorCollision(door, capsule),
          b = old.capsuleIntersect(capsule);
        assert.equal(!!a, !!b);
        if (b) {
          approx(a.depth, b.depth);
          approx(a.normal.distanceTo(b.normal), 0);
        }
        assert.deepEqual(capsule, snapshot);
      }
    }
    assert.equal(builds(), 1);
  }
});
test('nonuniform parent scale uses the exact world-space fallback when rotation shears', (t) => {
  const { ctx, door, builds } = setup(t, [2, 1, 0.6]);
  const reference = door.oct;
  door.angle = 0.7;
  ctx.refreshDoor(door);
  assert.equal(door.collisionScale, 0);
  assert.notEqual(door.oct, reference);
  const old = new Octree().fromGraphNode(door.node);
  const capsule = capsuleAt(door.node, 0.41, 0.13);
  assert.deepEqual(ctx.doorCollision(door, capsule), old.capsuleIntersect(capsule));
  door.angle = 0;
  ctx.refreshDoor(door);
  assert.equal(door.oct, reference);
  assert.equal(builds(), 2);
});
test('far-away object and door trees are skipped, nearby collisions are retained', (t) => {
  const { ctx, door } = setup(t);
  const original = door.oct.capsuleIntersect.bind(door.oct);
  let queries = 0;
  door.oct.capsuleIntersect = (c) => {
    queries++;
    return original(c);
  };
  const far = new Capsule(new THREE.Vector3(100, 0, 100), new THREE.Vector3(100, 1, 100), 0.2);
  let objectQueries = 0;
  ctx.placed.set('far', {
    oct: {
      bounds: door.bounds.clone(),
      capsuleIntersect() {
        objectQueries++;
        return false;
      }
    }
  });
  assert.equal(ctx.collision(far), false);
  assert.equal(queries, 0);
  assert.equal(objectQueries, 0);
  const near = capsuleAt(door.node, 0.42, 0.12);
  assert.ok(ctx.collision(near));
  assert.equal(queries, 1);
  assert.equal(objectQueries, 1);
  assert.equal(capsuleOverlapsBounds(near, undefined), true);
  assert.equal(capsuleOverlapsBounds(near, new THREE.Box3()), false);
});
test('door stops on actual player contact and resumes when player moves away', (t) => {
  const { ctx, door, builds } = setup(t);
  door.target = door.open;
  door.angle = 0.5;
  ctx.refreshDoor(door);
  ctx.player = capsuleAt(door.node, 0.8, -0.12);
  door.angle = 0;
  ctx.refreshDoor(door);
  assert.equal(ctx.doorCollision(door, ctx.player), false);
  for (let i = 0; i < 100; i++) ctx.animateDoors(1 / 480);
  assert.ok(door.blocked);
  assert.ok(door.angle < door.open);
  assert.equal(ctx.doorCollision(door, ctx.player), false);
  ctx.player.translate(new THREE.Vector3(30, 0, 0));
  for (let i = 0; i < 500; i++) ctx.animateDoors(1 / 480);
  assert.equal(door.angle, door.open);
  assert.equal(door.blocked, false);
  assert.equal(builds(), 1);
});
