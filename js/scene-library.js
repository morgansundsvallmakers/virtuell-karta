// Named scenes share binary assets with the existing model library.
export function initSceneLibrary(ctx, { snapshot, restoreDoors }) {
  async function restore(record, arrival) {
    await ctx.restoreEnvironment();
    for (const item of record.objects || []) await ctx.makeInstance(item);
    restoreDoors(record);
    ctx.refreshPortals?.();
    if (arrival) ctx.arriveAt(arrival.position, arrival.yaw);
    ctx.info();
  }

  async function openSavedScene(id, { arrival, carry = false } = {}) {
    await ctx.libraryReady;
    if (ctx.pending && !carry) throw Error('Ställ ned eller avbryt föremålet först.');
    const source = ctx.sceneRecord ? snapshot() : null;
    const target = id === source?.id ? source : await ctx.getRecord('scenes', id);
    if (!target?.baseId) throw Error('Scenen saknas.');
    if (id === source?.id) {
      if (arrival) ctx.arriveAt(arrival.position, arrival.yaw);
      return;
    }
    const pending = ctx.pending;
    if (pending && (!pending.original || !ctx.isPortable(ctx.models.get(pending.modelId))))
      throw Error('Endast flyttbara föremål kan följa med.');
    const moved = pending && {
      ...source.objects.find((o) => o.id === pending.original.id),
      variant: pending.variant
    };
    if (pending && !moved?.id) throw Error('Föremålet saknas i scenen.');
    const data = await ctx.modelData(target.baseId);
    if (source) await ctx.putRecord('scenes', source);
    const originalPosition = ctx.player
      ? [
          ctx.player.start.x,
          ctx.player.start.y - ctx.player.radius + ctx.eye + 0.04,
          ctx.player.start.z
        ]
      : null;
    const originalYaw = ctx.yaw;
    // Release GPU assets and collision trees before parsing the next world.
    try {
      ctx.clearObjects();
      ctx.unloadWorld?.();
      ctx.sceneRecord = null;
      ctx.refreshPortals?.();
      await ctx.load(data);
      ctx.sceneRecord = structuredClone(target);
      await restore(ctx.sceneRecord, arrival);
      if (moved) {
        const pos = ctx.player.start.clone();
        pos.y -= ctx.player.radius;
        const item = await ctx.makeInstance({ ...moved, id: ctx.uid(), position: pos.toArray() });
        await ctx.holdObject(item.modelId, item, item.rotation);
        const old = { ...source, objects: source.objects.filter((o) => o.id !== moved.id) };
        ctx.sceneRecord = snapshot();
        await ctx.commitSceneRecords([old, ctx.sceneRecord], id);
      } else {
        await ctx.commitSceneRecords?.([snapshot()], id);
      }
      ctx.status('Scen: ' + (target.name || 'Namnlös'));
    } catch (error) {
      ctx.clearObjects();
      ctx.unloadWorld?.();
      ctx.sceneRecord = null;
      ctx.refreshPortals?.();
      if (source) {
        try {
          await ctx.load(await ctx.modelData(source.baseId));
          ctx.sceneRecord = source;
          await restore(source);
          if (originalPosition) {
            try {
              ctx.arriveAt(originalPosition, originalYaw);
            } catch {}
          }
          if (moved) {
            const item = ctx.placed.get(moved.id);
            if (item) await ctx.holdObject(item.modelId, item, item.rotation);
          }
        } catch {
          ctx.clearObjects();
          ctx.sceneRecord = null;
          ctx.refreshPortals?.();
        }
      }
      throw error;
    }
  }

  async function copyScene(name) {
    if (!ctx.sceneRecord) throw Error('Läs in en värld först.');
    if (ctx.pending) throw Error('Ställ ned eller avbryt föremålet först.');
    const source = snapshot(),
      id = ctx.uid();
    await ctx.putRecord('scenes', source);
    const copy = structuredClone(source);
    copy.id = id;
    copy.name = name;
    // Portal identifiers are scoped to a scene; redirect internal links in the copy.
    for (const portal of copy.portals || []) {
      for (const link of portal.links || []) if (link.sceneId === source.id) link.sceneId = id;
    }
    await ctx.commitSceneRecords([copy], id);
    ctx.sceneRecord = copy;
    ctx.refreshPortals?.();
    return copy;
  }
  async function renameScene(name) {
    if (!ctx.sceneRecord) throw Error('Läs in en värld först.');
    const record = { ...snapshot(), name };
    await ctx.putRecord('scenes', record);
    ctx.sceneRecord = record;
  }
  Object.assign(ctx, { openSavedScene, copyScene, renameScene });
}
