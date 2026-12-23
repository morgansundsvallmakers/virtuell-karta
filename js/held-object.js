// Held model lifecycle, material state and resource ownership.
export function initHeldObject(ctx, { info }) {
  const ghostMat = new ctx.THREE.MeshBasicMaterial({
    color: 0x42dc91,
    transparent: true,
    opacity: 0.43,
    depthWrite: false,
    side: ctx.THREE.DoubleSide
  });
  function cancelObject() {
    if (ctx.pending) {
      const p = ctx.pending;
      ctx.releaseHeldTool?.(p);
      ctx.pending = null;
      try {
        if (p.original) {
          p.original.node.visible = true;
          ctx.refreshObject(p.original);
        }
      } finally {
        p.ghostMaterial.dispose();
        ctx.releaseModel(p.hand);
        ctx.releaseModel(p.ghost);
      }
    }
    ctx.placement = null;
    info();
  }
  async function hold(id, original = null, rotation = 0) {
    if (!ctx.world || !ctx.sceneRecord || ctx.mode !== 'walk')
      throw Error('Läs in en värld och välj Gå omkring.');
    if (ctx.pending) throw Error('Ställ ned eller avbryt först.');
    const hand = await ctx.acquireModel(id);
    let ghost;
    try {
      ghost = await ctx.acquireModel(id);
    } catch (e) {
      ctx.releaseModel(hand);
      throw e;
    }
    const ghostMaterial = ghostMat.clone();
    ghost.traverse((o) => {
      if (o.isMesh) o.material = ghostMaterial;
    });
    const size = new ctx.THREE.Box3().setFromObject(hand).getSize(new ctx.THREE.Vector3());
    const factor = Math.min(1, 0.24 / Math.max(size.x, size.y, size.z, 0.001));
    hand.scale.setScalar(factor);
    hand.position.set(0.23, -0.27, -0.55);
    const placementType = ctx.placementType(ctx.models.get(id));
    // Wall placements start with the front facing out, regardless of the previous world yaw.
    if (placementType === 'wall') rotation = 0;
    hand.rotation.y = rotation;
    ctx.camera.add(hand);
    ctx.scene.add(ghost);
    ghost.visible = false;
    ctx.pending = {
      modelId: id,
      original,
      rotation,
      hand,
      ghost,
      ghostMaterial,
      placementType,
      boundsByRotation: new Map(),
      variant: original?.variant || 0,
      placing: ctx.building
    };
    const held = { node: hand };
    ctx.applyVariant(held, ctx.pending.variant);
    if (original) {
      original.node.visible = false;
      original.oct = null;
      ctx.invalidateShadows?.();
    }
    if (!ctx.$('panel').classList.contains('collapsed')) ctx.$('panelToggle').click();
    info();
  }
  function useHeld() {
    const p = ctx.pending;
    if (!p || ctx.busy || ctx.mode !== 'walk') return;
    if (ctx.useHeldTool?.(p)) return;
    const count = p.hand.userData.variantNames?.length || 0;
    if (!count) return;
    const held = { node: p.hand };
    ctx.applyVariant(held, (p.variant + 1) % (count + 1));
    p.variant = held.variant;
    ctx.status('Föremålet i handen aktiverat.');
  }
  function rotateHeld() {
    if (ctx.pending?.placing) ctx.pending.rotation += Math.PI / 12;
  }
  return { hold, cancelObject, useHeld, rotateHeld };
}
