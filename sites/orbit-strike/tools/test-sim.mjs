// From sites/orbit-strike: node tools/test-sim.mjs (Node 22+, no packages).
import assert from 'node:assert/strict';
import { Simulation } from '../sim.js';
import { ships, weapons, missiles, specials } from '../arsenal.js';

const dt = 1/60;
function advance(game, ticks, input) {
  for (let i=0; i<ticks; i++) game.step(dt,input);
}
function count(game, type) {
  return game.events.filter(event => event.type === type).length;
}
function noThreats(game) {
  for (const e of game.enemies) e.cd = 100;
  game.rockTimer = 100;
  game.hazardTimer = 999;
}

assert.equal(new Set(ships.map(s=>s.id)).size,9);
assert.deepEqual(new Set(ships.map(s=>s.weapon)),new Set(Object.keys(weapons)));
assert.deepEqual(ships.map(s=>s.missile),Object.keys(missiles));
assert.deepEqual(ships.map(s=>s.special),Object.keys(specials));

// All six primary patterns have distinct firing signatures. Instant rays
// resolve on press, projectiles carry an age and a barrel for trail rendering.
for (const [craft, ship] of ships.entries()) {
  const game = new Simulation(0,1,craft);
  advance(game,1,{fire:true});
  const fired = game.events.find(event=>event.type==='fire');
  assert.equal(fired.kind,ship.weapon);
  const expected = {pulse:2,scatter:8,rapid:1,plasma:1,rail:0,arc:0}[ship.weapon];
  assert.equal(game.shots.length,expected);
  for (const s of game.shots) {
    assert.equal(s.weapon,ship.weapon);
    assert.ok(s.type==='laser' && s.age===dt && Math.abs(s.side)===1);
  }
  if (!expected) {
    const rays = game.events.filter(e=>e.type==='ray');
    assert.ok(rays.every(e=>e.kind===ship.weapon));
    assert.equal(rays.length,ship.weapon==='rail' ? 1 : 2);
    if (rays.length===2) assert.deepEqual(rays[0].to,rays[1].from);
  }
  if (ship.weapon==='scatter') {
    assert.equal(new Set(game.shots.map(s=>[s.vx,s.vy].join(','))).size,8);
  }
  if (ship.weapon==='rapid') {
    advance(game,4,{fire:true});
    assert.equal(game.shots.length,2);
    assert.equal(game.shots[0].side,-game.shots[1].side);
  }
  advance(game,35);
  assert.ok(game.events.some(e=>e.type==='hit' && e.weapon===ship.weapon));
}

// Bombers pass in and out of splash range as they dive. Verify that the
// orb can hit two nearby ships even when the primary target dies.
{
  const game = new Simulation(1,1,5);
  noThreats(game);
  let kills=0;
  for (let tick=0;tick<210;tick++) {
    game.step(dt,{fire:true});
    if (count(game,'kill')) {
      const hits = game.events.filter(e=>e.type==='hit' && e.weapon==='plasma');
      assert.equal(hits.filter(e=>e.value===60).length,1);
      assert.equal(hits.filter(e=>e.value===26).length,2);
      kills++;
    }
    game.events.length=0;
  }
  assert.equal(game.kills,1);
  assert.equal(kills,1);
}

// An entire K salvo costs one round. The first 0.3 seconds are a slow
// lateral ejection, then the nine flight controllers diverge.
for (const [craft,ship] of ships.entries()) {
  const game = new Simulation(0,1,craft), kind=ship.missile;
  noThreats(game);
  advance(game,1,{missile:true});
  assert.equal(game.player.missiles,2);
  assert.equal(count(game,'missile'),1);
  assert.equal(game.events.find(e=>e.type==='missile').kind,kind);
  assert.equal(game.shots.length,kind==='twin' ? 2 : 1);
  for (const s of game.shots) {
    assert.equal(s.special,false);
    assert.equal(s.weapon,kind);
    assert.ok(Math.abs(s.x-s.side*4.6)<0.4 && s.y>0.4 && s.z>0);
    assert.ok(Math.abs(s.vx)>Math.abs(s.vz));
  }
  const first=game.shots[0];
  advance(game,16);
  assert.ok(first.side*first.x>9 && first.z>-2);
  const path=[];
  for (let i=0;i<120;i++) {
    game.step(dt);
    if (game.shots.includes(first)) path.push({...first});
    if (game.shots.some(s=>s.child)) assert.ok(game.shots.every(s=>s.child && s.weapon==='cluster'));
  }
  const hits=game.events.filter(e=>e.type==='hit' && e.weapon===kind);
  const impacts=game.events.filter(e=>e.type==='detonate' && e.kind===kind);
  assert.equal(impacts.length,({twin:2,cluster:4,razor:2})[kind] || 1);
  assert.ok(hits.length && hits.every(e=>e.value>0));
  if (kind==='twin') assert.equal(hits[0].id,hits[1].id);
  if (kind==='viper') {
    const turns=path.filter((s,i)=>i && s.vx*path[i-1].vx<0);
    assert.ok(turns.length>=3);
  }
  if (kind==='helix') assert.ok(path.some(s=>s.y<0) && path.some(s=>s.y>7));
  if (kind==='sabre') {
    assert.ok(path.filter(s=>s.age<0.4).every(s=>s.vz===-6));
    assert.ok(path.some(s=>s.vz < -320));
  }
  if (kind==='volt') {
    assert.equal(count(game,'ray'),2);
    assert.equal(new Set(hits.map(e=>e.id)).size,3);
  }
  if (kind==='warp') {
    const i=path.findIndex(s=>s.warped);
    assert.ok(i>0 && path[i].x<0 && path[i-1].x>0 && path[i].z<path[i-1].z-20);
  }
  if (kind==='cluster') assert.equal(new Set(impacts.map(e=>e.id)).size,4);
  if (kind==='razor') {
    assert.ok(first.bounced && hits[0].id!==hits[1].id);
    assert.equal(impacts[0].id,impacts[1].id);
  }
}

// The torpedo damages both nearby hulls with one blast. A sabot follows
// the impact tangent, piercing all three hulls exactly once.
for (const craft of [2,3]) {
  const game=new Simulation(0,1,craft);
  game.enemies.forEach((e,i)=>Object.assign(e,{x:11.4,y:4.4,z:-60-28*i}));
  game.lock();
  game.shoot({missile:true});
  for (let i=0;i<120;i++) game.flyShots(dt);
  assert.equal(count(game,'detonate'),craft===2 ? 1 : 3);
  const hits=game.events.filter(e=>e.type==='hit');
  assert.equal(new Set(hits.map(e=>e.id)).size,3);
  assert.deepEqual(hits.map(e=>e.value),craft===2 ? [118,46,46] : [144,98,98]);
}

// L attacks have independent ammunition and cooldowns. Check their
// pulse timings, physical releases, chain links and direct-hit events.
for (const [craft,ship] of ships.entries()) {
  const game = new Simulation(0,1,craft), p = game.player;
  const kind = ship.special;
  noThreats(game);
  assert.equal(p.specialCd,0);
  advance(game,1,{special:true});
  assert.equal(game.events.find(e=>e.type==='special').kind,kind);
  assert.equal(p.specialCd,p.specialMax);
  advance(game,10);
  if (kind==='beam') {
    assert.ok(p.charge>0 && p.charge<1);
    assert.equal(count(game,'ray'),0);
  } else if (kind==='storm') {
    assert.equal(count(game,'ray'),3);
    assert.ok(game.enemies.every(e=>e.hp<e.maxHp));
  }
  advance(game,14);
  if (kind==='swarm' || kind==='barrage') {
    assert.equal(game.shots.length,kind==='swarm' ? 8 : 4);
    assert.ok(game.shots.every(s=>s.type==='missile' && s.special && s.weapon===kind && s.age>0));
    assert.equal(new Set(game.shots.map(s=>s.target)).size,3);
  }
  advance(game,155,{special:true});
  assert.equal(p.specialLeft,0);
  assert.equal(p.charge,0);
  assert.equal(p.missiles,p.maxMissiles);
  const hits = game.events.filter(e=>e.type==='hit' && e.weapon===kind);
  assert.ok(hits.length);
  if (kind==='beam' || kind==='storm') {
    const rays = game.events.filter(e=>e.type==='ray');
    assert.equal(rays.length,kind==='beam' ? 19 : 9);
    assert.equal(hits.length,rays.length);
    for (const ray of rays) {
      assert.equal(ray.kind,kind);
      assert.ok(ray.life>0 && ray.from.length===3 && ray.to.length===3);
      assert.ok([...ray.from,...ray.to].every(Number.isFinite));
    }
  } else if (kind==='swarm' || kind==='barrage') {
    assert.equal(count(game,'detonate'),kind==='swarm' ? 8 : 12);
  } else {
    const effects=game.events.filter(e=>e.type==='ability');
    assert.equal(effects.length,{inferno:5,orbital:3,emp:1,vortex:2,cross:4}[kind]);
    for (const [i,e] of effects.entries()) {
      assert.equal(e.kind,kind);
      assert.equal(e.index,i);
      assert.ok(e.life>0 && e.r>0 && [e.x,e.y,e.z].every(Number.isFinite));
    }
    if (kind==='inferno' || kind==='vortex') {
      assert.equal(new Set(effects.map(e=>[e.x,e.y,e.z].join(','))).size,1);
    }
    if (kind==='orbital' || kind==='cross') assert.ok(new Set(hits.map(e=>e.id)).size>1);
  }
  advance(game,360,{special:true});
  assert.equal(count(game,'special'),1);
  advance(game,1,{special:true});
  assert.equal(count(game,'special'),2);
}

// EMP suppresses hostile fire but leaves outgoing shots and weather intact.
{
  const game=new Simulation(0,1,4);
  game.enemies[0].cd=0.05;
  game.barrage(game.enemies[1]);
  advance(game,1,{missile:true,special:true});
  assert.ok(!game.shots.some(s=>s.type==='enemy'));
  assert.ok(game.shots.some(s=>s.type==='missile'));
  game.events.length=0;
  advance(game,147);
  assert.equal(count(game,'enemyFire'),0);
  assert.equal(count(game,'forecast'),1);
  advance(game,15);
  assert.ok(count(game,'enemyFire')>0);
}

// A missile-sized hostile projectile is pulled backward, stored and
// converted to additional damage on collapse, not on vortex creation.
{
  const game=new Simulation(0,1,5);
  noThreats(game);
  const lock=game.enemies.find(e=>e.id===game.player.target);
  const shot=game.enemyShot('bolt',{x:lock.x,y:lock.y,z:lock.z+30},0,0,80,16,1);
  advance(game,1,{special:true});
  assert.ok(shot.vz<0);
  advance(game,107);
  assert.equal(game.vortex.stored,1);
  assert.equal(count(game,'hit'),0);
  advance(game,1);
  assert.equal(game.vortex,null);
  assert.ok(game.events.some(e=>e.type==='hit' && e.value===212));
}

// A pulse must travel before dealing damage. Death removes the lock and
// emits a single score event, even though each volley has two projectiles.
{
  const game = new Simulation();
  const target = game.enemies.find(e => e.id === game.player.target);
  assert.ok(target);
  advance(game, 1, {fire:true});
  assert.equal(game.shots.length, 2);
  assert.equal(target.hp, target.maxHp);
  advance(game, 20);
  assert.ok(target.hp < target.maxHp);
  assert.equal(count(game, 'hit'), 2);
  advance(game, 130, {fire:true});
  assert.ok(!game.enemies.includes(target));
  assert.notEqual(game.player.target,target.id);
  assert.equal(game.score,150);
  assert.equal(game.kills,1);
  assert.equal(count(game,'kill'),1);
}

// Steering off axis breaks the pulse lock but not the missile lock. The
// launcher enforces its own interval, then reloads spent rounds serially.
{
  const game = new Simulation();
  noThreats(game);
  const p = game.player;
  advance(game, 90, {x:1,y:-1});
  assert.equal(p.x,27);
  assert.equal(p.y,-16);
  assert.equal(p.target,null);
  assert.ok(p.missileTarget);
  advance(game, 30, {fire:true,missile:true});
  assert.equal(count(game,'missile'),1);
  assert.equal(p.missiles,2);
  advance(game, 80, {missile:true});
  assert.equal(p.missiles,0);
  assert.ok(game.events.some(e => e.type === 'hit' && e.weapon==='twin' && e.value===65));
  advance(game, 180);
  assert.equal(p.missiles,1);
  advance(game, 600);
  assert.equal(p.missiles,p.maxMissiles);
  assert.equal(p.reload,0);
}

// Exercise the exhaust latch, steering inertia, delayed shield repair and
// a second activation after recharging the booster.
{
  const game = new Simulation();
  noThreats(game);
  const p = game.player, cruise = game.speed;
  advance(game, 12, {boost:true,x:1});
  assert.ok(p.boosting && game.speed > cruise && p.energy < 100);
  const x = p.x;
  advance(game, 188, {boost:true});
  assert.ok(p.x > x && !p.boosting);
  assert.equal(p.energy,0);
  advance(game, 420);
  assert.equal(p.energy,100);
  advance(game, 1, {boost:true});
  assert.equal(count(game,'boost'),2);

  // Boost reduces incoming damage by 40%. The same tick's second hit is
  // absorbed by the grace period, not counted twice.
  const bolt = {type:'enemy',x:p.x,y:p.y,z:-1,r:1,vx:0,vy:0,vz:80,damage:20};
  game.shots.push({...bolt},{...bolt});
  advance(game, 1, {boost:true});
  assert.equal(p.shield,p.maxShield-12);
  assert.equal(count(game,'damage'),1);
  advance(game, 222);
  assert.equal(p.shield,p.maxShield-12);
  advance(game, 110);
  assert.equal(p.shield,p.maxShield);
}

{
  const game = new Simulation(), p = game.player;
  noThreats(game);
  const rock = () => game.rocks.push({x:p.x,y:p.y,z:-9,r:5});
  rock();
  advance(game, 15, {roll:true});
  assert.ok(p.roll && p.invuln && p.rollCd);
  assert.equal(p.shield,p.maxShield);
  assert.equal(game.rocks.length,0);
  advance(game, 30, {roll:true});
  assert.equal(count(game,'roll'),1);
  assert.equal(p.roll,0);
  assert.ok(p.x > 6);
  rock();
  advance(game, 12);
  assert.equal(p.shield,p.maxShield-32);
  advance(game, 110);
  assert.equal(p.rollCd,0);
  p.shield = 0;
  p.missiles = 1;
  rock();
  advance(game, 10);
  assert.equal(p.hull,p.maxHull-32);
  game.pickups.push({type:'supply',x:p.x,y:p.y,z:-5,r:2.7});
  advance(game, 10);
  assert.equal(p.hull,p.maxHull-7);
  assert.equal(p.shield,40);
  assert.equal(p.missiles,2);
  assert.equal(game.score,100);
  assert.equal(count(game,'pickup'),1);
}

// Isolate a capital ship at the end of its approach for pattern tests.
function commandShip(stage) {
  const game = new Simulation(stage);
  game.enemies.length=0;
  game.wave=game.waves-1;
  game.spawnWave();
  game.enemies=game.enemies.filter(e=>e.type==='boss');
  const boss=game.enemies[0];
  game.waveAge=2;
  game.path(boss,0);
  noThreats(game);
  game.events.length=0;
  return {game,boss};
}

// One heavy hit can cross the phase threshold. Subsequent damage must
// never restart the second approach or repeat its alert.
for (let stage=0;stage<3;stage++) {
  const {game,boss}=commandShip(stage);
  game.barrage(boss);
  assert.equal(game.shots.length,[3,3,5][stage]);
  assert.ok(game.shots.every(s=>s.weapon===['bolt','bomb','spiral'][stage]));
  assert.ok(!boss.enraged);
  game.shots.length=0;
  game.hit(boss,boss.maxHp*0.5+128,'rail');
  game.hit(boss,6,'pulse');
  assert.ok(boss.enraged);
  assert.equal(count(game,'phase'),1);
  game.barrage(boss);
  assert.equal(game.shots.length,[9,6,7][stage]);
  assert.ok(game.shots.every(s=>s.z<0 && s.vz>0 && s.age===0));
  if (stage===0) {
    const slopes = new Set(game.shots.map(s=>Math.round(s.y-s.z*s.vy/s.vz)));
    assert.equal(slopes.size,5);
  }
  if (stage===1) {
    assert.equal(new Set(game.shots.map(s=>s.vz)).size,2);
    advance(game,100);
    assert.equal(count(game,'split'),6);
    assert.ok(game.shots.some(s=>s.weapon==='shard'));
  }
  if (stage===2) {
    assert.equal(game.events.filter(e=>e.kind==='warning').length,3);
    advance(game,46);
    assert.equal(game.shots.filter(s=>s.weapon==='lance').length,3);
  }
}

// A prism salvo tracks part of the player's climb, then locks its impact
// coordinates. A later turn can still outrun the spiral.
{
  const {game,boss}=commandShip(2);
  game.barrage(boss);
  boss.cd=100;
  const s=game.shots[0], startY=s.ty;
  advance(game,Math.ceil(s.eta*0.56/dt),{y:1});
  const frozenY=s.ty;
  assert.ok(frozenY>startY && frozenY<game.player.y);
  advance(game,Math.ceil(s.eta*0.48/dt),{x:1});
  assert.equal(s.ty,frozenY);
  assert.equal(count(game,'damage'),0);
}

// A pre-aimed lance must follow the exact warning line and miss a player
// who changed course after the warning. Standing still takes damage.
for (const evade of [false,true]) {
  const {game,boss}=commandShip(2);
  boss.volley=1;
  game.barrage(boss);
  const ray=game.events.find(e=>e.kind==='warning');
  assert.equal(ray.life,0.75);
  advance(game,44,{x:Number(evade)});
  assert.equal(game.shots.length,0);
  advance(game,2);
  const s=game.shots[0];
  assert.equal(s.weapon,'lance');
  for (const [i,axis] of ['x','y'].entries()) {
    assert.ok(Math.abs(s[axis] - s.z*s['v'+axis]/s.vz - ray.to[i])<1e-6);
  }
  advance(game,60);
  assert.equal(count(game,'damage'),evade ? 0 : 1);
}

// Update controls every 150 ms. Weave around the center, avoid the sand
// wall until its third pulse, and roll across imminent impact points.
function controls(game) {
  const p=game.player, h=game.hazards[0];
  let x=Math.sin(game.time*1.1), y=Math.cos(game.time*1.1)*0.5;
  let evade=false;
  if (h && h.eta<0.8) {
    if (h.kind==='sand' && h.impacts<3 && Math.abs(p.x-h.x)<h.r+4) {
      x = (p.x>=h.x && h.x+h.r+3<27) || h.x-h.r-3<=-27 ? 1 : -1;
    } else if (h.inside && !h.impacts && h.eta<0.35) evade=true;
  }
  if (game.rocks.some(r=>r.danger && r.z>-20)) evade=true;
  for (const s of game.shots) {
    if (s.type!=='enemy' || s.z>0) continue;
    const t=-s.z/s.vz;
    if (t<0.34 && Math.hypot(s.x+s.vx*t-p.x-p.vx*t,s.y+s.vy*t-p.y-p.vy*t)<6) evade=true;
  }
  return {x,y,fire:true,missile:true,special:true,roll:evade,boost:evade && !!p.rollCd};
}

// Full playthroughs use only public input. No stats, enemies or balances
// are modified here. Include environmental damage and hazard telegraphs.
function play(stage, difficulty, craft, pilot) {
  const game = new Simulation(stage,difficulty,craft), p = game.player;
  const waves = [];
  let input = {}, points = 0, bosses = 0, phases=0, hazards=0;
  for (let tick=0; tick<60*180 && game.status==='playing'; tick++) {
    if (tick%9 === 0 && pilot) {
      input = controls(game);
    }
    game.step(dt, input);
    assert.ok(Math.abs(p.x)<=27 && Math.abs(p.y)<=16 && p.shield>=0 && p.hull>=0);
    assert.ok(p.target===null || game.enemies.some(e => e.id===p.target));
    assert.ok(game.shots.length<70 && game.rocks.length<3);
    for (const e of game.enemies) {
      assert.ok(e.hp>0 && e.hp<=e.maxHp && e.z<0);
      for (const other of game.enemies) {
        if (e.id < other.id) {
          assert.ok(Math.hypot(e.x-other.x,e.y-other.y,e.z-other.z) > e.r+other.r, 'formation overlap');
        }
      }
    }
    for (const event of game.events) {
      if (event.type==='wave') waves.push(event.value);
      if (event.type==='kill' || event.type==='pickup') points += event.value;
      if (event.type==='kill' && event.kind==='boss') bosses++;
      if (event.type==='phase') phases++;
      if (event.type==='weather') hazards++;
    }
    if (game.status==='playing') game.events.length=0;
  }
  assert.equal(game.score,points);
  if (pilot) {
    assert.equal(game.status,'won');
    assert.deepEqual(waves,[1,2,3,4]);
    assert.equal(game.kills,15+stage);
    assert.equal(game.enemies.length,0);
    assert.equal(bosses,1);
    assert.equal(phases,1);
    assert.ok(hazards>0);
    assert.equal(count(game,'win'),1);
  } else {
    assert.equal(game.status,'lost');
    assert.equal(p.hull,0);
    assert.equal(count(game,'lose'),1);
  }
  const snapshot = JSON.stringify(game);
  advance(game, 100, {fire:true,boost:true,roll:true});
  assert.equal(JSON.stringify(game),snapshot);
  return {stage:stage+1,difficulty,craft:ships[craft].id,seconds:Number(game.time.toFixed(2)),kills:game.kills,points};
}

const cleared = [];
for (let stage=0; stage<3; stage++) {
  for (let difficulty=0; difficulty<3; difficulty++) {
    for (let craft=0; craft<ships.length; craft++) cleared.push(play(stage,difficulty,craft,true));
    play(stage,difficulty,0,false);
  }
}
assert.deepEqual(play(0,0,0,true), cleared[0]);
console.table(cleared);
console.log(cleared.length+' clears, 9 losses, replay and subsystem checks passed.');
