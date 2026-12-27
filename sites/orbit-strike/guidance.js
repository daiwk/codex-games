// K ordnance and the two physical missile salvos share launch and collision
// rules. Flight time is derived from distance at motor ignition, in seconds.
const types = {
  twin:    { damage:65,  speed:167 },
  viper:   { damage:124, speed:212 },
  torpedo: { damage:118, speed:125 },
  sabre:   { damage:144, speed:382 },
  volt:    { damage:104, speed:164 },
  warp:    { damage:136, speed:138 },
  cluster: { damage:36,  speed:157 },
  helix:   { damage:132, speed:152 },
  razor:   { damage:104, speed:176 },
  swarm:   { damage:42,  speed:156 },
  barrage: { damage:27,  speed:137 },
};
const {sin,cos,PI,hypot} = Math;
const distance = (a,b) => hypot(a.x-b.x,a.y-b.y,a.z-b.z);

function launch(game, target, side, weapon, special=false, lane=0) {
  const p=game.player;
  const x=p.x + 4.6*side*cos(p.roll), y=p.y + 0.4 + 4.6*side*sin(p.roll);
  const shot = {
    id:game.nextId++, type:'missile', target, side, special, age:0,
    weapon, x,y,z:0.6, vx:side*(17+lane*2), vy:10+lane*3, vz:-6,
    lane, r:1.2, damage:types[weapon].damage, struck:[],
  };
  game.shots.push(shot);
  return shot;
}

export function fireMissile(game) {
  const p=game.player, weapon=game.ship.missile;
  const side=game.pylon;
  game.pylon*=-1;
  const shot=launch(game,p.missileTarget,side,weapon);
  if (weapon==='twin') launch(game,p.missileTarget,-side,weapon);
  game.events.push({type:'missile',kind:weapon,x:shot.x,y:shot.y,z:shot.z,id:shot.id,side});
}

export function salvo(game, weapon, wave) {
  const enemies=game.enemies.slice().sort((a,b) => a.x-b.x);
  for (const side of [-1,1]) {
    if (weapon==='swarm') {
      const index=wave%enemies.length;
      const target=enemies[side<0 ? index : enemies.length-1-index];
      launch(game,target.id,side,weapon,true,wave);
    } else {
      // Each four-rocket row traverses the formation from left to right.
      for (let lane=0; lane<2; lane++) {
        const index=(wave+lane+(side>0 ? 2 : 0))%enemies.length;
        launch(game,enemies[index].id,side,weapon,true,lane*2+wave);
      }
    }
  }
}

function nearest(enemies, from, exclude, limit=Infinity) {
  let result;
  for (const e of enemies) {
    if (exclude.includes(e.id)) continue;
    const d=distance(e,from);
    if (d<limit) {
      result=e;
      limit=d;
    }
  }
  return result;
}

function ignite(s,target) {
  const speed=types[s.weapon].speed;
  const duration = Math.max(s.weapon==='sabre' ? 0.18 : 0.33,
    Math.min(1.35, distance(s,target)/speed+0.06));
  s.leg={x:s.x,y:s.y,z:s.z, vx:s.vx,vy:s.vy,vz:s.vz, start:s.age, duration};
  s.target=target.id;
}

function scatter(game,parent,target) {
  const others=game.enemies.filter(e=>e!==target);
  for (let i=0; i<4; i++) {
    const angle=i*PI/2;
    const child={
      ...parent,id:game.nextId++,child:true,age:0,lane:i,
      vx:42*cos(angle),vy:42*sin(angle),vz:-90,r:0.8,struck:[],
    };
    const e = i<2 || !others.length ? target : others[(i-2)%others.length];
    ignite(child,e);
    game.shots.push(child);
  }
}

function guide(game,s,dt) {
  // Slow lateral ejection exposes the full profile of the missile. The
  // motor fires only after the round has cleared the wing and the pilot.
  if (!s.child && s.age <= (s.special ? 0.18 : s.weapon==='sabre' ? 0.40 : 0.30)) {
    s.vx=s.side*(17+2*s.lane)+game.player.vx*0.75;
    s.vy=10+3*s.lane+game.player.vy*0.75;
    return;
  }
  if (s.weapon==='sabre' && s.struck.length) return;
  const previous=game.enemies.find(e=>e.id===s.target);
  const target=previous || nearest(game.enemies,s,s.struck);
  if (!target) {
    s.vz=-180;
    return;
  }
  if (!previous || !s.leg) ignite(s,target);
  if (s.weapon==='warp' && !s.warped && s.age>=0.48) {
    s.warped=true;
    s.x=target.x-23*s.side;
    s.y=target.y+7;
    s.z=target.z+18;
    s.vx=s.side*62;
    s.vy=-10;
    s.vz=-35;
    ignite(s,target);
  }
  const a=s.leg;
  const t=Math.min(1,(s.age-a.start+dt)/a.duration);
  if (s.weapon==='cluster' && !s.child && t>=0.47) {
    scatter(game,s,target);
    return true;
  }

  // The initial tangent follows the ejector. All lateral excursions die
  // away by contact, even as the lock moves during the approach.
  const q=t*t*(2-t), tangent=a.duration*t*(1-t)**2;
  const arc=sin(PI*t)**2;
  let x=a.x+(target.x-a.x)*q+a.vx*tangent;
  let y=a.y+(target.y-a.y)*q+a.vy*tangent;
  const z=a.z+(target.z-a.z)*q+a.vz*tangent;
  const angle=PI*t*3;
  switch (s.weapon) {
    case 'viper':
      x+=s.side*9*arc*cos(angle);
      y+=2*arc*sin(angle);
      break;
    case 'helix':
      x+=s.side*9*arc*cos(angle);
      y+=9*arc*sin(angle);
      break;
    case 'cluster':
      x+=s.child ? 7*arc*cos(s.lane*PI/2) : 0;
      y+=s.child ? 7*arc*sin(s.lane*PI/2) : 6*arc;
      break;
    case 'sabre': break;
    case 'torpedo': y+=12*arc; break;
    case 'barrage':
      x+=s.side*(3+s.lane*3)*arc;
      y+=(12+s.lane*2)*arc;
      break;
    case 'swarm':
      x+=s.side*(15-s.lane*3)*arc;
      y+=(4+s.lane*5)*arc;
      break;
    case 'razor':
      x+=s.side*(s.bounced ? -10 : 7)*arc;
      y+=s.bounced ? 9*arc : 2*arc;
      break;
    default:
      x+=s.side*6*arc;
      y+=4*arc;
  }
  s.vx=(x-s.x)/dt;
  s.vy=(y-s.y)/dt;
  s.vz=(z-s.z)/dt;
}

// Report a separate detonation for each physical impact. An electrical
// jump or a blast may damage multiple ships without extra detonations.
function impact(game,s,target) {
  const kind=s.weapon;
  const r=kind==='torpedo' ? 34 : kind==='barrage' ? 19 : 7;
  s.struck.push(target.id);
  game.events.push({type:'detonate',kind,id:s.id,special:s.special,
    x:s.x,y:s.y,z:s.z,r,life:0.45});
  const armor=kind==='sabre' && target.type!=='fighter';
  game.hit(target,s.damage+(armor ? 22 : 0),kind);
  if (kind==='torpedo' || kind==='barrage') {
    for (const e of game.enemies.slice()) {
      if (e!==target && distance(e,target)<=r) game.hit(e,kind==='torpedo' ? 46 : 8,kind);
    }
  }
  if (kind==='volt') {
    let source=target;
    for (const dmg of [39,21]) {
      const e=nearest(game.enemies,source,s.struck,60);
      if (!e) break;
      s.struck.push(e.id);
      game.ray('arc',source,e,0.18);
      game.hit(e,dmg,kind);
      source=e;
    }
  }
  if (kind==='sabre') {
    // Keep the impact tangent, not the old homing lock. A ship farther
    // down this exact line can be penetrated once as well.
    s.damage=98;
    return false;
  }
  if (kind==='razor' && !s.bounced) {
    const second=nearest(game.enemies,target,s.struck,90);
    if (second) {
      s.bounced=true;
      s.damage=72;
      ignite(s,second);
      return false;
    }
  }
  return true;
}

export function advanceMissile(game,s,dt,intersects) {
  if (guide(game,s,dt)) return true;
  s.x+=s.vx*dt;
  s.y+=s.vy*dt;
  s.z+=s.vz*dt;
  if (s.z < -310 || s.z > 28 || s.age > 3.2) return true;
  for (const e of game.enemies) {
    if (s.struck.includes(e.id)) continue;
    if (intersects(s,e,e.r+s.r,e.r*0.75+s.r,e.r+s.r,dt)) return impact(game,s,e);
  }
  return false;
}
