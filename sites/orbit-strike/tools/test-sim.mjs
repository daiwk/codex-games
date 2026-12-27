// From sites/orbit-strike: node tools/test-sim.mjs (Node 22+, no packages).
import assert from 'node:assert/strict';
import { Simulation } from '../sim.js';
import { ships, weapons, specials } from '../arsenal.js';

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
}

assert.equal(new Set(ships.map(s=>s.id)).size,9);
assert.deepEqual(new Set(ships.map(s=>s.weapon)),new Set(Object.keys(weapons)));
assert.deepEqual(new Set(ships.map(s=>s.special)),new Set(Object.keys(specials)));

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

// A single orb deals full damage to its target and splash damage to both
// nearby escorts, including when it kills the primary target.
{
  const game = new Simulation(1,1,5);
  advance(game,100,{fire:true});
  const hits = game.events.filter(e=>e.type==='hit' && e.weapon==='plasma');
  assert.equal(game.kills,1);
  assert.equal(hits.length,9);
  assert.equal(hits.filter(e=>e.value===60).length,3);
  assert.equal(hits.filter(e=>e.value===26).length,6);
}

// The guided rocket leaves the wing laterally before steering back inward.
{
  const game = new Simulation();
  advance(game,1,{missile:true});
  const s = game.shots[0];
  assert.equal(s.special,false);
  advance(game,10);
  assert.ok(s.x>12);
  advance(game,12);
  assert.ok(s.vx<0 && s.vz<-100);
  advance(game,30);
  assert.ok(game.events.some(e=>e.type==='hit' && e.weapon==='missile'));
}

// Trigger each ability once. Inspect the charge, fan-out and multi-hop
// chains before checking that a second use cannot bypass the cooldown.
for (let craft=0; craft<3; craft++) {
  const game = new Simulation(0,1,craft), p = game.player;
  const kind = ships[craft].special;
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
  if (kind==='swarm') {
    assert.equal(game.shots.length,8);
    assert.ok(game.shots.every(s=>s.type==='missile' && s.special && s.age>0));
    assert.equal(new Set(game.shots.map(s=>s.target)).size,3);
  }
  advance(game,95,{special:true});
  assert.equal(p.specialLeft,0);
  assert.equal(p.charge,0);
  assert.equal(p.missiles,p.maxMissiles);
  const hits = game.events.filter(e=>e.type==='hit' && e.weapon===kind);
  assert.equal(hits.length,{beam:19,swarm:8,storm:9}[kind]);
  if (kind!=='swarm') {
    const rays = game.events.filter(e=>e.type==='ray');
    assert.equal(hits.length,rays.length);
    for (const ray of rays) {
      assert.equal(ray.kind,kind);
      assert.ok(ray.life>0 && ray.from.length===3 && ray.to.length===3);
      assert.ok([...ray.from,...ray.to].every(Number.isFinite));
    }
  }
  advance(game,420,{special:true});
  assert.equal(count(game,'special'),1);
  advance(game,1,{special:true});
  assert.equal(count(game,'special'),2);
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
  assert.ok(game.events.some(e => e.type === 'hit' && e.value === 128));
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

// Full playthroughs use only public input. The pilot steers in arcs, updating
// the stick every 150 ms. No stats, enemies or balances are modified here.
function play(stage, difficulty, craft, pilot) {
  const game = new Simulation(stage,difficulty,craft), p = game.player;
  const waves = [];
  let input = {}, points = 0, bosses = 0;
  for (let tick=0; tick<60*180 && game.status==='playing'; tick++) {
    if (tick%9 === 0 && pilot) {
      input = {x:Math.sin(game.time*1.1), y:Math.cos(game.time*1.1)*0.5, fire:true, missile:true, special:true};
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
