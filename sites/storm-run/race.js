import {track, starts, clamp, mix} from './track.js';
import {conditions, wind} from './weather.js';

import {chaseState,pursuitStep,evade,activateBurst} from './pursuit.js';
import {levels,equipment,timers,combat,padsFor,crossPads,racingLine} from './combat.js';

const limit=5.18, carLength=4.61, carWidth=2.06, maxV=64;
const drivers=[
  {gap:14, lane: 2.95, launch: 9.65, cruise:63.1, corner:820},
  {gap:29, lane:-2.95, launch:10.15, cruise:65.3, corner:660},
  {gap:46, lane: 2.95, launch: 9.95, cruise:67.6, corner:990}
];

export function grid(stage,car=0,difficulty=1,pursuit=false) {
  const s=starts[stage]??0;
  const end=stage===4?track.length:s+track.stageLength;
  return {mode:'menu',stage,car,difficulty,...chaseState(stage,difficulty,pursuit),shots:[],pads:padsFor(stage),...equipment(),begin:s,end,s,x:0,side:0,speed:0,steer:0,gear:1,rpm:.15,
    time:0,elapsed:0,damage:0,peak:0,boost:false,charge:1,empty:false,skid:0,
    throttle:false,brake:false,rank:4,gust:0, ...conditions(s),
    opponents:drivers.map(({gap,lane},i)=>({
      ...equipment(),gateIndex:0,think:1.55+i*.67,car:(car+i+1)%4,s:s+gap,x:lane,speed:0,side:0,brake:false,boost:false,charge:1
    }))};
}
function bump(g,k,hit) {
  if(g.damage<.1) {
    g.speed*=k; g.damage=1;hit();
  }
}

// Plan a line through the next bend. A faster car can leave its preferred
// lane to pass, but must check for traffic on both sides of the manoeuvre.
function raceBot(bot,i,g,field,dt) {
  const {lane,launch,cruise,corner}=drivers[i];
  const ahead=bot.s+bot.speed*.8, bend=track.curve(ahead);
  const gust=wind(ahead,g.time), wet=conditions(ahead).rain;
  const gap=bot.s-g.s;
  const grade=track.grade(bot.s);
  const pace=cruise+levels[g.difficulty].pace-[2.1,1.65,.75,0,0][g.stage]+1.65*Math.sin(bot.s/153+2*i)-grade*10;
  let target=pace-corner*Math.abs(bend)-wet*1.5-Math.abs(gust)*2.25-clamp(gap*.086,-6,10);
  const blocked=x=>field.some(o=>o!==bot && o.s-bot.s>-9 && o.s-bot.s<19 &&
    (Math.abs(o.x-x)<carWidth+.33 ||
      (Math.abs(o.s-bot.s)<carLength+1 && (o.x-bot.x)*(o.x-x)<0)));
  const offset=clamp(bend*225,-1,1)+.32*Math.sin(bot.s/81+i)+gust*.45;
  let line=lane+offset*clamp((bot.s-g.begin-75)/110);
  line=racingLine(bot,g,i,line,blocked);
  if(g.pursuit)line=evade(bot,line,g,blocked);
  if(blocked(line)) {
    line=bot.x;
    if(blocked(line))line=[lane,0,Math.sign(lane)*4.45,-lane].find(x=>!blocked(x))??bot.x;
  }
  bot.side=mix(bot.side,clamp((line-bot.x)*2.4,-5,5),1-Math.exp(-dt*6));
  bot.x=clamp(bot.x+bot.side*dt,-limit,limit);
  for(const o of field) {
    const space=o.s-bot.s;
    if(space>0&&space<19&&Math.abs(bot.x-o.x)<carWidth+.24)
      target=Math.min(target,o.speed+space-8);
  }

  // Reserve a short boost to defend a pass or catch the leading car.
  const chasing=gap < -7 || (gap<59 && g.speed-bot.speed>5-i);
  bot.boost=!bot.bump&&(bot.boost||bot.charge>.65)&&bot.charge>0&&chasing&&
    bot.speed<target+6&&Math.abs(bend)<.0045;
  bot.charge=clamp(bot.charge+dt*(bot.boost?-.325:.045));
  const turbo=bot.bonus>0;
  const power=launch*(1-.88*(bot.speed/maxV)**2)-grade*9.8;
  const acceleration=clamp((target+(turbo?14:bot.boost?7:0)-bot.speed)*1.5,-12,power+(turbo?16:bot.boost?11+i:0));
  bot.brake=acceleration < -1.6;
  bot.speed=clamp(bot.speed+acceleration*dt,0,maxV+15);
  bot.s+=dt*bot.speed;
}

function contact(a,b,g,hit) {
  const ds=a.s-b.s, dx=a.x-b.x;
  if(Math.abs(ds)>=carLength || Math.abs(dx)>=carWidth)return;
  if(carLength-Math.abs(ds)<carWidth-Math.abs(dx)) {
    const front=ds>0?a:b, rear=ds>0?b:a;
    const closing=rear.speed-front.speed;
    rear.s=front.s-carLength;
    if(rear===g && closing>2)bump(g,.93,hit);
    rear.speed=Math.min(rear.speed,Math.max(0,front.speed-.6));
  } else {
    const sign=dx<0?-1:1;
    const centre=clamp((a.x+b.x)*.5,-limit+carWidth*.5,limit-carWidth*.5);
    if(a===g && (b.side-a.side)*sign>2)bump(g,.96,hit);
    a.x=centre+sign*carWidth*.5;
    b.x=centre-sign*carWidth*.5;
    a.side=sign*1.45;
    b.side=-a.side;
  }
}

// Fixed step, in metres. Track-aligned steering keeps the long curves playable
// on keys. Cornering load, grip and crosswind still move the vehicle laterally.
export function drive(g,input,dt,hit) {
  if(g.mode==='paused'||g.mode==='finish')return;
  g.time+=dt;
  if(g.mode!=='race'||(!g.elapsed&&!input.has('gas')&&!input.has('boost')))return;
  g.elapsed+=dt;
  const field=[g,...g.opponents];
  for(const car of field)timers(car,dt);
  g.damage=Math.max(0,g.damage-dt*1.55);
  g.throttle=input.has('gas');g.brake=input.has('brake');
  const handbrake=input.has('drift');
  if(g.pursuit)activateBurst(g,input,dt);
  if(!input.has('boost')||g.charge>.22)g.empty=false;
  g.boost=!g.burstTime&&!g.bump&&!g.bonus&&input.has('boost') && !g.empty && !g.brake && g.charge>0;
  g.charge=clamp(g.charge + dt*(g.boost?-.29:(.041+.108*g.skid)));
  if(!g.charge)g.empty=true;
  const steer=Number(input.has('right'))-Number(input.has('left'));
  g.steer=mix(g.steer,steer,1-Math.exp(-dt*8));
  const turn=track.curve(g.s), v=g.speed, grade=track.grade(g.s);
  const accel=11*(1-.85*Math.pow(v/maxV,2));
  const traction=1-.32*g.rain;
  const turbo=g.boost||((g.burstTime>0||g.bonus>0)&&!g.brake);
  const acceleration=(g.throttle||turbo?accel:-1.85) + (turbo?(g.burstTime?26:14):0) -
    (g.brake?20*traction:0) - (handbrake?9:0) - 1.2 - grade*9.8 -
    Math.max(0,v-maxV)*(turbo?.12:.81) - Math.abs(g.steer)*v*.026;
  g.speed=clamp(v+acceleration*dt,0,g.burstTime?92:Math.max(maxV+15,v-9*dt));
  g.peak=Math.max(g.peak,g.speed*3.6);
  const wheelSpeed=g.speed/maxV;
  g.gear=Math.min(6,1+Math.floor(wheelSpeed*5.3));
  g.rpm=clamp((g.gear===1?.12:.47)+.5*(wheelSpeed*5.3-(g.gear-1)));
  g.gust=wind(g.s,g.time);
  const grip=5.25*traction*(handbrake?.4:1);
  const wheel=g.steer*Math.min(v*.68,10.6+v*.044)*(handbrake?1.2:1);
  g.side+=dt*((wheel-g.side)*grip - turn*v*v*(g.desert>.5&&g.storm<.5?1.07:.81) + g.gust*12*clamp(v*.12));
  g.skid=clamp((Math.abs(g.side)/14+(handbrake?.75:0)-.25)*Math.min(1,v/12));
  g.x+=g.side*dt;
  if(Math.abs(g.x)>limit) {
    if(g.speed>2)bump(g,.78,hit);
    g.x=Math.sign(g.x)*(limit-.06);
    g.side=-Math.sign(g.x)*Math.min(4,Math.abs(g.side)*.58);
    g.speed*=Math.exp(-.76*dt);
  }
  g.s+=g.speed*dt*Math.max(.89,1-Math.abs(g.side)*.006);
  Object.assign(g,conditions(g.s));
  g.opponents.forEach((o,i)=>raceBot(o,i,g,field,dt));
  for(let i=0;i<field.length;i++)for(let j=i+1;j<field.length;j++)
    contact(field[i],field[j],g,hit);
  for(const car of field)if(car.s<g.end)crossPads(car,g.pads);
  if(g.s<g.end)combat(g,field,g.fireTap||input.has('fire'),dt);
  if(g.pursuit&&g.s<g.end)pursuitStep(g,field,input,dt);
  g.fireTap=false;
  if(g.s>=g.end) {g.s=g.end;g.mode='finish';}
  g.rank=1+g.opponents.filter(o=>o.s>g.s).length;
}
