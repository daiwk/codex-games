(function () {
'use strict';
const canvas = document.getElementById('lake');
const cover = document.getElementById('cover');
const stage = document.getElementById('stage');
const g = canvas.getContext('2d', {alpha:false});
if (!g) {stage.textContent='当前设备暂不支持画布，请更换设备打开'; return;}
const ink='#192421', jade='#246354', red='#a53727', paper='#faf8ee', tau=2*Math.PI;
const art={}, keys={}, cds={}, held={}, puffs=[], rings=[];
const A={hit:[.414,.513,.579],wind:.8,dash:.61,fall:.82,step:.345};
const names=['清','淡','重','浓','焦'];
const controls={j:'hit',k:'step',' ':'step',q:'dash',e:'wind',f:'fall',v:'ride',t:'boss',p:'pause',r:'reset',b:'grove'};
const sdk=window.xhs && window.xhs.miniTool;
let version=0, win=null, sound=null, W,H,top,bottom,pad,unit,cx,cy,buttons=[],pixel=1;
// The combat plane stays in game metres. UI, visual scale and clipping are
// derived from the current safe rectangle, never from the arena diameter.
const lakeX=24,lakeZ=20, trails=[],stains=[],leaves=[],skerries=[];
let viewX=0,viewZ=0,zoom=1,pitch=.62,baseUnit=1,left=0,right=0,safeW,safeH;
let driveX=0,driveZ=0,waypoint=null,lock=null,stickX,stickY,landscape;
let pressure=0,qualityFrames=0,qualityLag=0,requestPending=false;
const pi=Math.PI;
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a,b,u)=>a+(b-a)*u;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
let hero,actors,boss,round=1,challenge=false,mode='ready',clock=0,pause=false,uiTime=0;
let combo=0,chain=0,tone=0,dry=0,freeze=0,hurt=0,shake=0,aggression=0,slow=0;
let stick=null,command='',queued=0,perks,choices=[],previous=0,loaded=false;
function invoke(name,min,args) {
  if (version<min || !sdk || typeof sdk[name]!=='function') return Promise.resolve(null);
  try {return Promise.resolve(sdk[name](args)).catch(()=>null);} catch(e) {return Promise.resolve(null);}
}
function wake() {invoke('setKeepScreenOn',9550,{keepScreenOn:mode==='battle' && !pause && !document.hidden});}
async function discover(){
  let o=window.xhs && window.xhs.launchOptions;
  if (!o || !o.miniToolEnv) o=await invoke('getLaunchOptions',0,{});
  const v=o && o.miniToolEnv && o.miniToolEnv.buildVersion;
  if (/^[1-9]\d{6,}$/.test(String(v))) version=Math.floor(Number(v)/1000);
  await safeArea();
  if (mode==='battle') wake();
}
async function safeArea(){
  win=await invoke('getWindowInfo',9490,{});
  resize();
}
function resize(){
  W=Math.max(1,window.innerWidth); H=Math.max(1,window.innerHeight);
  const css=window.getComputedStyle(document.getElementById('safe'));
  function inset(edge){
    return css.getPropertyValue ? parseFloat(css.getPropertyValue('--safe-area-inset-'+edge))||0 : 0;
  }
  top=Math.max(parseFloat(css.paddingTop)||0,inset('top'));
  bottom=Math.max(parseFloat(css.paddingBottom)||0,inset('bottom'));
  left=inset('left');right=inset('right');
  if(win && win.windowWidth && win.windowHeight){
    const sy=H/win.windowHeight,sx=W/win.windowWidth,s=win.safeArea;
    if(s){
      top=Math.max(top,(s.top||0)*sy);bottom=Math.max(bottom,H-(s.bottom||win.windowHeight)*sy);
      left=Math.max(left,(s.left||0)*sx);right=Math.max(right,W-(s.right||win.windowWidth)*sx);
    }
    if(win.gestureArea)left=Math.max(left,(win.gestureArea.right||0)*sx);
    const menu=win.menuButtons||{};
    Object.keys(menu).forEach(k=>{if(menu[k])top=Math.max(top,(menu[k].bottom||0)*sy);});
  }
  top=Math.min(top,H*.25);bottom=Math.min(bottom,H*.18);
  left=Math.min(left,W*.16);right=Math.min(right,W*.16);
  safeW=W-left-right;safeH=H-top-bottom;
  landscape=safeW>safeH*1.16;
  pad=Math.min(68,safeW*.128,safeH*.128);
  pixel=Math.min(slow>=20?1:1.68,window.devicePixelRatio||1,Math.sqrt(1360000/(W*H)));
  const ww=Math.round(W*pixel),hh=Math.round(H*pixel);
  if(canvas.width!==ww||canvas.height!==hh){canvas.width=ww;canvas.height=hh;}
  g.setTransform(pixel,0,0,pixel,0,0);
  cx=left+safeW*.5;
  cy=top+safeH*(landscape? .619:.537);
  pitch=landscape? .57:.78;
  baseUnit=Math.min(safeW/8.85,safeH/(landscape?8.1:10.74));
  unit=baseUnit*zoom;
  stickX=left+pad*1.54;stickY=H-bottom-pad*1.60;

}
function ring(a,size,color,time){
  if(rings.length>=36)rings.shift();
  rings.push({x:a.x,z:a.z,r:size,c:color,t:0,life:time||.6});
}
function mark(a,r,c){
  if(stains.length>=34)stains.shift();
  stains.push({x:a.x,z:a.z,r,c,t:0,life:3.8,rot:Math.random()*tau});
}
function dab(a,color,n){
  for(let i=0;i<n;i++){
    if(puffs.length>=(slow>=20?32:82))puffs.shift();
    const d=Math.random()*tau,v=1+Math.random()*3.4;
    puffs.push({x:a.x,z:a.z,h:1+Math.random()*.43,dx:v*Math.cos(d),dz:v*Math.sin(d),
      dh:Math.random()*6-1,t:0,c:i%6===0?paper:color,w:.018+Math.random()*.057,life:.6});
  }
}
function point(a){return [cx+(a.x-viewX)*unit,cy+(a.z-viewZ)*unit*pitch];}
function floorPoint(x,y){return {x:viewX+(x-cx)/unit,z:viewZ+(y-cy)/(unit*pitch)};}
function camera(dt){
  let sx=0,sz=0,n=0,span=0;
  for(let i=1;i<actors.length;i++){
    const a=actors[i],d=distance(a,hero);
    if(!a.hp || d>9)continue;
    const w=1-smooth((d-3.2)/5.8);
    sx+=(a.x-hero.x)*w;sz+=(a.z-hero.z)*w;n+=w;
    span=Math.max(span,w*Math.hypot(a.x-hero.x,(a.z-hero.z)*pitch));
  }
  // Loosen the framing for a gallop, a leap or an enclosing group. Far
  // enemies are indicated at the edge, never allowed to drag the hero away.
  const active=hero.state==='cut' && ['dash','step','fall'].includes(hero.action);
  const moving=Math.hypot(driveX,driveZ);
  const goal=clamp(1.18-.066*span-.1*moving-(hero.ride? .128:0)-(active? .13:0)+pressure,.72,1.16);
  zoom=mix(zoom,goal,1-Math.exp(-dt*4.6));unit=baseUnit*zoom;
  // Let the runner cross a visible part of the playfield before panning.
  // Re-centre gently once the player stops. On a tall screen there is
  // more usable travel along z, and room to see the wake behind a horse.
  const driftX=clamp(viewX-hero.x,-safeW*.135/unit,safeW*.135/unit);
  const driftZ=clamp(viewZ-hero.z,-safeH*.098/(unit*pitch),safeH*.098/(unit*pitch));
  const tx=hero.x+.52*sx/(.55+n)+driftX*moving*.84+.49*driveX;
  const tz=hero.z+.52*sz/(.55+n)+driftZ*moving*.85+.49*driveZ;
  const follow=1-Math.exp(-dt*(active?6.3:4.1));
  viewX=mix(viewX,tx,follow);viewZ=mix(viewZ,tz,follow);
  const limitX=safeW*(landscape? .185:.236)/unit;
  const limitZ=safeH*(landscape? .124:.146)/(unit*pitch);
  viewX=clamp(viewX,hero.x-limitX,hero.x+limitX);
  viewZ=clamp(viewZ,hero.z-limitZ,hero.z+limitZ);
}

function audioEnable(){
  const AC=window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try{if(!sound)sound=new AC();if(sound.state==='suspended')sound.resume().catch(()=>{});}catch(e){}
}
function chime(hz,length,gain){
  if(!sound || sound.state!=='running')return;
  const t=sound.currentTime, v=sound.createGain(), o=sound.createOscillator();
  o.type='triangle';o.frequency.value=hz;
  o.frequency.exponentialRampToValueAtTime(hz*.52,t+length);
  v.gain.value=gain;v.gain.exponentialRampToValueAtTime(.0001,t+length);
  o.connect(v);v.connect(sound.destination);o.start(t);o.stop(t+length+.01);
}
function actor(kind,x,z,hp){
  return {kind,x,z,hp,max:hp,face:x<0?1:-1,state:'idle',t:0,dur:1,dx:0,dz:0,action:'',walk:0,run:false,immune:0,flash:0,wait:.35,seq:0,ride:false,kx:0,kz:0,fx:1,fz:0,fade:0};
}
const pool=[['藏锋','连斩伤害 +25%'],['回澜','回风冷却 −25%'],['叠翠','气血上限 +30'],['凌波','闪避冷却 −25%'],['听雨','击倒回血 12'],['沉香','退墨速度 −40%']];
function start(fresh){
  if(fresh){round=challenge?2:1;perks=[0,0,0,0,0,0];}
  let prev=hero;
  hero=actor('hero',-1.62,2.34,100+30*perks[2]);
  if(!fresh){hero.hp=Math.min(hero.max,prev.hp+18);hero.ride=prev.ride;}
  let mult=1+.16*(round-1);
  boss=round%2?null:actor('boss',2.4,-1.2,680*(1+.155*(round-2)));
  actors=boss?[hero,boss]:[hero,actor('enemy',2.62,.4,172*mult),actor('enemy',-2.77,-2.23,179*mult),actor('enemy',.68,-3.95,186*mult)];
  actors.forEach((a,i)=>{a.wait=.28+.52*i;a.slot=i;});
  for(let k in cds)cds[k]=0;
  puffs.length=rings.length=stains.length=trails.length=0;
  zoom=.965;unit=baseUnit*zoom;lock=waypoint=null;pressure=0;
  viewX=viewZ=combo=chain=tone=dry=freeze=hurt=shake=clock=aggression=0; pause=false;
  mode=fresh?'ready':'battle';release();wake();
}
function release(){
  stick=null;command='';waypoint=null;driveX=driveZ=0;
  Object.keys(held).forEach(k=>delete held[k]);Object.keys(keys).forEach(k=>delete keys[k]);
}
function issue(action){
  if(action==='grove'){changeScene();return;}
  if(action==='reset'){start(true);return;}
  if(action==='pause'){pause=!pause;release();wake();return;}
  if(pause){if(action==='boss'){challenge=!challenge;start(true);}return;}
  if(mode==='lost'){start(true);return;}
  if(mode==='reward'){
    const n=Number(action)-1;
    if(choices[n]!==undefined){perks[choices[n]]++;if(choices[n]===2)hero.hp=hero.max+30;round++;start(false);}
    return;
  }
  if(action==='boss'){if(mode==='ready'){challenge=!challenge;start(true);}return;}
  if(action&&!cds[action]){command=action;queued=.35;}
}
function toward(a,b){
  const d=distance(a,b)||1;
  return [(b.x-a.x)/d,(b.z-a.z)/d];
}
function state(a,s,dur){
  a.t=0;a.dur=dur;a.state=s;a.run=false;a.hit=false;
}
function inside(a){
  const n=Math.hypot(a.x/lakeX,a.z/lakeZ);
  if(n>1){a.x/=n;a.z/=n;}
}
function face(a,x,z){
  a.fx=x;a.fz=z;
  if(Math.abs(x)>.14)a.face=x<0?-1:1;
}
function move(a,dx,dz,value){
  const px=a.x,pz=a.z;
  a.x+=dx*value;a.z+=dz*value;inside(a);
  const travel=Math.hypot(a.x-px,a.z-pz);
  if(travel<.0001)return;
  if(a.state==='idle')face(a,dx,dz);
  a.walk+=travel;a.run=true;
  if(a.stepAt===undefined || a.walk>a.stepAt){
    a.stepAt=a.walk+(a.ride? .82:1.18);
    ring(a,a.ride?1.06:.77,jade);
    if(a===hero && a.state==='idle')chime(a.ride?122:197,.085,a.ride? .046:.016);
  }
}
function damage(a,n,from,heavy){
  if(a.immune>0||a.hp<=0)return;
  const me=a===hero,v=toward(from,a),push=me?4.5:heavy?6.32:2.4;
  if(a!==boss){a.kx=v[0]*push;a.kz=v[1]*push;}
  a.hp=Math.max(0,a.hp-n);
  a.flash=.135;freeze=heavy? .072:.041;shake=heavy? .186:.104;pressure=heavy? .117:.055;
  dab(a,me?red:ink,heavy?26:14);mark(a,heavy?1.15:.75,me?red:ink);
  if(me){
    hurt=.34;a.immune=.74;tone=Math.max(0,tone-1.35);
    invoke('vibrateShort',9500,{type:'medium'});
  }else{
    tone=Math.min(4,tone+1);dry=2.2;
    if(!a.hp)hero.hp=Math.min(hero.max,hero.hp+perks[4]*12);
    if(a===boss && !a.fury && a.hp<a.max*.5){a.fury=true;a.seq=2;ring(a,3.8,red);}
  }
  if(a!==boss || !a.hp){
    state(a,a.hp?'hurt':'dead',a.hp? .26:.59);a.wait=Math.max(a.wait,.54);
  }
  if(!a.hp){dab(a,ink,24);ring(a,2.1,ink);}
  chime(me?103:heavy?128:199,.22,.116);
}
function attack(a,name,dx,dz,duration,length){
  state(a,'cut',duration);a.action=name;a.dx=dx;a.dz=dz;a.length=length;
  a.ox=a.x;a.oz=a.z;a.after=0;face(a,dx,dz);
  chime(a===hero?(name==='hit'?460+70*a.idx:580):260,.19,.057);
  if(name==='step'||name==='dash'||name==='rush'||name==='fall')ring(a,1.24,a===hero?jade:red);
}
function actionDone(a){
  const t=a.t/a.dur;
  if(a.state==='idle')return true;
  return a.state==='cut'&&t>(a.action==='hit'?[.64,.83,.72][a.idx]:
    {wind:.91,dash:.78,fall:.82,step:.9}[a.action]);
}
function human(dt,x,z){
  const a=hero,amount=Math.hypot(x,z);
  const act=command || (keys.j || Object.keys(held).some(k=>held[k]==='hit')?'hit':'');
  if(a.state!=='idle' && !(act && (actionDone(a) ||
    (act==='step' && a.state==='cut' && a.t<a.dur*.27))))return;
  let nearest=null,best=Infinity;
  const ux=amount?x/amount:0,uz=amount?z/amount:0;
  actors.forEach(b=>{
    if(b===a||b.hp<=0)return;
    const d=distance(a,b),v=toward(a,b);
    const score=d-1.48*(ux*v[0]+uz*v[1])-(b===lock?2.4:0);
    if(score<best){nearest=b;best=score;}
  });
  if(!nearest)return;
  const dir=toward(a,nearest),dist=distance(a,nearest);
  if(act && !cds[act]){
    command='';waypoint=null;lock=null;
    if(act==='ride'){
      state(a,'idle',1);a.ride=!a.ride;cds.ride=1.45;a.immune=.28;
      ring(a,2,jade);mark(a,.92,ink);chime(370,.38,.08);
    }else if(act==='step'){
      attack(a,act,amount?ux:-dir[0],amount?uz:-dir[1],A.step,a.ride?3.84:2.88);
      a.immune=.36;cds.step=.76*Math.pow(.75,perks[3]);
    }else if(A[act]){
      if(chain<=0)combo=0;
      a.idx=combo;
      const duration=act==='hit'?A.hit[combo]:A[act];
      combo=act==='hit'?(combo+1)%3:0;chain=duration+.36;
      if(act==='wind'){cds.wind=5.7*Math.pow(.75,perks[1]);a.immune=.83;}
      if(act==='dash')cds.dash=2.45;
      if(act==='fall'){cds.fall=4.17;a.immune=.55;}
      const rush=act==='dash'||act==='fall';
      const reach=act==='dash'?(a.ride?6.1:3.8):act==='fall'?(a.ride?4.98:4.68):
        a.ride?1.72:act==='wind'? .48:[.84,.63,.88][a.idx];
      const auto=!amount||(dist<(rush?(a.ride?8.2:6.65):3.84)&&ux*dir[0]+uz*dir[1]>(rush? .69:-.15));
      const length=auto?clamp(dist-(a.ride?1.87:1.72),0,reach):reach;
      attack(a,act,auto?dir[0]:ux,auto?dir[1]:uz,duration,length);
    }
  }else if(amount)move(a,x,z,(a.ride?8.85:5.12)*dt);
  else face(a,dir[0],dir[1]);
}
const reach={jab:2.62,slash:2.75,rush:7,sweep:3.6,nova:5,wind:3.76,fall:3.08,dash:2.82};
function ai(a,dt){
  const d=distance(a,hero),v=toward(a,hero),big=a===boss;
  if(a.state==='tell' && a.t>=a.dur){
    const act=a.action;
    attack(a,act,a.dx,a.dz,{nova:.93,sweep:.79,rush:.73,jab:.57,slash:.64}[act],
      act==='rush'?6.4:act==='jab'? .43:0);
    a.wait=a.dur+(big?(a.fury? .56:.84):.92);
    return;
  }
  if(a.state!=='idle')return;
  if(big && a.wait>0 && a.seq>0)return;
  let action=big?['rush','sweep','nova','sweep','rush','nova'][a.seq%6]:
    ((a.seq+a.slot)%3===0?'slash':'jab');
  if(big && d>4.65)action='rush';
  const near=big?{rush:6.55,nova:4.62,sweep:3.15}[action]:2.34;
  const eager=big||(a.wait<.24 && aggression<.45);
  const keep=eager?near-.23:2.55+.32*a.slot;
  if(d<=near && a.wait<=0 && aggression<=0){
    a.seq++;a.dx=v[0];a.dz=v[1];face(a,a.dx,a.dz);a.action=action;
    state(a,'tell',big?({rush:.82,sweep:.72,nova:1.13}[action]*(a.fury? .77:1)):(action==='jab'? .42:.54));
    chime(big?144:228,a.dur,.04);aggression=Math.max(.6,.97-round*.035);
  }else if(d>keep+.17){
    const angle=eager?0:Math.sin(clock*1.35+2.3*a.slot)*.51;
    const speed=big?(a.fury?4.75:3.5):clamp((d-keep)*4.1,1.18,3.09+.16*a.slot);
    move(a,v[0]*Math.cos(angle)-v[1]*Math.sin(angle),v[1]*Math.cos(angle)+v[0]*Math.sin(angle),dt*speed);
  }else if(!eager){
    const side=(a.slot%2?1:-1)*.67,back=d<keep-.45?-.89:0;
    move(a,v[0]*back-v[1]*side,v[1]*back+v[0]*side,dt);
    face(a,v[0],v[1]);
  }
}
function animate(a,dt){
  if(a.state==='hurt' && a.t>=a.dur)state(a,'idle',1);
  if(a.state!=='cut')return;
  const u=a.t/a.dur,act=a.action;
  const end=act==='step'? .86:act==='fall'? .61:act==='rush'? .51:.44;
  const start=act==='step'?0:.10;
  const ramp=t=>smooth((t-start)/(end-start));
  const travel=a.length*(ramp(u)-ramp(u-dt/a.dur));
  if(travel){
    if(['dash','rush','step','fall'].includes(act) && a.t>=a.after){
      if(trails.length>=16)trails.shift();
      const f=pose(a);
      trails.push({x:a.x,z:a.z,row:f.row,f:f.f,skin:f.skin,face:a.face,t:0,life:.25});
      a.after=a.t+.046;
    }
    move(a,a.dx,a.dz,travel);
  }
  if(!a.hit && act!=='step' && u>=({fall:.54,nova:.49,rush:.18,sweep:.21,wind:.24,dash:.31}[act]||.39)){
    if(act==='rush'){
      const dx=hero.x-a.x,dz=hero.z-a.z,along=(hero.x-a.ox)*a.dx+(hero.z-a.oz)*a.dz;
      if(u<=.52 && along>=0 && along<=7 && Math.abs(dx*a.dz-dz*a.dx)<1.2 && Math.abs(dx*a.dx+dz*a.dz)<1.94){
        a.hit=true;damage(hero,19,a,true);
      }
    }else{
      a.hit=true;
      const r=act==='hit'?(a.ride?2.85:2.62):reach[act];
      if(['wind','sweep','nova','fall'].includes(act)){
        ring(a,r,a===hero?jade:red,.68);mark(a,r*.57,ink);dab(a,a===hero?jade:red,15);
        chime(a===hero?362:96,.41,.085);
      }
      if(a!==hero){
        const v=toward(a,hero);
        if(distance(a,hero)<r && (a===boss||act==='slash'||v[0]*a.dx+v[1]*a.dz>.32))
          damage(hero,(a===boss?(act==='nova'?24:18):13)*(1+.085*(round-1)),a,a===boss);
      }else actors.forEach(b=>{
        if(b===a||!b.hp||distance(a,b)>r)return;
        const v=toward(a,b),dot=v[0]*a.dx+v[1]*a.dz;
        if(act==='dash'&&(dot<0||Math.abs((b.x-a.x)*a.dz-(b.z-a.z)*a.dx)>1.02))return;
        if(act==='hit' && a.idx!==1 && dot<-.14)return;
        const power=act==='hit'?[16,21,29][a.idx]*(1+.25*perks[0]):{dash:32,wind:38,fall:43}[act];
        const exposed=b===boss && b.state==='idle' && b.wait>0 && b.seq>0;
        damage(b,power*(1+.07*Math.floor(tone))*(a.ride?(act==='dash'?1.32:1.08):1)*(exposed?1.25:1),a,act!=='hit'||a.idx===2);
      });
    }
  }
  if(u>=1)state(a,'idle',1);
}
function tick(dt){
  if(pause || mode==='reward' || mode==='lost')return;
  uiTime+=dt;
  let x=stick?stick.dx:(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
  let z=stick?stick.dz:(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
  if(x||z){waypoint=null;lock=null;}
  else if(waypoint){
    const dest=lock&&lock.hp?lock:waypoint;
    if(distance(hero,dest)<(lock?1.98:.115)||lock&&!lock.hp)waypoint=null;
    else{const v=toward(hero,dest);x=v[0];z=v[1];}
  }
  const norm=Math.max(1,Math.hypot(x,z));x/=norm;z/=norm;
  driveX=x;driveZ=z;
  if(mode==='ready'){if(!x&&!z&&!command&&!keys.j)return;mode='battle';wake();}
  if(freeze>0){freeze-=dt;return;}
  clock+=dt;aggression-=dt;chain-=dt;dry-=dt;shake-=dt;hurt-=dt;
  pressure*=Math.exp(-dt*10);
  if(dry<=0)tone=Math.max(0,tone-dt*.97*Math.pow(.6,perks[5]));
  for(let k in cds)cds[k]=Math.max(0,cds[k]-dt);
  actors.forEach(a=>{
    a.t+=dt;a.wait-=dt;a.immune-=dt;a.flash-=dt;a.run=false;
    if(!a.hp)return;
    if(Math.abs(a.kx)+Math.abs(a.kz)>.02){
      const loss=Math.exp(-dt*11);
      a.x+=a.kx*(1-loss)/11;a.z+=a.kz*(1-loss)/11;
      a.kx*=loss;a.kz*=loss;inside(a);
    }
    if(a===hero)human(dt,x,z);else ai(a,dt);
    animate(a,dt);
  });
  queued-=dt;if(queued<=0)command='';
  actors.forEach((a,i)=>actors.slice(i+1).forEach(b=>{
    if(!a.hp||!b.hp)return;
    const d=distance(a,b),gap=(a.ride?1.87:b===boss?1.4:1.22)-d;
    if(gap<=0)return;
    const v=d?toward(a,b):[1,0],f=b===boss?1:.5;
    a.x-=v[0]*gap*f;a.z-=v[1]*gap*f;b.x+=v[0]*gap*(1-f);b.z+=v[1]*gap*(1-f);inside(a);inside(b);
  }));
  camera(dt);
  [rings,puffs,stains,trails].forEach(list=>{for(let i=list.length-1;i>=0;i--){list[i].t+=dt;if(list[i].t>list[i].life)list.splice(i,1);}});
  if(!hero.hp && hero.t>.5){mode='lost';wake();release();}
  else if(hero.hp && !actors.slice(1).some(a=>a.hp || a.t<.58)){
    mode='reward';wake();release();choices=[];
    const options=[0,1,2,3,4,5];
    while(choices.length<3)choices.push(options.splice(Math.floor(Math.random()*options.length),1)[0]);
    chime(784,.8,.16);
  }
}
function label(text,x,y,size,color,strong){
  g.fillStyle=color||ink;g.font=(strong?'bold ':'')+size+'px "STKaiti","Kaiti SC",serif';
  g.textAlign='center';g.textBaseline='middle';g.fillText(text,x,y);
}
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
function oval(x,y,w,h,c,fill){
  g.beginPath();g.ellipse(x,y,w,h,0,0,tau);
  if(fill){g.fillStyle=c;g.fill();}else{g.strokeStyle=c;g.stroke();}
}
function line(x,y,X,Y,width,color){
  g.lineWidth=width;g.strokeStyle=color;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
}
function poly(points,c){
  g.beginPath();g.moveTo(points[0],points[1]);
  for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
  g.closePath();g.fillStyle=c;g.fill();
}
// Keep the cloud line separate from the skimming water plane. The distant
// shore moves slowly; rocks, petals, the taiji and foam are world anchored.
function prepareLake(){
  let seed=20315;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  for(let i=0;i<112;i++){
    const a=tau*i/112,r=1.05+random()*.083;
    skerries.push({x:Math.cos(a)*lakeX*r,z:Math.sin(a)*lakeZ*r,size:.42+random()*.85,angle:a,post:i%7===0});
  }
  for(let i=0;i<240;i++){
    const a=random()*tau,r=Math.sqrt(random())*1.1;
    leaves.push({x:Math.cos(a)*lakeX*r,z:Math.sin(a)*lakeZ*r,size:.36+random()*.82,angle:a*10});
  }
}
function horizon(){
  rect(0,0,W,H,'#f3f2eb');
  const horizonY=Math.min(cy-unit*pitch*4.45,H*(landscape? .31:.32))-viewZ*H*.00135;
  const h=Math.max(.18*H,Math.min(horizonY,landscape?H*.27:H*.31));
  const bw=Math.max(W*1.20,h*(landscape?4.24:3.38));
  const shift=.5+(viewX/lakeX)*.365;
  const x=-(bw-W)*shift;
  g.drawImage(art.lake,0,0,1344,255,x-6,-6,bw+12,h+6);
  // Sample clean areas of the same paper stock for lake and mist.
  const rows=slow>=20?1:Math.max(1,Math.ceil((H-h)/178));
  const height=(H-h+8)/rows;
  for(let i=0;i<rows;i++){
    g.drawImage(art.lake,626,176,183,80,-6,h+i*height-1,W+12,height+1);
  }
  g.globalAlpha=.42;rect(-6,h-1,W+12,H-h+8,'#eaf0ec');g.globalAlpha=1;
  if(slow<20){
    for(let j=0;j<10;j++){
      g.globalAlpha=(10-j)*.038;
      g.drawImage(art.lake,0,255-3*j,1344,3,x-6,h+j*3,bw+12,3.8);
    }
    g.globalAlpha=1;
  }
}
function taiji(){
  const p=point({x:0,z:0}),r=5.33*unit;
  if(p[0]+r*1.37<0 || p[0]-r*1.37>W || p[1]+r*1.37*pitch<0 || p[1]-r*1.37*pitch>H)return;
  g.save();g.translate(p[0],p[1]);g.scale(r,r*pitch);
  g.rotate(-.23);
  g.globalAlpha=.195;
  g.fillStyle=ink;g.beginPath();g.arc(0,0,1,pi/2,pi*1.5);
  g.arc(0,-.5,.5,-pi/2,pi/2);g.arc(0,.5,.5,-pi/2,pi/2,true);g.fill();
  g.globalAlpha=.75;oval(0,-.5,.111,.111,paper,true);
  g.globalAlpha=.24;oval(0,.5,.111,.111,ink,true);
  g.lineWidth=.018;oval(0,0,1,1,ink,false);
  g.lineWidth=.004;oval(0,0,1.032,1.032,ink,false);oval(0,0,1.214,1.214,ink,false);
  g.globalAlpha=.15;
  for(let i=0;i<8;i++){
    const pattern=[7,3,5,1,0,4,2,6][i];
    for(let j=0;j<3;j++){
      const y=1.052+.048*j;
      if(pattern&(1<<j))rect(-.161,y,.322,.027,ink);
      else {rect(-.161,y,.141,.027,ink);rect(.02,y,.141,.027,ink);}
    }
    g.rotate(pi/4);
  }
  g.globalAlpha=.105;g.strokeStyle=ink;
  for(let i=0;i<6;i++){
    g.lineWidth=.002+i*.00085;g.beginPath();g.arc(0,0,.986+.009*i,i*.98,i*.98+2.37);g.stroke();
  }
  g.restore();
}
function bank(q){
  const pos=point(q),x=pos[0],y=pos[1],r=unit*q.size;
  if(x<-2*r||x>W+2*r||y<-r||y>H+r*2)return;
  g.save();g.translate(x,y);g.scale(r,r);
  oval(0,.035,.99,.15,'rgba(20,45,44,.15)',true);
  poly([-.82,0,-.62,-.21,-.32,-.32,.27,-.47,.74,-.25,.89,.05,.21,.11,-.51,.09],'#647370');
  poly([-.79,.015,-.17,-.18,.27,-.47,.35,-.25,.59,-.07,.83,.05,-.13,.08],'#394743');
  poly([-.67,-.176,-.24,-.41,.25,-.47,-.14,-.24],'#a9afa7');
  if(q.post){
    rect(-.069,-1.6,.138,1.56,ink);rect(-.031,-1.41,.018,1.26,'#9d9181');
    rect(-.16,-1.64,.32,.41,red);rect(-.092,-1.61,.138,.35,'#d88958');
    poly([-.32,-1.59,0,-1.89,.32,-1.59],ink);rect(-.2,-1.26,.4,.053,ink);
    if(!bamboo){g.globalAlpha=.23;rect(-.043,.1,.086,.83,ink);rect(-.15,.93,.30,.22,red);}
  }else if(Math.sin(q.angle*15)>0){
    for(let i=0;i<7;i++){
      const dx=i*.121-.35,w=.04;
      poly([dx*.13,-.14,dx-w,-.65-.23*Math.sin(i*4),dx*.21,-.43],'#324d40');
    }
  }
  g.restore();
}
// Four original bamboo brush stamps are built once, lazily, at first visit.
// Their bevel, broken joint lines, twigs and lanceolate leaves all share the
// game's ink palette. The stamps also supply the oblique floor shadows.
const culms=[];
let bamboo=false;
function bambooStamp(k){
  const c=document.createElement('canvas');
  c.width=260;c.height=500;
  const b=c.getContext('2d');
  if(!b)return null;
  const tone=['#263932','#314943','#192e2a','#3c4e42'][k];
  const width=[9,14,17,11][k];
  const tilt=[-32,17,-19,38][k];
  let seed=401+121*k;
  function dice(){seed=seed*16807%2147483647;return seed/2147483647;}
  const stem=y=>130+tilt*(1-y/500)+2.3*Math.sin(y*.012+k);
  function stroke(x,y,X,Y,w,col){
    b.strokeStyle=col;b.lineWidth=w;b.beginPath();b.moveTo(x,y);b.lineTo(X,Y);b.stroke();
  }
  function brush(x,y,X,Y,w){
    const a=Math.atan2(Y-y,X-x),dx=Math.sin(a)*w,dy=-Math.cos(a)*w;
    b.beginPath();b.moveTo(x,y);
    b.quadraticCurveTo(mix(x,X,.41)+dx,mix(y,Y,.34)+dy,X,Y);
    b.quadraticCurveTo(mix(x,X,.47)-dx*.52,mix(y,Y,.42)-dy*.52,x,y);
    b.fillStyle=tone;b.fill();
  }
  let y=498,side=k%2===0?1:-1;
  while(y>0){
    const Y=y-51-dice()*43,x=stem(y),X=stem(Y),w=width*(.56+.44*y/500);
    stroke(x,y,X,Y,w,tone);
    stroke(x-w*.28,y-2,X-w*.28,Y+1,w*.24,'rgba(232,246,218,.24)');
    stroke(x+w*.38,y,X+w*.38,Y+1,w*.19,'rgba(0,8,7,.41)');
    stroke(X-w*.68,Y,X+w*.7,Y-1,2.4,ink);
    stroke(X-w*.48,Y+2,X+w*.36,Y+2,1.65,'rgba(241,238,209,.56)');
    if(Y>15 && Y<433 && dice()>.12){
      side*=-1;
      const tx=X+side*(36+dice()*29),ty=Y-29-dice()*28;
      brush(X,Y,tx,ty,2.72);
      for(let i=0;i<3;i++){
        const bx=mix(X,tx,.55+.2*i),by=mix(Y,ty,.52+.22*i);
        const fx=bx+(10+dice()*21)*side,fy=by+22-dice()*39;
        brush(bx,by,fx,fy,1.86);
        for(let j=0;j<5;j++){
          const angle=dice()*1.97-.34,len=16+dice()*33;
          b.globalAlpha=.51+dice()*.49;
          brush(fx,fy,fx+Math.cos(angle)*side*len,fy+Math.sin(angle)*len,3+dice()*5);
        }
      }
    }
    b.globalAlpha=1;y=Y-3;
  }
  return c;
}
function changeScene(){
  if(!bamboo && !culms.length && document.createElement){
    for(let i=0;i<4;i++){
      const c=bambooStamp(i);
      if(c)culms.push(c);
    }
  }
  bamboo=!bamboo;
  rings.length=0;
  chime(bamboo?523:330,.33,.052);
}
function grove(){
  // No external scenery. Reuse an unpainted area of our rice-paper texture.
  rect(0,0,W,H,'#f4f2e9');
  const rows=slow>=20?1:Math.ceil(H/230),h=(H+12)/rows;
  g.globalAlpha=.45;
  for(let j=0;j<rows;j++)g.drawImage(art.lake,626,176,183,80,-6,h*j-6,W+12,h);
  g.globalAlpha=1;
  const cheap=slow>=20;
  const wind=Math.sin(uiTime*.66)*.015;
  const depth=H*(landscape? .26:.32)-viewZ*unit*.049;
  function paint(x,y,height,skew,alpha,idx){
    g.save();g.translate(x,y);g.globalAlpha=alpha;
    g.transform(1,0,skew,1,0,0);
    if(culms.length){
      g.drawImage(culms[Math.abs(idx)%culms.length],-height*.26,-height,height*.52,height);
    }else{
      line(0,0,0,-height,height*.025,ink);
      for(let j=1;j<5;j++)line(0,-j*height*.19,height*.133,-(j+.5)*height*.19,height*.005,jade);
    }
    g.restore();
  }
  for(let layer=cheap?1:0;layer<3;layer++){
    const spacing=Math.max(24,unit*(.71+layer*.25));
    const axis=viewX*unit*(.08+layer*.135);
    const start=Math.floor((axis-cx)/spacing)-2;
    for(let i=start;i<start+Math.ceil(W/spacing)+6;i++){
      const seed=i*2.78+layer*4.91;
      const x=cx+i*spacing-axis+Math.cos(seed)*spacing*.32;
      const y=depth*(.76+.12*layer+.098*Math.sin(seed));
      const near=Math.abs(x-cx)/W;
      if(near>.77 || (layer===2 && near<.22))continue;
      const weight=(.064+.104*layer)*(.43+near);
      paint(x,y,y*(1.32+.13*layer),.13*Math.sin(seed*2)+wind,weight,i+layer);
    }
  }
  // Bracketing clusters cast a second, wider layer of shadows. Shift these
  // laterally as the camera passes, keeping active fighters free of trunks.
  for(const side of [-1,1]){
    for(let j=0;j<(cheap?2:4);j++){
      const seed=j*1.8+side*3.91;
      const x=cx+side*W*(.384+j*.048+.062*Math.sin(seed-viewX*.26));
      const y=depth+H*(.036+j*.039+.029*Math.cos(seed-viewZ*.75));
      const width=side*(.076+.14*Math.sin(seed))+wind;
      const alpha=.48+.10*j;
      g.save();g.translate(x,y);g.transform(1,0,-1.36+wind,-.68,0,0);
      paint(0,0,y*1.28,width,alpha*.15,side+j);
      g.restore();
      paint(x,y,y*1.47,width,alpha,side+j);
      oval(x,y,y*.12,y*.017,'rgba(24,48,42,.122)',true);
    }
  }
  // A separate layer crosses the foreground obliquely with the camera.
  if(!cheap){
    const center=Math.floor(viewZ/4.9);
    for(let j=center-3;j<=center+3;j++){
      const y=cy+((j*4.9-viewZ)*unit*pitch);
      const x=-W*(.21+.16*Math.sin(viewX*.31+j));
      g.save();g.translate(x,y);g.transform(1,0,-1.24,-.71,0,0);
      paint(0,0,unit*10,.16*Math.sin(j)+wind,.064,j);
      g.restore();
    }
  }
  for(let i=0;i<leaves.length;i++){
    const q=leaves[i],x=cx+(q.x-viewX)*unit,y=cy+(q.z-viewZ)*unit*pitch;
    if(x<-22||x>W+22||y<H*.28||y>H+8)continue;
    const size=unit*.29*q.size;
    const dx=size*Math.cos(q.angle),dy=size*.6*Math.sin(q.angle);
    poly([x,y,x+.47*dx+.27*dy,y+.47*dy-.17*dx,x+dx,y+dy,x+.46*dx,y+.5*dy],
      i%9===0?'#995b45':'#678072');
  }
  if(Math.hypot(viewX/lakeX,viewZ/lakeZ)>.51){
    g.lineWidth=1.35;oval(cx-viewX*unit,cy-viewZ*unit*pitch,lakeX*unit,lakeZ*unit*pitch,'rgba(34,74,68,.34)',false);
    for(const q of skerries)if(point(q)[1]>H*.287)bank(q);
  }
}
function driftLeaves(){
  const cap=slow>=20?8:23;
  for(let i=0;i<cap;i++){
    const f=uiTime*(.081+.017*(i%4))+i*.417;
    const x=((i*.337+f*.39+.07*Math.sin(f*8)-viewX*.029)%1+1)%1*W;
    const y=(((f-viewZ*.022)%1+1)%1)*H;
    const a=2.1*Math.cos(f*8+i),r=4+i%9;
    const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
    g.globalAlpha=.25+(i%4)*.125;
    poly([x-dx,y-dy,x-dy*.34,y+dx*.29,x+dx,y+dy,x+dy*.075,y-dx*.18],i%3?jade:ink);
  }
  g.globalAlpha=1;
}
function surface(){
  if(bamboo){
    grove();
    if(waypoint){
      const p=point(lock||waypoint);
      g.lineWidth=1.5;oval(p[0],p[1],.49*unit,.49*unit*pitch,jade,false);
      oval(p[0],p[1],3,2,jade,true);
    }
    return;
  }
  horizon();
  g.save();
  // Dissolve the far end of the lake into the haze beneath the mountains.
  const waterline=H*(landscape? .245:.272);
  g.beginPath();g.rect(-10,waterline,W+20,H);g.clip();
  taiji();
  for(let i=0;i<leaves.length;i++){
    const q=leaves[i],x=cx+(q.x-viewX)*unit,z=cy+(q.z-viewZ)*unit*pitch;
    if(x<-unit || x>W+unit || z<waterline || z>H+10)continue;
    const k=q.size*unit,drift=Math.sin(uiTime*.87+q.angle),y=z+drift*k*.045;
    line(x-k*.66,y,x+k*.43,y,k*.02,'rgba(68,96,90,.155)');
    if(i%3===0)line(x-k*.47,y+2,x+k*.1,y+2,k*.031,'rgba(255,255,255,.62)');
    if(i%6===0 || (i%3===1&&Math.abs(q.x)>8)){
      const b=x+drift*k*.13;
      poly([b,y,b+k*.095,y-k*.086,b+k*.29,y-.071*k,b+.177*k,y],i%5===0?'#ad4934':'#66897e');
    }
  }
  if(Math.hypot(viewX/lakeX,viewZ/lakeZ)>.51){
    g.lineWidth=1.4;oval(cx-viewX*unit,cy-viewZ*unit*pitch,lakeX*unit,lakeZ*unit*pitch,'rgba(34,74,68,.35)',false);
  }
  for(const q of skerries)bank(q);
  if(g.createLinearGradient){
    const haze=g.createLinearGradient(0,waterline,0,waterline+H*.095);
    if(haze){
      haze.addColorStop(0,'rgba(240,239,232,.80)');haze.addColorStop(1,'rgba(240,239,232,0)');
      rect(-6,waterline,W+12,H*.095,haze);
    }
  }
  if(waypoint){
    const p=point(lock||waypoint);
    g.lineWidth=1.5;oval(p[0],p[1],.49*unit,.49*unit*pitch,jade,false);
    oval(p[0],p[1],3,2,jade,true);
  }
  g.restore();
}
function washes(){
  for(const q of stains){
    const p=point(q),r=unit*q.r*(1+.28*smooth(q.t/.71)),life=1-q.t/q.life;
    g.save();g.translate(p[0],p[1]);g.scale(1,pitch);g.rotate(q.rot);
    g.globalAlpha=life*.29;oval(0,0,r*.59,r*.32,q.c,true);
    for(let i=1;i<=9;i++){
      const a=i*2.45,w=.12+.09*Math.cos(2*i);
      oval(Math.sin(a)*r*.59,Math.cos(a)*r*.52,r*w,r*w*.62,q.c,true);
    }
    g.restore();
  }
  for(const q of rings){
    if(bamboo && q.r<1.22)continue;
    const at=point(q),v=q.t/q.life,s=q.r*unit*(.12+.91*v*(1.53-.53*v)),big=q.r>1.65;
    g.save();g.translate(at[0],at[1]);g.scale(1,pitch);
    g.globalAlpha=(1-v)*.64;
    g.lineWidth=big?unit*.058:1.37;oval(0,0,s,s,q.c,false);
    g.lineWidth=big?unit*.036:1.51;oval(0,2,s*.97,s*.97,paper,false);
    if(big){
      g.strokeStyle=q.c;
      for(let k=0;k<9;k++){
        const a=k*.72+v*1.54,t=.14+.224*Math.sin(k*3.7);
        g.lineWidth=unit*(.035+.1*(k%3));g.beginPath();
        g.arc(0,0,s*(.94+t*.22),a,a+.42+t);g.stroke();
      }
    }
    g.restore();
  }
}
function pose(a){
  const u=clamp(a.t/a.dur,0,.999);
  let row=a.run?1:0,f=Math.floor((a.run?a.walk/(a.ride?2.58:2.55):uiTime/2)%1*8);
  if(a.state==='hurt'||a.state==='dead'){row=7;f=Math.floor(u*8);}
  else if(a.state==='cut'||a.state==='tell'){
    row=a.action==='hit'?2+a.idx:({step:6,rush:5,fall:4,dash:5,wind:3,sweep:3,nova:4,jab:5,slash:2}[a.action]);
    f=a.state==='tell'?Math.floor(u*1.98):Math.floor((a===hero?u*8:1+u*7));
  }
  return {skin:a.ride?'horse':a.kind,row,f,u};
}
function sprite(p){g.drawImage(art[p.skin],p.f*248,p.row*240,248,240,-124,-200,248,240);}
function wakeTrail(a,pose){
  if(a.state!=='cut'||pose.row>=6||pose.f<1||!window.inkTrace)return;
  const trace=window.inkTrace[pose.skin],front=pose.row*8+pose.f;
  const dye=a===hero?['#506c63','#355951','#273e38','#162624','#091212'][Math.floor(tone)]:red;
  for(let i=front-Math.min(3,pose.f)+1;i<=front;i++){
    const v=trace[i-1],w=trace[i],strength=(1-(front-i)*.27)*.85;
    g.globalAlpha=strength;
    const sx=w[2]-v[2],sy=w[3]-v[3];
    for(let j=0;j<4;j++){
      const t=[.60,.74,.88,.96][j],b=.134-.033*j;
      const x=mix(v[0],v[2],t),y=mix(v[1],v[3],t),X=mix(w[0],w[2],t),Y=mix(w[1],w[3],t);
      g.globalAlpha=strength*(.42+.18*j);
      poly([x,y,X,Y,X+(w[2]-w[0])*b,Y+(w[3]-w[1])*b,
        x+(v[2]-v[0])*b,y+(v[3]-v[1])*b],j===3?paper:dye);
    }
    if(slow<20 && Math.abs(sx)+Math.abs(sy)>18){
      for(let j=1;j<=5;j++){
        const t=j*.16,s=1+.8*Math.sin(j*4.9+i);
        oval(v[2]+sx*t+s*2.6,v[3]+sy*t-s*2.2,s,s*.76,dye,true);
      }
    }
  }
  g.globalAlpha=1;
}
function actorScale(a){return unit/44*clamp(1+.031*(a.z-viewZ),.79,1.19)*(a.kind==='boss'?1.19:1);}
function drawActor(a){
  const p=pose(a),at=point(a),x=at[0],y=at[1],s=actorScale(a);
  const mist=smooth((y/H-(landscape? .236:.267))/.081);
  if(x<-124*s||x>W+124*s||y>H+200*s||mist<=0)return;
  g.save();g.translate(x,y);g.scale(s*a.face,s);
  g.globalAlpha=mist;
  if(a.state==='dead'){g.globalAlpha=mist*(1-p.u);g.rotate(-p.u*1.42);}
  oval(0,0,a.ride?48:24,5,'rgba(16,33,31,.24)',true);
  if(!bamboo && slow<20 && a.hp>0){
    g.save();g.scale(1,-.61);g.globalAlpha=.125*mist;sprite(p);g.restore();
  }
  if(a===hero && a.hp){
    g.lineWidth=1.76;oval(0,0,a.ride?42:22,7,jade,false);
    if(driveX||driveZ){
      g.save();g.scale(a.face,pitch);g.rotate(Math.atan2(driveZ,driveX));
      poly([27,-5,38,0,27,5,30,0],jade);g.restore();
    }
  }
  wakeTrail(a,p);
  if(a.flash>0 && a.hp)g.globalAlpha=.64;
  sprite(p);
  g.restore();
  if(a.kind==='enemy' && a.hp && a.hp<a.max && mist>.5){
    rect(x-23*s,y-98*s,46*s,3,paper);rect(x-23*s,y-98*s,46*s*a.hp/a.max,3,red);
  }
  if(a.flash>0 && a.hp){
    const t=1-a.flash/.135;
    g.save();g.translate(x,y-(a.ride?79:47)*s);g.scale(s,s);g.globalAlpha=1-t;
    line(-36,14,37,-14,3.7,paper);line(-13,-16,13,16,2,paper);g.restore();
  }
}
function warning(a){
  if(a.state!=='tell')return;
  const u=a.t/a.dur,at=point(a),r=reach[a.action];
  g.save();g.translate(at[0],at[1]);g.scale(unit,unit*pitch);
  g.lineWidth=.041;g.rotate(Math.atan2(a.dz,a.dx));g.strokeStyle=red;
  if(a.action==='rush'){
    rect(0,-1.2,7,2.4,'rgba(179,48,25,.12)');rect(0,-1.2,7*u,2.4,'rgba(182,43,25,.24)');
    g.strokeRect(0,-1.2,7,2.4);
    for(let i=1;i<6;i+=1.42)poly([i,-.33,i+.44,0,i,.33,i+.26,0],red);
  }else{
    const half=a.action==='jab'?Math.acos(.32):pi;
    for(let n=0;n<2;n++){
      g.beginPath();
      if(half<pi)g.moveTo(0,0);
      g.arc(0,0,r*(n?u:1),-half,half);g.closePath();
      g.fillStyle=n?'rgba(177,46,27,.21)':'rgba(179,48,25,.07)';g.fill();
      if(!n)g.stroke();
    }
  }
  g.restore();
}
function indicators(){
  if(mode!=='battle')return;
  const hx=point(hero),w=safeW*.449,h=safeH*(landscape? .305:.257);
  let prevX=-100,prevY=-100;
  for(let i=1;i<actors.length;i++){
    const a=actors[i];if(!a.hp)continue;
    const p=point(a);
    if(p[0]>left+9&&p[0]<W-right-9&&p[1]>Math.max(H*.295,top+pad*1.65)&&p[1]<H-bottom-pad*(landscape? .92:2.53))continue;
    const dx=p[0]-hx[0],dy=p[1]-hx[1];
    const t=Math.min(1,dx?((dx>0?cx+w:cx-w)-hx[0])/dx:1,dy?((dy>0?cy+h:cy-h)-hx[1])/dy:1);
    if(t<0)continue;
    const ix=hx[0]+dx*t,iy=hx[1]+dy*t;
    if(Math.hypot(ix-prevX,iy-prevY)<17)continue;
    prevX=ix;prevY=iy;g.save();g.translate(ix,iy);g.rotate(Math.atan2(dy,dx));
    poly([-7,-7,9,0,-7,7,-4,0],red);g.restore();
  }
}
function draw(){
  g.save();
  if(shake>0)g.translate(Math.sin(uiTime*139)*shake*23,Math.cos(uiTime*85)*shake*18);
  surface();washes();
  actors.forEach(warning);
  for(const q of trails){
    const p=point(q),s=actorScale(q);
    g.save();g.translate(p[0],p[1]);g.scale(s*q.face,s);g.globalAlpha=(1-q.t/q.life)*.235;
    sprite(q);g.restore();
  }
  actors.slice().sort((a,b)=>a.z-b.z).forEach(drawActor);
  for(const q of puffs){
    const t=q.t,at=point(q);g.globalAlpha=1-t/q.life;
    oval(at[0]+unit*q.dx*t,at[1]+unit*(q.dz*t*pitch-Math.max(0,q.h+q.dh*t-10*t*t)),q.w*unit,q.w*unit*1.5,q.c,true);
  }
  g.globalAlpha=1;
  if(bamboo)driftLeaves();
  if(hurt>0)rect(0,0,W,H,'rgba(175,43,30,'+hurt*.52+')');
  g.restore();indicators();interfaceLayer();
}
function control(id,title,x,y,r,color){
  buttons.push({id,x,y,r:r+4});
  const cd=cds[id],pressed=Object.keys(held).some(k=>held[k]===id);
  g.save();g.translate(x,y);
  g.globalAlpha=cd? .53:pressed? .96:.79;
  oval(0,0,r,r,color||ink,true);
  g.lineWidth=1;oval(0,0,r-3,r-3,paper,false);g.globalAlpha=1;
  if(cd){
    const duration={ride:1.45,wind:5.7*Math.pow(.75,perks[1]),fall:4.17,dash:2.45,step:.76*Math.pow(.75,perks[3])}[id];
    g.beginPath();g.arc(0,0,r-2,-pi/2,-pi/2+tau*(1-cd/duration));
    g.strokeStyle=paper;g.lineWidth=3;g.stroke();
  }
  if(pressed){g.lineWidth=2;oval(0,0,r+2,r+2,red,false);}
  label(cd?cd.toFixed(1):title,0,1,cd?Math.max(12,r*.59):r*.95,paper,true);
  g.restore();
}
function option(id,title,x,y,w,h,color){
  buttons.push({id,x,y,w,h});
  rect(x-w/2,y-h/2,w,h,color||ink);
  label(title,x,y,Math.min(21,h*.43),paper,true);
}
// A field guide to the active perimeter, not a second set of controls.
function compass(x,y,r){
  g.save();g.translate(x,y);
  oval(0,0,r,r,'rgba(251,250,242,.8)',true);g.lineWidth=1;
  oval(0,0,r,r,'rgba(25,36,33,.7)',false);oval(0,0,r*.28,r*.28,'rgba(25,36,33,.21)',false);
  for(const a of actors){
    if(!a.hp)continue;
    const x=a.x/lakeX*r*.88,y=a.z/lakeZ*r*.88;
    if(a===hero){oval(x,y,5,5,paper,true);oval(x,y,3.8,3.8,jade,true);}
    else oval(x,y,a===boss?3.6:2.7,a===boss?3.6:2.7,red,true);
  }
  g.restore();
}
function heads(){
  const y=top+pad*.73,r=pad*.49,rightEdge=W-right;
  rect(left+12,y-r*.72,r*1.5,r*1.5,red);
  label(names[Math.floor(tone)],left+12+r*.75,y+1,r,paper,true);
  const barLeft=left+20+r*1.5, len=Math.min(safeW*(landscape? .197:.295),pad*3.25);
  rect(barLeft,y-8,len,6,'rgba(15,29,28,.24)');rect(barLeft,y-8,len*hero.hp/hero.max,6,red);
  for(let i=0;i<5;i++)rect(barLeft+i*len*.2,y+5,len*.18,4,i<=tone?ink:'rgba(15,29,28,.15)');
  control('pause','歇',rightEdge-r-13,y,r,ink);
  compass(rightEdge-pad*2.06,y,pad*.595);
  if(boss){
    const bx=cx,by=landscape?y:y+pad*.99;
    const bar=Math.min(safeW*(landscape? .32:.52),320);
    const tag=boss.state==='tell'?{rush:'断流',sweep:'横江',nova:'墨劫'}[boss.action]:
      boss.wait>0 && boss.seq>0 && boss.state==='idle'?'破绽':boss.fury?'狂澜':'';
    label('墨魇 · 渡厄  '+tag,bx,by-7,Math.max(15,r*.56),tag?red:ink,true);
    rect(bx-bar*.5,by+9,bar,4,ink);rect(bx-bar*.5,by+9,bar*boss.hp/boss.max,4,red);
  }else label('第 '+round+' 阵',landscape?cx:rightEdge-pad*3.44,y,15,ink,true);
}
function interfaceLayer(){
  buttons=[];
  if(pause||mode==='lost'||mode==='reward'){
    rect(0,0,W,H,'rgba(249,247,239,.88)');
    const mid=top+safeH/2,h=Math.min(51,safeH/5.75);
    if(mode==='reward'){
      label(boss?'渡厄已破':'一阵风清',cx,mid-2.15*h,h*.69,ink,true);
      label(boss?'选一式心法，继续闯阵':'选一式心法，迎战渡厄',cx,mid-1.34*h,16,jade);
      choices.forEach((v,i)=>option(String(i+1),pool[v][0]+'  ·  '+pool[v][1],cx,mid+(i-.34)*h,Math.min(safeW-30,332),h*.86,i===0?jade:ink));
    }else{
      label(pause?'歇笔':'墨尽',cx,mid-h*2.13,h*.77,ink,true);
      label(pause?'突 · 弓步破浪    风 · 回风    落 · 飞瀑':'止于第 '+round+' 阵',cx,mid-h*1.34,15,jade);
      if(pause)label('左手拖动  ·  点地前往  ·  长按斩连击',cx,mid-h*.81,14,ink);
      option(pause?'pause':'reset',pause?'继续':'再战',cx,mid+.06*h,186,h*.83,red);
      if(pause){
        const w=Math.min(132,safeW*.41);
        option('reset','重来',cx,mid+h*1.09,186,h*.82);
        option('boss',challenge?'回到初阵':'直面渡厄',cx-w*.54,mid+h*2.09,w,h*.82,jade);
        option('grove',bamboo?'回到渡口':'切换竹海',cx+w*.54,mid+h*2.09,w,h*.82,ink);
      }
    }
    return;
  }
  if(mode==='ready'){
    const y=top+pad*.72;
    if(landscape)rect(left+12,y-pad*.53,pad*3.05,pad*1.06,'rgba(250,248,238,.82)');
    label('墨行记',landscape?left+12+pad*1.53:cx,y,Math.min(46,pad*.84),ink,true);
    option('boss',challenge?'返回初阵':'直面渡厄',landscape?W-right-76:cx,landscape?y:y+pad*.94,122,34,red);
    const groveTitle=bamboo?'回到渡口':'切换竹海';
    const gx=cx,gy=landscape?y:y+pad*.95+35;
    if((!landscape && safeH>420)||(landscape && safeW>440)){
      buttons.push({id:'grove',x:gx,y:gy,w:110,h:30});
      label(groveTitle+' · B',gx,gy,14,jade,true);
    }
    if(landscape&&safeW>1024)label('WASD 移动    J 连斩    空格 闪避    Q 突    E 风    F 落    V 骑',cx,H-bottom-24,15,ink,true);
    else if(!landscape)label('拖动或点地面移动  ·  长按斩连击',cx+pad*.56,H-bottom-pad*3.62,Math.min(14,safeW*.036),ink,true);
  }else heads();
  const sx=stick?stick.sx:stickX,sy=stick?stick.sy:stickY;
  g.lineWidth=1.5;oval(sx,sy,pad,pad,'rgba(250,248,238,.51)',true);oval(sx,sy,pad,pad,'rgba(36,99,84,.71)',false);
  oval(sx+(stick?stick.dx*pad*.79:0),sy+(stick?stick.dz*pad*.79:0),pad*.39,pad*.39,jade,true);
  const x=W-right-pad*1.13,y=H-bottom-pad*1.12;
  control('hit','斩',x,y,pad*.84,red);
  control('step','闪',x-1.63*pad,y,pad*.63,jade);
  control('wind','风',x,y-1.68*pad,pad*.57);
  control('fall','落',x-1.41*pad,y-1.51*pad,pad*.57);
  control('dash','突',x-2.74*pad,y-.99*pad,pad*.57);
  control('ride',hero.ride?'步':'骑',left+pad*1.06,H-bottom-pad*3.49,pad*.56);
}
function frame(now){
  requestPending=false;
  if(document.hidden){previous=0;return;}
  let dt=previous?(now-previous)/1000:0;previous=now;
  if(!pause && mode==='battle' && slow<20 && dt>0){
    qualityFrames++;if(dt>.043)qualityLag++;
    if(qualityFrames>=60){
      slow=qualityLag>21?slow+10:0;qualityFrames=qualityLag=0;
      if(slow>=20)resize();
    }
  }
  dt=Math.min(.068,dt);
  while(dt>.00001){const step=Math.min(1/60,dt);tick(step);dt-=step;}
  draw();schedule();
}
function schedule(){
  if(!requestPending && !document.hidden){requestPending=true;requestAnimationFrame(frame);}
}
function go(x,y){
  const tap=floorPoint(x,y);
  lock=null;
  for(let i=1;i<actors.length;i++){
    const a=actors[i],p=point(a),s=actorScale(a);
    if(a.hp && Math.abs(p[0]-x)<30*s && y>p[1]-94*s && y<p[1]+8*s)lock=a;
  }
  inside(tap);waypoint=tap;
}
function down(id,x,y){
  if(!loaded||x<left||x>W-right||y<top||y>H-bottom)return;
  audioEnable();
  const b=buttons.find(o=>o.r?Math.hypot(x-o.x,y-o.y)<=o.r:Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2);
  if(b){held[id]=b.id;issue(b.id);return;}
  if(pause||mode==='lost'||mode==='reward'||stick)return;
  if(x>cx+.05*safeW){go(x,y);return;}
  const near=Math.hypot(x-stickX,y-stickY)<pad*1.3;
  const sx=clamp(x,left+pad*1.15,left+safeW*.295),sy=clamp(y,H-bottom-pad*2.08,H-bottom-pad*1.21);
  stick={id,x,y,sx:near?stickX:sx,sy:near?stickY:sy,dx:0,dz:0,near};
  waypoint=null;lock=null;
}
function drag(id,x,y){
  if(!stick || stick.id!==id)return;
  const dx=x-stick.x,dz=y-stick.y,n=Math.hypot(dx,dz);
  const power=clamp((n/pad-.073)/.67,0,1);
  stick.dx=dx/(n||1)*power;stick.dz=dz/(n||1)*power;
  if(n>pad*1.09){stick.x=x-dx*pad/n;stick.y=y-dz*pad/n;}
  if(power>.03)stick.moved=true;
}
function up(id,cancel){
  if(stick&&stick.id===id){
    if(!cancel&&!stick.moved&&!stick.near)go(stick.x,stick.y);
    stick=null;
  }
  delete held[id];
}
['touchstart','touchmove','touchend','touchcancel'].forEach((type,i)=>{
  canvas.addEventListener(type,e=>{
    if(e.cancelable)e.preventDefault();
    for(let n=0;n<e.changedTouches.length;n++){
      const p=e.changedTouches[n];if(i>=2)up(p.identifier,i===3);else (i===0?down:drag)(p.identifier,p.clientX,p.clientY);
    }
  },{passive:false});
});
canvas.addEventListener('mousedown',e=>down(-1,e.clientX,e.clientY));
window.addEventListener('mousemove',e=>drag(-1,e.clientX,e.clientY));
window.addEventListener('mouseup',()=>up(-1));
window.addEventListener('keydown',e=>{
  if(!loaded||e.repeat)return;
  const k=e.key.toLowerCase();keys[k]=true;audioEnable();
  if(controls[k]||(mode==='reward'&&/^[123]$/.test(k))){e.preventDefault();issue(controls[k]||k);}
});
window.addEventListener('keyup',e=>{delete keys[e.key.toLowerCase()];});
window.addEventListener('blur',()=>{release();if(mode==='battle'){pause=true;wake();}});
window.addEventListener('resize',()=>{resize();safeArea();});
document.addEventListener('visibilitychange',()=>{
  if(!loaded)return;
  if(document.hidden){previous=0;release();if(mode==='battle')pause=true;wake();}
  else {previous=0;schedule();}
});
function imageResource(key){
  return new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>{art[key]=img;resolve();};img.onerror=reject;
    img.src='./art/'+key+'.webp';
  });
}
async function boot(){
  try{
    resize();discover();
    stage.textContent='绘制渡口与侠客…';await Promise.all([imageResource('lake'),imageResource('hero')]);
    stage.textContent='伏客入阵…';await Promise.all([imageResource('enemy'),imageResource('boss')]);
    stage.textContent='备马…';await imageResource('horse');
    prepareLake();start(true);loaded=true;draw();cover.style.display='none';schedule();
  }catch(e){stage.textContent='画卷载入失败，轻触重试';cover.addEventListener('click',boot,{once:true});}
}
boot();
})();
