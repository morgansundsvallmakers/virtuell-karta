import test from 'node:test';
import assert from 'node:assert/strict';
import { init, normalizeLighting, effectiveMode, shadowFrame, markShadowRoot } from '../js/lighting.js';

const defaults={mode:'classic',shadows:false,quality:1024,azimuth:55,elevation:42};
test('old scenes keep original lighting without shadows; settings are bounded',()=>{
  assert.deepEqual(normalizeLighting(),defaults);
  assert.deepEqual(normalizeLighting({mode:'oops',shadows:'true',quality:4096,azimuth:-10,elevation:0}),{...defaults,azimuth:350,elevation:15});
  assert.equal(effectiveMode('auto','night'),'night');
  assert.equal(effectiveMode('auto','swedish'),'day');
  assert.equal(effectiveMode('classic','night'),'classic');
});
test('directional shadow projection fits all eight corners, including offset worlds',()=>{
  const bounds={min:{x:-90,y:-2,z:23},max:{x:27,y:31,z:120}};
  const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
  for(const a of [0,55,90,135,180,270,359])for(const e of [15,42,75]){
    const f=shadowFrame(bounds,a,e);
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const offset=[x,y,z].map((n,i)=>n-f.center[i]);
      assert.ok(Math.abs(dot(offset,f.right))<=f.halfWidth);
      assert.ok(Math.abs(dot(offset,f.up))<=f.halfHeight);
      const depth=f.distance-dot(offset,f.direction);
      assert.ok(depth>=f.near&&depth<=f.far);
    }
    assert.ok(f.near>0);
    assert.ok(f.far>f.near);
  }
});
test('solid meshes cast/receive shadows; glass and preview do not cast',()=>{
  const mat={opacity:1};
  const meshes=[{isMesh:true,material:mat},{isMesh:true,material:{transparent:true,opacity:.2}},
    {isMesh:true,material:{transparent:true,alphaTest:.5,opacity:1}},
    {isMesh:true,material:{transmission:1,opacity:1}},
    {isMesh:true,material:{isMeshBasicMaterial:true,opacity:1}},{isPoints:true}];
  markShadowRoot({traverse(fn){meshes.forEach(fn);}});
  assert.deepEqual(meshes.map(m=>m.castShadow),[true,false,true,false,true,undefined]);
  assert.deepEqual(meshes.map(m=>m.receiveShadow),[true,false,true,false,false,undefined]);
});

function context(){
  const nodes=new Map(),saved=[];
  const vec=()=>({set(...v){this.value=v;}});
  const color=()=>({setHex(v){this.hex=v;}});
  const light=()=>({color:color(),intensity:0});
  const ambient=light(),hemi={...light(),groundColor:color()},fill=light();
  const camera={updateProjectionMatrix(){this.updates=(this.updates||0)+1;}};
  const sun={...light(),position:vec(),target:{position:vec()},castShadow:false,
    shadow:{camera,map:null,mapSize:vec()}};
  const ctx={THREE:{PCFSoftShadowMap:2},
    lights:{ambient,hemi,sun,fill},
    renderer:{shadowMap:{enabled:false},capabilities:{maxTextureSize:2048}},
    scene:{add(o){this.target=o;}},
    sceneRecord:null,world:null,bounds:null,
    $(id){if(!nodes.has(id))nodes.set(id,{value:id==='brightness'?'1.5':''});return nodes.get(id);},
    async guard(fn){await fn();},async persist(){saved.push(structuredClone(ctx.sceneRecord));}
  };
  init(ctx);
  return {ctx,ambient,hemi,sun,fill,saved,camera};
}
test('legacy brightness stays compatible; auto night/day and fixed modes change lights',async()=>{
  const {ctx,ambient,hemi,sun,fill}=context();
  assert.equal(ctx.$('lightingMode').disabled,true);
  assert.equal(ambient.intensity,1.5);
  assert.equal(hemi.intensity,1.5);
  assert.equal(sun.intensity,1);
  assert.equal(fill.intensity,3);
  ctx.$('brightness').value='2';
  ctx.$('brightness').oninput();
  assert.equal(ambient.intensity,2);
  assert.equal(sun.intensity,1);
  ctx.$('brightness').value='1.5';
  ctx.sceneRecord={id:'a',lighting:{mode:'auto'}};
  ctx.world={};
  ctx.restoreLighting();
  assert.equal(sun.intensity,3);
  ctx.setLightingBackground('night');
  assert.equal(sun.intensity,.38);
  assert.equal(ambient.intensity,.12);
  ctx.$('lightingMode').value='day';
  await ctx.$('lightingMode').onchange();
  assert.equal(sun.intensity,3);
  ctx.setLightingBackground('night');
  assert.equal(sun.intensity,3);
  ctx.sceneRecord={id:'b'};
  ctx.restoreLighting();
  assert.equal(sun.intensity,1);
});
test('shadow toggle, quality, rotation and scene restore manage resources and persistence',async()=>{
  const {ctx,sun,saved,camera}=context();
  ctx.world={};ctx.bounds={min:{x:0,y:0,z:0},max:{x:80,y:31,z:100}};
  ctx.sceneRecord={id:'a',lighting:{mode:'day'}};
  ctx.restoreLighting();
  ctx.$('lightingShadows').checked=true;
  await ctx.$('lightingShadows').onchange();
  assert.equal(ctx.renderer.shadowMap.enabled,true);
  assert.equal(sun.castShadow,true);
  assert.deepEqual(sun.shadow.mapSize.value,[1024,1024]);
  let disposed=0;
  sun.shadow.map={dispose(){disposed++;}};
  ctx.$('lightingQuality').value='2048';
  await ctx.$('lightingQuality').onchange();
  assert.equal(disposed,1);
  assert.equal(sun.shadow.map,null);
  assert.deepEqual(sun.shadow.mapSize.value,[2048,2048]);
  const start=[...sun.position.value];
  ctx.$('lightingAzimuth').value='180';
  ctx.$('lightingAzimuth').oninput();
  assert.notDeepEqual(sun.position.value,start);
  assert.equal(saved.at(-1).lighting.azimuth,55);
  await ctx.$('lightingAzimuth').onchange();
  assert.equal(saved.at(-1).lighting.azimuth,180);
  const a=structuredClone(saved.at(-1));
  sun.shadow.map={dispose(){disposed++;}};
  ctx.sceneRecord={id:'b'};
  ctx.restoreLighting();
  assert.equal(disposed,2);
  assert.equal(ctx.renderer.shadowMap.enabled,false);
  assert.equal(sun.castShadow,false);
  ctx.sceneRecord=a;
  ctx.restoreLighting();
  assert.equal(ctx.renderer.shadowMap.enabled,true);
  assert.equal(ctx.$('lightingMode').value,'day');
  assert.equal(ctx.$('lightingAzimuth').value,'180');
  assert.ok(camera.updates>1);
});
test('failed save restores previous lighting and shadow setting',async()=>{
  const {ctx,sun}=context();
  ctx.world={};ctx.sceneRecord={id:'a'};
  ctx.restoreLighting();
  ctx.persist=async()=>{throw Error('Storage failed');};
  ctx.$('lightingShadows').checked=true;
  await assert.rejects(ctx.$('lightingShadows').onchange(),/Storage failed/);
  assert.equal(sun.castShadow,false);
  assert.equal(ctx.renderer.shadowMap.enabled,false);
  assert.equal(ctx.sceneRecord.lighting,undefined);
});

test('cached shadow map renders once, coalesces changes and ignores camera movement and brightness', async()=>{
  const {ctx,sun}=context();
  let shadowPasses=0,frames=0;
  ctx.renderer.render=()=>{
    frames++;
    if(ctx.renderer.shadowMap.enabled && (ctx.renderer.shadowMap.autoUpdate || ctx.renderer.shadowMap.needsUpdate)){
      shadowPasses++;
      ctx.renderer.shadowMap.needsUpdate=false;
      sun.shadow.needsUpdate=false;
    }
  };
  ctx.world={};ctx.bounds={min:{x:0,y:0,z:0},max:{x:80,y:31,z:100}};
  ctx.sceneRecord={id:'a',lighting:{mode:'day',shadows:true}};
  ctx.restoreLighting();
  assert.equal(ctx.renderer.shadowMap.autoUpdate,false);
  assert.equal(ctx.renderer.shadowMap.needsUpdate,true);
  for(let i=0;i<120;i++){
    ctx.camera={position:{x:i}};
    ctx.renderFrame();
  }
  assert.equal(frames,120);
  assert.equal(shadowPasses,1);
  assert.equal(ctx.shadowMapUpdates,1);
  ctx.$('brightness').value='2';
  ctx.$('brightness').oninput();
  ctx.setLightingBackground('night');
  ctx.renderFrame();
  assert.equal(shadowPasses,1);
  for(let i=0;i<8;i++)ctx.invalidateShadows();
  ctx.renderFrame();
  ctx.renderFrame();
  assert.equal(shadowPasses,2);
  assert.equal(ctx.shadowMapUpdates,2);
  ctx.$('lightingAzimuth').value='110';
  ctx.$('lightingAzimuth').oninput();
  ctx.renderFrame();
  assert.equal(shadowPasses,3);
  await ctx.$('lightingAzimuth').onchange();
  ctx.renderFrame();
  assert.equal(shadowPasses,3);
  ctx.markShadowRoot({traverse(fn){fn({isMesh:true,material:{opacity:1}});}});
  ctx.renderFrame();
  assert.equal(shadowPasses,4);
  ctx.$('lightingQuality').value='2048';
  await ctx.$('lightingQuality').onchange();
  ctx.renderFrame();
  assert.equal(shadowPasses,5);
  ctx.$('lightingShadows').checked=false;
  await ctx.$('lightingShadows').onchange();
  ctx.invalidateShadows();
  ctx.renderFrame();
  assert.equal(shadowPasses,5);
  assert.equal(ctx.renderer.shadowMap.needsUpdate,false);
  ctx.$('lightingShadows').checked=true;
  await ctx.$('lightingShadows').onchange();
  ctx.renderFrame();
  assert.equal(shadowPasses,6);
  assert.equal(ctx.shadowMapUpdates,6);
});

test('door shadow passes are rate-limited, pending changes flush, and final poses update immediately', () => {
  const {ctx,sun}=context();
  let passes=0;
  ctx.renderer.render=()=>{
    if(ctx.renderer.shadowMap.enabled && ctx.renderer.shadowMap.needsUpdate){
      passes++;
      ctx.renderer.shadowMap.needsUpdate=false;
      sun.shadow.needsUpdate=false;
    }
  };
  ctx.world={};
  ctx.sceneRecord={id:'a',lighting:{shadows:true}};
  ctx.restoreLighting();
  ctx.renderFrame(0);
  for(let now=10; now<=250; now+=10){
    for(let substep=0;substep<8;substep++) ctx.invalidateDoorShadows();
    ctx.renderFrame(now);
  }
  assert.equal(passes,3); // initial, 100, 200
  ctx.invalidateDoorShadows(true);
  ctx.renderFrame(260);
  assert.equal(passes,4);
  ctx.renderFrame(275);
  assert.equal(passes,4);
  ctx.invalidateDoorShadows();
  ctx.renderFrame(280);
  assert.equal(passes,4);
  ctx.finishDoorShadows();
  ctx.renderFrame(290);
  assert.equal(passes,5);
  ctx.finishDoorShadows(); // No pending changes.
  ctx.renderFrame(300);
  assert.equal(passes,5);
  ctx.invalidateDoorShadows();
  ctx.renderFrame(310);
  assert.equal(passes,5);
  ctx.renderFrame(390); // Motion paused without a final event.
  assert.equal(passes,6);
  ctx.invalidateDoorShadows();
  ctx.invalidateShadows(); // Other changes still take effect immediately.
  ctx.renderFrame(400);
  assert.equal(passes,7);
  ctx.renderFrame(550);
  assert.equal(passes,7);
});
