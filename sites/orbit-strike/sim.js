import {advanceWeather} from './sectors.js';
import {ships} from './arsenal.js';
import {fireMissile, salvo, advanceMissile} from './guidance.js';

// Coordinates are player-relative along Z. The ship advances toward -Z while
// the world and incoming debris move past it. All times are in seconds.
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const approach = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const TAU = 2 * Math.PI;
const ROLL = 0.55;
const TURNAROUND = 2.65;

const primaries = {
  pulse:   { interval:0.13, damage:6,  speed:305, r:0.44, count:2 },
  rapid:   { interval:0.065, damage:6, speed:390, r:0.35, count:1 },
  scatter: { interval:0.40, damage:5, speed:270, r:0.60, count:8 },
  plasma:  { interval:0.60, damage:60, speed:177, r:2.1, count:1 },
  rail:    { interval:0.93, damage:93 },
  arc:     { interval:0.30, damage:24 },
};
const abilities = {
  beam:     { duration:1.60, delay:0.35, interval:1/15, count:19 },
  swarm:    { duration:0.50, delay:0, interval:0.12, count:4 },
  inferno:  { duration:1.90, delay:0, interval:0.40, count:5 },
  orbital:  { duration:1.25, delay:0, interval:0.50, count:3 },
  emp:      { duration:2.50, delay:0, interval:0, count:1 },
  vortex:   { duration:2.10, delay:0, interval:1.80, count:2 },
  barrage:  { duration:1.15, delay:0, interval:0.45, count:3 },
  storm:    { duration:0.70, delay:0, interval:0.26, count:3 },
  cross:    { duration:0.95, delay:0, interval:0.24, count:4 },
};
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const levels = [
  { hp:0.82, interval:1.24, damage:0.68, accuracy:3.5, speed:66, lock:1.25 },
  { hp:1,    interval:1,    damage:1,    accuracy:1.9, speed:78, lock:1 },
  { hp:1.10, interval:0.80, damage:1.23, accuracy:0.9, speed:94, lock:0.85 },
];
// Letters are slots across the formation from left to right. The final
// formation always includes a command ship with two flanking escorts.
const formations = [
  ['FFF',  'FFHF',  'FHFHF', 'FBF'],
  ['FHHF', 'HFHF',  'HHFFH', 'HBH'],
  ['FFHF', 'HFFFH', 'FHHHF', 'HBH'],
];
const classes = {
  F: { type:'fighter', r:4.5, hp:170, interval:3.4, damage:16, points:150 },
  H: { type:'heavy',   r:6.6, hp:315, interval:2.9, damage:21, points:300 },
  B: { type:'boss',    r:18, hp:1800, interval:1.5, damage:27, points:1500 },
};

// Swept projectile collision against an ellipsoid. A fast pulse may travel
// an entire fighter radius per tick; testing only its endpoint can miss.
function intersects(shot, body, rx, ry, rz, dt) {
  const a = (shot.x - body.x) / rx;
  const b = (shot.y - body.y) / ry;
  const c = (shot.z - body.z) / rz;
  const dx = shot.vx / rx, dy = shot.vy / ry, dz = shot.vz / rz;
  const t = clamp(-(a*dx + b*dy + c*dz) / (dx*dx + dy*dy + dz*dz), -dt, 0);
  return (a + dx*t)**2 + (b + dy*t)**2 + (c + dz*t)**2 <= 1;
}

export class Simulation {
  constructor(stage=0, difficulty=1, craft=0) {
    this.stage = stage;
    this.difficulty = difficulty;
    this.craft = craft;
    this.level = levels[difficulty];
    this.ship = ships[craft];
    this.time = this.distance = this.score = this.kills = 0;
    this.speed = this.ship.speed;
    this.status = 'playing';
    this.wave = 0;
    this.waves = formations[stage].length;
    this.waveTimer = this.waveAge = 0;
    this.hazardTimer = 2.05;
    this.hazards = [];
    this.weatherDamage = 0;
    this.rockTimer = stage === 1 ? 2.8 : 5;
    this.nextId = 1;
    this.seed = 8131 + stage;
    this.player = {
      x:0, y:0, z:0, vx:0, vy:0, roll:0, rollTime:0, rollCd:0, invuln:0,
      hull:this.ship.hull, maxHull:this.ship.hull,
      shield:this.ship.shield, maxShield:this.ship.shield, regenDelay:0,
      energy:100, boosting:false, depleted:false, energyDelay:0,
      missiles:3, maxMissiles:3, missileCd:0, reload:0, reloadTime:this.ship.reload,
      fireCd:0, target:null, missileTarget:null,
      specialCd:0, specialMax:9, specialLeft:0, charge:0,
    };
    this.barrel = this.pylon = 1;
    this.jamUntil = 0;
    this.enemies = [];
    this.shots = [];
    this.rocks = [];
    this.pickups = [];
    this.events = [];
    this.spawnWave();
    this.lock();
  }

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  emit(type, at, value=0, weapon) {
    const { x, y, z, r=1, id, type:kind } = at;
    this.events.push({ type, x, y, z, r, id, kind, value, weapon });
  }

  spawnWave() {
    this.waveAge = 0;
    const line = formations[this.stage][this.wave++];
    const last = this.wave === this.waves;
    for (let i=0; i<line.length; i++) {
      const spec = classes[line[i]];
      const boss = spec.type === 'boss';
      const hp = Math.round((spec.hp + (boss ? 260*this.stage : 0)) * this.level.hp);
      const slot = 2*i/(line.length-1) - 1;
      const enemy = {
        ...spec, hp, maxHp:hp, id:this.nextId++, slot, index:i,
        x:0, y:0, z:0, vx:0, vy:0, vz:0, flash:0, windup:0, volley:0,
        cd:1.3 + ((i+1) % line.length)*0.43 + (this.wave === 1 ? 0 : 0.8),
        phase:i*1.7 + this.wave*0.9, escort:last && !boss, enraged:false,
        orbit:TAU*i/line.length, firstDrop:1.7 + ((i+1) % line.length)*0.59,
      };
      // Martian miners release bombs at the bottom of each dive.
      if (this.stage === 1 && !boss) enemy.cd = enemy.firstDrop;
      this.path(enemy, 0);
      this.enemies.push(enemy);
    }
    this.emit('wave', this.player, this.wave);
  }

  path(e, dt) {
    const { x, y, z, slot, phase } = e;
    const t = this.waveAge;
    const dive = this.wave === 1 ? 0 : Math.max(0, 1 - t/1.7)**2;
    if (e.type === 'boss') {
      // Ease into the second approach instead of teleporting at half hull.
      const elapsed = e.enraged ? t-e.transition : 0;
      const push = Math.min(1,elapsed/1.2);
      if (this.stage === 0) {
        e.x = 8*Math.sin(t*0.6) + push*3*Math.sin(2*elapsed);
        e.y = 4 + 4*Math.cos(t*0.72);
        e.z = -90 - 9*Math.sin(t*0.75) + push*16;
      } else if (this.stage === 1) {
        e.x = 5*Math.sin(t*0.53);
        e.y = 7 + 3*Math.cos(t*0.56) - push*6*Math.sin(elapsed*1.4);
        e.z = -97 + 5*Math.cos(t*0.56) + push*(14+10*Math.sin(elapsed*1.4));
      } else {
        const angle = t*0.64 + elapsed*0.55;
        e.x = 6*Math.cos(angle);
        e.y = 5 + 5*Math.sin(angle);
        e.z = -86 - 6*Math.cos(angle*1.6) + push*16;
      }
      e.z -= dive*120;
    } else if (e.escort) {
      // Hold a clear firing lane for the capital ship, even during its rush.
      const a = 1.1*t + e.phase;
      e.x = slot*(32 + Math.sin(a)) + (this.stage === 0 ? 5*Math.sin(t*0.6) : 0);
      e.y = 3 + 9*Math.cos(a);
      e.z = -56 - 8*Math.sin(a) - dive*100;
    } else if (this.stage === 1) {
      // A stepped line of independent bombing runs. Lateral spacing is
      // wider than two armored hulls even when two ships climb together.
      const cycle = e.interval*this.level.interval*1.15;
      const drop = ((1 + Math.cos(TAU*(t-e.firstDrop)/cycle))*0.5)**2;
      e.x = slot*28 + 4*Math.sin(t*0.73);
      e.y = 11 - 16*drop + 2*Math.sin(t+phase);
      e.z = -103 + 46*drop - dive*86;
    } else if (this.stage === 2) {
      // One inclined, rotating ring, with the low ship darting forward.
      const a = e.orbit + t*(this.wave%2 ? 0.85 : -0.92);
      const dart = ((1-Math.sin(a))*0.5)**4;
      e.x = (22 + 15*dive)*Math.cos(a);
      e.y = 3 + (13 + 8*dive)*Math.sin(a);
      e.z = -99 + 40*dart + 7*Math.cos(a) - dive*108;
    } else {
      const fast = e.type === 'fighter';
      const turn = t * (fast ? 0.96 : 0.58);
      // Adjacent slots occupy separate depth bands. A shared sweep keeps the
      // formation together as individual fighters break out of line.
      const side = e.index % 2 ? -1 : 1;
      const sweep = 8*Math.sin(0.80*t);
      e.x = slot*20 + sweep + Math.sin(turn + phase)*(fast ? 4 : 3) + dive*slot*17;
      e.y = 2 + side*6 + Math.cos(1.15*turn + phase)*(fast ? 7 : 5) + dive*side*11;
      e.z = -93 - side*17 - 9*Math.cos(turn*0.65 + phase) - 10*Math.sin(0.62*t) - dive*115;
      // Open with a clear target above the nose and two wider wingmen.
      if (this.wave === 1 && t < 5) {
        const entry = (1-t/5)**2;
        e.x += (slot*32 - e.x)*entry;
        e.y += ((Math.abs(slot) < 0.5 ? 7 : slot*7+2) - e.y)*entry;
        e.z += ((Math.abs(slot) < 0.5 ? -73 : -96) - e.z)*entry;
      }
    }
    if (dt) {
      e.vx = (e.x-x)/dt;
      e.vy = (e.y-y)/dt;
      e.vz = (e.z-z)/dt;
    }
  }

  move(dt, input) {
    const p = this.player;
    for (const k of ['invuln','rollCd','missileCd','fireCd','regenDelay','energyDelay','specialCd','specialLeft']) {
      p[k] = p[k] <= dt+1e-8 ? 0 : p[k]-dt;
    }
    if (!p.regenDelay) p.shield = Math.min(p.maxShield, p.shield + 8*dt);
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0) p.reload = ++p.missiles < p.maxMissiles ? p.reloadTime : 0;
    }

    if (p.energy >= 25) p.depleted = false;
    const boost = !!input.boost && !p.depleted;
    if (boost) {
      if (!p.boosting) this.emit('boost', p);
      p.energy = Math.max(0, p.energy - dt*31);
      p.depleted = p.energy === 0;
      p.energyDelay = 0.65;
    } else if (!p.energyDelay) p.energy = Math.min(100, p.energy + dt*16);
    p.boosting = boost;
    this.speed = approach(this.speed, this.ship.speed + (boost ? 43 : 0), 5, dt);
    this.distance += this.speed * dt;

    const x = input.x || 0, y = input.y || 0;
    if (input.roll && !p.rollCd) {
      p.rollDir = Math.sign(x) || (p.x > 0 ? -1 : 1);
      p.rollTime = p.invuln = ROLL;
      p.rollCd = 2.6;
      this.emit('roll', p, p.rollDir);
    }
    let offset = 0;
    if (p.rollTime > 0) {
      p.rollTime = Math.max(0, p.rollTime - dt);
      const t = 1 - p.rollTime / ROLL;
      p.roll = p.rollTime ? -p.rollDir * TAU * t*t*(3 - 2*t) : 0;
      offset = p.rollDir * 26 * Math.sin(Math.PI*t);
    }
    const speed = this.ship.strafe * (boost ? 1.45 : 1) / Math.max(1, Math.hypot(x,y));
    p.vx = approach(p.vx, x*speed, 9, dt);
    p.vy = approach(p.vy, y*speed, 9, dt);
    p.x = clamp(p.x + (p.vx + offset)*dt, -27, 27);
    p.y = clamp(p.y + p.vy*dt, -16, 16);
    if (Math.abs(p.x) === 27) p.vx = 0;
    if (Math.abs(p.y) === 16) p.vy = 0;
  }

  lock() {
    const p = this.player;
    let laser = Infinity, missile = Infinity;
    const previous = p.target;
    p.target = p.missileTarget = null;
    for (const e of this.enemies) {
      const off = Math.hypot(e.x-p.x, (e.y-p.y)*1.15);
      const edge = off - e.r*0.65 - (previous === e.id ? 2 : 0);
      const rank = edge - e.z*0.028;
      const range = this.ship.weapon === 'rail' ? 280 : 215;
      if (e.z > -range && edge < (5 - e.z*0.085)*this.level.lock && rank < laser) {
        p.target = e.id;
        laser = rank;
      }
      if (e.z > -270 && edge < 14 - e.z*0.43 && rank < missile) {
        p.missileTarget = e.id;
        missile = rank;
      }
    }
    if (p.target !== null) p.missileTarget = p.target;
  }

  hit(e, value, weapon) {
    e.hp = Math.max(0, e.hp - value);
    e.flash = 1;
    this.emit('hit', e, value, weapon);
    if (e.type === 'boss' && !e.enraged && e.hp <= e.maxHp*0.5) {
      e.enraged = true;
      e.transition = this.waveAge;
      if (!e.lances) e.cd = Math.min(e.cd,0.6);
      this.emit('phase',e,2);
    }
    if (!e.hp) {
      this.score += e.points;
      this.kills++;
      this.emit('kill', e, e.points, weapon);
      this.enemies.splice(this.enemies.indexOf(e), 1);
      this.lock();
    }
  }

  ray(kind, source, end, life) {
    const {x,y,z} = end;
    this.events.push({type:'ray',kind,life,x,y,z,
      from:[source.x,source.y,source.z],to:[x,y,z]});
  }

  // Chain by physical distance, without revisiting a ship. The storm's
  // leader receives extra damage and can bridge gaps across the whole wave.
  chain(origin, first, storm) {
    const kind = storm ? 'storm' : 'arc';
    const available = this.enemies.slice();
    let source=origin, target=first;
    for (let i=0; target && (storm || i<3); i++) {
      this.ray(kind, source, target, storm ? 0.18 : 0.13);
      const damage = storm ? (i ? 23 : 52) : Math.round(primaries.arc.damage * 0.5**i);
      this.hit(target, damage, kind);
      available.splice(available.indexOf(target),1);
      source = target;
      target = null;
      let range = storm ? Infinity : 55;
      for (const e of available) {
        const d = distance(source,e);
        if (d < range) {
          target = e;
          range = d;
        }
      }
    }
  }

  primary() {
    const p = this.player, weapon = this.ship.weapon;
    const spec = primaries[weapon];
    const target = this.enemies.find(e => e.id === p.target);
    p.fireCd = spec.interval;
    this.emit('fire', {...p,type:weapon});
    if (weapon === 'arc' || weapon === 'rail') {
      const muzzle = {x:p.x,y:p.y,z:-5};
      if (weapon === 'arc' && target) this.chain(muzzle, target, false);
      else {
        this.ray(weapon, muzzle, target || {...muzzle,z:-270}, weapon === 'rail' ? 0.18 : 0.13);
        if (target) this.hit(target, spec.damage, weapon);
      }
      return;
    }
    // Alternating barrels for the rotary cannon, paired banks for pulse
    // and scatter shots, a single central launch tube for the plasma orb.
    for (let i=0; i<spec.count; i++) {
      const side = spec.count === 1 ? this.barrel : i%2 ? 1 : -1;
      const offset = weapon === 'plasma' ? 0 : side*3.2;
      const x = p.x + offset*Math.cos(p.roll), y = p.y + offset*Math.sin(p.roll);
      const z = offset ? -3 : -5, vz = -spec.speed;
      const eta = target ? (target.z-z)/(vz-target.vz) : 0;
      let vx = target ? (target.x-x)/eta + target.vx*0.85 : 0;
      let vy = target ? (target.y-y)/eta + target.vy*0.85 : 0;
      if (weapon === 'scatter') {
        const angle = (i>>1)*Math.PI/2 + (i>=4 ? Math.PI/4 : 0) + (side<0 ? Math.PI : 0);
        const spread = (i<4 ? 0.018 : 0.051)*spec.speed;
        vx += Math.cos(angle)*spread;
        vy += Math.sin(angle)*spread;
      }
      this.shots.push({ id:this.nextId++, type:'laser', weapon, side, age:0,
        x,y,z,vx,vy,vz, r:spec.r, damage:spec.damage });
    }
    this.barrel *= -1;
  }

  special(activate) {
    const p = this.player, kind = this.ship.special, spec = abilities[kind];
    if (activate && !p.specialCd && this.enemies.length) {
      p.specialCd = p.specialMax;
      p.specialLeft = spec.duration;
      this.pulses = 0;
      this.focus = p.missileTarget;
      this.emit('special',{...p,type:kind});
    }
    if (!p.specialLeft) return;
    const age = spec.duration - p.specialLeft;
    p.charge = age < spec.delay ? age/spec.delay : 0;
    if (this.pulses>=spec.count || age+1e-8 < spec.delay+this.pulses*spec.interval) return;
    const index=this.pulses++;
    const target = this.enemies.find(e=>e.id===this.focus)
      || this.enemies.find(e=>e.id===p.missileTarget) || this.enemies[0];
    if (target) this.focus = target.id;
    const effect = ({x,y,z},r,life) => {
      this.events.push({type:'ability',kind,index,x,y,z,r,life});
    };

    // Unlike a tracking beam, both area attacks reserve a fixed point.
    // The blast still occurs if the original lock has already been killed.
    if (kind==='inferno') {
      if (!index) this.burn={x:target.x,y:target.y,z:target.z};
      effect(this.burn,32,0.55);
      for (const e of this.enemies.slice()) {
        if (distance(e,this.burn)<=32+e.r) this.hit(e,54,kind);
      }
    } else if (kind==='vortex') {
      if (!index) {
        this.vortex={x:target.x,y:target.y,z:Math.max(-116,target.z),stored:0};
        effect(this.vortex,62,1.8);
      } else {
        const center=this.vortex;
        this.vortex=null;
        effect(center,62,0.55);
        this.shots=this.shots.filter(s=>s.type!=='enemy' || distance(s,center)>62);
        for (const e of this.enemies.slice()) {
          if (distance(e,center)<=62+e.r) {
            this.hit(e,(e===target ? 204 : 86)+Math.min(48,center.stored*8),kind);
          }
        }
      }
    } else if (target) {
      const muzzle = {x:p.x,y:p.y,z:-5};
      if (kind==='beam') {
        this.ray(kind,muzzle,target,0.1);
        this.hit(target,17,kind);
      } else if (kind==='storm') {
        this.chain(muzzle,target,true);
      } else if (kind==='swarm' || kind==='barrage') {
        salvo(this,kind,index);
      } else if (kind==='orbital') {
        effect(target,12,0.36);
        this.hit(target,108,kind);
      } else if (kind==='emp') {
        effect({x:p.x,y:p.y,z:-45},230,1.4);
        this.shots=this.shots.filter(s=>s.type!=='enemy');
        this.jamUntil=this.time+spec.duration;
        for (const e of this.enemies.slice()) {
          e.lances=null;
          e.windup=0;
          this.hit(e,e.type==='boss' ? 158 : 78,kind);
        }
      } else if (kind==='cross') {
        effect(target,28,0.48);
        const slope=index%2 ? -1 : 1;
        for (const e of this.enemies.slice()) {
          const offset=Math.abs((e.y-target.y)-slope*(e.x-target.x));
          if (distance(e,target)<=28+e.r && offset<e.r+5) this.hit(e,79,kind);
        }
      }
    }
  }

  shoot(input) {
    const p = this.player;
    this.special(input.special);
    if (input.fire && !p.fireCd) this.primary();
    if (input.missile && !p.missileCd && p.missiles && p.missileTarget !== null) {
      fireMissile(this);
      p.missiles--;
      p.missileCd = 0.7;
      if (!p.reload) p.reload = p.reloadTime;
    }
  }

  enemyShot(weapon, origin, tx, ty, vz, damage, r) {
    const {x,y,z} = origin;
    const eta = -z/vz;
    const shot = {
      id:this.nextId++, type:'enemy', weapon, age:0, x,y,z,
      vx:(tx-x)/eta, vy:(ty-y)/eta, vz, r, damage:Math.round(damage*this.level.damage),
    };
    this.shots.push(shot);
    return shot;
  }

  intercept(e, tx, ty) {
    const boss = e.type === 'boss';
    const angle = e.volley%2 ? Math.PI/2 : 0;
    // The command ship opens with alternating fans. In the second phase,
    // crossed diagonals leave four wedges of safe space between the arms.
    const fan = (theta, radius, center) => {
      for (let i=-radius; i<=radius; i++) {
        if (!center && !i) continue;
        const origin = {x:e.x + i*e.r*0.35,y:e.y,z:e.z + e.r*0.4};
        this.enemyShot('bolt',origin, tx+9*i*Math.cos(theta),ty+9*i*Math.sin(theta),
          this.level.speed+(boss ? 8 : 0),e.damage,boss ? 1.2 : 0.8);
      }
    };
    if (e.enraged) {
      fan(Math.PI/4,2,true);
      fan(-Math.PI/4,2,false);
    } else if (boss) fan(angle,1,true);
    else if (e.type === 'heavy') fan(angle,1,false);
    else fan(0,0,true);
    return e.interval*(e.enraged ? 0.79 : 1)*(0.86 + this.random()*0.28);
  }

  bombard(e, tx, ty) {
    const boss = e.type === 'boss';
    const columns = boss ? 3 : e.type === 'heavy' ? 2 : 1;
    for (let row=0; row<(e.enraged ? 2 : 1); row++) {
      for (let i=0; i<columns; i++) {
        const lane = i - Math.floor(columns/2);
        const slot = i - (columns-1)*0.5;
        const origin = {x:e.x+slot*e.r*0.76,y:e.y-1,z:e.z+2};
        const x = tx + lane*12 + row*6;
        const y = ty + row*(e.volley%2 ? -5 : 5);
        const vz = this.level.speed*(row ? 0.51 : 0.74);
        const bomb = this.enemyShot('bomb',origin,x,y,vz,e.damage,1.8);
        // A ballistic arc carries the shell over the target. Its fragments
        // continue toward fixed coordinates, never re-aim at the player.
        bomb.vy += 17;
        bomb.gravity = 34*vz/-origin.z;
        bomb.fuse = -origin.z/vz*0.54;
        bomb.tx = x;
        bomb.ty = y;
        bomb.vertical = boss || e.volley%2===0;
      }
    }
    return boss ? (e.enraged ? 2.25 : 2.55) : e.interval*1.15;
  }

  split(bomb) {
    for (const spread of [-8,0,8]) {
      const tx = bomb.tx + (bomb.vertical ? 0 : spread);
      const ty = bomb.ty + (bomb.vertical ? spread : 0);
      this.enemyShot('shard',bomb,tx,ty,bomb.vz*1.24,bomb.damage/this.level.damage,0.9);
    }
    this.emit('split',{...bomb,type:'bomb'});
  }

  prism(e, tx, ty) {
    const boss = e.type === 'boss';
    const count = boss ? (e.enraged ? 7 : 5) : e.type === 'heavy' ? 2 : 1;
    for (let i=0; i<count; i++) {
      const a = TAU*i/Math.max(1,count-1) + e.volley*0.7;
      const width = i ? e.r*0.67 : 0;
      const spread = i ? 11 : 0;
      const origin = {x:e.x + width*Math.cos(a), y:e.y + width*Math.sin(a), z:e.z+1};
      const x = tx + spread*Math.cos(a), y = ty + spread*Math.sin(a);
      const s = this.enemyShot('spiral',origin,x,y,this.level.speed*0.8,e.damage*0.8,1.02);
      Object.assign(s,{angle:a,origin,tx:x,ty:y,dx:x-this.player.x,dy:y-this.player.y,eta:-s.z/s.vz});
    }
  }

  barrage(e) {
    const p = this.player;
    // The warning and actual lances share the exact same line. At launch
    // there is still flight time left to dodge by rolling or strafing.
    if (e.lances) {
      for (const line of e.lances) {
        this.enemyShot('lance',line,line.tx,line.ty,this.level.speed*1.7,e.damage,1.1);
      }
      e.lances = null;
      e.cd = this.level.interval*(e.enraged ? 0.76 : 1.12);
    } else {
      const error = this.level.accuracy;
      const lead = this.difficulty === 2 && e.volley%2 ? 0.55 : 0.12;
      const tx = clamp(p.x + p.vx*lead, -27, 27) + error*(this.random()*2-1);
      const ty = clamp(p.y + p.vy*lead, -16, 16) + error*(this.random()*2-1);
      if (this.stage === 0) e.cd = this.intercept(e,tx,ty)*this.level.interval;
      if (this.stage === 1) e.cd = this.bombard(e,tx,ty)*this.level.interval;
      if (this.stage === 2) {
        const boss = e.type === 'boss';
        const charge = (boss && (e.enraged || e.volley%2)) || (e.type==='heavy' && e.volley%2);
        if (!charge || e.enraged) this.prism(e,tx,ty);
        if (charge) {
          e.lances = [];
          for (const offset of e.enraged ? [-12,0,12] : [0]) {
            const line = {x:e.x,y:e.y,z:e.z+1,tx:tx+offset,ty};
            e.lances.push(line);
            this.ray('warning',line,{x:line.tx,y:line.ty,z:0},0.75);
          }
          e.cd = 0.75;
          if (!e.enraged) return;
        } else e.cd = e.interval*this.level.interval;
      }
    }
    e.volley++;
    this.emit('enemyFire', e);
  }

  guideEnemyShot(s, dt) {
    if (s.weapon==='bomb') s.vy -= s.gravity*dt;
    if (s.weapon!=='spiral' || s.z>=0) return;
    const f = s.age/s.eta;
    // The spinning bolts can only steer through the first half of the trip.
    // The contracting helix reaches its center at the player's plane.
    if (f < 0.55) {
      s.tx = approach(s.tx,this.player.x+s.dx,1.2,dt);
      s.ty = approach(s.ty,this.player.y+s.dy,1.2,dt);
    }
    const a = s.angle + f*TAU;
    const width = 6*Math.sin(Math.PI*f)**2;
    s.vx = (s.origin.x + (s.tx-s.origin.x)*f + width*Math.cos(a)-s.x)/dt;
    s.vy = (s.origin.y + (s.ty-s.origin.y)*f + width*Math.sin(a)-s.y)/dt;
  }

  damage(value, source, pierce=0) {
    const p = this.player;
    // Enemy i-frames absorb a salvo, not a scheduled environmental hit.
    // A timed roll protects against both.
    if (p.rollTime || (p.invuln && !pierce)) return;
    const amount = p.boosting ? Math.ceil(value*0.6) : value;
    const blocked = Math.min(p.shield, amount - Math.ceil(amount*pierce));
    const hullLoss = Math.min(p.hull, amount - blocked);
    p.hull -= hullLoss;
    p.shield -= blocked;
    if (pierce) this.weatherDamage += hullLoss;
    p.regenDelay = 3.8;
    p.invuln = 0.42;
    this.events.push({type:'damage',kind:source,x:p.x,y:p.y,z:p.z,value:amount,hullLoss});
    this.lastDamage = source;
    if (!p.hull) {
      this.status = 'lost';
      this.emit('lose', p, this.score);
    }
  }

  flyShots(dt) {
    const p = this.player;
    for (let i=this.shots.length-1; i>=0; i--) {
      const s = this.shots[i];
      s.age = (s.age || 0) + dt;
      if (s.type === 'missile') {
        if (advanceMissile(this,s,dt,intersects)) this.shots.splice(i,1);
        continue;
      }
      if (s.type === 'enemy') {
        // A captured bomb cannot split, and a guided shot cannot steer
        // itself back out of the vortex. Weather and rocks are unaffected.
        const c=this.vortex;
        if (c && distance(s,c)<=62) {
          const dx=c.x-s.x, dy=c.y-s.y;
          if (distance(s,c)<3) {
            c.stored++;
            this.shots.splice(i,1);
          } else {
            s.vx=5*dx-4*dy;
            s.vy=5*dy+4*dx;
            s.vz=5*(c.z-s.z);
            s.x+=s.vx*dt;
            s.y+=s.vy*dt;
            s.z+=s.vz*dt;
          }
          continue;
        }
        this.guideEnemyShot(s,dt);
      }
      s.x += s.vx*dt;
      s.y += s.vy*dt;
      s.z += s.vz*dt;
      let spent = s.z < -300 || s.z > 22;
      if (s.type === 'enemy') {
        if (s.weapon==='bomb' && s.age>=s.fuse) {
          this.split(s);
          spent = true;
        } else if (intersects(s, p, 3.1+s.r, 1.45+s.r, 3.5+s.r, dt)) {
          this.damage(s.damage,'enemy');
          spent = true;
        }
      } else {
        for (const e of this.enemies) {
          if (!intersects(s,e,e.r+s.r,e.r*0.75+s.r,e.r+s.r,dt)) continue;
          this.hit(e, s.damage, s.weapon);
          if (s.weapon === 'plasma') {
            for (const other of this.enemies.slice()) {
              if (other !== e && distance(e,other) < 35) this.hit(other,26,s.weapon);
            }
          }
          spent = true;
          break;
        }
      }
      if (spent) this.shots.splice(i,1);
      if (this.status !== 'playing') return;
    }
  }

  debris(dt) {
    const p = this.player;
    this.rockTimer -= dt;
    if (this.rockTimer <= 0 && !this.waveTimer) {
      const r = 4.2 + this.random()*3;
      const x = clamp(p.x + this.random()*20 - 10, -28, 28);
      const y = clamp(p.y + this.random()*14 - 7, -16, 16);
      this.rocks.push({ id:this.nextId++, x,y,z:-188,r, danger:false });
      this.rockTimer = [6.8,3.7,5.6][this.stage] + this.random()*1.5;
    }
    for (let i=this.rocks.length-1; i>=0; i--) {
      const rock = this.rocks[i];
      rock.z += this.speed*dt;
      rock.danger = Math.hypot(p.x-rock.x, p.y-rock.y) < rock.r+2;
      if (rock.danger && Math.abs(rock.z) < rock.r+1) {
        this.rocks.splice(i,1);
        this.damage(Math.round(32*this.level.damage),'rock');
        if (this.status !== 'playing') return;
      } else if (rock.z > 10) this.rocks.splice(i,1);
    }
    for (let i=this.pickups.length-1; i>=0; i--) {
      const item = this.pickups[i];
      item.z += this.speed*dt;
      if (Math.hypot(p.x-item.x,p.y-item.y,item.z) < item.r+4) {
        this.pickups.splice(i,1);
        p.shield = Math.min(p.maxShield, p.shield+40);
        p.hull = Math.min(p.maxHull, p.hull+25);
        p.missiles = Math.min(p.maxMissiles, p.missiles+1);
        if (p.missiles === p.maxMissiles) p.reload = 0;
        this.score += 100;
        this.emit('pickup', item, 100);
      } else if (item.z > 10) this.pickups.splice(i,1);
    }
  }

  nextWave(dt) {
    if (this.enemies.length) return;
    if (this.wave === this.waves) {
      this.status = 'won';
      this.emit('win', this.player, this.score);
    } else if (!this.waveTimer) {
      this.waveTimer = TURNAROUND;
      this.pickups.push({
        id:this.nextId++, type:'supply', r:2.7,
        x:this.player.x*0.45, y:this.player.y*0.45, z:-120,
      });
    } else {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      if (!this.waveTimer) this.spawnWave();
    }
  }

  step(dt, input={}) {
    if (this.status !== 'playing' || dt <= 0) return;
    this.time += dt;
    this.waveAge += dt;
    this.move(dt, input);
    for (const e of this.enemies) {
      this.path(e, dt);
      e.flash = Math.max(0, e.flash - dt*12);
      if (this.time < this.jamUntil) continue;
      e.cd -= dt;
      if (e.cd <= 0) this.barrage(e);
      e.windup = Math.max(0, 1 - e.cd/0.52);
    }
    this.lock();
    this.shoot(input);
    this.flyShots(dt);
    if (this.status !== 'playing') return;
    advanceWeather(this,dt);
    if (this.status !== 'playing') return;
    this.debris(dt);
    if (this.status !== 'playing') return;
    this.nextWave(dt);
    this.lock();
  }
}
