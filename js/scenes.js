import { radiationProperties } from './radiation.js?v=radiation1';
// scenes subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  // The demo has its own persistent scene. Never change the private "latest" world.
  const DEMO_SCENE = 'demo-makerspace',
    DEMO_ASSET = 'demo-makerspace-v5';
  async function latest({ optional = false } = {}) {
    if (optional && ctx.world) return;
    await ctx.libraryReady;
    const data = await ctx.getRecord('world', 'latest');
    if (!data) {
      if (optional) return;
      throw Error('Ingen sparad egen värld ännu.');
    }
    await ctx.load(data);
    try {
      await restoreScene(data);
    } catch (e) {
      // Do not allow a partially restored scene to overwrite the saved scene.
      ctx.sceneRecord = null;
      ctx.clearObjects();
      throw e;
    }
    ctx.status('Egen värld inläst.');
  }
  function startScene(params) {
    if (params.has('demo')) return ctx.guard(demo);
    if (params.has('local')) return ctx.guard(latest);
    return ctx.guard(() => latest({ optional: true }));
  }
  async function demo() {
    await ctx.libraryReady;
    let base = ctx.models.get(DEMO_ASSET);
    if (!base) {
      const res = await fetch('./worlds/makerspace-v5.gltf');
      if (!res.ok) throw Error('Demovärlden kunde inte hämtas (' + res.status + ').');
      const data = await res.arrayBuffer();
      base = { id: DEMO_ASSET, name: 'Demo', kind: 'world', data };
      // Validate through the existing world loader before saving.
      await ctx.load(data);
      await ctx.putRecord('models', base);
      ctx.models.set(base.id, ctx.modelMeta(base));
    } else await ctx.load(await ctx.modelData(base.id));
    ctx.clearObjects();
    ctx.sceneRecord = (await ctx.getRecord('scenes', DEMO_SCENE)) || {
      id: DEMO_SCENE,
      name: 'Demo',
      baseId: base.id,
      objects: []
    };
    ctx.sceneRecord.name = 'Demo';
    ctx.sceneRecord.baseId = base.id;
    for (const rec of ctx.sceneRecord.objects || []) await ctx.makeInstance(rec);
    await persist();
    ctx.refreshModels();
    ctx.status('Demo v5 – din lokala demoscen. Egna världar påverkas inte.');
  }
  ctx.$('local').onclick = () => ctx.guard(latest);
  ctx.$('demo').onclick = () => ctx.guard(demo);
  ctx.$('file').onchange = () =>
    ctx.guard(async () => {
      const f = ctx.$('file').files[0];
      ctx.$('file').value = '';
      if (!f) return;
      const data = await f.arrayBuffer();
      await ctx.libraryReady;
      // Replace only the private base model and keep its existing placements.
      await ctx.load(data);
      if (ctx.sceneRecord?.id !== 'current') {
        const old = await ctx.getRecord('scenes', 'current');
        ctx.clearObjects();
        ctx.sceneRecord = old || { id: 'current', name: 'Min värld', objects: [] };
        for (const rec of ctx.sceneRecord.objects || []) await ctx.makeInstance(rec);
      }
      await replaceBase(data, f.name);
      await ctx.save(data);
      ctx.status('Egen värld inläst och sparad.');
    });

  function snapshot() {
    return {
      ...ctx.sceneRecord,
      objects: [...ctx.placed.values()].map(({ id, modelId, position, rotation, variant }) => ({
        id,
        modelId,
        position: [...position],
        rotation,
        variant: variant || 0
      }))
    };
  }
  async function persist() {
    if (!ctx.sceneRecord) throw Error('Läs in en värld först.');
    ctx.sceneRecord = snapshot();
    await ctx.putRecord('scenes', ctx.sceneRecord);
  }
  async function replaceBase(data, name) {
    await ctx.libraryReady;
    const base = await ctx.asset(data, name, 'world');
    ctx.sceneRecord = {
      ...(ctx.sceneRecord || { name: 'Min värld' }),
      id: 'current',
      baseId: base.id
    };
    await persist();
  }
  async function restoreScene(data) {
    await ctx.libraryReady;
    const saved = await ctx.getRecord('scenes', 'current');
    if (!saved) {
      ctx.clearObjects();
      ctx.sceneRecord = { id: 'current', name: 'Min värld' };
      await replaceBase(data, 'Tidigare värld');
      return;
    }
    ctx.clearObjects();
    ctx.sceneRecord = null;
    for (const rec of saved.objects || []) await ctx.makeInstance(rec);
    ctx.sceneRecord = saved;
    ctx.info();
  }

  ctx.$('saveScene').onclick = () =>
    ctx.guard(async () => {
      await persist();
      ctx.status('Scenen sparad lokalt.');
    });
  function encodeBytes(data) {
    const a = new Uint8Array(data);
    let s = '';
    for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384));
    return btoa(s);
  }
  ctx.$('exportScene').onclick = () =>
    ctx.guard(async () => {
      await persist();
      const ids = new Set([
        ctx.sceneRecord.baseId,
        ...ctx.sceneRecord.objects.map((o) => o.modelId)
      ]);
      const assets = [];
      for (const id of ids) {
        const m = ctx.models.get(id);
        if (!m) throw Error('Modell saknas: ' + id);
        const { size, ...meta } = m;
        assets.push({ ...meta, data: encodeBytes(await ctx.modelData(id)) });
      }
      const blob = new Blob(
        [
          JSON.stringify({
            format: 'virtuell-karta-scene',
            version: 1,
            scene: ctx.sceneRecord,
            models: assets
          })
        ],
        { type: 'application/json' }
      );
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = 'virtuell-scen.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  ctx.$('sceneFile').onchange = () =>
    ctx.guard(async () => {
      const f = ctx.$('sceneFile').files[0];
      ctx.$('sceneFile').value = '';
      if (!f) return;
      const p = JSON.parse(await f.text());
      if (
        p.format !== 'virtuell-karta-scene' ||
        p.version !== 1 ||
        !Array.isArray(p.models) ||
        !Array.isArray(p.scene?.objects)
      )
        throw Error('Okänt scenformat.');
      const incoming = new Map();
      for (const m of p.models) {
        if (
          typeof m.id !== 'string' ||
          typeof m.name !== 'string' ||
          !['world', 'object'].includes(m.kind) ||
          incoming.has(m.id)
        )
          throw Error('Ogiltig modell.');
        const data = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)).buffer;
        const validated = await new ctx.GLTFLoader().parseAsync(data.slice(0), '');
        ctx.disposeGraph(validated.scene);
        incoming.set(m.id, {
          id: ctx.uid(),
          name: m.name,
          kind: m.kind,
          data,
          portable: typeof m.portable === 'boolean' ? m.portable : undefined,
          placementType: ctx.placementType(m),
          hiddenInteraction: m.hiddenInteraction === true,
          ...radiationProperties(m)
        });
      }
      const base = incoming.get(p.scene.baseId);
      if (base?.kind !== 'world') throw Error('Grundmodell saknas.');
      const recs = p.scene.objects.map((o) => {
        const m = incoming.get(o.modelId);
        if (
          m?.kind !== 'object' ||
          !Array.isArray(o.position) ||
          o.position.length !== 3 ||
          !o.position.every(Number.isFinite) ||
          !Number.isFinite(o.rotation)
        )
          throw Error('Ogiltig föremålsplacering.');
        return {
          id: ctx.uid(),
          modelId: m.id,
          position: o.position,
          rotation: o.rotation,
          variant: Number.isInteger(o.variant) && o.variant >= 0 ? o.variant : 0
        };
      });
      await ctx.load(base.data);
      ctx.clearObjects();
      for (const m of incoming.values()) {
        await ctx.putRecord('models', m);
        ctx.models.set(m.id, ctx.modelMeta(m));
      }
      ctx.sceneRecord = {
        id: 'current',
        name: String(p.scene.name || 'Importerad scen'),
        baseId: base.id
      };
      for (const rec of recs) await ctx.makeInstance(rec);
      await persist();
      await ctx.save(base.data);
      ctx.refreshModels();
      ctx.status('Scen importerad och sparad.');
    });

  Object.assign(ctx, { latest, demo, startScene, persist, replaceBase, restoreScene });
}
