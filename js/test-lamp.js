import { normalizeLight } from './local-lights.js?v=local-lights2';
const id = 'builtin-table-lamp-v1';
export function init(ctx) {
  ctx.$('testLamp').onclick = () => ctx.guard(async () => {
    if (!ctx.building) throw Error('Välj Byggläge först.');
    await ctx.libraryReady;
    if (!ctx.models.has(id)) {
      const response = await fetch('./worlds/test-lamp-v1.glb');
      if (!response.ok) throw Error('Testlampan kunde inte hämtas.');
      const data = await response.arrayBuffer();
      const test = await new ctx.GLTFLoader().parseAsync(data.slice(0), '');
      try {
        if (new ctx.THREE.Box3().setFromObject(test.scene).isEmpty()) throw Error('Tom testmodell.');
      } finally { ctx.disposeGraph(test.scene); }
      const m = {
        id, kind: 'object', name: 'Testlampa.glb', data,
        portable: true, placementType: 'floor',
        light: normalizeLight({type:'point',color:'#ffe5b8',intensity:35,range:5,position:[0,.315,0],defaultOn:true})
      };
      await ctx.putRecord('models',m);
      ctx.models.set(id,ctx.modelMeta(m));
    }
    ctx.refreshModels();
    ctx.$('modelList').value=id;
    ctx.syncPortable();
    ctx.status('Testlampa vald. Välj Placera i världen och placera med F.');
  });
}
