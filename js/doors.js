import { objectActionTarget, activateObject } from './object-actions.js?v=local-lights3';
import { capsuleOverlapsBounds } from './collision.js?v=doorperf1';
// doors subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  // A door owns one tree in its reference pose. Transform the capsule instead of
  // transforming and subdividing every triangle on each physics substep.
  const doorRay = new ctx.THREE.Raycaster();
  const doorAxis = new ctx.THREE.Vector3(0, 1, 0);
  let probe, turn, x, y, z;
  // Capsules remain capsules only under a similarity transform. A door under
  // a nonuniformly scaled parent can shear as it rotates: retain the exact
  // world-space collision path in that exceptional case.
  function similarityScale(matrix) {
    x ??= new ctx.THREE.Vector3();
    y ??= new ctx.THREE.Vector3();
    z ??= new ctx.THREE.Vector3();
    x.setFromMatrixColumn(matrix, 0);
    y.setFromMatrixColumn(matrix, 1);
    z.setFromMatrixColumn(matrix, 2);
    const s = x.lengthSq(),
      tolerance = s * 1e-6;
    if (
      !Number.isFinite(s) ||
      s < 1e-12 ||
      Math.abs(y.lengthSq() - s) > tolerance ||
      Math.abs(z.lengthSq() - s) > tolerance ||
      Math.abs(x.dot(y)) > tolerance ||
      Math.abs(x.dot(z)) > tolerance ||
      Math.abs(y.dot(z)) > tolerance ||
      matrix.determinant() <= 0
    )
      return 0;
    return Math.sqrt(s);
  }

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
      referenceOct: null,
      referenceInverse: new ctx.THREE.Matrix4(),
      toWorld: new ctx.THREE.Matrix4(),
      toReference: new ctx.THREE.Matrix4(),
      bounds: new ctx.THREE.Box3(),
      collisionScale: 0,
      blocked: false,
      range: Number(u.interactionDistanceM) || 2.2
    };
  }
  function refreshDoor(d) {
    turn ??= new ctx.THREE.Quaternion();
    d.node.quaternion.copy(d.base).multiply(turn.setFromAxisAngle(doorAxis, d.angle));
    d.node.updateWorldMatrix(true, true);
    if (!d.referenceOct) {
      d.referenceOct = new ctx.Octree().fromGraphNode(d.node);
      d.referenceInverse.copy(d.node.matrixWorld).invert();
    }
    d.toWorld.multiplyMatrices(d.node.matrixWorld, d.referenceInverse);
    d.collisionScale = similarityScale(d.toWorld);
    if (d.collisionScale) {
      d.oct = d.referenceOct;
      d.toReference.copy(d.toWorld).invert();
      d.bounds.copy(d.referenceOct.bounds).applyMatrix4(d.toWorld);
    } else {
      d.oct = new ctx.Octree().fromGraphNode(d.node);
      d.bounds.copy(d.oct.bounds);
    }
  }

  function doorCollision(d, capsule) {
    if (!d.oct || !capsuleOverlapsBounds(capsule, d.bounds)) return false;
    if (!d.collisionScale) return d.oct.capsuleIntersect(capsule);
    probe ??= new ctx.Capsule();
    probe.copy(capsule);
    probe.start.applyMatrix4(d.toReference);
    probe.end.applyMatrix4(d.toReference);
    probe.radius /= d.collisionScale;
    if (!capsuleOverlapsBounds(probe, d.oct.bounds)) return false;
    const h = d.oct.capsuleIntersect(probe);
    if (h) {
      h.normal.transformDirection(d.toWorld);
      h.depth *= d.collisionScale;
    }
    return h;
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
      doorRay
        .intersectObjects([ctx.world, ctx.objectRoot, ctx.portalRoot].filter(Boolean), true)
        .filter((h) => {
          let o = h.object;
          while (o) {
            if (!o.visible) return false;
            o = o.parent;
          }
          return true;
        });
    const portal = ctx.portalTarget?.(hits[0]);
    if (portal) return portal;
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
    if (ctx.busy || ctx.portalDialogOpen?.()) return;
    const target = useTarget();
    if (!target) return;
    if (target.portal) {
      ctx.guard(() => ctx.activatePortal(target.portal));
      return;
    }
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
      const h = doorCollision(d, ctx.player);
      if (h && h.depth > 1e-6) {
        d.angle = old;
        refreshDoor(d);
        if (!d.blocked) {
          ctx.finishDoorShadows?.();
          ctx.status('Dörrens rörelse blockerad – backa undan.');
        }
        d.blocked = true;
      } else {
        d.blocked = false;
        const done = Math.abs(d.target - d.angle) < 1e-7;
        if (d.angle !== old) {
          if (ctx.invalidateDoorShadows) ctx.invalidateDoorShadows(done);
          else ctx.invalidateShadows?.();
        }
        if (done) ctx.status(d.target === d.open ? 'Dörr öppen.' : 'Dörr stängd.');
      }
    }
  }

  Object.assign(ctx, { makeDoor, refreshDoor, doorCollision, animateDoors, useTarget });
}
