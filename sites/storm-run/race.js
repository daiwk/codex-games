import {track, starts, clamp, mix} from './track.js';
import {conditions, wind} from './weather.js';
import {driftStep} from './drift.js';
import {stormState,stormStep,evadeStorm} from './storm.js';
import {chaseState,pursuitStep,evade,activateBurst} from './pursuit.js';
import {levels,equipment,timers,combat,padsFor,crossPads,racingLine,hurt,repair} from './combat.js';

const limit=5.18, carLength=4.61, carWidth=2.06, maxV=64;
const drivers=[
  {gap:10, lane: 3.45, launch: 9.65, cruise:63.1, corner:820},
  {gap:13, lane:-3.45, launch:10.15, cruise:65.3, corner:660},
  {gap:19, lane: 0.00, launch: 9.95, cruise:67.6, corner:990},
  {gap:25, lane: 3.55, launch:10.25, cruise:64.9, corner:760},
  {gap:29, lane:-3.40, launch: 9.50, cruise:63.7, corner:630},
  {gap:35, lane: 0.00, launch: 9.85, cruise:64.4, corner:910},
  {gap:42, lane: 3.65, launch:10.05, cruise:66.1, corner:730},
  {gap:46, lane:-3.60, launch: 9.75, cruise:65.5, corner:830},
  {gap:53, lane: 0.00, launch: 9.60, cruise:65.0, corner:720}
];
// The last 40 HP progressively affect steering, tyre grip and engine power.
const wear=car=>clamp(1-car.hp/40);

export function grid(stage,car=0,difficulty=1,pursuit=false,seed) {
  const s=starts[stage]??0;
  const end=stage===4?track.length:s+track.stageLength;
  const nextService=s+track.stageLength;
  return {mode:'menu',stage,car,difficulty,weather:stormState(seed),hazard:null,stormDodges:0,stormHits:0,...chaseState(stage,difficulty,pursuit),shots:[],pads:padsFor(stage),...equipment(),nextService,begin:s,end,s,x:0,side:0,speed:0,steer:0,gear:1,rpm:.15,
    time:0,elapsed:0,damage:0,peak:0,boost:false,charge:1,empty:false,skid:0,
    throttle:false,brake:false,rank:drivers.length+1,gust:0, ...conditions(s),
    opponents:drivers.map(({gap,lane},i)=>({
      ...equipment(),stormDodges:0,stormHits:0,nextService,gateIndex:0,think:1.55+i*.44,car:(car+i+1)%(drivers.length+1),s:s+gap,x:lane,speed:0,side:0,brake:false,boost:false,charge:1
    }))};
}
function bump(car,g,closing,wall,hit) {
  if(car.contactGuard||car.wrecked||closing<2)return;
  hurt(car,levels[g.difficulty].impact*clamp(1+closing*(wall?.86:.54),2,14),wall?'撞护栏':'车辆碰撞');
  car.contactGuard=.85;
  if(car===g){g.damage=1;hit();}
}

// Plan a line through the next bend. A faster car can leave its preferred
// lane to pass, but must check for traffic on both sides of the manoeuvre.
function raceBot(bot,i,g,field,dt) {
  const {lane,launch,cruise,corner}=drivers[i];
  const damage=wear(bot);
  const ahead=bot.s+bot.speed*.8, bend=track.curve(ahead);
  const gust=wind(ahead,g.time), wet=conditions(ahead).rain;
  const gap=bot.s-g.s;
  const grade=track.grade(bot.s);
  const pace=cruise+levels[g.difficulty].pace-[2.1,1.65,.75,0,0][g.stage]+1.65*Math.sin(bot.s/153+2*i)-grade*10;
  let target=pace-corner*Math.abs(bend)-wet*1.5-Math.abs(gust)*2.25-clamp(gap*.086,-6,10)-damage*8;
  const blocked=x=>field.some(o=>o!==bot && o.s-bot.s>-9 && o.s-bot.s<19 &&
    (Math.abs(o.x-x)<carWidth+.33 ||
      (Math.abs(o.s-bot.s)<carLength+1 && (o.x-bot.x)*(o.x-x)<0)));
  const offset=clamp(bend*225,-1,1)+.32*Math.sin(bot.s/81+i)+gust*.45;
  let line=lane+offset*clamp((bot.s-g.begin-75)/110);
  line=racingLine(bot,g,i,line,blocked);
  line=evadeStorm(bot,g,i,line,blocked);
  if(g.pursuit)line=evade(bot,line,g,blocked);
  if(blocked(line)) {
    line=bot.x;
    if(blocked(line))line=[lane,0,4.45,-4.45].find(x=>!blocked(x))??bot.x;
  }
  bot.side=mix(bot.side,clamp((line-bot.x)*2.4,-5,5)*(1-.2*damage),1-Math.exp(-dt*(6-2*damage)));
  bot.x=clamp(bot.x+bot.side*dt,-limit,limit);
  for(const o of field) {
    const space=o.s-bot.s;
    if(space>0&&space<19&&Math.abs(bot.x-o.x)<carWidth+.24)
      target=Math.min(target,o.speed+space-8);
  }

  // Reserve a short boost to defend a pass or catch the leading car.
  const chasing=gap < -7 || (gap<59 && g.speed-bot.speed>5-i%3);
  bot.boost=!bot.bump&&(bot.boost||bot.charge>.65)&&bot.charge>0&&chasing&&
    bot.speed<target+6&&Math.abs(bend)<.0045;
  bot.charge=clamp(bot.charge+dt*(bot.boost?-.325:.045));
  const turbo=bot.bonus>0;
  const power=launch*(1-.88*(bot.speed/maxV)**2)*(1-.28*damage)-grade*9.8;
  const acceleration=clamp((target+(turbo?14:bot.boost?7:0)-bot.speed)*1.5,-12,power+(turbo?16:bot.boost?11+i%3:0));
  bot.brake=acceleration < -1.6;
  bot.speed=clamp(bot.speed+acceleration*dt,0,maxV+15);
  bot.s+=dt*bot.speed;
}

function contact(a,b,g,hit) {
  const ds=a.s-b.s, dx=a.x-b.x;
  if(Math.abs(ds)>=carLength-.001||Math.abs(dx)>=carWidth-.001||a.wrecked||b.wrecked)return false;
  if(carLength-Math.abs(ds)<carWidth-Math.abs(dx)) {
    const front=ds>0?a:b, rear=ds>0?b:a;
    const closing=rear.speed-front.speed;
    rear.s=front.s-carLength;
    bump(rear,g,closing,false,hit);
    bump(front,g,closing*.75,false,hit);
    rear.speed=Math.min(rear.speed,Math.max(0,front.speed-.6));
  } else {
    const sign=dx<0?-1:1;
    const centre=clamp((a.x+b.x)*.5,-limit+carWidth*.5,limit-carWidth*.5);
    const closing=(b.side-a.side)*sign;
    bump(a,g,closing,false,hit);bump(b,g,closing,false,hit);
    a.x=centre+sign*carWidth*.5;
    b.x=centre-sign*carWidth*.5;
    a.side=sign*1.45;
    b.side=-a.side;
  }
  return true;
}

// Fixed step, in metres. Track-aligned steering keeps the long curves playable
// on keys. Cornering load, grip and crosswind still move the vehicle laterally.
export function drive(g,input,dt,hit) {
  if(g.mode==='paused'||g.mode==='finish')return;
  g.time+=dt;
  if(g.mode!=='race'||(!g.elapsed&&!input.has('gas')&&!input.has('boost')))return;
  g.elapsed+=dt;
  const field=[g];
  for(const o of g.opponents) {
    if(o.wrecked)o.wreckTime+=dt;
    else if(o.s>=g.end)o.s+=dt*o.speed;
    else field.push(o);
  }
  for(const car of field)timers(car,dt);
  g.damage=Math.max(0,g.damage-dt*1.55);
  g.throttle=input.has('gas');g.brake=input.has('brake');
  const handbrake=input.has('drift');
  const damage=wear(g);
  if(g.pursuit)activateBurst(g,input,dt);
  if(!input.has('boost')||g.charge>.22)g.empty=false;
  g.boost=!g.burstTime&&!g.bump&&!g.bonus&&input.has('boost') && !g.empty && !g.brake && g.charge>0;
  g.charge=clamp(g.charge + dt*(g.boost?-.29:.041));
  if(!g.charge)g.empty=true;
  const steer=Number(input.has('right'))-Number(input.has('left'));
  g.steer=mix(g.steer,steer,1-Math.exp(-dt*(8-4*damage)));
  const turn=track.curve(g.s), v=g.speed, grade=track.grade(g.s);
  const accel=11*(1-.85*Math.pow(v/maxV,2))*(1-.28*damage);
  const traction=(1-.32*g.rain)*(1-.3*damage);
  const turbo=g.boost||((g.burstTime>0||g.bonus>0)&&!g.brake);
  const acceleration=(g.throttle||turbo?accel:-1.85) + (turbo?(g.burstTime?26:14):0) -
    (g.brake?20*traction:0) - (handbrake?5:0) - 1.2 - grade*9.8 -
    Math.max(0,v-maxV)*(turbo?.12:.81) - Math.abs(g.steer)*v*.026;
  g.speed=clamp(v+acceleration*dt,0,g.burstTime?92:Math.max(maxV+15,v-9*dt));
  g.peak=Math.max(g.peak,g.speed*3.6);
  const wheelSpeed=g.speed/maxV;
  g.gear=Math.min(6,1+Math.floor(wheelSpeed*5.3));
  g.rpm=clamp((g.gear===1?.12:.47)+.5*(wheelSpeed*5.3-(g.gear-1)));
  g.gust=wind(g.s,g.time);
  const grip=5.25*traction*(handbrake?.47:1);
  // Hands off the wheel: novice assistance eases back towards the middle;
  // normal only helps near a rail. Never override a lane change or a slide.
  const assist=steer||handbrake||g.drifting?0:g.difficulty===0?g.x*1.3:
    g.difficulty===1?Math.sign(g.x)*Math.max(0,Math.abs(g.x)-3.8)*1.75:0;
  const wheel=g.steer*Math.min(v*.68,10.6+v*.044)*(handbrake?.92:1)*(1-.24*damage)-assist*clamp(v*.12);
  g.side+=dt*((wheel-g.side)*grip - turn*v*v*(g.desert>.5&&g.storm<.5?1.07:.81) + g.gust*12*clamp(v*.12));
  g.skid=clamp((Math.abs(g.side)/14+(handbrake?.75:0)-.25)*Math.min(1,v/12));
  g.x+=g.side*dt;
  if(Math.abs(g.x)>limit) {
    if(g.speed>2) {
      if(!g.contactGuard)g.speed*=.78;
      bump(g,g,Math.abs(g.side)+g.speed*.06,true,hit);
    }
    g.x=Math.sign(g.x)*(limit-.06);
    g.side=-Math.sign(g.x)*Math.min(4,Math.abs(g.side)*.58);
    g.speed*=Math.exp(-.76*dt);
  }
  g.s+=g.speed*dt*Math.max(.89,1-Math.abs(g.side)*.006);
  Object.assign(g,conditions(g.s));
  g.opponents.forEach((o,i)=>{if(!o.wrecked&&o.s<g.end)raceBot(o,i,g,field,dt);});
  // A shove can displace a neighbour into a third car. Resolve the whole
  // pack before awarding a pad, and charge only one hit per impact.
  for(let pass=0;pass<12;pass++){
    let touched=false;
    for(let i=0;i<field.length;i++)for(let j=i+1;j<field.length;j++)
      if(contact(field[i],field[j],g,hit))touched=true;
    if(!touched)break;
  }
  for(const car of field)if(!car.wrecked&&car.s<g.end) {
    crossPads(car,g.pads);
    if(car.s>=car.nextService) {
      repair(car,50);
      car.nextService+=track.stageLength;
    }
  }
  if(g.s<g.end&&!g.wrecked){
    combat(g,field,g.fireTap||input.has('fire'),dt);
    if(!g.wrecked)stormStep(g,field,dt);
    if(g.pursuit&&!g.wrecked)pursuitStep(g,field,input,dt);
  }
  driftStep(g,input,dt);
  g.fireTap=false;
  if(g.wrecked)g.mode='finish';
  else if(g.s>=g.end){g.s=g.end;g.mode='finish';}
  g.rank=1+g.opponents.filter(o=>!o.wrecked&&o.s>g.s).length;
}
