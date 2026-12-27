import * as T from 'three';
import {track,clamp,smooth,generator} from './track.js';

// The result is frozen at the timing beam. Only the render pose moves on,
// so skipping the shot can never alter a time, rank or earned star.
export function beginFinale(g) {
  const wreck=g.wrecked;
  g.mode='replay';
  g.finale={kind:wreck?'wreck':g.rank<=3?'podium':'finish',age:0,
    duration:wreck?3.2:g.rank<=3?3.25:1.85,side:g.x>0?-1:1};
}
export function stepFinale(g,dt){
  const f=g.finale;
  f.age=Math.min(f.duration,f.age+dt);
  if(g.wrecked)g.wreckTime=f.age;
  if(f.age>=f.duration)g.mode='finish';
}
export function pose(g) {
  const {age:t}=g.finale;
  const wreck=g.wrecked;
  const advance=wreck?Math.min(19,4+(g.wreckSpeed||g.speed)*.27)*(1-Math.exp(-1.68*t)):
    Math.min(26,4+g.speed*.27)*(1-Math.exp(-.89*t));
  const clock=.2*t+.23*(1-Math.exp(-2*t));
  const speed=(wreck?.41:.6)*g.speed*Math.exp(-(wreck?1.68:.89)*t);
  return {...g,time:g.time+t,s:g.s+advance,speed,brake:false,steer:0,side:0,boost:false,burstTime:0,
    rpm:clamp(speed/64,.09,1),skid:0,drifting:false,driftSide:0,driftKick:0,bump:0,
    damage:0,throttle:false,muzzle:0,impact:0,hurt:Math.max(0,g.hurt-t),shots:[],patrol:[],
    opponents:g.opponents.map(o=>({...o,s:o.s+o.speed*clock,wreckTime:o.wreckTime+clock,
      muzzle:0,impact:0,hurt:Math.max(0,o.hurt-t)}))};
}

export function finaleCamera(cam,state) {
  const {s,x,wrecked,finale:{age:t,duration,side}}=state;
  const u=t/duration, wide=cam.aspect>1.04;
  const reveal=smooth(.48,1,u);
  // Move along the clear side of the track. A crash is seen from behind;
  // the timing-line shot looks back at the nose and the finish gantry.
  const azimuth=wrecked?.17+.91*smooth(0,1,u):.12+.86*Math.pow(u,.69);
  const distance=(wrecked?9.9-2.35*u:10.8-3.95*Math.sqrt(u))*Math.max(1,1.04/cam.aspect);
  const back=(wrecked?-1:1)*Math.cos(azimuth)*distance;
  const across=clamp(x+side*Math.sin(azimuth)*distance,-5.55,5.55);
  cam.position.copy(track.point(s+back,across));
  cam.position.y+=wrecked?3.45-1.95*u:1.15+.74*u;
  const aim=track.point(s,x);
  aim.y+=wrecked?1.37-.67*smooth(.32,.85,u):.77;
  cam.fov=(wrecked?51:41)+(wide?0:6);
  const width=innerWidth,height=innerHeight;
  cam.setViewOffset(width,height,wide?-.197*reveal*width:0,wide?0:.19*reveal*height,width,height);
  cam.lookAt(aim);
  cam.updateMatrixWorld();
}

// Two volleys from each shoulder. Gravity and drag act on every paper strip
// in world space. Each foil catches the light independently as it tumbles.
export function finishEffects(scene) {
  const rnd=generator(675),n=360,tmp=new T.Object3D();
  const foil=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshLambertMaterial({
    side:T.DoubleSide,emissive:0x23201e,toneMapped:false
  }),n);
  const scraps=Array.from({length:n},(_,i)=>{
    const side=i%2?1:-1;
    return {start:(i%4>1?.85:0)+rnd()*.51,side,kick:3.5+7*rnd(),speed:1+6*rnd(),
      up:6+rnd()*5,scale:.68+rnd()*.93,spin:rnd()*17-8,c:rnd(),phase:rnd()*6.28};
  });
  const colors=[0xffac13,0xffe588,0xff6925,0xfdfafa,0x4defff];
  scraps.forEach((p,i)=>foil.setColorAt(i,new T.Color(colors[i%colors.length])));
  foil.frustumCulled=false;foil.visible=false;
  foil.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(foil);
  return g=>{
    foil.visible=g.finale?.kind==='podium';
    if(!foil.visible)return;
    const elapsed=g.finale.age;
    let count=0;
    for(const p of scraps){
      const age=elapsed-p.start;
      if(age<=0)continue;
      const drag=1-Math.exp(-age*1.65);
      const h=.6+age*p.up-4.75*age*age+Math.max(0,age-1.25)**2*4.24;
      if(h<0)continue;
      const x=p.side*(5.75-p.kick*drag+.52*Math.sin(age*4+p.phase));
      const s=g.end+2+(p.start>=.85?9:0)+p.speed*drag+age*.8;
      tmp.position.copy(track.point(s,clamp(x,-6,6)));tmp.position.y+=h;
      tmp.rotation.set(p.spin*age+p.phase,age*6+p.phase,p.c*6+age*3);
      tmp.scale.set(.065*p.scale,.175*p.scale,1);tmp.updateMatrix();
      foil.setMatrixAt(count,tmp.matrix);
      count++;
    }
    foil.count=count;foil.instanceMatrix.needsUpdate=true;
  };
}
