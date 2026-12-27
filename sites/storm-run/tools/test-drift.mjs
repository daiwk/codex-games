import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next) {
  return next(specifier==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:specifier,context);
}});
const {driftStep}=await import('../drift.js');
const {beginFinale,stepFinale,pose}=await import('../finale.js');
for(const pursuit of [false,true]){
  const g={pursuit,side:3,steer:1,charge:.1,speed:44,driftMetres:0,burst:0};
  function hold(t,...keys){const input=new Set(keys);for(let i=0;i<t;i++)driftStep(g,input,1/120);}
  hold(50,'drift');assert.equal(g.driftMetres,0);
  hold(60,'right','drift');assert(g.drifting&&g.driftSide>.8);
  hold(10,'left','drift');assert(g.side<3);
  hold(1);assert(g.driftKick&&g.speed>44&&g.charge>.1&&g.driftScore);
  assert.equal(g.burst>0,pursuit);
  hold(60,'right','drift');hold(1);assert.equal(g.driftChain,2);
  const before=g.driftScore;
  hold(60,'right','drift');g.hurt=.65;hold(1);assert.equal(g.driftScore,before);assert(!g.drifting);
}
for(const [wrecked,rank,kind] of [[true,2,'wreck'],[false,3,'podium'],[false,10,'finish']]){
  const g={s:5400,x:0,elapsed:90,speed:50,time:90,opponents:[],wrecked,rank,hurt:0};
  beginFinale(g);assert.equal(g.finale.kind,kind);
  stepFinale(g,1);assert(pose(g).s>g.s);assert.equal(g.s,5400);assert.equal(g.mode,'replay');
  stepFinale(g,3.3);assert.equal(g.mode,'finish');assert.equal(g.elapsed,90);
}
console.log('PASS drift, countersteer, combo, interruption, finish and wreck');
