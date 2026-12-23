// One dispatch path for usable placed objects. Doors remain in doors.js;
// material variants and any future object functions have separate handlers.
import { normalizeLight } from './local-lights.js?v=local-lights1';

export function objectAction(ctx, item) {
  if (!item) return null;
  // E switches the lamp when a model has both a light and material variants.
  // Its material variant is independent, not automatically overwritten.
  if (normalizeLight(ctx.models.get(item.modelId)?.light)) return 'light';
  if (item.node.userData.variantNames?.length) return 'variant';
  return null;
}

export function objectActionTarget(ctx, hit) {
  if (!hit?.object) return null;
  let root = hit.object;
  while (root && root.parent !== ctx.objectRoot) root = root.parent;
  if (!root || !ctx.objectRoot) return null;
  for (const item of ctx.placed.values()) {
    if (item.node !== root) continue;
    const action = objectAction(ctx, item);
    return action ? { item, node: item.node, action } : null;
  }
  return null;
}

export function activateObject(ctx, target) {
  if (!target?.item) return;
  if (target.action === 'light') return ctx.toggleLocalLight(target.item);
  if (target.action === 'variant') return ctx.toggleVariant(target.item);
}
