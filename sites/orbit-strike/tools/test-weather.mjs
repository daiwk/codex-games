import assert from 'node:assert/strict';
import {Simulation} from '../sim.js';
import {sectors,exposed,escapeHint} from '../sectors.js';

function advance(g,frames,input={}) {
  for(let i=0;i<frames;i++)g.step(1/60,input);
}
function setup(stage){
  const g=new Simulation(stage,1,7);
  g.rockTimer=120;
  for(const enemy of g.enemies)enemy.cd=120;
  advance(g,128);
  const h=g.hazards[0];
  assert(h && h.eta>1.85 && h.inside);
  assert.equal(h.kind,sectors[stage].kind);
  assert.equal(g.events.filter(e=>e.type==='forecast').length,1);
  assert.equal(g.weatherDamage,0);
  return g;
}
const hits=g=>g.events.filter(e=>e.type==='damage');
for(const stage of [0,1,2]){
  const g=setup(stage), p=g.player;
  const {kind,damage,pierce}=sectors[stage];
  const count=stage===1?3:1;
  const tick=Math.ceil(g.hazards[0].eta*60-1e-8);
  advance(g,tick-1);
  assert.equal(p.hull,p.maxHull);
  advance(g,1);
  assert.equal(hits(g).length,1);
  assert.equal(p.energy,stage===0 ? 76 : 100);
  assert.equal(hits(g)[0].hullLoss,Math.ceil(damage*pierce));
  advance(g,120);
  assert.equal(g.hazards.length,0);
  assert.equal(hits(g).length,count);
  assert(hits(g).every(e=>e.kind===kind));
  assert.equal(g.weatherDamage,Math.ceil(damage*pierce)*count);
  assert.equal(p.hull,p.maxHull-g.weatherDamage);
  assert.equal(p.shield,p.maxShield-(damage*count-g.weatherDamage));

  // Lock the coordinates, then move clear by the indicated axis.
  const moving=setup(stage);
  const h=moving.hazards[0], x=h.x, y=h.y;
  const input=stage===2?{y:1}:{x:1};
  advance(moving,55,input);
  assert(!h.inside && !exposed(h,moving.player));
  assert.equal(h.x,x);
  assert.equal(h.y,y);
  advance(moving,205);
  assert.equal(moving.weatherDamage,0);
  assert(moving.events.some(e=>e.type==='evade'));

  const rolling=setup(stage);
  advance(rolling,tick-5);
  advance(rolling,1,{roll:true});
  advance(rolling,5);
  assert(rolling.player.rollTime>0);
  assert.equal(rolling.weatherDamage,0);

  const boosting=setup(stage);
  advance(boosting,tick-4);
  advance(boosting,5,{boost:true});
  assert(boosting.weatherDamage>0 && boosting.weatherDamage<Math.ceil(damage*pierce));

  const lost=setup(stage);
  lost.player.hull=1;
  advance(lost,tick+5);
  assert.equal(lost.player.hull,0);
  assert.equal(lost.status,'lost');
  assert.equal(lost.lastDamage,kind);
  assert.equal(lost.events.filter(e=>e.type==='lose').length,1);
}
for(const sign of [-1,1]){
  const p={x:27*sign,y:16*sign};
  for(const spec of sectors){
    const direction=escapeHint({...spec,...p},p);
    assert.equal(direction,spec.kind==='ice'?(sign>0?'↓ 下潜':'↑ 爬升'):(sign>0?'← 左移':'→ 右移'));
  }
}
console.log('3 sectors passed: locked forecasts, exposure, direct hull loss, shield, boost, roll, safe lanes, energy drain and lethal impacts.');
