// Offline simulation. Run with Node 22.15+ using node tools/test-race.mjs.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// Mirror the browser import map and exercise the exact same race and weather code.
registerHooks({resolve(specifier,context,next) {
  return next(specifier==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:specifier,context);
}});
const {grid,drive}=await import('../race.js');
const {track,starts}=await import('../track.js');
const {cells,conditions,wind}=await import('../weather.js');
const dt=1/120;
const silent=()=>{};

// The endurance event must stay continuous through every individual finish.
assert.deepEqual(starts,[0,5400,10800,16200]);
assert.equal(track.stageLength,5400);
assert.equal(track.length,21600);
for(let s=0;s<track.length;s++) {
  const delta=track.point(s).distanceTo(track.point(s+1));
  assert.ok(delta>.999&&delta<1.01,'road discontinuity at '+s);
  assert.ok(Math.abs(track.grade(s))<.1&&Math.abs(track.curve(s))<.007,'abrupt slope or bend at '+s);
}
assert.equal(conditions(starts[1]).desert,1);
assert.equal(conditions(starts[2]).storm,1);
assert.ok(conditions(starts[3]).rain>.9);
assert.ok(conditions(starts[3]+2000).rain<conditions(track.length).rain);
assert.equal(cells.length,5);
for(const [center,offset] of cells) {
  assert.ok(center>starts[2]&&center<starts[3]);
  assert.equal(Math.sign(wind(center,0)),Math.sign(offset));
}

function run(stage,car,strategy,difficulty=1) {
  const g=grid(stage,car,difficulty), field=[g,...g.opponents], input=new Set();
  assert.equal(g.begin,stage===4?0:starts[stage]);
  assert.equal(g.end,stage===4?track.length:starts[stage]+track.stageLength);
  assert.equal(g.car,car);
  assert.equal(g.rank,4);
  assert.deepEqual(field.map(o=>o.car).sort(),[0,1,2,3]);
  g.mode='race';
  const gridPositions=field.map(o=>o.s);
  for(let n=0;n<240;n++)drive(g,input,dt,silent);
  assert.equal(g.elapsed,0);
  assert.deepEqual(field.map(o=>o.s),gridPositions);
  input.add('gas');
  let nearby=0, impacts=0, frames=0;
  const tactical=strategy==='launch'||strategy==='sprint';
  if(tactical)input.add('fire');
  while(g.mode==='race' && frames<540/dt) {
    if(strategy!=='straight'&&frames%12===0) {
      // Digital inputs at 10 Hz with a short look ahead to damp steering.
      let line=0;
      if(tactical) {
        const pad=g.pads[g.padIndex];
        if(pad&&pad.s<g.s+83&&pad.s>g.s-4)
          line=pad.kind==='boost'?pad.x:Math.abs(pad.x)<1?(g.x<0?-3.65:3.65):0;
      }
      const deviation=g.x+g.side*.25+g.steer*1.2-line;
      input.delete('left');input.delete('right');
      if(Math.abs(deviation)>.7)input.add(deviation>0?'left':'right');
    }
    if(strategy==='launch'||(strategy==='sprint'&&g.s>g.end-550))input.add('boost');
    drive(g,input,dt,()=>impacts++);
    frames++;
    if(frames===360) {
      assert.ok(g.opponents.some(o=>o.s>g.s && o.s-g.s<65),'lost the pack at launch');
      g.mode='paused';
      const snapshot=structuredClone(g);
      drive(g,input,dt,silent);
      assert.deepEqual(g,snapshot);
      g.mode='race';
    }
    if(g.opponents.some(o=>Math.abs(o.s-g.s)<45))nearby++;
    for(const o of field) {
      assert.ok(o.s>=g.begin && Math.abs(o.x)<=5.18 && o.speed>=0 && o.speed<=79);
      assert.ok(o.charge>=0 && o.charge<=1);
      assert.ok(o.ammo>=0&&o.ammo<=5&&o.hits<=o.shotsFired);
      assert.ok(o.padIndex<=g.pads.length);
    }
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++) {
      const a=field[i], b=field[j];
      assert.ok(Math.abs(a.x-b.x)>=2.05||Math.abs(a.s-b.s)>=4.6,'vehicle overlap');
    }
  }
  assert.equal(g.mode,'finish');
  assert.equal(g.s,g.end);
  assert.equal(g.end-g.begin,stage===4?21600:5400);
  assert.equal(g.rank,1+g.opponents.filter(o=>o.s>g.s).length);
  assert.equal(field.reduce((n,c)=>n+c.hits-c.taken,0),0,'lost hit event');
  assert.ok(g.opponents.some(o=>o.shotsFired&&o.bonuses),'bots must shoot and use pads');
  if(strategy==='straight'&&difficulty!==0) {
    assert.ok(impacts>0&&g.rank>1,'no challenge without steering');
  } else if(difficulty===1&&strategy!=='launch') {
    assert.ok(nearby>frames*.5,'rivals out of reach for over half the race');
  }
  if(tactical) {
    assert.ok(g.shotsFired>0&&g.hits>0&&g.bonuses>0);
    assert.ok(g.bonuses>g.bumps,'no benefit from pad selection');
    if(strategy==='launch'||difficulty!==2)assert.equal(g.rank,1,'controlled driving with boost should win');
  }
  return {stage:stage+1,difficulty,car,strategy,rank:g.rank,seconds:g.elapsed.toFixed(2),
    hits:g.hits,taken:g.taken,bonuses:g.bonuses,bumps:g.bumps,impacts};
}
const results=[];
for(let level=0;level<3;level++)for(let stage=0;stage<=starts.length;stage++) {
  for(const [i,strategy] of ['steady','straight','launch','sprint'].entries())
    results.push(run(stage,(stage+i)%4,strategy,level));
}
console.table(results);
// Fast rear impact, glancing impact and an AI-to-AI contact.
for(const contact of ['rear','side','bots']) {
  const g=grid(0,0), input=new Set(['gas']);
  g.mode='race';
  const [front,other]=g.opponents, rear=contact==='bots'?other:g;
  Object.assign(front,{s:100,x:0,speed:40});
  Object.assign(rear,{s:95.35,x:0,speed:70});
  if(contact==='side')Object.assign(rear,{s:100,x:2.07,side:-8});
  let hits=0;
  drive(g,input,dt,()=>hits++);
  assert.equal(hits,contact==='bots'?0:1);
  if(contact==='side')assert.ok(rear.side>0 && rear.x-front.x>=2.05);
  else assert.ok(front.s-rear.s>=4.6 && rear.speed<=front.speed);
  for(let i=0;i<4/dt;i++)drive(g,input,dt,silent);
  assert.ok(rear.s>250 && front.s>250,'vehicles got stuck');
}

// A strip must be applied once per driver, including when the two types
// share one station. The remaining lane must always stay open.
const {padsFor,equipment,crossPads,combat,timers,targetFor}=await import('../combat.js');
for(let stage=0;stage<4;stage++){
  const pads=padsFor(stage);
  assert.equal(pads.filter(p=>p.kind==='boost').length,14);
  assert.equal(pads.filter(p=>p.kind==='bump').length,14);
  for(const s of new Set(pads.map(p=>p.s))) {
    const row=pads.filter(p=>p.s===s);
    assert.ok(row.length<=2);
    for(const x of [-3.65,0,3.65]){
      const p=row.find(p=>p.x===x);
      const car={...equipment(),x,s:s-9,speed:50,charge:.5};
      for(;car.s<s+9;car.s+=.65)crossPads(car,row);
      assert.equal(car.bumps,Number(p?.kind==='bump'));
      assert.equal(car.bonuses,Number(p?.kind==='boost'));
      assert.equal(car.charge,car.bonuses?.75:.5);
      assert.equal(car.speed,car.bonuses?58:car.bumps?38:50);
    }
  }
}
assert.deepEqual(padsFor(4),starts.flatMap((_,i)=>padsFor(i)));

// A shot can be dodged, does not harm its owner and cannot pass through
// a car to strike the next. A protected car has time to recover.
{
  const g=grid(0), [first,second,third]=g.opponents, field=[g,...g.opponents];
  for(const car of field){car.speed=40;car.x=0;car.think=60;}
  assert.equal(targetFor(g,field,g.end),first);
  const step=fire=>{
    for(const car of field)timers(car,dt);
    combat(g,field,fire,dt);
  };
  step(true);
  assert.equal(g.ammo,4);
  assert.equal(g.shots.length,1);
  first.x=4;second.x=4;third.x=4;
  for(let i=0;i<200;i++)step(false);
  assert.equal(g.hits,0);
  assert.equal(g.shots.length,0);
  first.x=0;second.x=0;
  for(let i=0;i<160;i++)step(true);
  assert.equal(first.taken,1);
  assert.equal(first.speed,33.6);
  assert.equal(second.taken,0);
  assert.equal(g.taken,0);
  assert.equal(g.hits,1);
  assert.equal(g.ammo,0);
  assert.ok(g.reload>0&&first.guard>0);
  for(let i=0;i<300;i++)step(false);
  assert.equal(g.ammo,5);
  assert.equal(first.guard,0);
  step(true);
  for(let i=0;i<25;i++)step(false);
  assert.equal(first.taken,2);
}
console.log('PASS 60 races, 4 courses of pad crossings, weapon hits, dodges, protection and reload');
