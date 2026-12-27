// Node 22.15+. Exercise the live event clock as well as individual impacts.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next) {
  return next(name==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:name,ctx);
}});
const {grid,drive}=await import('../race.js');
const {stormStep,evadeStorm}=await import('../storm.js');
const dt=1/120, incidents=new Map(), firstSites=new Set(),counts=[];
let total=0;
function tour(stage,pursuit,difficulty,seed){
  const g=grid(stage,seed%10,difficulty,pursuit,seed);
  assert.equal(g.hazard,null);
  g.mode='race';g.speed=64;
  const events=[];
  for(let i=0;g.s<g.end;i++){
    g.elapsed=i/30;g.s=g.begin+g.elapsed*64;
    stormStep(g,[g],1/30);
    const h=g.weather.active;
    if(!h||h.id===events.length)continue;
    const last=events.at(-1);
    assert.ok(!last||h.s-last.s>250);
    assert.ok(h.s>g.s+65&&h.s<g.s+120);
    assert.ok(g.gates.every(p=>Math.abs(h.s-p.s)>=(p.kind==='block'?195:90)));
    assert.ok(g.pads.every(p=>Math.abs(h.s-p.s)>=55));
    assert.ok(h.delay>=.85&&h.delay<=1.55);
    assert.equal(h.age,0);
    assert.equal(g.hazard.seconds,h.delay);
    assert.equal(g.hazard.live,false);
    assert.equal(g.hazard.s,h.s);
    assert.ok(Math.abs(h.x)<4&&Math.abs(h.x)>1);
    g.x=-Math.sign(h.x)*3.45;
    incidents.set(h.kind+':'+difficulty,structuredClone(g));
    events.push({s:h.s,at:h.born,kind:h.kind,x:h.x});
  }
  assert.equal(g.hp,100);assert.equal(g.stormDodges,events.length);
  assert.equal(g.stormHits,0);assert(!g.hazard&&!g.weather.active);
  assert.ok(events.length>=(stage===4?14:3));
  return events;
}
for(const stage of [0,1,2,3,4])for(const pursuit of [true,false])for(let d=0;d<3;d++){
  for(let n=1;n<=8;n++){
    const seed=Math.imul(927791,n*101+stage*13+d)>>>0;
    const events=tour(stage,pursuit,d,seed);
    if(n===1)assert.deepEqual(tour(stage,pursuit,d,seed),events);
    if(stage===0&&pursuit&&d===1)firstSites.add(events[0].s);
    if(stage!==4)counts.push(events.length);
    total+=events.length;
  }
}
assert.equal(firstSites.size,8);
assert.equal(incidents.size,9);
for(const snapshot of incidents.values()){
  const g=structuredClone(snapshot), h=g.weather.active;
  const [bot,safe]=g.opponents, field=[g,bot,safe];
  const dodge=-Math.sign(h.x)*3.45;
  for(const c of field)Object.assign(c,{x:h.x,s:h.s-50,speed:64});
  assert.ok(g.opponents.some((o,i)=>evadeStorm(bot,g,i,h.x,()=>false)*h.x<0));
  assert.equal(evadeStorm(bot,g,0,h.x,()=>true),h.x);
  g.x=h.x+1;
  stormStep(g,field,dt);
  if(h.kind==='vortex')assert.ok(g.side<0);
  for(const c of field)Object.assign(c,{s:h.s-1,x:h.x,side:0});
  safe.x=dodge;
  g.elapsed=h.born+h.delay-dt;
  stormStep(g,field,dt);
  assert.equal(g.hp,100);assert(g.hazard.threat);
  g.elapsed+=2*dt;stormStep(g,field,dt);
  const loss=Math.round(h.damage*[.8,1,1.12][g.difficulty]);
  assert.equal(g.hp,100-loss);assert.equal(g.hp,bot.hp);
  assert.equal(g.harm,h.reason);assert.equal(g.hazard,null);
  assert.ok(g.side*h.x<0&&g.stormHits===1&&bot.stormHits===1);
  assert.equal(safe.hp,100);assert.equal(safe.stormDodges,1);
  for(let i=0;i<20;i++){g.elapsed+=dt;stormStep(g,field,dt);}
  assert.equal(g.hp,100-loss);
  // Wait outside the impact, then cross after it vanishes.
  const slow=structuredClone(snapshot);
  slow.x=h.x;slow.s=h.s-15;slow.speed=0;
  slow.elapsed=h.born+h.delay+h.duration+.05;stormStep(slow,[slow],dt);
  slow.s=h.s;stormStep(slow,[slow],dt);
  assert.equal(slow.hp,100);assert.equal(slow.hazard,null);
  // A sufficiently early crossing should also avoid the pulse.
  const fast=structuredClone(snapshot);
  fast.x=h.x;fast.s=h.s+4;stormStep(fast,[fast],dt);
  assert.equal(fast.hp,100);assert.equal(fast.hazard,null);
}
const state=incidents.get('bolt:1'), first=state.weather.active;
Object.assign(state,{hp:1,nextService:state.end,x:first.x,s:first.s-2,speed:62,elapsed:first.born+first.delay});
state.opponents=[];
state.mode='paused';
const copy=structuredClone(state);
drive(state,new Set(['gas']),dt,()=>{});
assert.deepEqual(state,copy);
state.mode='race';
drive(state,new Set(['gas']),dt,()=>{});
assert.equal(state.mode,'finish');
assert.ok(state.wrecked&&state.hp===0&&state.stormHits===1&&state.harm==='雷击');
const restart=grid(3);
assert.equal(restart.hp,100);
assert(!restart.wrecked&&!restart.hazard&&!restart.weather.active&&!restart.stormHits);
console.log('PASS',total,'incidents across 240 routes,',Math.min(...counts),'to',Math.max(...counts),
  'per stage, irregular timing, locked positions, brake/accelerate/dodge, shared damage, pause and lethal lightning');
