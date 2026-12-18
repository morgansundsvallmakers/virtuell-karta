// library subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  function refreshModels() {
    const old = ctx.$('modelList').value;
    ctx.$('modelList').replaceChildren();
    for (const m of ctx.models.values()) {
      if (m.kind !== 'object') continue;
      const o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.name + ' · ' + formatSize(m.size || 0);
      ctx.$('modelList').append(o);
    }
    if (ctx.models.has(old)) ctx.$('modelList').value = old;
    syncPortable();
  }
  async function asset(data, name, kind) {
    const m = { id: ctx.uid(), name, kind, data };
    await ctx.putRecord('models', m);
    ctx.models.set(m.id, ctx.modelMeta(m));
    refreshModels();
    return m;
  }

  function modelName(id) {
    return (ctx.models.get(id)?.name || 'föremål').replace(/\.glb$/i, '');
  }
  function isPortable(m) {
    return (
      m?.portable === true ||
      (m?.portable === undefined && /kaffemugg|mug|kopp/i.test(m?.name || ''))
    );
  }
  function syncPortable() {
    const m = ctx.models.get(ctx.$('modelList').value);
    ctx.$('portable').checked = isPortable(m);
    const hidden = ctx.$('hiddenInteraction');
    if (hidden) hidden.checked = m?.hiddenInteraction === true;
    const select = ctx.$('placementType');
    if (select) select.value = placementType(m);
  }
  function placementType(m) {
    return ['wall', 'ceiling'].includes(m?.placementType) ? m.placementType : 'floor';
  }

  const formatSize = (n) =>
    n >= 1048576
      ? (n / 1048576).toLocaleString('sv-SE', { maximumFractionDigits: 2 }) + ' MiB'
      : Math.round(n / 1024) + ' KiB';
  const dialog = document.createElement('dialog');
  dialog.style.cssText =
    'color:white;background:#25323d;border:1px solid #71808e;border-radius:10px;width:min(700px,94vw);max-height:85dvh;overflow:auto';
  dialog.innerHTML =
    '<h2>Modellbibliotek</h2><p id="libraryTotals"></p><label>Sortera <select id="librarySort"><option value="size">Filstorlek</option><option value="name">Namn</option><option value="count">Antal exemplar</option></select></label><div id="libraryRows"></div><p><button id="libraryClean">Rensa oanvända föremål</button><button id="libraryWorldClean">Rensa gamla grundmodeller</button><button id="libraryClose">Stäng</button></p><small>Radering skyddar alla sparade scener och den aktiva världen. Exportera gärna en säkerhetskopia först.</small>';
  document.body.append(dialog);
  const $ = ctx.$;
  function activeIds() {
    return [
      ctx.sceneRecord?.baseId,
      ...[...ctx.placed.values()].map((o) => o.modelId),
      ctx.pending?.modelId
    ].filter(Boolean);
  }
  async function inventory() {
    const saved = await ctx.allRecords('scenes'),
      counts = new Map(),
      bases = new Set();
    const count = (id) => counts.set(id, (counts.get(id) || 0) + 1);
    for (const scene of saved) {
      if (scene.baseId) bases.add(scene.baseId);
      for (const o of scene.objects || []) {
        bases.add(o.modelId);
        if (scene.id !== ctx.sceneRecord?.id) count(o.modelId);
      }
    }
    for (const o of ctx.placed.values()) count(o.modelId);
    for (const id of activeIds()) bases.add(id);
    const rows = [...ctx.models.values()].map((m) => ({
      m,
      size: m.size || 0,
      count: counts.get(m.id) || 0,
      used: bases.has(m.id) || counts.has(m.id)
    }));
    return rows;
  }
  async function renderLibrary() {
    const rows = await inventory(),
      order = $('librarySort').value;
    rows.sort((a, b) =>
      order === 'name'
        ? a.m.name.localeCompare(b.m.name, 'sv')
        : order === 'count'
          ? b.count - a.count
          : b.size - a.size
    );
    const totals = rows.reduce((n, r) => n + r.size, 0),
      free = rows.filter((r) => !r.used).reduce((n, r) => n + r.size, 0);
    $('libraryTotals').textContent =
      rows.length +
      ' modeller · ' +
      formatSize(totals) +
      ' modelldata · ' +
      formatSize(free) +
      ' utan aktiva referenser';
    const root = $('libraryRows');
    root.replaceChildren();
    for (const r of rows) {
      const line = document.createElement('div');
      line.style.cssText = 'border-top:1px solid #71808e;padding:8px 0;overflow-wrap:anywhere';
      const name = document.createElement('strong');
      name.textContent = r.m.name;
      const details = document.createElement('div');
      details.textContent =
        formatSize(r.size) +
        ' · ' +
        (r.m.kind === 'world' ? 'Grundmodell' : r.count + ' placerade exemplar') +
        ' · ' +
        (r.used ? 'Skyddad' : 'Oanvänd');
      const button = document.createElement('button');
      button.textContent = 'Radera modell';
      button.disabled = r.used;
      button.onclick = () =>
        ctx.guard(async () => {
          if (confirm('Radera ' + r.m.name + ' ur biblioteket?')) await remove([r.m.id]);
        });
      line.append(name, details, button);
      root.append(line);
    }
    $('libraryClean').disabled = !rows.some((r) => !r.used && r.m.kind === 'object');
    $('libraryWorldClean').disabled = !rows.some((r) => !r.used && r.m.kind === 'world');
  }
  async function remove(ids) {
    const removed = await ctx.removeUnusedModels(ids, activeIds());
    for (const id of removed) ctx.models.delete(id);
    refreshModels();
    await renderLibrary();
    ctx.status(removed.length + ' modeller raderade.');
  }
  async function clean(kind) {
    const rows = (await inventory()).filter((r) => r.m.kind === kind && !r.used);
    if (
      rows.length &&
      confirm(
        'Radera ' +
          rows.length +
          ' oanvända modeller (' +
          formatSize(rows.reduce((n, r) => n + r.size, 0)) +
          ')?'
      )
    )
      await remove(rows.map((r) => r.m.id));
  }
  $('libraryClean').onclick = () => ctx.guard(() => clean('object'));
  $('libraryWorldClean').onclick = () => ctx.guard(() => clean('world'));
  $('librarySort').onchange = () => ctx.guard(renderLibrary);
  $('libraryClose').onclick = () => dialog.close();
  const opener = document.createElement('button');
  opener.textContent = 'Hantera modellbibliotek';
  $('modelList').after(opener);
  opener.onclick = () =>
    ctx.guard(async () => {
      await libraryReady;
      await renderLibrary();
      document.exitPointerLock?.();
      dialog.showModal();
    });
  const libraryReady = (async () => {
    for (const m of await ctx.allRecords('modelMeta')) ctx.models.set(m.id, m);
    refreshModels();
  })().catch((e) => ctx.status('Modellbibliotek: ' + e.message));

  Object.assign(ctx, {
    refreshModels,
    asset,
    modelName,
    isPortable,
    syncPortable,
    placementType,
    libraryReady
  });
}
