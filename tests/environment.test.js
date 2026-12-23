import test from 'node:test';
import assert from 'node:assert/strict';
import { init, normalizeEnvironment, panoramaSize, skyPixels, nightPixels, landscapePixels, starField } from '../js/environment.js';

const pano='data:image/jpeg;base64,AAAA';
test('environment is backward compatible and only allows bounded local images', () => {
  assert.deepEqual(normalizeEnvironment(),{mode:'gray',rotation:0});
  assert.deepEqual(normalizeEnvironment({mode:'panorama',panorama:'https://example.com/image.jpg'}),{mode:'gray',rotation:0});
  assert.deepEqual(normalizeEnvironment({mode:'panorama',panorama:'data:image/svg+xml;base64,AAAA'}),{mode:'gray',rotation:0});
  assert.deepEqual(normalizeEnvironment({mode:'panorama',rotation:-5,panorama:pano}),{mode:'panorama',rotation:355,panorama:pano});
  assert.deepEqual(normalizeEnvironment({mode:'sky',rotation:361,panorama:pano}),{mode:'sky',rotation:1,panorama:pano});
});
test('custom panorama dimensions are constrained to 2:1 and 4096 pixels', () => {
  assert.deepEqual(panoramaSize(8192,4096),[4096,2048]);
  assert.deepEqual(panoramaSize(2048,1024),[2048,1024]);
  assert.throws(()=>panoramaSize(1920,1080),/2:1/);
  assert.throws(()=>panoramaSize(0,0),/2:1/);
});
test('built-in sky has a seamless longitude and uniform poles', () => {
  const w=128,h=64,p=skyPixels(w,h);
  const pixel=(x,y)=>[...p.slice((x+y*w)*4,(x+y*w)*4+4)];
  for(let y=0;y<h;y++)assert.deepEqual(pixel(0,y),pixel(w-1,y));
  for(let x=0;x<w;x++){
    assert.deepEqual(pixel(x,0),pixel(0,0));
    assert.deepEqual(pixel(x,h-1),pixel(0,h-1));
  }
  assert.notDeepEqual(pixel(0,0),pixel(0,Math.floor(h/2)));
});
function fixture() {
  const elements=new Map(), rendered=[], saved=[], children=new Set();
  class Texture {
    constructor(image){this.image=image;this.disposed=false;}
    dispose(){this.disposed=true;}
  }
  class Color {constructor(value){this.value=value;}}
  class BufferGeometry {
    constructor(){this.attributes={};}
    setAttribute(name,attr){this.attributes[name]=attr;}
    dispose(){this.disposed=true;}
  }
  class BufferAttribute {constructor(array,itemSize){Object.assign(this,{array,itemSize});}}
  class ShaderMaterial {constructor(options){Object.assign(this,options);}dispose(){this.disposed=true;}}
  class Points {constructor(geometry,material){Object.assign(this,{geometry,material});}}
  const ctx={
    THREE:{Texture,DataTexture:Texture,Color,BufferGeometry,BufferAttribute,ShaderMaterial,Points,RGBAFormat:1,EquirectangularReflectionMapping:2,SRGBColorSpace:'srgb',LinearFilter:3},
    scene:{add(o){children.add(o);},remove(o){children.delete(o);},background:new Color(0xa6b1bc),backgroundRotation:{set(...v){rendered.push(v);}}},
    $(id){if(!elements.has(id))elements.set(id,{});return elements.get(id);},
    sceneRecord:null,
    async persist(){saved.push(structuredClone(ctx.sceneRecord));},
    async guard(fn){await fn();}
  };
  init(ctx);
  return {ctx,rendered,saved,children};
}
test('scene change restores independent setting and disposes old textures', async () => {
  const {ctx}=fixture();
  assert.equal(ctx.$('environmentMode').disabled,true);
  ctx.sceneRecord={id:'a',environment:{mode:'sky',rotation:0}};
  await ctx.restoreEnvironment();
  assert.equal(ctx.$('environmentMode').value,'sky');
  assert.equal(ctx.$('environmentMode').disabled,false);
  const texture=ctx.scene.background;
  assert.equal(texture.mapping,2);
  assert.equal(texture.colorSpace,'srgb');
  ctx.sceneRecord={id:'b'};
  await ctx.restoreEnvironment();
  assert.equal(ctx.scene.background.value,0xa6b1bc);
  assert.equal(texture.disposed,true);
  assert.equal(ctx.$('environmentMode').value,'gray');
});
test('selecting a background saves only the loaded scene', async () => {
  const {ctx,saved}=fixture();
  ctx.sceneRecord={id:'a'};
  await ctx.restoreEnvironment();
  ctx.$('environmentMode').value='sky';
  await ctx.$('environmentMode').onchange();
  assert.deepEqual(saved.at(-1),{id:'a',environment:{mode:'sky',rotation:0}});
  const sky=ctx.scene.background;
  ctx.$('environmentMode').value='gray';
  await ctx.$('environmentMode').onchange();
  assert.equal(sky.disposed,true);
  assert.deepEqual(saved.at(-1).environment,{mode:'gray',rotation:0});
});
test('local panorama is mapped, rotated, reused, saved and removed', async(t)=>{
  const {ctx,rendered,saved}=fixture();
  const oldImage=globalThis.Image;
  globalThis.Image=class{
    naturalWidth=2048;naturalHeight=1024;
    set src(value){this.url=value;queueMicrotask(()=>this.onload());}
  };
  t.after(()=>{if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;});
  ctx.sceneRecord={id:'a',environment:{mode:'panorama',rotation:90,panorama:pano}};
  await ctx.restoreEnvironment();
  const texture=ctx.scene.background;
  assert.equal(texture.image.url,pano);
  assert.deepEqual(rendered.at(-1),[0,Math.PI/2,0]);
  ctx.$('environmentRotation').value='180';
  ctx.$('environmentRotation').oninput();
  assert.deepEqual(rendered.at(-1),[0,Math.PI,0]);
  await ctx.$('environmentRotation').onchange();
  assert.equal(ctx.scene.background,texture);
  assert.equal(saved.at(-1).environment.rotation,180);
  await ctx.$('environmentRemove').onclick();
  assert.equal(texture.disposed,true);
  assert.deepEqual(saved.at(-1).environment,{mode:'gray',rotation:0});
});
test('broken panorama falls back to gray rather than blocking world loading', async(t)=>{
  const {ctx}=fixture();
  const oldImage=globalThis.Image;
  globalThis.Image=class{set src(value){queueMicrotask(()=>this.onerror());}};
  t.after(()=>{if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;});
  ctx.sceneRecord={id:'a',environment:{mode:'panorama',rotation:0,panorama:pano}};
  await ctx.restoreEnvironment();
  assert.equal(ctx.scene.background.value,0xa6b1bc);
  assert.match(ctx.$('environmentNote').textContent,/kunde inte läsas/);
});
test('image picker creates a bounded self-contained panorama and rejects wrong aspect', async(t)=>{
  const {ctx,saved}=fixture();
  const oldImage=globalThis.Image, oldDocument=globalThis.document;
  let inputW=8192, inputH=4096, drawn, revoked;
  globalThis.Image=class{
    set src(value){
      this.naturalWidth=value===pano?4096:inputW;
      this.naturalHeight=value===pano?2048:inputH;
      queueMicrotask(()=>this.onload());
    }
  };
  globalThis.document={createElement(){
    return {getContext(){return {fillRect(){},drawImage(...v){drawn=v;}};}, toDataURL(){return pano;}};
  }};
  t.mock.method(URL,'createObjectURL',()=> 'blob:local-picture');
  t.mock.method(URL,'revokeObjectURL',(url)=>{revoked=url;});
  t.after(()=>{
    if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
  });
  ctx.sceneRecord={id:'a'};
  await ctx.restoreEnvironment();
  const input=ctx.$('environmentFile');
  input.files=[{type:'image/png',size:2048}];
  await input.onchange();
  assert.equal(input.value,'');
  assert.deepEqual(drawn.slice(1),[0,0,4096,2048]);
  assert.equal(revoked,'blob:local-picture');
  assert.deepEqual(saved.at(-1).environment,{mode:'panorama',rotation:0,panorama:pano});
  inputW=1920;inputH=1080;
  await assert.rejects(input.onchange(),/2:1/);
  assert.equal(ctx.sceneRecord.environment.panorama,pano);
  assert.equal(saved.length,1);
});

test('night panorama is deterministic, seamless, dark and contains no baked-in stars', () => {
  const w=1024,h=512,p=nightPixels(w,h);
  assert.equal(p.byteLength,2*1024*1024);
  assert.deepEqual(p,nightPixels(w,h));
  const pixel=(x,y)=>[...p.slice((x+y*w)*4,(x+y*w)*4+4)];
  for(let y=0;y<h;y++)assert.deepEqual(pixel(0,y),pixel(w-1,y));
  for(let x=0;x<w;x++){
    assert.deepEqual(pixel(x,0),pixel(0,0));
    assert.deepEqual(pixel(x,h-1),pixel(0,h-1));
  }
  let stars=0;
  for(let i=0;i<w*200*4;i+=4) if(p[i+2]>130)stars++;
  assert.equal(stars,0);
  assert.ok(pixel(0,0)[2]<40);
});
test('night mode persists, restores, and disposes summer and night textures on switch', async()=>{
  const {ctx,saved}=fixture();
  ctx.sceneRecord={id:'a',environment:{mode:'sky',rotation:0}};
  await ctx.restoreEnvironment();
  const summer=ctx.scene.background;
  ctx.$('environmentMode').value='night';
  await ctx.$('environmentMode').onchange();
  const night=ctx.scene.background;
  assert.notEqual(summer,night);
  assert.equal(summer.disposed,true);
  assert.equal(night.mapping,2);
  assert.deepEqual(saved.at(-1).environment,{mode:'night',rotation:0});
  ctx.sceneRecord={id:'b'};
  await ctx.restoreEnvironment();
  assert.equal(night.disposed,true);
  ctx.sceneRecord=structuredClone(saved.at(-1));
  await ctx.restoreEnvironment();
  assert.equal(ctx.$('environmentMode').value,'night');
  assert.equal(ctx.scene.background.mapping,2);
});

test('daylight landscapes have seamless silhouettes, identical sky and uniform poles', () => {
  const w=256,h=128, sky=skyPixels(w,h);
  const med=landscapePixels('mediterranean',w,h), sweden=landscapePixels('swedish',w,h);
  assert.notDeepEqual(med,sweden);
  for(const p of [med,sweden]){
    assert.equal(p.byteLength,w*h*4);
    assert.deepEqual(p.slice(0,w*20*4),sky.slice(0,w*20*4));
    const pixel=(x,y)=>[...p.slice((x+y*w)*4,(x+y*w)*4+4)];
    for(let y=0;y<h;y++)assert.deepEqual(pixel(0,y),pixel(w-1,y));
    for(let x=0;x<w;x++){
      assert.deepEqual(pixel(x,0),pixel(0,0));
      assert.deepEqual(pixel(x,h-1),pixel(0,h-1));
    }
    const mid=Math.floor(h/2)*w*4;
    assert.notDeepEqual(p.slice(mid,mid+w*4),sky.slice(mid,mid+w*4));
  }
  assert.deepEqual(med,landscapePixels('mediterranean',w,h));
});
test('both daylight landscape presets persist and rotate without recreating the texture', async()=>{
  const {ctx,saved,rendered}=fixture();
  ctx.sceneRecord={id:'a'};
  await ctx.restoreEnvironment();
  for(const mode of ['mediterranean','swedish']){
    const old=ctx.scene.background;
    ctx.$('environmentMode').value=mode;
    await ctx.$('environmentMode').onchange();
    const texture=ctx.scene.background;
    assert.equal(texture.mapping,2);
    assert.equal(ctx.$('environmentRotateRow').hidden,false);
    ctx.$('environmentRotation').value='90';
    await ctx.$('environmentRotation').onchange();
    assert.equal(ctx.scene.background,texture);
    assert.deepEqual(rendered.at(-1),[0,Math.PI/2,0]);
    assert.deepEqual(saved.at(-1).environment,{mode,rotation:90});
    if(old.dispose)assert.equal(old.disposed,true);
  }
  const savedScene=structuredClone(saved.at(-1));
  ctx.sceneRecord={id:'b'};
  await ctx.restoreEnvironment();
  assert.equal(ctx.$('environmentRotateRow').hidden,true);
  ctx.sceneRecord=savedScene;
  await ctx.restoreEnvironment();
  assert.equal(ctx.$('environmentMode').value,'swedish');
  assert.deepEqual(rendered.at(-1),[0,Math.PI/2,0]);
});

test('star field has bounded screen sizes, valid celestial directions and low memory usage', ()=>{
  const field=starField();
  assert.deepEqual(field,starField());
  assert.equal(field.positions.length,680*3);
  const bytes=Object.values(field).reduce((n,a)=>n+a.byteLength,0);
  assert.ok(bytes<24*1024);
  for(let i=0;i<680;i++){
    const [x,y,z]=field.positions.slice(i*3,i*3+3);
    assert.ok(Math.abs(Math.hypot(x,y,z)-1)<1e-6);
    assert.ok(y>.08&&y<=1);
    assert.ok(field.sizes[i]>=1.25&&field.sizes[i]<=2.2);
    assert.ok(field.brightness[i]>=.31&&field.brightness[i]<=.97);
  }
});
test('night adds one non-interactive star layer and disposes it on leaving night', async()=>{
  const {ctx,children}=fixture();
  ctx.sceneRecord={id:'a',environment:{mode:'night',rotation:0}};
  await ctx.restoreEnvironment();
  assert.equal(children.size,1);
  const stars=[...children][0];
  assert.equal(stars.frustumCulled,false);
  assert.equal(stars.material.depthWrite,false);
  assert.equal(stars.material.depthTest,true);
  assert.equal(stars.material.transparent,true);
  assert.match(stars.material.vertexShader,/gl_Position.z = gl_Position.w/);
  assert.match(stars.material.vertexShader,/min\(3.5,/);
  stars.onBeforeRender({getPixelRatio:()=>3});
  assert.equal(stars.material.uniforms.pixelRatio.value,2);
  assert.doesNotThrow(()=>stars.raycast());
  await ctx.restoreEnvironment();
  assert.equal(children.size,1);
  assert.equal([...children][0],stars);
  ctx.$('environmentMode').value='sky';
  await ctx.$('environmentMode').onchange();
  assert.equal(children.size,0);
  assert.equal(stars.geometry.disposed,true);
  assert.equal(stars.material.disposed,true);
});
