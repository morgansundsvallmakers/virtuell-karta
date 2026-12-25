// Scene lighting (environment step 2). One directional shadow map, optional.
// No geometry, collision or material data is added to a scene export.
const DOOR_SHADOW_INTERVAL_MS = 100;
const MODES = ['classic', 'auto', 'day', 'night'];
export function normalizeLighting(value) {
  const num = (n, fallback, min, max) => Number.isFinite(n)
    ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
  return {
    mode: MODES.includes(value?.mode) ? value.mode : 'classic',
    shadows: value?.shadows === true,
    quality: [512, 1024, 2048].includes(value?.quality) ? value.quality : 1024,
    azimuth: Number.isFinite(value?.azimuth) ? ((Math.round(value.azimuth) % 360) + 360) % 360 : 55,
    elevation: num(value?.elevation, 42, 15, 75)
  };
}

export function effectiveMode(mode, background) {
  return mode === 'auto' ? (background === 'night' ? 'night' : 'day') : mode;
}

// Fit the orthographic directional shadow camera to all eight corners of
// the base world's bounding box, including towers, roofs and ground.
export function shadowFrame(bounds, azimuth, elevation) {
  const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180;
  const direction = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  const right = [Math.cos(a), 0, -Math.sin(a)];
  const up = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const min = bounds?.min || { x: -5, y: -1, z: -5 };
  const max = bounds?.max || { x: 5, y: 5, z: 5 };
  const half = ['x', 'y', 'z'].map(k => Math.max(.01, (max[k] - min[k]) / 2));
  const center = ['x', 'y', 'z'].map(k => (max[k] + min[k]) / 2);
  const projection = v => v.reduce((sum, n, i) => sum + Math.abs(n) * half[i], 0);
  const w = projection(right), h = projection(up), d = projection(direction);
  const padding = Math.max(1, Math.max(w, h) * .04);
  const distance = d + padding + 5;
  return {
    direction, right, up, center, distance,
    position: center.map((v, i) => v + direction[i] * distance),
    halfWidth: w + padding, halfHeight: h + padding,
    near: Math.max(.1, distance - d - padding), far: distance + d + padding
  };
}

// A fully blended window/preview is not an opaque blocker. Alpha-tested
// foliage remains supported. Preserve the material itself, including GLB colors.
export function markShadowRoot(root) {
  root?.traverse(o => {
    if (!o.isMesh) return;
    const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
    const solid = mats.length > 0 && mats.every(m =>
      (!m.transparent || m.alphaTest > 0) && !(m.transmission > 0) && m.opacity !== 0
    );
    o.castShadow = solid;
    o.receiveShadow = solid && mats.some(m => !m.isMeshBasicMaterial);
  });
}

export function init(ctx) {
  const { THREE, renderer, lights: { ambient, hemi, sun, fill } } = ctx;
  const select = ctx.$('lightingMode'), shadows = ctx.$('lightingShadows'),
    quality = ctx.$('lightingQuality'), qualityRow = ctx.$('lightingQualityRow'),
    azimuth = ctx.$('lightingAzimuth'), azimuthRow = ctx.$('lightingAzimuthRow'),
    elevation = ctx.$('lightingElevation'), elevationRow = ctx.$('lightingElevationRow'),
    azimuthValue = ctx.$('lightingAzimuthValue'), elevationValue = ctx.$('lightingElevationValue'),
    brightness = ctx.$('brightness'), note = ctx.$('lightingNote');
  let settings = normalizeLighting(), background = 'gray';
  let fittedBounds = null;
  let frameKey = '';
  let mapSize = 0;
  let enabled = false;
  let doorShadowDirty = false;
  let lastShadowUpdate = -Infinity;

  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The world-space shadow camera does not follow the viewer. Reuse its
  // depth map until a caster, the light direction or the shadow setup changes.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = false;
  ctx.shadowMapUpdates = 0;
  function invalidateShadows() {
    if (!renderer.shadowMap.enabled) return;
    renderer.shadowMap.needsUpdate = true;
    sun.shadow.needsUpdate = true;
  }
  // During a swing the visual pose and collision stay fully responsive, but
  // the expensive shadow pass is limited to 10 Hz. Always flush the final
  // accepted pose (including a door that stops against the player).
  function finishDoorShadows() {
    if (doorShadowDirty) invalidateShadows();
  }
  function invalidateDoorShadows(final = false) {
    if (!renderer.shadowMap.enabled) return;
    doorShadowDirty = true;
    if (final) finishDoorShadows();
  }
  ctx.canvas?.addEventListener('webglcontextrestored', invalidateShadows);
  function renderFrame(now = performance.now()) {
    if (doorShadowDirty && now - lastShadowUpdate >= DOOR_SHADOW_INTERVAL_MS) {
      invalidateShadows();
    }
    const pending = renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate;
    renderer.render(ctx.scene, ctx.camera);
    // Three resets needsUpdate after processing the shadow pass. Several
    // invalidations in a physics frame are coalesced into a single pass.
    if (pending && !renderer.shadowMap.needsUpdate) {
      ctx.shadowMapUpdates++;
      doorShadowDirty = false;
      lastShadowUpdate = now;
    }
  }
  ctx.scene.add(sun.target);

  function sync() {
    const disabled = !ctx.sceneRecord;
    select.disabled = shadows.disabled = quality.disabled = azimuth.disabled = elevation.disabled = disabled;
    select.value = settings.mode;
    shadows.checked = settings.shadows;
    quality.value = String(settings.quality);
    azimuth.value = String(settings.azimuth);
    elevation.value = String(settings.elevation);
    azimuthValue.textContent = settings.azimuth + '°';
    elevationValue.textContent = settings.elevation + '°';
    qualityRow.hidden = !settings.shadows;
    azimuthRow.hidden = elevationRow.hidden = settings.mode === 'classic';
  }

  function releaseMap() {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }

  function applyLights(next = settings) {
    const mode = effectiveMode(next.mode, background);
    const value = Number(brightness.value) || 1.5;
    const factor = Math.min(2, Math.max(1/3, value / 1.5));
    const set = (light, color, intensity) => {
      light.color.setHex(color);
      light.intensity = intensity;
    };
    if (mode === 'classic') {
      // Exactly the previous light colors/intensities and brightness behavior.
      set(ambient, 0xffffff, value);
      set(hemi, 0xffffff, value);
      hemi.groundColor.setHex(0xcac5bb);
      set(sun, 0xffffff, 1);
      set(fill, 0xfff4e3, 2 * value);
    } else if (mode === 'day') {
      set(ambient, 0xffffff, .18 * factor);
      set(hemi, 0xdce9ff, .80 * factor);
      hemi.groundColor.setHex(0xb8a78d);
      set(sun, 0xfff1d8, 3.0 * factor);
      set(fill, 0xfff4e3, .50 * factor);
    } else {
      set(ambient, 0xb7c9ef, .12 * factor);
      set(hemi, 0x8eacf2, .30 * factor);
      hemi.groundColor.setHex(0x756e80);
      set(sun, 0xaac7ff, .38 * factor);
      set(fill, 0xd9e4ff, .23 * factor);
    }

    const a = mode === 'classic' ? Math.atan2(6, 4) * 180 / Math.PI : next.azimuth;
    const e = mode === 'classic' ? Math.atan2(12, Math.hypot(6, 4)) * 180 / Math.PI : next.elevation;
    const on = next.shadows && !!ctx.world;
    const size = Math.min(next.quality, renderer.capabilities.maxTextureSize);
    if (enabled !== on || (on && size !== mapSize)) {
      releaseMap();
      enabled = on;
      mapSize = on ? size : 0;
      renderer.shadowMap.enabled = on;
      sun.castShadow = on;
      if (on) sun.shadow.mapSize.set(size, size);
      renderer.shadowMap.needsUpdate = false;
      doorShadowDirty = false;
      lastShadowUpdate = -Infinity;
      invalidateShadows();
    }
    const key = [a, e, mapSize].join(':');
    if (fittedBounds !== ctx.bounds || frameKey !== key) {
      fittedBounds = ctx.bounds;
      frameKey = key;
      const frame = shadowFrame(ctx.bounds, a, e);
      sun.position.set(...frame.position);
      sun.target.position.set(...frame.center);
      const c = sun.shadow.camera;
      c.left = -frame.halfWidth;
      c.right = frame.halfWidth;
      c.bottom = -frame.halfHeight;
      c.top = frame.halfHeight;
      c.near = frame.near;
      c.far = frame.far;
      c.updateProjectionMatrix();
      sun.shadow.bias = -.00012;
      sun.shadow.normalBias = Math.min(.09, Math.max(.008,
        2 * Math.max(frame.halfWidth, frame.halfHeight) / (mapSize || 1024) * .35));
      invalidateShadows();
    }
  }

  function apply(next) {
    settings = normalizeLighting(next);
    applyLights();
    sync();
  }

  function restoreLighting() {
    note.textContent = '';
    apply(ctx.sceneRecord?.lighting);
    if (ctx.sceneRecord?.lighting !== undefined) ctx.sceneRecord.lighting = settings;
  }

  async function update(change) {
    if (ctx.busy || !ctx.sceneRecord) { apply(settings); return; }
    await ctx.guard(async () => {
      const previous = settings, saved = ctx.sceneRecord.lighting;
      try {
        apply({ ...settings, ...change });
        ctx.sceneRecord.lighting = settings;
        await ctx.persist();
        note.textContent = 'Belysningen sparad i den här scenen.';
      } catch (e) {
        if (saved === undefined) delete ctx.sceneRecord.lighting;
        else ctx.sceneRecord.lighting = saved;
        apply(previous);
        note.textContent = e.message || String(e);
        throw e;
      }
    });
  }

  select.onchange = () => update({ mode: select.value });
  shadows.onchange = () => update({ shadows: shadows.checked });
  quality.onchange = () => update({ quality: Number(quality.value) });
  azimuth.oninput = () => {
    if (ctx.busy) { apply(settings); return; }
    azimuthValue.textContent = azimuth.value + '°';
    applyLights(normalizeLighting({ ...settings, azimuth: Number(azimuth.value) }));
  };
  elevation.oninput = () => {
    if (ctx.busy) { apply(settings); return; }
    elevationValue.textContent = elevation.value + '°';
    applyLights(normalizeLighting({ ...settings, elevation: Number(elevation.value) }));
  };
  azimuth.onchange = () => update({ azimuth: Number(azimuth.value) });
  elevation.onchange = () => update({ elevation: Number(elevation.value) });
  brightness.oninput = () => applyLights();

  Object.assign(ctx, {
    markShadowRoot(root) { markShadowRoot(root); invalidateShadows(); },
    invalidateShadows,
    invalidateDoorShadows,
    finishDoorShadows,
    renderFrame,
    restoreLighting,
    setLightingBackground(mode) { background = mode; applyLights(); }
  });
  apply(settings);
}
