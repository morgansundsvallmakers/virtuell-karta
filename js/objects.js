// objects subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx){
const objectRoot=new ctx.THREE.Group();ctx.scene.add(objectRoot);

async function makeInstance(record){const m=ctx.models.get(record.modelId);if(!m)throw Error('Modell saknas: '+record.modelId);const g=(await new ctx.GLTFLoader().parseAsync(await ctx.modelData(m.id),'')).scene;g.updateMatrixWorld(true);const box=new ctx.THREE.Box3().setFromObject(g);if(box.isEmpty())throw Error('Föremålet saknar geometri.');const wrap=new ctx.THREE.Group();wrap.add(g);g.position.y-=box.min.y;wrap.position.fromArray(record.position);wrap.rotation.y=record.rotation||0;objectRoot.add(wrap);wrap.updateWorldMatrix(true,true);const item={...record,node:wrap,oct:null};ctx.placed.set(record.id,item);refreshObject(item);return item;}
function refreshObject(item){item.node.position.fromArray(item.position);item.node.rotation.y=item.rotation||0;item.node.updateWorldMatrix(true,true);item.oct=new ctx.Octree().fromGraphNode(item.node);}
function removeInstance(id){const item=ctx.placed.get(id);if(!item)return;objectRoot.remove(item.node);item.node.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});ctx.placed.delete(id);if(ctx.selected===id)ctx.selected=null;}
function clearObjects(){ctx.cancelObject();for(const id of [...ctx.placed.keys()])removeInstance(id);ctx.selected=null;}

Object.assign(ctx,{objectRoot,makeInstance,refreshObject,removeInstance,clearObjects});
}
