// Coordinates interaction mode, target selection, UI and action routing.
import { initHeldObject } from './held-object.js?v=refactor1';
import { initPlacement } from './placement.js?v=refactor1';
import { initObjectImport } from './object-import.js?v=refactor1';
export function init(ctx) {
  function info() {
    ctx.$('objectInfo').textContent =
      ctx.placed.size +
      ' utplacerade föremål' +
      (ctx.pending ? ' · Håller: ' + ctx.modelName(ctx.pending.modelId) : '');
  }
  async function guard(fn) {
    if (ctx.busy) return;
    ctx.busy = true;
    try {
      await fn();
    } catch (e) {
      ctx.status(e.message || String(e));
    } finally {
      ctx.busy = false;
      info();
    }
  }
  const outline = new ctx.THREE.BoxHelper(new ctx.THREE.Object3D(), 0x75d8ff);
  outline.visible = false;
  ctx.scene.add(outline);
  function visibleHit(h) {
    let o = h.object;
    while (o) {
      if (!o.visible) return false;
      o = o.parent;
    }
    return true;
  }
  function owner(o) {
    while (o && o.parent !== ctx.objectRoot) o = o.parent;
    return [...ctx.placed.values()].find((i) => i.node === o);
  }
  function rayHit(range = 3) {
    if (!ctx.world) return null;
    ctx.camera.updateWorldMatrix(true, false);
    ctx.objectRay.set(
      ctx.camera.getWorldPosition(new ctx.THREE.Vector3()),
      ctx.camera.getWorldDirection(new ctx.THREE.Vector3())
    );
    ctx.objectRay.far = range;
    return (
      ctx.objectRay.intersectObjects([ctx.world, ctx.objectRoot], true).find(visibleHit) || null
    );
  }
  const { hold, cancelObject, useHeld, rotateHeld } = initHeldObject(ctx, { info });
  const { updatePlacement } = initPlacement(ctx, { rayHit });
  const { hideImportChoice } = initObjectImport(ctx, { guard, hold });
  ctx.$('objectsToggle').onclick = () => {
    ctx.$('objectsPanel').hidden = !ctx.$('objectsPanel').hidden;
  };
  function allowed(item) {
    return item && (ctx.building || ctx.isPortable(ctx.models.get(item.modelId)));
  }
  function setBuild(value) {
    if (ctx.busy) return;
    hideImportChoice();
    cancelObject();
    ctx.building = value;
    ctx.$('buildMode').textContent = value ? 'Byggläge' : 'Besöksläge';
    ctx.$('buildMode').setAttribute('aria-pressed', String(value));
    for (const id of [
      'placeObject',
      'duplicateObject',
      'deleteObject',
      'portable',
      'hiddenInteraction',
      'placementType',
      'objectFile'
    ])
      ctx.$(id).disabled = !value;
    ctx.$('importObjectButton').title = value ? 'Välj en GLB-fil' : 'Välj Byggläge först';
    info();
  }
  ctx.$('buildMode').onclick = () => setBuild(!ctx.building);
  ctx.$('modelList').onchange = () => {
    hideImportChoice();
    ctx.syncPortable();
  };
  ctx.$('portable').onchange = () =>
    guard(async () => {
      const m = ctx.models.get(ctx.$('modelList').value);
      if (!ctx.building || !m) return;
      const value = ctx.$('portable').checked;
      await ctx.setPortable(m.id, value);
      m.portable = value;
    });
  ctx.$('hiddenInteraction').onchange = () =>
    guard(async () => {
      const m = ctx.models.get(ctx.$('modelList').value);
      if (!ctx.building || !m) {
        ctx.syncPortable();
        return;
      }
      const value = ctx.$('hiddenInteraction').checked;
      try {
        await ctx.setHiddenInteraction(m.id, value);
        m.hiddenInteraction = value;
      } finally {
        ctx.syncPortable();
      }
    });
  ctx.$('placementType').onchange = () =>
    guard(async () => {
      const m = ctx.models.get(ctx.$('modelList').value);
      if (!ctx.building || !m) {
        ctx.syncPortable();
        return;
      }
      const value = ctx.$('placementType').value;
      try {
        await ctx.setPlacementType(m.id, value);
        m.placementType = value;
      } finally {
        ctx.syncPortable();
      }
    });
  function updateInteraction() {
    const active = !!ctx.world && ctx.mode === 'walk' && !!ctx.sceneRecord;
    const hud = ctx.$('objectHud');
    ctx.$('aim').hidden = !active;
    hud.hidden = true;
    outline.visible = false;
    ctx.aimed = null;
    ctx.placement = null;
    ctx.$('rotateHeld').style.display = active && ctx.pending ? '' : 'none';
    ctx.$('cancelHeld').style.display = active && ctx.pending ? '' : 'none';
    const useBtn = ctx.$('doorAction');
    useBtn.textContent = 'Använd (E)';
    useBtn.style.display = active ? '' : 'none';
    useBtn.disabled = true;
    const btn = ctx.$('objectAction');
    btn.style.display = active ? '' : 'none';
    const heldBtn = ctx.$('heldAction');
    heldBtn.style.display = active && ctx.pending?.hand.userData.variantNames?.length ? '' : 'none';
    heldBtn.disabled = ctx.busy;
    if (!active) return;
    const target = ctx.useTarget(),
      canUse = !!target;
    const hidden = (item) =>
      !ctx.building && ctx.models.get(item?.modelId)?.hiddenInteraction === true;
    useBtn.disabled = !canUse || ctx.busy;
    if (ctx.pending) {
      const valid = updatePlacement();
      if (target && !hidden(target.item)) {
        outline.setFromObject(target.node);
        outline.visible = true;
        outline.material.color.setHex(0x75d8ff);
      }
      btn.textContent = 'Placera (F)';
      btn.disabled = !valid || ctx.busy;
      return;
    }
    const hit = rayHit(2.5);
    ctx.aimed = hit ? owner(hit.object) : null;
    const canPick = !!allowed(ctx.aimed);
    const marked =
      (target && !hidden(target.item) ? target.node : null) ||
      (canPick && !hidden(ctx.aimed) ? ctx.aimed.node : null);
    if (marked) {
      outline.setFromObject(marked);
      outline.visible = true;
      outline.material.color.setHex(0x75d8ff);
    }
    btn.textContent = 'Plocka upp (F)';
    btn.disabled = !canPick || ctx.busy;
    useBtn.disabled = !canUse || ctx.busy;
  }
  async function act() {
    if (ctx.mode !== 'walk' || !ctx.world) return;
    updateInteraction();
    if (!ctx.pending) {
      if (allowed(ctx.aimed)) await hold(ctx.aimed.modelId, ctx.aimed, ctx.aimed.rotation);
      return;
    }
    if (!ctx.placement) return;
    const p = ctx.pending,
      pos = [...ctx.placement];
    if (p.original) {
      p.original.position = pos;
      p.original.rotation = p.rotation;
      ctx.applyVariant(p.original, p.variant);
    } else {
      await ctx.makeInstance({
        id: ctx.uid(),
        modelId: p.modelId,
        position: pos,
        rotation: p.rotation,
        variant: p.variant
      });
    }
    cancelObject();
    await ctx.persist();
    ctx.status('Föremålets placering sparad.');
  }
  ctx.$('placeObject').onclick = () =>
    guard(async () => {
      if (!ctx.building) throw Error('Välj Byggläge först.');
      await hold(ctx.$('modelList').value);
      hideImportChoice();
    });
  ctx.$('duplicateObject').onclick = () =>
    guard(async () => {
      updateInteraction();
      if (!ctx.building || !ctx.aimed || ctx.pending)
        throw Error('Sikta på ett föremål i Byggläge.');
      await hold(ctx.aimed.modelId, null, ctx.aimed.rotation);
    });
  ctx.$('deleteObject').onclick = () =>
    guard(async () => {
      updateInteraction();
      if (!ctx.building || !ctx.aimed || ctx.pending)
        throw Error('Sikta på ett föremål i Byggläge.');
      if (!confirm('Ta bort ' + ctx.modelName(ctx.aimed.modelId) + '?')) return;
      ctx.removeInstance(ctx.aimed.id);
      await ctx.persist();
    });
  ctx.$('heldAction').onclick = useHeld;
  ctx.$('objectAction').onclick = () => guard(act);
  ctx.$('rotateHeld').onclick = rotateHeld;
  ctx.$('cancelHeld').onclick = () => {
    if (!ctx.busy) cancelObject();
  };
  addEventListener('keydown', (e) => {
    if (e.repeat || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
    if (e.code === 'Escape' && !ctx.busy) cancelObject();
    if (e.code === 'KeyF' && ctx.mode === 'walk') {
      e.preventDefault();
      guard(act);
    }
    if (e.code === 'KeyR' && ctx.pending) {
      e.preventDefault();
      rotateHeld();
    }
  });
  setBuild(false);
  Object.assign(ctx, { info, cancelObject, guard, updateInteraction, useHeld });
}
