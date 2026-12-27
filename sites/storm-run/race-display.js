import {track,clamp, smooth} from './track.js';
import {targetFor} from './combat.js';

const $=id=>document.getElementById(id);
const level=hp=>hp<40?'critical':hp<=65?'low':'ok';
const health=$('integrity'),drift=$('driftHUD');
const bars=[];
function marker(i){
  if(!bars[i]){
    const bar=document.createElement('div');
    bar.appendChild(document.createElement('i'));
    $('opponentBars').append(bar);bars.push(bar);
  }
  return bars[i];
}

export function raceDisplay(g,camera){
  health.dataset.state=level(g.hp);
  health.setAttribute('aria-valuenow',g.hp);
  $('hp').textContent=g.hp;
  $('hpLabel').textContent=g.hp<40?'操控受损':'车身耐久';
  $('hpFill').style.width=g.hp+'%';
  $('hpEvent').textContent=g.hurt?g.harm+'  −'+g.lastLoss+' HP':
    g.repairTime?'维修  +'+g.lastRepair+' HP':g.hp<40?'驶上蓝色加速板维修':'';
  $('hpEvent').style.color=g.hurt?'#ffb7a6':g.repairTime?'#84ffce':'#fff';
  $('damage').style.opacity=Math.max(.64*g.impact/.38,g.hurt/.72,g.hp<40?.12+.06*Math.cos(g.time*5):0);
  drift.hidden=!g.drifting&&!g.driftReward;
  if(!drift.hidden){
    drift.classList.toggle('banked',!g.drifting);
    drift.firstElementChild.textContent=(g.drifting?'漂移':'出弯加速')+'  ×'+g.driftChain;
    drift.children[1].textContent=g.drifting?Math.floor(g.slide)+' M':'+'+g.driftLast;
    drift.lastElementChild.style.transform='scaleX('+(g.drifting?clamp(g.slide/12):g.driftReward/1.35)+')';
  }
  if(g.hazard&&!g.lookBack&&g.lockTime===0){
    const h=g.hazard;
    $('message').textContent=h.label+'  '+(h.live?'危险':Math.max(.1,h.seconds).toFixed(1)+' 秒')+'　'+(h.threat?h.hint:'保持车道');
    $('message').dataset.tone=h.threat?'warn':'good';
  }

  // A tag on every distant car obscures the apex. Prefer the lock, then the
  // closest visible cars, and resolve overlaps in screen coordinates.
  const lock=g.lookBack?null:targetFor(g,g.opponents,g.end),target=$('target');
  target.hidden=true;
  const rivals=g.opponents.filter(o=>!o.wrecked&&o.s<g.end&&
    (o===lock||Math.abs(o.s-g.s)<65)&&(g.lookBack?o.s<g.s:o.s>g.s-3));
  rivals.sort((a,b)=>a===lock?-1:b===lock?1:Math.abs(g.s-a.s)-Math.abs(g.s-b.s));
  const used=[];
  for(const car of rivals){
    const p=track.point(car.s,car.x);p.y+=1.64;p.project(camera);
    if(p.z>1||p.z<0||Math.abs(p.x)>.94||p.y>.48||p.y<-.54)continue;
    const x=(p.x+1)*innerWidth/2,y=(1-p.y)*innerHeight/2;
    if(used.some(b=>Math.abs(b.x-x)<(innerWidth<600?36:51)&&Math.abs(b.y-y)<(b.lock?32:15)))continue;
    const bar=marker(used.length);
    bar.hidden=false;bar.className=car===lock?'rivalHP lock':'rivalHP';
    bar.dataset.state=level(car.hp);
    bar.style.left=x+'px';bar.style.top=y+'px';
    bar.firstElementChild.style.width=car.hp+'%';
    if(car===lock){
      target.hidden=false;
      target.style.left=x+'px';target.style.top=(y-8)+'px';
      target.firstChild.textContent=Math.round(car.s-g.s)+' M';
    }
    used.push({x,y,lock:car===lock});
    if(used.length===(innerWidth<600?3:5))break;
  }
  for(let j=used.length;j<bars.length;j++)bars[j].hidden=true;
}
export function showFinale(g){
  const cinema=$('cinema');
  cinema.hidden=g.mode!=='replay';
  if(!g.finale)return;
  document.body.style.setProperty('--tint',g.wrecked?'#ff7044':['','#ffce65','#e4edfa','#ffac7e'][g.rank]||'#fff');
  const box=cinema.firstElementChild;
  box.children[0].textContent=g.wrecked?'D N F　 /　车辆报废':'F I N I S H　 /　十车竞速';
  box.children[1].textContent=g.wrecked?'翻车退赛':['','冠军','亚军','季军'][g.rank]||'第 '+g.rank+' 名';
  box.children[2].textContent=g.wrecked?g.harm+'　·　0 HP':
    (g.rank<=3?'成功通关':'完成比赛')+'　·　'+new Date(Math.round(g.elapsed*1000)).toISOString().slice(14,23);
}
export function animateCaption(g) {
  const element=$('cinema').firstElementChild;
  const t=g.finale.age;
  const u=smooth(.15,.64,t);
  element.style.opacity=u;
  element.style.transform='translateX('+((u-1)*110)+'px)';
}
