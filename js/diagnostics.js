// Optional diagnostics. No scene scans or frame timing when disabled.
export function init(ctx){
 const button=document.createElement('button');button.textContent='Diagnostik: av';button.setAttribute('aria-pressed','false');ctx.$('objectsToggle').after(button);
 const panel=document.createElement('div');panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','Diagnostik');
 panel.style.cssText='position:fixed;top:8px;right:8px;z-index:3;max-width:min(290px,48vw);max-height:38dvh;overflow:hidden;padding:8px 10px;border-radius:8px;background:#18212aeb;color:white;font:11px/1.35 system-ui;pointer-events:none;white-space:pre-line;font-variant-numeric:tabular-nums';
 document.body.append(panel);
 const fmt=n=>Math.round(n).toLocaleString('sv-SE'),mib=n=>(n/1048576).toLocaleString('sv-SE',{maximumFractionDigits:1})+' MiB';
 let start=0,frames=0;
 function memory(){
  const geometries=new Set(),textures=new Set(),buffers=new Set();let geo=0,tex=0,unknown=0;
  function attr(a){const arr=a?.isInterleavedBufferAttribute?a.data.array:a?.array;if(arr?.buffer&&!buffers.has(arr.buffer)){buffers.add(arr.buffer);geo+=arr.buffer.byteLength;}}
  function visit(o){
   if(o.geometry&&!geometries.has(o.geometry)){const g=o.geometry;geometries.add(g);attr(g.index);for(const a of Object.values(g.attributes))attr(a);for(const list of Object.values(g.morphAttributes||{}))for(const a of list)attr(a);}
   for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m)for(const t of Object.values(m))if(t?.isTexture&&!textures.has(t)){
    textures.add(t);const im=t.image;
    if(t.isCompressedTexture){tex+=(t.mipmaps||[]).reduce((sum,m)=>sum+(m.data?.byteLength||0),0);continue;}
    if(im?.width&&im?.height)tex+=im.width*im.height*4*(t.generateMipmaps?4/3:1);else unknown++;
   }
  }
  ctx.scene.traverse(visit);for(const entry of ctx.modelCache.values())entry.root?.traverse(visit);
  return {geo,tex,unknown};
 }
 // Octree may store the same triangle in multiple leaves. Count unique objects per tree.
 function collisionCount(){
  const seen=new Set(),stack=[ctx.tree,...ctx.doors.map(d=>d.oct),...[...ctx.placed.values()].map(o=>o.oct)].filter(Boolean);
  while(stack.length){const tree=stack.pop();for(const t of tree.triangles||[])seen.add(t);for(const child of tree.subTrees||[])stack.push(child);}
  return seen.size;
 }
 function update(now){
  if(!start)start=now;frames++;const elapsed=now-start;if(elapsed<1000)return;
  const fps=frames*1000/elapsed;start=now;frames=0;
  const info=ctx.renderer.info,mem=memory(),counts=new Map();
  for(const item of ctx.placed.values())counts.set(item.modelId,(counts.get(item.modelId)||0)+1);
  const models=[...ctx.modelCache.entries()].map(([id,e])=>({name:ctx.modelName(id),count:counts.get(id)||0,refs:e.refs})).sort((a,b)=>b.count-a.count);
  const lines=['Diagnostik',fmt(fps)+' FPS · '+fmt(info.render.calls)+' renderingsanrop','Renderade trianglar: '+fmt(info.render.triangles),'GPU-geometrier: '+fmt(info.memory.geometries)+' · texturer: '+fmt(info.memory.textures),'Föremål: '+fmt(ctx.placed.size)+' · cachemodeller: '+fmt(models.length),'Geometridata: '+mib(mem.geo),'Texturminne (ca): '+mib(mem.tex)+(mem.unknown?' + okänt':''),'Kollisionstrianglar: '+fmt(collisionCount()),...models.slice(0,5).map(m=>m.name+': '+m.count+' st ('+m.refs+' ref.)')];
  if(models.length>5)lines.push('… '+(models.length-5)+' fler modeller');
  panel.textContent=lines.join('\n');
 }
 button.onclick=()=>{
  const enabled=panel.hidden;panel.hidden=!enabled;button.textContent='Diagnostik: '+(enabled?'på':'av');button.setAttribute('aria-pressed',String(enabled));start=0;frames=0;ctx.diagnosticsFrame=enabled?update:null;
  if(enabled)panel.textContent='Diagnostik\nSamlar mätvärden…';
 };
 ctx.diagnosticsFrame=null;
}
