// Original low-poly table lamp. Build with node worlds/build-test-lamp.mjs.
import { writeFileSync } from 'node:fs';
const accessors=[], bufferViews=[], chunks=[], meshes=[], nodes=[];
let bytes=0;
function accessor(values, type, componentType, target, minMax=false) {
  const size=type==='VEC3'?3:1;
  const array=componentType===5126?new Float32Array(values):new Uint16Array(values);
  const buffer=Buffer.from(array.buffer);
  const view=bufferViews.push({buffer:0,byteOffset:bytes,byteLength:buffer.length,target})-1;
  chunks.push(buffer);bytes+=buffer.length;
  const pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}
  const a={bufferView:view,componentType,count:values.length/size,type};
  if(minMax){a.min=Array.from({length:size},(_,i)=>Math.min(...values.filter((_,k)=>k%size===i)));a.max=Array.from({length:size},(_,i)=>Math.max(...values.filter((_,k)=>k%size===i)));}
  return accessors.push(a)-1;
}
function lathe(name, profile, material, sides=32){
  const pos=[],nrm=[],ind=[];
  for(let j=0;j<profile.length-1;j++){
    const [r0,y0]=profile[j],[r1,y1]=profile[j+1];
    const dr=r1-r0,dy=y1-y0,len=Math.hypot(dr,dy);
    if(!len)continue;
    const start=pos.length/3;
    for(let i=0;i<=sides;i++){
      const a=i/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      for(const [r,y] of [[r0,y0],[r1,y1]]){
        pos.push(r*c,y,r*s);nrm.push(dy/len*c,-dr/len,dy/len*s);
      }
    }
    for(let i=0;i<sides;i++){const a=start+2*i;ind.push(a,a+1,a+3,a,a+3,a+2);}
  }
  const primitive={attributes:{POSITION:accessor(pos,'VEC3',5126,34962,true),NORMAL:accessor(nrm,'VEC3',5126,34962)},indices:accessor(ind,'SCALAR',5123,34963),material};
  nodes.push({name,mesh:meshes.push({name,primitives:[primitive]})-1});
}
lathe('Lampfot',[[0,0],[.09,0],[.105,.008],[.105,.021],[.092,.032],[0,.032]],0);
lathe('Mässingsstativ',[[0,.03],[.013,.03],[.013,.428],[.022,.443],[0,.443]],1);
lathe('Lampskärm',[[.153,.325],[.081,.51],[.076,.51],[.148,.325],[.153,.325]],2);
lathe('Övre ring',[[.075,.505],[.084,.505],[.084,.515],[.075,.515],[.075,.505]],1);
lathe('lamp_bulb',Array.from({length:13},(_,i)=>{
 const a=-Math.PI/2+i/12*Math.PI;return [.036*Math.cos(a),.365+.036*Math.sin(a)];
}),3,24);
const materials=[
 {name:'Mörk lampfot',pbrMetallicRoughness:{baseColorFactor:[.085,.10,.12,1],metallicFactor:0,roughnessFactor:.7}},
 {name:'Mässing',pbrMetallicRoughness:{baseColorFactor:[.60,.39,.17,1],metallicFactor:.1,roughnessFactor:.45}},
 {name:'Varm linneskärm',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.92,.74,.48,1],metallicFactor:0,roughnessFactor:1}},
 {name:'Glödlampa',pbrMetallicRoughness:{baseColorFactor:[.85,.81,.72,1],metallicFactor:0,roughnessFactor:.6},emissiveFactor:[0,0,0]}
];
const gltf={asset:{version:'2.0',generator:'Virtuell karta – testlampa'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,buffers:[{byteLength:bytes}],bufferViews,accessors};
const j=Buffer.from(JSON.stringify(gltf)),json=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),bin=Buffer.concat(chunks);
const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(12+8+json.length+8+bin.length,8);
function chunk(type,buf){const h=Buffer.alloc(8);h.writeUInt32LE(buf.length);h.writeUInt32LE(type,4);return Buffer.concat([h,buf]);}
writeFileSync(new URL('./test-lamp-v1.glb',import.meta.url),Buffer.concat([head,chunk(0x4e4f534a,json),chunk(0x004e4942,bin)]));
