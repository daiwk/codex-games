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
const controls={j:'hit',k:'step',' ':'step',q:'dash',e:'wind',f:'fall',v:'ride',t:'boss',p:'pause',r:'reset'};
const sdk=window.xhs && window.xhs.miniTool;
let version=0, win=null, sound=null, W,H,top,bottom,pad,unit,cx,cy,buttons=[],pixel=1;
let viewX=0,viewZ=0;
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
  W=window.innerWidth; H=window.innerHeight;
  const css=window.getComputedStyle(document.getElementById('safe'));
  top=parseFloat(css.paddingTop)||0; bottom=parseFloat(css.paddingBottom)||0;
  if (win && win.windowWidth && win.windowHeight) {
    const s=H/win.windowHeight;
    if (win.safeArea) {top=Math.max(top,win.safeArea.top*s);bottom=Math.max(bottom,(win.windowHeight-win.safeArea.bottom)*s);}
    const menu=win.menuButtons||{};
    Object.keys(menu).forEach(k=>{if(menu[k]) top=Math.max(top,menu[k].bottom*s);});
  }
  top=Math.min(top,H*.25);
  pad=Math.max(37,Math.min(72,W*.124,(H-top-bottom)*.136));
  pixel=Math.min(slow>=20?1:1.8,window.devicePixelRatio||1,Math.sqrt(1382400/(W*H)));
  canvas.width=Math.round(W*pixel); canvas.height=Math.round(H*pixel);
  g.setTransform(pixel,0,0,pixel,0,0);
  cx=W*.5;cy=top+(H-top-bottom)*(W<H ? .507:.603);
  unit=Math.min(W/(W<H?10.9:13.65),(H-top-bottom)/7.66);
}
function ring(a,size,color){
  if(rings.length>=30)rings.shift();
  rings.push({x:a.x,z:a.z,r:size,c:color,t:0});
}
function dab(a,color,n){
  for(let i=0;i<n;i++){
    if(puffs.length>=85)puffs.shift();
    puffs.push({x:a.x,z:a.z,h:1+Math.random()*.43,dx:Math.random()*7-3.5,dh:Math.random()*6-1,
      t:0,c:color,w:.018+Math.random()*.065});
  }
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
  return {kind,x,z,hp,max:hp,face:x<0?1:-1,state:'idle',t:0,dur:1,dx:0,dz:0,action:'',walk:0,run:false,immune:0,flash:0,wait:.35,seq:0,ride:false};
}
const pool=[['藏锋','连斩伤害 +25%'],['回澜','回风冷却 −25%'],['叠翠','气血上限 +30'],['凌波','闪避冷却 −25%'],['听雨','击倒回血 12'],['沉香','退墨速度 −40%']];
function start(fresh){
  if(fresh){round=challenge?2:1;perks=[0,0,0,0,0,0];}
  let prev=hero;
  hero=actor('hero',-1.95,1.28,100+30*perks[2]);
  if(!fresh){hero.hp=Math.min(hero.max,prev.hp+18);hero.ride=prev.ride;}
  let mult=1+.16*(round-1);
  boss=round%2?null:actor('boss',2.4,-1.2,680*(1+.155*(round-2)));
  actors=boss?[hero,boss]:[hero,actor('enemy',2.25,.56,172*mult),actor('enemy',-3.33,-2.13,179*mult),actor('enemy',.5,-3.3,186*mult)];
  actors.forEach((a,i)=>{a.wait=.28+.64*i;});
  for(let k in cds)cds[k]=0;
  puffs.length=rings.length=0;
  viewX=viewZ=combo=chain=tone=dry=freeze=hurt=shake=clock=aggression=0; pause=false;
  mode=fresh?'ready':'battle';release();wake();
}
function release(){
  stick=null;command='';
  Object.keys(held).forEach(k=>delete held[k]);Object.keys(keys).forEach(k=>delete keys[k]);
}
function issue(action){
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
  if(action){command=action;queued=.32;}
}
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function toward(a,b){
  const d=distance(a,b)||1;
  return [(b.x-a.x)/d,(b.z-a.z)/d];
}
function state(a,s,dur){
  a.t=0;a.dur=dur;a.state=s;a.run=false;a.hit=false;
}
function inside(a){
  const n=Math.hypot(a.x,a.z);
  if(n>5.93){a.x*=5.93/n;a.z*=5.93/n;}
}
function move(a,dx,dz,value){
  a.x+=dx*value;a.z+=dz*value;
  if(Math.abs(dx)>.08)a.face=Math.sign(dx);
  a.walk+=Math.abs(value);a.run=true;
  if(a.stepAt===undefined || a.walk>a.stepAt){
    a.stepAt=a.walk+(a.ride ? .78:1.24);ring(a,.58,jade);
  }
  inside(a);
}
function damage(a,n){
  if(a.immune>0 || a.hp<=0)return;
  const me=a===hero;
  a.hp=Math.max(0,a.hp-n);
  a.flash=.12;freeze=.043;shake=.13;
  dab(a,me?red:ink,13);
  if(me){
    hurt=.32;a.immune=.74;tone=Math.max(0,tone-1.35);
    invoke('vibrateShort',9500,{type:'medium'});
  } else {
    tone=Math.min(4,tone+1);dry=2.2;
    if(!a.hp)hero.hp=Math.min(hero.max,hero.hp+perks[4]*12);
  }
  if(a!==boss || !a.hp)state(a,a.hp?'hurt':'dead',a.hp ? .26:.59);
  chime(me?103:175,.22,.15);
}
function attack(a,name,dx,dz,duration,length){
  state(a,'cut',duration);a.action=name;a.dx=dx;a.dz=dz;a.length=length;
  if(Math.abs(dx)>.04)a.face=Math.sign(dx);
  chime(a===hero?490:260,.18,.053);
}
function human(dt,x,z){
  const a=hero;
  if(a.state!=='idle')return;
  let nearest=null,dist=100;
  actors.forEach(b=>{if(b!==a && b.hp>0 && distance(a,b)<dist){nearest=b;dist=distance(a,b);}});
  if(!nearest)return;
  const dir=toward(a,nearest);
  const act=command || (keys.j || Object.keys(held).some(k=>held[k]==='hit')?'hit':'');
  if(act && !cds[act]){
    command='';
    if(act==='ride'){
      a.ride=!a.ride;cds.ride=1.45;a.immune=.28;ring(a,2,jade);chime(370,.38,.08);
    }else if(act==='step'){
      if(!x&&!z){x=-dir[0];z=-dir[1];}
      attack(a,act,x,z,.345,a.ride?3.84:2.88);a.immune=.36;
      cds.step=.76*Math.pow(.75,perks[3]);
    }else if(A[act]){
      if(chain<=0)combo=0;
      a.idx=combo;
      const duration=act==='hit'?A.hit[combo]:A[act];
      combo=act==='hit'?(combo+1)%3:0;chain=duration+.36;
      if(act==='wind'){cds.wind=5.7*Math.pow(.75,perks[1]);a.immune=.83;}
      if(act==='dash')cds.dash=2.45;
      if(act==='fall'){cds.fall=4.17;a.immune=.55;}
      const reach=act==='dash'?(a.ride?6.1:3.8):act==='fall'?4.68:(a.ride?1.72:.84);
      attack(a,act,dir[0],dir[1],duration,clamp(dist-1.72,0,reach));
    }
  }else if(x||z)move(a,x,z,(a.ride?8.85:5.12)*dt);
  else a.face=dir[0]<0?-1:1;
}
function ai(a,dt){
  const d=distance(a,hero),v=toward(a,hero), big=a===boss;
  if(a.state==='tell' && a.t>=a.dur){
    attack(a,a.action,a.dx,a.dz,a.action==='nova' ? .93:.75,a.action==='rush'?6.4:0);
    a.wait=a.dur+(big?(a.hp<a.max/2 ? .56:.84):.95);return;
  }
  if(a.state!=='idle')return;
  let action=big?['rush','sweep','nova','sweep','rush','nova'][a.seq%6]:'jab';
  if(big && d>4.65)action='rush';
  const near=big?{rush:6.55,nova:4.62,sweep:3.15}[action]:2.27;
  if(d>near+.08)move(a,v[0],v[1],dt*(big?3.5:2.4));
  else if(a.wait<=0 && aggression<=0){
    a.seq++;a.dx=v[0];a.dz=v[1];a.face=a.dx<0?-1:1;a.action=action;
    state(a,'tell',big?({rush:.82,sweep:.72,nova:1.13}[action]*(a.hp<a.max/2 ? .77:1)):.46);
    aggression=.88;
  }
}
function animate(a,dt){
  if(a.state==='hurt' && a.t>=a.dur)state(a,'idle',1);
  if(a.state!=='cut')return;
  const u=a.t/a.dur,act=a.action;
  const end=act==='step' ? .86:act==='fall' ? .61:.44;
  const start=act==='step'?0:.10;
  const ramp=t=>{const f=clamp((t-start)/(end-start),0,1);return f*f*(3-2*f);};
  const travel=a.length*(ramp(u)-ramp(u-dt/a.dur));
  if(travel)move(a,a.dx,a.dz,travel);
  if(!a.hit && act!=='step' && u>=(act==='fall'||act==='nova' ? .54:act==='rush' ? .18:.36)){
    if(act==='rush'){
      const dx=hero.x-a.x,dz=hero.z-a.z;
      if(u<.52 && Math.abs(dx*a.dz-dz*a.dx)<1.2 && Math.abs(dx*a.dx+dz*a.dz)<1.94){
        a.hit=true;damage(hero,19);
      }
    } else {
      a.hit=true;
      const r={wind:3.76,fall:3.08,dash:2.82,hit:a.ride?2.85:2.62,sweep:3.6,nova:5,jab:2.52}[act];
      if(['wind','sweep','nova','fall'].indexOf(act)>=0)ring(a,r,a===hero?jade:red);
      if(a!==hero){
        if(distance(a,hero)<r)damage(hero,(a===boss?(act==='nova'?24:18):13)*(1+.085*(round-1)));
      }else actors.forEach(b=>{
        if(b===a || !b.hp || distance(a,b)>r)return;
        const dir=toward(a,b);
        if(act==='dash' && dir[0]*a.dx+dir[1]*a.dz<.66)return;
        if(act==='hit' && a.idx!==1 && dir[0]*a.dx+dir[1]*a.dz<-.14)return;
        const power=act==='hit'?[16,21,29][a.idx]*(1+.25*perks[0]):{dash:32,wind:38,fall:43}[act];
        damage(b,power*(1+.07*Math.floor(tone))*(a.ride?(act==='dash'?1.32:1.08):1)*(b===boss && b.state==='idle'?1.25:1));
      });
    }
  }
  if(u>=1)state(a,'idle',1);
}
function tick(dt){
  uiTime+=dt;
  if(pause || mode==='reward' || mode==='lost')return;
  let x=stick?stick.dx:(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
  let z=stick?stick.dz:(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
  const norm=Math.max(1,Math.hypot(x,z));x/=norm;z/=norm;
  if(mode==='ready'){if(!x&&!z&&!command)return;mode='battle';wake();}
  if(freeze>0){freeze-=dt;return;}
  clock+=dt;aggression-=dt;chain-=dt;dry-=dt;shake-=dt;hurt-=dt;
  if(dry<=0)tone=Math.max(0,tone-dt*.97*Math.pow(.6,perks[5]));
  for(let k in cds)cds[k]=Math.max(0,cds[k]-dt);
  actors.forEach(a=>{
    a.t+=dt;a.wait-=dt;a.immune-=dt;a.flash-=dt;a.run=false;
    if(!a.hp)return;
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
  [rings,puffs].forEach(list=>{for(let i=list.length-1;i>=0;i--){list[i].t+=dt;if(list[i].t>.55)list.splice(i,1);}});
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
function point(a){return [cx+(a.x-viewX)*unit,cy+(a.z-viewZ)*unit*.428];}
function drawActor(a){
  const at=point(a),x=at[0],y=at[1],u=clamp(a.t/a.dur,0,.999);
  let row=a.run?1:0, f=Math.floor((a.run?a.walk/(a.ride?2.58:2.55):uiTime/2)%1*8);
  if(a.state==='hurt'||a.state==='dead'){row=7;f=Math.floor(u*8);}
  else if(a.state==='cut'){
    row=a.action==='hit'?2+a.idx:({step:6,rush:5,fall:4,dash:5,wind:3,sweep:3,nova:4,jab:5}[a.action]);
    f=Math.floor(u*8);
  }
  const skin=a.ride?'horse':a.kind;
  const s=unit/44;
  g.save();
  g.translate(x,y);g.scale(s*a.face,s);
  if(a.state==='dead'){g.globalAlpha=1-u;g.rotate(-u*1.42);}
  oval(0,0,a.ride?45:22,5,'rgba(16,33,31,.24)',true);
  if(slow<20 && a.hp>0){
    g.save();g.scale(1,-.6);g.globalAlpha=.126;
    g.drawImage(art[skin],f*248,row*240,248,240,-124,-200,248,240);
    g.restore();
  }
  if(a.state==='cut' && row<6 && f>0 && window.inkTrace){
    const trace=window.inkTrace[skin];
    for(let i=Math.max(1,f-2);i<=f;i++){
      const v=trace[row*8+i-1],w=trace[row*8+i];
      g.beginPath();g.moveTo(v[0],v[1]);g.lineTo(v[2],v[3]);g.lineTo(w[2],w[3]);g.lineTo(w[0],w[1]);
      g.closePath();g.fillStyle=a===hero?ink:red;g.globalAlpha=(1-(f-i)*.27)*(.38+tone*.092);g.fill();
      g.strokeStyle=paper;g.lineWidth=1;g.stroke();g.globalAlpha=1;
    }
  }
  if(a.flash>0 && a.hp)g.globalAlpha=.71;
  g.drawImage(art[skin],f*248,row*240,248,240,-124,-200,248,240);
  g.restore();
  if(a.kind==='enemy' && a.hp && a.hp<a.max){
    rect(x-unit*.53,y-2.32*unit,unit*1.06,3,paper);rect(x-unit*.53,y-2.32*unit,unit*1.06*a.hp/a.max,3,red);
  }
}
function warning(a){
  if(a.state!=='tell')return;
  const u=a.t/a.dur, at=point(a),r={sweep:3.6,nova:5,jab:2.52}[a.action];
  g.save();g.translate(at[0],at[1]);g.scale(unit,unit*.428);
  g.lineWidth=.046;
  if(a.action==='rush'){
    g.rotate(Math.atan2(a.dz,a.dx));rect(0,-1.2,7,2.4,'rgba(179,48,25,.12)');
    rect(0,-1.2,7*u,2.4,'rgba(182,43,25,.24)');g.strokeStyle=red;g.strokeRect(0,-1.2,7,2.4);
  }else{
    oval(0,0,r,r,red,false);oval(0,0,r*u,r*u,'rgba(177,46,27,.23)',true);
  }
  g.restore();
}
function control(id,title,x,y,r,color){
  buttons.push({id,x,y,r:r+4});
  const cd=cds[id];
  g.globalAlpha=cd ? .42:.83;
  oval(x,y,r,r,color||ink,true);g.lineWidth=1;oval(x,y,r-3,r-3,paper,false);g.globalAlpha=1;
  label(cd?cd.toFixed(1):title,x,y,cd?Math.max(13,r*.59):r*.99,paper,true);
}
function option(id,title,x,y,w,h,color){
  buttons.push({id,x,y,w,h});
  rect(x-w/2,y-h/2,w,h,color||ink);
  label(title,x,y,Math.min(21,h*.43),paper,true);
}
function heads(){
  const y=top+pad*.69,r=pad*.53;
  rect(14,y-r*.72,r*1.5,r*1.5,red);
  label(names[Math.floor(tone)],14+r*.75,y+1,r,paper,true);
  const left=25+r*1.5, len=Math.min(W*.33,pad*3.24);
  rect(left,y-8,len,6,'rgba(15,29,28,.24)');rect(left,y-8,len*hero.hp/hero.max,6,red);
  for(let i=0;i<5;i++)rect(left+i*len*.2,y+5,len*.18,4,i<=tone?ink:'rgba(15,29,28,.15)');
  control('pause','歇',W-r-16,y,r,ink);
  if(boss){
    const bx=W<610?cx:W*.53,by=W<610?y+pad*1.1:y;
    const bar=Math.min(W*.54,320);
    const tag=boss.state==='tell'?{rush:'断流',sweep:'横江',nova:'墨劫'}[boss.action]:boss.hp<boss.max*.5?'狂澜':'';
    label('墨魇 · 渡厄  '+tag,bx,by-7,Math.max(16,r*.56),tag?red:ink,true);
    rect(bx-bar*.5,by+9,bar,4,ink);rect(bx-bar*.5,by+9,bar*boss.hp/boss.max,4,red);
  }else label('第 '+round+' 阵',W-3.05*pad,y,15,ink,true);
}
function interfaceLayer(){
  buttons=[];
  if(pause||mode==='lost'||mode==='reward'){
    rect(0,0,W,H,'rgba(249,247,239,.86)');
    const mid=(H+top-bottom)/2;
    if(mode==='reward'){
      label(boss?'渡厄已破':'一阵风清',cx,mid-112,36,ink,true);
      label(boss?'选一式心法，继续闯阵':'选一式心法，迎战渡厄',cx,mid-68,16,jade);
      choices.forEach((v,i)=>option(String(i+1),pool[v][0]+'  ·  '+pool[v][1],cx,mid-18+i*53,Math.min(W-30,332),44,i===0?jade:ink));
    }else{
      label(pause?'歇笔':'墨尽',cx,mid-94,42,ink,true);
      label(pause?'突 · 弓步破浪    风 · 回风    落 · 飞瀑':'止于第 '+round+' 阵',cx,mid-47,16,jade);
      option(pause?'pause':'reset',pause?'继续':'再战',cx,mid+7,186,43,red);
      if(pause){option('reset','重来',cx,mid+59,186,40);option('boss',challenge?'回到初阵':'直面渡厄',cx,mid+108,186,40,jade);}
    }
    return;
  }
  if(mode==='ready'){
    const y=top+pad*.89;
    label('墨行记',cx,y,Math.min(46,pad*.81),ink,true);
    option('boss',challenge?'返回初阵':'直面渡厄',cx,y+pad*.95,122,34,red);
    if(W>740)label('WASD  移动    J  连斩    空格  闪避    Q  突    E  风    F  落    V  骑',cx,H-bottom-24,16,ink,true);
    else if(H>W)label('左侧拖动移动  ·  右侧长按斩连击',cx,H-bottom-pad*4.32,15,ink,true);
  }else heads();
  const sx=stick?stick.x:pad*1.48,sy=stick?stick.y:H-bottom-pad*1.57;
  g.lineWidth=1.5;oval(sx,sy,pad,pad,'rgba(250,248,238,.5)',true);oval(sx,sy,pad,pad,jade,false);
  oval(sx+(stick?stick.dx*pad:0),sy+(stick?stick.dz*pad:0),pad*.41,pad*.41,jade,true);
  const x=W-pad*1.12,y=H-bottom-pad*1.12;
  control('hit','斩',x,y,pad*.84,red);
  control('step','闪',x-1.62*pad,y,pad*.63,jade);
  control('wind','风',x,y-1.68*pad,pad*.57);
  control('fall','落',x-1.41*pad,y-1.51*pad,pad*.57);
  control('dash','突',x-2.74*pad,y-.99*pad,pad*.57);
  control('ride',hero.ride?'步':'骑',pad*1.06,H-bottom-pad*3.49,pad*.56);
}
function draw(){
  g.save();
  if(shake>0)g.translate(Math.sin(uiTime*139)*shake*23,Math.cos(uiTime*85)*shake*18);
  const alive=actors.filter(a=>a.hp>0);
  const focus=alive.length?alive.reduce((n,a)=>n+a.x,0)/alive.length:0;
  viewX+=((W<H?hero.x*.48+focus*.52:0)-viewX)*.12;
  viewZ+=(hero.z*.34-viewZ)*.1;
  const bw=Math.max(W,H*.98);
  g.drawImage(art.lake,(W-bw)/2-4-viewX*unit*.47,-4,bw+8,H+8);
  if(hurt>0)rect(0,0,W,H,'rgba(175,43,30,'+hurt*.52+')');
  for(const q of rings){
    const at=point(q),s=q.r*unit*(.15+q.t*1.53);
    g.globalAlpha=(.55-q.t)*1.27;g.lineWidth=Math.max(1,s*.031);
    oval(at[0],at[1],s,s*.43,q.c,false);oval(at[0],at[1]+1,s*.91,s*.391,paper,false);
  }
  g.globalAlpha=1;
  actors.forEach(warning);
  actors.slice().sort((a,b)=>a.z-b.z).forEach(drawActor);
  for(const q of puffs){
    const t=q.t,at=point(q);g.globalAlpha=1-t/.56;
    oval(at[0]+unit*q.dx*t,at[1]-unit*Math.max(0,q.h+q.dh*t-10*t*t),q.w*unit,q.w*unit*1.5,q.c,true);
  }
  g.restore();interfaceLayer();
}
function frame(now){
  if(document.hidden){previous=0;return;}
  let dt=previous?(now-previous)/1000:0;previous=now;
  if(!pause && mode==='battle' && dt>.04 && ++slow===20)resize();
  dt=Math.min(.068,dt);
  while(dt>.00001){const step=Math.min(1/60,dt);tick(step);dt-=step;}
  draw();
  requestAnimationFrame(frame);
}
function down(id,x,y){
  if(!loaded)return;
  audioEnable();
  const b=buttons.find(o=>o.r?Math.hypot(x-o.x,y-o.y)<=o.r:Math.abs(x-o.x)<=o.w/2&&Math.abs(y-o.y)<=o.h/2);
  if(b){held[id]=b.id;issue(b.id);}
  else if(!pause && x<W*.56 && !stick)stick={id,x,y,dx:0,dz:0};
}
function drag(id,x,y){
  if(!stick || stick.id!==id)return;
  stick.dx=(x-stick.x)/pad;stick.dz=(y-stick.y)/pad;
  const scale=Math.max(1,Math.hypot(stick.dx,stick.dz));stick.dx/=scale;stick.dz/=scale;
}
function up(id){if(stick&&stick.id===id)stick=null;delete held[id];}
['touchstart','touchmove','touchend','touchcancel'].forEach((type,i)=>{
  canvas.addEventListener(type,e=>{
    if(e.cancelable)e.preventDefault();
    for(let n=0;n<e.changedTouches.length;n++){
      const p=e.changedTouches[n];(i===0?down:i===1?drag:up)(p.identifier,p.clientX,p.clientY);
    }
  },{passive:false});
});
canvas.addEventListener('mousedown',e=>down(-1,e.clientX,e.clientY));
window.addEventListener('mousemove',e=>drag(-1,e.clientX,e.clientY));
window.addEventListener('mouseup',()=>up(-1));
window.addEventListener('keydown',e=>{
  if(!loaded||e.repeat)return;
  const k=e.key.toLowerCase();keys[k]=true;audioEnable();
  if(controls[k]||/^[123]$/.test(k)){e.preventDefault();issue(controls[k]||k);}
});
window.addEventListener('keyup',e=>{delete keys[e.key.toLowerCase()];});
window.addEventListener('blur',()=>{release();if(mode==='battle'){pause=true;wake();}});
window.addEventListener('resize',()=>{resize();safeArea();});
document.addEventListener('visibilitychange',()=>{
  if(!loaded)return;
  if(document.hidden){release();if(mode==='battle')pause=true;wake();}
  else if(!previous)requestAnimationFrame(frame);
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
    start(true);loaded=true;draw();cover.style.display='none';requestAnimationFrame(frame);
  }catch(e){stage.textContent='画卷载入失败，轻触重试';cover.addEventListener('click',boot,{once:true});}
}
boot();
})();
