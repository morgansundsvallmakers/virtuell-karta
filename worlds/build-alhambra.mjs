// Alhambra – an original, simplified study of the Nasrid palaces.
// Run: node worlds/build-alhambra.mjs > worlds/alhambra-v5.gltf
// Pass --v1, --v2, --v3 or --v4 to regenerate earlier versions.
// Plan coordinates are manually estimated in pixels from the supplied scale drawing.
// 265 px = 30 m; +X east, +Z south, +Y up, floor level = 0.
// Heights, ornament, roof profiles and small room partitions are provisional.
import { generateAlhambraTextures } from "./alhambra-textures.mjs";

export function buildAlhambra({version=5}={}) {
  if (![1,2,3,4,5].includes(version)) throw new Error("Unsupported Alhambra version");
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
  if(version>=4){
    // Hipped solid roof: horizontal eaves at y=0, ridge at y=1.
    const t=[], a=[-.5,0,-.5], b=[.5,0,-.5], c=[.5,0,.5], d=[-.5,0,.5],
      l=[-.30,1,0], r=[.30,1,0];
    quad(t,a,l,r,b);quad(t,d,c,r,l);t.push([a,d,l],[b,r,c]);quad(t,a,b,c,d);
    geo.hip=geometry(t);
    const p=[], apex=[0,1,0];
    for(let i=0;i<4;i++){const pts=[a,b,c,d];p.push([pts[i],apex,pts[(i+1)%4]]);}
    quad(p,a,b,c,d);geo.pyramid=geometry(p);
    // Flat arched window insert, local width 1 and spring at y=.66.
    const q=[];quad(q,[-.5,0,0],[.5,0,0],[.5,.66,0],[-.5,.66,0]);
    for(let i=0;i<20;i++){const a=i*Math.PI/20,b=(i+1)*Math.PI/20;q.push([[0,.66,0],[.5*Math.cos(a),.66+.34*Math.sin(a),0],[.5*Math.cos(b),.66+.34*Math.sin(b),0]]);}
    geo.window=geometry(q);
    geo.ellipsoid=lathe(Array.from({length:9},(_,i)=>[.5*Math.sin(i*Math.PI/8),.5*Math.cos(i*Math.PI/8)]),12);
  }
  if(version>=5){
    // Profiled, lobed capital in one reusable mesh. Top-down ring winding.
    const t=[], profile=[[.50,.5,0],[.50,.37,0],[.41,.29,.03],[.36,.10,.045],[.29,-.13,.025],[.28,-.38,0],[.33,-.43,0],[.33,-.5,0]];
    const count=12, pt=(ring,i)=>{
      const [radius,y,lobe]=ring,a=i*2*Math.PI/count,r=radius+lobe*Math.cos(a*6);
      return [r*Math.cos(a),y,r*Math.sin(a)];
    };
    for(let i=0;i<count;i++){
      for(let j=0;j<profile.length-1;j++)quad(t,pt(profile[j],i),pt(profile[j],i+1),pt(profile[j+1],i+1),pt(profile[j+1],i));
      t.push([[0,.5,0],pt(profile[0],i+1),pt(profile[0],i)]);
      t.push([[0,-.5,0],pt(profile.at(-1),i),pt(profile.at(-1),i+1)]);
    }
    geo.capital=geometry(t);
    geo.columnBase=lathe([[0,.5],[.32,.5],[.32,.31],[.43,.21],[.46,-.04],[.50,-.13],[.50,-.5],[0,-.5]],12);
    // Moulded arch soffit: three nested profiles on the front and back faces.
    // No radius extends beyond the original opening; neighboring bay trims do not overlap.
    const trim=[],section=[[.5,.51],[.489,.64],[.477,.67],[.464,.57],[.457,.51]];
    const q=(r,a,z)=>[r*Math.cos(a),r*Math.sin(a),z],segments=16;
    for(let i=0;i<segments;i++){
      const a=Math.PI-i*Math.PI/segments,b=Math.PI-(i+1)*Math.PI/segments;
      for(let j=0;j<section.length-1;j++){
        const [R,Z]=section[j],[r,z]=section[j+1];
        quad(trim,q(r,a,z),q(r,b,z),q(R,b,Z),q(R,a,Z));
        quad(trim,q(R,a,-Z),q(R,b,-Z),q(r,b,-z),q(r,a,-z));
      }
      const [r,z]=section.at(-1),[R,Z]=section[0];
      quad(trim,q(r,b,z),q(r,a,z),q(r,a,-z),q(r,b,-z));
      quad(trim,q(R,a,Z),q(R,b,Z),q(R,b,-Z),q(R,a,-Z));
    }
    geo.archTrim=geometry(trim);
  }
  const palette={
    plaster:[.55,.40,.26], cream:[.72,.60,.43], marble:[.66,.64,.59], floor:[.48,.46,.41],
    stone:[.40,.33,.23], terracotta:[.25,.12,.07], timber:[.13,.065,.028],
    teal:[.045,.22,.21], water:[.055,.23,.26], hedge:[.065,.19,.037],
    tile:[.07,.20,.25], gold:[.47,.31,.12], dark:[.075,.062,.047]
  };
  if(version>=2) palette.ground=[.36,.32,.26];
  if(version>=3) palette.ornament=[.72,.60,.43];
  if(version>=4){palette.whitewash=[.73,.69,.60];palette.rammedEarth=[.48,.29,.17];}
  const mat={}, cache=new Map();
  const images=[],textures=[],periods={};
  for(const [name,color] of Object.entries(palette)){
    mat[name]=materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],
      metallicFactor:0,roughnessFactor:name==='water'?.68:.9}})-1;
  }
  if(version>=3){
    for(const {name,period,png,kind} of generateAlhambraTextures({version})) {
      const source=images.push({name:kind?name+'-'+kind:name,uri:'data:image/png;base64,'+png.toString('base64')})-1;
      const index=textures.push({source,sampler:0})-1;
      periods[name]=period;
      if(kind==='normal'){materials[mat[name]].normalTexture={index,scale:.82};continue;}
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
  function hipRoof(x1,z1,x2,z2,y,h,{pyramid=false}={}){
    const w=(x2-x1)*scale,d=(z2-z1)*scale,alongZ=d>w&&!pyramid;
    rect('roof',x1,z1,x2,z2,y-.19,y,'timber',{kind:'roof'});
    shape('roof',pyramid?'pyramid':'hip','terracotta',X((x1+x2)/2),y,Z((z1+z2)/2),
      alongZ?d:w,h,alongZ?w:d,alongZ?Math.PI/2:0,{kind:'roof'});
  }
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
  function panel(axis,fixed,center,width,bottom,top,thickness,m,side){
    const t=thickness/scale, half=width/(2*scale);
    if(axis==='x')rect('Fasadfält',center-half,fixed+Math.min(0,side*t),center+half,fixed+Math.max(0,side*t),bottom,top,m);
    else rect('Fasadfält',fixed+Math.min(0,side*t),center-half,fixed+Math.max(0,side*t),center+half,bottom,top,m);
  }
  function reliefPanel(axis,fixed,center,width,bottom,top,side){
    panel(axis,fixed,center,width,bottom,top,.048,'ornament',side);
    const front=fixed+side*.048/scale,edge=.11,half=(width-edge)/(2*scale);
    for(const c of [center-half,center+half])panel(axis,front,c,edge,bottom,top,.055,'cream',side);
    panel(axis,front,center,width-edge*2,bottom,bottom+edge,.055,'cream',side);
    panel(axis,front,center,width-edge*2,top-edge,top,.055,'cream',side);
  }
  function archedWindow(axis,fixed,center,bottom,w,h,side){
    panel(axis,fixed,center,w+.24,bottom-.09,bottom+h+.12,.035,'ornament',side);
    const f=fixed+side*.041/scale,angle=axis==='x'?(side>0?0:Math.PI):(side>0?Math.PI/2:-Math.PI/2);
    shape('Bågformat mörkt fönsterfält','window','dark',X(axis==='x'?center:f),bottom,Z(axis==='x'?f:center),w,h,1,angle);
  }
  function pairedWindow(axis,fixed,c,bottom,side,w=.58,h=1.18){
    const off=(w+.12)/(2*scale);
    archedWindow(axis,fixed,c-off,bottom,w,h,side);
    archedWindow(axis,fixed,c+off,bottom,w,h,side);
  }
  function facade(axis,fixed,a,b,{h=6.2,t=6,side=1,gaps=[],arched=true,spring=1.85,archRise=.65,m='whitewash'}={}){
    // Real ground-level openings, decorative window panels upstairs.
    const face=fixed+side*t/2;
    const run=(l,r,bottom,top,mat,name='Mur')=>{
      if(r<=l||top<=bottom)return;
      const coords=axis==='x'?[l,fixed-t/2,r,fixed+t/2]:[fixed-t/2,l,fixed+t/2,r];
      rect(name,...coords,bottom,top,mat);
    };
    let cursor=a;
    for(const [l,r] of [...gaps,[b,b]]){
      if(l>cursor){
        run(cursor,l,0,.06,m,'Murens sockel');run(cursor,l,.06,1.05,'tile','Kakelband');
        run(cursor,l,1.05,1.15,'gold','List');run(cursor,l,1.15,h,m);
      }
      if(r>l){
        const center=(l+r)/2,w=(r-l)*scale;
        if(arched){
          const ht=archRise*2,top=spring+.64*ht;
          shape('Dörrvalv','arch','ornament',X(axis==='x'?center:fixed),spring,Z(axis==='x'?fixed:center),
            w,ht,t*scale,axis==='x'?0:Math.PI/2);
          if(version>=5)shape('Profilerad dörrvalvskant','archTrim','cream',X(axis==='x'?center:fixed),spring,Z(axis==='x'?fixed:center),w,ht,t*scale,axis==='x'?0:Math.PI/2);
          run(l,r,top,h,m,'Överstycke');
        }else run(l,r,spring,h,m,'Överstycke');
        // On the courtyard side: jambs and ornamental lintel, no obstruction of the hole.
        for(const c of [l-.24/scale,r+.24/scale])panel(axis,face,c,.36,.06,spring+(arched?archRise+.22:0),.04,'ornament',side);
        const y=spring+(arched?archRise+.22:.02);
        panel(axis,face,center,w+.86,y,y+.38,.04,'ornament',side);
      }
      cursor=r;
    }
  }
  // A – Mexuar, golden courtyard and adjacent rooms.
  H(183,70,234,{gaps:[[100,116]]}); V(73,183,520,{gaps:[[230,246]]});
  V(234,183,352,{gaps:[[192,210],[326,344]]}); V(240,352,520,{gaps:[[365,385],[490,510]]});
  H(518,73,240,{gaps:[[112,130]]}); H(220,74,234,{gaps:[[115,142],[164,205]]});
  V(145,220,350,{gaps:[[256,278]]});
  if(version>=4){
    facade('x',350,145,234,{h:6.5,side:-1,gaps:[[155,176],[203,224]],arched:false,spring:2.55,m:'plaster'});
    pairedWindow('x',347,165.5,4.05,-1,.78,1.47);
    archedWindow('x',347,189.5,4.10,.59,1.25,-1);
    pairedWindow('x',347,213.5,4.05,-1,.78,1.47);
    panel('x',347,189.5,9.3,3.37,3.61,.045,'ornament',-1);
    if(version>=5)reliefPanel('x',347,189.5,2.1,1.30,3.20,-1);
  }else H(350,145,234,{gaps:[[155,172],[205,222]],h:6,band:true});
  H(378,73,145,{gaps:[[101,122]]}); V(109,378,518,{gaps:[[449,468]]});
  V(146,405,486,{gaps:[[435,452]]}); H(405,146,238,{gaps:[[185,205]]});
  H(485,146,238,{gaps:[[170,190]]}); V(185,405,485,{gaps:[[445,462]]});
  H(390,146,234,{gaps:[[166,181],[208,223]]});
  // B – palace of Comares and northern tower.
  if(version>=4){
    // Measured masonry tower: exterior 16.75 x 19.15 m, 22.60 m incl. parapet.
    H(195,240,305,{h:6.1});H(195,453,500,{h:6.1}); V(495,195,247,{h:6.1});
    H(44,305,453,{h:21.3,t:24,m:'rammedEarth'});
    V(317,44,189,{h:21.3,t:24,m:'rammedEarth'});
    V(441,44,189,{h:21.3,t:24,m:'rammedEarth'});
    H(189,317,441,{h:21.3,t:24,m:'rammedEarth',gaps:[[365,399]]});
    // North portico opens into the Sala de la Barca; larger axial arched opening.
    facade('x',242,255,498,{h:6.1,t:6,side:1,gaps:[[363,399]],spring:2.65,archRise:1.75,m:'plaster'});
    V(257,242,280,{h:6.1});
    // The side façades have plastered upper levels and sparse, narrow doors.
    for(const [x,side,centers] of [[275,1,[302,362,428,493,566,617]],[485,-1,[316,374,434,498,568,611]]]){
      const gaps=centers.map(c=>[c-7,c+7]);
      facade('z',x,282,630,{h:6.2,side,gaps});
      for(const c of [307,375,448,523,595])pairedWindow('z',x+side*3,c,4.24,side);
    }
    H(635,267,500,{gaps:[[375,399]],h:8.8});
    // Two upper rows overlooking the south portico (photographic reference).
    for(const c of [295,323,351,381,411,439,467])pairedWindow('x',632,c,6.45,-1,.58,1.28);
  }else{
  H(195,240,500,{gaps:[[365,398]]}); V(495,195,247);
  H(38,305,453,{h:12,t:12}); V(310,38,version>=3?165:195,{h:12,t:10}); V(448,38,version>=3?165:195,{h:12,t:10});
  H(165,310,448,{h:version>=3?12:10,t:12,gaps:[[365,399]]});
  H(242,255,498,{gaps:[[365,398]],h:5,band:true}); V(257,242,280,{h:5});
  V(270,282,630,{gaps:[[290,315],[345,380],[410,445],[477,510],[550,582],[610,625]],h:4,band:true});
  V(490,282,630,{gaps:[[303,330],[359,388],[420,448],[484,512],[552,582],[602,620]],h:4,band:true});
  H(635,267,500,{gaps:[[375,399]],h:5});
  }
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
    if(version>=5){
      const baseH=.20,capitalH=Math.min(.48,2.8*r+.04),neck=h-capitalH;
      shape('Profilerad pelarfot','columnBase','marble',X(x),baseH/2,Z(z),r*3,baseH,r*3);
      shape('Marmorpelare','cylinder','marble',X(x),(baseH+neck)/2,Z(z),r*1.82,neck-baseH,r*1.82);
      shape('Lobat kapitäl','capital','cream',X(x),neck+capitalH/2,Z(z),r*3.9,capitalH,r*3.9);
      shape('Kapitälens abacus','box','cream',X(x),h-.05,Z(z),r*4.0,.10,r*4.0);
      return;
    }
    shape('Pelarfot','box','marble',X(x),.12,Z(z),r*3,.24,r*3);
    shape('Marmorpelare','cylinder','marble',X(x),h/2+.12,Z(z),r*2,h-.24,r*2);
    shape('Kapitäl','box','cream',X(x),h-.10,Z(z),r*3.1,.20,r*3.1);
  }
  function arcade(axis,fixed,a,b,n,{spring=2.65,depth=.46,r=.20,grand=false,paired=false}={}){
    const step=(b-a)/n, width=step*scale;
    // The central bay of the main court arcades is slightly wider and higher.
    const weights=Array.from({length:n},(_,i)=>grand&&version>=3?(i===(n-1)/2?1.32:(n-1-.32)/(n-1)):1);
    const edges=[a];
    for(const weight of weights)edges.push(edges.at(-1)+step*weight);
    for(let i=0;i<=n;i++){
      const offsets=paired&&version>=4&&i>0&&i<n?[-.19/scale,.19/scale]:[0];
      for(const off of offsets)column(axis==='x'?edges[i]+off:fixed,axis==='x'?fixed:edges[i]+off,spring,r);
    }
    for(let i=0;i<n;i++){
      const mid=(edges[i]+edges[i+1])/2;
      const span=version>=3?(edges[i+1]-edges[i])*scale:width;
      const archHeight=grand&&version>=4?(i===(n-1)/2?4.25:2.65):Math.min(span,grand&&version>=3&&i===(n-1)/2?2.8:2.4);
      shape('Valvbåge','arch',version>=3?'ornament':'cream',X(axis==='x'?mid:fixed),spring,Z(axis==='x'?fixed:mid),
        span,archHeight,depth,axis==='x'?0:Math.PI/2);
      if(version>=5){
        shape('Profilerad valvkant','archTrim','cream',X(axis==='x'?mid:fixed),spring,Z(axis==='x'?fixed:mid),
          span,archHeight,depth,axis==='x'?0:Math.PI/2);
      }
      if(grand&&version>=3){
        const top=spring+.64*archHeight,limit=version>=4?6.0:4.8;
        shape('Valvgångens överstycke','box','ornament',X(mid),(top+limit)/2,Z(fixed),span,limit-top,depth);
      }
    }
    if(version>=5&&grand){
      // Vertical relief frame strips aligned to the bay boundaries; a narrow frieze above the arcade.
      const side=fixed<443?1:-1,face=fixed+side*depth/(2*scale);
      for(const edge of edges){
        panel(axis,face,edge,.10,spring+.08,5.94,.062,'cream',side);
      }
      panel(axis,face,(a+b)/2,(b-a)*scale,5.84,5.98,.075,'cream',side);
    }
  }
  if(version>=4){
    arcade('x',281,278,482,7,{spring:3.05,r:.15,grand:true});
    arcade('x',604.3,278,482,7,{spring:3.05,r:.15,grand:true});
    arcade('x',225,151,229,3,{spring:3.0,r:.15});
    arcade('x',512,605,856,13,{spring:2.75,r:.10,paired:true});
    arcade('x',650,605,856,13,{spring:2.75,r:.10,paired:true});
    arcade('z',605,512,650,7,{spring:2.75,r:.10,paired:true});
    arcade('z',856,512,650,7,{spring:2.75,r:.10,paired:true});
    arcade('x',560,603,644,2,{spring:3,r:.10,paired:true});
    arcade('x',601,603,644,2,{spring:3,r:.10,paired:true});
    arcade('z',644,560,601,2,{spring:3,r:.10,paired:true});
    hipRoof(597,554,650,607,4.60,1.75,{pyramid:true});
    arcade('x',560,817,858,2,{spring:3,r:.10,paired:true});
    arcade('x',601,817,858,2,{spring:3,r:.10,paired:true});
    arcade('z',817,560,601,2,{spring:3,r:.10,paired:true});
    hipRoof(811,554,864,607,4.60,1.75,{pyramid:true});
  }else{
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
  }
  // Roof slabs are marked for the application's overview mode. Courts stay open.
  for(const r of [[73,185,234,218,4],[73,218,144,518,4],[145,352,239,518,4],
    [240,195,495,242,5],[240,242,270,635,4],[490,248,523,635,4],
    [270,243,490,276,4.8],[270,609,490,635,4.8],[305,38,453,version>=3?165:195,12],
    [523,249,628,459,4],[630,356,803,475,5],
    [558,490,593,675,4.2],[593,490,868,510,4.3],[593,652,868,675,4.3],
    [868,490,900,675,4.3],[900,463,972,758,4],[558,676,900,758,4]]) {
      if(version>=4 && ((r[0]===240&&r[1]===195)||(r[0]===240&&r[1]===242)||(r[0]===490&&r[1]===248)||
        (r[0]===270&&(r[1]===243||r[1]===609))||r[0]===305||
        (r[0]===558&&r[1]===490)||(r[0]===593&&(r[1]===490||r[1]===652))||(r[0]===868&&r[1]===490)))continue;
      roof(...r);
    }
  if(version>=4){
    hipRoof(251,241,506,286,6.0,1.30);
    if(version>=5){
      hipRoof(237,286,282,600,6.2,1.25);
      hipRoof(478,286,526,600,6.2,1.25);
      // Southmost eaves continue below the raised gallery, above the standing level.
      rect('roof',237,600,282,630,6.01,6.2,'timber',{kind:'roof'});
      rect('roof',478,600,526,630,6.01,6.2,'timber',{kind:'roof'});
    }else{
      hipRoof(237,280,278,630,6.2,1.25);
      hipRoof(482,280,526,630,6.2,1.25);
    }
    // South portico's upper storey and second arcade.
    rect('Södra galleriets mellanbjälklag',270,600,490,636,6.0,6.28,'stone');
    const upperStart=nodes.length;
    arcade('x',604.3,278,482,7,{spring:2.45,r:.12});
    for(const n of nodes.slice(upperStart))n.translation[1]+=6.28;
    hipRoof(265,600,495,641,10.05,1.35);
    roof(305,32,453,201,21.06);
    // Rebuild both framing towers as complete above-portico masses.
    for(const [x1,x2] of [[269,304],[454,489]]){
      rect('Sidotorn',x1,196,x2,238,6.1,10.35,'rammedEarth');
      rect('Sidotornets krön',x1-1,195,x2+1,239,10.35,10.55,'stone');
      for(let x=x1+1;x<x2;x+=6)rect('Sidotornets tinnar',x,236,Math.min(x+3.5,x2),239,10.55,10.95,'rammedEarth');
      archedWindow('x',238,(x1+x2)/2,8.0,.62,1.18,1);
    }
    hipRoof(553,488,608,679,4.6,1.15);
    hipRoof(605,485,856,514,4.6,1.12);
    hipRoof(605,648,856,679,4.6,1.12);
    hipRoof(853,488,905,679,4.6,1.15);
  }
  if(version>=4){
    // Keep the cornice a perimeter rather than blocking overview with a slab.
    for(const [x1,z1,x2,z2] of [[303,30,455,34],[303,198,455,202],[303,34,307,198],[451,34,455,198]])rect('Tornets krönlist',x1,z1,x2,z2,20.98,21.3,'stone');
    for(let x=307;x<452;x+=15)for(const z of [30,198])rect('Tornets tinnar',x,z,Math.min(x+8,452),z+4,21.3,22.6,'rammedEarth');
    for(let z=36;z<198;z+=15)for(const x of [303,451])rect('Tornets tinnar',x,z,x+4,Math.min(z+8,198),21.3,22.6,'rammedEarth');
    pairedWindow('x',201,379,11.8,1,.62,1.50);
    archedWindow('x',201,425,11.8,.66,1.32,1);
    archedWindow('x',201,379,18.3,.52,.92,1);
  }else if(version>=3){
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
  const basin=version>=4?[381-7.15/(2*scale),443.5-34.7/(2*scale),381+7.15/(2*scale),443.5+34.7/(2*scale)]:[347,289,415,598];
  const [bx1,bz1,bx2,bz2]=basin;
  rect('Myrtendamm',...basin,.006,.035,'water');
  for(const [a,b,c,d] of [[bx1-4,bz1-4,bx1,bz2+4],[bx2,bz1-4,bx2+4,bz2+4],[bx1,bz1-4,bx2,bz1],[bx1,bz2,bx2,bz2+4]])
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
  // Twelve original low-poly lion figures, arranged radially as in the actual fountain.
  if(version>=4){
    for(let i=0;i<12;i++){
      const a=i*2*Math.PI/12,ox=X(731)+1.04*Math.sin(a),oz=Z(582)+1.04*Math.cos(a);
      function lion(part,type,x,y,z,w,h,d,m='marble'){
        shape('Lejon '+(i+1)+' '+part,type,m,ox+x*Math.cos(a)+z*Math.sin(a),y,
          oz-x*Math.sin(a)+z*Math.cos(a),w,h,d,a);
      }
      lion('kropp','ellipsoid',0,.63,0,.49,.43,.88);
      for(const x of [-.155,.155])for(const z of [-.26,.26]){
        lion('ben','ellipsoid',x,.38,z,.18,.46,.20);
        lion('tass','ellipsoid',x,.17,z+.034,.21,.10,.27);
      }
      lion('man','ellipsoid',0,.84,.29,.45,.50,.40);
      lion('huvud','ellipsoid',0,.94,.46,.35,.37,.31);
      lion('nos','ellipsoid',0,.87,.61,.27,.15,.23);
      for(const x of [-.13,.13])lion('öra','ellipsoid',x,1.08,.40,.105,.15,.105);
    }
  }else{
  // Stylized supports only; detailed lion sculpture will be a separate later asset.
  for(let i=0;i<12;i++){
    const a=2*Math.PI*i/12,x=X(731)+1.04*Math.sin(a),z=Z(582)+1.04*Math.cos(a);
    shape('Förenklat lejonsockel','box','cream',x,.47,z,.40,.62,.68,a);
    shape('Förenklat lejonhuvud','cylinder','cream',x+.27*Math.sin(a),.75,z+.27*Math.cos(a),.34,.38,.34);
  }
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
if(process.argv[1]?.endsWith('build-alhambra.mjs')) console.log(JSON.stringify(buildAlhambra({version:process.argv.includes('--v1')?1:process.argv.includes('--v2')?2:process.argv.includes('--v3')?3:process.argv.includes('--v4')?4:5})));
