// player subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  const radius = 0.19,
    eye = 1.7,
    player = new ctx.Capsule(
      new ctx.THREE.Vector3(0, radius, 0),
      new ctx.THREE.Vector3(0, eye - radius, 0),
      radius
    );
  let crouching = false,
    prone = false,
    previousCrouch = false,
    lean = 0;
  const PRONE_EYE = 0.3,
    CROUCH_EYE = 1.05,
    normalFov = ctx.camera.fov;
  let zoomed = false;
  const bobControl = ctx.$('headBob');
  const bobKey = 'virtuell-karta.headBob';
  let bobPhase = 0,
    bobAmount = 0;
  try {
    const saved = localStorage.getItem(bobKey);
    if (['off', 'subtle', 'normal'].includes(saved)) bobControl.value = saved;
  } catch {}
  bobControl.onchange = () => {
    try {
      localStorage.setItem(bobKey, bobControl.value);
    } catch {}
    if (bobControl.value === 'off') bobAmount = 0;
  };
  function setZoom(value) {
    zoomed = !!value && ctx.mode === 'walk';
    ctx.camera.fov = zoomed ? normalFov / 2 : normalFov;
    ctx.camera.updateProjectionMatrix();
    ctx.$('zoomAction').setAttribute('aria-pressed', String(zoomed));
  }
  function syncPosture() {
    ctx.$('crouchAction').setAttribute('aria-pressed', String(crouching && !prone));
    ctx.$('crouchAction').textContent = crouching && !prone ? 'Res dig (C)' : 'Huka (C)';
    ctx.$('proneAction').setAttribute('aria-pressed', String(prone));
    ctx.$('proneAction').textContent = prone ? 'Res dig (Z)' : 'Ligg (Z)';
  }
  function toggleProne() {
    if (!ctx.world || ctx.mode !== 'walk') return;
    if (prone) {
      prone = false;
      crouching = previousCrouch;
    } else {
      previousCrouch = crouching;
      prone = true;
    }
    syncPosture();
  }
  function toggleCrouch() {
    if (!ctx.world || ctx.mode !== 'walk') return;
    if (prone) {
      prone = false;
      crouching = true;
    } else crouching = !crouching;
    syncPosture();
  }
  function height() {
    return player.end.y - player.start.y + 2 * player.radius;
  }
  function updateHeight(dt) {
    const target = prone ? PRONE_EYE : crouching ? CROUCH_EYE : eye,
      current = height();
    const next = current + ctx.THREE.MathUtils.clamp(target - current, -3 * dt, 3 * dt);
    if (Math.abs(next - current) < 1e-6) return;
    // At low height shrink the radius too; keep the bottom at the same level.
    const trial = player.clone(),
      bottom = player.start.y - player.radius;
    trial.radius = Math.min(radius, next / 2);
    trial.start.y = bottom + trial.radius;
    trial.end.y = bottom + next - trial.radius;
    if (next > current) {
      const hit = ctx.collision(trial);
      if (hit && hit.depth > 1e-6) {
        prone = current < CROUCH_EYE - 0.01;
        crouching = !prone;
        syncPosture();
        ctx.status('Inte tillräckligt utrymme för att resa sig.');
        return;
      }
    }
    player.copy(trial);
  }
  // Keep the bob phase/amplitude tied to actual movement on each physics step,
  // but do not move the camera or query its collision until the frame is complete.
  function updateBob(dt, distance, speed) {
    const moving = ctx.grounded && distance > 0.00001 && !prone && !zoomed;
    const running = speed > 3;
    const strength = bobControl.value === 'normal' ? 1 : bobControl.value === 'subtle' ? 0.5 : 0;
    const targetBob = moving ? strength * (running ? 0.04 : crouching ? 0.008 : 0.015) : 0;
    bobAmount += (targetBob - bobAmount) * (1 - Math.exp(-12 * dt));
    if (!strength) bobAmount = 0;
    if (moving)
      bobPhase = (bobPhase + (distance * 2 * Math.PI) / (running ? 1.8 : 1.2)) % (2 * Math.PI);
  }
  function bobOffset() {
    return bobAmount * (1 - Math.cos(bobPhase));
  }
  function updateCamera(dt) {
    const base = player.end.clone().addScaledVector(up, player.radius);
    const desired = Number(keys.has('KeyT')) - Number(keys.has('KeyQ'));
    const target = prone ? 0 : desired;
    lean += ctx.THREE.MathUtils.clamp(target - lean, -6 * dt, 6 * dt);
    if (Math.abs(lean) < 1e-6) lean = 0;
    ctx.camera.position.copy(base);
    let fraction = 1;
    // Do not probe a stationary eye. Only sweep the lateral offset when leaning
    // (including the smooth return to center after releasing the key).
    if (lean !== 0) {
      const side = new ctx.THREE.Vector3(Math.cos(ctx.yaw), 0, -Math.sin(ctx.yaw));
      const probe = new ctx.Capsule(base.clone(), base.clone(), 0.08);
      for (let i = 1; i <= 8; i++) {
        const p = base.clone().addScaledVector(side, (0.2 * lean * i) / 8);
        probe.start.copy(p);
        probe.end.copy(p).y += 0.001;
        const hit = ctx.collision(probe);
        if (hit && hit.depth > 1e-6) {
          fraction = (i - 1) / 8;
          break;
        }
      }
      ctx.camera.position.addScaledVector(side, 0.2 * lean * fraction);
    }
    // Downward-only offset keeps the eye below its normal collision height.
    ctx.camera.position.y -= bobOffset();
    ctx.camera.rotation.set(ctx.pitch, ctx.yaw, (-lean * fraction * Math.PI) / 15, 'YXZ');
  }
  ctx.jumpQueued = false;
  const keys = new Set();
  function setMode(m) {
    ctx.mode = m;
    setZoom(false);
    ctx.orbit.enabled = m === 'overview';
    ctx.$('pad').style.display = m === 'walk' ? 'grid' : 'none';
    ctx.$('actions').style.display = m === 'walk' ? 'flex' : 'none';
    keys.clear();
    bobPhase = bobAmount = 0;
    ctx.jumpQueued = false;
    let roofsChanged = false;
    for (const o of ctx.roofs) {
      const visible = m === 'walk';
      if (o.visible !== visible) {
        o.visible = visible;
        roofsChanged = true;
      }
    }
    if (roofsChanged) ctx.invalidateShadows?.();
  }
  function reset() {
    if (!ctx.world) return;
    crouching = false;
    prone = false;
    previousCrouch = false;
    lean = 0;
    bobPhase = bobAmount = 0;
    player.radius = radius;
    syncPosture();
    setZoom(false);
    ctx.vy = 0;
    ctx.grounded = false;
    ctx.jumpQueued = false;
    ctx.yaw = 0;
    ctx.pitch = 0;
    player.start.copy(ctx.spawn).add(new ctx.THREE.Vector3(0, radius - eye, 0));
    player.end.copy(ctx.spawn).add(new ctx.THREE.Vector3(0, -radius, 0));
    ctx.camera.position.copy(ctx.spawn);
    ctx.camera.rotation.set(0, 0, 0, 'YXZ');
  }
  // Ordinary collision queries are one-sided. Reject arrival inside a closed
  // solid even when the capsule is entirely behind its outward-facing faces.
  function insideSolid(tree, point) {
    if (!tree?.getRayTriangles || (tree.bounds && !tree.bounds.containsPoint(point))) return false;
    const ray = new ctx.THREE.Ray(),
      hit = new ctx.THREE.Vector3(),
      normal = new ctx.THREE.Vector3();
    ray.origin.copy(point);
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      ray.direction.set(x, 0, z);
      const triangles = [];
      tree.getRayTriangles(ray, triangles);
      let nearest = Infinity,
        outward = false;
      for (const triangle of triangles) {
        const p = ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, hit);
        if (!p) continue;
        const distance = p.distanceToSquared(point);
        if (distance < nearest) {
          nearest = distance;
          outward = triangle.getNormal(normal).dot(ray.direction) > 0;
        }
      }
      if (!outward) return false;
    }
    return true;
  }
  // Arrival is a standing capsule with a small floor clearance.
  function arriveAt(position, yaw = 0, { preserveKeys = false } = {}) {
    if (
      !Array.isArray(position) ||
      position.length !== 3 ||
      !position.every(Number.isFinite) ||
      !Number.isFinite(yaw)
    )
      throw Error('Ogiltig ankomstpunkt.');
    const point = new ctx.THREE.Vector3(...position);
    const trial = new ctx.Capsule(
      point.clone().add(new ctx.THREE.Vector3(0, radius - eye, 0)),
      point.clone().add(new ctx.THREE.Vector3(0, -radius, 0)),
      radius
    );
    const hit = ctx.collision(trial);
    const center = trial.getCenter(new ctx.THREE.Vector3());
    if (
      (hit && hit.depth > 0.001) ||
      insideSolid(ctx.tree, center) ||
      [...ctx.placed.values()].some((item) => insideSolid(item.oct, center))
    )
      throw Error('Ankomsten är blockerad.');
    const floor = trial.clone().translate(new ctx.THREE.Vector3(0, -0.18, 0));
    const contact = ctx.collision(floor);
    if (!contact || contact.normal.y < 0.55) throw Error('Ankomstpunkten saknar golv.');
    const original = ctx.spawn.clone();
    ctx.spawn.copy(point);
    reset();
    ctx.spawn.copy(original);
    ctx.yaw = yaw;
    ctx.camera.rotation.set(0, yaw, 0, 'YXZ');
    if (!preserveKeys) ctx.keys?.clear();
  }
  function walk() {
    if (!ctx.world) return;
    setMode('walk');
    reset();
  }
  function overview() {
    if (!ctx.world) return;
    ctx.cancelObject();
    document.exitPointerLock?.();
    setMode('overview');
    const c = ctx.bounds.getCenter(new ctx.THREE.Vector3()),
      d = Math.max(3, ctx.bounds.getSize(new ctx.THREE.Vector3()).length());
    ctx.camera.position.copy(c).add(new ctx.THREE.Vector3(d * 0.4, d * 0.8, d * 0.5));
    ctx.orbit.target.copy(c);
    ctx.orbit.update();
  }
  ctx.$('walk').onclick = walk;
  ctx.$('overview').onclick = overview;
  ctx.$('reset').onclick = () => (ctx.mode === 'walk' ? reset() : overview());

  // Keep the narrow player capsule for existing doorways. Explicit step-up
  // rather than increasing radius (which would block narrow openings).
  const STEP_HEIGHT = 0.3,
    WALK_SPEED = 2.2,
    RUN_SPEED = 4.8,
    GRAVITY = 12,
    JUMP_SPEED = 3.6;
  const up = new ctx.THREE.Vector3(0, 1, 0);

  function step(dt) {
    updateHeight(dt);
    const f =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const s =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const n = Math.hypot(f, s) || 1,
      speed =
        prone || height() < CROUCH_EYE - 0.01
          ? 0.5
          : crouching || height() < eye - 0.01
            ? WALK_SPEED * 0.5
            : keys.has('ShiftLeft') || keys.has('ShiftRight')
              ? RUN_SPEED
              : WALK_SPEED;
    const horizontal = new ctx.THREE.Vector3(
      ((s * Math.cos(ctx.yaw) - f * Math.sin(ctx.yaw)) * speed * dt) / n,
      0,
      ((-s * Math.sin(ctx.yaw) - f * Math.cos(ctx.yaw)) * speed * dt) / n
    );
    const wasGrounded = ctx.grounded;
    if (ctx.jumpQueued && ctx.grounded && !crouching && !prone && height() >= eye - 0.01) {
      ctx.vy = JUMP_SPEED;
      ctx.grounded = false;
    }
    ctx.jumpQueued = false;
    const canStep = wasGrounded && ctx.vy <= 0 && !prone && height() >= CROUCH_EYE - 0.01;
    // Compare ordinary horizontal motion with a raised, swept step candidate.
    const before = player.clone();
    player.translate(horizontal);
    ctx.resolveCapsule(player);
    if (canStep && horizontal.lengthSq() > 1e-10) {
      const progress = (c) =>
        c.start.clone().sub(before.start).dot(horizontal) / horizontal.lengthSq();
      if (progress(player) < 0.8) {
        const trial = before.clone();
        let clear = true;
        for (let i = 0; i < 6; i++) {
          trial.translate(up.clone().multiplyScalar(STEP_HEIGHT / 6));
          if (ctx.collision(trial)) {
            clear = false;
            break;
          }
        }
        if (clear) {
          // A tiny physics substep may leave the capsule on the rounded
          // front edge of a tread. Probe a little farther along the raised
          // path until a walkable landing is found. Never cross an obstacle
          // in the raised sweep, and keep the original height limit.
          const direction = horizontal.clone().normalize();
          const maxExtra = Math.min(player.radius * 0.5, 0.1);
          const probe = trial.clone();
          probe.translate(horizontal);
          for (let i = 0; i <= 4; i++) {
            if (i > 0) probe.translate(direction.clone().multiplyScalar(maxExtra / 4));
            const obstruction = ctx.collision(probe);
            if (obstruction && obstruction.depth > 1e-6) break;
            const candidate = probe.clone();
            let landed = false;
            for (let j = 0; j < 24; j++) {
              candidate.translate(up.clone().multiplyScalar(-0.015));
              const hit = ctx.collision(candidate);
              if (hit && hit.depth > 1e-8) {
                const contact = ctx.resolveCapsule(candidate);
                landed = contact.floor;
                break;
              }
            }
            const rise = candidate.start.y - before.start.y;
            const residual = ctx.collision(candidate);
            if (
              landed &&
              (!residual || residual.depth <= 1e-6) &&
              rise >= (i === 0 ? -0.06 : 0.025) &&
              rise <= STEP_HEIGHT + 0.01 &&
              progress(candidate) > 0.9 &&
              progress(candidate) > progress(player) + 0.05
            ) {
              player.copy(candidate);
              break;
            }
          }
        }
      }
    }
    ctx.vy = Math.max(-20, ctx.vy - GRAVITY * dt);
    player.translate(up.clone().multiplyScalar(ctx.vy * dt));
    const contact = ctx.resolveCapsule(player);
    ctx.grounded = contact.floor && ctx.vy <= 0;
    if (ctx.grounded || (contact.ceiling && ctx.vy > 0)) ctx.vy = 0;
    const distance = Math.min(
      horizontal.length(),
      Math.hypot(player.start.x - before.start.x, player.start.z - before.start.z)
    );
    updateBob(dt, distance, speed);
    if (player.end.y + player.radius - bobOffset() < ctx.bounds.min.y - 5) reset();
  }

  Object.assign(ctx, {
    radius,
    eye,
    player,
    keys,
    walk,
    overview,
    reset,
    arriveAt,
    step,
    updateCamera,
    setMode,
    toggleCrouch,
    toggleProne,
    setZoom
  });
}
