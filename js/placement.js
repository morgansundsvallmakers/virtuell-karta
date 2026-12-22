// Surface snapping, bounding boxes and placement preview.
export function initPlacement(ctx, { rayHit }) {
  const up = new ctx.THREE.Vector3(0, 1, 0);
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
    // +Z is the front of a wall object. R rotates relative to the wall's visit-facing normal.
    const wallYaw = type === 'wall' && n && Math.hypot(n.x, n.z) > 1e-6 ? Math.atan2(n.x, n.z) : 0;
    p.placementRotation = wallYaw + p.rotation;
    p.ghost.rotation.y = p.placementRotation;
    if (hit) {
      // Measure in the wall-aligned frame for wall objects, in the world frame otherwise.
      // Only the manual rotation affects these cached bounds, even for diagonal walls.
      const key = ((Math.round(p.rotation / (Math.PI / 12)) % 24) + 24) % 24;
      let bounds = p.boundsByRotation.get(key);
      if (!bounds) {
        p.ghost.position.set(0, 0, 0);
        p.ghost.rotation.y = p.rotation;
        p.ghost.updateMatrixWorld(true);
        bounds = new ctx.THREE.Box3().setFromObject(p.ghost);
        p.boundsByRotation.set(key, bounds);
      }
      const pos = hit.point.clone();
      if (type === 'ceiling') pos.y -= bounds.max.y;
      else if (type === 'floor') pos.y -= bounds.min.y;
      else if (n && Math.hypot(n.x, n.z) > 1e-6) {
        // Snap the center of the wall-facing support plane to the hit point.
        // Using wall-local bounds avoids the gap caused by a world AABB on diagonal walls.
        const support = bounds.getCenter(new ctx.THREE.Vector3());
        support.z = bounds.min.z;
        pos.sub(support.applyAxisAngle(up, wallYaw));
      }
      p.ghost.rotation.y = p.placementRotation;
      p.ghost.position.copy(pos);
      p.ghost.updateMatrixWorld(true);
      const box = bounds
        .clone()
        .applyMatrix4(new ctx.THREE.Matrix4().makeRotationY(wallYaw))
        .translate(pos);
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
