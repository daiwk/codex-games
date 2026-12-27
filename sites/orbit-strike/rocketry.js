// Flight paths are sampled by the simulation clock, while the flame is
// attached to the animated nozzle. A jump leaves two disconnected wakes.
import * as T from 'three';
import {createMissileFleet} from './missiles.js';

const {min,max,sin,cos,PI}=Math;
const V=T.Vector3, a=new V(),b=new V(),c=new V(),d=new V(),dir=new V(),side=new V(),up=new V();
const engines={twin:0x60e8ff,viper:0x9772ff,torpedo:0xff6822,sabre:0xffcd57,volt:0x27ffcc,
  warp:0xd262ff,cluster:0xbaff54,helix:0xffd258,razor:0xff2546,swarm:0xffa930,barrage:0xff7519};
const axis=new V(0,1,0);

// Low-contrast expanding exhaust in one draw. Normal alpha blending keeps
// the gray side of a smoke trail visible against bright planets.
function exhaust(root) {
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  const capacity=520;
  const attr=()=>new T.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  const position=attr(),params=attr();
  geo.setAttribute('centerRadius',position);geo.setAttribute('control',params);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec4 centerRadius,control;
      varying vec2 st;
      varying vec4 data;
      void main(){
        st=position.xy;
        data=control;
        vec4 v=modelViewMatrix*vec4(centerRadius.xyz,1.);
        v.xy+=position.xy*centerRadius.w;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec4 data;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.113);
        q+=dot(q,q.yzx+13.27);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float d=dot(st,st);
        if(d>1.)discard;
        vec2 u=st*1.64+data.z+vec2(data.y*.6,-data.y);
        float n=noise(u)*.58+noise(2.52*u)*.29+noise(5.66*u)*.13;
        float a=(1.-smoothstep(.09,.96,d+.71*(n-.44)))*(1.-smoothstep(.67,1.,d));
        vec3 ash=mix(vec3(.31,.365,.445),vec3(.91,.923,.955),n);
        gl_FragColor=vec4(ash+vec3(.14,.045,-.04)*data.w,a*data.x);
      }`
  });
  const clouds=new T.Mesh(geo,mat);
  clouds.frustumCulled=false;clouds.renderOrder=1;
  root.add(clouds);
  let n=0;
  return {
    puff(q,r,alpha,hot){
      if(n===capacity || alpha<.003)return;
      position.setXYZW(n,q.x,q.y+q.age*.79,q.z,r);
      params.setXYZW(n++,alpha,q.age,q.seed,hot);
    },
    flush(){
      clouds.visible=n!==0;
      geo.instanceCount=n;
      if(n){position.needsUpdate=true;params.needsUpdate=true;}
      n=0;
    }
  };
}

export function createRocketry(root,{line,flare,electricArc}){
  const fleet=createMissileFleet(root), smoke=exhaust(root);
  const paths=new Map(),free=[],ports=[];
  const active=new Map();
  const key=s=>s.id*4+(s.warped?1:s.bounced?2:0);
  function tick(dt,g){
    for(const s of g.shots){
      if(s.type!=='missile')continue;
      const id=key(s);
      let path=paths.get(id);
      if(!path){
        if(s.warped){
          const last=paths.get(s.id*4)?.points.at(-1);
          if(last)ports.push({center:last.clone(),age:0});
          ports.push({center:new V(s.x,s.y,s.z),age:0});
        }
        paths.set(id,path={points:[],type:s.weapon,small:s.child||s.weapon==='swarm'});
      }
      const q=free.pop()||new V();
      fleet.tail(s,q);
      q.age=0;q.seed=(s.id*.471+s.age*2.73)%11;
      path.points.push(q);
    }
    for(const [id,path] of paths){
      const points=path.points;
      for(const q of points)q.age+=dt;
      while(points.length && points[0].age>.7)free.push(points.shift());
      if(!points.length)paths.delete(id);
    }
    for(let i=ports.length-1;i>=0;i--)if((ports[i].age+=dt)>.43)ports.splice(i,1);
  }
  function draw(g){
    fleet.draw(g.shots);
    active.clear();
    for(const s of g.shots)if(s.type==='missile')active.set(key(s),s);
    for(const [id,path] of paths){
      const {points,type,small}=path,s=active.get(id);
      const col=engines[type],hot=type==='torpedo'||type==='barrage';
      const scale=small?.53:hot?1.2:1;
      let first=points.length-1;
      if(s){
        const tail=fleet.tail(s,a);
        dir.set(s.vx,s.vy,s.vz).normalize();
        // Only draw behind the nozzle, never through the fuselage.
        while(first>=0 && b.subVectors(points[first],tail).dot(dir)>0)first--;
        if(first>=0 && tail.distanceTo(points[first])<12)
          line(tail,points[first],.38*scale,col,.84,.42);
      }
      for(let j=first;j>=0;j--){
        const q=points[j],k=max(0,1-q.age/.7);
        const speed=s?min(1,s.age*2.5):1;
        if(j>0) {
          const prev=points[j-1];
          if(prev.distanceToSquared(q)>160)continue;
          const gain=k*k*(hot?.48:.8);
          line(prev,q,scale*(.27+q.age*.8),col,gain*.52,gain);
          line(prev,q,scale*(.82+q.age*1.47),col,gain*.13,gain*.19);
          if(type==='volt' && j%6===0 && j>=5)
            electricArc(points[j-5],q,.16,col,k*.66,Math.floor(g.time*24)+j);
          if(type==='warp' || type==='helix'){
            flare(q,.36+q.age*.89,col,k*(j%3===0?.9:.26));
          }
        }
        if(!small||j%2===0){
          const opacity=hot?.24:type==='sabre'||type==='twin'?.18:.105;
          smoke.puff(q,scale*(.38+2.5*q.age+.42*speed),opacity*k*k,hot?1:0);
        }
      }
    }
    for(const s of active.values()){
      const type=s.weapon,col=engines[type],hot=type==='torpedo'||type==='barrage';
      const k=s.child||type==='swarm'?.54:hot?1.17:1;
      const ignition=min(1,max(0,(s.age-.045)*7));
      const burn=min(1,max(0,(Math.abs(s.vz)-40)/105));
      const length=(.24+ignition*(1.63+burn*(type==='sabre'?8:3.2)))*k*(1+sin(g.time*133+s.id)*.094);
      fleet.tail(s,a);
      dir.set(s.vx,s.vy,s.vz).normalize();
      b.copy(a).addScaledVector(dir,-length);
      line(a,b,k*(.81+burn*.4),col,.86+ignition*.64,0);
      line(a,b,k*.28,0xfff8e9,1.5,.02);
      flare(a,k*(.61+burn*.46),col,.63+.37*ignition);
      // Visible exhaust diamonds and particles fan out with the engine,
      // leaving the front of the physical rocket unlit.
      side.crossVectors(dir,axis).normalize();up.crossVectors(side,dir);
      for(let j=1;j<=4;j++){
        const u=.19*j,power=ignition*(1-u);
        c.lerpVectors(a,b,u);
        flare(c,k*.32,col,power*.85);
        if(hot||type==='helix'||type==='razor'){
          const angle=g.time*14+j*2.45;
          d.copy(c).addScaledVector(side,k*.44*cos(angle)).addScaledVector(up,k*.44*sin(angle));
          c.copy(d).addScaledVector(dir,-length*.26);
          line(d,c,k*.085,col,power,.025);
        }
      }
    }
    for(const {center,age} of ports){
      const fade=1-age/.43,radius=1.9+age*8;
      for(let i=0;i<28;i++){
        const f=i*PI/14;
        a.set(center.x+radius*cos(f),center.y+radius*sin(f),center.z);
        b.set(center.x+radius*cos(f+PI/14),center.y+radius*sin(f+PI/14),center.z);
        line(a,b,.53,0xcf84ff,fade);
      }
      flare(center,6.5,0xab51ff,fade,.132);
    }
    smoke.flush();
  }
  return {tick,draw,reset(){
    fleet.reset();active.clear();ports.length=0;paths.clear();smoke.flush();
  }};
}
