import * as T from 'three';

const {sin,cos,min,max,abs,PI}=Math;
const clamp=x=>max(0,min(1,x));
function random(n) {
  const r=sin(n*57.133+31.73)*43758.545;
  return r-Math.floor(r);
}
const amber=[1,.36,.062],gold=[1,.72,.27],electric=[.22,.61,1],ice=[.59,.88,1];
const colors={lightning:electric,sand:gold,ice};

// Port and starboard equipment bays and the dorsal spine. Project onto the
// actual upper armour of each chassis rather than floating a decal above it.
const bays=[
  [1.67,2.26,2.7], [1.59,2.13,2.7], [1.84,2.35,2.7],
  [2.34,2.46,2.65], [1.12,1.74,2.12], [2.15,1.68,1.94],
  [2.36,1.43,2.16], [1.67,2.31,2.19], [1.58,1.96,2.33],
];
const limits=[0,.19,.39,.62,.79];
const grow=(i,loss)=>clamp((loss-limits[i])/.159);
const noiseGLSL=`
  uniform sampler2D field;
  vec3 noise3(vec2 p){
    return texture2D(field,p*.081).rgb*.53
          +texture2D(field,p*.195).rgb*.31
          +texture2D(field,p*.43).rgb*.16;
  }
`;
function noiseTexture(){
  const bytes=new Uint8Array(64*64*4);
  for(let i=0;i<bytes.length;i++)bytes[i]=random(i)*255;
  const map=new T.DataTexture(bytes,64,64);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function surface(craft,index,field){
  const [x,z,tail]=bays[index];
  const areas=[[-x,z],[x,z-.21],[0,tail],[-x*.89,z-1.74],[x*.89,z-1.58]];
  const points=[],position=[],relative=[];
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), hit=new T.Vector3();
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  const meshes=craft.children.filter(o=>o.isMesh && o.castShadow && o.material.map);
  // The fighter builder batches non-indexed, static hull surfaces directly
  // under the root. Keep only the triangles within reach of a burn.
  for(const [id,[px,pz]] of areas.entries()){
    const nearby=[];
    let y=-Infinity;
    ray.origin.set(px,6,pz);
    for(const mesh of meshes){
      const v=mesh.geometry.attributes.position;
      for(let i=0;i<v.count;i+=3){
        a.fromBufferAttribute(v,i); b.fromBufferAttribute(v,i+1); c.fromBufferAttribute(v,i+2);
        if(max(a.x,b.x,c.x)<px-1.35||min(a.x,b.x,c.x)>px+1.35||
           max(a.z,b.z,c.z)<pz-1.7||min(a.z,b.z,c.z)>pz+1.7)continue;
        if(ray.intersectTriangle(a,b,c,true,hit))y=max(y,hit.y);
        nearby.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
      }
    }
    if(!Number.isFinite(y))y=.55;
    points.push(new T.Vector3(px,y+.09,pz));
    for(let j=0;j<nearby.length;j+=9){
      if(max(nearby[j+1],nearby[j+4],nearby[j+7])<y-.73)continue;
      for(let k=j;k<j+9;k+=3){
        const xx=nearby[k],yy=nearby[k+1],zz=nearby[k+2];
        position.push(xx,yy,zz);
        relative.push((xx-px)*1.12,(yy-y)*1.28,(zz-pz)*.87,limits[id]);
      }
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geom.setAttribute('localBurn',new T.Float32BufferAttribute(relative,4));
  const uniforms={field:{value:field},loss:{value:0},clock:{value:0}};
  const mesh=new T.Mesh(geom,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`
      attribute vec4 localBurn;
      varying vec4 offset;
      void main(){
        offset=localBurn;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:noiseGLSL+`
      varying vec4 offset;
      uniform float loss,clock;
      void main(){
        float k=clamp((loss-offset.w)/.159,0.,1.);
        float d=length(offset.xyz);
        if(k<=0. || d>1.4) discard;
        vec2 p=offset.xz+offset.y*vec2(.5,.32)+offset.w*78.;
        vec3 grain=noise3(p*2.);
        float scar=d+.57*(grain.r-.5)-(.34+.43*k+.28*loss);
        float ash=1.-smoothstep(-.34,.22,scar);
        float metal=1.-smoothstep(-.58,-.18,scar);
        vec3 base=mix(vec3(.35,.143,.044),vec3(.038,.032,.033),metal);
        float seam=1.-smoothstep(.014,.072,abs(scar+.47+grain.g*.23));
        float heat=(seam+.42*metal)*smoothstep(.4,.7,grain.b)
                  *(.64+.24*sin(clock*15.+p.x*19.))*(.51+loss);
        gl_FragColor=vec4(base+vec3(1.,.236,.024)*heat,ash*min(1.,k*3.)*.952);
      }`
  }));
  mesh.renderOrder=1;
  return {points,mesh,uniforms};
}

// All smoke, ejecta and electric filaments share two bounded instance buffers.
// The same shader has a clip-space path for peripheral cockpit impacts.
function particles(root,field,additive){
  const capacity=additive?256:96;
  const g=new T.InstancedBufferGeometry(), quad=new T.PlaneGeometry(2,2);
  g.setIndex(quad.index); g.setAttribute('position',quad.attributes.position);
  function buffer(name,n){
    const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*n),n).setUsage(T.DynamicDrawUsage);
    g.setAttribute(name,attr); return attr;
  }
  const start=buffer('startRadius',4),end=buffer('endPhase',4),style=buffer('style',4),tint=buffer('tint',3);
  const uniforms={field:{value:field},cockpit:{value:0},aspect:{value:1}};
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,toneMapped:false,
    blending:additive?T.AdditiveBlending:T.NormalBlending,
    vertexShader:`
      attribute vec4 startRadius,endPhase,style;
      attribute vec3 tint;
      uniform float cockpit,aspect;
      varying vec2 uv2d;
      varying vec4 settings;
      varying vec3 colorV;
      void main(){
        uv2d=position.xy; settings=style; colorV=tint;
        vec3 origin=startRadius.xyz;
        vec3 dest=endPhase.xyz;
        if(cockpit<.5){
          origin=(modelViewMatrix*vec4(origin,1.)).xyz;
          dest=(modelViewMatrix*vec4(dest,1.)).xyz;
        }
        vec2 delta=dest.xy-origin.xy;
        vec2 dir=delta/max(.00001,length(delta));
        float phase=endPhase.w;
        vec2 xy=position.xy*startRadius.w;
        if(style.x>0.5 && style.x<2.5){
          origin=mix(origin,dest,position.x*.5+.5);
          origin.xy+=vec2(-dir.y,dir.x)*xy.y;
        }else{
          origin.xy+=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*xy;
        }
        if(cockpit>.5)gl_Position=vec4(origin.x/aspect,origin.y,-.998,1.);
        else gl_Position=projectionMatrix*vec4(origin,1.);
      }`,
    fragmentShader:noiseGLSL+`
      varying vec2 uv2d;
      varying vec4 settings;
      varying vec3 colorV;
      void main(){
        vec2 p=uv2d;
        float kind=settings.x, t=settings.y, a=settings.z;
        vec3 rgb=colorV;
        if(kind<.5){
          float glow=max(0.,1.-length(p));
          a*=glow*glow*glow; rgb+=pow(glow,5.)*.72;
        }else if(kind<2.5){
          float filament=max(0.,1.-abs(p.y));
          a*=filament*(filament*.46+pow(filament,5.));
          if(kind<1.5)a*=.53+.47*p.x;
          rgb+=pow(filament,4.)*.68;
        }else if(kind<4.5){
          vec3 curl=noise3(p*.74+vec2(settings.w,t*.46));
          float r=dot(p,p)+.9*(curl.r-.5);
          a*=(1.-smoothstep(.043,.924,r))*(1.-smoothstep(.49,1.,dot(p,p)));
          // The leaking propellant glows only at the breach, then cools.
          rgb*=.56+.91*curl.g;
          if(kind<3.5) rgb+=vec3(.8,.22,.035)*max(0.,1.-t*5.)*smoothstep(.46,.74,curl.b);
        }else{
          float edge=abs(p.x+p.y*.27)*2.+abs(p.y);
          if(edge>1.)discard;
          rgb*=.42+.51*step(0.,p.x+p.y*.27)+.43*smoothstep(.65,.99,edge);
        }
        gl_FragColor=vec4(rgb,a);
      }`
  }));
  mesh.frustumCulled=false;mesh.renderOrder=additive?7:4;
  root.add(mesh);
  let count=0;
  function put(kind,a,b,radius,color,opacity,age=0,angle=0,seed=0){
    if(count>=capacity||opacity<.003)return;
    start.setXYZW(count,a.x,a.y,a.z,radius);
    end.setXYZW(count,b.x,b.y,b.z,angle);
    tint.setXYZ(count,...color);
    style.setXYZW(count,kind,age,opacity,seed);
    count++;
  }
  function flush(cockpit,aspect){
    uniforms.cockpit.value=Number(cockpit); uniforms.aspect.value=aspect;
    g.instanceCount=count;mesh.visible=!!count;
    if(count)for(const attr of [start,end,tint,style])attr.needsUpdate=true;
    count=0;
  }
  return {put,flush};
}

export function createHullDamage(world) {
  const root=new T.Group(),field=noiseTexture(),cache=new WeakMap();
  const glow=particles(root,field,true),debris=particles(root,field,false);
  const sites=limits.map(()=>new T.Vector3());
  const tmp=new T.Vector3(),prev=new T.Vector3(),next=new T.Vector3(),origin=new T.Vector3();
  const trail=Array.from({length:40},()=>({p:new T.Vector3(),time:0,distance:0}));
  const bursts=[];
  let airframe,skin,clock,distance,count,cursor,sequence;
  world.scene.add(root);

  function attach(g){
    if(airframe?.parent===world.scene)return true;
    airframe=world.scene.children.find(o=>o.userData.muzzles===world.muzzles());
    if(!airframe)return false;
    if(skin)root.remove(skin.mesh);
    if(!cache.has(airframe))cache.set(airframe,surface(airframe,g.craft,field));
    skin=cache.get(airframe); root.add(skin.mesh);
    return true;
  }
  function reset(){
    if(skin)skin.mesh.visible=false;
    root.visible=false;
    bursts.length=0;
    clock=distance=count=cursor=sequence=0;
  }
  function trigger(event){
    if(event.type!=='damage')return;
    const {kind,hullLoss}=event;
    if(!colors[kind] && !(hullLoss>0))return; // shield-only hits use the shield ripple
    if(bursts.length===3)bursts.shift();
    bursts.push({kind,life:kind==='lightning'?.64:.51,start:clock,seed:++sequence*139});
  }
  function tick(dt,g){
    if(dt<=0)return;
    clock+=dt;
    while(bursts.length && clock-bursts[0].start>=bursts[0].life)bursts.shift();
    const p=g.player;
    if(p.hull<=0 || p.hull/p.maxHull>=.48){
      count=0;
      return;
    }
    // In the camera-relative simulation old smoke travels aft. Preserve the
    // original lateral positions so that a turn leaves a curved wake.
    if(!attach(g))return;
    distance+=dt*min(32,max(17,g.speed*.42));
    const t=trail[cursor];
    t.p.copy(skin.points[0]).applyQuaternion(world.orientation());
    t.p.x+=p.x; t.p.y+=p.y;
    t.time=clock; t.distance=distance;
    cursor=(cursor+1)%trail.length;
    count=min(count+1,trail.length);
  }

  function arc(from,to,radius,opacity,seed){
    prev.copy(from);
    const steps=12;
    for(let i=1;i<=steps;i++){
      const f=i/steps, wobble=radius*6.3*sin(f*PI);
      next.lerpVectors(from,to,f);
      next.x+=(random(seed+i)-.5)*wobble;
      next.y+=(random(seed+i+23)-.5)*wobble;
      next.z+=wobble*.42;
      glow.put(2,prev,next,radius,electric,opacity);
      glow.put(2,prev,next,radius*3,electric,opacity*.18);
      prev.copy(next);
    }
  }
  function sparks(point,energy,seed,n){
    for(let i=0;i<n;i++){
      const key=seed+i*6;
      const age=(clock*(2.7+random(key))+random(key+2))%1;
      const a=2*PI*random(key+3), vel=age*(1.5+random(key+1)*2.5);
      tmp.set(cos(a)*vel*.56,.025+sin(a)*vel*.66+age*.49,vel*1.05);
      prev.copy(tmp).multiplyScalar(.68).add(point);
      next.copy(tmp).add(point);
      glow.put(1,prev,next,.049+random(key+4)*.036,amber,energy*(1-age));
    }
  }
  function damageFx(loss){
    const serious=clamp((loss-.52)/.33);
    for(let i=0;i<sites.length;i++){
      const strength=grow(i,loss);
      if(!strength)continue;
      const p=sites[i];
      const flicker=.81+.19*sin(clock*19+i*57);
      glow.put(0,p,p,(.87+serious*.69)*flicker,amber,strength*(.31+.29*serious));
      if(i<2 && sin(clock*6.1+i*2.7)>.77-.56*loss)sparks(p,strength,19+i,8);
    }
    if(loss>.31 && sin(clock*8.47)>.83){
      const i=Math.floor(clock*1.35)%2;
      arc(sites[i],sites[2],.069,.82,Math.floor(clock*24));
    }
    if(!serious)return;
    for(let i=count-1;i>=0;i--){
      const item=trail[(cursor+trail.length-1-i)%trail.length];
      const travel=distance-item.distance;
      const t=max((clock-item.time)/.57,travel/12);
      if(t>=1)continue;
      const seed=item.time*35;
      tmp.copy(item.p);
      tmp.x+=t*(random(seed)-.5)*.93;
      tmp.y+=t*(.7+random(seed+1));
      tmp.z+=travel;
      const size=(.34+t*1.54)*(.84+.37*random(seed+2));
      debris.put(3,tmp,tmp,size,[.226,.224,.239],.53*serious*(1-t),t,seed+t,seed*.137);
    }
    sparks(sites[0],serious,25,13);
  }

  function impactFx(burst,cockpit,aspect,loss){
    const {kind,start,life,seed}=burst;
    const t=(clock-start)/life;
    if(t>=1)return;
    const flash=1-t,color=colors[kind]||amber;
    const side=seed%2?-1:1;
    const scale=cockpit?.13:1;
    if(cockpit)origin.set(side*aspect*.91,-.52,0);
    else origin.copy(sites[max(0,limits.filter(x=>x<loss).length-1)]);
    glow.put(0,origin,origin,5.67*scale,color,flash*flash*1.12);
    if(kind==='lightning'){
      for(let i=0;i<4;i++){
        const frame=seed+Math.floor(clock*26)*71+i*43;
        const strength=flash*(.68+random(frame)*.57);
        if(cockpit){
          const x=aspect*(i%2?1:-1);
          origin.set(x*.971,i<2?.93:-.92,0);
          tmp.set(x*(.71+random(frame)*.16),random(frame+2)*.81-.36,0);
        }else{
          origin.copy(sites[i%2]);
          tmp.copy(sites[i<2?i+3:2]);
        }
        arc(origin,tmp,.123*scale,strength,frame);
        glow.put(0,tmp,tmp,scale*3.8,electric,strength*.75);
      }
    }
    const isSand=kind==='sand',isIce=kind==='ice';
    const n=isSand?53:isIce?37:22;
    for(let i=0;i<n;i++){
      const k=seed+i*13, a=random(k)*PI*2;
      const u=t*(.89+.56*random(k+3));
      if(u>=1)continue;
      const length=u*(2.4+random(k+1)*4.73);
      if(cockpit){
        const x=(i%2?1:-1)*aspect;
        origin.set(x*(.63+.35*random(k+2)),random(k+4)*1.8-.9,0);
        tmp.set(x*length*.073,scale*length*sin(a),0);
      }else {
        if(isSand||isIce)origin.copy(sites[i%5]);
        tmp.set(length*cos(a),length*(.18+sin(a)*.834),length*(isSand?1.83:.75));
      }
      prev.copy(tmp).multiplyScalar(.64).add(origin);
      next.copy(tmp).add(origin);
      const opacity=1-u;
      if(isSand&&i%3===0)debris.put(4,next,next,scale*(.44+1.23*u),[.86,.45,.188],.59*opacity,u,a,k*.13);
      else if(isIce&&i%3!==0)debris.put(5,next,next,scale*(.16+.53*random(k+5)),ice,opacity,u,a+u*8);
      else glow.put(1,prev,next,scale*(.059+random(k+6)*.104),color,opacity);
    }
  }

  function draw(g,lens){
    const p=g.player,loss=clamp(1-p.hull/p.maxHull),cockpit=lens===2;
    root.visible=p.hull>0 && (bursts.length>0||(!cockpit && loss>0));
    if(!root.visible){
      if(skin)skin.mesh.visible=false;
      return;
    }
    if(!attach(g)){root.visible=false;return;}
    skin.mesh.visible=!cockpit && loss>0;
    if(!cockpit){
      skin.mesh.position.set(p.x,p.y,0);
      skin.mesh.quaternion.copy(world.orientation());
      skin.uniforms.loss.value=loss;skin.uniforms.clock.value=clock;
      for(let i=0;i<sites.length;i++){
        sites[i].copy(skin.points[i]).applyQuaternion(skin.mesh.quaternion).add(skin.mesh.position);
      }
      damageFx(loss);
    }
    const aspect=world.camera.aspect;
    for(const burst of bursts)impactFx(burst,cockpit,aspect,loss);
    glow.flush(cockpit,aspect);
    debris.flush(cockpit,aspect);
  }
  reset();
  return {draw,tick,trigger,reset};
}
