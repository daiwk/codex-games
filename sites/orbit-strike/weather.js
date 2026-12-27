import * as T from 'three';
import {sectors} from './sectors.js';

const {min,max,sin,cos,PI}=Math;
const V=T.Vector3, tau=2*PI;
const a=new V(),b=new V(),c=new V(),d=new V();
const sat=x=>min(1,max(0,x));
const fract=x=>x-Math.floor(x);

// Animated banks of dust, vapor and charge. Grain rather than flat tint
// preserves the contrast of the star field across the edge of each front.
function cloudMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{clock:{value:0},mode:{value:0},level:{value:0},surge:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){
        v=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock,mode,level,surge;
      varying vec2 v;
      float hash(vec2 p){
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      float clouds(vec2 p){
        float n=0.;
        for(int i=0;i<5;i++){
          n+=noise(p)*(.51/exp2(float(i)));
          p=mat2(1.74,1.08,-1.08,1.74)*p+6.23;
        }
        return n;
      }
      void main(){
        bool electric=mode<.5, dust=mode>.5&&mode<1.5;
        vec2 p=electric?v*vec2(4.,2.8):dust?v*vec2(2.35,6.):v*vec2(7.,1.9);
        p+=electric?vec2(clock*.38,-clock*.13):dust?vec2(-clock*1.83,clock*.35):vec2(clock*2.6,-clock*.21);
        float n=clouds(p+1.32*noise(p*.91+clock*.25));
        float light=smoothstep(.23,.82,n);
        float edge=electric?length(v):abs(dust?v.x:v.y);
        float mask=(1.-smoothstep(.36,.97,edge+n*.32))*(1.-smoothstep(.78,1.,max(abs(v.x),abs(v.y))));
        vec3 low=electric?vec3(.024,.06,.17):dust?vec3(.26,.072,.027):vec3(.025,.13,.29);
        vec3 high=electric?vec3(.33,.63,.98):dust?vec3(1.,.65,.24):vec3(.63,.91,1.);
        vec3 tint=mix(low,high,light*light+.22*surge);
        gl_FragColor=vec4(tint,mask*level*(.38+.62*light));
      }`
  });
}

export function createWeather(world,root,{line,flare,electricArc}){
  const front=new T.Mesh(new T.PlaneGeometry(1,1),cloudMaterial());
  const glow=new T.PointLight(0x83caff,0,85);
  const shards=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshStandardMaterial({
    roughness:.26,metalness:.42,flatShading:true}),240);
  const moved=new T.Object3D(), tint=new T.Color();
  shards.frustumCulled=false;
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  front.renderOrder=-2;
  root.add(front,shards,glow);
  let seed=5331;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grains=Array.from({length:440},()=>[random(),random(),random(),random(),random()]);
  function reset(){
    front.visible=shards.visible=false;
    glow.intensity=0;
  }

  // Lane edges are anchored in world space. Two sets of moving dashes show
  // which part of the approaching wall is dangerous, even while rolling.
  let markerX=0,markerY=0;
  function guides(h,ice,t,col,intensity,z){
    const {r}=h,x=h.x+markerX,y=h.y+markerY;
    for(const side of [-1,1]){
      for(let j=0;j<22;j++){
        const u=(j+fract(-t*1.38)-11)*4;
        if(ice){
          a.set(u,y+side*r,z);b.set(u+2.8,y+side*r,z);
        }else{
          a.set(x+side*r,u,z);b.set(x+side*r,u+2.8,z);
        }
        line(a,b,.16,col,intensity);
        c.copy(b);c.z-=55;
        if(j%2===0)line(b,c,.13,col,intensity*.41,.015);
      }
    }
  }

  function wall(h,t,col,gain,charge,active){
    const ice=h.kind==='ice';
    const z=-112*(1-charge)-8;
    const r=h.r;
    front.scale.set(ice?200:r*4.25,ice?r*4.35:140,1);
    front.position.set(ice?0:h.x,ice?h.y:0,z);
    guides(h,ice,t,col,gain*(.93+.23*sin(t*11)),-16);
    let count=0;
    for(let i=0;i<grains.length;i++){
      const [u,v,s,drift,size]=grains[i];
      const depth=fract(s-t*(.31+.28*size));
      const p=fract(u+(ice?-1:1)*t*(.28+.43*drift))-.5;
      const offset=(2*v-1)*r;
      const depthZ=z+7-depth*58;
      if(ice)a.set(p*130,h.y+offset,depthZ);
      else a.set(h.x+offset,p*84,depthZ);
      if(i<(ice?218:75)){
        const w=(ice?.14:.08)+(ice?.87:.49)*size**3;
        moved.position.copy(a);
        moved.scale.set(w*(ice?2.85:.73),w*(ice?.6:1.15),w);
        moved.rotation.set(u*6+t*3,v*7+t*(ice?1:2),ice?drift-.5:t*4+size, 'ZYX');
        moved.scale.multiplyScalar(gain);
        moved.updateMatrix();
        shards.setMatrixAt(count,moved.matrix);
        shards.setColorAt(count++,tint.setHex(ice?0xb2eaff:0xc4743c).multiplyScalar(.53+size));
        if(ice && size>.59)flare(a,w*3,col,.68*gain*(.58+.42*sin(t*9+u*722)),.21);
      }else{
        b.copy(a);b.z-=1.5+size*4;
        if(ice)b.x+=3+size*4;
        else{b.y-=1.4+size*1.5;b.x-=1.7;}
        line(b,a,.074+size*.11,col,.01,gain*(ice?.94:.78));
      }
    }
    shards.count=count;
    shards.visible=true;
    shards.instanceMatrix.needsUpdate=true;
    shards.instanceColor.needsUpdate=true;
    if(!ice){
      for(let i=0;i<74;i++){
        const p=grains[i],w=fract(p[0]+t*.83);
        a.set(h.x+(w-.5)*r*2.4,p[1]*62-31+sin(5*w+p[3]*8),z-p[2]*21);
        b.copy(a);b.x-=5+p[4]*4;b.y+=.66;
        line(b,a,.23,col,.01,gain*.42);
      }
    }
    glow.position.set(h.x,h.y+4,-5);
    glow.intensity=(active?230:84*charge)*gain;
  }

  function thunder(h,t,col,gain,charge,active){
    const {x,y,r}=h;
    const cx=x+markerX,cy=y+markerY;
    // The discharge first crawls through an overhead cloud. The branching
    // channel collapses onto the marked point only when the countdown ends.
    front.scale.set(206,103,1);
    front.position.set(x,y+34,-76);
    const seed=Math.floor(t*14);
    const surge=active?sat(1+h.eta/.51):0;
    const angle=t*1.15;
    for(let j=0;j<60;j++){
      const phase=j*tau/60+angle;
      a.set(cx+cos(phase)*r,cy+sin(phase)*r,-16);
      b.set(cx+cos(phase+.079)*r,cy+sin(phase+.079)*r,-16);
      line(a,b,j%5===0?.39:.215,col,gain*(.77+.2*sin(t*9)));
      if(j%5===0){
        c.set(cx+cos(phase)*(r+.75),cy+sin(phase)*(r+.75),-16);
        line(a,c,.2,col,gain);
      }
      if(!active){
        const q=r*(1.42-.42*charge);
        a.set(cx+q*cos(phase),cy+q*sin(phase),-16);
        b.set(cx+q*cos(phase+.104),cy+q*sin(phase+.104),-16);
        line(a,b,.114,col,gain*.68);
      }
    }
    for(let side of [-1,1]){
      a.set(x+side*79,y+13+8*cos(t*3),-99);
      b.set(x+side*5,y+28,-74);
      electricArc(a,b,.8,0x75aaff,gain*(.75+charge*.5),side*8+seed*.91);
      electricArc(a,b,2.7,0x3470ff,gain*.19,side*8+seed*.91);
      c.set(x+side*59,y-4,-109);
      electricArc(a,c,.52,0x75bdff,gain*.8,seed+side);
    }
    flare(b,36,col,gain*(.3+charge*.68));
    if(!active){
      for(let j=0;j<7;j++){
        const theta=j*2.4+t*.45;
        const v=fract(t*.59+j*.22);
        a.set(x+cos(theta)*r,y+sin(theta)*r,-16-v*35);
        b.copy(a);b.z-=3;
        line(a,b,.28,col,gain*(1-v),.01);
      }
      if(charge>.6){
        a.set(x,y+27,-76);
        c.set(x+sin(t*19)*3,y+17*(1-charge),-42+(charge-.6)*52);
        electricArc(a,c,.64,col,gain*.83,seed);
      }
    }else{
      c.set(h.hitX??x,h.hitY??y,-1);
      for(let j=0;j<3;j++){
        a.set(x+(j-1)*40,y+38+7*sin(t*17),-71+j*7);
        electricArc(a,c,1.14,col,surge*1.16,j*9.4+seed);
        electricArc(a,c,3.7,0x236bfe,surge*.21,j*9.4+seed);
      }
      for(let i=0;i<6;i++){
        const u=i*tau/6+t;
        d.set(x+r*cos(u),y+r*sin(u),-8);
        electricArc(c,d,.34,col,surge,seed+i*4);
      }
      flare(c,17,col,surge*1.8);flare(c,24,col,surge*1.25,.06);
    }
    glow.position.set(x,y+6,-2);
    glow.intensity=gain*(60*charge+1250*surge);
  }
  function draw(g){
    reset();
    const h=g.hazards[0];
    if(!h)return;
    // Project the warning boundary along the sightline through our craft.
    // A high chase camera would otherwise put the ice lane above the ship.
    const cam=world.camera.position;
    const f=cam.z>0 ? 16/cam.z : 0;
    markerX=(g.player.x-cam.x)*f;
    markerY=(g.player.y-cam.y)*f;
    const active=h.impacts>0;
    const charge=sat(1-h.eta/h.warning);
    const gain=min(1,charge*5,sat((h.duration+h.eta)*4));
    const color=sectors[g.stage].color;
    const u=front.material.uniforms;
    front.visible=true;
    u.mode.value=g.stage;u.level.value=(.65+.21*charge)*gain;
    u.clock.value=g.time;u.surge.value=active?gain:charge*.35;
    glow.color.setHex(color);
    if(h.kind==='lightning')thunder(h,g.time,color,gain,charge,active);
    else wall(h,g.time,color,gain,charge,active);
  }
  reset();
  return {draw,reset};
}
