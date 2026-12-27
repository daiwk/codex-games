// Run from the game directory with Node 22.15 or later.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next) {
  return next(specifier==='three'?new URL('../vendor/three.module.min.js',import.meta.url).href:specifier,context);
}});
const {grid,drive}=await import('../race.js');
const dt=1/120, silent=()=>{};
function start(stage=0,difficulty=1) {
  const g=grid(stage,(stage*2+difficulty)%10,difficulty,true,74628+stage*151+difficulty);
  g.mode='race';
  return g;
}
function advance(g,steps,...inputs){
  const keys=new Set(inputs);
  for(let i=0;i<steps;i++)drive(g,keys,dt,silent);
}

const first=start();
advance(first,120*15,'gas');
assert.equal(first.scans,1);
assert.equal(first.lastStars,Math.max(0,Math.min(3,1+Math.floor((first.lastScan-first.gates[0].limit)/20))));
assert.ok(first.heat&&first.patrol.length);
first.mode='paused';
const frozen=structuredClone(first);
advance(first,120,'gas','burst');
assert.deepEqual(first,frozen);
first.mode='race';
advance(first,120*12,'brake');
assert.equal(first.mode,'finish');
assert.ok(first.busted&&first.s<first.end);
const restart=start();
assert.ok(!restart.heat&&!restart.scans&&!restart.busted&&!restart.patrol.length);
advance(restart,120*14,'gas');
advance(restart,120*2,'gas','drift','right');
assert.ok(restart.driftMetres>0&&restart.burst>0);

const results=[];
for(let difficulty=0;difficulty<3;difficulty++)for(let stage=0;stage<5;stage++){
  for(const tactical of [false,true]){
    const g=start(stage,difficulty);
    const count=stage===4?12:3;
    assert.equal(g.gates.length,count*2);
    for(const gate of g.gates){
      assert.ok(gate.s>g.begin&&gate.s<g.end);
      if(gate.kind==='block'){
        assert.ok(12-gate.width>5);
        assert.ok(g.pads.every(p=>Math.abs(p.s-gate.s)>55));
      }
    }
    const input=new Set(tactical?['fire','boost','gas','burst']:['gas']);
    let frames=0,maxHeat=0,peakUnits=0;
    while(g.mode==='race'&&g.elapsed<540) {
      if(tactical&&frames%12===0){
        const p=g.pads[g.padIndex],q=g.gates[g.gateIndex];
        let line=0;
        if(p&&p.s<g.s+83&&p.s>g.s-4)
          line=p.kind==='boost'?p.x:Math.abs(p.x)<1?(g.x<0?-3.65:3.65):0;
        if(q?.kind==='block'&&q.s-g.s<93)line=-Math.sign(q.x)*3.3;
        if(g.hazard?.distance<85)line=-Math.sign(g.hazard.x)*3.3;
        const error=g.x+g.side*.25+g.steer*1.2-line;
        input.delete('left');input.delete('right');
        if(Math.abs(error)>.7)input.add(error>0?'left':'right');
      }
      drive(g,input,dt,silent);
      maxHeat=Math.max(maxHeat,g.heat);
      peakUnits=Math.max(peakUnits,g.patrol.length);
      assert.ok(g.burst>=0&&g.burst<=1&&g.speed<=92&&g.speed>=0);
      for(const p of g.patrol)assert.ok(p.s<=g.s-13&&p.s>=0&&Math.abs(p.x)<5.2);
      frames++;
    }
    if(g.wrecked)assert.ok(g.hp===0&&g.s<g.end&&!g.busted);
    else assert.equal(g.s,g.end);
    assert.equal(g.mode,'finish');
    assert.equal(g.scans,g.gates.slice(0,g.gateIndex).filter(o=>o.kind==='speed').length);
    assert.equal(g.spiked+g.dodged,g.gateIndex-g.scans);
    assert.ok(g.stars<=count*3&&g.stars>=0);
    assert.ok(peakUnits>=1&&peakUnits<=2&&maxHeat<=3);
    if(tactical){
      assert.equal(g.gateIndex,count*2);
      assert.ok(!g.wrecked&&g.hp>0&&g.stormDodges>0);
      assert.equal(g.rank,1);
      assert.equal(g.spiked,0);
      assert.ok(g.burstCount&&g.escapes&&g.peak>285);
    }else if(difficulty>0){
      assert.equal(peakUnits,2);
      assert.ok(maxHeat>=2);
    }
    results.push({difficulty,stage:stage+1,tactical,rank:g.rank,hp:g.hp,stars:g.stars,
      spiked:g.spiked,heat:maxHeat,escapes:g.escapes,bursts:g.burstCount});
  }
}
console.table(results);
console.log('PASS 30 pursuit runs, heat, roadblocks, radar, burst, evasion, pause and arrest');
