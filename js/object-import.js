import { normalizeLight } from './local-lights.js?v=local-lights3';
// Import a GLB into the model library and offer optional placement.
export function initObjectImport(ctx, { guard, hold }) {
  let importedModelId = null;
  function hideImportChoice() {
    importedModelId = null;
    ctx.$('importChoice').hidden = true;
  }
  ctx.$('importKeep').onclick = () => {
    hideImportChoice();
    ctx.status('Föremålet finns kvar i biblioteket.');
  };
  ctx.$('importPlace').onclick = () =>
    guard(async () => {
      if (!ctx.building || !importedModelId) throw Error('Välj Byggläge först.');
      await hold(importedModelId);
      hideImportChoice();
    });
  ctx.$('importObjectButton').onclick = () => {
    if (!ctx.building) {
      ctx.status('Välj Byggläge för att importera föremål.');
      return;
    }
    if (ctx.busy) {
      ctx.status('En annan åtgärd pågår.');
      return;
    }
    ctx.$('objectFile').click();
  };
  ctx.$('objectFile').onchange = () =>
    guard(async () => {
      if (!ctx.building) throw Error('Välj Byggläge först.');
      const f = ctx.$('objectFile').files[0];
      ctx.$('objectFile').value = '';
      if (!f) return;
      const data = await f.arrayBuffer();
      const test = await new ctx.GLTFLoader().parseAsync(data.slice(0), '');
      const light = normalizeLight(test.parser?.json?.extras?.virtualLight);
      try {
        if (new ctx.THREE.Box3().setFromObject(test.scene).isEmpty()) throw Error('Tom modell.');
      } finally {
        ctx.disposeGraph(test.scene);
      }
      const m = await ctx.asset(data, f.name, 'object', light ? { light } : {});
      ctx.$('modelList').value = m.id;
      ctx.syncPortable();
      importedModelId = m.id;
      ctx.$('importMessage').textContent = m.name + ' har lagts till i biblioteket.';
      ctx.$('importPlace').disabled =
        !ctx.world || !ctx.sceneRecord || ctx.mode !== 'walk' || !!ctx.pending;
      ctx.$('importChoice').hidden = false;
      ctx.status('Föremål importerat. Välj om du vill placera det nu.');
      ctx.$('importChoice').scrollIntoView({ block: 'nearest' });
    });
  return { hideImportChoice };
}
