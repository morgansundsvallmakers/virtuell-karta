import { objectActionTarget, activateObject } from './object-actions.js?v=local-lights1';
// doors subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  // Moving doors own independent collision trees, rebuilt only when their pose changes.
  const doorRay = new ctx.THREE.Raycaster();
  const doorAxis = new ctx.THREE.Vector3(0, 1, 0);
  function makeDoor(node) {
    const u = node.userData,
      closed = ctx.THREE.MathUtils.degToRad(Number(u.closedAngleDeg) || 0),
      open = ctx.THREE.MathUtils.degToRad(
        Number.isFinite(Number(u.openAngleDeg)) ? Number(u.openAngleDeg) : 90
      );
    return {
      node,
      base: node.quaternion
        .clone()
        .multiply(new ctx.THREE.Quaternion().setFromAxisAngle(doorAxis, -closed)),
      angle: closed,
      closed,
      open,
      target: closed,
      oct: null,
      range: Number(u.interactionDistanceM) || 2.2
    };
  }
  function refreshDoor(d) {
    d.node.quaternion
      .copy(d.base)
      .multiply(new ctx.THREE.Quaternion().setFromAxisAngle(doorAxis, d.angle));
    d.node.updateWorldMatrix(true, true);
    d.oct = new ctx.Octree().fromGraphNode(d.node);
  }

  function useTarget(hits = null) {
    if (ctx.mode !== 'walk' || !ctx.world) return null;
    ctx.camera.updateWorldMatrix(true, false);
    doorRay.set(
      ctx.camera.getWorldPosition(new ctx.THREE.Vector3()),
      ctx.camera.getWorldDirection(new ctx.THREE.Vector3())
    );
    doorRay.far = Math.max(2.5, ...ctx.doors.map((d) => d.range));
    ctx.world.updateMatrixWorld(true);
    hits =
      hits ||
      doorRay.intersectObjects([ctx.world, ctx.objectRoot], true).filter((h) => {
        let o = h.object;
        while (o) {
          if (!o.visible) return false;
          o = o.parent;
        }
        return true;
      });
    const target = hits[0]?.distance <= 2.5 ? objectActionTarget(ctx, hits[0]) : null;
    if (target) return target;
    let selected = null;
    for (const hit of hits) {
      let o = hit.object;
      while (o && !ctx.doors.some((d) => d.node === o)) o = o.parent;
      if (!o) break; // A static surface occludes the door.
      const d = ctx.doors.find((d) => d.node === o);
      if (hit.distance <= d.range) selected = d;
      break;
    }
    // An open leaf can be beside the doorway. Test the original closed
    // leaf's bounding volume in its closed pose without changing the model.
    if (!selected) {
      let nearest = Infinity;
      for (const d of ctx.doors) {
        if (Math.abs(d.angle - d.closed) < 1e-5 && d.target === d.closed) continue;
        const u = d.node.userData;
        const w = Number(u.doorWidthM),
          h = Number(u.doorHeightM);
        if (!(w > 0 && h > 0)) continue;
        const closedMatrix = new ctx.THREE.Matrix4().compose(
          d.node.position,
          d.base.clone().multiply(new ctx.THREE.Quaternion().setFromAxisAngle(doorAxis, d.closed)),
          d.node.scale
        );
        if (d.node.parent) closedMatrix.premultiply(d.node.parent.matrixWorld);
        const ray = doorRay.ray.clone().applyMatrix4(closedMatrix.clone().invert());
        const box = new ctx.THREE.Box3(
          new ctx.THREE.Vector3(-0.06, 0, -0.1),
          new ctx.THREE.Vector3(w + 0.06, h + 0.06, 0.1)
        );
        const p = ray.intersectBox(box, new ctx.THREE.Vector3());
        if (!p) continue;
        const dist = p.applyMatrix4(closedMatrix).distanceTo(doorRay.ray.origin);
        if (
          dist <= d.range &&
          dist < nearest &&
          (!hits.length || dist <= hits[0].distance + 0.03)
        ) {
          selected = d;
          nearest = dist;
        }
      }
    }
    return selected ? { door: selected, node: selected.node } : null;
  }
  function toggleDoor() {
    if (ctx.busy) return;
    const target = useTarget();
    if (!target) return;
    if (target.item) {
      activateObject(ctx, target);
      return;
    }
    const selected = target.door;
    selected.target = selected.target === selected.closed ? selected.open : selected.closed;
    ctx.status(selected.target === selected.open ? 'Öppnar dörr…' : 'Stänger dörr…');
  }
  ctx.$('doorAction').onclick = toggleDoor;
  addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyE' &&
      !e.repeat &&
      ctx.mode === 'walk' &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)
    ) {
      e.preventDefault();
      toggleDoor();
    }
  });
  function animateDoors(dt) {
    for (const d of ctx.doors) {
      if (Math.abs(d.target - d.angle) < 1e-7) continue;
      const old = d.angle,
        delta = d.target - old;
      d.angle = old + Math.sign(delta) * Math.min(Math.abs(delta), ((Math.PI / 2) * dt) / 0.7);
      refreshDoor(d);
      // Stop a swinging leaf when it would intersect the player; never push through a wall.
      const h = d.oct.capsuleIntersect(ctx.player);
      if (h && h.depth > 1e-6) {
        d.angle = old;
        refreshDoor(d);
        ctx.status('Dörrens rörelse blockerad – backa undan.');
      } else {
        if (d.angle !== old) ctx.invalidateShadows?.();
        if (Math.abs(d.target - d.angle) < 1e-7)
          ctx.status(d.target === d.open ? 'Dörr öppen.' : 'Dörr stängd.');
      }
    }
  }

  Object.assign(ctx, { makeDoor, refreshDoor, animateDoors, useTarget });
}
