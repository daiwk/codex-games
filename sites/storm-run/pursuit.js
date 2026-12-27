import {clamp,starts} from './track.js';
import {hurt} from './combat.js';

// Tactical sprints use the same road as regular combat races. A speed camera
// scores one star at the posted target and two more at +20 and +40 km/h.
function stations(begin,sector,difficulty){
  const width=[4.25,5.35,6.05][difficulty];
  const target=[175,195,215][difficulty];
  const camera=(s,extra)=>({kind:'speed',s:begin+s,limit:target+extra,x:0,width:12});
  const strip=(s,side)=>({kind:'block',s:begin+s,x:side*(sector%2?-1:1)*(5.92-width/2),width});
  return [camera(300,0),strip(1020,-1),camera(2015,10),strip(2770,1),strip(4260,-1),camera(4740,15)];
}
export function chaseState(stage,difficulty,pursuit) {
  const gates=pursuit?starts.flatMap((s,i)=>stage===i||stage===4?stations(s,i,difficulty):[]):[];
  return {pursuit,gates,gateIndex:0,scans:0,stars:0,flash:0,lastScan:0,lastStars:0,
    dodged:0,spiked:0,burst:0,burstTime:0,burstCount:0,burstTap:false,
    skill:'',skillTime:0,driftMetres:0,draftTime:0,passes:0,
    alert:'',alertTime:0,heat:0,pressure:0,patrol:[],escapes:0,
    pursuitDelay:0,lockTime:0,busted:false,disrupted:0};
}
function alert(g,label,time=1.45) {g.alert=label;g.alertTime=time;}
function earn(g,value,skill) {
  if(g.burstTime||g.burst===1)return;
  g.burst=clamp(g.burst+value);
  g.skill=g.burst===1?'爆发就绪':skill;
  g.skillTime=1.05;
}
export function activateBurst(g,input,dt) {
  g.burstTime=Math.max(0,g.burstTime-dt);
  if(g.burst>=1&&(input.has('burst')||g.burstTap)&&!g.bump&&!input.has('brake')){
    g.burst=0;g.burstTime=2.2;g.burstCount++;g.skillTime=0;
    g.speed=Math.min(92,g.speed+13);
  }
  g.burstTap=false;
}
export function evade(bot,line,g,blocked){
  const gate=g.gates[bot.gateIndex];
  if(gate?.kind!=='block'||gate.s-bot.s>82+g.difficulty*16)return line;
  if(Math.abs(gate.x-line)>gate.width*.5+.68)return line;
  const safe=-Math.sign(gate.x)*3.25;
  return blocked(safe)?line:safe;
}
function crossGate(g,car) {
  const gate=g.gates[car.gateIndex];
  if(!gate||car.s+1.55<gate.s)return;
  car.gateIndex++;
  if(gate.kind==='speed') {
    if(car!==g)return;
    g.scans++;g.flash=1;g.lastScan=Math.round(g.speed*3.6);
    g.lastStars=clamp(1+Math.floor((g.lastScan-gate.limit)/20),0,3);
    g.stars+=g.lastStars;
    alert(g,'测速  '+g.lastScan+' KM/H   '+'★'.repeat(g.lastStars)+'☆'.repeat(3-g.lastStars),1.85);
    if(g.lastStars)earn(g,.13*g.lastStars,'测速达标');
    g.pressure+=.46+.13*g.lastStars;
    return;
  }
  if(Math.abs(car.x-gate.x)<=gate.width*.5+.64){
    hurt(car,8,'钉带');
    car.speed*=.62;car.bonus=0;car.bump=.95;car.boost=false;
    if(car===g){
      g.spiked++;g.burstTime=0;g.damage=.83;
      alert(g,'压中钉带 · 动力受限');
    }
  }else if(car===g){
    g.dodged++;earn(g,.24,'突破路障');alert(g,'突破路障');
  }
}
function deploy(g,i){
  const gap=30+i*17;
  g.patrol.push({active:true,s:g.s-gap,x:i?3.4:-2.8,side:0,speed:Math.max(44,g.speed+4),
    retreat:0,age:0});
}
function follow(g,p,i,dt){
  p.age+=dt;p.retreat=Math.max(0,p.retreat-dt);
  const gap=g.s-p.s, direction=i?1:-1;
  const lane=clamp(g.x*.82+direction*(p.retreat?3.9:1.32)+1.25*Math.sin(g.time*1.53+i),-4.4,4.4);
  p.side=clamp(3.6*(lane-p.x),-5,5);
  p.x+=dt*p.side;
  // A patrol unit can pressure the tail but never occupies the chase camera.
  const maxSpeed=55+2*g.difficulty+2.1*g.heat+3.1*Math.cos(p.age*.54+i);
  const target=p.retreat?g.speed-9:Math.min(maxSpeed,g.speed+.58*(gap-12-i*5));
  p.speed=clamp(p.speed+clamp(target-p.speed,-20*dt,13*dt),0,74);
  p.s=Math.min(g.s-13-i*5,p.s+p.speed*dt);
  // Stay behind slower cars sharing the same lane.
  for(const other of [...g.opponents,...g.patrol]){
    if(other===p||other.wrecked||Math.abs(other.x-p.x)>2.08)continue;
    if(other.s>p.s&&other.s-p.s<4.75) {
      p.s=other.s-4.75;p.speed=Math.min(p.speed,other.speed);
    }
  }
  if(!p.retreat&&gap<16+i*5&&Math.abs(g.x-p.x)<1.35&&g.speed>25&&!g.disrupted){
    g.speed*=.93;g.disrupted=2.8;p.retreat=3.1;
    alert(g,'警车压制 · 加速拉开距离',1.1);
  }
}
export function pursuitStep(g,field,input,dt) {
  for(const key of ['alertTime','skillTime','pursuitDelay','disrupted'])g[key]=Math.max(0,g[key]-dt);
  g.flash=Math.max(0,g.flash-5*dt);
  for(const car of field)if(!car.wrecked)crossGate(g,car);
  if(g.wrecked)return;
  const section=g.s-g.begin;
  if(g.speed>18) {
    const slip=g.opponents.some(o=>!o.wrecked&&o.s-g.s>5&&o.s-g.s<36&&Math.abs(g.x-o.x)<2.05);
    if(slip){g.draftTime+=dt;earn(g,.135*dt,'跟车蓄能');}
  }
  for(const rival of g.opponents){
    if(rival.wrecked)continue;
    if(rival.s-g.s>9)rival.passReady=true;
    if(rival.passReady&&rival.s<g.s-2.4){
      rival.passReady=false;
      if(Math.abs(rival.x-g.x)<3.7&&g.speed>22&&!g.damage){
        g.passes++;earn(g,.32,'贴身超车');
      }
    }
  }
  if(section<190||g.pursuitDelay)return;
  g.pressure=clamp(g.pressure+dt*(.026+(g.speed>57?.037:0)+(g.boost||g.burstTime?.04:0)),0,3);
  if(!g.heat&&(g.pressure>=.5||section>=420)){
    deploy(g,0);g.pressure=Math.max(1,g.pressure);g.heat=1;
  }
  if(!g.heat)return;
  g.heat=Math.min(3,Math.floor(g.pressure));
  if(g.heat>=2&&g.patrol.length<2)deploy(g,1);
  for(const [i,p] of g.patrol.entries())follow(g,p,i,dt);
  const gap=g.s-Math.max(...g.patrol.map(o=>o.s));
  if(gap>=85) {
    g.patrol=[];g.heat=g.pressure=0;g.pursuitDelay=9;g.escapes++;g.lockTime=0;
    g.charge=clamp(g.charge+.35);earn(g,.38,'摆脱追缉');
    alert(g,'成功甩脱  +35% 氮气',1.7);
  } else {
    g.lockTime=gap<22&&g.speed<12.5?g.lockTime+dt:0;
    if(g.lockTime>=4){g.busted=true;g.mode='finish';}
  }
}
