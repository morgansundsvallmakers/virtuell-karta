import test from 'node:test';
import assert from 'node:assert/strict';
import { init, normalizeLight, instanceLightState, embeddedLight, editLightGroup } from '../js/local-lights.js';
import { objectAction, objectActionTarget, activateObject } from '../js/object-actions.js';
import { init as initObjects } from '../js/objects.js';

function node(){
  return {
    children:[], userData:{}, visible:true,
    position:{fromArray(v){this.value=[...v];}},rotation:{},
    add(o){this.children.push(o);o.parent=this;},
    remove(o){this.children=this.children.filter(x=>x!==o);o.parent=null;},
    updateWorldMatrix(){}
  };
}
class PointLight {
  constructor(){this.position={fromArray(v){this.value=[...v];}};this.color={set(v){this.value=v;}};}
  dispose(){this.disposed=true;}
}
class SpotLight extends PointLight {constructor(){super();this.target=node();}}
const point=normalizeLight({type:'point',defaultOn:true});
const spot=normalizeLight({type:'spot',position:[1,2,3],direction:[0,-2,0],angle:60});
function fixture(){
  const ctx={THREE:{PointLight,SpotLight,Group:class {constructor(){return node();}}},
    Octree:class {fromGraphNode(){return this;}},
    scene:node(),models:new Map([['plain',{}],['lamp',{light:point}],['spot',{light:spot}]]),
    placed:new Map(),saved:[],statuses:[],
    async guard(fn){await fn();},async persist(){ctx.saved.push([...ctx.placed.values()].map(({id,lightOn})=>({id,lightOn})));},
    status(s){ctx.statuses.push(s);},async acquireModel(){return node();},
    releaseModel(o){o.parent?.remove(o);},applyVariant(){},cancelObject(){},
    toggleVariant(item){item.variant=(item.variant||0)+1;}
  };
  initObjects(ctx);
  init(ctx);
  return ctx;
}
test('legacy models stay non-lighting; imported light metadata is bounded',()=>{
  assert.equal(normalizeLight(undefined),null);
  assert.equal(normalizeLight({type:'bogus'}),null);
  assert.equal(instanceLightState({},true),undefined);
  assert.deepEqual(normalizeLight({type:'point',color:'url(bad)',intensity:Infinity,range:100,
    position:[1,2,999],direction:[0,0,0],angle:200,penumbra:-5,defaultOn:1}),{
      type:'point',color:'#fff1d2',intensity:30,range:50,
      position:[1,2,100],direction:[0,-1,0],angle:85,penumbra:0,defaultOn:false
    });
  assert.equal(instanceLightState({light:point},false),false);
  assert.equal(instanceLightState({light:point},undefined),true);
  assert.deepEqual(normalizeLight(point),point);
});
test('instance lifecycle: metadata shared, lightOn independent, no resources for ordinary objects',async()=>{
  const ctx=fixture();
  const a=await ctx.makeInstance({id:'a',modelId:'lamp',position:[0,0,0],rotation:0});
  const b=await ctx.makeInstance({id:'b',modelId:'lamp',position:[1,0,0],rotation:0,lightOn:false});
  const plain=await ctx.makeInstance({id:'c',modelId:'plain',position:[2,0,0],rotation:0});
  assert.equal(plain.lightOn,undefined);
  assert.equal(plain.node.children.length,0);
  assert.equal(a.lightOn,true);
  assert.equal(b.lightOn,false);
  const aLight=a.node.children[0];
  assert.ok(aLight instanceof PointLight);
  assert.equal(aLight.castShadow,false);
  assert.equal(aLight.decay,2);
  assert.equal(aLight.distance,8);
  assert.equal(b.node.children.length,0);
  await ctx.toggleLocalLight(b);
  assert.equal(b.lightOn,true);
  assert.notEqual(aLight,b.node.children[0]);
  assert.equal(a.node.children[0],aLight);
  await ctx.toggleLocalLight(a);
  assert.equal(aLight.disposed,true);
  assert.equal(a.lightOn,false);
  assert.equal(b.lightOn,true);
  assert.deepEqual(ctx.saved.at(-1),[{id:'a',lightOn:false},{id:'b',lightOn:true},{id:'c',lightOn:undefined}]);
  const bLight=b.node.children[0];
  ctx.removeInstance('b');
  assert.equal(bLight.disposed,true);
  assert.equal(b.node.children.length,0);
});
test('spot target follows local placement, refresh reuses light, model edits update or remove runtime lights',async()=>{
  const ctx=fixture();
  const a=await ctx.makeInstance({id:'a',modelId:'spot',position:[9,0,1],rotation:Math.PI/2,lightOn:true});
  const [light,target]=a.node.children;
  assert.ok(light instanceof SpotLight);
  assert.deepEqual(light.position.value,[1,2,3]);
  assert.deepEqual(target.position.value,[1,1,3]);
  assert.equal(target.parent,a.node);
  assert.equal(light.angle,Math.PI/3);
  assert.equal(light.castShadow,false);
  a.position=[4,5,6];
  ctx.refreshObject(a);
  assert.deepEqual(a.node.position.value,[4,5,6]);
  assert.equal(a.node.children[0],light);
  ctx.models.get('spot').light={...spot,intensity:50};
  ctx.syncLocalLightsForModel('spot');
  assert.equal(light.intensity,50);
  ctx.models.get('spot').light=point;
  ctx.syncLocalLightsForModel('spot');
  assert.equal(light.disposed,true);
  assert.equal(a.node.children.length,1);
  assert.ok(a.node.children[0] instanceof PointLight);
  ctx.models.get('spot').light=null;
  ctx.syncLocalLightsForModel('spot');
  assert.equal(a.node.children.length,0);
  assert.equal(a.lightOn,undefined);
});
test('failure to save light state restores the prior state',async()=>{
  const ctx=fixture();
  const a=await ctx.makeInstance({id:'a',modelId:'lamp',position:[0,0,0],rotation:0,lightOn:false});
  ctx.persist=async()=>{throw Error('Storage failed');};
  await assert.rejects(ctx.toggleLocalLight(a),/Storage failed/);
  assert.equal(a.lightOn,false);
  assert.equal(a.node.children.length,0);
});
test('E selects lamp or variant, otherwise leaves ordinary objects to existing interaction',async()=>{
  const ctx=fixture();
  const lamp=await ctx.makeInstance({id:'a',modelId:'lamp',position:[0,0,0],rotation:0});
  const plain=await ctx.makeInstance({id:'b',modelId:'plain',position:[0,0,0],rotation:0});
  const hitItem=item=>({object:{parent:item.node}});
  assert.equal(objectActionTarget(ctx,hitItem(plain)),null);
  plain.node.userData.variantNames=['blind'];
  const variant=objectActionTarget(ctx,hitItem(plain));
  assert.equal(variant.action,'variant');
  activateObject(ctx,variant);
  assert.equal(plain.variant,1);
  lamp.node.userData.variantNames=['other material'];
  assert.equal(objectAction(ctx,lamp),'light');
  const target=objectActionTarget(ctx,hitItem(lamp));
  assert.equal(target.item,lamp);
  await activateObject(ctx,target);
  assert.equal(lamp.lightOn,false);
  assert.equal(lamp.variant,undefined);
  assert.equal(objectActionTarget(ctx,{object:{parent:null}}),null);
});
test('the existing E entry point dispatches a placed lamp or a material variant',async(t)=>{
  const {init:doors}=await import('../js/doors.js');
  const ctx=fixture(),lamp=await ctx.makeInstance({id:'a',modelId:'lamp',position:[0,0,0],rotation:0});
  const plain=await ctx.makeInstance({id:'b',modelId:'plain',position:[0,0,0],rotation:0});
  plain.node.userData.variantNames=['alternate'];
  let hit={object:{parent:lamp.node,visible:true},distance:1};
  ctx.THREE.Raycaster=class{set(){} intersectObjects(){return [hit];}};
  ctx.THREE.Vector3=class{};
  ctx.world={updateMatrixWorld(){}};
  ctx.camera={updateWorldMatrix(){},getWorldPosition(){},getWorldDirection(){}};
  ctx.mode='walk';
  ctx.doors=[];
  const button={};
  ctx.$=()=>button;
  const previous=globalThis.addEventListener;
  globalThis.addEventListener=()=>{};
  t.after(()=>{if(previous===undefined)delete globalThis.addEventListener;else globalThis.addEventListener=previous;});
  doors(ctx);
  assert.equal(ctx.useTarget().action,'light');
  button.onclick();
  await Promise.resolve();
  assert.equal(lamp.lightOn,false);
  hit={object:{parent:plain.node,visible:true},distance:1};
  assert.equal(ctx.useTarget().action,'variant');
  button.onclick();
  assert.equal(plain.variant,1);
});
test('emissive bulb material belongs to the lit instance and is restored and disposed when off',async()=>{
  const ctx=fixture();
  const original={emissive:{set(){}},clone(){return {emissive:{set(v){this.value=v;}},dispose(){this.disposed=true;}};}};
  ctx.acquireModel=async()=>{
    const root=node(),mesh={isMesh:true,name:'lamp_bulb',material:original};
    root.mesh=mesh;root.traverse=fn=>fn(mesh);
    return root;
  };
  const a=await ctx.makeInstance({id:'a',modelId:'lamp',position:[0,0,0],rotation:0});
  const b=await ctx.makeInstance({id:'b',modelId:'lamp',position:[0,0,0],rotation:0,lightOn:false});
  assert.notEqual(a.node.mesh.material,original);
  assert.equal(b.node.mesh.material,original);
  const lit=a.node.mesh.material;
  assert.equal(lit.emissive.value,point.color);
  await ctx.toggleLocalLight(a);
  assert.equal(a.node.mesh.material,original);
  assert.equal(lit.disposed,true);
});

test('group switches all lights together and persists independent state', async()=>{
  const ctx=fixture();
  const group=normalizeLight({type:'group',defaultOn:true,sources:[point,spot,point,point],emitterIntensity:3});
  assert.equal(group.sources.length,4);
  assert.deepEqual(normalizeLight(group),group);
  ctx.models.set('tree',{light:group});
  const a=await ctx.makeInstance({id:'tree',modelId:'tree',position:[0,0,0],rotation:0});
  assert.equal(a.node.children.filter(x=>x instanceof PointLight).length,4);
  const lights=a.node.children.filter(x=>x instanceof PointLight);
  assert.ok(lights.every(x=>!x.castShadow));
  await ctx.toggleLocalLight(a);
  assert.equal(a.node.children.length,0);
  assert.ok(lights.every(x=>x.disposed));
  await ctx.toggleLocalLight(a);
  assert.equal(a.node.children.filter(x=>x instanceof PointLight).length,4);
});

test('group controls preserve positions and untouched individual values',()=>{
  const group=normalizeLight({type:'group',sources:[{type:'point',intensity:2,range:1.45,position:[0,.56,0]},{type:'spot',intensity:4,range:2,position:[0,1.72,0]}]});
  const unchanged=editLightGroup(group,{color:group.sources[0].color,intensity:2,range:1.45,defaultOn:false});
  assert.deepEqual(unchanged,group);
  const changed=editLightGroup(group,{color:'#ffcc88',intensity:3,range:1.45,defaultOn:true});
  assert.deepEqual(changed.sources.map(s=>s.intensity),[3,3]);
  assert.deepEqual(changed.sources.map(s=>s.range),[1.45,2]);
  assert.deepEqual(changed.sources.map(s=>s.position),group.sources.map(s=>s.position));
  assert.equal(changed.emitterColor,'#ffcc88');
  assert.equal(changed.defaultOn,true);
  const json=new TextEncoder().encode(JSON.stringify({extras:{virtualLight:group}}));
  const data=new ArrayBuffer(20+json.length),v=new DataView(data);
  v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,data.byteLength,true);
  v.setUint32(12,json.length,true);v.setUint32(16,0x4e4f534a,true);
  new Uint8Array(data,20).set(json);
  assert.deepEqual(embeddedLight(data),group);
  assert.equal(embeddedLight(new ArrayBuffer(4)),null);
});
