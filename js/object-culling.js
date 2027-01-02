// Conservative render-only occlusion for placed objects. Never changes simulation.
export function rectangleCoversBox(rect, eye, min, max, forward = null, near = 0) {
  const {axis, u, v, plane, lo, hi, facing}=rect;
  const delta=eye[axis]-plane;
  if (Math.abs(delta)<0.001 || (facing && delta*facing<=0)) return false;
  // All corners must be strictly behind the same opaque rectangle.
  if (delta>0 ? max[axis]>=plane-0.001 : min[axis]<=plane+0.001) return false;
  for(let i=0;i<8;i++){
    const p=[i&1?max[0]:min[0],i&2?max[1]:min[1],i&4?max[2]:min[2]];
    const t=delta/(eye[axis]-p[axis]);
    const a=eye[u]+t*(p[u]-eye[u]), b=eye[v]+t*(p[v]-eye[v]);
    if(forward && t*((p[0]-eye[0])*forward[0]+(p[1]-eye[1])*forward[1]+(p[2]-eye[2])*forward[2])<=near+0.002)return false;
    if(a<=lo[0]+0.002||a>=hi[0]-0.002||b<=lo[1]+0.002||b>=hi[1]-0.002)return false;
  }
  return true;
}
export function rectangleFromPair(a,b) {
  if(a.axis!==b.axis||a.plane!==b.plane||a.facing!==b.facing||a.lo[0]!==b.lo[0]||a.lo[1]!==b.lo[1]||a.hi[0]!==b.hi[0]||a.hi[1]!==b.hi[1])return null;
  // Three distinct corners each; different missing corners must be opposite.
  if((a.mask|b.mask)!==15|| (a.mask&b.mask)!==6&&(a.mask&b.mask)!==9)return null;
  return a;
}

export function init(ctx) {
  const {THREE}=ctx;
  let world=null, rectangles=[];
  const box=new THREE.Box3(), frustum=new THREE.Frustum(), matrix=new THREE.Matrix4();
  const eye=new THREE.Vector3(), direction=new THREE.Vector3(), vertices=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  const normal=new THREE.Vector3(), edge=new THREE.Vector3();
  const visible=(o)=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
  function opaque(m){
    return m && (m.isMeshStandardMaterial||m.isMeshBasicMaterial) && m.visible &&
      !m.transparent && m.opacity===1 && !m.alphaTest && !m.alphaHash && !m.alphaToCoverage &&
      !m.transmission && !m.displacementMap && m.depthWrite && m.depthTest &&
      !m.clippingPlanes?.length && m.colorWrite;
  }
  function rebuild(){
    world=ctx.world;rectangles=[];
    if(!world)return;
    world.updateWorldMatrix(true,true);
    world.traverse(o=>{
      if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences?.length||
        Array.isArray(o.material)||!opaque(o.material)||!visible(o))return;
      for(let p=o;p;p=p.parent)if(p.userData.type==='door'||p.userData.kind==='roof'||p.name==='roof')return;
      const g=o.geometry,pos=g.attributes.position,index=g.index;
      if(!pos||g.drawRange.start!==0||g.drawRange.count<(index?.count??pos.count))return;
      const pairs=new Map();
      for(let i=0;i+2<(index?.count??pos.count);i+=3){
        for(let j=0;j<3;j++)vertices[j].fromBufferAttribute(pos,index?index.getX(i+j):i+j).applyMatrix4(o.matrixWorld);
        const a=vertices.map(v=>v.toArray());
        // Only exactly axis-aligned rectangular faces. No approximation of holes.
        for(let axis=0;axis<3;axis++){
          const plane=a[0][axis];
          if(a[1][axis]!==plane||a[2][axis]!==plane)continue;
          const u=(axis+1)%3,v=(axis+2)%3;
          const lo=[Math.min(...a.map(p=>p[u])),Math.min(...a.map(p=>p[v]))];
          const hi=[Math.max(...a.map(p=>p[u])),Math.max(...a.map(p=>p[v]))];
          const area=(hi[0]-lo[0])*(hi[1]-lo[1]);
          if(area<0.5)continue;
          let mask=0;
          for(const p of a){
            if((p[u]!==lo[0]&&p[u]!==hi[0])||(p[v]!==lo[1]&&p[v]!==hi[1])){mask=0;break;}
            mask|=1<<((p[u]===hi[0]?1:0)+(p[v]===hi[1]?2:0));
          }
          if(![7,11,13,14].includes(mask))continue;
          normal.subVectors(vertices[1],vertices[0]).cross(edge.subVectors(vertices[2],vertices[0]));
          if(!normal[axis])continue;
          const facing=o.material.side===THREE.DoubleSide?0:Math.sign(normal[axis])*(o.material.side===THREE.BackSide?-1:1);
          const r={axis,u,v,plane,lo,hi,mask,facing,area,node:o};
          const key=JSON.stringify([axis,plane,lo,hi,facing]);
          const old=pairs.get(key);
          if(old&&rectangleFromPair(old,r)){rectangles.push(r);pairs.delete(key);}
          else pairs.set(key,r);
          break;
        }
      }
    });
    rectangles.sort((a,b)=>b.area-a.area);
    rectangles=rectangles.slice(0,128);
  }
  const enabled=()=>ctx.objectCullingEnabled!==false;
  function renderWithObjectCulling(render){
    const stats={tested:0,hidden:0,rectangles:0,ms:0,active:false};
    ctx.objectCullingStats=stats;
    if(!enabled()||!ctx.camera.isPerspectiveCamera||!ctx.world||ctx.mode!=='walk'||ctx.busy||ctx.renderer.shadowMap.enabled)return render();
    const start=performance.now(), hidden=[];
    try{
      if(world!==ctx.world)rebuild();
      stats.rectangles=rectangles.length;stats.active=true;
      ctx.camera.updateWorldMatrix(true,false);
      ctx.camera.getWorldPosition(eye);
      const e=eye.toArray(), forward=ctx.camera.getWorldDirection(direction).toArray();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(ctx.camera.projectionMatrix,ctx.camera.matrixWorldInverse));
      const usable=rectangles.filter(r=>visible(r.node)&&opaque(r.node.material));
      for(const item of ctx.placed.values()){
        if(stats.tested>=64)break;
        if(!item.node.visible||ctx.pending?.original===item)continue;
        // Never hide light-bearing, animated or otherwise non-static models.
        let skip=false;
        item.node.traverse(o=>{if(o.isLight||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences?.length)skip=true;});
        if(skip)continue;
        const bounds=ctx.modelCache.get(item.modelId)?.collisionBounds;
        if(!bounds||bounds.isEmpty())continue;
        item.node.updateWorldMatrix(true,false);
        box.copy(bounds).applyMatrix4(item.node.matrixWorld);
        if(!frustum.intersectsBox(box))continue; // Three already handles this case.
        stats.tested++;
        const min=box.min.toArray(),max=box.max.toArray();
        if(usable.some(r=>rectangleCoversBox(r,e,min,max,forward,ctx.camera.near))){
          hidden.push(item.node);item.node.visible=false;stats.hidden++;
        }
      }
      stats.ms=performance.now()-start;
      return render();
    }finally{
      for(const node of hidden)node.visible=true;
    }
  }
  ctx.renderWithObjectCulling=renderWithObjectCulling;
}
