// player subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx){
const radius=.19,eye=1.7,player=new ctx.Capsule(new ctx.THREE.Vector3(0,radius,0),new ctx.THREE.Vector3(0,eye-radius,0),radius);
ctx.jumpQueued=false;const keys=new Set();function setMode(m){ctx.mode=m;ctx.orbit.enabled=m==='overview';ctx.$('pad').style.display=m==='walk'?'grid':'none';ctx.$('actions').style.display=m==='walk'?'flex':'none';keys.clear();ctx.jumpQueued=false;for(const o of ctx.roofs)o.visible=m==='walk';}
function reset(){if(!ctx.world)return;ctx.vy=0;ctx.grounded=false;ctx.jumpQueued=false;ctx.yaw=0;ctx.pitch=0;player.start.copy(ctx.spawn).add(new ctx.THREE.Vector3(0,radius-eye,0));player.end.copy(ctx.spawn).add(new ctx.THREE.Vector3(0,-radius,0));ctx.camera.position.copy(ctx.spawn);ctx.camera.rotation.set(0,0,0,'YXZ');}
function walk(){if(!ctx.world)return;setMode('walk');reset();}
function overview(){if(!ctx.world)return;ctx.cancelObject();document.exitPointerLock?.();setMode('overview');const c=ctx.bounds.getCenter(new ctx.THREE.Vector3()),d=Math.max(3,ctx.bounds.getSize(new ctx.THREE.Vector3()).length());ctx.camera.position.copy(c).add(new ctx.THREE.Vector3(d*.4,d*.8,d*.5));ctx.orbit.target.copy(c);ctx.orbit.update();}
ctx.$('walk').onclick=walk;ctx.$('overview').onclick=overview;ctx.$('reset').onclick=()=>ctx.mode==='walk'?reset():overview();

// Keep the narrow player capsule for existing doorways. Explicit step-up
// rather than increasing radius (which would block narrow openings).
const STEP_HEIGHT=.30, WALK_SPEED=2.2, RUN_SPEED=4.8, GRAVITY=12, JUMP_SPEED=3.6;
const up=new ctx.THREE.Vector3(0,1,0);

function step(dt){
 const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
 const s=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 const n=Math.hypot(f,s)||1, speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?RUN_SPEED:WALK_SPEED;
 const horizontal=new ctx.THREE.Vector3((s*Math.cos(ctx.yaw)-f*Math.sin(ctx.yaw))*speed*dt/n,0,(-s*Math.sin(ctx.yaw)-f*Math.cos(ctx.yaw))*speed*dt/n);
 const wasGrounded=ctx.grounded;
 if(ctx.jumpQueued&&ctx.grounded){ctx.vy=JUMP_SPEED;ctx.grounded=false;}
 ctx.jumpQueued=false;
 const canStep=wasGrounded&&ctx.vy<=0;
 // Compare ordinary horizontal motion with a raised, swept step candidate.
 const before=player.clone();
 player.translate(horizontal);ctx.resolveCapsule(player);
 if(canStep&&horizontal.lengthSq()>1e-10){
   const progress=c=>c.start.clone().sub(before.start).dot(horizontal)/horizontal.lengthSq();
   if(progress(player)<.80){
     const trial=before.clone();let clear=true;
     for(let i=0;i<6;i++){trial.translate(up.clone().multiplyScalar(STEP_HEIGHT/6));if(ctx.collision(trial)){clear=false;break;}}
     if(clear){
       trial.translate(horizontal);
       ctx.resolveCapsule(trial);
       if(progress(trial)>.90){
         // Lower incrementally, allowing contact only with a walkable surface.
         let landed=false;
         for(let i=0;i<24;i++){trial.translate(up.clone().multiplyScalar(-.015));const hit=ctx.collision(trial);if(hit){const r=ctx.resolveCapsule(trial);landed=r.floor;break;}}
         const rise=trial.start.y-before.start.y;
         if(landed&&rise>=-.06&&rise<=STEP_HEIGHT+.01&&progress(trial)>progress(player)+.05){player.copy(trial);}
       }
     }
   }
 }
 ctx.vy=Math.max(-20,ctx.vy-GRAVITY*dt);
 player.translate(up.clone().multiplyScalar(ctx.vy*dt));const contact=ctx.resolveCapsule(player);ctx.grounded=contact.floor&&ctx.vy<=0;
 if(ctx.grounded||contact.ceiling&&ctx.vy>0)ctx.vy=0;
 ctx.camera.position.copy(player.end).addScaledVector(up,radius);
 if(ctx.camera.position.y<ctx.bounds.min.y-5)reset();
}

Object.assign(ctx,{radius,eye,player,keys,walk,overview,reset,step,setMode});
}
