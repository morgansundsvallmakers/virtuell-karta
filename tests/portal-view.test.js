import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { initPortalView } from '../js/portal-view.js';
import { init as playerInit } from '../js/player.js';
import { init as collisionInit } from '../js/collision.js';
import { Octree } from 'three/addons/math/Octree.js';

test('same-scene portal uses a transformed camera, restores renderer state, and crosses only once', () => {
  const scene = new THREE.Scene(),
    root = new THREE.Group(),
    world = new THREE.Group(),
    objectRoot = new THREE.Group();
  scene.add(root, world, objectRoot);
  const camera = new THREE.PerspectiveCamera(70, 1.5, 0.03, 1000);
  camera.position.set(0, 1.7, 0);
  const mat = new THREE.MeshBasicMaterial();
  const markers = new Map();
  function add(id, x, z, link, preview) {
    const node = new THREE.Group(),
      panel = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.03), mat);
    node.position.set(x, 1, z);
    node.add(panel);
    root.add(node);
    markers.set(id, {
      node,
      panel,
      portal: {
        id,
        position: [x, 1.74, z + 0.95],
        yaw: 0,
        preview,
        links: link ? [{ sceneId: 's', portalId: link }] : []
      }
    });
  }
  add('a', 0, -1, 'b', true);
  add('b', 5, -1, 'a', true);
  scene.updateMatrixWorld(true);
  let currentTarget = null,
    passes = 0,
    rendered;
  const renderer = {
    shadowMap: { needsUpdate: true },
    clippingPlanes: [],
    getRenderTarget() {
      return currentTarget;
    },
    setRenderTarget(v) {
      currentTarget = v;
    },
    render(_, cam) {
      passes++;
      rendered = cam.position.clone();
      assert.equal(root.visible, false);
      assert.equal(this.shadowMap.needsUpdate, false);
    }
  };
  const ctx = {
    THREE,
    renderer,
    camera,
    scene,
    world,
    objectRoot,
    mode: 'walk',
    sceneRecord: { id: 's' },
    player: new Capsule(new THREE.Vector3(0, 0.19, 0), new THREE.Vector3(0, 1.51, 0), 0.19),
    yaw: 0,
    arriveAt(position, yaw) {
      ctx.player.translate(
        new THREE.Vector3(position[0] - ctx.player.start.x, 0, position[2] - ctx.player.start.z)
      );
      ctx.yaw = yaw;
    },
    status() {}
  };
  const v = initPortalView(ctx, root, () => markers, mat);
  v.render();
  assert.equal(passes, 1);
  assert.ok(rendered.distanceTo(new THREE.Vector3(5, 1.7, -2)) < 1e-8);
  assert.equal(currentTarget, null);
  assert.equal(root.visible, true);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  assert.equal(renderer.clippingPlanes.length, 0);
  assert.ok(markers.get('a').panel.material.isShaderMaterial);
  v.crossing();
  ctx.player.translate(new THREE.Vector3(0, 0, -1.05));
  v.crossing();
  assert.equal(ctx.player.start.x, 5);
  assert.equal(ctx.yaw, Math.PI);
  v.crossing();
  assert.equal(ctx.player.start.x, 5);
  v.clear();
  assert.equal(markers.get('a').panel.material, mat);
});
test('arrival verifies standing room and floor with actual Three.js octree, retaining original spawn', () => {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20));
  floor.position.y = -0.1;
  group.add(floor);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 2));
  wall.position.set(4, 1, 0);
  group.add(wall);
  const elements = new Map(),
    ctx = {
      THREE,
      Capsule,
      world: group,
      tree: new Octree().fromGraphNode(group),
      placed: new Map(),
      doors: [],
      camera: new THREE.PerspectiveCamera(70),
      spawn: new THREE.Vector3(0, 1.74, 0),
      mode: 'walk',
      orbit: {},
      $(id) {
        if (!elements.has(id)) elements.set(id, { style: {}, setAttribute() {} });
        return elements.get(id);
      },
      status() {}
    };
  collisionInit(ctx);
  playerInit(ctx);
  ctx.arriveAt([2, 1.74, 0], 0.4);
  assert.equal(ctx.player.start.x, 2);
  assert.equal(ctx.spawn.x, 0);
  assert.throws(() => ctx.arriveAt([4, 1.74, 0]), /blockerad/);
  assert.throws(() => ctx.arriveAt([2, 5, 0]), /golv/);
  assert.equal(ctx.player.start.x, 2);
});
