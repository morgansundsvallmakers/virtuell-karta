import { normalizeCollisionType } from './collision-shapes.js?v=collision1';
import { normalizeLight, instanceLightState } from './local-lights.js?v=local-lights3';
import { normalizeLighting } from './lighting.js?v=doorperf1';
import { normalizeEnvironment } from './environment.js?v=lighting1';
import { radiationProperties } from './radiation.js?v=radiation1';
import { normalizePortals } from './portal-data.js?v=scenes2';

function encodeBytes(data) {
  const a = new Uint8Array(data);
  let s = '';
  for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384));
  return btoa(s);
}
export function referencedModels(scenes) {
  return new Set(scenes.flatMap((s) => [s.baseId, ...(s.objects || []).map((o) => o.modelId)]));
}
function equalBytes(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a),
    y = new Uint8Array(b);
  return x.every((v, i) => v === y[i]);
}
function modelProperties(m) {
  return {
    portable: typeof m.portable === 'boolean' ? m.portable : undefined,
    placementType: ['wall', 'ceiling'].includes(m.placementType) ? m.placementType : 'floor',
    ...(m.kind === 'object' ? { collisionType: normalizeCollisionType(m.collisionType) } : {}),
    hiddenInteraction: m.hiddenInteraction === true,
    ...radiationProperties(m),
    ...(normalizeLight(m.light) ? { light: normalizeLight(m.light) } : {})
  };
}
export function initSceneFiles(ctx, { snapshot, restoreDoors }) {
  async function exportFile(bundle) {
    await ctx.persist();
    const scenes = bundle ? await ctx.allRecords('scenes') : [ctx.sceneRecord];
    const head = bundle
      ? { format: 'virtuell-karta-library', version: 1, activeSceneId: ctx.sceneRecord.id, scenes }
      : { format: 'virtuell-karta-scene', version: 1, scene: ctx.sceneRecord };
    // Blob chunks avoid a second huge string for the complete encoded library.
    const chunks = [JSON.stringify(head).slice(0, -1) + ',"models":['];
    let first = true;
    for (const id of referencedModels(scenes)) {
      const m = ctx.models.get(id);
      if (!m) throw Error('Modell saknas: ' + id);
      const { size, ...meta } = m;
      chunks.push(
        (first ? '' : ',') + JSON.stringify({ ...meta, data: encodeBytes(await ctx.modelData(id)) })
      );
      first = false;
    }
    const blob = new Blob([...chunks, ']}'], { type: 'application/json' });
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = bundle ? 'virtuell-scenbibliotek.json' : 'virtuell-scen.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  ctx.$('exportScene').onclick = () => ctx.guard(() => exportFile(false));
  ctx.$('exportSceneLibrary').onclick = () => ctx.guard(() => exportFile(true));
  ctx.$('sceneFile').onchange = () =>
    ctx.guard(async () => {
      const f = ctx.$('sceneFile').files[0];
      ctx.$('sceneFile').value = '';
      if (!f) return;
      if (ctx.pending) throw Error('Ställ ned eller avbryt föremålet först.');
      const payload = JSON.parse(await f.text());
      const bundle = payload.format === 'virtuell-karta-library';
      const scenes = bundle ? payload.scenes : [payload.scene];
      if (
        (!bundle && payload.format !== 'virtuell-karta-scene') ||
        payload.version !== 1 ||
        !Array.isArray(payload.models) ||
        !Array.isArray(scenes) ||
        !scenes.length ||
        scenes.some((s) => !s || typeof s.id !== 'string' || !Array.isArray(s.objects))
      )
        throw Error('Okänt scenformat.');
      const ids = new Map();
      for (const scene of scenes) {
        if (ids.has(scene.id)) throw Error('Dubbla scen-ID.');
        ids.set(scene.id, ctx.uid());
      }
      const incoming = new Map();
      for (const m of payload.models) {
        if (
          typeof m.id !== 'string' ||
          typeof m.name !== 'string' ||
          !['world', 'object'].includes(m.kind) ||
          typeof m.data !== 'string' ||
          incoming.has(m.id)
        )
          throw Error('Ogiltig modell.');
        const data = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)).buffer;
        const properties = modelProperties(m);
        const validated = await new ctx.GLTFLoader().parseAsync(data.slice(0), '');
        try {
          if (m.kind === 'object' && m.light === undefined) {
            const light = normalizeLight(validated.parser?.json?.extras?.virtualLight);
            if (light) properties.light = light;
          }
        } finally {
          ctx.disposeGraph(validated.scene);
        }
        const existing = ctx.models.get(m.id);
        let reuse = false;
        if (
          existing &&
          existing.kind === m.kind &&
          existing.name === m.name &&
          (m.kind !== 'object' || existing.collisionType === properties.collisionType) &&
          JSON.stringify(modelProperties(existing)) === JSON.stringify(properties)
        ) {
          try {
            reuse = equalBytes(await ctx.modelData(m.id), data);
          } catch {}
        }
        const model = {
          id: reuse ? existing.id : existing ? ctx.uid() : m.id,
          name: m.name,
          kind: m.kind,
          ...properties
        };
        if (!reuse) {
          await ctx.putRecord('models', { ...model, data });
          ctx.models.set(model.id, ctx.modelMeta({ ...model, data }));
        }
        incoming.set(m.id, model);
      }
      const records = scenes.map((scene) => {
        const base = incoming.get(scene.baseId);
        if (base?.kind !== 'world') throw Error('Grundmodell saknas.');
        const objects = scene.objects.map((o) => {
          const m = incoming.get(o.modelId);
          if (
            m?.kind !== 'object' ||
            !Array.isArray(o.position) ||
            o.position.length !== 3 ||
            !o.position.every(Number.isFinite) ||
            !Number.isFinite(o.rotation)
          )
            throw Error('Ogiltig föremålsplacering.');
          const lightOn = instanceLightState(m, o.lightOn);
          return {
            id: ctx.uid(),
            modelId: m.id,
            position: o.position,
            rotation: o.rotation,
            variant: Number.isInteger(o.variant) && o.variant >= 0 ? o.variant : 0,
            ...(typeof lightOn === 'boolean' ? { lightOn } : {})
          };
        });
        return {
          id: ids.get(scene.id),
          name: String(scene.name || 'Importerad scen'),
          baseId: base.id,
          objects,
          environment: normalizeEnvironment(scene.environment),
          lighting: normalizeLighting(scene.lighting),
          portals: normalizePortals(scene.portals).map((p) => ({
            ...p,
            links: p.links.map((l) => ({ ...l, sceneId: ids.get(l.sceneId) || l.sceneId }))
          })),
          doorStates: Array.isArray(scene.doorStates) ? scene.doorStates : []
        };
      });
      const target = records.find((r) => r.id === ids.get(payload.activeSceneId)) || records[0];
      if (ctx.commitSceneRecords) {
        if (ctx.sceneRecord) await ctx.persist();
        // Save records together, while retaining the previous startup scene until opening succeeds.
        const current = (await ctx.getActiveSceneId?.()) || ctx.sceneRecord?.id || 'current';
        await ctx.commitSceneRecords(records, current);
        await ctx.openSavedScene(target.id);
      } else {
        // Legacy test/storage adapters without the scene catalog transaction.
        await ctx.load(await ctx.modelData(target.baseId));
        ctx.clearObjects();
        ctx.sceneRecord = target;
        await ctx.restoreEnvironment();
        for (const rec of target.objects) await ctx.makeInstance(rec);
        restoreDoors(target);
        await ctx.persist();
        await ctx.save(await ctx.modelData(target.baseId));
      }
      ctx.refreshModels();
      ctx.status(bundle ? records.length + ' scener importerade.' : 'Scen importerad och sparad.');
    });
}
