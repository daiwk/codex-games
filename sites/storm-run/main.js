import {fleet} from './fleet.js';
import {raceDisplay,showFinale,animateCaption} from './race-display.js';
import {beginFinale,stepFinale,pose,finaleCamera,finishEffects} from './finale.js';
import {makeRearview} from './rearview.js';
import {createCheckpoints} from './checkpoints.js';
import {createPatrol} from './patrol.js';
import {makeMesas} from './mesas.js';
import {makeRocks} from './rocks.js';
import * as T from 'three';
import {track, titles, clamp, mix, smooth, buildWorld, textures} from './track.js';
import {makeVegetation} from './vegetation.js';
import {levels,magazine,reloadTime} from './combat.js';
import {createPads} from './pads.js';
import {createShotEffects} from './shot-effects.js';
import {grid, drive} from './race.js';
import {createWeather} from './weather.js';
import {garage} from './garage.js';
import {Sound} from './audio.js';

const $=id=>document.getElementById(id);
const sound=new Sound(), input=new Set();
const params=new URLSearchParams(location.search);
const cars=fleet.map(c=>'STORM '+c.id.toUpperCase());
for(const [i,car] of fleet.entries()){
  const option=document.createElement('button');
  option.title=cars[i]+' · '+car.weapon;
  option.setAttribute('aria-label',option.title);
  option.style.setProperty('--color',car.paint);
  $('paint').append(option);
}
let selected=params.get('difficulty');
try {selected??=localStorage.getItem('storm-run:difficulty');} catch {}
const readPref=(key,otherwise)=>{try{return localStorage.getItem('storm-run:'+key)??otherwise;}catch{return otherwise;}};
function prefer(key,value){try{localStorage.setItem('storm-run:'+key,String(value));}catch{}}
const pursuit=(params.get('event')??readPref('event','chase'))!=='battle';
const lamps=['关闭','冰蓝','琥珀','紫电'];
const price=[0,3,12,24];
let stars=Number(readPref('stars',0))||0;
let neon=Number(readPref('neon',0))||0;
if(!(price[neon]<=stars))neon=0;
function lampLabel(){
  const next=price.find(v=>v>stars);
  $('neon').textContent='★ '+stars+'  ·  '+(stars<3?'再得 '+(3-stars)+' 星解锁底盘灯':'底盘灯  '+lamps[neon]+'  ›');
  $('neon').title='N 切换底盘灯'+(next?' · '+next+' 星解锁'+lamps[price.indexOf(next)]:' · 已全部解锁');
  $('neon').disabled=stars<3;
}
function changeLamp(){
  if(g.mode!=='menu')return;
  neon=(neon+1)%price.filter(v=>v<=stars).length;
  prefer('neon',neon);lampLabel();
}
const difficulty=levels.findIndex(l=>l.id===selected);
const initialCar=params.get('car')??readPref('car','gt');
let g=grid(clamp((parseInt(params.get('stage'))||1)-1,0,4),Math.max(0,fleet.findIndex(c=>c.id===initialCar)),difficulty<0?1:difficulty,pursuit);
let muted=false, lens=0, clean=false, ready=false;
const modes=['追尾','远景','车头'];
const vehicle=()=>cars[g.car];
const timeText=t=>new Date(Math.round(t*1000)).toISOString().slice(14,23);
const km=s=>(s/1000).toFixed(2);
const remaining=()=>g.end-g.begin;
const award=['','金牌','银牌','铜牌','未通关'];
const medallions=['','#ffd264','#cfdce8','#dc9567'];
const canAdvance=()=>g.mode==='finish'&&!g.busted&&!g.wrecked&&g.rank<=3&&g.stage<3;
const records=()=> (g.pursuit?'storm-run:ten:chase:':'storm-run:ten:battle:')+track.stageLength+':'+levels[g.difficulty].id+':';
const medalKey=stage=>records()+'medal:'+stage;
const bestKey=()=> records()+'best:'+g.stage+':'+g.car;
const read=key=>{try{return +localStorage.getItem(key)||Infinity;}catch{return Infinity;}};
function save(key,value){
  const best=Math.min(read(key),value);
  try{localStorage.setItem(key,String(best));}catch{}
  return best;
}
const controls={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',ArrowDown:'brake',
  KeyB:'lookBack',KeyK:'burst',KeyJ:'fire',KeyW:'gas',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'drift',ShiftLeft:'boost',ShiftRight:'boost'};

function showMode() {
  document.body.dataset.mode=g.mode;
  showFinale(g);
  document.body.classList.toggle('clean',clean&&g.mode==='race');
  $('dialog').hidden= !['paused','help','finish'].includes(g.mode);
  $('keys').hidden=$('combatHelp').hidden=g.mode==='finish';
  $('back').hidden=g.mode==='help';
  $('retry').hidden=!canAdvance();
  $('accept').textContent=({paused:'继续竞速',finish:'再跑一次',help:'返回'})[g.mode]||'';
  $('title').textContent=({paused:'比赛暂停',finish:'第 '+g.rank+' 名',help:'驾驶操作'})[g.mode]||'';
  $('summary').textContent='';
  if(g.mode==='finish'){
    if(g.wrecked){
      $('title').textContent='翻车退赛';
      $('summary').textContent=g.harm+'　·　车身耐久 0 HP\n已行驶 '+km(g.s-g.begin)+' KM　·　'+timeText(g.elapsed)+
        '\n命中 '+g.hits+'　受击 '+g.taken+'　维修 +'+g.repairs+' HP\n漂移 '+Math.round(g.driftMetres)+' M　·　'+(g.driftScore||0)+' 分'+
        '\n耐久不足时，驶过蓝色加速板可以维修。';
      return;
    }
    const best=g.busted?read(bestKey()):save(bestKey(),g.elapsed);
    if(g.busted){
      $('title').textContent='被截停';
      $('summary').textContent='已行驶  '+km(g.s-g.begin)+' KM\n警车逼近时保持 45 KM/H 以上，蓄满后用爆发氮气甩开追兵。';
      return;
    }
    if(g.rank<=3)save(medalKey(g.stage),g.rank);
    $('title').textContent='第 '+g.rank+' 名 · '+(award[g.rank]||'未通关');
    if(canAdvance())$('accept').textContent='下一关';
    $('summary').textContent=vehicle()+'   ·   '+levels[g.difficulty].name+'   ·   '+km(remaining())+' KM\n用时  '+timeText(g.elapsed)+
      '\n个人最佳  '+timeText(best)+'\n极速  '+Math.round(g.peak)+' KM/H'+
      '\n命中 '+g.hits+'　受击 '+g.taken+'　维修 +'+g.repairs+' HP'+
      '\n耐久 '+g.hp+' HP　避险 '+(g.stormDodges||0)+' 次　退赛 '+g.opponents.filter(o=>o.wrecked).length+' 辆'+
      '\n漂移 '+Math.round(g.driftMetres)+' M　·　'+(g.driftScore||0)+' 分';
    if(g.pursuit){
      const before=stars;
      if(!g.rewarded) {
        stars+=g.stars;g.rewarded=true;prefer('stars',stars);
        if(before<3&&stars>=3){neon=1;prefer('neon',neon);}
      }
      const rewards=lamps.filter((_,i)=>price[i]>before&&price[i]<=stars);
      $('summary').textContent+='\n测速 ★ '+g.stars+' / '+g.scans*3+'　突破 '+g.dodged+'　甩脱 '+g.escapes+
        '\n爆发 '+g.burstCount+'　贴身超车 '+g.passes+'　加速板 '+g.bonuses+
        (rewards.length?'\n解锁底盘灯  '+rewards.join(' · '):'');
    }
  }
  if(g.mode==='menu') {
    lampLabel();
    [...$('variants').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(!g.pursuit))));
    $('event').textContent=g.stage===4?'全程赛':'第 '+(g.stage+1)+' 关';
    const pb=read(bestKey());
    $('record').textContent=Number.isFinite(pb)?'最佳 '+timeText(pb):'十车竞速 · 前三通关';
    $('name').textContent=titles[g.stage];$('total').textContent=km(remaining());
    const car=fleet[g.car];
    $('carName').textContent=vehicle();
    $('carNo').textContent=String(g.car+1).padStart(2,'0')+' / '+fleet.length;
    $('loadout').textContent=car.weapon;
    $('demo').setAttribute('aria-label','试射'+car.weapon);
    document.body.style.setProperty('--beam',car.beam);
    document.querySelectorAll('#difficulty button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===g.difficulty)));
    [...$('paint').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===g.car)));
    [...$('tracks').children].forEach((b,i)=>{
      const rank=read(medalKey(i));
      b.setAttribute('aria-pressed',String(i===g.stage));
      b.style.setProperty('--medal',medallions[rank]||'transparent');
      b.title=(i+1)+' '+titles[i]+(award[rank]?' · '+award[rank]:'');
    });
  }
}
function selectDifficulty(i) {
  try{localStorage.setItem('storm-run:difficulty',levels[i].id);}catch{}
  menu(g.stage,g.car,i);
}
function switchEvent(chase){
  prefer('event',chase?'chase':'battle');
  menu(g.stage,g.car,g.difficulty,chase);
}
function menu(stage=g.stage,car=g.car,level=g.difficulty,chase=g.pursuit){
  if(car!==g.car)prefer('car',fleet[car].id);
  clean=false;input.clear();g=grid(stage,car,level,chase);showMode();
}
function start() {
  input.clear();g=grid(g.stage,g.car,g.difficulty,g.pursuit);g.mode='race';showMode();
}
function pause() {
  if(g.mode==='race'){g.mode='paused';g.fireTap=g.burstTap=false;input.clear();sound.update({active:false,muted:true});}
  else if(g.mode==='paused')g.mode='race';
  else if(g.mode==='help'||g.mode==='finish')return menu();
  showMode();
}
function skipFinale(){
  if(g.mode!=='replay')return;
  stepFinale(g,5);showMode();
}
function accept(){
  if(g.mode==='paused'||g.mode==='help')pause();
  else if(canAdvance()){menu(g.stage+1);start();}
  else start();
}
function changeCar(delta=1){if(g.mode==='menu')menu(g.stage,(g.car+delta+cars.length)%cars.length);}
// A slow-motion preview uses the race renderer without spending ammunition
// or advancing any race timers. Changing car or starting clears it immediately.
function demo(){
  if(g.mode!=='menu')return;
  g.preview=g.time;
  if(!muted)sound.previewShot(g.car);
}
function shotView(frame){
  if(frame.mode!=='menu'||frame.preview==null)return frame;
  const age=(frame.time-frame.preview)*.17;
  if(age>.37){delete frame.preview;return frame;}
  const shot={owner:frame.car,s:frame.s+2.25+145*age,x:0,vx:0,life:1.48-age};
  return {...frame,mode:'preview',opponents:[],shots:[shot],muzzle:Math.max(0,.16-age)};
}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(()=>{});
}
function mute(){
  muted=!muted;$('sound').querySelector('use').setAttribute('href',muted?'#silent':'#audio');
}
function nextLens(){lens=(lens+1)%modes.length;}
function listen() {
  [...$('variants').children].forEach((b,i)=>b.onclick=()=>{switchEvent(i===0);b.blur();});
  for(const [id,fn] of Object.entries({demo,skip:skipFinale,neon:changeLamp,controls:()=>{g.mode='help';showMode();},pauseBtn:pause,
    sound:mute,full:fullscreen,vehicle:changeCar,prev:()=>changeCar(-1),next:changeCar,start,accept,retry:start,back:()=>menu(),cameraBtn:nextLens})){
    $(id).onclick=()=>{fn();$(id).blur();};
  }
  document.querySelectorAll('#difficulty button').forEach((b,i)=>b.onclick=()=>{selectDifficulty(i);b.blur();});
  [...$('tracks').children].forEach((button,i)=>button.onclick=()=>{menu(i);button.blur();});
  [...$('paint').children].forEach((button,i)=>button.onclick=()=>{menu(g.stage,i);button.blur();});
  window.addEventListener('pointerdown',()=>sound.unlock(),{passive:true});
  document.querySelectorAll('[data-input]').forEach(el=>{
    el.onpointerdown=ev=>{ev.preventDefault();el.setPointerCapture(ev.pointerId);input.add(el.dataset.input);
      if(el.dataset.input==='fire')g.fireTap=true;
      if(el.dataset.input==='burst')g.burstTap=true;};
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>input.delete(el.dataset.input);
  });
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return;
    const key=e.code;
    if((key==='Enter'||key==='Space')&&e.target instanceof HTMLButtonElement)return;
    if(key in controls||key==='Enter')e.preventDefault();
    if(e.repeat)return;
    sound.unlock();
    if(key==='KeyF')return fullscreen();
    if(key==='KeyM')return mute();
    if(g.mode==='replay'){
      if(key==='KeyR')start();
      if(['Escape','Enter','Space'].includes(key))skipFinale();
      return;
    }
    if(key==='Escape'||key==='KeyP')return pause();
    if(key==='Enter'&&g.mode!=='race')return accept();
    if(g.mode==='menu') {
      if(key==='KeyT')return switchEvent(!g.pursuit);
      if(key==='KeyN')return changeLamp();
      if(key==='KeyQ')return selectDifficulty((g.difficulty+1)%levels.length);
      if(key==='KeyV')return changeCar(e.shiftKey?-1:1);
      if(key==='KeyJ')return demo();
      if(/^Digit[1-5]$/.test(key))return menu(+key.slice(-1)-1);
      if(key==='ArrowLeft'||key==='ArrowRight')return menu((g.stage+(key==='ArrowRight'?1:4))%5);
      if(controls[key]==='gas'||key==='Space')start();
    }
    if(g.mode==='race'||g.mode==='paused'||g.mode==='finish') {
      if(key==='KeyR')return start();
      if(key==='KeyC')nextLens();
      if(key==='KeyH'&&g.mode==='race'){clean=!clean;showMode();}
      if(controls[key]&&g.mode==='race'){
        input.add(controls[key]);if(key==='KeyJ')g.fireTap=true;if(key==='KeyK')g.burstTap=true;
      }
    }
  });
  window.addEventListener('keyup',e=>input.delete(controls[e.code]));
  window.addEventListener('blur',()=>{input.clear();if(g.mode==='race')pause();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&g.mode==='race')pause();
    if(document.hidden)sound.update({active:false,muted:true});
  });
}

const rounds=[...$('ammo').children];
function combatHud(){
  $('weapon').textContent=g.reload?'装填 '+g.reload.toFixed(1)+'s':(matchMedia('(pointer:coarse)').matches?'开火':'J　开火')+'  '+g.ammo+'/'+magazine;
  rounds.forEach((bar,i)=>bar.classList.toggle('lit',i<(g.reload?(1-g.reload/reloadTime)*magazine:g.ammo)));
  $('fire').classList.toggle('loading',g.reload>0);
  $('hitText').textContent=g.hitFlash?'命中  × '+g.hits:'';
}
function chaseHud(){
  $('burst').hidden=$('statusRail').hidden=!g.pursuit;
  $('cameraFlash').style.opacity=g.flash*.27;
  if(!g.pursuit)return;
  const gate=g.gates[g.gateIndex],distance=gate?Math.max(0,Math.round(gate.s-g.s)):0;
  const gap=g.heat?Math.max(0,Math.round(g.s-Math.max(...g.patrol.map(p=>p.s)))):0;
  $('heat').textContent=g.heat?'追缉 '+('❯'.repeat(g.heat))+'  '+gap+' M':g.pursuitDelay?'已甩脱':'公路追缉';
  $('heat').classList.toggle('hot',g.heat>0);
  $('objective').textContent='★ '+g.stars+'   '+(!gate?'冲线':gate.kind==='speed'?
    '测速 '+gate.limit+' · '+distance+' M':'路障 · '+distance+' M');
  $('burst').classList.toggle('full',g.burst===1||g.burstTime>0);
  const key=matchMedia('(pointer:coarse)').matches?'':'K  ';
  $('burstLabel').textContent=g.burstTime?'爆发 '+g.burstTime.toFixed(1)+'s':key+'爆发 '+(g.burst===1?'就绪':Math.floor(g.burst*100)+'%');
  $('burst').querySelector('i').style.width=(g.burstTime?g.burstTime/2.2:g.burst)*100+'%';
  $('skill').textContent=g.skillTime?g.skill:'';
  if(g.lockTime>0){
    $('message').textContent='即将截停 · 立即加速 '+(4-g.lockTime).toFixed(1)+'s';
    $('message').dataset.tone='warn';
  }else if(gate?.kind==='block'&&distance<180){
    $('message').textContent=gate.x>0?'← 靠左避开钉带':'靠右避开钉带 →';
    $('message').dataset.tone='warn';
  }else if(g.alertTime&&!g.impact){
    $('message').textContent=g.alert;
    $('message').dataset.tone=g.alert.includes('警车')||g.alert.includes('压中')?'warn':'good';
  }
}
function hud(camera) {
  if(g.mode!=='race')return;
  combatHud();
  const i=Math.min(3,Math.floor(g.s/track.stageLength));
  $('section').textContent='0'+(i+1)+'  '+titles[i];
  $('distance').textContent=km(g.end-g.s)+' KM';
  $('progress').style.width=(1-(g.end-g.s)/remaining())*100+'%';
  $('speed').textContent=Math.round(g.speed*3.6);
  $('time').lastElementChild.textContent=timeText(g.elapsed);
  $('rank').firstChild.nodeValue=g.rank+' ';
  $('nitro').style.width=g.charge*100+'%';
  $('gear').textContent=g.gear;
  const incoming=g.shots.some(o=>o.owner!==g.car&&o.s<g.s&&g.s-o.s<55&&Math.abs(o.x-g.x)<3);
  $('message').dataset.tone=g.impact||g.bump||(!g.guard&&incoming)?'warn':g.bonus?'good':'';
  $('message').textContent=g.elapsed===0?
    (matchMedia('(pointer:coarse)').matches?'按住油门出发':'按住 W 或 ↑ 出发'):
    g.impact?'中弹减速':g.bump?'减速带':!g.guard&&incoming?'后方来袭':
    g.bonus?'加速奖励  +25% 氮气':
    Math.abs(g.gust)>.34?(g.gust>0?'强侧风  →':'←  强侧风'):
    g.stage===4&&i>0&&g.s%track.stageLength<70?titles[i]:g.end-g.s<200?'终点  '+Math.ceil(g.end-g.s)+' M':'';
  chaseHud();
  raceDisplay(g,camera);
}

function placeCamera(cam,dt) {
  if(cam.view?.enabled)cam.clearViewOffset();
  const {s,x,time:t}=g;
  const menuView=['menu','help'].includes(g.mode), portrait=cam.aspect<1.1;
  const pt=track.point(s,x), target=pt.clone();
  const theta=track.heading(s),ahead=new T.Vector3(Math.sin(theta),track.grade(s),-Math.cos(theta)),
    right=new T.Vector3(Math.cos(theta),0,Math.sin(theta));
  let fov=51;
  if(menuView) {
    const storm=g.stage===2, orbit=(storm?.29:.62)+.055*Math.sin(t*.25);
    const radius=7.40*Math.max(1,1.45/Math.max(1.1,cam.aspect),.91/cam.aspect);
    cam.position.copy(pt).addScaledVector(ahead,-radius*Math.cos(orbit)).addScaledVector(right,-radius*Math.sin(orbit));
    cam.position.y+=1.68;
    target.y+=portrait?(innerHeight<640?.12:.46):innerHeight<520?.43:.7;
    target.addScaledVector(right,portrait?0:-.68);
    fov=portrait?51:43;
  }else if(g.lookBack){
    cam.position.copy(track.point(s-2.5,x));
    cam.position.y+=1.42;
    target.copy(track.point(s-23,x*.21));
    target.y+=1.13;
    fov=portrait?53:36;
  }else{
    const chase=lens===0;
    const startSweep=chase?1-smooth(3,102,s-g.begin):0;
    const back=lens===2?0:(chase?7.54+startSweep*4.3:11.7);
    const y=lens===2?1.24:(chase?2.5+startSweep*2.53:4.26);
    cam.position.copy(track.point(s-back,x-g.side*.08-(g.driftSide||0)*.36));
    cam.position.y+=y+g.bump*.19*Math.sin(g.bump*28)+g.impact*.15*Math.cos(t*58)+g.damage*.074*Math.sin(t*85)+g.speed*.00024*Math.sin(s*2.1);
    target.copy(track.point(s+(lens===2?32:18),x*.88+g.steer*.53));
    target.y+=lens===2?1.42:1.65;
    fov=(lens===2?63:49)+6*clamp(g.speed/66)+(g.burstTime?12:g.boost||g.bonus||g.driftKick?7:0)+(portrait?14:0);
  }
  cam.fov=menuView||!g.elapsed?fov:mix(cam.fov,fov,1-Math.exp(-dt*6));
  // Keep the rear bumper above the phone's brake and drift controls.
  if(cam.aspect<.8&&!menuView&&!g.lookBack&&lens!==2)
    cam.setViewOffset(innerWidth,innerHeight,0,innerHeight*.079,innerWidth,innerHeight);
  cam.updateProjectionMatrix();cam.lookAt(target);
  if(!menuView)cam.rotateZ(g.steer*g.speed*.00049+Math.sin(t*57)*g.damage*.012);
  cam.updateMatrixWorld();
}

function wetRoad(renderer,scene,cam,mirror,rt,fx,road) {
  const normal=new T.Vector3(0,1,0),origin=track.point(g.s);
  const angle=track.heading(g.s), slope=track.grade(g.s);
  normal.set(-slope*Math.sin(angle),1,slope*Math.cos(angle)).normalize();
  mirror.copy(cam,false);
  mirror.position.addScaledVector(normal,-2*normal.dot(cam.position.clone().sub(origin)));
  mirror.up.set(0,1,0).applyQuaternion(cam.quaternion).reflect(normal);
  const dir=cam.getWorldDirection(new T.Vector3()).reflect(normal);
  mirror.lookAt(dir.add(mirror.position));mirror.updateMatrixWorld();
  fx.uProject.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  road.visible=false;
  renderer.shadowMap.autoUpdate=false;
  renderer.setRenderTarget(rt);renderer.render(scene,mirror);
  renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=true;
  road.visible=true;
}

async function init() {
  const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.18,1700);
  const mirror=new T.PerspectiveCamera(),rt=new T.WebGLRenderTarget(720,405);
  let resolution=1;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    const scale=Math.min(devicePixelRatio,2,Math.sqrt(2600000/(innerWidth*innerHeight)))*resolution;
    renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight,false);
    rt.setSize(Math.min(960,Math.ceil(innerWidth*.57)),Math.min(640,Math.ceil(innerHeight*.57)));
  }
  resize();addEventListener('resize',resize);
  const loader=$('status');
  T.DefaultLoadingManager.onProgress=(_,loaded,total)=>{
    if(!ready)loader.textContent='载入赛道与车辆　'+loaded+' / '+total;
  };
  const maps=textures();
  const [tex,vehicles,vegetation,rocks,mesas,patrol]=await Promise.all([
    maps,garage(scene,maps),makeVegetation(scene,track),makeRocks(scene,track),makeMesas(scene,track),createPatrol(scene,track,maps)
  ]);
  T.DefaultLoadingManager.onProgress=undefined;
  rocks.stampAO(vegetation.ao);
  const fx={uTime:{value:0},uWet:{value:0},uProject:{value:new T.Matrix4()},uReflection:{value:rt.texture},
    uRear:{value:0},uBrake:{value:0},uWheel:{value:0},uX:{value:0},uLight:{value:0}};
  const weather=createWeather(scene,tex,fx),world=buildWorld(scene,tex,fx,vegetation.ao);
  const checkpoints=createCheckpoints(scene,track),rear=makeRearview(renderer,scene,track,fx,$('rearFrame'));
  const pads=createPads(scene,track),effects=createShotEffects(scene,track);
  loader.textContent='正在准备光照与车辆';
  const confetti=finishEffects(scene);
  function simulate(dt) {
    const mode=g.mode;
    if(mode==='replay') {
      stepFinale(g,dt);
    }else{
      drive(g,input,dt,()=>sound.hit());
      if(mode==='race'&&g.mode==='finish'&&!g.busted){
        input.clear();clean=false;
        beginFinale(g);
      }
    }
    if(mode!==g.mode)showMode();
  }
  function draw(dt) {
    g.lookBack=g.mode==='race'&&input.has('lookBack');
    g.neon=neon;
    const frame=g.finale?pose(g):g;
    if(g.finale)finaleCamera(camera,frame);
    else placeCamera(camera,dt);
    if(g.mode==='replay')animateCaption(g);
    world.update(frame.s,g.end);vegetation(frame.s,frame.time,g.storm);rocks(frame.s);mesas(frame.s);
    vehicles(frame,!g.finale&&(g.lookBack||lens===2&&!['menu','help'].includes(g.mode)));
    fx.uRear.value=frame.s-2.24;fx.uBrake.value=Number(frame.brake);
    fx.uWheel.value=.75;fx.uX.value=g.x;
    confetti(frame);pads(frame);effects(shotView(frame),camera);patrol(frame,camera);checkpoints(frame,camera);
    const thunder=weather(frame,camera);
    if(thunder)sound.thunder(thunder==='close');
    if(g.lookBack)scene.fog.density=Math.max(.008,scene.fog.density);
    if(g.rain>.01)wetRoad(renderer,scene,camera,mirror,rt,fx,world.road);
    renderer.render(scene,camera);
    rear(g,clean||g.lookBack);
    sound.update({...frame,speed:frame.speed*3.6,active:(g.mode==='race'||g.mode==='replay')&&!document.hidden,muted});
    hud(camera);
  }
  let last=performance.now(),prev=last,frames=0,acc=0;
  const step=1/120;
  function tick(dt) {
    acc+=dt;
    while(acc>=step-1e-10){simulate(step);acc-=step;}
    draw(dt);
  }
  function animate(now) {
    requestAnimationFrame(animate);
    const dt=(now-last)/1000;
    if(dt<=0||document.hidden)return;
    if(g.mode!=='race'&&g.mode!=='replay'&&dt<.031)return;
    if((g.mode==='paused'||g.mode==='finish')&&dt<.16)return;
    last=now;
    if(g.mode==='race'&&++frames>=32){
      if(now-prev>1100&&resolution>.72){resolution*=.84;resize();}
      prev=now;frames=0;
    }else if(g.mode!=='race'){prev=now;frames=0;}
    tick(Math.min(.12,dt));
  }
  window.advanceTime=ms=>{tick(Math.max(0,ms)/1000);last=performance.now();};
  window.render_game_to_text=()=>JSON.stringify({
    mode:g.mode,vehicle:vehicle(),car:g.car,weapon:fleet[g.car].weapon,preview:g.mode==='menu'&&g.preview!=null,stage:g.stage+1,region:titles[Math.min(3,Math.floor(Math.min(g.s,g.end-.001)/track.stageLength))],
    coordinates:'s = distance in m along road, x = m right of centre line, road edges at ±6',
    begin:g.begin,finish:g.end,passed:g.mode==='finish'&&!g.busted&&!g.wrecked&&g.rank<=3,s:g.s,x:g.x,speedKph:g.speed*3.6,gear:g.gear,rank:g.rank,elapsed:g.elapsed,
    hp:g.hp,harm:g.harm,hurt:g.hurt,repairs:g.repairs,wrecked:g.wrecked,wreckTime:g.wreckTime,finale:g.finale,
    gridSize:g.opponents.length+1,retired:g.opponents.filter(o=>o.wrecked).length,hazard:g.hazard,stormHits:g.stormHits||0,stormDodges:g.stormDodges||0,
    drifting:g.drifting||false,driftScore:g.driftScore||0,driftChain:g.driftChain||0,slide:g.slide||0,driftKick:g.driftKick||0,
    remaining:g.end-g.s,boost:g.boost,charge:g.charge,skid:g.skid,hit:g.damage,
    difficulty:levels[g.difficulty].id,ammo:g.ammo,reload:g.reload,shots:g.shots,shotsFired:g.shotsFired,hits:g.hits,taken:g.taken,
    guard:g.guard,bonus:g.bonus,bump:g.bump,bonuses:g.bonuses,bumps:g.bumps,nextPads:g.pads.slice(g.padIndex,g.padIndex+3),
    event:g.pursuit?'chase':'battle',heat:g.heat,patrol:g.patrol,stars:g.stars,careerStars:stars,neon,scans:g.scans,lastScan:g.lastScan,
    burst:g.burst,burstTime:g.burstTime,burstCount:g.burstCount,escapes:g.escapes,dodged:g.dodged,spiked:g.spiked,busted:g.busted,
    lockTime:g.lockTime,draftTime:g.draftTime,passes:g.passes,driftMetres:g.driftMetres,nextGate:g.gates[g.gateIndex],
    wind:g.gust,rain:g.rain,storm:g.storm,opponents:g.mode==='menu'?[]:g.opponents,
    camera:g.finale?'结算':g.mode==='menu'?'展车':g.lookBack?'回望':modes[lens],muted,clean,ready
  },(_,v)=>typeof v==='number'?Math.round(v*1000)/1000:v);
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  draw(1/60);
  showMode();listen();ready=true;
  last=performance.now();requestAnimationFrame(animate);
}
init().catch(err=>{console.error(err);$('status').textContent='加载失败，请用 play-storm 启动并启用 WebGL 2。 '+err.message;});
