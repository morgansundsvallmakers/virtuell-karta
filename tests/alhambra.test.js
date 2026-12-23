import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAlhambra } from '../worlds/build-alhambra.mjs';

test('Alhambra asset is reproducible and has valid geometry references', () => {
  const g = buildAlhambra();
  assert.deepEqual(g, JSON.parse(readFileSync(new URL('../worlds/alhambra-v5.gltf', import.meta.url))));
  assert.deepEqual(buildAlhambra({version:1}), JSON.parse(readFileSync(new URL('../worlds/alhambra-v1.gltf', import.meta.url))));
  assert.deepEqual(buildAlhambra({version:2}), JSON.parse(readFileSync(new URL('../worlds/alhambra-v2.gltf', import.meta.url))));
  assert.deepEqual(buildAlhambra({version:3}), JSON.parse(readFileSync(new URL('../worlds/alhambra-v3.gltf', import.meta.url))));
  assert.deepEqual(buildAlhambra({version:4}), JSON.parse(readFileSync(new URL('../worlds/alhambra-v4.gltf', import.meta.url))));
  const bytes = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64');
  assert.equal(bytes.length, g.buffers[0].byteLength);
  for (const v of g.bufferViews) {
    assert.equal(v.byteOffset % 4, 0);
    assert.ok(v.byteOffset + v.byteLength <= bytes.length);
  }
  for (const a of g.accessors) {
    assert.ok(a.count > 0 && a.bufferView < g.bufferViews.length);
  }
  for (const n of g.nodes.filter(n => n.mesh !== undefined)) {
    assert.ok(g.meshes[n.mesh]);
    assert.ok(n.scale.every(v => Number.isFinite(v) && v > 0));
    assert.ok(n.translation.every(Number.isFinite));
  }
  assert.ok(g.nodes.some(n => n.extras?.kind === 'roof'));
  assert.ok(g.nodes.some(n => n.extras?.spawn?.[1] === 1.7));
});

test('a conservative ground-level grid connects all three courtyards and all four exterior sides', () => {
  const g = buildAlhambra(), step = .35, radius = .28, width = 375, height = 315, offset = 13;
  const scale = 30 / 265, point = (x,z) => [(x-65)*scale,(z-38)*scale];
  const cell = (x,z) => Math.round((x+offset)/step)+Math.round((z+offset)/step)*width;
  const floors = g.nodes.filter(n => (n.scale && Math.abs(n.translation[1]+n.scale[1]/2)<.00001) || n.name === 'Mark runt palatset');
  const solids = g.nodes.filter(n => n.scale && n.translation[1]+n.scale[1]/2 > .24 &&
    n.translation[1]-n.scale[1]/2 < 1.7 &&
    !g.meshes[n.mesh].name.startsWith('arch:'));
  const inside = (n,x,z,pad=0) => Math.abs(x-n.translation[0]) < n.scale[0]/2+pad &&
    Math.abs(z-n.translation[2]) < n.scale[2]/2+pad;
  const grid = new Uint8Array(width*height);
  for(let z=0;z<height;z++)for(let x=0;x<width;x++){
    const a=x*step-offset,b=z*step-offset;
    if(floors.some(n=>inside(n,a,b)) && !solids.some(n=>inside(n,a,b,radius)))grid[x+z*width]=1;
  }
  const spawn=g.nodes.find(n=>n.extras?.spawn).extras.spawn;
  const start=cell(spawn[0],spawn[2]), queue=[start];
  assert.equal(grid[start],1,'spawn must be walkable');
  grid[start]=2;
  for(let i=0;i<queue.length;i++){
    const k=queue[i],x=k%width,z=Math.floor(k/width);
    for(const [a,b] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]){
      if(a<0||b<0||a>=width||b>=height)continue;
      const j=a+b*width;if(grid[j]===1){grid[j]=2;queue.push(j);}
    }
  }
  for(const [x,z] of [[180,310],[300,440],[683,545],[10,400],[1025,400],[400,-20],[400,810]]){
    assert.equal(grid[cell(...point(x,z))],2,'court or exterior at '+x+','+z+' must connect');
  }
});

test('v5 embeds PNG textures with UVs on every textured primitive, and the tower is closed', () => {
  const g=buildAlhambra();
  assert.ok(g.images.length >= 8);
  for (const image of g.images) {
    const bytes=Buffer.from(image.uri.split(',')[1], 'base64');
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(bytes.subarray(12,16).toString(),'IHDR');
    assert.ok(bytes.readUInt32BE(16) >= 128 && bytes.readUInt32BE(20) >= 128);
    assert.equal(bytes.subarray(-8,-4).toString(),'IEND');
  }
  for(const mesh of g.meshes) for(const p of mesh.primitives){
    if(!g.materials[p.material].pbrMetallicRoughness.baseColorTexture)continue;
    assert.ok(p.attributes.TEXCOORD_0 !== undefined, mesh.name);
    assert.equal(g.accessors[p.attributes.TEXCOORD_0].count,g.accessors[p.attributes.POSITION].count);
  }
  const scale=30/265, x=(382-65)*scale,z=(189-38)*scale;
  const front=g.nodes.find(n=>n.name==='Överstycke' &&
    Math.abs(n.translation[0]-x)<.35 && Math.abs(n.translation[2]-z)<.001 &&
    Math.abs(n.translation[1]+n.scale[1]/2-21.3)<.0001);
  assert.ok(front,'central tower wall reaches roof height');
  // No full-height underlying wall with the same horizontal bounds as a tile segment.
  for(const n of g.nodes.filter(n=>n.name==='Kakelband')){
    assert.ok(!g.nodes.some(o=>o.name==='Mur' && o.translation[0]===n.translation[0] &&
      o.translation[2]===n.translation[2] && o.scale[0]===n.scale[0] && o.scale[2]===n.scale[2] &&
      o.translation[1]-o.scale[1]/2 < 1));
  }
});

test('v5 retains v4 model dimensions and exterior architectural elements', () => {
  const g=buildAlhambra();
  const pool=g.nodes.find(n=>n.name==='Myrtendamm');
  assert.ok(Math.abs(pool.scale[0]-7.15)<.0001);
  assert.ok(Math.abs(pool.scale[2]-34.7)<.0001);
  assert.ok(Math.abs(Math.max(...g.nodes.filter(n=>n.name==='Tornets tinnar').map(n=>n.translation[1]+n.scale[1]/2))-22.6)<.0001);
  assert.equal(g.nodes.filter(n=>n.name==='Sidotorn').length,2);
  assert.ok(g.nodes.filter(n=>n.name==='Dörrvalv').length>=12);
  assert.ok(g.nodes.some(n=>n.mesh!==undefined&&g.meshes[n.mesh].name==='pyramid:terracotta'&&n.extras?.kind==='roof'));
  assert.ok(g.nodes.filter(n=>n.name==='Bågformat mörkt fönsterfält').length>40);
});

test('v5 uses matching normal texture and reusable architectural relief meshes', () => {
  const g=buildAlhambra();
  const mat=g.materials.find(m=>m.name==='ornament');
  assert.ok(mat.normalTexture && mat.pbrMetallicRoughness.baseColorTexture);
  const normalImage=g.images[g.textures[mat.normalTexture.index].source];
  assert.equal(normalImage.name,'ornament-normal');
  const bytes=Buffer.from(normalImage.uri.split(',')[1],'base64');
  assert.equal(bytes.readUInt32BE(16),256);
  assert.equal(bytes.readUInt32BE(20),256);
  for(const name of ['capital:cream','columnBase:marble','archTrim:cream']){
    const meshIds=g.meshes.map((m,i)=>m.name===name?i:-1).filter(i=>i>=0);
    assert.ok(meshIds.length>0);
    assert.ok(g.nodes.filter(n=>meshIds.includes(n.mesh)).length>12);
  }
  assert.ok(g.materials.find(m=>m.name==='rammedEarth').pbrMetallicRoughness.baseColorTexture);
  const prev=buildAlhambra({version:4});
  for(const name of ['Myrtendamm','Mark runt palatset','Startposition']){
    const a=prev.nodes.find(n=>n.name===name),b=g.nodes.find(n=>n.name===name);
    assert.deepEqual(a.translation,b.translation);
    assert.deepEqual(a.scale,b.scale);
    assert.deepEqual(a.extras,b.extras);
  }
});
