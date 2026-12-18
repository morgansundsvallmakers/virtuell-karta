// Surface snapping, bounding boxes and placement preview.
export function initPlacement(ctx, { rayHit }) {
  function updatePlacement() {
    const p = ctx.pending,
      hit = rayHit(3.5),
      type = p.placementType;
    const n = hit?.face?.normal
      .clone()
      .applyNormalMatrix(new ctx.THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
      .normalize();
    // Orient the surface normal toward the ray origin, including double-sided surfaces.
    if (n && n.dot(ctx.objectRay.ray.direction) > 0) n.negate();
    let valid =
      !!hit &&
      !!n &&
      (type === 'wall' ? Math.abs(n.y) < 0.2 : type === 'ceiling' ? n.y < -0.65 : n.y > 0.65);
    p.ghost.visible = !!hit;
    p.ghost.rotation.y = p.rotation;
    if (hit) {
      // Cache the world-aligned bounds relative to the unchanged model pivot for each yaw.
      const key = ((Math.round(p.rotation / (Math.PI / 12)) % 24) + 24) % 24;
      let bounds = p.boundsByRotation.get(key);
      if (!bounds) {
        p.ghost.position.set(0, 0, 0);
        p.ghost.updateMatrixWorld(true);
        bounds = new ctx.THREE.Box3().setFromObject(p.ghost);
        p.boundsByRotation.set(key, bounds);
      }
      const pos = hit.point.clone();
      if (type === 'ceiling') pos.y -= bounds.max.y;
      else if (type === 'floor') pos.y -= bounds.min.y;
      else if (n && Math.hypot(n.x, n.z) > 1e-6) {
        const normal = new ctx.THREE.Vector3(n.x, 0, n.z).normalize();
        const center = bounds.getCenter(new ctx.THREE.Vector3());
        // Aim at the center of the wall-facing support plane of the rotated bounding box.
        pos.sub(center);
        const half = bounds.getSize(new ctx.THREE.Vector3()).multiplyScalar(0.5);
        pos.addScaledVector(normal, Math.abs(normal.x) * half.x + Math.abs(normal.z) * half.z);
      }
      p.ghost.position.copy(pos);
      p.ghost.updateMatrixWorld(true);
      const box = bounds.clone().translate(pos);
      const playerBox = new ctx.THREE.Box3()
        .setFromPoints([ctx.player.start, ctx.player.end])
        .expandByScalar(ctx.radius);
      if (box.intersectsBox(playerBox)) valid = false;
      p.ghostMaterial.color.setHex(valid ? 0x42dc91 : 0xe65757);
      ctx.placement = valid ? pos.toArray() : null;
    }
    p.hand.rotation.y = p.rotation;

    // Avoid showing an invalid placement preview in visitor mode.
    if (!ctx.building && !valid) p.ghost.visible = false;
    return valid;
  }
  return { updatePlacement };
}
