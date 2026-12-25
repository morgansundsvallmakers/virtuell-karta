import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Octree } from 'three/addons/math/Octree.js';
import { init as initObjects } from '../js/objects.js';
import { init as initCache } from '../js/model-cache.js';
import { init as initCollision } from '../js/collision.js';
import { boxCollision, normalizeCollisionType } from '../js/collision-shapes.js';

function count(oct) {
  const unique = new Set();
  function visit(o) {
    for (const tri of o.triangles) unique.add(tri);
    for (const child of o.subTrees) visit(child);
  }
  if (oct) visit(oct);
  return unique.size;
}
function capsule(x, z, y = 0.3) {
  return new Capsule(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 0.8, z), 0.19);
}
function vertices(oct) {
  const b = new THREE.Box3();
  function visit(node) {
    for (const t of node.triangles) for (const p of [t.a, t.b, t.c]) b.expandByPoint(p);
    for (const child of node.subTrees) visit(child);
  }
  visit(oct);
  return b;
}

test('normalization preserves box and none; legacy/invalid values remain detailed', () => {
  for (const type of [undefined, null, {}, 'wall', 'detailed'])
    assert.equal(normalizeCollisionType(type), 'detailed');
  assert.equal(normalizeCollisionType('none'), 'none');
  assert.equal(normalizeCollisionType('box'), 'box');
});

test('12 triangles form an oriented box even for flat geometry, with no scene node', () => {
  const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 2, 0));
  const matrix = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(3, 0, 5);
  const oct = boxCollision({ THREE, Octree }, bounds, matrix);
  assert.equal(count(oct), 12);
  const b = vertices(oct);
  assert.ok(Math.abs(b.min.x - 2.99) < 1e-6);
  assert.ok(Math.abs(b.max.z - 6) < 1e-6);
  assert.ok(oct.capsuleIntersect(capsule(3.1, 5)));
  assert.equal(oct.capsuleIntersect(capsule(3.6, 5)), false);
});

function setup() {
  const model = { id: 'm', kind: 'object', name: 'Decoration' };
  const ctx = {
    THREE,
    Octree,
    models: new Map([
      ['m', model],
      ['other', { id: 'other' }]
    ]),
    scene: new THREE.Scene(),
    placed: new Map(),
    tree: {
      capsuleIntersect() {
        return false;
      }
    },
    doors: [],
    GLTFLoader: class {
      async parseAsync() {
        const scene = new THREE.Group();
        // Two separate thin columns: the bounds include the empty middle.
        for (const x of [-0.9, 0.9]) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2, 2, 2, 2));
          mesh.position.set(x, 4, 0);
          scene.add(mesh);
        }
        return { scene, parser: { json: {} } };
      }
    },
    modelData: async () => new ArrayBuffer(8),
    prepareVariants: async () => [],
    copyVariants() {},
    variantMaterials: () => [],
    applyVariant() {},
    cancelObject() {}
  };
  initCache(ctx);
  initObjects(ctx);
  initCollision(ctx);
  return { ctx, model };
}
const make = (ctx, id, modelId, x, rotation = 0) =>
  ctx.makeInstance({ id, modelId, position: [x, 0, 0], rotation });

test('placed model and duplicates change collision only after applying prepared replacements', async () => {
  const { ctx, model } = setup();
  const a = await make(ctx, 'a', 'm', 0),
    b = await make(ctx, 'b', 'm', 5, Math.PI / 2);
  const other = await make(ctx, 'other', 'other', 10);
  const old = a.oct,
    oldOther = other.oct,
    graph = a.node.children[0];
  assert.ok(count(a.oct) > 12);
  assert.equal(ctx.collision(capsule(0, 0.23)), false);
  const apply = ctx.prepareModelCollision('m', 'box');
  assert.equal(a.oct, old);
  model.collisionType = 'box';
  apply();
  assert.equal(count(a.oct), 12);
  assert.equal(count(b.oct), 12);
  assert.equal(other.oct, oldOther);
  assert.equal(a.node.children[0], graph);
  assert.ok(ctx.collision(capsule(0, 0.23)));
  assert.ok(ctx.collision(capsule(5.23, 0)));
  const c = await make(ctx, 'c', 'm', 15);
  assert.equal(count(c.oct), 12);
  c.position = [20, 1, 4];
  c.rotation = Math.PI / 2;
  ctx.refreshObject(c);
  const bounds = vertices(c.oct);
  assert.ok(Math.abs(bounds.min.y - 1) < 1e-6);
  assert.ok(Math.abs(bounds.max.z - 5) < 1e-6);
  model.collisionType = 'none';
  ctx.prepareModelCollision('m', 'none')();
  assert.equal(a.oct, null);
  assert.equal(b.oct, null);
  assert.equal(c.oct, null);
  assert.equal(ctx.collision(capsule(0, 0.23)), false);
  assert.equal(a.node.visible, true);
  assert.equal(other.oct, oldOther);
  model.collisionType = 'detailed';
  ctx.prepareModelCollision('m', 'detailed')();
  assert.equal(count(a.oct), count(old));
  assert.equal(ctx.collision(capsule(0, 0.23)), false);
  ctx.removeInstance('a');
  assert.equal(a.oct, null);
});
