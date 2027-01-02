// One rendered frame, with eight unchanged physics substeps in walk mode.
export function runFrame(ctx, now, dt) {
  const report = ctx.diagnosticsFrame;
  const metrics = report
    ? { physicsMs: 0, cameraMs: 0, collisionMs: 0, collisionCalls: 0, renderMs: 0, otherMs: 0 }
    : null;
  ctx.frameMetrics = metrics;
  let start = metrics ? performance.now() : 0;
  try {
    if (ctx.world && ctx.mode === 'walk' && !ctx.busy && !ctx.portalDialogOpen?.()) {
      for (let i = 0; i < 8; i++) {
        ctx.animateDoors(dt / 8);
        ctx.step(dt / 8);
        ctx.checkPortalCrossing?.();
      }
      if (metrics) {
        const end = performance.now();
        metrics.physicsMs = end - start;
        start = end;
      }
      ctx.updateCamera(dt);
    } else if (ctx.mode === 'overview') ctx.orbit.update();

    if (metrics) {
      const end = performance.now();
      metrics.cameraMs = end - start;
      start = end;
    }
    ctx.updateInteraction();
    ctx.updateRadiation(now);
    if (metrics) {
      const end = performance.now();
      metrics.otherMs = end - start;
      start = end;
    }
    // This measures elapsed CPU-side render submission, not GPU completion.
    ctx.renderPortalView?.();
    if (ctx.renderWithObjectCulling) ctx.renderWithObjectCulling(() => ctx.renderFrame());
    else ctx.renderFrame();
    if (metrics) metrics.renderMs = performance.now() - start;
  } finally {
    ctx.frameMetrics = null;
  }
  if (report) report(now, metrics);
}
