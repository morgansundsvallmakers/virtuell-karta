import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../js/diagnostics.js';

test('diagnostic panel averages complete frames and clears samples when toggled', (t) => {
  const button = { setAttribute() {} },
    details = { setAttribute() {} };
  const nodes = [];
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  globalThis.document = {
    createElement() {
      const node = {
        style: {},
        setAttribute() {},
        querySelector() {
          return {};
        }
      };
      nodes.push(node);
      return node;
    },
    body: { append() {} }
  };
  const ctx = {
    $(id) {
      return id === 'diagnosticsToggle' ? button : details;
    },
    renderer: {
      info: { render: { calls: 1, triangles: 10 }, memory: { geometries: 1, textures: 0 } },
      shadowMap: { enabled: false }
    },
    scene: { traverse() {} },
    modelCache: new Map(),
    placed: new Map(),
    doors: [],
    shadowMapUpdates: 0
  };
  init(ctx);
  const panel = nodes[0];
  const sample = (n) => ({
    physicsMs: n,
    cameraMs: n / 2,
    collisionMs: n / 2,
    collisionCalls: n * 10,
    renderMs: n * 2,
    otherMs: n / 2
  });
  assert.equal(ctx.diagnosticsFrame, null);
  button.onclick();
  ctx.diagnosticsFrame(0, sample(100)); // establishes interval; not counted
  ctx.diagnosticsFrame(500, sample(2));
  ctx.diagnosticsFrame(1000, sample(4));
  assert.match(panel.textContent, /2 FPS/);
  assert.match(panel.textContent, /Fysik: 3,0 ms/);
  assert.match(panel.textContent, /kamera\/vy: 1,5 ms/);
  assert.match(panel.textContent, /Varav kapselkollision: 1,5 ms \(30 anrop\)/);
  assert.match(panel.textContent, /Rendering \(CPU\): 6,0 ms/);
  button.onclick();
  assert.equal(ctx.diagnosticsFrame, null);
  button.onclick();
  ctx.diagnosticsFrame(2000, sample(200));
  ctx.diagnosticsFrame(3000, sample(1));
  assert.match(panel.textContent, /Fysik: 1,0 ms/);
});
