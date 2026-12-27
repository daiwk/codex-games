import {createRocketry} from './rocketry.js';
import {createAbilities} from './abilities.js';
import * as T from 'three';
import {createWeather} from './weather.js';
import {ships} from './arsenal.js';

const {sin,cos,min,max,PI}=Math;
const V=T.Vector3, origin=new V(), tip=new V(), delta=new V(), cross=new V(), eye=new V();
const direction=new V(), right=new V(), top=new V(), next=new V(), prior=new V(), fork=new V();
const cold=0x48deff, warm=0xffa240, electric=0x709dff;
const rgb=new T.Color();

// One additive pass for all projectiles, flight paths, discharge filaments
// and muzzle flares. Width is in world units, with a subpixel visibility floor.
function ribbons(root,camera){
  const capacity=4200, geo=new T.BufferGeometry();
  const buffer=new T.InterleavedBuffer(new Float32Array(capacity*4*9),9).setUsage(T.DynamicDrawUsage);
  for(const [name,n,start] of [['position',3,0],['uv',2,3],['tint',3,5],['gain',1,8]]){
    geo.setAttribute(name,new T.InterleavedBufferAttribute(buffer,n,start));
  }
  const indices=[];
  for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3);
  geo.setIndex(indices);
  const shader=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
    vertexShader:`
      attribute vec3 tint;
      attribute float gain;
      varying vec2 v;
      varying vec4 glow;
      void main(){
        glow=vec4(tint,gain);
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec4 glow;
      void main(){
        float d=dot(v,v);
        float bloom=.37*exp(-4.8*d)+.68*exp(-28.*d);
        float core=exp(-130.*d);
        gl_FragColor=vec4((glow.rgb*bloom+vec3(.79,.82,.91)*core)*glow.a,1.);
      }`
  });
  const mesh=new T.Mesh(geo,shader);
  mesh.frustumCulled=false;mesh.renderOrder=5;root.add(mesh);
  let cursor=0;
  const data=buffer.array;
  function vertex(p,u,v,w,a){
    data[cursor++]=p.x+u*cross.x+w*eye.x;
    data[cursor++]=p.y+u*cross.y+w*eye.y;
    data[cursor++]=p.z+u*cross.z+w*eye.z;
    data[cursor++]=v;data[cursor++]=Math.sign(w);
    data[cursor++]=rgb.r;data[cursor++]=rgb.g;data[cursor++]=rgb.b;
    data[cursor++]=a;
  }
  function line(a,b,width,color,strength=1,tail=strength){
    if(cursor>=data.length)return;
    eye.subVectors(camera.position,a);
    delta.subVectors(b,a);
    cross.crossVectors(delta,eye).normalize();
    const w=max(width,eye.length()*.002);
    rgb.setHex(color,T.SRGBColorSpace).convertLinearToSRGB();
    vertex(a,-w,-1,0,strength);vertex(a,w,1,0,strength);
    vertex(b,-w,-1,0,tail);vertex(b,w,1,0,tail);
  }
  function flare(pos,r,color,power=1,flat=1){
    if(cursor>=data.length)return;
    rgb.setHex(color,T.SRGBColorSpace).convertLinearToSRGB();
    cross.setFromMatrixColumn(camera.matrixWorld,0);
    eye.setFromMatrixColumn(camera.matrixWorld,1);
    vertex(pos,-r,-1,-flat*r,power);vertex(pos,r,1,-flat*r,power);
    vertex(pos,-r,-1,flat*r,power);vertex(pos,r,1,flat*r,power);
  }
  function finish(){
    geo.setDrawRange(0,cursor/6);
    buffer.clearUpdateRanges();
    if(cursor){buffer.addUpdateRange(0,cursor);buffer.needsUpdate=true;}
    cursor=0;
  }
  return {line,flare,finish};
}

function basis(a,b){
  direction.subVectors(b,a).normalize();
  right.set(0,1,0);
  if(Math.abs(direction.y)>.93)right.set(1,0,0);
  right.cross(direction).normalize();top.crossVectors(direction,right);
}

export function createOrdnance(world,root){
  const {line,flare,finish}=ribbons(root,world.camera);
  const paint={line,flare,electricArc};
  const weather=createWeather(world,root,paint);
  const rockets=createRocketry(root,paint);
  const abilities=createAbilities(root,paint);
  const engine=new T.PointLight(cold,0,17),impact=new T.PointLight(warm,0,52);
  world.scene.add(engine,impact);
  const rays=[],trails=new Map(),samples=[];
  const mounts=[new V(),new V()],center=new V(),aux=new V(),branch=new V();
  let fire=0,burst=0,side=0;
  function trigger(e){
    abilities.trigger(e);
    if(e.type==='ray'){
      if(e.kind==='beam'){
        const running=rays.findIndex(r=>r.kind==='beam');
        if(running!==-1)rays.splice(running,1);
      }
      rays.push({...e,age:0});
    }
    if(e.type==='split'){
      rays.push({kind:'split',to:[e.x,e.y,e.z],life:.32,age:0});
    }
    if(e.type==='fire'){
      fire=1;side=e.kind==='rapid'?(side===1?-1:1):0;
    }
    if(e.type==='special')burst=1;
    if(e.type==='kill'||e.type==='hit'||e.type==='lose'){
      const hit=e.type==='hit';
      if(!hit||impact.intensity<90){
        impact.position.set(e.x,e.y,e.z+(hit?e.r*.65:0));
        impact.color.setHex(hit?cold:0xff6b23);
        impact.intensity=hit?86:1350;
      }
    }
  }
  function tick(dt,g){
    rockets.tick(dt,g);abilities.tick(dt);
    fire=max(0,fire-9*dt);burst=max(0,burst-1.6*dt);
    impact.intensity*=Math.exp(-dt*7);
    for(let i=rays.length-1;i>=0;i--)if((rays[i].age+=dt)>=rays[i].life)rays.splice(i,1);
    // Sample on simulation ticks, even when rendering is slower than flight.
    for(const s of g.shots){
      if(s.weapon!=='plasma')continue;
      let path=trails.get(s.id);
      if(!path)trails.set(s.id,path={points:[]});
      const sample=samples.pop()||new V();
      sample.set(s.x,s.y,s.z);sample.age=0;path.points.push(sample);
    }
    for(const [id,{points}] of trails){
      for(const q of points)q.age+=dt;
      while(points.length&&points[0].age>.47)samples.push(points.shift());
      if(!points.length)trails.delete(id);
    }
  }
  function ring(c,r,col,gain,thickness=.19){
    prior.copy(c).addScaledVector(right,r);
    for(let i=1;i<=22;i++){
      const a=i*PI/11;
      next.copy(c).addScaledVector(right,cos(a)*r).addScaledVector(top,sin(a)*r);
      line(prior,next,thickness,col,gain);prior.copy(next);
    }
  }
  function electricArc(a,b,w,color,power,seed){
    const dist=a.distanceTo(b),n=Math.min(44,Math.max(12,Math.floor(dist*.55)));
    const amp=min(3.5,dist*.042);
    basis(a,b);
    prior.copy(a);
    for(let i=1;i<=n;i++){
      const t=i/n,f=amp*sin(t*PI)**.6;
      const k=i+seed;
      next.lerpVectors(a,b,t)
        .addScaledVector(right,f*(sin(k*.62)+.43*cos(k*2.7)+.23*sin(k*62.8)))
        .addScaledVector(top,f*(cos(k*.8)+.54*sin(k*2.4)+.23*cos(k*38.3)));
      line(prior,next,w,color,power);
      if(i%7===4){
        fork.copy(next);
        for(let j=1;j<=4;j++){
          branch.copy(fork).addScaledVector(direction,dist/n*.65).addScaledVector(right,f*(.55*cos(k+j)+sin(k))).addScaledVector(top,f*(.5*sin(k+j*3)+cos(k)));
          line(fork,branch,w*.55,color,power*(1-j*.19));fork.copy(branch);
        }
      }
      prior.copy(next);
    }
  }
  function drawRay(r,t,color,lens){
    const {kind,age,life,from,to}=r;
    const alpha=min(1,1.6*(1-age/life));
    tip.fromArray(to);
    if(kind==='split'){
      basis(origin.copy(tip).setZ(tip.z-1),tip);
      ring(tip,age*23+.2,0xff8825,alpha,.51);
      flare(tip,7+age*23,0xff6917,alpha*1.6);
      return;
    }
    origin.fromArray(from);
    if(kind==='warning'){
      // Show the complete locked trajectory before the phase lance fires.
      const k=min(1,age*7);
      flare(origin,5+k*2,0xcb51ff,k);
      for(let i=0;i<25;i++){
        aux.lerpVectors(origin,tip,i/25);
        branch.lerpVectors(origin,tip,(i+.57)/25);
        line(aux,branch,.22,0xdd6aff,.36+k*.44);
      }
      basis(origin,tip);
      ring(tip,4.6-k*2.2,0xe360ff,k*.87,.23);
      return;
    }
    const start=origin.z>-7;
    if(start)origin.copy(center);
    if(kind==='arc'||kind==='storm'){
      const storm=kind==='storm',col=storm?electric:color;
      const seed=Math.floor(t*23)*16.23+tip.x;
      if(start&&lens!==2){
        for(let i=0;i<2;i++)electricArc(mounts[i],tip,storm?.86:.55,col,alpha*1.5,seed+6*i);
      }else electricArc(origin,tip,storm?1.26:.83,col,alpha*1.7,seed);
      if(storm)electricArc(origin,tip,.53,0xb9a4ff,alpha,seed+5);
      flare(tip,storm?9:5,col,1.4*alpha);
      return;
    }
    const beam=kind==='beam',col=beam?cold:color;
    basis(origin,tip);
    const power=beam?1.18+.1*sin(t*57):alpha;
    line(origin,tip,beam?3.6:1.15,col,power*1.55);
    line(origin,tip,beam?8:3,col,power*.23);
    if(lens!==2)for(const m of mounts){
      aux.lerpVectors(origin,tip,.18);
      line(m,aux,beam?1.2:.62,col,power);
      flare(m,beam?3.2:2.4,col,power);
    }
    // Twisting plasma sheaths on sustained fire, expanding induction rings
    // along the rail shot's instantaneous path.
    if(beam){
      for(const sign of [-1,1]){
        prior.copy(origin);
        for(let i=1;i<=54;i++){
          const u=i/54,angle=24*u-t*19,radius=sign*(.48+sin(u*PI)*.93);
          next.lerpVectors(origin,tip,u).addScaledVector(right,radius*cos(angle)).addScaledVector(top,radius*sin(angle));
          line(prior,next,.55,0x639bff,power*.83);prior.copy(next);
        }
      }
    }else{
      for(let j=0;j<6;j++){
        aux.lerpVectors(origin,tip,.05+.138*j+age*.6);
        ring(aux,.76+age*6+j*.14,col,power*.85,.28);
      }
    }
    flare(tip,11,col,power*1.45);flare(tip,18,col,power,.082);
  }
  function draw(g,lens){
    weather.draw(g);
    rockets.draw(g);
    const p=g.player,t=g.time,ship=ships[g.craft],color=ship.color;
    const q=world.orientation(),tips=world.muzzles();
    for(let i=0;i<2;i++){
      mounts[i].fromArray(tips[i]).applyQuaternion(q);
      mounts[i].x+=p.x;mounts[i].y+=p.y;
    }
    center.set(0,.12,-5.1).applyQuaternion(q);center.x+=p.x;center.y+=p.y;
    const charge=p.charge,beaming=ship.special==='beam'&&p.specialLeft>0&&charge===0;
    const power=max(charge,fire*.59,burst*.51,beaming?.85:0);
    const hue=beaming||charge?cold:burst?(ship.special==='storm'?electric:warm):color;
    engine.position.set(p.x,p.y+1.9,-2.8);engine.color.setHex(hue);engine.intensity=power*56;
    if(lens!==2&&power){
      for(let i=0;i<2;i++)if(!side||i===(side>0?1:0)||charge||beaming){
        const m=mounts[i];
        flare(m,2.25+power,hue,power*2);flare(m,4.1,hue,power*1.2,.064);
      }
      if(charge){
        flare(center,4.2*charge,cold,2.7);
        basis(center,aux.copy(center).add(new V(0,0,-1)));
        ring(center,3.5-charge*2.9,cold,1,.23);
        for(let i=0;i<15;i++){
          const u=(i*.217+charge*2)%1,ang=i*2.5+charge*3;
          tip.copy(center).addScaledVector(right,cos(ang)*u*5).addScaledVector(top,sin(ang)*u*5);
          prior.lerpVectors(tip,center,.36);line(tip,prior,.18,cold,.1,1.45);
        }
      }
    }
    for(const {points} of trails.values()){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        const k=max(0,1-b.age/.47);
        line(a,b,1.85*(.6+.6*k),0xcc54ff,k*k*1.12,k*k*1.2);
      }
    }
    for(const s of g.shots){
      if(s.type==='missile')continue;
      const enemy=s.type==='enemy';
      const col=enemy?[0xff300e,0xff8015,0xd152ff][g.stage]:color;
      tip.set(s.x,s.y,s.z);
      direction.set(s.vx,s.vy,s.vz).normalize();
      if(enemy && s.weapon==='bomb'){
        basis(origin.copy(tip).sub(direction),tip);
        ring(tip,1.48+.19*sin(28*t),0xff6927,1.34,.56);
        flare(tip,6,0xff861c,1.6);
        origin.copy(tip).addScaledVector(direction,-5);
        line(origin,tip,2.42,0xff4908,.03,1.08);
        continue;
      }
      if(enemy && s.weapon==='spiral'){
        basis(origin.copy(tip).sub(direction),tip);
        prior.copy(tip);
        for(let j=1;j<=18;j++){
          const angle=t*11+j*.47;
          next.copy(tip).addScaledVector(direction,-j*.59)
            .addScaledVector(right,.076*j*cos(angle)).addScaledVector(top,.076*j*sin(angle));
          line(prior,next,.82,0xaf4fff,1-j/19);prior.copy(next);
        }
        flare(tip,3.7,col,1.54);
        continue;
      }
      if(enemy && s.weapon==='lance'){
        origin.copy(tip).addScaledVector(direction,-29);
        line(origin,tip,2.25,col,.11,.95);
        line(origin,tip,.7,0xff98fc,1.32,1.75);
        flare(tip,3.5,col,1.32);
        continue;
      }
      if(s.weapon==='plasma'){
        flare(tip,6,col,1.55);
        flare(tip,7,col,1.18,.115);
        basis(origin.copy(tip).sub(direction),tip);
        ring(tip,1.12+.19*sin(42*t),color,1.08,.46);
        for(let i=0;i<5;i++){
          const a=i*1.257+t*11;
          aux.copy(tip).addScaledVector(right,cos(a)*1.65).addScaledVector(top,sin(a)*1.65);
          flare(aux,.66,color,1.56);
        }
        continue;
      }
      const rapid=s.weapon==='rapid',scatter=s.weapon==='scatter';
      const w=enemy?1.14:scatter?.46:rapid?.64:.88;
      const length=enemy?7:scatter?4:rapid?9:13;
      const muzzle=mounts[s.side===-1?0:1];
      if(!enemy&&s.age<.095){
        // Ease from the actual animated wingtip to the ballistic path.
        const span=min(1,s.age/.095);
        tip.x+=(muzzle.x-s.x+s.vx*s.age)*(1-span);
        tip.y+=(muzzle.y-s.y+s.vy*s.age)*(1-span);
      }
      origin.copy(tip).addScaledVector(direction,-length);
      if(!enemy&&origin.z>muzzle.z)origin.copy(muzzle);
      line(origin,tip,w*1.8,col,.03,.68);
      line(origin,tip,w,col,.26,1.83);
      flare(tip,w*3.3,col,1.22);
    }
    abilities.draw(g,lens);
    if(g.jamUntil>t){
      for(const e of g.enemies){
        const x=e.x,y=e.y,z=e.z+e.r*.7,r=e.r*.76;
        origin.set(x-r,y+sin(t*14)*r*.6,z);
        tip.set(x+r,y+cos(t*11)*r*.74,z);
        electricArc(origin,tip,.43,0x37ffbd,1.15,Math.floor(t*24)+e.id);
      }
    }
    for(const r of rays)drawRay(r,t,color,lens);
    finish();
  }
  return {trigger,tick,draw,reset(){
    rockets.reset();abilities.reset();weather.reset();rays.length=0;trails.clear();side=fire=burst=0;engine.intensity=impact.intensity=0;
  }};
}
