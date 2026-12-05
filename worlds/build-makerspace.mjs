// Dröm-makerspace v5 — coordinates in metres, +Y up, +Z south.
// Run with Node: node worlds/build-makerspace.mjs > worlds/makerspace-v5.gltf
export function buildMakerspace(){
 const nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], chunks=[];
 let bytes=0;
 const add=(arr,target,type,count,min,max)=>{
  const data=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);
  const pad=(4-bytes%4)%4;if(pad){chunks.push(new Uint8Array(pad));bytes+=pad;}
  const v=bufferViews.push({buffer:0,byteOffset:bytes,byteLength:data.length,target})-1;chunks.push(data);bytes+=data.length;
  const a={bufferView:v,componentType:arr instanceof Uint16Array?5123:5126,count,type};if(min)a.min=min;if(max)a.max=max;return accessors.push(a)-1;
 };
 const pos=[],norm=[],idx=[];
 // Each face is ordered counterclockwise as seen from outside.
 for(const [n,u,v] of [
 [[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],
 [[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],
 [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){
  const k=pos.length/3;
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(...n.map((c,i)=>(c+a*u[i]+b*v[i])/2));norm.push(...n);}
  idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 const p=add(new Float32Array(pos),34962,'VEC3',24,[-.5,-.5,-.5],[.5,.5,.5]);
 const n=add(new Float32Array(norm),34962,'VEC3',24);
 const i=add(new Uint16Array(idx),34963,'SCALAR',36,[0],[23]);
 const mats={};
 function mat(name,c,alpha=1){const m={name,pbrMetallicRoughness:{baseColorFactor:[...c,alpha],metallicFactor:0,roughnessFactor:.8}};if(alpha<1){m.alphaMode='BLEND';m.doubleSided=true;}const mi=materials.push(m)-1;return mats[name]=meshes.push({name,primitives:[{attributes:{POSITION:p,NORMAL:n},indices:i,material:mi}]})-1;}
 mat('Plaster',[0.6866853,0.6307571,0.5271151]);mat('Brick',[.52,.23,.13]);mat('Concrete',[0.184475,0.1980693,0.2086369]);mat('Clean floor',[0.2622507,0.3613068,0.3762621]);mat('Oak floor',[0.456411,0.2663556,0.1195384]);mat('Corridor',[0.0512695,0.1094617,0.1384316]);mat('Roof',[.25,.29,.31]);mat('Glass',[.48,.77,.88],.31);mat('Frame',[.78,.76,.70]);mat('Door',[.49,.47,.42]);mat('Handle',[.77,.78,.76]);mat('Grass',[.28,.43,.22]);mat('Paving',[.55,.55,.49]);mat('Timber',[.60,.40,.22]);mat('White',[.88,.89,.84]);mat('Sign',[.08,.12,.15]);mat('Skirting',[0.0908417,0.093059,0.0802198]);mat('Ceiling',[0.8879231,0.8796224,0.8307699]);mat('Accent',[0.4677838,0.1529262,0.0409152]);
 // Roof: dark exterior, light underside, same geometry and collision.
 const roofTopIndices=new Uint16Array(idx.filter((_,k)=>Math.floor(k/6)!==3));
 const roofBottomIndices=new Uint16Array(idx.slice(18,24));
 const roofOther=add(roofTopIndices,34963,'SCALAR',roofTopIndices.length);
 const roofBottom=add(roofBottomIndices,34963,'SCALAR',roofBottomIndices.length);
 meshes[mats.Roof].primitives[0].indices=roofOther;
 meshes[mats.Roof].primitives.push({attributes:{POSITION:p,NORMAL:n},indices:roofBottom,material:meshes[mats.Ceiling].primitives[0].material});

 // Deterministic seamless procedural RGB PNG textures, embedded in glTF.
 const images=[],textures=[],samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
 const b64=a=>{const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let out='';for(let k=0;k<a.length;k+=3){const v=(a[k]<<16)|((a[k+1]||0)<<8)|(a[k+2]||0);out+=chars[v>>18]+chars[(v>>12)&63]+(k+1<a.length?chars[(v>>6)&63]:'=')+(k+2<a.length?chars[v&63]:'=');}return out;};
 const u32=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
 function png(w,h,pixel){
  const raw=[];for(let y=0;y<h;y++){raw.push(0);for(let x=0;x<w;x++)raw.push(...pixel(x,y).map(v=>Math.max(0,Math.min(255,Math.round(v)))));}
  const z=[120,1];for(let i=0;i<raw.length;i+=65535){const len=Math.min(65535,raw.length-i);z.push(i+len===raw.length?1:0,len&255,len>>8,~len&255,(~len>>8)&255);for(let j=0;j<len;j++)z.push(raw[i+j]);}
  let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521;}z.push(...u32((b<<16)|a));
  function chunk(name,data){const arr=[...name].map(x=>x.charCodeAt(0)).concat(data);let crc=-1;for(const v of arr){crc^=v;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return [...u32(data.length),...arr,...u32(~crc)];}
  return new Uint8Array([137,80,78,71,13,10,26,10,...chunk('IHDR',[...u32(w),...u32(h),8,2,0,0,0]),...chunk('IDAT',z),...chunk('IEND',[])]);
 }
 const N=64,noise=(x,y)=>{let v=Math.imul(x+101,374761393)^Math.imul(y+71,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295-.5;};
 const wave=(x,y)=>Math.sin(x*Math.PI*2/N)*Math.sin(y*Math.PI*4/N);
 function tex(name,base,period,fn){
  const image=images.push({name,uri:'data:image/png;base64,'+b64(png(N,N,(x,y)=>{const d=fn(x,y);return base.map(v=>v+d);}))})-1;
  const t=textures.push({sampler:0,source:image})-1;
  const m=materials[meshes[mats[name]].primitives[0].material];m.pbrMetallicRoughness.baseColorFactor=[1,1,1,1];m.pbrMetallicRoughness.baseColorTexture={index:t};periods[name]=period;
 }
 const periods={};
 tex('Corridor',[169,171,163],[.32,.32],(x,y)=>noise(x,y)*18+wave(x,y)*2);
 tex('Concrete',[117,121,123],[1.2,1.2],(x,y)=>noise(x,y)*16+wave(x,y)*12+Math.cos((x+y)*Math.PI*2/N)*5);
 tex('Clean floor',[139,154,154],[.6,.6],(x,y)=>noise(x,y)*15+wave(x,y)*4);
 tex('Plaster',[195,193,184],[.16,.16],(x,y)=>noise(x,y)*6+(x%4===0?-8:2)+(y%4===0?-7:2));
 tex('Accent',[161,106,81],[.16,.16],(x,y)=>noise(x,y)*7+(x%4===0?-9:2)+(y%4===0?-6:2));
 tex('Oak floor',[174,135,94],[1.2,.6],(x,y)=>{const row=Math.floor(y/16),seam=y%16===0||((x+row*16)%64===0);return seam?-43:Math.sin(y*1.6+Math.sin(x*Math.PI*2/N)*2)*7+noise(x,y)*5+noise(row,3)*18;});
 tex('Ceiling',[234,233,226],[1.2,.6],(x,y)=>x===0||y===0?-39:noise(x,y)*5);
 mat('Floor band',[.13,.14,.13]);mat('Ceiling rail',[.10,.11,.10]);mat('Sign dark',[.035,.045,.045]);mat('Fixture frame',[.64,.64,.60]);mat('Fixture light',[.9,.9,.85]);materials[meshes[mats['Fixture light']].primitives[0].material].emissiveFactor=[.8,.8,.75];
 const roots=[];
 function node(o,parent){const id=nodes.push(o)-1;if(parent==null)roots.push(id);else(nodes[parent].children??=[]).push(id);return id;}
 function box(name,x,y,z,w,h,d,m,parent,extras,accentFace=null){
  if(Math.min(w,h,d)<=0)return;
  let mesh=mats[m];const period=periods[m]||(m==='Roof'?periods.Ceiling:null);
  if(period){
   // Project each face in metres, not normalized box coordinates. Preserve existing positions/normals.
   const uv=[];for(let j=0;j<24;j++){const f=Math.floor(j/4),px=pos[j*3]*w+x,py=pos[j*3+1]*h+y,pz=pos[j*3+2]*d+z;
    uv.push((f<2?pz:px)/period[0],(f===2||f===3?pz:py)/period[1]);}
   const a=add(new Float32Array(uv),34962,'VEC2',24);
   let primitives=meshes[mesh].primitives.map(p=>({...p,attributes:{...p.attributes,TEXCOORD_0:a}}));
   if(accentFace!==null){
    const attrs={POSITION:p,NORMAL:n,TEXCOORD_0:a};
    const side=add(new Uint16Array(idx.slice(accentFace*6,accentFace*6+6)),34963,'SCALAR',6);
    const rest=add(new Uint16Array(idx.filter((_,k)=>Math.floor(k/6)!==accentFace)),34963,'SCALAR',30);
    primitives=[{attributes:attrs,indices:rest,material:meshes[mats[m]].primitives[0].material},{attributes:attrs,indices:side,material:meshes[mats.Accent].primitives[0].material}];
   }
   mesh=meshes.push({name:m+' metric UV',primitives})-1;
  }
  return node({name,mesh,translation:[x,y,z],scale:[w,h,d],...(extras?{extras}:{})},parent);
 }
 function slab(name,x,z,w,d,m,top=0){box(name,x+w/2,top-.10,z+d/2,w,.20,d,m);}
 const rooms=[
 ['Träverkstad',0,0,9,8,'Concrete',4.5],['Metallverkstad',0,8,9,7,'Concrete',4.5],['CNC och laser',0,15,9,5,'Concrete',4.5],['Materialförråd',0,20,9,4,'Concrete',4.5],
 ['Projektverkstad',9,0,8,6,'Concrete',3.2],['Projektförråd',17,0,7,6,'Concrete',3.2],['3D-skrivare',24,0,8,6,'Clean floor',3.2],
 ['Elektronik',24,8,8,6,'Clean floor',3.2],['Textilverkstad',24,14,8,6,'Clean floor',3.2],['Utbildning',24,20,8,4,'Oak floor',3.2],
 ['Fikarum',9,20,7,4,'Oak floor',3.2],['Entré',16,20,4,4,'Corridor',3.2],['WC',20,20,2,2,'Clean floor',3.2],['Kontor',20,22,2,2,'Oak floor',3.2],['Sydöstgång',22,20,2,4,'Corridor',3.2],
 ['Nordgång',9,6,23,2,'Corridor',3.2],['Västgång',9,8,2,10,'Corridor',3.2],['Östgång',22,8,2,12,'Corridor',3.2],['Sydgång',9,18,13,2,'Corridor',3.2]];
 // Ground is below the indoor finished floors, avoiding coplanar faces.
 slab('Mark',-8,-8,48,40,'Grass',-.035);
 slab('Innergård',11,8,11,10,'Paving',0);
 for(const [name,x,z,w,d,m,h] of rooms){slab(name+' golv',x,z,w,d,m);box('roof',x+w/2,h+.10,z+d/2,w,.20,d,'Roof',null,{kind:'roof'});}
 // Transverse floor bands and longitudinal ceiling rails, independent of doors.
 for(const [name,x,z,w,d,m,h] of rooms){
  if(!name.endsWith('gång'))continue;
  const wide=w>=d,L=wide?w:d;
  for(let t=2.2;t<L-.6;t+=3.0){
   box('Golvband',wide?x+t:x+w/2,.0005,wide?z+d/2:z+t,wide?.22:w-.17,.001,wide?d-.17:.22,'Floor band');
  }
  for(const off of [-.32,.32])box('Taklinje',wide?x+w/2:x+w/2+off,h-.006,wide?z+d/2+off:z+d/2,wide?w:.022,.012,wide?.022:d,'Ceiling rail',null,{kind:'roof'});
 }
 // Flush-looking fixtures with a shallow frame; hide them together with roofs.
 for(const [name,x,z,w,d,m,h] of rooms){
  const nx=Math.max(1,Math.floor(w/3)),nz=Math.max(1,Math.floor(d/3));
  for(let ix=0;ix<nx;ix++)for(let iz=0;iz<nz;iz++){
   const wide=w>=d;
   let xx=x+w*(ix+.5)/nx,zz=z+d*(iz+.5)/nz;
   if(name==='Nordgång')zz=z+.43;
   if(name==='Sydgång')zz=z+d-.43;
   if(name==='Västgång')xx=x+.43;
   if(name==='Östgång'||name==='Sydöstgång')xx=x+w-.43;
   box('Takarmatur ram',xx,h-.025,zz,wide?1.22:.62,.05,wide?.62:1.22,'Fixture frame',null,{kind:'roof'});
   box('Takarmatur ljusyta',xx,h-.052,zz,wide?1.16:.56,.009,wide?.56:1.16,'Fixture light',null,{kind:'roof'});
  }
 }
 slab('Entréplats',14,24,8,5,'Paving',0);slab('Lastgård',-5,0,5,24,'Paving',0);slab('Norra gångvägen',0,-2,32,2,'Paving',0);slab('Östra gångvägen',32,0,2,24,'Paving',0);
 const openings=[];
 const door=(a,b,name,swing=90)=>({a,b,type:'door',name,swing});
 const win=(a,b)=>({a,b,type:'window'});
 const port=(a,b,name)=>({a,b,type:'port',name});
 const gap=(a,b)=>({a,b,type:'gap'});
 const qY=a=>[0,Math.sin(a/2),0,Math.cos(a/2)];
 function wall(axis,fixed,a,b,height,ops=[],outside=false,accent=false){
  const t=outside ? .30 : .15;const material=outside?'Brick':accent?'Accent':'Plaster';
  const seg=(lo,hi,y0,y1,m=material,th=t)=>{
   // Accent on the outer side of the courtyard circulation, facing the corridor.
   let face=null;
   if(m==='Plaster'){
    if(axis==='z'&&fixed===9&&lo>=6&&hi<=20)face=0;
    if(axis==='x'&&fixed===6)face=4;
    if(axis==='z'&&fixed===24&&lo>=8&&hi<=24)face=1;
    if(axis==='x'&&fixed===20&&lo>=9&&hi<=22)face=5;
   }
   if(hi-lo<.001||y1-y0<.001)return;
   if(axis==='x')box('Vägg', (lo+hi)/2,(y0+y1)/2,fixed,hi-lo,y1-y0,th,m,null,undefined,face);
   else box('Vägg',fixed,(y0+y1)/2,(lo+hi)/2,th,y1-y0,hi-lo,m,null,undefined,face);
   if(y0===0&&y1>=.12&&m===material){
    // 10 cm high, 1 cm deep per face; exterior walls only on interior face.
    const sides=outside?[fixed===0?1:-1]:[-1,1];
    for(const side of sides){
     const offset=side*(th/2+.005);
     if(axis==='x')box('Golvsockel',(lo+hi)/2,.05,fixed+offset,hi-lo,.10,.01,'Skirting');
     else box('Golvsockel',fixed+offset,.05,(lo+hi)/2,.01,.10,hi-lo,'Skirting');
    }
   }
  };
  let cur=a;
  for(const o of ops.sort((a,b)=>a.a-b.a)){
   if(o.a<cur-1e-6||o.b>b+1e-6)throw Error('Overlapping/out of range opening '+o.name);
   seg(cur,o.a,0,height);cur=o.b;const w=o.b-o.a;
   if(o.type==='gap')continue;
   if(o.type==='window'){
    const sill=.85,top=Math.min(height-.35,2.65);
    seg(o.a,o.b,0,sill);seg(o.a,o.b,top,height);
    seg(o.a,o.b,sill,top,'Glass',.018);
    seg(o.a,o.a+.045,sill,top,'Frame');seg(o.b-.045,o.b,sill,top,'Frame');
    seg(o.a,o.b,sill,sill+.045,'Frame');seg(o.a,o.b,top-.045,top,'Frame');
    for(let j=1;j<Math.ceil(w/1.5);j++){const v=o.a+w*j/Math.ceil(w/1.5);seg(v-.025,v+.025,sill,top,'Frame');}
   }else{
    const top=o.type==='port'?3:2.15,fw=.045;
    seg(o.a,o.b,top,height);seg(o.a,o.a+fw,0,top,'Frame');seg(o.b-fw,o.b,0,top,'Frame');seg(o.a,o.b,top-.04,top,'Frame');
    const left=o.a+fw+.004,right=o.b-fw-.004,h=top-.055;
    const angle=axis==='x'?0:-Math.PI/2;
    const createLeaf=(hinge,width,rot,swing,label)=>{
     const pivot=node({name:label,translation:axis==='x'?[hinge,.008,fixed]:[fixed,.008,hinge],rotation:qY(rot),extras:{type:'door',closedAngleDeg:0,openAngleDeg:swing,doorWidthM:width,doorHeightM:h,doorThicknessM:.045,interactionDistanceM:2.2,room:o.name}});
     box('Dörrblad',width/2,h/2,0,width,h,.045,'Door',pivot);
     for(const z of [-.043,.043])box('Handtag',width-.095,1.02,z,.115,.027,.035,'Handle',pivot);
    };
    if(o.type==='port'){const mid=(left+right)/2;createLeaf(left,mid-left-.008,angle,90,o.name+' A');createLeaf(right,right-mid-.008,angle+Math.PI,-90,o.name+' B');}
    else createLeaf(left,right-left,angle,o.swing,o.name);
    openings.push({axis,fixed,...o});
   }
  }
  seg(cur,b,0,height);
 }
 // Outer envelope. Tall west wing and lower remainder.
 wall('x',0,0,9,4.5,[win(1,7.8)],true);
 wall('x',0,9,32,3.2,[win(10,15.8),win(18,23),win(25,31)],true);
 wall('z',0,0,24,4.5,[port(1.7,4.7,'Träverkstad lastport'),port(10.2,13.2,'Metallverkstad lastport'),win(16,19),port(20.5,23.5,'Material lastport')],true);
 wall('z',32,0,24,3.2,[win(1,5),door(6.45,7.55,'Östlig entré',-90),win(9,13),win(15,19),win(21,23)],true);
 wall('x',24,0,9,4.5,[win(1,7)],true);
 wall('x',24,9,32,3.2,[win(10,15),door(17.25,18.75,'Huvudentré',90),win(20.7,23.3),win(25,31)],true);
 // West wing partitions and direct corridor access.
 wall('z',9,0,24,4.5,[door(4,5.25,'Träverkstad',-90),door(10.5,11.75,'Metallverkstad',-90),door(16,17.25,'CNC och laser',-90)]);
 wall('x',8,0,9,4.5);wall('x',15,0,9,4.5,[],false,true);
 wall('x',20,0,9,4.5,[door(5.5,6.75,'Materialförråd',-90)]);
 // North wing and continuous north circulation.
 wall('z',17,0,6,3.2);wall('z',24,0,6,3.2);
 wall('x',6,9,32,3.2,[door(12,13.25,'Projektverkstad',90),door(19.2,20.45,'Projektförråd',90),door(27,28.25,'3D-skrivare',90)]);
 wall('x',8,24,32,3.2);
 // East wing.
 wall('z',24,8,20,3.2,[door(10,11.25,'Elektronik',90),door(16,17.25,'Textilverkstad',90)]);
 wall('x',14,24,32,3.2);
 wall('x',20,24,32,3.2);
 // A corridor spur within the education frontage connects the east corridor
 // to the training room through its west wall; use a west entry instead.
 // South rooms.
 wall('x',20,9,22,3.2,[door(11.5,12.75,'Fikarum',-90),gap(17.15,18.85),door(20.5,21.55,'WC',-90)]);
 wall('z',16,20,24,3.2,[],false,true);wall('z',20,20,24,3.2,[door(22.5,23.55,'Kontor',90)]);
 wall('x',22,20,22,3.2);wall('z',22,20,24,3.2);
 wall('z',24,20,24,3.2,[door(21,22.25,'Utbildning',90)]);
 // Inner courtyard glazing.
 wall('x',8,11,22,3.2,[win(11.5,21.5)]);
 wall('z',11,8,18,3.2,[win(8.5,11.5),door(12.2,13.6,'Innergård väst',90),win(14.2,17.5)]);
 wall('z',22,8,18,3.2,[win(8.5,17.5)]);
 wall('x',18,11,22,3.2,[win(11.5,15),door(15.7,17.3,'Innergård syd',90),win(18,21.5)]);
 // Sign lettering generated as a compact 5x7 bitmap mesh on the wall.
 const font={
 A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],C:['01111','10000','10000','10000','10000','10000','01111'],D:['11110','10001','10001','10001','10001','10001','11110'],E:['11111','10000','10000','11110','10000','10000','11111'],F:['11111','10000','10000','11110','10000','10000','10000'],G:['01111','10000','10000','10111','10001','10001','01111'],H:['10001','10001','10001','11111','10001','10001','10001'],I:['11111','00100','00100','00100','00100','00100','11111'],J:['00111','00010','00010','00010','10010','10010','01100'],K:['10001','10010','10100','11000','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],M:['10001','11011','10101','10101','10001','10001','10001'],N:['10001','11001','10101','10011','10001','10001','10001'],O:['01110','10001','10001','10001','10001','10001','01110'],P:['11110','10001','10001','11110','10000','10000','10000'],Q:['01110','10001','10001','10001','10101','10010','01101'],R:['11110','10001','10001','11110','10100','10010','10001'],S:['01111','10000','10000','01110','00001','00001','11110'],T:['11111','00100','00100','00100','00100','00100','00100'],U:['10001','10001','10001','10001','10001','10001','01110'],V:['10001','10001','10001','10001','10001','01010','00100'],W:['10001','10001','10001','10101','10101','11011','10001'],X:['10001','10001','01010','00100','01010','10001','10001'],Y:['10001','10001','01010','00100','00100','00100','00100'],Z:['11111','00001','00010','00100','01000','10000','11111'],'3':['11110','00001','00001','01110','00001','00001','11110'],'-':['00000','00000','00000','11111','00000','00000','00000']};
 font['Ä']=['01010','00000','01110','10001','11111','10001','10001'];font['Ö']=['01010','00000','01110','10001','10001','10001','01110'];font['Å']=['00100','01010','00100','01110','10001','11111','10001'];
 function sign(label,x,z,rotation,y=2.40){
  const unit=Math.min(.025,1.75/(label.length*6)),w=label.length*6*unit+.1;
  const g=node({name:'Skylt '+label,translation:[x,y,z],rotation:qY(rotation)});
  box('Skyltplatta',0,0,0,w,.23,.025,'Sign dark',g);
  // One mesh per sign, not one draw call per pixel.
  const verts=[],norms=[],indices=[];let cursor=-(label.length*6-1)*unit/2;
  for(const ch of label.toUpperCase()){const f=font[ch];if(f)for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(f[r][c]==='1'){
   const xx=cursor+c*unit,yy=(3-r)*unit,sz=unit*.91/2,k=verts.length/3;
   verts.push(xx-sz,yy-sz,.014,xx+sz,yy-sz,.014,xx+sz,yy+sz,.014,xx-sz,yy+sz,.014);
   for(let j=0;j<4;j++)norms.push(0,0,1);indices.push(k,k+1,k+2,k,k+2,k+3);
  }cursor+=6*unit;}
  if(!verts.length)return;
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let j=0;j<verts.length;j++) {min[j%3]=Math.min(min[j%3],verts[j]);max[j%3]=Math.max(max[j%3],verts[j]);}
  const a=add(new Float32Array(verts),34962,'VEC3',verts.length/3,min,max),b=add(new Float32Array(norms),34962,'VEC3',verts.length/3),c=add(new Uint16Array(indices),34963,'SCALAR',indices.length);
  const mesh=meshes.push({name:label,primitives:[{attributes:{POSITION:a,NORMAL:b},indices:c,material:meshes[mats.White].primitives[0].material}]})-1;
  node({name:'Text',mesh},g);
 }
 for(const o of openings){if(o.type!=='door'||o.name.includes('Innergård')||o.name.includes('entré'))continue;const mid=(o.a+o.b)/2;
  // Signs face the public circulation side.
  if(o.axis==='x'){const south=o.fixed===6;sign(o.name,mid,o.fixed+(south?.09:-.09),south?0:Math.PI);}
  else {const east=o.fixed===9;sign(o.name,o.fixed+(east?.09:-.09),mid,east?Math.PI/2:-Math.PI/2);}
 }
 // Courtyard paving and fixed planters, no loose furniture yet.
 for(const [x,z] of [[12.2,9.3],[20.8,9.3],[12.2,16.7],[20.8,16.7]]){
  box('Planteringslåda',x,.26,z,1.05,.52,1.05,'Timber');box('Plantering',x,.53,z,.92,.035,.92,'Grass');
 }
 node({name:'Startposition',extras:{spawn:[18,1.7,22.6]}});
 const bin=new Uint8Array(bytes);let offset=0;for(const c of chunks){bin.set(c,offset);offset+=c.length;}
 const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let encoded='';
 for(let k=0;k<bin.length;k+=3){const v=(bin[k]<<16)|((bin[k+1]||0)<<8)|(bin[k+2]||0);encoded+=chars[(v>>18)&63]+chars[(v>>12)&63]+(k+1<bin.length?chars[(v>>6)&63]:'=')+(k+2<bin.length?chars[v&63]:'=');}
 return {asset:{version:'2.0',generator:'Virtuell karta – Dröm-makerspace v5'},scene:0,scenes:[{name:'Dröm-makerspace',nodes:roots}],nodes,meshes,materials,images,textures,samplers,accessors,bufferViews,buffers:[{byteLength:bytes,uri:'data:application/octet-stream;base64,'+encoded}]};
}
if(typeof process!=='undefined'&&process.argv[1]?.endsWith('build-makerspace.mjs'))console.log(JSON.stringify(buildMakerspace()));
