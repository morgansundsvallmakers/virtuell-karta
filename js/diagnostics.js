// Optional diagnostics. No scene scans or frame timing when disabled.
export function init(ctx) {
  const button = ctx.$('diagnosticsToggle');
  const culling = document.createElement('button');
  culling.type = 'button';
  culling.textContent = 'Föremålsculling: på';
  culling.setAttribute('aria-pressed', 'true');
  button.after(culling);
  culling.onclick = () => {
    ctx.objectCullingEnabled = ctx.objectCullingEnabled === false;
    culling.textContent = 'Föremålsculling: ' + (ctx.objectCullingEnabled ? 'på' : 'av');
    culling.setAttribute('aria-pressed', String(ctx.objectCullingEnabled));
  };
  const panel = document.createElement('div');
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Diagnostik');
  panel.style.cssText =
    'position:fixed;top:8px;right:8px;z-index:3;max-width:min(290px,48vw);max-height:60dvh;overflow:hidden;padding:8px 10px;border-radius:8px;background:#18212aeb;color:white;font:11px/1.35 system-ui;pointer-events:none;white-space:pre-line;font-variant-numeric:tabular-nums';
  document.body.append(panel);
  const fmt = (n) => Math.round(n).toLocaleString('sv-SE'),
    mib = (n) => (n / 1048576).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' MiB';
  const decimal = (n) =>
      n.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ms = (n) => decimal(n) + ' ms';
  const emptyTotals = () => ({
    physicsMs: 0,
    cameraMs: 0,
    collisionMs: 0,
    collisionCalls: 0,
    renderMs: 0,
    otherMs: 0
  });
  let start = null,
    frames = 0,
    totals = emptyTotals(),
    lastShadowUpdates = 0;
  function memory(roots) {
    const geometries = new Set(),
      textures = new Set(),
      buffers = new Set();
    let geo = 0,
      tex = 0,
      unknown = 0;
    function attr(a) {
      const arr = a?.isInterleavedBufferAttribute ? a.data.array : a?.array;
      if (arr?.buffer && !buffers.has(arr.buffer)) {
        buffers.add(arr.buffer);
        geo += arr.buffer.byteLength;
      }
    }
    function visit(o) {
      if (o.geometry && !geometries.has(o.geometry)) {
        const g = o.geometry;
        geometries.add(g);
        attr(g.index);
        for (const a of Object.values(g.attributes)) attr(a);
        for (const list of Object.values(g.morphAttributes || {})) for (const a of list) attr(a);
      }
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m)
          for (const t of Object.values(m))
            if (t?.isTexture && !textures.has(t)) {
              textures.add(t);
              const im = t.image;
              if (t.isCompressedTexture) {
                tex += (t.mipmaps || []).reduce((sum, m) => sum + (m.data?.byteLength || 0), 0);
                continue;
              }
              if (im?.width && im?.height)
                tex += im.width * im.height * 4 * (t.generateMipmaps ? 4 / 3 : 1);
              else unknown++;
            }
    }
    for (const root of roots) root?.traverse(visit);
    return { geo, tex, unknown };
  }
  // Octree may store the same triangle in multiple leaves. Count unique objects per tree.
  function collisionCount(trees) {
    const seen = new Set(),
      stack = trees.filter(Boolean);
    while (stack.length) {
      const tree = stack.pop();
      for (const t of tree.triangles || []) seen.add(t);
      for (const child of tree.subTrees || []) stack.push(child);
    }
    return seen.size;
  }
  const detailButton = ctx.$('diagnosticsDetails');
  const detail = document.createElement('dialog');
  detail.style.cssText =
    'color:white;background:#25323d;border:1px solid #71808e;border-radius:10px;width:min(850px,94vw);max-height:85dvh;overflow:auto';
  detail.innerHTML =
    '<h2>Resurser per modell</h2><p>Geometri och texturer räknas en gång per modell. Kollisioner summeras för alla placerade exemplar.</p><label>Sortera efter <select><option value="tex">Texturminne</option><option value="tri">Trianglar per modell</option><option value="collision">Kollisionstrianglar</option><option value="geo">Geometridata</option></select></label><div style="overflow:auto"></div><button>Stäng</button>';
  document.body.append(detail);
  const sort = detail.querySelector('select'),
    tableHost = detail.querySelector('div');
  detail.querySelector('button').onclick = () => detail.close();
  detailButton.onclick = () => {
    document.exitPointerLock?.();
    detail.showModal();
    renderDetails();
  };
  sort.onchange = renderDetails;
  function triangles(root) {
    let n = 0;
    root?.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const g = o.geometry;
        n +=
          Math.floor((g.index?.count ?? g.attributes.position?.count ?? 0) / 3) *
          (o.isInstancedMesh ? o.count : 1);
      }
    });
    return n;
  }
  function renderDetails() {
    if (!detail.open) return;
    const rows = [];
    if (ctx.world)
      rows.push({
        name: 'Grundvärlden',
        count: 1,
        tri: triangles(ctx.world),
        ...memory([ctx.world]),
        collision: collisionCount([ctx.tree, ...ctx.doors.map((d) => d.oct)])
      });
    const groups = new Map();
    for (const item of ctx.placed.values()) {
      if (!groups.has(item.modelId)) groups.set(item.modelId, []);
      groups.get(item.modelId).push(item);
    }
    for (const [id, e] of ctx.modelCache) {
      const items = groups.get(id) || [];
      rows.push({
        name: ctx.modelName(id),
        count: items.length,
        tri: triangles(e.root),
        ...memory([e.root]),
        collision: collisionCount(items.map((o) => o.oct))
      });
    }
    rows.sort((a, b) => b[sort.value] - a[sort.value]);
    const table = document.createElement('table');
    table.style.cssText =
      'border-collapse:collapse;width:100%;font-size:12px;font-variant-numeric:tabular-nums';
    function row(values, header = false) {
      const tr = document.createElement('tr');
      for (const v of values) {
        const td = document.createElement(header ? 'th' : 'td');
        td.textContent = v;
        td.style.cssText =
          'padding:7px;border-bottom:1px solid #71808e;text-align:right;white-space:nowrap';
        if (!tr.children.length) td.style.textAlign = 'left';
        tr.append(td);
      }
      table.append(tr);
    }
    row(
      [
        'Modell',
        'Antal',
        'Trianglar / modell',
        'Geometridata',
        'Texturminne (ca)',
        'Kollisioner totalt'
      ],
      true
    );
    for (const r of rows)
      row([
        r.name,
        fmt(r.count),
        fmt(r.tri),
        mib(r.geo),
        mib(r.tex) + (r.unknown ? ' + okänt' : ''),
        fmt(r.collision)
      ]);
    tableHost.replaceChildren(table);
  }
  function update(now, metrics) {
    if (start === null) {
      start = now;
      lastShadowUpdates = ctx.shadowMapUpdates || 0;
      return;
    }
    frames++;
    for (const key of Object.keys(totals)) totals[key] += metrics[key];
    const elapsed = now - start;
    if (elapsed < 1000) return;
    const fps = (frames * 1000) / elapsed;
    const shadowUpdates = (((ctx.shadowMapUpdates || 0) - lastShadowUpdates) * 1000) / elapsed;
    lastShadowUpdates = ctx.shadowMapUpdates || 0;
    const avg = Object.fromEntries(
      Object.entries(totals).map(([key, value]) => [key, value / frames])
    );
    start = now;
    frames = 0;
    totals = emptyTotals();
    const info = ctx.renderer.info,
      mem = memory([ctx.scene, ...[...ctx.modelCache.values()].map((e) => e.root)]),
      counts = new Map();
    for (const item of ctx.placed.values())
      counts.set(item.modelId, (counts.get(item.modelId) || 0) + 1);
    const models = [...ctx.modelCache.entries()]
      .map(([id, e]) => ({ name: ctx.modelName(id), count: counts.get(id) || 0, refs: e.refs }))
      .sort((a, b) => b.count - a.count);
    const lines = [
      'Diagnostik',
      fmt(fps) + ' FPS · ' + fmt(info.render.calls) + ' renderingsanrop',
      'Bildintervall: ' + ms(1000 / fps),
      'Fysik: ' + ms(avg.physicsMs) + ' · kamera/vy: ' + ms(avg.cameraMs),
      'Varav kapselkollision: ' + ms(avg.collisionMs) + ' (' + fmt(avg.collisionCalls) + ' anrop)',
      'Rendering (CPU): ' + ms(avg.renderMs),
      'Övrigt (CPU): ' + ms(avg.otherMs),
      'Renderade trianglar: ' + fmt(info.render.triangles),
      ctx.objectCullingStats?.active
        ? 'Skymda föremål: ' + fmt(ctx.objectCullingStats.hidden) + '/' + fmt(ctx.objectCullingStats.tested) +
          ' · ' + ms(ctx.objectCullingStats.ms) + ' · ytor: ' + fmt(ctx.objectCullingStats.rectangles)
        : 'Föremålsculling: ' + (ctx.objectCullingEnabled === false ? 'av' : 'vilande'),
      'Skuggkartor: ' + (ctx.renderer.shadowMap.enabled ? fmt(shadowUpdates) + '/s' : 'av'),
      'GPU-geometrier: ' +
        fmt(info.memory.geometries) +
        ' · texturer: ' +
        fmt(info.memory.textures),
      'Föremål: ' + fmt(ctx.placed.size) + ' · cachemodeller: ' + fmt(models.length),
      'Geometridata: ' + mib(mem.geo),
      'Texturminne (ca): ' + mib(mem.tex) + (mem.unknown ? ' + okänt' : ''),
      'Kollisionstrianglar: ' +
        fmt(
          collisionCount([
            ctx.tree,
            ...ctx.doors.map((d) => d.oct),
            ...[...ctx.placed.values()].map((o) => o.oct)
          ])
        ),
      ...models.slice(0, 5).map((m) => m.name + ': ' + m.count + ' st (' + m.refs + ' ref.)')
    ];
    if (models.length > 5) lines.push('… ' + (models.length - 5) + ' fler modeller');
    panel.textContent = lines.join('\n');
    renderDetails();
  }
  button.onclick = () => {
    const enabled = panel.hidden;
    panel.hidden = !enabled;
    if (!enabled && detail.open) detail.close();
    button.textContent = 'Diagnostik: ' + (enabled ? 'på' : 'av');
    button.setAttribute('aria-pressed', String(enabled));
    start = null;
    frames = 0;
    totals = emptyTotals();
    ctx.diagnosticsFrame = enabled ? update : null;
    if (enabled) panel.textContent = 'Diagnostik\nSamlar mätvärden…';
  };
  ctx.diagnosticsFrame = null;
}
