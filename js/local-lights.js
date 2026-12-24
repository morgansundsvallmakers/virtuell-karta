// Local light sources. Model metadata describes a lamp; each placed instance
// owns its on/off state and runtime Three.js light. No local shadows yet.
const DEFAULT_COLOR = '#fff1d2';
const bounded = (value, fallback, min, max) => Number.isFinite(value)
  ? Math.max(min, Math.min(max, value)) : fallback;
const vector = (value, fallback) => Array.isArray(value) && value.length === 3 &&
  value.every(Number.isFinite) ? value.slice() : fallback.slice();

export function normalizeLight(value) {
  if (value?.type === 'group') {
    const sources = (Array.isArray(value.sources) ? value.sources : []).slice(0, 8)
      .filter(source => ['point', 'spot'].includes(source?.type)).map(normalizeLight);
    if (!sources.length) return null;
    return { type: 'group', sources, defaultOn: value.defaultOn === true,
      emitterColor: /^#[0-9a-f]{6}$/i.test(value.emitterColor || '') ? value.emitterColor : DEFAULT_COLOR,
      emitterIntensity: bounded(value.emitterIntensity, 1.3, 0, 5) };
  }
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

// Read the GLB JSON chunk without loading geometry or textures.
export function embeddedLight(data) {
  try {
    const view = new DataView(data);
    if (view.byteLength < 20 || view.getUint32(0,true) !== 0x46546c67 ||
        view.getUint32(4,true) !== 2 || view.getUint32(16,true) !== 0x4e4f534a) return null;
    const length = view.getUint32(12,true);
    if (length > view.byteLength - 20) return null;
    return normalizeLight(JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,length))).extras?.virtualLight);
  } catch { return null; }
}

// The shared controls display the first source. Only changed fields are
// applied to every source; untouched heterogeneous values remain intact.
export function editLightGroup(value, fields) {
  const group = normalizeLight(value);
  if (group?.type !== 'group') return null;
  const first = group.sources[0], changes = {};
  for (const key of ['color','intensity','range']) {
    if (fields[key] !== first[key]) changes[key] = fields[key];
  }
  return normalizeLight({...group,defaultOn:fields.defaultOn,
    emitterColor:changes.color ?? group.emitterColor,
    sources:group.sources.map(source=>({...source,...changes}))});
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
    for (const {light, target} of entry.lights) {
      item.node.remove(light);
      if (target) item.node.remove(target);
      light.dispose?.();
    }
    for (const {mesh, original, material} of entry.emitters || []) {
      if (mesh.material === material) mesh.material = original;
      material.dispose();
    }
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
    const sources = config.type === 'group' ? config.sources : [config];
    const signature = sources.map(source => source.type).join(',');
    if (entry && entry.signature !== signature) {
      detachLocalLight(item);
      entry = null;
    }
    if (!entry) {
      const lights = sources.map(source => {
      const light = source.type === 'spot'
        ? new THREE.SpotLight(source.color) : new THREE.PointLight(source.color);
      light.name = 'LocalLight';
      light.castShadow = false;
      light.decay = 2;
      const target = source.type === 'spot' ? light.target : null;
      item.node.add(light);
      if (target) item.node.add(target);
      return {light, target};
      });
      const emitters = [];
      // Optional convention: a mesh named lamp_bulb glows when lit. Clone its
      // material so another instance of the same model stays independent.
      item.node.traverse?.(mesh => {
        if (!mesh.isMesh || !/^lamp_bulb(?:_\d+)?$/.test(mesh.name) || !mesh.material?.emissive) return;
        const original = mesh.material, material = original.clone();
        mesh.material = material;
        emitters.push({ mesh, original, material });
      });
      entry = { signature, lights, emitters };
      runtime.set(item, entry);
    }
    for (const {material} of entry.emitters) {
      material.emissive.set(config.type === 'group' ? config.emitterColor : config.color);
      material.emissiveIntensity = config.type === 'group' ? config.emitterIntensity : Math.min(1.3, config.intensity / 25);
    }
    entry.lights.forEach(({light, target}, i) => {
      const source = sources[i];
      light.color.set(source.color);
      light.intensity = source.intensity;
      light.distance = source.range;
      light.position.fromArray(source.position);
      if (target) {
      light.angle = source.angle * Math.PI / 180;
      light.penumbra = source.penumbra;
      // Target is attached to the same placement wrapper, so the direction
      // follows the model's Y rotation and translation.
      target.position.fromArray(source.position.map((n, i) => n + source.direction[i]));
      }
    });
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
