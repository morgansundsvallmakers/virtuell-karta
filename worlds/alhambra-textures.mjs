// Original, deterministic seamless textures, generated without external photos.
import { deflateSync } from 'node:zlib';

const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
const tau = Math.PI * 2;
const wrap = (v, n) => ((v % n) + n) % n;
function noise(x, y, seed = 0) {
  let n = Math.imul(x + 161, 374761393) ^ Math.imul(y + 83, 668265263) ^ Math.imul(seed + 13, 144269);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function png(w, h, pixels) {
  function chunk(name, data) {
    const body = Buffer.concat([Buffer.from(name), data]);
    let crc = 0xffffffff;
    for (const byte of body) {
      crc ^= byte;
      for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length); checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([length, body, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w); header.writeUInt32BE(h, 4); header[8] = 8; header[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) pixels.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
const color = (base, d) => base.map(c => clamp(c + d));
const point = (n, fn) => {
  const b = Buffer.alloc(n*n*3);
  for (let y=0;y<n;y++) for(let x=0;x<n;x++){
    const c=fn(x,y); for(let k=0;k<3;k++) b[3*(x+y*n)+k]=clamp(c[k]);
  }
  return b;
};
function foliage(n) {
  const b=point(n,(x,y)=>color([36,66,29],(noise(x,y,1)-.5)*12));
  for(let i=0;i<650;i++){
    const cx=noise(i,1,7)*n,cy=noise(i,2,7)*n,angle=noise(i,3,7)*tau;
    const rx=2+noise(i,4,7)*2,ry=3.4+noise(i,5,7)*3.6;
    const c=Math.cos(angle),s=Math.sin(angle);
    const base=[44+noise(i,6,7)*32,75+noise(i,7,7)*40,25+noise(i,8,7)*23];
    for(let y=Math.floor(cy-8);y<=cy+8;y++)for(let x=Math.floor(cx-8);x<=cx+8;x++){
      const dx=x-cx,dy=y-cy,u=dx*c+dy*s,v=-dx*s+dy*c;
      const ell=(u/rx)**2+(v/ry)**2;
      if(ell>1)continue;
      const index=3*(wrap(x,n)+wrap(y,n)*n);
      const shade=(1-ell)*9+(u<0?6:-4)+(Math.abs(u)<.45?8:0)+(noise(x,y,12)-.5)*8;
      color(base,shade).forEach((value,k)=>b[index+k]=value);
    }
  }
  return b;
}
export function generateAlhambraTextures({version=4}={}) {
  const defs=[];
  const add=(name,period,n,pixels)=>defs.push({name,period,png:png(n,n,pixels)});
  const n=128;
  add('floor',[1.6,1.6],n,point(n,(x,y)=>{
    const tx=Math.floor(x/64),ty=Math.floor(y/64),u=x%64,v=y%64;
    if(u===0||v===0)return [139,135,125];
    const phase=noise(tx,ty,21)*tau;
    const a=tx===ty?u:v,b=tx===ty?v:u;
    const field=a*.035+b*.017+.32*Math.sin(b*.08+phase)+.13*Math.sin(a*.21+b*.15+phase);
    const fine=-11*Math.exp(-(((field-.82)/.055)**2))-7*Math.exp(-(((field-1.75)/.085)**2));

    const d=(noise(tx,ty,3)-.5)*15+Math.sin(u*.13+v*.09)*3+fine+(noise(x,y,4)-.5)*4;
    return color([190,186,174],d);
  }));
  add('tile',[.48,.48],n,point(n,(x,y)=>{
    const u=(x%64-32)/32,v=(y%64-32)/32,r=Math.hypot(u,v),a=Math.atan2(v,u);
    const star=.53+.22*Math.cos(8*a), diamond=Math.abs(u)+Math.abs(v);
    let col;
    if(Math.abs(r-star)<.038 || Math.abs(diamond-1.10)<.035)col=[224,215,187];
    else if(r<star)col=r<.15?[161,116,53]:[33,82,91];
    else if(diamond>1.10)col=[44,87,56];else col=[206,195,166];
    return color(col,(noise(x,y,4)-.5)*6);
  }));
  add('hedge',[.75,.75],192,foliage(192));
  add('water',[3.8,3.8],n,point(n,(x,y)=>{
    const u=x/n*tau,v=y/n*tau;
    const ripple=Math.sin(v*5+.9*Math.sin(u*2)+.55*Math.cos(u*3-v*2));
    const cloud=Math.sin(u+v*2)*Math.cos(u*2-v);
    return color([44,78,72],ripple*3.2+cloud*4+(noise(x,y,8)-.5)*2);
  }));
  add('plaster',[2,2],n,point(n,(x,y)=>{
    const u=x/n*tau,v=y/n*tau;
    return color([185,160,130],Math.sin(u*2+v)*2.5+Math.cos(v*3-u)*3+(noise(x,y,7)-.5)*7);
  }));
  if(version<5)add('ornament',[.70,.70],n,point(n,(x,y)=>{
    const u=(x%64-32)/32,v=(y%64-32)/32,r=Math.hypot(u,v),a=Math.atan2(v,u);
    const rosette=.46+.20*Math.cos(a*8), diamond=Math.abs(u)+Math.abs(v);
    const line=Math.abs(r-rosette)<.05||Math.abs(diamond-1.04)<.035||Math.abs(r-.24)<.04;
    const d=line?-24:Math.abs(r-rosette)<.095?11:0;
    return color([202,180,146],d+(noise(x,y,6)-.5)*4);
  }));
  if(version>=5){
    // Woven polygons/rosettes, with a matching tangent-space normal map.
    // The grooves and fillets belong to the same periodic analytical height field.
    const N=256, bump=(x,y)=>{
      const u=wrap(x+64,128)/64-1,v=wrap(y+64,128)/64-1;
      const r=Math.hypot(u,v),a=Math.atan2(v,u),d=Math.abs(u)+Math.abs(v);
      const star=.42+.17*Math.cos(8*a);
      const ridge=(dist,w)=>Math.exp(-((dist/w)**2));
      const lattice=ridge(d-.98,.035)+ridge(d-1.11,.032);
      const rosette=ridge(r-star,.032)+.7*ridge(r-.23,.035);
      const inner=.65*ridge(r-.105,.028);
      const interlace=.55*ridge(Math.abs(u-v)-.12,.025)*Math.exp(-((r/.73)**6))
        +.55*ridge(Math.abs(u+v)-.12,.025)*Math.exp(-((r/.73)**6));
      const U=wrap(x,128)/64-1,V=wrap(y,128)/64-1,R=Math.hypot(U,V),A=Math.atan2(V,U);
      const secondary=.57*ridge(R-(.25+.075*Math.cos(8*A)),.028)+.43*ridge(R-.105,.027);
      const petals=.36*ridge(Math.abs(R-.43)-.05*Math.cos(4*A),.022);
      return Math.min(1,.7*lattice+.8*rosette+inner+interlace+secondary+petals);
    };
    add('ornament',[.72,.72],N,point(N,(x,y)=>{
      const h=bump(x,y);
      return color([190,168,132],h*30+(noise(x,y,6)-.5)*3);
    }));
    const normal=point(N,(x,y)=>{
      const dx=(bump(x+1,y)-bump(x-1,y))*1.85;
      const dy=(bump(x,y+1)-bump(x,y-1))*1.85;
      const len=Math.hypot(dx,dy,1);
      return [127.5-127.5*dx/len,127.5-127.5*dy/len,127.5+127.5/len];
    });
    defs.push({name:'ornament',kind:'normal',period:[.72,.72],png:png(N,N,normal)});
    add('rammedEarth',[3.4,3.4],128,point(128,(x,y)=>{
      const u=x/128*tau,v=y/128*tau;
      const strata=4*Math.sin(v*4+Math.sin(u*2)*.5);
      const mottling=7*Math.sin(u*2+v*3)*Math.cos(v-u)+3*Math.sin(u*7-v*4);
      return color([163,124,91],strata+mottling+(noise(x,y,15)-.5)*13);
    }));
  }
  add('terracotta',[.8,.8],n,point(n,(x,y)=>{
    const row=Math.floor(y/32),u=wrap(x+(row%2)*16,32);
    const shading=8*Math.sin(u/32*Math.PI);
    return color([122,77,52],shading+(y%32<2?-21:0)+(u===0?-12:0)+(noise(x,y,2)-.5)*7);
  }));
  add('ground',[2.2,2.2],n,point(n,(x,y)=>color([155,142,120],(noise(x,y,10)-.5)*16+Math.sin(x/n*tau*2)*Math.cos(y/n*tau)*3)));
  return defs;
}
