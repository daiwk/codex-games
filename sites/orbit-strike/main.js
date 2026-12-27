import {sectors} from './sectors.js';
import {createHullDamage} from './hull.js';
import {createSpace} from './space.js';
import {Simulation} from './sim.js';
import {Sound} from './audio.js';
import {createEffects} from './effects.js';
import {createHud,timeText} from './hud.js';
import {ships,weapons,missiles,specials} from './arsenal.js';

const $=id=>document.getElementById(id);
const names=sectors.map(s=>s.name);
const ids=ships.map(s=>s.id),craftNames=ships.map(s=>s.name);
const notes={
  twin:'双翼夹击同一目标',beam:'持续照射锁定目标',
  viper:'蛇形加速追击',swarm:'八枚微弹分头追击',
  torpedo:'重弹范围爆破',inferno:'定点五次燃爆',
  sabre:'加速贯穿装甲',orbital:'三次轨道炮打击',
  volt:'电弧跳向邻舰',emp:'清弹并封锁火力 2.5 秒',
  warp:'折跃至目标侧翼',vortex:'吸收敌弹后坍缩',
  cluster:'分裂成四枚子弹头',barrage:'三波重弹覆盖轰炸',
  helix:'螺旋绕飞追踪',storm:'三轮闪电连锁全队',
  razor:'命中后追击第二艘',cross:'交叉斩击四次'
};
const levels=['简单','普通','困难'];
const read=(key,fallback)=>{try{return localStorage.getItem('orbit:v1:'+key)??fallback;}catch{return fallback;}};
function save(key,value){try{localStorage.setItem('orbit:v1:'+key,value);}catch{}}
let stage=0,craft=0,difficulty=1,mode='loading',g,world,clock=0,spin=0,angle=0;
let hangar=false;
function toggleHangar(value){
  hangar=value;
  document.body.classList.toggle('hangar',value);
  $('hangar').hidden=!value;
  $('browse').setAttribute('aria-expanded',String(value));
  $('browse').querySelector('span').textContent=value?'返回任务':'战机库 · '+String(ships.length).padStart(2,'0');
}
function showMenu(){
  g=null;setMode('menu');
  fx.reset();hull.reset();world.reset();
  const best=Number(read(recordKey(),0));
  $('record').textContent=best?'最佳 '+timeText(best):'';
  $('number').textContent='任务 0'+(stage+1);
  const region=sectors[stage];
  $('zone').textContent=region.zone;
  $('climate').textContent=region.weather;
  $('climateIcon').setAttribute('href','#'+region.kind);
  $('adversary').textContent=region.boss+' · '+region.bossClass;
  $('brief').style.color='#'+region.color.toString(16).padStart(6,'0');
  $('name').textContent=names[stage];
  $('callsign').innerHTML='<strong>'+ids[craft]+'</strong> '+craftNames[craft];
  const s=ships[craft];
  $('role').innerHTML='<span>'+weapons[s.weapon]+'</span><span>'+missiles[s.missile]+'</span><span>'+specials[s.special]+'</span>';
  $('kName').textContent=missiles[s.missile];
  $('kEffect').textContent=notes[s.missile];
  $('lName').textContent=specials[s.special];
  $('lEffect').textContent=notes[s.special];
  $('powerIcon').setAttribute('href','#'+s.special);
  $('fleetCount').textContent=String(craft+1).padStart(2,'0')+' / 0'+ships.length;
  $('stats').innerHTML='<strong>'+s.role+'</strong><span>机体 <b>'+s.hull+'</b></span><span>护盾 <b>'+s.shield+'</b></span><span>机动 <b>'+s.strafe+'</b></span>';
  document.body.style.setProperty('--weapon','#'+s.color.toString(16).padStart(6,'0'));
  toggleHangar(hangar);
  [...$('fleet').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===craft)));
  for(const [id,current] of [['difficulty',difficulty],['stages',stage]]){
    [...$(id).children].forEach((el,i)=>el.setAttribute('aria-pressed',i===current));
  }
}

const sound=new Sound();
const params=new URLSearchParams(location.search);
const manual=params.get('manual')==='1';
const choice=(n,d)=>[0,1,2].includes(n)?n:d;
stage=choice(Number(params.get('stage'))-1,0);
const initialCraft=params.has('craft')?Number(params.get('craft'))-1:Number(read('craft',7));
craft=ships[initialCraft]?initialCraft:7;
difficulty=choice(['easy','normal','hard'].indexOf(params.get('difficulty')),choice(+read('level',1),1));
let muted=read('mute','0')==='1',lens=0,fx,hull,hud,beforeHelp,finishDelay=0,last=0,carry=0;
let stickId=null,stickX=0,stickY=0,drag;
const held=new Set(),taps=new Set();
const keys={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyW:'up',ArrowUp:'up',KeyS:'down',ArrowDown:'down',
  KeyJ:'fire',KeyK:'missile',KeyL:'special',ShiftLeft:'boost',ShiftRight:'boost',Space:'roll'};
const recordKey=()=>['best2',stage,difficulty,craft].join(':');
function updateSound(){
  sound.mute(muted);
  $('sound').querySelector('use').setAttribute('href',muted?'#mute':'#audio');
  $('sound').title=muted?'打开声音 M':'静音 M';
  $('sound').setAttribute('aria-label',muted?'打开声音':'静音');
}
function clearControls(){
  held.clear();taps.clear();drag=null;stickId=null;stickX=stickY=0;
  document.querySelector('#stick i').style.transform='';
  for(const b of document.querySelectorAll('.pressed'))b.classList.remove('pressed');
}
function setMode(value){
  mode=document.body.dataset.mode=value;
  $('panel').hidden=!['help','paused','won','lost'].includes(mode);
  document.body.classList.remove('clean');
  clearControls();sound.update(false);
  document.activeElement?.blur();
  last=performance.now();
}
function prepare(stageId,craftId,level){
  if(mode!=='menu')return;
  if(craftId!==craft)spin=angle=0;
  stage=stageId;craft=craftId;difficulty=level;
  save('level',difficulty);save('craft',craft);
  showMenu();sound.play({type:'click'});
}
function begin(){
  toggleHangar(false);
  g=new Simulation(stage,difficulty,craft);
  setMode('playing');world.reset();fx.reset();hull.reset();hud.reset();
  $('sector').textContent=names[stage];
  $('powerIcon').setAttribute('href','#'+g.ship.special);
  finishDelay=0;carry=0;
  sound.play({type:'launch'});
  events();
}
function dialog(kind){
  const help=kind==='help',paused=kind==='paused',won=kind==='won',next=won&&stage<2;
  if(help)beforeHelp=mode;
  setMode(kind);
  $('title').textContent={help:'操作说明',paused:'作战暂停',won:'任务完成',lost:'战机损毁'}[kind];
  $('tag').textContent={help:'FLIGHT MANUAL',paused:'HOLD',won:'MISSION COMPLETE',lost:'MISSION FAILED'}[kind];
  $('guide').hidden=!help;
  $('retry').hidden=!(paused||next);
  $('back').hidden=help;
  $('report').hidden=help;
  $('accept').textContent=help?'返回':paused?'继续作战':next?'下一关':'重新出击';
  if(help)return;
  let msg=names[stage]+'  /  '+levels[difficulty]+'  /  '+ids[craft]+' '+craftNames[craft]+'\n';
  msg+='第 '+g.wave+' 波　击毁 '+g.kills+'　得分 '+g.score+'\n用时 '+timeText(g.time);
  const best=Number(read(recordKey(),0));
  if(won&&(!best||g.time<best)){save(recordKey(),g.time);msg+='　新纪录';}
  else if(best)msg+='　最佳 '+timeText(best);
  const region=sectors[stage];
  if(g.weatherDamage)msg+='\n'+region.weather+'累计损伤　'+Math.round(g.weatherDamage)+' 机体';
  if(kind==='lost')msg+='\n'+(g.lastDamage===region.kind?region.tip+'。':'边移动边射击，用翻滚躲开密集火力。');
  $('report').textContent=msg;
}
function accept(){
  if(mode==='help'){
    if(beforeHelp==='menu')return showMenu();
    if(beforeHelp==='paused')return dialog('paused');
    return setMode('playing');
  }
  if(mode==='paused')return setMode('playing');
  if(mode==='won'&&stage<2)stage++;
  begin();
}
function pause(){
  if(mode==='playing'&&g.status==='playing')dialog('paused');
  else if(mode==='paused'||mode==='help')accept();
  else if(mode==='lost'||mode==='won')showMenu();
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{
    const notice=$('notice');
    notice.textContent='浏览器未允许全屏，可使用浏览器菜单切换';
    notice.getAnimations().forEach(a=>a.cancel());
    notice.animate([{opacity:1},{opacity:1,offset:.8},{opacity:0}],2800);
  }
}
function press(action,on){
  if(on){held.add(action);taps.add(action);}else held.delete(action);
}
function input(){
  const down=k=>held.has(k)||taps.has(k);
  const state={x:stickX||Number(down('right'))-Number(down('left')),y:stickY||Number(down('up'))-Number(down('down')),
    fire:down('fire'),missile:down('missile'),special:down('special'),roll:down('roll'),boost:down('boost')};
  taps.clear();return state;
}
function setupControls(){
  addEventListener('pointerdown',()=>sound.unlock(),{capture:true});
  addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    sound.unlock();
    const k=e.code;
    if(k==='Escape'&&document.fullscreenElement)return;
    if((k==='Enter'||k==='Space')&&document.activeElement?.matches('button:focus-visible'))return;
    if(keys[k]||k==='Enter')e.preventDefault();
    if(e.repeat)return;
    if(k==='KeyM')return $('sound').click();
    if(k==='KeyF')return fullscreen();
    if(k==='Escape'&&mode==='menu'&&hangar)return toggleHangar(false);
    if(k==='Escape'||k==='KeyP')return pause();
    if(k==='KeyR'&&g&&mode!=='help')return begin();
    if(k==='Enter')return mode==='playing'?undefined:accept();
    if(mode==='menu'){
      if(k==='KeyG')return toggleHangar(!hangar);
      if(hangar&&/^Digit[1-9]$/.test(k))return prepare(stage,+k.slice(-1)-1,difficulty);
      if(/^Digit[123]$/.test(k))prepare(+k.slice(-1)-1,craft,difficulty);
      else if(k==='KeyV'||k==='ArrowRight')prepare(stage,(craft+1)%ships.length,difficulty);
      else if(k==='ArrowLeft')prepare(stage,(craft+ships.length-1)%ships.length,difficulty);
      else if(k==='KeyQ')prepare(stage,craft,(difficulty+1)%3);
      return;
    }
    if(mode!=='playing')return;
    if(k==='KeyC'){
      lens=(lens+1)%3;
      hud.message(['追尾视角','远景视角','机首视角'][lens],'',1);
    }
    if(k==='KeyH'&&!matchMedia('(pointer:coarse)').matches)document.body.classList.toggle('clean');
    if(keys[k])press(keys[k],true);
  });
  addEventListener('keyup',e=>{if(keys[e.code])press(keys[e.code],false);});
  const out=()=>{
    clearControls();
    if(mode==='playing'&&g.status==='playing')pause();
    if(mode==='help'&&beforeHelp==='playing')beforeHelp='paused';
  };
  addEventListener('blur',out);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)out();});
  $('start').onclick=begin;
  $('browse').onclick=()=>{toggleHangar(!hangar);$('browse').blur();sound.play({type:'click'});};
  ships.forEach((s,i)=>{
    const b=document.createElement('button');
    b.title=s.id+' '+s.role+' · '+weapons[s.weapon]+' / '+missiles[s.missile]+' / '+specials[s.special];
    b.innerHTML='<i></i><span><small>'+s.id+'</small>'+s.name+'</span>';
    b.firstChild.style.backgroundPosition=(i%3*50)+'% '+(Math.floor(i/3)*50)+'%';
    b.onclick=()=>prepare(stage,i,difficulty);
    $('fleet').appendChild(b);
  });
  $('prev').onclick=()=>prepare(stage,(craft+ships.length-1)%ships.length,difficulty);
  $('next').onclick=$('craft').onclick=()=>prepare(stage,(craft+1)%ships.length,difficulty);
  [...$('stages').children].forEach((b,i)=>b.onclick=()=>prepare(i,craft,difficulty));
  [...$('difficulty').children].forEach((b,i)=>b.onclick=()=>prepare(stage,craft,i));
  $('pauseBtn').onclick=pause;$('help').onclick=()=>dialog('help');
  $('accept').onclick=accept;$('back').onclick=showMenu;$('retry').onclick=begin;
  $('full').onclick=fullscreen;
  $('sound').onclick=()=>{muted=!muted;save('mute',+muted);updateSound();sound.play({type:'click'});};
  const canvas=$('view');
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    if(mode==='menu')drag={id:e.pointerId,x:e.clientX,y:e.clientY,spin,angle};
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    spin=drag.spin+(e.clientX-drag.x)*.009;
    angle=Math.max(-1.3,Math.min(.95,drag.angle+(e.clientY-drag.y)*.008));
  };
  canvas.onpointerup=canvas.onpointercancel=e=>{
    if(e.pointerId===drag?.id)drag=null;
  };
  // Mouse events fire for each button even while both are held.
  canvas.onmousedown=e=>{
    if(mode!=='playing'||e.button===1)return;
    press(e.button===2?'missile':'fire',true);
  };
  addEventListener('mouseup',e=>{
    if(e.button===0)press('fire',false);
    if(e.button===2)press('missile',false);
  });
  for(const b of document.querySelectorAll('[data-action]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);b.classList.add('pressed');press(b.dataset.action,true);};
    b.onlostpointercapture=()=>{b.classList.remove('pressed');press(b.dataset.action,false);};
  }
  const stick=$('stick');
  stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(stickId);stick.onpointermove(e);};
  stick.onpointermove=e=>{
    if(e.pointerId!==stickId)return;
    const r=stick.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
    const range=r.width*.36,scale=Math.max(range,Math.hypot(x,y));
    stickX=x/scale;stickY=-y/scale;
    stick.firstChild.style.transform='translate('+stickX*range+'px,'+-stickY*range+'px)';
  };
  stick.onlostpointercapture=e=>{
    if(e.pointerId===stickId){stickId=null;stickX=stickY=0;stick.firstChild.style.transform='';}
  };
  addEventListener('resize',()=>{world.resize();draw(0);});
}
function events(){
  for(const e of g.events){
    world.impact(e);fx.trigger(e);hull.trigger(e);hud.event(e,g);sound.play(e);
  }
  g.events.length=0;
}
function step(dt){
  if(mode==='menu'){clock+=dt;return;}
  if(mode!=='playing')return;
  fx.tick(dt,g);hull.tick(dt,g);hud.tick(dt);
  if(g.status==='playing'){
    g.step(dt,input());events();
  }else if((finishDelay+=dt)>.97)dialog(g.status);
}
function draw(dt){
  if(!g)world.menu(clock,stage,craft,spin,angle,hangar);
  else{
    world.flight(g,dt,lens);fx.draw(g,lens);hull.draw(g,lens);hud.draw(g);
    sound.update(mode==='playing'&&g.status==='playing',g.speed,g.player.boosting);
  }
  world.draw();
}
function advance(ms){
  carry+=ms/1000;
  const dt=1/60;
  while(carry>=dt-1e-10){
    carry-=dt;step(dt);
  }
  draw(ms/1000);
}
function animate(now){
  requestAnimationFrame(animate);
  const elapsed=Math.min(100,Math.max(0,now-last));
  last=now;
  if(mode==='menu'||mode==='playing'){
    if(mode==='playing')world.adapt(elapsed);
    advance(elapsed);
  }
}
function textState(){
  const info={ready:mode!=='loading',mode,hangar,roster:mode==='menu'?ids:undefined,weapon:ships[craft].weapon,missile:ships[craft].missile,special:ships[craft].special,stage:stage+1,mission:names[stage],boss:sectors[stage].boss,weather:sectors[stage].weather,craft:ids[craft],difficulty:levels[difficulty],muted,
    bestSeconds:Number(read(recordKey(),0))||null,view:lens,hud:!document.body.classList.contains('clean')};
  if(g){
    const {time,status,speed,score,kills,wave,waves,waveTimer,player,rocks,pickups}=g;
    Object.assign(info,{time,status,speed,score,kills,wave,waves,waveTimer,player,rocks,pickups,hazards:g.hazards,jamUntil:g.jamUntil,vortex:g.vortex,weatherDamage:g.weatherDamage,lastDamage:g.lastDamage,
      axes:'x right [-27,27], y up [-16,16], z negative ahead, meters. Align x/y with targets. Timers in seconds.',
      enemies:g.enemies.map(({id,type,x,y,z,r,vx,vy,hp,maxHp,enraged,windup})=>({id,type,x,y,z,r,vx,vy,hp,maxHp,enraged,windup})),
      shots:g.shots.map(({type,weapon,age,child,warped,bounced,x,y,z,vx,vy,vz,target})=>({type,weapon,age,child,warped,bounced,x,y,z,vx,vy,vz,target}))});
  }
  return JSON.stringify(info,(key,v)=>typeof v==='number'?Math.round(v*100)/100:v);
}
window.render_game_to_text=textState;
async function init(){
  try{
    updateSound();
    world=await createSpace($('view'),text=>{$('status').textContent=text;});
    fx=createEffects(world);hull=createHullDamage(world);hud=createHud(world.project);
    $('status').textContent='校准飞行系统';
    await new Promise(resolve=>requestAnimationFrame(resolve));
    world.menu(0,stage,craft,0,0);world.draw();
    setupControls();showMenu();
    window.advanceTime=advance;
    if(!manual)requestAnimationFrame(animate);
  }catch(error){
    console.error(error);
    $('status').textContent='加载失败，请启用 WebGL 2 和硬件加速，使用本地启动脚本重试。';
  }
}
init();
