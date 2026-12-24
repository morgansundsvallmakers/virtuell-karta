import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
const $ = (id) => document.getElementById(id),
  status = (t) => ($('status').textContent = t);
$('panelToggle').onclick = () => {
  const closed = $('panel').classList.toggle('collapsed');
  $('panelToggle').textContent = closed ? 'Verktyg ▾' : 'Dölj verktyg ▴';
  $('panelToggle').setAttribute('aria-expanded', String(!closed));
};
import { init as init_renderer } from './renderer.js?v=lighting1';
import { init as init_storage } from './storage.js?v=radiation1';
import { init as init_collision } from './collision.js?v=refactor1';
import { init as init_player } from './player.js?v=shadowcache1';
import { init as init_doors } from './doors.js?v=local-lights3';
import { init as init_controls } from './controls.js?v=mouse1';
import { init as init_world } from './world.js?v=lighting1';
import { init as init_variants } from './variants.js?v=lighting1';
import { init as init_cache } from './model-cache.js?v=local-lights4';
import { init as init_objects } from './objects.js?v=local-lights1';
import { init as init_library } from './library.js?v=local-lights3';
import { init as init_localLights } from './local-lights.js?v=local-lights3';
import { init as init_lighting } from './lighting.js?v=shadowcache1';
import { init as init_environment } from './environment.js?v=lighting1';
import { init as init_scenes } from './scenes.js?v=local-lights3';
import { init as init_interaction } from './interaction.js?v=local-lights3';
import { init as init_radiation } from './radiation.js?v=carry1';
import { init as init_testLamp } from './test-lamp.js?v=local-lights3';
import { init as init_modelProperties } from './model-properties.js?v=local-lights3';
import { init as init_diagnostics } from './diagnostics.js?v=shadowcache1';
const ctx = {
  THREE,
  GLTFLoader,
  OrbitControls,
  Octree,
  Capsule,
  $,
  status,
  world: null,
  tree: null,
  bounds: null,
  spawn: new THREE.Vector3(),
  mode: 'walk',
  yaw: 0,
  pitch: 0,
  vy: 0,
  grounded: false,
  roofs: [],
  doors: [],
  jumpQueued: false,
  models: new Map(),
  placed: new Map(),
  sceneRecord: null,
  selected: null,
  pending: null,
  busy: false,
  building: false,
  aimed: null,
  placement: null,
  objectRay: new THREE.Raycaster(),
  uid: () => crypto.randomUUID()
};
init_renderer(ctx);
init_storage(ctx);
init_collision(ctx);
init_player(ctx);
init_doors(ctx);
init_controls(ctx);
init_world(ctx);
init_variants(ctx);
init_cache(ctx);
init_objects(ctx);
init_localLights(ctx);
init_library(ctx);
init_lighting(ctx);
init_environment(ctx);
init_scenes(ctx);
init_interaction(ctx);
init_modelProperties(ctx);
init_testLamp(ctx);
init_radiation(ctx);
init_diagnostics(ctx);
ctx.info();
let last = performance.now();
ctx.renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (ctx.world && ctx.mode === 'walk') {
    for (let i = 0; i < 8; i++) {
      ctx.animateDoors(dt / 8);
      ctx.step(dt / 8);
    }
  } else if (ctx.mode === 'overview') ctx.orbit.update();
  ctx.updateInteraction();
  ctx.updateRadiation(now);
  ctx.renderFrame();
  ctx.diagnosticsFrame?.(now);
});
addEventListener('resize', () => {
  ctx.camera.aspect = innerWidth / innerHeight;
  ctx.camera.updateProjectionMatrix();
  ctx.renderer.setSize(innerWidth, innerHeight);
});
ctx.startScene(new URLSearchParams(location.search));

