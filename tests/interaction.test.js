import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { init as interaction } from '../js/interaction.js';
import { init as doors } from '../js/doors.js';
import { init as variants } from '../js/variants.js';
import { initPlacement } from '../js/placement.js';

function box() {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.5), new THREE.MeshBasicMaterial());
  mesh.position.y = 1;
  group.add(mesh);
  group.userData.variantNames = ['alternativ'];
  return group;
}

function fixture() {
  const elements = new Map(),
    released = [],
    saved = [];
  const $ = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        style: {},
        hidden: false,
        value: '',
        setAttribute() {},
        classList: { contains: () => true },
        click() {},
        scrollIntoView() {}
      });
    return elements.get(id);
  };
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera();
  const world = new THREE.Group(),
    objectRoot = new THREE.Group();
  scene.add(world, objectRoot, camera);
  const model = { id: 'm', name: 'Föremål', portable: true, placementType: 'floor' };
  const node = box();
  objectRoot.add(node);
  const item = {
    id: 'i',
    modelId: 'm',
    position: [0, 0, -2],
    rotation: 0,
    variant: 1,
    node,
    oct: {}
  };
  const ctx = {
    THREE,
    $,
    scene,
    camera,
    world,
    objectRoot,
    mode: 'walk',
    sceneRecord: { id: 's' },
    placed: new Map([[item.id, item]]),
    models: new Map([[model.id, model]]),
    busy: false,
    pending: null,
    building: false,
    placement: null,
    player: { start: new THREE.Vector3(10, 0, 10), end: new THREE.Vector3(10, 1, 10) },
    radius: 0.19,
    objectRay: new THREE.Raycaster(),
    doors: [],
    modelName: () => 'Föremål',
    isPortable: (m) => m?.portable,
    placementType: (m) => m?.placementType || 'floor',
    useTarget: () => null,
    status() {},
    syncPortable() {},
    acquireModel: async () => box(),
    releaseModel: (n) => {
      released.push(n);
      n.removeFromParent();
    },
    refreshObject: (i) => {
      i.node.position.fromArray(i.position);
      i.oct = {};
    },
    persist: async () =>
      saved.push(
        [...ctx.placed.values()].map(({ id, position, rotation, variant }) => ({
          id,
          position: [...position],
          rotation,
          variant
        }))
      ),
    uid: () => 'new',
    makeInstance: async (record) => {
      ctx.placed.set(record.id, { ...record, node: box() });
    },
    GLTFLoader: class {
      async parseAsync() {
        return { scene: box() };
      }
    },
    disposeGraph() {},
    asset: async () => model
  };
  variants(ctx);
  // Supply deterministic ray hits for the UI tests; actual box calculations use Three.js.
  let hit = { object: node.children[0], distance: 1 };
  ctx.objectRay.intersectObjects = () => (hit ? [hit] : []);
  const previous = globalThis.addEventListener;
  globalThis.addEventListener = () => {};
  try {
    interaction(ctx);
  } finally {
    globalThis.addEventListener = previous;
  }
  return {
    ctx,
    item,
    model,
    released,
    saved,
    setHit: (h) => {
      hit = h;
    },
    $
  };
}

test('portable object is picked up; cancel restores its original position, state and collision', async () => {
  const { ctx, item, released, $ } = fixture();
  await $('objectAction').onclick();
  assert.equal(ctx.pending.original, item);
  assert.equal(ctx.pending.variant, 1);
  assert.equal(item.node.visible, false);
  assert.equal(item.oct, null);
  ctx.useHeld();
  assert.equal(ctx.pending.variant, 0);
  assert.equal(item.variant, 1);
  ctx.cancelObject();
  assert.equal(ctx.pending, null);
  assert.equal(item.node.visible, true);
  assert.ok(item.oct);
  assert.deepEqual(item.position, [0, 0, -2]);
  assert.equal(released.length, 2);
});

test('holding does not disable E, and hidden targets do not show an outline', async () => {
  const { ctx, item, $, setHit, model } = fixture();
  await $('objectAction').onclick();
  model.hiddenInteraction = true;
  ctx.useTarget = () => ({ item, node: item.node });
  setHit(null);
  ctx.updateInteraction();
  assert.equal($('doorAction').disabled, false);
  assert.equal($('objectAction').disabled, false); // F may arm placement anywhere
  await $('objectAction').onclick();
  ctx.updateInteraction();
  assert.equal($('objectAction').disabled, true); // cannot confirm without valid surface
  assert.equal($('doorAction').disabled, false);
  assert.equal(ctx.pending.ghost.visible, false);
  assert.equal(
    ctx.scene.children.find((n) => n.isBoxHelper || n.type === 'BoxHelper').visible,
    false
  );
});

test('placement saves rotation and changed held material state', async () => {
  const { ctx, item, saved, $, setHit } = fixture();
  await $('objectAction').onclick();
  ctx.useHeld();
  await $('objectAction').onclick(); // visitor: enable placement first
  $('rotateHeld').onclick();
  setHit({
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 0, -2),
    face: { normal: new THREE.Vector3(0, 1, 0) }
  });
  await $('objectAction').onclick();
  assert.equal(ctx.pending, null);
  assert.deepEqual(item.position, [3, 0, -2]);
  assert.equal(item.rotation, Math.PI / 12);
  assert.equal(item.variant, 0);
  assert.equal(saved.length, 1);
});

for (const [type, normal, point, axis, side] of [
  ['floor', [0, 1, 0], [3, 0, 3], 'y', 'min'],
  ['wall', [1, 0, 0], [3, 1, 3], 'x', 'min'],
  ['ceiling', [0, -1, 0], [3, 3, 3], 'y', 'max']
]) {
  test('bounding box snaps to ' + type, () => {
    const { ctx } = fixture(),
      ghost = box(),
      hand = box();
    ctx.pending = {
      ghost,
      hand,
      placementType: type,
      rotation: Math.PI / 12,
      boundsByRotation: new Map(),
      ghostMaterial: new THREE.MeshBasicMaterial()
    };
    ctx.objectRay.ray.direction.set(...normal).negate();
    const hit = {
      object: new THREE.Object3D(),
      point: new THREE.Vector3(...point),
      face: { normal: new THREE.Vector3(...normal) }
    };
    assert.equal(initPlacement(ctx, { rayHit: () => hit }).updatePlacement(), true);
    const bounds = new THREE.Box3().setFromObject(ghost);
    assert.ok(Math.abs(bounds[side][axis] - hit.point[axis]) < 1e-8);
  });
}

test('visitor cannot import or pick up fixed objects; build mode can', async () => {
  const { ctx, model, $ } = fixture();
  model.portable = false;
  await $('objectAction').onclick();
  assert.equal(ctx.pending, null);
  let clicked = 0;
  $('objectFile').click = () => clicked++;
  $('importObjectButton').onclick();
  assert.equal(clicked, 0);
  $('buildMode').onclick();
  $('importObjectButton').onclick();
  assert.equal(clicked, 1);
  $('objectFile').files = [{ name: 'a.glb', arrayBuffer: async () => new ArrayBuffer(4) }];
  await $('objectFile').onchange();
  assert.equal($('importChoice').hidden, false);
  await $('importPlace').onclick();
  assert.ok(ctx.pending);
  assert.equal($('importChoice').hidden, true);
});

test('E opens door while carrying, and still switches material variants', async () => {
  const { ctx, item, $ } = fixture();
  // Actual door target resolution using a real raycaster.
  const door = box();
  door.position.z = -1.5;
  ctx.world.add(door);
  const d = { node: door, closed: 0, open: 1, target: 0, angle: 0, range: 2.2 };
  ctx.doors = [d];
  const previous = globalThis.addEventListener;
  globalThis.addEventListener = () => {};
  try {
    doors(ctx);
  } finally {
    globalThis.addEventListener = previous;
  }
  await $('objectAction').onclick();
  assert.ok(ctx.pending);
  // Aim through the door at a height within the mesh.
  ctx.camera.position.y = 1;
  ctx.camera.updateMatrixWorld(true);
  assert.equal(ctx.useTarget()?.door, d);
  $('doorAction').onclick();
  assert.equal(d.target, 1);
  let persisted = 0;
  ctx.persist = async () => persisted++;
  const another = { node: box(), variant: 0 };
  await ctx.toggleVariant(another);
  assert.equal(another.variant, 1);
  assert.equal(persisted, 1);
});

test('visitor carries without preview; F enables preview, Esc cancels it, F confirms', async () => {
  const { ctx, item, $, setHit, saved } = fixture();
  await $('objectAction').onclick();
  setHit({
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 0, -2),
    face: { normal: new THREE.Vector3(0, 1, 0) }
  });
  ctx.updateInteraction();
  assert.equal(ctx.pending.placing, false);
  assert.equal(ctx.pending.ghost.visible, false);
  assert.equal($('objectAction').disabled, false);
  await $('objectAction').onclick();
  assert.equal(ctx.pending.placing, true);
  assert.equal(ctx.pending.ghost.visible, true);
  assert.equal(saved.length, 0);
  $('cancelHeld').onclick();
  assert.equal(ctx.pending.placing, false);
  assert.equal(ctx.pending.ghost.visible, false);
  assert.equal(item.node.visible, false);
  assert.equal(ctx.placement, null);
  await $('objectAction').onclick();
  await $('objectAction').onclick();
  assert.equal(ctx.pending, null);
  assert.equal(saved.length, 1);
});
test('build mode keeps direct placement preview and confirmation', async () => {
  const { ctx, $, setHit, saved } = fixture();
  $('buildMode').onclick();
  await $('objectAction').onclick();
  setHit({
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 0, -2),
    face: { normal: new THREE.Vector3(0, 1, 0) }
  });
  ctx.updateInteraction();
  assert.equal(ctx.pending.placing, true);
  assert.equal(ctx.pending.ghost.visible, true);
  await $('objectAction').onclick();
  assert.equal(ctx.pending, null);
  assert.equal(saved.length, 1);
});

test('wall preview faces outward on four walls and a diagonal wall, without a gap', () => {
  const { ctx } = fixture();
  const ghost = box();
  // Offset the pivot to match models exported from image contours.
  ghost.children[0].position.x = 0.5;
  ghost.children[0].position.z = -0.25;
  ctx.pending = {
    ghost,
    hand: box(),
    placementType: 'wall',
    rotation: 0,
    boundsByRotation: new Map(),
    ghostMaterial: new THREE.MeshBasicMaterial()
  };
  const hit = {
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 1, 3),
    face: { normal: new THREE.Vector3() }
  };
  const { updatePlacement } = initPlacement(ctx, { rayHit: () => hit });
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4]) {
    const n = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    // Also cover back-facing hits on double-sided materials and rotated walls.
    hit.object.rotation.y = yaw;
    hit.object.updateMatrixWorld(true);
    hit.face.normal.set(0, 0, -1);
    ctx.objectRay.ray.direction.copy(n).negate();
    assert.equal(updatePlacement(), true);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(ghost.quaternion);
    assert.ok(front.distanceTo(n) < 1e-8);
    const mesh = ghost.children[0];
    const vertices = mesh.geometry.attributes.position;
    let min = Infinity;
    for (let i = 0; i < vertices.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
      min = Math.min(min, v.sub(hit.point).dot(n));
    }
    assert.ok(Math.abs(min) < 1e-8);
    assert.equal(ctx.pending.hand.rotation.y, 0);
  }
  assert.equal(ctx.pending.boundsByRotation.size, 1);
});

test('moving wall objects resets offset; R follows new walls and confirmation saves absolute yaw', async () => {
  const { ctx, item, model, $, setHit, saved } = fixture();
  model.placementType = 'wall';
  item.rotation = Math.PI;
  $('buildMode').onclick();
  await $('objectAction').onclick();
  assert.equal(ctx.pending.rotation, 0);
  assert.equal(ctx.pending.hand.rotation.y, 0);
  // Cancellation leaves the original rotation intact.
  ctx.cancelObject();
  assert.equal(item.rotation, Math.PI);
  assert.equal(saved.length, 0);
  await $('objectAction').onclick();
  const hit = {
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 1, 3),
    face: { normal: new THREE.Vector3(1, 0, 0) }
  };
  setHit(hit);
  ctx.updateInteraction();
  assert.equal(ctx.pending.ghost.rotation.y, Math.PI / 2);
  $('rotateHeld').onclick();
  ctx.updateInteraction();
  assert.ok(Math.abs(ctx.pending.ghost.rotation.y - (Math.PI * 7) / 12) < 1e-8);
  hit.face.normal.set(-1, 0, 0);
  ctx.updateInteraction();
  const expected = -Math.PI / 2 + Math.PI / 12;
  assert.ok(Math.abs(ctx.pending.ghost.rotation.y - expected) < 1e-8);
  assert.equal(ctx.pending.hand.rotation.y, Math.PI / 12);
  await $('objectAction').onclick();
  assert.equal(ctx.pending, null);
  assert.equal(item.rotation, expected);
  assert.equal(saved[0][0].rotation, expected);
});

test('new wall object saves the automatically aligned rotation', async () => {
  const { ctx, model, $, setHit, saved } = fixture();
  model.placementType = 'wall';
  $('buildMode').onclick();
  $('modelList').value = model.id;
  await $('placeObject').onclick();
  setHit({
    object: new THREE.Object3D(),
    point: new THREE.Vector3(3, 1, 3),
    face: { normal: new THREE.Vector3(-1, 0, 0) }
  });
  await $('objectAction').onclick();
  assert.equal(ctx.placed.get('new').rotation, -Math.PI / 2);
  assert.equal(saved[0].find((o) => o.id === 'new').rotation, -Math.PI / 2);
});
