// Run with Node 22.15+. Use the same mesh loader, combat and VFX as the game.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){
  return next(name==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:name,ctx);
}});
const {Scene,PerspectiveCamera}=await import('three');
const {GLTFLoader}=await import('../vendor/GLTFLoader.js');
const {fleet}=await import('../fleet.js');
const {grid,drive}=await import('../race.js');
const {track}=await import('../track.js');
const {createShotEffects}=await import('../shot-effects.js');
const {roadModel}=await import('../bodywork.js');
const scene=new Scene(),camera=new PerspectiveCamera(),effects=createShotEffects(scene,track);
const tracers=scene.getObjectByName('Tracer glow');
const silhouettes=new Set(),patterns=new Set();
assert.equal(fleet.length,10);
for(const key of ['id','model','weapon','beam'])assert.equal(new Set(fleet.map(c=>c[key])).size,10);
for(const [i,spec] of fleet.entries()){
  const bytes=await readFile(new URL('../assets/'+spec.model+'.glb',import.meta.url));
  const {scene:root}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  for(const wheel of ['FL','FR','RL','RR'])assert.ok(root.getObjectByName('Wheel_'+wheel));
  const distant=roadModel(root);
  const pos=distant.geometry.attributes.position;
  assert.ok(pos.count>1000&&pos.array.every(Number.isFinite));
  silhouettes.add(JSON.stringify(pos.array));
  const g=grid(0,i,1,false,508);
  assert.equal(new Set([i,...g.opponents.map(o=>o.car)]).size,10);
  g.mode='race';
  const input=new Set(['gas','fire']);
  const step=()=>drive(g,input,1/120,()=>{});
  for(let n=0;n<10;n++)step();
  assert.equal(g.shots[0].owner,i);
  assert.equal(g.ammo,4);
  effects(g,camera);
  const {instanceCount,attributes}=tracers.geometry;
  assert.ok(instanceCount>8);
  // Distinguish actual geometry & trajectory even if the colors are stripped.
  const pattern=[];
  for(let j=0;j<instanceCount;j++)for(const name of ['head','tail']){
    const a=attributes[name];
    pattern.push(a.getX(j),a.getY(j),a.getZ(j));
  }
  assert.ok(pattern.every(Number.isFinite));
  patterns.add(JSON.stringify(pattern));
  for(let n=0;n<13;n++)step();
  const target=g.opponents.find(o=>o.taken);
  assert.equal(target.impactOwner,i);
  assert.equal(target.hp,97);assert.equal(g.hits,1);
  effects(g,camera);
  effects(grid(0,i),camera);
  assert.equal(tracers.visible,false);
}
assert.equal(silhouettes.size,10);assert.equal(patterns.size,10);
console.log('PASS ten different meshes, wheels, low-detail models, shots, geometry, impacts and cleanup');
