import {clamp,starts,track} from './track.js';

export const levels=[
  {id:'easy',name:'简单',pace:-4.3,look:54,skill:.37,interval:5.6,error:1.95,shot:2,impact:.45},
  {id:'normal',name:'普通',pace:0,look:77,skill:.65,interval:3.4,error:1.05,shot:3,impact:.64},
  {id:'hard',name:'困难',pace:2.5,look:101,skill:.92,interval:1.95,error:.47,shot:4,impact:.85}
];
export const magazine=5, reloadTime=2.4;
const travel=145, range=95;
// The three lanes leave a clear way past every obstacle. A pad belongs to
// the road, so using it never deprives a following driver of the same choice.
const routes=starts.map((begin,sector)=>{
  const pads=[];
  const place=(u,lane,kind)=>pads.push({s:begin+u,x:lane*3.65,kind,width:3.3,length:kind==='boost'?11:3.4});
  const lines=[0,1,-1,-1,0,1,0,-1,1,0,1,-1,0,1,-1,1,0,-1,0,1,0];
  for(let n=0;n<lines.length;n++) {
    const s=n===0?155:150+n*249+Math.round(31*Math.sin(3.7*n+sector));
    const lane=n===0?0:lines[(n+sector*4)%lines.length];
    if(n%3!==1)place(s,lane,'boost');
    if(n%3!==2)place(s,n%3===1?lane:lane===0?(n%2?1:-1):-lane,'bump');
  }
  return pads;
});
const tour=routes.flat();
export const padsFor=stage=>stage===starts.length?tour:routes[stage];
export function equipment(){
  return {hp:100,hurt:0,harm:'',lastLoss:0,contactGuard:0,repairs:0,lastRepair:0,repairTime:0,
    wrecked:false,wreckTime:0,wreckSpeed:0,bonus:0,bump:0,muzzle:0,impact:0,guard:0,cooldown:0,reload:0,ammo:magazine,
    shotsFired:0,hits:0,taken:0,bonuses:0,bumps:0,padIndex:0,hitFlash:0};
}
// Bullet immunity is separate from collisions and storm hazards. Once a car
// rolls it cannot be healed, pushed by other racers or hit a second time.
export function hurt(car,amount,reason) {
  if(car.wrecked||amount<=0)return 0;
  const loss=Math.min(car.hp,Math.round(amount));
  if(!loss)return 0;
  car.hp-=loss;car.lastLoss=loss;car.harm=reason;car.hurt=.65;
  if(!car.hp) {
    car.wrecked=true;car.wreckSpeed=car.speed;car.speed=0;
    car.boost=false;car.bonus=car.muzzle=car.burstTime=0;
  }
  return loss;
}
export function repair(car,amount) {
  if(car.wrecked||car.hp>=100)return;
  car.lastRepair=Math.min(100-car.hp,amount);
  car.hp+=car.lastRepair;car.repairs+=car.lastRepair;car.repairTime=.9;
}
export function timers(car,dt) {
  for(const key of ['bonus','bump','muzzle','impact','guard','cooldown','hitFlash','hurt','contactGuard','repairTime'])
    if(car[key]>0)car[key]=Math.max(0,car[key]-dt);
  if(car.reload>0) {
    car.reload=Math.max(0,car.reload-dt);
    if(!car.reload)car.ammo=magazine;
  }
}
export function crossPads(car,pads) {
  if(car.wrecked)return;
  const front=car.s+1.6;
  while(car.padIndex<pads.length) {
    const p=pads[car.padIndex];
    if(front<p.s-p.length*.5)return;
    if(front>p.s+p.length*.5){car.padIndex++;continue;}
    if(Math.abs(car.x-p.x)<=p.width*.5+.17) {
      if(p.kind==='boost') {
        repair(car,8);
        car.bonuses++;car.bonus=1.8;car.speed=Math.min(car.burstTime?92:Math.max(79,car.speed),car.speed+8);
        car.charge=clamp(car.charge+.25);car.empty=false;
      } else {
        car.bumps++;car.bump=.5;car.bonus=0;car.speed*=.76;car.boost=false;
      }
      car.padIndex++;
    } else {
      // At a fork, check the neighbouring strip even while on the first
      // strip's longitudinal footprint.
      const next=pads[car.padIndex+1];
      if(next?.s===p.s&&Math.abs(next.x-car.x)<=next.width*.5+.17&&front>=next.s-next.length*.5)
        car.padIndex++;
      else return;
    }
  }
}
// Consistent decisions per driver and row. More skilled drivers look
// farther ahead and change lanes for a greater fraction of opportunities.
export function racingLine(bot,g,i,line,blocked) {
  const level=levels[g.difficulty], p=g.pads[bot.padIndex];
  if(!p||p.s-bot.s>level.look||p.s<bot.s-1)return line;
  const choice=(Math.sin(p.s*1.21+i*4.5)*273.01)%1;
  if(Math.abs(choice)>level.skill)return line;
  if(p.kind==='boost'&&!blocked(p.x))return p.x;
  const bad=p.kind==='bump'?p:g.pads[bot.padIndex+1];
  if(bad?.s===p.s&&Math.abs(line-bad.x)<2.1) {
    const safe=[0,-3.65,3.65].filter(x=>Math.abs(x-bad.x)>2.1&&!blocked(x));
    safe.sort((a,b)=>Math.abs(a-bot.x)-Math.abs(b-bot.x));
    return safe[0]??line;
  }
  return line;
}
export function targetFor(car,field,end) {
  if(car.wrecked)return null;
  let target=null, best=Infinity;
  for(const other of field) {
    const ds=other.s-car.s, dx=Math.abs(other.x-car.x);
    if(other.wrecked||ds<4.3||ds>range||other.s>=end||dx>3.4+ds*.085||other.guard>0)continue;
    const score=ds+dx*3.3;
    if(score<best){best=score;target=other;}
  }
  return target;
}
function shoot(car,target,g,miss) {
  const s=car.s+2.25;
  let vx=0;
  if(target){
    const eta=Math.max(.045,(target.s-s)/(travel-target.speed));
    vx=clamp((target.x+target.side*Math.min(.45,eta)+miss-car.x)/eta,-32,32);
  }
  g.shots.push({owner:car.car,s,x:car.x,vx,life:1.48});
  car.shotsFired++;car.muzzle=.16;car.cooldown=.29;
  if(!--car.ammo)car.reload=reloadTime;
}
export function combat(g,field,fire,dt) {
  const level=levels[g.difficulty];
  if(fire&&!g.wrecked&&!g.reload&&!g.cooldown)shoot(g,targetFor(g,field,g.end),g,0);
  for(const [i,bot] of g.opponents.entries()){
    if(bot.wrecked)continue;
    bot.think=Math.max(0,bot.think-dt);
    if(bot.think||bot.reload||bot.cooldown||bot.s>=g.end)continue;
    const target=targetFor(bot,field,g.end);
    if(!target){bot.think=.19;continue;}
    const phase=i*1.92+bot.shotsFired*7.23+bot.s*.051;
    shoot(bot,target,g,Math.sin(phase)*level.error);
    bot.think=level.interval*(1+.18*Math.cos(phase));
  }
  // One projectile can affect only the first car in its path. At 120 Hz
  // even a stationary car spans several steps. Brief immunity prevents
  // repeated hits from pinning a driver in place.
  for(let i=g.shots.length-1;i>=0;i--){
    const shot=g.shots[i];
    shot.s+=travel*dt;shot.x+=shot.vx*dt;shot.life-=dt;
    let spent=shot.life<=0||shot.s>=g.end||Math.abs(shot.x)>6.45;
    if(!spent)for(const car of field){
      if(car.wrecked||car.car===shot.owner||Math.abs(car.s-shot.s)>2.28||Math.abs(car.x-shot.x)>1.1)continue;
      spent=true;
      if(!car.guard&&car.s<g.end){
        hurt(car,level.shot,'中弹');
        car.speed*=.84;car.taken++;car.impact=.38;car.impactOwner=shot.owner;car.guard=2.35;
        // An in-flight round can arrive after its shooter has crashed.
        const owner=g.car===shot.owner?g:g.opponents.find(o=>o.car===shot.owner);
        owner.hits++;owner.hitFlash=.58;
      }
      break;
    }
    if(spent)g.shots.splice(i,1);
  }
}
