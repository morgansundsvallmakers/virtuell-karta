// collision subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  function collision(c) {
    let best = ctx.tree.capsuleIntersect(c);
    for (const item of ctx.placed.values()) {
      const h = item.oct?.capsuleIntersect(c);
      if (h && (!best || h.depth > best.depth)) best = h;
    }
    for (const d of ctx.doors) {
      const h = d.oct?.capsuleIntersect(c);
      if (h && (!best || h.depth > best.depth)) best = h;
    }
    return best;
  }

  function resolveCapsule(c) {
    let floor = false,
      ceiling = false;
    for (let i = 0; i < 8; i++) {
      const hit = collision(c);
      if (!hit || hit.depth < 1e-8) break;
      const normal = hit.normal;
      if (normal.y > 0.55) floor = true;
      if (normal.y < -0.55) ceiling = true;
      c.translate(normal.clone().multiplyScalar(hit.depth + 1e-7));
    }
    return { floor, ceiling };
  }

  Object.assign(ctx, { collision, resolveCapsule });
}
