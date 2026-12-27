import {weapons,specials} from './arsenal.js';
const $=id=>document.getElementById(id);
const place=(el,{x,y})=>{el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-50%)';};
const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const bar=(el,value)=>{el.style.width=100*Math.max(0,Math.min(value,1))+'%';};
const fmt=n=>String(n).padStart(2,'0');
export const timeText=t=>fmt(Math.floor(t/60))+':'+fmt(Math.floor(t%60))+'.'+Math.floor(t%1*10);
export function createHud(project){
  let banner=0,feedback=0,danger=0;
  const labels=new Map();
  function reset(){
    labels.clear();$('markers').replaceChildren();
    banner=feedback=danger=0;
  }
  function message(text,sub='',seconds=1.6){
    $('alerts').firstChild.textContent=text;
    $('alerts').lastChild.textContent=sub;
    banner=seconds;
  }
  function event(e,g){
    if(e.type==='wave'){
      if(e.value===1){
        message('击退编队，摧毁指挥舰',matchMedia('(pointer:coarse)').matches?'左侧移动  ·  右侧开火':'WASD 移动   /   J 连射   /   K 导弹   /   L 特殊攻击   /   空格 翻滚',3.7);
      }else message(e.value===g.waves?'指挥舰接近':'第 '+e.value+' 波来袭');
    }
    if(e.type==='damage')danger=1;
    if(e.type==='kill'||e.type==='pickup'){
      const supply=e.type==='pickup';
      $('feedback').textContent=(supply?'补给已回收':e.kind==='boss'?'指挥舰已摧毁':'击毁')+'  +'+e.value;
      $('feedback').style.color=supply?'#6bffbd':'#ffbf78';
      feedback=1.25;
    }
  }
  function tick(dt){
    banner=Math.max(0,banner-dt);feedback=Math.max(0,feedback-dt);danger=Math.max(0,danger-dt*2.3);
  }
  function marker(id){
    let el=labels.get(id);
    if(!el){
      el=document.createElement('div');
      el.innerHTML='<svg><use href="#lock"/></svg><span><i></i></span><b></b>';
      $('markers').appendChild(el);labels.set(id,el);
    }
    return el;
  }
  function draw(g){
    const p=g.player,active=new Set();
    const boss=g.enemies.find(e=>e.type==='boss');
    $('boss').hidden=!boss;
    if(boss){
      bar($('boss').querySelector('i'),boss.hp/boss.maxHp);
      setText($('boss').querySelector('span'),Math.ceil(boss.hp/boss.maxHp*100)+'%');
    }
    setText($('gun'),weapons[g.ship.weapon]);
    setText($('ultimate'),specials[g.ship.special]);
    const wait=p.specialCd>0,activeSkill=p.specialLeft>0;
    $('special').classList.toggle('recharging',wait&&!activeSkill);
    $('special').classList.toggle('online',activeSkill);
    setText($('special').querySelector('b'),activeSkill?(p.charge?'蓄能':'释放'):wait?p.specialCd.toFixed(1)+' s':'就绪');
    bar($('special').querySelector('i'),1-p.specialCd/p.specialMax);
    setText($('wave'),'波次 '+fmt(g.wave)+' / '+fmt(g.waves));
    setText($('points'),String(g.score).padStart(6,'0'));
    setText($('shieldValue'),String(Math.ceil(p.shield)));
    setText($('hullValue'),String(Math.ceil(p.hull)));
    setText($('ammo'),p.missiles?p.missiles+' / '+p.maxMissiles:p.reload.toFixed(1)+' s');
    setText($('speed'),Math.round(g.speed)+' m/s');
    setText($('rollState'),p.rollCd?'翻滚  '+p.rollCd.toFixed(1)+' s':'翻滚就绪');
    $('rollState').classList.toggle('ready',!p.rollCd);
    bar($('shieldBar'),p.shield/p.maxShield);bar($('hullBar'),p.hull/p.maxHull);
    bar($('energy'),p.energy/100);bar($('reload'),1-p.reload/p.reloadTime);
    $('hullBar').style.background=p.hull<p.maxHull*.33?'#ff5538':'';
    $('damage').style.opacity=danger;
    $('alerts').style.opacity=Math.min(1,banner*2);
    $('feedback').style.opacity=Math.min(1,feedback*3);
    place($('reticle'),project(p.x,p.y,-100));
    $('reticle').classList.toggle('locked',p.target!==null);
    for(const e of [...g.enemies,...g.rocks,...g.pickups]){
      if(e.z>=-4)continue;
      active.add(e.id);
      const el=marker(e.id);
      const q=project(e.x,e.y,e.z),r=Math.max(14,Math.abs(project(e.x+e.r,e.y,e.z).x-q.x));
      const locked=e.id===p.target,supply=e.type==='supply',rock=!e.type;
      const size=Math.round(r*(locked?2.55:2.28));
      el.style.width=size+'px';
      const edge=q.x<18||q.x>innerWidth-18||q.y<10||q.y>innerHeight-10;
      if(edge){
        el.className='marker offscreen';
        el.lastChild.textContent=q.x<18?'◀':'▶';
        q.x=Math.min(innerWidth-21,Math.max(21,q.x));
        q.y=Math.min(innerHeight-25,Math.max(25,q.y));
      }else if(supply||rock){
        el.className='marker '+(supply?'supply':e.danger?'danger':'rock');
        setText(el.lastChild,supply?'补给':e.danger?'闪避':'');
      }else{
        el.className='marker enemy'+(locked?' locked':e.id===p.missileTarget?' tracking':'');
        bar(el.children[1].firstChild,e.hp/e.maxHp);
        setText(el.lastChild,locked?Math.round(-e.z)+' m':'');
      }
      place(el,q);
    }
    for(const [id,el] of labels)if(!active.has(id)){el.remove();labels.delete(id);}
  }
  return {draw,event,tick,message,reset};
}
