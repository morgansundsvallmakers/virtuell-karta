// objects subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  const objectRoot = new ctx.THREE.Group();
  ctx.scene.add(objectRoot);

  async function makeInstance(record) {
    const wrap = await ctx.acquireModel(record.modelId);
    let itemForCleanup;
    try {
      wrap.position.fromArray(record.position);
      wrap.rotation.y = record.rotation || 0;
      objectRoot.add(wrap);
      wrap.updateWorldMatrix(true, true);
      const item = { ...record, node: wrap, oct: null };
      itemForCleanup = item;
      ctx.applyVariant(item, record.variant);
      refreshObject(item);
      ctx.placed.set(record.id, item);
      return item;
    } catch (e) {
      if (itemForCleanup) ctx.detachLocalLight?.(itemForCleanup);
      ctx.releaseModel(wrap);
      ctx.invalidateShadows?.();
      throw e;
    }
  }
  function refreshObject(item) {
    item.node.position.fromArray(item.position);
    item.node.rotation.y = item.rotation || 0;
    ctx.markShadowRoot?.(item.node);
    item.node.updateWorldMatrix(true, true);
    item.oct = new ctx.Octree().fromGraphNode(item.node);
    ctx.syncLocalLight?.(item);
  }
  function removeInstance(id) {
    const item = ctx.placed.get(id);
    if (!item) return;
    ctx.detachLocalLight?.(item);
    ctx.releaseModel(item.node);
    item.oct = null;
    ctx.placed.delete(id);
    ctx.invalidateShadows?.();
    if (ctx.selected === id) ctx.selected = null;
  }
  function clearObjects() {
    ctx.cancelObject();
    for (const id of [...ctx.placed.keys()]) removeInstance(id);
    ctx.selected = null;
  }

  Object.assign(ctx, { objectRoot, makeInstance, refreshObject, removeInstance, clearObjects });
}
