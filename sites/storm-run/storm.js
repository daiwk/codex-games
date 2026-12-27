import {clamp,track,generator} from './track.js';
import {hurt} from './combat.js';

// One short-lived incident shared by the whole grid. The warning fixes its
// position and time. Changing lanes or braking cannot drag it with the player.
const types={
  bolt:{label:'雷击',reason:'雷击',radius:2.65,damage:14,drag:.8,push:2.4,duration:.72},
  vortex:{label:'风暴',reason:'卷入风暴',radius:2.88,damage:11,drag:.86,push:6.2,duration:1.35},
  rocks:{label:'落石',reason:'落石',radius:2.48,damage:9,drag:.9,push:3.3,duration:1.12}
};
// Cumulative rockfall / lightning weights. The remaining chance is a vortex.
const climates=[[.70,.96],[.43,.57],[.12,.4],[.19,.9]];
export function stormState(seed=Math.floor(Math.random()*4294967296)) {
  const random=generator(seed);
  return {seed:seed>>>0,count:0,next:5+random()*5,cursor:Math.floor(random()*4294967296),minS:0,active:null};
}

function summon(g,w) {
  // Advance one continuous stream per race, even on rejected placements.
  // A numeric cursor keeps pause snapshots serializable.
  const random=generator(w.cursor);
  const sector=Math.floor(g.s/track.stageLength);
  const delay=1.28-g.difficulty*.21+random()*.26;
  const s=g.s+Math.max(38,g.speed*(delay+.22)+3);
  const u=s-sector*track.stageLength;
  // Retry later instead of snapping a strike to the edge of a fixed feature.
  if(u<255||u>track.stageLength-185||
      g.gates.some(p=>Math.abs(p.s-s)<(p.kind==='block'?195:90))||
      g.pads.some(p=>Math.abs(p.s-s)<55)) {
    w.next=g.elapsed+.37+random()*1.12;
    w.cursor=Math.floor(random()*4294967296);
    return;
  }
  const [rock,bolt]=climates[sector],roll=random();
  const kind=roll<rock?'rocks':roll<bolt?'bolt':'vortex';
  const x=(random()<.5?-1:1)*(1.18+random()*2.75);
  w.active={id:++w.count,kind,...types[kind],x,s,hint:x>0?'← 靠左':'靠右 →',
    born:g.elapsed,delay,age:0,variation:random(),resolved:0};
  w.next=g.elapsed+4.9+(3-sector)*.85+random()*6.6;
  w.minS=s+225;
  w.cursor=Math.floor(random()*4294967296);
}

export function evadeStorm(bot,g,i,line,blocked) {
  const h=g.weather.active;
  if(!h||h.resolved&(1<<bot.car)||h.s<bot.s||h.s-bot.s>95+g.difficulty*12||
     Math.abs(line-h.x)>h.radius+.4)return line;
  if((i*7+Math.floor(h.s))%10>3+2.5*g.difficulty)return line;
  const safe=-Math.sign(h.x)*3.3;
  if(!blocked(safe))return safe;
  return Math.abs(h.x)>h.radius+.2&&!blocked(0)?0:line;
}

export function stormStep(g,field,dt) {
  const w=g.weather;
  if(!w.active&&g.speed>21&&g.s>=w.minS&&g.elapsed>=w.next)summon(g,w);
  const h=w.active;
  if(!h)return;
  h.age=g.elapsed-h.born;
  const live=h.age>=h.delay, expired=h.age>=h.delay+h.duration;
  if(expired) {
    if(!(h.resolved&(1<<g.car)))g.stormDodges++;
    w.active=g.hazard=null;
    return;
  }
  for(const car of field) {
    const bit=1<<car.car;
    if(car.wrecked||car.s>=g.end||h.resolved&bit)continue;
    const gap=h.s-car.s, dx=car.x-h.x;
    if(gap>3.2) {
      if(h.kind==='vortex'&&gap<55&&Math.abs(dx)<4)
        car.side-=dx*(1-gap/55)*clamp(car.speed/18)*dt*2;
      continue;
    }
    // A burst can clear the impact before it lands. A driver who brakes
    // outside its footprint can wait it out. Both use the same timer as VFX.
    if(gap< -3.2) {
      h.resolved|=bit;
      if(gap> -5)car.stormDodges++;
      continue;
    }
    if(!live)continue;
    h.resolved|=bit;
    if(Math.abs(dx)>h.radius) {
      car.stormDodges++;
      continue;
    }
    car.stormHits++;
    car.speed*=h.drag;
    car.side=clamp(car.side-Math.sign(h.x)*h.push,-13,13);
    car.bonus=0;
    car.boost=false;
    if(car===g) {
      g.burstTime=0;
      g.damage=1;
    }
    hurt(car,Math.round(h.damage*[.8,1,1.12][g.difficulty]),h.reason);
  }
  if(h.resolved&(1<<g.car)){g.hazard=null;return;}
  if(!g.hazard) {
    const {label,hint,kind,s,x,radius}=h;
    g.hazard={label,hint,kind,s,x,radius};
  }
  g.hazard.distance=Math.max(0,Math.round(h.s-g.s));
  g.hazard.threat=Math.abs(g.x-h.x)<=h.radius;
  g.hazard.seconds=Math.max(0,h.delay-h.age);
  g.hazard.live=live;
}
