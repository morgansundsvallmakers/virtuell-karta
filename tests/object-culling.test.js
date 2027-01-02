import test from 'node:test';
import assert from 'node:assert/strict';
import { rectangleCoversBox, rectangleFromPair } from '../js/object-culling.js';
const r={"axis":2,"u":0,"v":1,"plane":0,"lo":[-2,-2],"hi":[2,2],"facing":1};
test('fully hidden box, visible edge, crossing plane, wrong side',()=>{
 assert.equal(rectangleCoversBox(r,[0,0,3],[-.5,-.5,-3],[.5,.5,-2]),true);
 assert.equal(rectangleCoversBox(r,[0,0,3],[3,-.5,-1],[5,.5,-.5]),false);
 assert.equal(rectangleCoversBox(r,[0,0,3],[-.5,-.5,-1],[.5,.5,1]),false);
 assert.equal(rectangleCoversBox(r,[0,0,-3],[-.5,-.5,2],[.5,.5,3]),false);
});
test('only complementary triangles make an occluder',()=>{
 assert.ok(rectangleFromPair({...r,mask:7},{...r,mask:14}));
 assert.equal(rectangleFromPair({...r,mask:7},{...r,mask:11}),null);
});

test('near-plane clipped wall must not hide objects',()=>{
 assert.equal(rectangleCoversBox(r,[0,0,.01],[-.5,-.5,-3],[.5,.5,-2],[0,0,-1],.05),false);
});
