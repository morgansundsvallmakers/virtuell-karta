// Local light sources. Model metadata describes a lamp; each placed instance
// owns its on/off state and runtime Three.js light. No local shadows yet.
const DEFAULT_COLOR = '#fff1d2';
const bounded = (value, fallback, min, max) => Number.isFinite(value)
  ? Math.max(min, Math.min(max, value)) : fallback;
const vector = (value, fallback) => Array.isArray(value) && value.length === 3 &&
  value.every(Number.isFinite) ? value.slice() : fallback.slice();

export function normalizeLight(value) {
  if (!value || !['point', 'spot'].includes(value.type)) return null;
  const position = vector(value.position, [0, .2, 0]).map(n => bounded(n, 0, -100, 100));
  const rawDirection = vector(value.direction, [0, -1, 0]).map(n => bounded(n, 0, -1e6, 1e6));
  const length = Math.hypot(...rawDirection);
  const direction = length > 1e-8 ? rawDirection.map(n => n / length) : [0, -1, 0];
  return {
    type: value.type,
    color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
      ? value.color.toLowerCase() : DEFAULT_COLOR,
    intensity: bounded(value.intensity, 30, 0, 2000),
    range: bounded(value.range, 8, .1, 50),
    position,
    direction,
    angle: bounded(value.angle, 45, 5, 85),
    penumbra: bounded(value.penumbra, .35, 0, 1),
    defaultOn: value.defaultOn === true
  };
}

export function instanceLightState(model, value) {
  const config = normalizeLight(model?.light);
  if (!config) return undefined;
  return typeof value === 'boolean' ? value : config.defaultOn;
}

export function init(ctx) {
  const { THREE } = ctx;
  const runtime = new WeakMap();

  function detachLocalLight(item) {
    const entry = runtime.get(item);
    if (!entry) return;
    item.node.remove(entry.light);
    if (entry.target) item.node.remove(entry.target);
    for (const {mesh, original, material} of entry.emitters || []) {
      if (mesh.material === material) mesh.material = original;
      material.dispose();
    }
    entry.light.dispose?.();
    runtime.delete(item);
  }

  function syncLocalLight(item) {
    const model = ctx.models.get(item.modelId);
    const config = normalizeLight(model?.light);
    const state = instanceLightState(model, item.lightOn);
    if (state === undefined) delete item.lightOn;
    else item.lightOn = state;
    if (!config || !state) {
      detachLocalLight(item);
      return;
    }
    let entry = runtime.get(item);
    if (entry && entry.type !== config.type) {
      detachLocalLight(item);
      entry = null;
    }
    if (!entry) {
      const light = config.type === 'spot'
        ? new THREE.SpotLight(config.color) : new THREE.PointLight(config.color);
      light.name = 'LocalLight';
      light.castShadow = false;
      light.decay = 2;
      const target = config.type === 'spot' ? light.target : null;
      item.node.add(light);
      if (target) item.node.add(target);
      const emitters = [];
      // Optional convention: a mesh named lamp_bulb glows when lit. Clone its
      // material so another instance of the same model stays independent.
      item.node.traverse?.(mesh => {
        if (!mesh.isMesh || mesh.name !== 'lamp_bulb' || !mesh.material?.emissive) return;
        const original = mesh.material, material = original.clone();
        mesh.material = material;
        emitters.push({ mesh, original, material });
      });
      entry = { type: config.type, light, target, emitters };
      runtime.set(item, entry);
    }
    const { light, target } = entry;
    light.color.set(config.color);
    light.intensity = config.intensity;
    light.distance = config.range;
    light.position.fromArray(config.position);
    for (const {material} of entry.emitters) {
      material.emissive.set(config.color);
      material.emissiveIntensity = Math.min(1.3, config.intensity / 25);
    }
    if (target) {
      light.angle = config.angle * Math.PI / 180;
      light.penumbra = config.penumbra;
      // Target is attached to the same placement wrapper, so the direction
      // follows the model's Y rotation and translation.
      target.position.fromArray(config.position.map((n, i) => n + config.direction[i]));
    }
  }

  function syncLocalLightsForModel(id) {
    for (const item of ctx.placed.values()) if (item.modelId === id) syncLocalLight(item);
  }

  async function toggleLocalLight(item) {
    if (ctx.busy || !normalizeLight(ctx.models.get(item.modelId)?.light)) return;
    await ctx.guard(async () => {
      const previous = instanceLightState(ctx.models.get(item.modelId), item.lightOn);
      try {
        item.lightOn = !previous;
        syncLocalLight(item);
        await ctx.persist();
      } catch (e) {
        item.lightOn = previous;
        syncLocalLight(item);
        throw e;
      }
      ctx.status(item.lightOn ? 'Lampan tänd.' : 'Lampan släckt.');
    });
  }

  Object.assign(ctx, {
    syncLocalLight, detachLocalLight, syncLocalLightsForModel, toggleLocalLight
  });
}
