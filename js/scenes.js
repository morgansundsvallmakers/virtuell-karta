import { initSceneLibrary } from './scene-library.js?v=scenes2';
import { initSceneFiles } from './scene-files.js?v=scenes2';
// scenes subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  // The demo has its own persistent scene. Never change the private "latest" world.
  const MAKERSPACE = {
    sceneId: 'demo-makerspace',
    assetId: 'demo-makerspace-v5',
    name: 'Demo',
    url: './worlds/makerspace-v5.gltf',
    status: 'Demo v5 – din lokala demoscen. Egna världar påverkas inte.'
  };
  const ALHAMBRA = {
    sceneId: 'demo-alhambra',
    assetId: 'demo-alhambra-v5',
    name: 'Alhambra – Nasridpalatsen',
    url: './worlds/alhambra-v5.gltf',
    status: 'Alhambra v5 – förenklad, inofficiell rekonstruktion. Egna världar påverkas inte.'
  };
  async function latest({ optional = false } = {}) {
    if (optional && ctx.world) return;
    await ctx.libraryReady;
    const selected = await ctx.getActiveSceneId?.();
    if (selected) {
      const record = await ctx.getRecord('scenes', selected);
      if (record?.baseId) return ctx.openSavedScene(selected);
    }
    const data = await ctx.getRecord('world', 'latest');
    if (!data) {
      if (optional) return;
      throw Error('Ingen sparad egen värld ännu.');
    }
    await ctx.load(data);
    try {
      await restoreScene(data);
      restoreDoors(ctx.sceneRecord);
      ctx.refreshPortals?.();
    } catch (e) {
      // Do not allow a partially restored scene to overwrite the saved scene.
      ctx.sceneRecord = null;
      ctx.clearObjects();
      await ctx.restoreEnvironment();
      throw e;
    }
    ctx.status('Egen värld inläst.');
  }
  function startScene(params) {
    if (params.has('alhambra')) return ctx.guard(alhambra);
    if (params.has('demo')) return ctx.guard(demo);
    if (params.has('local')) return ctx.guard(latest);
    return ctx.guard(() => latest({ optional: true }));
  }
  const demo = () => loadDemo(MAKERSPACE);
  const alhambra = () => loadDemo(ALHAMBRA);
  async function loadDemo(config) {
    await ctx.libraryReady;
    if (ctx.pending) throw Error('Ställ ned eller avbryt föremålet först.');
    if (ctx.sceneRecord && ctx.commitSceneRecords) await persist();
    let base = ctx.models.get(config.assetId);
    if (!base) {
      const res = await fetch(config.url);
      if (!res.ok) throw Error('Demovärlden kunde inte hämtas (' + res.status + ').');
      const data = await res.arrayBuffer();
      base = { id: config.assetId, name: config.name, kind: 'world', data };
      // Validate through the existing world loader before saving.
      await ctx.load(data);
      await ctx.putRecord('models', base);
      ctx.models.set(base.id, ctx.modelMeta(base));
    } else await ctx.load(await ctx.modelData(base.id));
    ctx.clearObjects();
    ctx.sceneRecord = null;
    const saved = (await ctx.getRecord('scenes', config.sceneId)) || {
      id: config.sceneId,
      name: config.name,
      baseId: base.id,
      objects: []
    };
    saved.name = config.name;
    saved.baseId = base.id;
    try {
      for (const rec of saved.objects || []) await ctx.makeInstance(rec);
    } catch (e) {
      ctx.clearObjects();
      await ctx.restoreEnvironment();
      throw e;
    }
    ctx.sceneRecord = saved;
    restoreDoors(saved);
    ctx.refreshPortals?.();
    await ctx.restoreEnvironment();
    await persist();
    ctx.refreshModels();
    ctx.status(config.status);
  }
  ctx.$('local').onclick = () => ctx.guard(latest);
  ctx.$('demo').onclick = () => ctx.guard(demo);
  ctx.$('alhambra').onclick = () => ctx.guard(alhambra);
  ctx.$('file').onchange = () =>
    ctx.guard(async () => {
      const f = ctx.$('file').files[0];
      ctx.$('file').value = '';
      if (!f) return;
      const data = await f.arrayBuffer();
      await ctx.libraryReady;
      // Replace only the private base model and keep its existing placements.
      await ctx.load(data);
      if (!ctx.sceneRecord || ctx.sceneRecord.id.startsWith('demo-')) {
        const old = await ctx.getRecord('scenes', 'current');
        ctx.clearObjects();
        ctx.sceneRecord = old || { id: 'current', name: 'Min värld', objects: [] };
        for (const rec of ctx.sceneRecord.objects || []) await ctx.makeInstance(rec);
      }
      await ctx.restoreEnvironment();
      await replaceBase(data, f.name);
      if (ctx.sceneRecord.id === 'current') await ctx.save(data);
      await ctx.commitSceneRecords?.([snapshot()], ctx.sceneRecord.id);
      ctx.refreshPortals?.();
      ctx.status('Egen värld inläst och sparad.');
    });

  ctx.$('newSceneFile').onchange = () =>
    ctx.guard(async () => {
      const input = ctx.$('newSceneFile'),
        file = input.files[0];
      input.value = '';
      if (!file) return;
      if (ctx.pending) throw Error('Ställ ned eller avbryt föremålet först.');
      await ctx.libraryReady;
      if (ctx.sceneRecord) await persist();
      const data = await file.arrayBuffer();
      const base = await ctx.asset(data, file.name, 'world');
      const record = {
        id: ctx.uid(),
        name: file.name.replace(/\.glb$/i, ''),
        baseId: base.id,
        objects: [],
        portals: []
      };
      await ctx.putRecord('scenes', record);
      try {
        await ctx.openSavedScene(record.id);
      } catch (e) {
        // Bad files do not leave a broken scene entry. Unused model data can
        // be reclaimed using the same library housekeeping as other imports.
        await ctx.deleteSavedScene(record.id, ctx.sceneRecord?.id);
        throw e;
      }
    });

  function restoreDoors(record) {
    for (const [i, door] of (ctx.doors || []).entries()) {
      const state = record?.doorStates?.[i];
      if (!state || state.name !== door.node.name || !Number.isFinite(state.angle)) continue;
      door.angle = Math.max(
        Math.min(door.closed, door.open),
        Math.min(Math.max(door.closed, door.open), state.angle)
      );
      door.target = door.angle;
      ctx.refreshDoor(door);
    }
    ctx.invalidateShadows?.();
  }
  function snapshot() {
    return {
      ...ctx.sceneRecord,
      ...(ctx.doors
        ? { doorStates: ctx.doors.map((d) => ({ name: d.node.name, angle: d.angle })) }
        : {}),
      objects: [...ctx.placed.values()].map(
        ({ id, modelId, position, rotation, variant, lightOn }) => ({
          id,
          modelId,
          position: [...position],
          rotation,
          variant: variant || 0,
          ...(typeof lightOn === 'boolean' ? { lightOn } : {})
        })
      )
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
      id: ctx.sceneRecord?.id || 'current',
      baseId: base.id,
      doorStates: []
    };
    await persist();
  }
  async function restoreScene(data) {
    await ctx.libraryReady;
    const saved = await ctx.getRecord('scenes', 'current');
    if (!saved) {
      ctx.clearObjects();
      ctx.sceneRecord = { id: 'current', name: 'Min värld' };
      await ctx.restoreEnvironment();
      await replaceBase(data, 'Tidigare värld');
      return;
    }
    ctx.clearObjects();
    ctx.sceneRecord = null;
    for (const rec of saved.objects || []) await ctx.makeInstance(rec);
    ctx.sceneRecord = saved;
    await ctx.restoreEnvironment();
    ctx.info();
  }

  ctx.$('saveScene').onclick = () =>
    ctx.guard(async () => {
      await persist();
      ctx.status('Scenen sparad lokalt.');
    });
  initSceneFiles(ctx, { snapshot, restoreDoors });
  initSceneLibrary(ctx, { snapshot, restoreDoors });
  Object.assign(ctx, {
    latest,
    demo,
    alhambra,
    startScene,
    persist,
    replaceBase,
    restoreScene,
    snapshotScene: snapshot
  });
}
