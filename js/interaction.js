// interaction subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx){
function info(){ctx.$('objectInfo').textContent=ctx.placed.size+' utplacerade föremål'+(ctx.pending?' · Håller: '+ctx.modelName(ctx.pending.modelId):'');}

function cancelObject(){if(ctx.pending){const p=ctx.pending;ctx.pending=null;try{if(p.original){p.original.node.visible=true;ctx.refreshObject(p.original);}}finally{p.ghostMaterial.dispose();ctx.releaseModel(p.hand);ctx.releaseModel(p.ghost);}}ctx.placement=null;info();}

async function guard(fn){if(ctx.busy)return;ctx.busy=true;try{await fn();}catch(e){ctx.status(e.message||String(e));}finally{ctx.busy=false;info();}}

let importedModelId=null;
function hideImportChoice(){importedModelId=null;ctx.$('importChoice').hidden=true;}
ctx.$('importKeep').onclick=()=>{hideImportChoice();ctx.status('Föremålet finns kvar i biblioteket.');};
ctx.$('importPlace').onclick=()=>guard(async()=>{if(!ctx.building||!importedModelId)throw Error('Välj Byggläge först.');await hold(importedModelId);hideImportChoice();});
ctx.$('objectsToggle').onclick=()=>{ctx.$('objectsPanel').hidden=!ctx.$('objectsPanel').hidden;};
ctx.$('importObjectButton').onclick=()=>{if(!ctx.building){ctx.status('Välj Byggläge för att importera föremål.');return;}if(ctx.busy){ctx.status('En annan åtgärd pågår.');return;}ctx.$('objectFile').click();};
ctx.$('objectFile').onchange=()=>guard(async()=>{if(!ctx.building)throw Error('Välj Byggläge först.');const f=ctx.$('objectFile').files[0];ctx.$('objectFile').value='';if(!f)return;const data=await f.arrayBuffer();const test=await new ctx.GLTFLoader().parseAsync(data.slice(0),'');try{if(new ctx.THREE.Box3().setFromObject(test.scene).isEmpty())throw Error('Tom modell.');}finally{ctx.disposeGraph(test.scene);}const m=await ctx.asset(data,f.name,'object');ctx.$('modelList').value=m.id;ctx.syncPortable();importedModelId=m.id;ctx.$('importMessage').textContent=m.name+' har lagts till i biblioteket.';ctx.$('importPlace').disabled=!ctx.world||!ctx.sceneRecord||ctx.mode!=='walk'||!!ctx.pending;ctx.$('importChoice').hidden=false;ctx.status('Föremål importerat. Välj om du vill placera det nu.');ctx.$('importChoice').scrollIntoView({block:'nearest'});});

const outline=new ctx.THREE.BoxHelper(new ctx.THREE.Object3D(),0x75d8ff);outline.visible=false;ctx.scene.add(outline);
const ghostMat=new ctx.THREE.MeshBasicMaterial({color:0x42dc91,transparent:true,opacity:.43,depthWrite:false,side:ctx.THREE.DoubleSide});
function visibleHit(h){let o=h.object;while(o){if(!o.visible)return false;o=o.parent;}return true;}
function owner(o){while(o&&o.parent!==ctx.objectRoot)o=o.parent;return [...ctx.placed.values()].find(i=>i.node===o);}
function rayHit(range=3){if(!ctx.world)return null;ctx.camera.updateWorldMatrix(true,false);ctx.objectRay.set(ctx.camera.getWorldPosition(new ctx.THREE.Vector3()),ctx.camera.getWorldDirection(new ctx.THREE.Vector3()));ctx.objectRay.far=range;return ctx.objectRay.intersectObjects([ctx.world,ctx.objectRoot],true).find(visibleHit)||null;}
function allowed(item){return item&&(ctx.building||ctx.isPortable(ctx.models.get(item.modelId)));}
function setBuild(value){if(ctx.busy)return;hideImportChoice();cancelObject();ctx.building=value;ctx.$('buildMode').textContent=value?'Byggläge':'Besöksläge';ctx.$('buildMode').setAttribute('aria-pressed',String(value));for(const id of ['placeObject','duplicateObject','deleteObject','portable','hiddenInteraction','placementType','objectFile'])ctx.$(id).disabled=!value;ctx.$('importObjectButton').title=value?'Välj en GLB-fil':'Välj Byggläge först';info();}
ctx.$('buildMode').onclick=()=>setBuild(!ctx.building);
ctx.$('modelList').onchange=()=>{hideImportChoice();ctx.syncPortable();};
ctx.$('portable').onchange=()=>guard(async()=>{const m=ctx.models.get(ctx.$('modelList').value);if(!ctx.building||!m)return;const value=ctx.$('portable').checked;await ctx.setPortable(m.id,value);m.portable=value;});
ctx.$('hiddenInteraction').onchange=()=>guard(async()=>{const m=ctx.models.get(ctx.$('modelList').value);if(!ctx.building||!m){ctx.syncPortable();return;}const value=ctx.$('hiddenInteraction').checked;try{await ctx.setHiddenInteraction(m.id,value);m.hiddenInteraction=value;}finally{ctx.syncPortable();}});
ctx.$('placementType').onchange=()=>guard(async()=>{const m=ctx.models.get(ctx.$('modelList').value);if(!ctx.building||!m){ctx.syncPortable();return;}const value=ctx.$('placementType').value;try{await ctx.setPlacementType(m.id,value);m.placementType=value;}finally{ctx.syncPortable();}});
async function hold(id,original=null,rotation=0){if(!ctx.world||!ctx.sceneRecord||ctx.mode!=='walk')throw Error('Läs in en värld och välj Gå omkring.');if(ctx.pending)throw Error('Ställ ned eller avbryt först.');const hand=await ctx.acquireModel(id);let ghost;try{ghost=await ctx.acquireModel(id);}catch(e){ctx.releaseModel(hand);throw e;}const ghostMaterial=ghostMat.clone();ghost.traverse(o=>{if(o.isMesh)o.material=ghostMaterial;});const size=new ctx.THREE.Box3().setFromObject(hand).getSize(new ctx.THREE.Vector3());const factor=Math.min(1,.24/Math.max(size.x,size.y,size.z,.001));hand.scale.setScalar(factor);hand.position.set(.23,-.27,-.55);hand.rotation.y=rotation;ctx.camera.add(hand);ctx.scene.add(ghost);ghost.visible=false;ctx.pending={modelId:id,original,rotation,hand,ghost,ghostMaterial,placementType:ctx.placementType(ctx.models.get(id)),boundsByRotation:new Map(),variant:original?.variant||0};const held={node:hand};ctx.applyVariant(held,ctx.pending.variant);if(original){original.node.visible=false;original.oct=null;}if(!ctx.$('panel').classList.contains('collapsed'))ctx.$('panelToggle').click();info();}
function useHeld(){const p=ctx.pending;if(!p||ctx.busy||ctx.mode!=='walk')return;const count=p.hand.userData.variantNames?.length||0;if(!count)return;const held={node:p.hand};ctx.applyVariant(held,(p.variant+1)%(count+1));p.variant=held.variant;ctx.status('Föremålet i handen aktiverat.');}
function updateInteraction(){const active=!!ctx.world&&ctx.mode==='walk'&&!!ctx.sceneRecord;const hud=ctx.$('objectHud');ctx.$('aim').hidden=!active;hud.hidden=true;outline.visible=false;ctx.aimed=null;ctx.placement=null;ctx.$('rotateHeld').style.display=active&&ctx.pending?'':'none';ctx.$('cancelHeld').style.display=active&&ctx.pending?'':'none';const useBtn=ctx.$('doorAction');useBtn.textContent='Använd (E)';useBtn.style.display=active?'':'none';useBtn.disabled=true;const btn=ctx.$('objectAction');btn.style.display=active?'':'none';const heldBtn=ctx.$('heldAction');heldBtn.style.display=active&&ctx.pending?.hand.userData.variantNames?.length?'':'none';heldBtn.disabled=ctx.busy;if(!active)return;
 const target=ctx.useTarget(),canUse=!!target;
 const hidden=item=>!ctx.building&&ctx.models.get(item?.modelId)?.hiddenInteraction===true;
 useBtn.disabled=!canUse||ctx.busy;
 if(ctx.pending){
 const p=ctx.pending,hit=rayHit(3.5),type=p.placementType;
 const n=hit?.face?.normal.clone().applyNormalMatrix(new ctx.THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
 // Orient the surface normal toward the ray origin, including double-sided surfaces.
 if(n&&n.dot(ctx.objectRay.ray.direction)>0)n.negate();
 let valid=!!hit&&!!n&&(type==='wall'?Math.abs(n.y)<.2:type==='ceiling'?n.y<-.65:n.y>.65);
 p.ghost.visible=!!hit;p.ghost.rotation.y=p.rotation;
 if(hit){
  // Cache the world-aligned bounds relative to the unchanged model pivot for each yaw.
  const key=((Math.round(p.rotation/(Math.PI/12))%24)+24)%24;
  let bounds=p.boundsByRotation.get(key);
  if(!bounds){p.ghost.position.set(0,0,0);p.ghost.updateMatrixWorld(true);bounds=new ctx.THREE.Box3().setFromObject(p.ghost);p.boundsByRotation.set(key,bounds);}
  const pos=hit.point.clone();
  if(type==='ceiling')pos.y-=bounds.max.y;
  else if(type==='floor')pos.y-=bounds.min.y;
  else if(n&&Math.hypot(n.x,n.z)>1e-6){
   const normal=new ctx.THREE.Vector3(n.x,0,n.z).normalize();
   const center=bounds.getCenter(new ctx.THREE.Vector3());
   // Aim at the center of the wall-facing support plane of the rotated bounding box.
   pos.sub(center);
   const half=bounds.getSize(new ctx.THREE.Vector3()).multiplyScalar(.5);
   pos.addScaledVector(normal,Math.abs(normal.x)*half.x+Math.abs(normal.z)*half.z);
  }
  p.ghost.position.copy(pos);p.ghost.updateMatrixWorld(true);
  const box=bounds.clone().translate(pos);
  const playerBox=new ctx.THREE.Box3().setFromPoints([ctx.player.start,ctx.player.end]).expandByScalar(ctx.radius);
  if(box.intersectsBox(playerBox))valid=false;
  p.ghostMaterial.color.setHex(valid?0x42dc91:0xe65757);
  ctx.placement=valid?pos.toArray():null;
 }
 p.hand.rotation.y=p.rotation;
 
 // The hand and placement ghost are not interaction targets. Keep the door/item outline while carrying.
 if(!ctx.building&&!valid)p.ghost.visible=false;
 if(target&&!hidden(target.item)){outline.setFromObject(target.node);outline.visible=true;outline.material.color.setHex(0x75d8ff);}
 btn.textContent='Placera (F)';btn.disabled=!valid||ctx.busy;return;
 }
 const hit=rayHit(2.5);ctx.aimed=hit?owner(hit.object):null;
 const canPick=!!allowed(ctx.aimed);
 const marked=(target&&!hidden(target.item)?target.node:null)||(canPick&&!hidden(ctx.aimed)?ctx.aimed.node:null);
 if(marked){outline.setFromObject(marked);outline.visible=true;outline.material.color.setHex(0x75d8ff);}
 btn.textContent='Plocka upp (F)';btn.disabled=!canPick||ctx.busy;
 useBtn.disabled=!canUse||ctx.busy;
}
async function act(){if(ctx.mode!=='walk'||!ctx.world)return;updateInteraction();if(!ctx.pending){if(allowed(ctx.aimed))await hold(ctx.aimed.modelId,ctx.aimed,ctx.aimed.rotation);return;}if(!ctx.placement)return;const p=ctx.pending,pos=[...ctx.placement];if(p.original){p.original.position=pos;p.original.rotation=p.rotation;ctx.applyVariant(p.original,p.variant);}else{await ctx.makeInstance({id:ctx.uid(),modelId:p.modelId,position:pos,rotation:p.rotation,variant:p.variant});}cancelObject();await ctx.persist();ctx.status('Föremålets placering sparad.');}
function rotateHeld(){if(ctx.pending)ctx.pending.rotation+=Math.PI/12;}
ctx.$('placeObject').onclick=()=>guard(async()=>{if(!ctx.building)throw Error('Välj Byggläge först.');await hold(ctx.$('modelList').value);hideImportChoice();});
ctx.$('duplicateObject').onclick=()=>guard(async()=>{updateInteraction();if(!ctx.building||!ctx.aimed||ctx.pending)throw Error('Sikta på ett föremål i Byggläge.');await hold(ctx.aimed.modelId,null,ctx.aimed.rotation);});
ctx.$('deleteObject').onclick=()=>guard(async()=>{updateInteraction();if(!ctx.building||!ctx.aimed||ctx.pending)throw Error('Sikta på ett föremål i Byggläge.');if(!confirm('Ta bort '+ctx.modelName(ctx.aimed.modelId)+'?'))return;ctx.removeInstance(ctx.aimed.id);await ctx.persist();});
ctx.$('heldAction').onclick=useHeld;ctx.$('objectAction').onclick=()=>guard(act);ctx.$('rotateHeld').onclick=rotateHeld;ctx.$('cancelHeld').onclick=()=>{if(!ctx.busy)cancelObject();};
addEventListener('keydown',e=>{if(e.repeat||['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName))return;if(e.code==='Escape'&&!ctx.busy)cancelObject();if(e.code==='KeyF'&&ctx.mode==='walk'){e.preventDefault();guard(act);}if(e.code==='KeyR'&&ctx.pending){e.preventDefault();rotateHeld();}});
setBuild(false);

Object.assign(ctx,{info,cancelObject,guard,updateInteraction,useHeld});
}
