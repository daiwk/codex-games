// Node 22.15+. Exercise every lane threat in both event types on all stages.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next) {
  return next(name==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:name,ctx);
}});
const {grid,drive}=await import('../race.js');
const {hazardsFor,stormStep,evadeStorm}=await import('../storm.js');
const dt=1/120;
let count=0;
assert.deepEqual(hazardsFor(4),[0,1,2,3].flatMap(hazardsFor));
for(const stage of [0,1,2,3,4])for(const pursuit of [true,false]){
  const zones=hazardsFor(stage);
  for(const [idx,h] of zones.entries()){
    const g=grid(stage,0,1,pursuit);
    g.mode='race';
    const [bot,safeBot]=g.opponents, field=[g,bot,safeBot];
    const safe=-Math.sign(h.x)*3.45;
    assert.ok(h.s>g.begin&&h.s<g.end);
    assert.ok(!idx||zones[idx-1].s+385<h.s);
    assert.ok(g.gates.every(gate=>Math.abs(gate.s-h.s)>190));
    assert.ok(g.pads.every(pad=>Math.abs(pad.s-h.s)>60));
    for(const c of field)Object.assign(c,{x:h.x,s:h.s-187,speed:64});
    stormStep(g,field,dt);
    assert.equal(g.hazard,null);
    g.s+=5;
    stormStep(g,field,dt);
    assert.equal(g.hazard.s,h.s);
    assert.equal(g.hazard.distance,182);
    assert.ok(g.hazard.threat);
    g.x=safe;
    stormStep(g,field,dt);
    assert.ok(!g.hazard.threat);
    bot.s=h.s-85;
    assert.ok(g.opponents.some((o,i)=>evadeStorm(bot,g,i,h.x,()=>false)*h.x<0));
    assert.equal(evadeStorm(bot,g,0,h.x,()=>true),h.x);
    g.x=h.x;
    safeBot.x=safe;
    for(const c of field)c.s=h.s-1;
    stormStep(g,field,dt);
    assert.equal(g.hazard,null);
    assert.equal(g.hp,100-h.damage);
    assert.equal(g.hp,bot.hp);
    assert.equal(g.harm,h.reason);
    assert.ok(g.speed<64&&g.side*h.x<0&&g.stormHits===1);
    assert.equal(safeBot.hp,100);
    assert.equal(safeBot.stormDodges,1);
    for(let step=0;step<10;step++)stormStep(g,field,dt);
    assert.equal(g.hp,100-h.damage);
    assert.equal(g.stormHits,1);
    count++;
  }
}
// Wheels on the edge of the dust funnel are pulled inward before impact.
for(const difficulty of [0,1,2]) {
  const g=grid(1,0,difficulty);
  const h=hazardsFor(1)[0];
  Object.assign(g,{s:h.s-20,speed:55,x:h.x+2});
  stormStep(g,[g],dt);
  assert.ok(g.side<0&&g.hp===100);
  g.s=h.s;
  stormStep(g,[g],dt);
  assert.equal(100-g.hp,[9,11,12][difficulty]);
}
// Verify lethal damage in the production drive loop and a clean rematch.
const state=grid(3), first=hazardsFor(3)[0];
Object.assign(state,{mode:'race',hp:1,x:first.x,s:first.s-2,speed:62});
for(const bot of state.opponents)bot.think=10;
for(let i=0;i<3;i++)drive(state,new Set(['gas']),dt,()=>{});
assert.equal(state.mode,'finish');
assert.ok(state.wrecked&&state.hp===0&&state.stormHits===1&&state.harm==='雷击');
const restart=grid(3);
assert.equal(restart.hp,100);
assert.ok(!restart.wrecked&&!restart.hazard&&!restart.stormHits);
console.log('PASS',count,'weather crossings, avoidance, telegraphing, shared damage and lethal lightning');
