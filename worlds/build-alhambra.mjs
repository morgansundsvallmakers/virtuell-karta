// Alhambra – an original, simplified study of the Nasrid palaces.
// Run: node worlds/build-alhambra.mjs > worlds/alhambra-v3.gltf
// Pass --v1 or --v2 to regenerate earlier versions.
// Plan coordinates are manually estimated in pixels from the supplied scale drawing.
// 265 px = 30 m; +X east, +Z south, +Y up, floor level = 0.
// Heights, ornament, roof profiles and small room partitions are provisional.
import { generateAlhambraTextures } from "./alhambra-textures.mjs";

export function buildAlhambra({version=3}={}) {
  if (![1,2,3].includes(version)) throw new Error("Unsupported Alhambra version");
  const scale = 30 / 265, X = x => (x - 65) * scale, Z = z => (z - 38) * scale;
  const nodes = [], meshes = [], materials = [], accessors = [], bufferViews = [], chunks = [];
  let bytes = 0;
  const sources=new Map();
  function add(array, target, type, count, min, max) {
    const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const pad = (4 - bytes % 4) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); bytes += pad; }
    const bufferView = bufferViews.push({buffer: 0, byteOffset: bytes, byteLength: data.length, target}) - 1;
    chunks.push(data); bytes += data.length;
    return accessors.push({bufferView, componentType: array instanceof Uint16Array ? 5123 : 5126,
      count, type, ...(min ? {min,max} : {})}) - 1;
  }
  // Flat-shaded, outward-facing triangles; share geometry among repeated instances.
  function geometry(triangles) {
    const pos = [], normals = [], min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
    for (const [a,b,c] of triangles) {
      const u = b.map((v,i)=>v-a[i]), v = c.map((v,i)=>v-a[i]);
      const n = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const l = Math.hypot(...n); if(l < 1e-10) continue;
      for (const p of [a,b,c]) {
        pos.push(...p); normals.push(...n.map(v=>v/l));
        p.forEach((v,i)=>{min[i]=Math.min(v,min[i]);max[i]=Math.max(v,max[i]);});
      }
    }
    const count=pos.length/3;
    const attrs={POSITION:add(new Float32Array(pos),34962,'VEC3',count,min,max),
      NORMAL:add(new Float32Array(normals),34962,'VEC3',count)};
    sources.set(attrs,{pos,normals});
    return attrs;
  }
  function quad(t,a,b,c,d){t.push([a,b,c],[a,c,d]);}
  const cube=[];
  for(const [n,u,v] of [
    [[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],
    [[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],
    [[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){
    quad(cube,...[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>n.map((c,i)=>(c+a*u[i]+b*v[i])/2)));
  }
  function lathe(profile, n=20) {
    const t=[], p=(r,y,a)=>[r*Math.cos(a),y,r*Math.sin(a)];
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      for(let j=0;j<profile.length-1;j++){
        const [r,y]=profile[j],[s,z]=profile[j+1];
        quad(t,p(r,y,a),p(r,y,b),p(s,z,b),p(s,z,a)); // reverse: profile goes top to bottom
      }
    }
    return geometry(t);
  }
  // Extruded arch spandrel. Open from floor to spring line and through the arch.
  // Local span x=-.5..+.5, spring y=0, apex y=.50, top y=.64.
  function archGeometry() {
    const t=[], n=16, depth=.5;
    for(let i=0;i<n;i++){
      const a=Math.PI-i*Math.PI/n,b=Math.PI-(i+1)*Math.PI/n;
      const x=.5*Math.cos(a), xx=.5*Math.cos(b), y=.5*Math.sin(a), yy=.5*Math.sin(b);
      quad(t,[x,y,depth],[xx,yy,depth],[xx,.64,depth],[x,.64,depth]);
      quad(t,[xx,yy,-depth],[x,y,-depth],[x,.64,-depth],[xx,.64,-depth]);
      quad(t,[xx,yy,depth],[x,y,depth],[x,y,-depth],[xx,yy,-depth]);
      quad(t,[x,.64,depth],[xx,.64,depth],[xx,.64,-depth],[x,.64,-depth]);
    }
    quad(t,[-.5,0,.5],[-.5,.64,.5],[-.5,.64,-.5],[-.5,0,-.5]);
    quad(t,[.5,0,-.5],[.5,.64,-.5],[.5,.64,.5],[.5,0,.5]);
    return geometry(t);
  }
  const geo={box:geometry(cube),
    cylinder:lathe([[0, .5],[.5,.5],[.5,-.5],[0,-.5]]),
    bowl:lathe([[0,.13],[.35,.13],[.44,.22],[.50,.22],[.50,.08],[.39,-.08],[.23,-.19],[0,-.19]],32),
    arch:archGeometry()};
  const palette={
    plaster:[.55,.40,.26], cream:[.72,.60,.43], marble:[.66,.64,.59], floor:[.48,.46,.41],
    stone:[.40,.33,.23], terracotta:[.25,.12,.07], timber:[.13,.065,.028],
    teal:[.045,.22,.21], water:[.055,.23,.26], hedge:[.065,.19,.037],
    tile:[.07,.20,.25], gold:[.47,.31,.12], dark:[.075,.062,.047]
  };
  if(version>=2) palette.ground=[.36,.32,.26];
  if(version>=3) palette.ornament=[.72,.60,.43];
  const mat={}, cache=new Map();
  const images=[],textures=[],periods={};
  for(const [name,color] of Object.entries(palette)){
    mat[name]=materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],
      metallicFactor:0,roughnessFactor:name==='water'?.68:.9}})-1;
  }
  if(version>=3){
    for(const {name,period,png} of generateAlhambraTextures()){
      const source=images.push({name,uri:'data:image/png;base64,'+png.toString('base64')})-1;
      const index=textures.push({source,sampler:0})-1;
      periods[name]=period;
      const pbr=materials[mat[name]].pbrMetallicRoughness;
      pbr.baseColorFactor=[1,1,1,1];pbr.baseColorTexture={index};
    }
  }
  function mesh(shape,m,w,h,d,x,y,z,angle){
    let key=shape+':'+m;
    const period=periods[m];
    if(period){
      // Project in metres rather than stretching one image across every surface.
      // Floor slabs share their world-relative origin for continuous tile joints.
      const offset=m==='floor'?[x,0,z]:[0,0,0];
      key+=':'+snap([w,h,d,...offset]).join(',');
      if(!cache.has(key)){
        const {pos,normals}=sources.get(geo[shape]), uv=[];
        for(let i=0;i<pos.length;i+=3){
          const a=pos[i]*w+offset[0],b=pos[i+1]*h,c=pos[i+2]*d+offset[2];
          const nx=Math.abs(normals[i]),ny=Math.abs(normals[i+1]),nz=Math.abs(normals[i+2]);
          const u=nx>ny&&nx>nz?c:a;
          const v=ny>=nx&&ny>=nz?c:b;
          uv.push(u/period[0],v/period[1]);
        }
        const attrs={...geo[shape],TEXCOORD_0:add(new Float32Array(uv),34962,'VEC2',uv.length/2)};
        cache.set(key,meshes.push({name:shape+':'+m,primitives:[{attributes:attrs,material:mat[m]}]})-1);
      }
    }else if(!cache.has(key))cache.set(key,meshes.push({name:key,primitives:[{attributes:geo[shape],material:mat[m]}]})-1);
    return cache.get(key);
  }
  const snap=a=>a.map(v=>Math.round(v*100000)/100000);
  function shape(name,type,m,x,y,z,w,h,d,angle=0,extras){
    if(Math.min(w,h,d)<=0)return;
    nodes.push({name,mesh:mesh(type,m,w,h,d,x,y,z,angle),translation:snap([x,y,z]),scale:snap([w,h,d]),
      ...(angle?{rotation:[0,Math.sin(angle/2),0,Math.cos(angle/2)]}:{}),...(extras?{extras}:{})});
  }
  function rect(name,x1,z1,x2,z2,bottom,top,m='plaster',extras){
    shape(name,'box',m,X((x1+x2)/2),(bottom+top)/2,Z((z1+z2)/2),
      (x2-x1)*scale,top-bottom,(z2-z1)*scale,0,extras);
  }
  const floor=(name,x1,z1,x2,z2)=>rect(name,x1,z1,x2,z2,-.22,0,'floor');
  const roof=(x1,z1,x2,z2,y)=>rect('roof',x1,z1,x2,z2,y,y+.24,'terracotta',{kind:'roof'});
  // Exterior ground is a neutral, navigable placeholder, not surveyed terrain.
  // Twelve metres beyond the known footprint, four centimetres below the floors.
  if(version>=2){
    const border=12/scale;
    rect('Mark runt palatset',65-border,38-border,975+border,760+border,-.34,-.04,'ground');
  }
  // Nonoverlapping slabs reproduce the stepped footprint rather than a single terrain plane.
  floor('Mexuar',70,180,240,520);
  floor('Comares',240,195,500,637);
  floor('Torre de Comares',305,38,453,195);
  floor('Östra förbindelsen',500,247,630,475);
  floor('Södra förbindelsen',500,475,555,678);
  floor('Norra salarna',630,355,805,475);
  floor('Nordöstra flygeln',805,463,975,475);
  floor('Sydvästra länken',490,637,500,676);
  floor('Västra galleriet',555,678,630,760);
  floor('Palacio de los Leones',630,475,975,760);
  floor('Lejongårdens västra del',555,475,630,678);
  // Wall runs: pixel centreline, gap ranges explicitly omitted for walkable passages.
  function wall(axis,fixed,a,b,{h=4,t=6,gaps=[],m='plaster',band=false}={}){
    let start=a;
    for(const [l,r] of [...gaps,[b,b]].sort((u,v)=>u[0]-v[0])){
      const end=Math.min(b,l);
      if(end>start){
        const coords=axis==='x'?[start,fixed-t/2,end,fixed+t/2]:[fixed-t/2,start,fixed+t/2,end];
        if(band && version>=3){
          // Split the actual wall vertically; no coplanar decorative overlay.
          rect('Murens sockel',...coords,0,.06,m);
          rect('Kakelband',...coords,.06,1.05,'tile');
          rect('List',...coords,1.05,1.15,'gold');
          rect('Mur',...coords,1.15,h,m);
        }else rect('Mur',...coords,0,h,m);
        if(band && version<3){
          const q=axis==='x'?[start,fixed-t/2-.23,end,fixed+t/2+.23]:[fixed-t/2-.23,start,fixed+t/2+.23,end];
          rect('Kakelband',...q,.06,1.05,'tile');
          rect('List',...q,1.05,1.15,'gold');
        }
      }
      if(r>l && l<b && r>a){
        const lo=Math.max(a,l),hi=Math.min(b,r);
        const coords=axis==='x'?[lo,fixed-t/2,hi,fixed+t/2]:[fixed-t/2,lo,fixed+t/2,hi];
        if(h>2.65)rect('Överstycke',...coords,2.65,h,m);
      }
      start=Math.max(start,r);
    }
  }
  const H=(z,a,b,o)=>wall('x',z,a,b,o), V=(x,a,b,o)=>wall('z',x,a,b,o);
  // A – Mexuar, golden courtyard and adjacent rooms.
  H(183,70,234,{gaps:[[100,116]]}); V(73,183,520,{gaps:[[230,246]]});
  V(234,183,352,{gaps:[[192,210],[326,344]]}); V(240,352,520,{gaps:[[365,385],[490,510]]});
  H(518,73,240,{gaps:[[112,130]]}); H(220,74,234,{gaps:[[115,142],[164,205]]});
  V(145,220,350,{gaps:[[256,278]]}); H(350,145,234,{gaps:[[155,172],[205,222]],h:6,band:true});
  H(378,73,145,{gaps:[[101,122]]}); V(109,378,518,{gaps:[[449,468]]});
  V(146,405,486,{gaps:[[435,452]]}); H(405,146,238,{gaps:[[185,205]]});
  H(485,146,238,{gaps:[[170,190]]}); V(185,405,485,{gaps:[[445,462]]});
  H(390,146,234,{gaps:[[166,181],[208,223]]});
  // B – palace of Comares and northern tower.
  H(195,240,500,{gaps:[[365,398]]}); V(495,195,247);
  H(38,305,453,{h:12,t:12}); V(310,38,version>=3?165:195,{h:12,t:10}); V(448,38,version>=3?165:195,{h:12,t:10});
  H(165,310,448,{h:version>=3?12:10,t:12,gaps:[[365,399]]});
  H(242,255,498,{gaps:[[365,398]],h:5,band:true}); V(257,242,280,{h:5});
  V(270,282,630,{gaps:[[290,315],[345,380],[410,445],[477,510],[550,582],[610,625]],h:4,band:true});
  V(490,282,630,{gaps:[[303,330],[359,388],[420,448],[484,512],[552,582],[602,620]],h:4,band:true});
  H(635,267,500,{gaps:[[375,399]],h:5});
  V(240,520,630,{gaps:[[552,578],[598,616]]});
  // Eastern spine and halls linking B to C.
  V(523,248,635,{gaps:[[332,350],[459,483],[573,596],[615,633]]});
  H(249,500,628,{gaps:[[504,518]]}); V(628,249,461,{gaps:[[358,383],[428,445]]});
  H(315,523,628,{gaps:[[547,567],[589,610]]}); V(591,249,315,{gaps:[[272,286]]});
  H(459,523,630,{gaps:[[592,614]]});
  H(676,490,558,{gaps:[[525,545]]}); V(490,635,676);
  // C – Lions courtyard; north, east and south rooms.
  H(356,630,805,{gaps:[[710,748]]}); V(655,356,490,{gaps:[[415,442],[462,480]]});
  V(803,356,463,{gaps:[[415,440]]}); H(390,657,803,{gaps:[[722,742]],h:5});
  H(475,655,803,{gaps:[[699,721],[745,767]],h:5,band:true});
  H(463,803,975,{gaps:[[828,849]]}); V(972,463,760,{gaps:[]});
  H(758,555,975,{gaps:[[721,744]]}); V(558,635,758,{gaps:[[650,670]]});
  V(555,490,635,{gaps:[[507,530],[556,579],[603,627]]});
  H(490,523,630,{gaps:[[557,580]]}); H(490,630,900,{gaps:[[709,752]],h:4,band:true});
  V(900,463,758,{gaps:[[510,535],[566,593],[627,650],[690,723]],h:4,band:true});
  H(675,558,975,{gaps:[[575,601],[650,674],[710,750],[827,850],[915,937]],h:4,band:true});
  H(696,596,900,{gaps:[[630,650],[715,750],[800,822]]});
  V(597,696,758,{gaps:[[714,735]]}); V(626,696,758,{gaps:[[716,735]]});
  V(686,696,758,{gaps:[[716,735]]}); V(787,696,758,{gaps:[[721,740]]});
  V(830,696,758,{gaps:[[718,739]]}); V(870,696,758,{gaps:[[717,738]]});
  H(530,940,972,{gaps:[[944,953]]}); H(565,940,972); H(599,940,972);
  H(635,940,972); H(675,940,972);
  // Arcades, shared columns and curved openings (no invisible wall across openings).
  function column(x,z,h=2.65,r=.23){
    shape('Pelarfot','box','marble',X(x),.12,Z(z),r*3,.24,r*3);
    shape('Marmorpelare','cylinder','marble',X(x),h/2+.12,Z(z),r*2,h-.24,r*2);
    shape('Kapitäl','box','cream',X(x),h-.10,Z(z),r*3.1,.20,r*3.1);
  }
  function arcade(axis,fixed,a,b,n,{spring=2.65,depth=.46,r=.20,grand=false}={}){
    const step=(b-a)/n, width=step*scale;
    // The central bay of the main court arcades is slightly wider and higher.
    const weights=Array.from({length:n},(_,i)=>grand&&version>=3?(i===(n-1)/2?1.32:(n-1-.32)/(n-1)):1);
    const edges=[a];
    for(const weight of weights)edges.push(edges.at(-1)+step*weight);
    for(let i=0;i<=n;i++)column(axis==='x'?edges[i]:fixed,axis==='x'?fixed:edges[i],spring,r);
    for(let i=0;i<n;i++){
      const mid=(edges[i]+edges[i+1])/2;
      const span=version>=3?(edges[i+1]-edges[i])*scale:width;
      const archHeight=Math.min(span,grand&&version>=3&&i===(n-1)/2?2.8:2.4);
      shape('Valvbåge','arch',version>=3?'ornament':'cream',X(axis==='x'?mid:fixed),spring,Z(axis==='x'?fixed:mid),
        span,archHeight,depth,axis==='x'?0:Math.PI/2);
      if(grand&&version>=3){
        const top=spring+.64*archHeight;
        shape('Valvgångens överstycke','box','ornament',X(mid),(top+4.8)/2,Z(fixed),span,4.8-top,depth);
      }
    }
  }
  arcade('x',277,275,486,7,{spring:3.0,r:.25,grand:true});
  arcade('x',608,275,486,7,{spring:3.0,r:.25,grand:true});
  arcade('x',225,151,229,3,{spring:3.0});
  arcade('x',510,593,868,12); arcade('x',652,593,868,12);
  arcade('z',593,510,652,7); arcade('z',868,510,652,7);
  // two small projecting pavilions, open and with a dark roof.
  arcade('x',560,591,632,2,{spring:3}); arcade('x',601,591,632,2,{spring:3});
  arcade('z',632,560,601,2,{spring:3}); roof(585,553,638,608,4.35);
  arcade('x',560,830,870,2,{spring:3}); arcade('x',601,830,870,2,{spring:3});
  arcade('z',830,560,601,2,{spring:3}); roof(824,553,876,608,4.35);
  // Roof slabs are marked for the application's overview mode. Courts stay open.
  for(const r of [[73,185,234,218,4],[73,218,144,518,4],[145,352,239,518,4],
    [240,195,495,242,5],[240,242,270,635,4],[490,248,523,635,4],
    [270,243,490,276,4.8],[270,609,490,635,4.8],[305,38,453,version>=3?165:195,12],
    [523,249,628,459,4],[630,356,803,475,5],
    [558,490,593,675,4.2],[593,490,868,510,4.3],[593,652,868,675,4.3],
    [868,490,900,675,4.3],[900,463,972,758,4],[558,676,900,758,4]])roof(...r);
  if(version>=3){
    // Simplified cornice and parapet of the Comares tower; dimensions are provisional.
    rect('Tornets krönlist',303,159,455,171,11.55,11.82,'stone');
    for(let x=311;x<448;x+=18)rect('Tornets tinnar',x,159,Math.min(x+10,448),171,12.24,12.75,'plaster');
    // Recess-like dark decorative panels, not actual apertures; no change to walking geometry.
    for(const x of [348,379,410]){
      rect('Tornets fönsteromramning',x-4,171,x+4,171.6,7.8,9.05,'stone');
      rect('Tornets mörka fönsterfält',x-2.7,171.6,x+2.7,172,7.93,8.92,'dark');
    }
  }
  // Water and landscaping. Low basins are shallow, with no simulation or reflections in v1.
  rect('Myrtendamm',347,289,415,598,.006,.035,'water');
  for(const [a,b,c,d] of [[343,285,347,602],[415,285,419,602],[347,285,415,289],[347,598,415,602]])
    rect('Bassängens kant',a,b,c,d,0,.15,'marble');
  rect('Myrtenhäck väst',319,289,337,598,0,.83,'hedge');
  rect('Myrtenhäck öst',427,289,445,598,0,.83,'hedge');
  function well(name,x,z,r,h=.32){
    shape(name+' sockel','cylinder','marble',X(x),h/2,Z(z),r*2,h,r*2);
    shape(name+' skål','bowl','cream',X(x),h+.12,Z(z),r*2,1.1,r*2);
    shape(name+' vatten','cylinder','water',X(x),h+.259,Z(z),r*1.40,.012,r*1.40);
  }
  well('Gyllene fontänen',187,283,.98);
  well('Norra myrtenfontänen',381,283,.55,.13); well('Södra myrtenfontänen',381,603,.55,.13);
  // Four water channels and the central basin of the Lions courtyard.
  for(const [a,b,c,d] of [[728,432,734,567],[728,597,734,717],[580,579,718,585],[744,579,882,585]]){
    rect('Vattenränna kant',a-1,b-1,c+1,d+1,0,.052,'marble');
    rect('Vattenränna',a,b,c,d,.052,.059,'water');
  }
  well('Norra kanalskålen',730,432,.64,.14); well('Södra kanalskålen',732,717,.75,.14);
  shape('Lejonfontänens fundament','cylinder','marble',X(731),.12,Z(582),3.7,.24,3.7);
  // Stylized supports only; detailed lion sculpture will be a separate later asset.
  for(let i=0;i<12;i++){
    const a=2*Math.PI*i/12,x=X(731)+1.04*Math.sin(a),z=Z(582)+1.04*Math.cos(a);
    shape('Förenklat lejonsockel','box','cream',x,.47,z,.40,.62,.68,a);
    shape('Förenklat lejonhuvud','cylinder','cream',x+.27*Math.sin(a),.75,z+.27*Math.cos(a),.34,.38,.34);
  }
  shape('Lejonfontänens skål','bowl','marble',X(731),1.08,Z(582),2.85,1.5,2.85);
  shape('Lejonfontänens vatten','cylinder','water',X(731),1.35,Z(582),2.0,.015,2.0);
  // Eye-level spawn, looking north along the long pool.
  nodes.push({name:'Startposition',extras:{spawn:[X(381),1.7,Z(622)]}});
  const bin=Buffer.concat(chunks);
  return {asset:{version:'2.0',generator:'Virtuell karta – Alhambra v'+version},scene:0,
    scenes:[{name:'Alhambra – Nasridpalatsen',nodes:nodes.map((_,i)=>i)}],
    nodes,meshes,materials,...(version>=3?{images,textures,samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]}:{}),accessors,bufferViews,buffers:[{byteLength:bin.length,uri:'data:application/octet-stream;base64,'+bin.toString('base64')}]};
}
if(process.argv[1]?.endsWith('build-alhambra.mjs')) console.log(JSON.stringify(buildAlhambra({version:process.argv.includes('--v1')?1:process.argv.includes('--v2')?2:3})));
