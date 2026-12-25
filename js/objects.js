import { normalizeCollisionType, boxCollision } from './collision-shapes.js?v=collision1';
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
    item.oct = objectCollision(item, ctx.models?.get(item.modelId)?.collisionType);
    ctx.syncLocalLight?.(item);
  }
  function objectCollision(item, value) {
    const type = normalizeCollisionType(value);
    if (type === 'none') return null;
    if (type === 'box') {
      item.node.updateWorldMatrix(true, true);
      return boxCollision(
        ctx,
        ctx.modelCache.get(item.modelId)?.collisionBounds,
        item.node.matrixWorld
      );
    }
    return new ctx.Octree().fromGraphNode(item.node);
  }
  // Prepare all replacements before saving metadata. Do not change runtime
  // collision or visual/light state if preparation or storage fails.
  function prepareModelCollision(id, value) {
    const updates = [];
    for (const item of ctx.placed.values()) {
      if (item.modelId !== id || ctx.pending?.original === item) continue;
      updates.push([item, objectCollision(item, value)]);
    }
    return () => {
      for (const [item, oct] of updates) item.oct = oct;
    };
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

  Object.assign(ctx, {
    objectRoot,
    makeInstance,
    refreshObject,
    prepareModelCollision,
    removeInstance,
    clearObjects
  });
}
