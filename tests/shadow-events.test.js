import test from 'node:test';
import assert from 'node:assert/strict';
import { init as initDoors } from '../js/doors.js';
import { init as initObjects } from '../js/objects.js';

test('doors invalidate shadows only on successful angle changes, not while static or blocked', t=>{
  const original=globalThis.addEventListener;
  globalThis.addEventListener=()=>{};
  t.after(()=>{if(original===undefined)delete globalThis.addEventListener;else globalThis.addEventListener=original;});
  let invalidations=0, blocked=false;
  class Quaternion {setFromAxisAngle(){return this;}}
  class Octree {fromGraphNode(){return this;} capsuleIntersect(){return blocked?{depth:1}:null;}}
  const ctx={THREE:{Raycaster:class{},Vector3:class{},Quaternion},Octree,
    doors:[],player:{},$(){return {};},status(){},invalidateShadows(){invalidations++;}};
  initDoors(ctx);
  const base={};
  const quaternion={copy(){return this;},multiply(){return this;}};
  const node={quaternion,updateWorldMatrix(){}};
  const door={node,base,angle:0,target:1,open:1,closed:0};
  ctx.doors=[door];
  ctx.animateDoors(.05);
  assert.equal(invalidations,1);
  const angle=door.angle;
  blocked=true;
  ctx.animateDoors(.05);
  assert.equal(door.angle,angle);
  assert.equal(invalidations,1);
  blocked=false;
  ctx.animateDoors(1);
  assert.equal(door.angle,1);
  assert.equal(invalidations,2);
  ctx.animateDoors(.05);
  assert.equal(invalidations,2);
});
test('placed object additions/updates and removals invalidate the cache; missing removal does not', async()=>{
  let invalidations=0,marked=0;
  class Group{add(node){node.parent=this;}}
  class Octree{fromGraphNode(){return this;}}
  const node={position:{fromArray(){}},rotation:{},updateWorldMatrix(){}};
  const ctx={THREE:{Group},Octree,scene:{add(){}},placed:new Map(),cancelObject(){},
    async acquireModel(){return node;},releaseModel(){},applyVariant(){},
    invalidateShadows(){invalidations++;},markShadowRoot(){marked++;this.invalidateShadows();}};
  initObjects(ctx);
  const item=await ctx.makeInstance({id:'a',modelId:'m',position:[1,0,1],rotation:0});
  assert.equal(marked,1);
  assert.equal(invalidations,1);
  ctx.refreshObject(item);
  assert.equal(invalidations,2);
  ctx.removeInstance('missing');
  assert.equal(invalidations,2);
  ctx.removeInstance('a');
  assert.equal(invalidations,3);
});

test('roof visibility invalidates only when the view changes the roof visibility', async()=>{
  const {init}=await import('../js/player.js');
  const buttons=new Map();
  let invalidations=0;
  const ctx={THREE:{Vector3:class{}},Capsule:class{},camera:{fov:70,updateProjectionMatrix(){}},
    orbit:{},mode:'walk',roofs:[{visible:true},{visible:true}],
    $(id){if(!buttons.has(id))buttons.set(id,{style:{},setAttribute(){}});return buttons.get(id);},
    invalidateShadows(){invalidations++;}};
  init(ctx);
  ctx.setMode('walk');
  assert.equal(invalidations,0);
  ctx.setMode('overview');
  assert.equal(invalidations,1);
  assert.ok(ctx.roofs.every(o=>!o.visible));
  ctx.setMode('overview');
  assert.equal(invalidations,1);
  ctx.setMode('walk');
  assert.equal(invalidations,2);
  assert.ok(ctx.roofs.every(o=>o.visible));
});
test('picking up an existing item invalidates its old shadow and cancel restores it',async()=>{
  const {initHeldObject}=await import('../js/held-object.js');
  let invalidations=0,refreshes=0;
  class MeshBasicMaterial {clone(){return new MeshBasicMaterial();}dispose(){}}
  class Box3 {setFromObject(){return this;}getSize(){return {x:1,y:1,z:1};}}
  const wrap=()=>({traverse(){},scale:{setScalar(){}},position:{set(){}},rotation:{},userData:{}});
  const ctx={THREE:{MeshBasicMaterial,Box3,Vector3:class{}},world:{},sceneRecord:{},mode:'walk',
    camera:{add(){}},scene:{add(){}},models:new Map(),building:true,
    acquireModel:async()=>wrap(),releaseModel(){},placementType(){return 'floor';},
    applyVariant(){},$(id){return {classList:{contains(){return true;}}};},
    invalidateShadows(){invalidations++;},refreshObject(){refreshes++;this.invalidateShadows();}};
  const {hold,cancelObject}=initHeldObject(ctx,{info(){}});
  const original={node:{visible:true},oct:{}};
  await hold('a',original);
  assert.equal(original.node.visible,false);
  assert.equal(invalidations,1);
  cancelObject();
  assert.equal(original.node.visible,true);
  assert.equal(refreshes,1);
  assert.equal(invalidations,2);
  await hold('b');
  assert.equal(invalidations,2);
  cancelObject();
  assert.equal(invalidations,2);
});
