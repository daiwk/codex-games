import * as T from 'three';

import {createOrdnance} from './ordnance.js';
import {createBlasts} from './blasts.js';
import {createEnemy} from './fleet.js';
const hullRadius={fighter:4.5,heavy:6.6,boss:18};
const fireColor=[0xff371b,0xff810e,0x75d6ff];
const additive={transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending};
function glowTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'), gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [d,a] of [[0,1],[.12,.81],[.25,.42],[.52,.12],[1,0]])gradient.addColorStop(d,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}
const glow=glowTexture();
function halo(color,width,alpha=1){
  const m=new T.SpriteMaterial({...additive,map:glow,color,opacity:alpha});
  const s=new T.Sprite(m);s.scale.set(width,width,1);
  return s;
}

function supply(){
  const pack=new T.Group();
  const color=0x46ffb3;
  const mat=new T.MeshBasicMaterial({color,toneMapped:false});
  const shell=new T.Mesh(new T.BoxGeometry(3.5,3.5,2.5),new T.MeshStandardMaterial({color:0x083038,metalness:.6}));
  const lines=new T.LineSegments(new T.EdgesGeometry(shell.geometry),new T.LineBasicMaterial({color}));
  pack.add(lines,shell);
  for(const sign of [-1,1]){
    for(const horiz of [true,false]){
      const bar=new T.Mesh(new T.BoxGeometry(horiz?2.5:.65,horiz?.65:2.5,.2),mat);
      bar.position.z=sign*1.29;
      pack.add(bar);
    }
  }
  const ring=new T.Mesh(new T.TorusGeometry(3.1,.066,6,40),mat);
  const light=halo(color,12,.75);
  pack.add(ring,light);
  return pack;
}

// Pools are indexed by type and draw order. Entity lifetime stays in sim.js.
// All copies of a ship use the same underlying geometry.
export function createEffects(world){
  const root=new T.Group();
  world.scene.add(root);
  const pools=new Map(),guns=createOrdnance(world,root),blasts=createBlasts(root);
  const library={...world.fleet,supply:supply(),rock:world.rock};
  function take(type,stage){
    const key=stage ? stage+':'+type : type;
    let pool=pools.get(key);
    if(!pool) {
      if(stage)library[key]=createEnemy(type,stage);
      pools.set(key,pool={count:0,items:[]});
    }
    const i=pool.count++;
    if(!pool.items[i]){
      const m=library[key].clone();
      if(stage!==undefined){
        const flare=halo(fireColor[stage],1);
        m.add(flare);
        m.userData.fire=flare;
        const metal=m.children[0].material.clone();
        m.traverse(part=>{
          if(part.material?.isMeshStandardMaterial)part.material=metal;
        });
        if(type==='boss'){
          m.userData.phase=m.getObjectByName('overdrive');
          m.userData.rim=m.getObjectByName('orbit');
          m.userData.iris=m.getObjectByName('iris');
        }
      }
      root.add(m);pool.items.push(m);
    }
    const m=pool.items[i]; m.visible=true;
    return m;
  }
  const shield=new T.Mesh(new T.SphereGeometry(1,28,20),new T.ShaderMaterial({
    ...additive,uniforms:{power:{value:0}},
    vertexShader:`varying float opacity; varying vec3 local;
      void main(){
        vec4 pos=modelViewMatrix*vec4(position,1.);
        float rim=1.-clamp(dot(normalize(normalMatrix*normal),-normalize(pos.xyz)),0.,1.);
        local=position; opacity=pow(rim,2.)+.034;
        gl_Position=projectionMatrix*pos;
      }`,
    fragmentShader:`varying float opacity; varying vec3 local;
      uniform float power;
      void main(){
        vec2 p=local.xy*vec2(15.,8.);
        vec2 size=vec2(1.,1.732);
        vec2 a=mod(p,size)-size*.5, b=mod(p+size*.5,size)-size*.5;
        vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
        float edge=smoothstep(.446,.504,max(dot(q,vec2(.5,.866)),q.x));
        float wave=exp(-16.*abs(length(local.xy)-1.14+power));
        gl_FragColor=vec4(.14,.72,1.,power*(opacity*.82+wave*.4+edge*(.1+.36*wave)));
      }`
  }));
  shield.scale.set(6.05,2.95,6.7);
  root.add(shield);
  function trigger(e){
    guns.trigger(e);
    if(e.type==='kill'||e.type==='hit'||e.type==='detonate'||e.type==='lose')blasts.trigger(e);
  }
  function tick(dt,g){
    guns.tick(dt,g);
    blasts.tick(dt);
  }
  function draw(g,lens){
    root.visible=true;
    for(const pool of pools.values())pool.count=0;
    const p=g.player;
    shield.position.set(p.x,p.y,0);
    shield.quaternion.copy(world.orientation());
    shield.visible=lens!==2 && p.invuln>0 && p.hull>0;
    shield.material.uniforms.power.value=Math.min(1,p.invuln*2.6);
    guns.draw(g,lens);
    blasts.draw();
    for(const e of g.enemies){
      const m=take(e.type,g.stage), boss=e.type==='boss', rage=boss && e.hp<=e.maxHp*.5;
      const base=hullRadius[e.type];
      const modelScale=(boss?1.04:1.1)*e.r/base;
      m.scale.setScalar(modelScale);
      m.position.set(e.x,e.y,e.z);
      const roll=T.MathUtils.clamp(-e.vx*(boss ? .012 : .029),-.51,.51);
      const pitch=T.MathUtils.clamp(.07-e.vy*.009,-.18,.28);
      m.rotation.set(pitch,(p.x-e.x)/-e.z*.49,roll);
      const {fire:f,phase,rim,iris}=m.userData;
      f.position.z=base*(boss ? .68 : 1.04);
      f.scale.setScalar(base*(.3+1.52*e.windup));
      f.material.opacity=e.windup*1.7;
      const metal=m.children[0].material;
      metal.emissive.setRGB(1,.245,.085).multiplyScalar(e.flash*(boss ? .22 : .47));
      if(boss){
        phase.visible=rage;
        const t=g.time;
        const elapsed=rage ? Math.max(0,(g.waveAge??t)-(e.transition??0)) : 0;
        if(rage){
          const deployed=T.MathUtils.smoothstep(elapsed,0,.47);
          const extent=.28+.72*deployed;
          phase.scale.set(g.stage===1 ? 1 : extent,g.stage===0 ? 1 : extent,1);
          const heat=.5+.5*Math.sin(t*8);
          if(g.stage===2)metal.emissive.b+=.19+.1*heat;
          else metal.emissive.r+=.08+.094*heat;
          f.material.opacity+=.15+.32*heat;
          phase.position.y=g.stage===1 ? .59*Math.sin(t*4) : 0;
        }
        if(rim){
          rim.rotation.set(.23*Math.cos(t*.88),.24*Math.sin(t*.68),t*.38+elapsed*.56);
          iris.rotation.set(.35*Math.sin(t*.73),-.39*Math.cos(t*.91),-t*.77-elapsed*.91);
          iris.position.z=1.84;
          phase.rotation.z=-t*.53;
        }
      }
    }
    for(const e of [...g.rocks,...g.pickups]){
      const m=take(e.type||'rock');
      m.position.set(e.x,e.y,e.z);
      if(!e.type){
        m.scale.setScalar(e.r);m.rotation.set(e.id+g.time*.33,g.time*.47,e.id);
      }else m.rotation.set(.15,.28*Math.sin(3*g.time),0);
    }
    for(const {items,count} of pools.values())for(let i=count;i<items.length;i++)items[i].visible=false;

  }
  function reset(){
    guns.reset();blasts.reset();root.visible=false;
  }
  reset();
  return {draw,reset,trigger,tick};
}
