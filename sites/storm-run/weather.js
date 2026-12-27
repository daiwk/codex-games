import * as T from 'three';
import {track, starts, generator, smooth, clamp, mix} from './track.js';

// Alternate storm cells on either side of the road, with a calmer stretch
// before the last pair. Each drives both the visible funnel and the gusts.
export const cells = [[660,-68,208],[1540,106,265],[2850,-130,237],
  [4110,94,256],[5070,-81,193]].map(([s,x,size])=>[starts[2]+s,x,size]);
export const wind = (s,t) => cells.reduce((acc,[center,side])=>{
  const d=(center-s)/144;
  return acc+Math.sign(side)*Math.exp(-d*d)*(.72+.3*Math.sin(t*2.7)+.18*Math.sin(t*5.1)-d);
},0);
export function conditions(s) {
  const gorge=s-starts[3];
  const rain=smooth(-760,80,gorge)*(1-.38*smooth(750,1640,gorge)*(1-smooth(2340,3150,gorge)));
  return {storm:smooth(-410,-20,s-starts[2]),rain,desert:smooth(-310,0,s-starts[1])};
}
function sky(scene,tex,params) {
  const uniforms={...params, uAlpine:{value:tex.alpine},uDesert:{value:tex.desert},uCloud:{value:tex.storm}};
  const mat=new T.ShaderMaterial({
    uniforms, side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position.z=gl_Position.w;
    }`,
    fragmentShader:`
    uniform sampler2D uAlpine,uDesert,uCloud;
    uniform float uTime,uStorm,uRain,uSand,uFlash;
    varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      float h=asin(d.y);
      vec2 uv=vec2(.54+atan(d.x,-d.z)*.375, .195+h*1.03);
      vec3 alpine=texture2D(uAlpine,vec2(uv.x,.265+1.64*h)).rgb;
      vec3 desert=texture2D(uDesert,uv+vec2(-.035,.01)).rgb;
      vec3 cloud=texture2D(uCloud,uv+vec2(.027*sin(.014*uTime),.0)).rgb;
      vec3 day=mix(alpine,desert,uSand);
      float sun=pow(max(0.,dot(d,normalize(vec3(1.04,.29,-1.)))),28.);
      day+=vec3(.38,.21,.075)*sun;
      cloud=mix(cloud,cloud*vec3(.38,.72,1.)+vec3(.026,.044,.069),uRain*.86);
      cloud+=vec3(.63,.76,1.)*uFlash*(.26+cloud.r);
      vec3 rgb=mix(day,cloud,uStorm);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`});
  const dome=new T.Mesh(new T.BoxGeometry(1,1,1),mat);
  dome.frustumCulled=false;dome.renderOrder=-500;scene.add(dome);
}

// Ray march a rotating turbulent density field. The proxy plane bounds pixels
// to the storm cell, while the core and the ground skirt use different flow.
function tornado(scene,params) {
  const rand=generator(121);
  const noise=new T.DataTexture(Uint8Array.from({length:256*256},()=>rand()*256),256,256,T.RedFormat);
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true;
  const mat=new T.ShaderMaterial({
    uniforms:{...params,uNoise:{value:noise}},
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 vUv;
    void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D uNoise;
      uniform float uTime,uFlash,uStorm;
      float noise(vec3 p){
        vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy;
        return mix(texture2D(uNoise,(uv+.5)/256.).r,
          texture2D(uNoise,(uv+vec2(37.5,17.5))/256.).r,f.z);
      }
      void main(){
        float h=vUv.y;
        float t=uTime, y=h-.075;
        float x=(vUv.x-.5)*1.35+.074*sin(4.85*h-.56+.25*sin(.81*t))-.012*cos(12.*h+1.6*t);
        float skirt=exp(-max(y,0.)*19.);
        float radius=.052+.113*h+.39*pow(h,5.)+.17*skirt;
        if(abs(x)>radius*1.8+.035)discard;
        float a=-t*1.87+h*6.4;
        mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
        vec4 sum=vec4(0.);
        float jitter=texture2D(uNoise,gl_FragCoord.xy/256.).r;
        for(int i=0;i<28;i++){
          float z=(1.-(float(i)+jitter)/14.)*radius*1.5;
          vec2 p=turn*vec2(x,z);
          vec3 q=vec3(p*vec2(8.,10.),h*13.-t*1.56);
          float n=.55*noise(q)+.28*noise(q*2.4)+.17*noise(q*6.3);
          float r=length(vec2(x,z))/radius;
          float density=clamp((1.-r+(n-.48)*1.6)*2.,0.,1.)*.29;
          float sun=clamp(.48-.4*x/radius+.23*z/radius+.86*(n-.56),0.,1.);
          vec3 shade=mix(vec3(.009,.016,.021),vec3(.17,.19,.205),sun*sun);
          shade=mix(shade,vec3(.165,.097,.052)*(.3+sun),skirt);
          shade+=vec3(.31,.39,.51)*uFlash*sun;
          sum.rgb+=(1.-sum.a)*density*shade;
          sum.a+=(1.-sum.a)*density;
          if(sum.a>.986) break;
        }
        gl_FragColor=vec4(sum.rgb/max(.001,sum.a),sum.a*uStorm*smoothstep(0.,.075,h)*(1.-smoothstep(.64,1.,h)));
        #include <colorspace_fragment>
      }`});
  const cells3D=cells.map(([s,x,size])=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(size*1.35,size),mat);
    mesh.position.copy(track.point(s));mesh.position.x+=x;mesh.position.y+=size*.424;
    mesh.renderOrder=2;scene.add(mesh);
    const debris=new T.InstancedMesh(new T.BoxGeometry(1,1,.17),new T.MeshLambertMaterial({color:0x352f24}),240);
    debris.frustumCulled=false;scene.add(debris);
    return {mesh,debris,size,s};
  });
  const marker=new T.Object3D();
  return (s,time,cam)=>{
    for(const {mesh,debris,size,s:center} of cells3D){
      debris.visible=mesh.visible=center>s-170&&center<s+1140;
      if(!mesh.visible)continue;
      mesh.rotation.y=Math.atan2(cam.x-mesh.position.x,cam.z-mesh.position.z);
      for(let i=0;i<debris.count;i++) {
        const age=(i*.391+time*.116)%1,r=13+26*age+14*Math.sin(i*35.12);
        const a=i*31.+time*(1.5+Math.sin(i)*.6);
        marker.position.set(mesh.position.x+Math.sin(a)*r,track.height(center)+age*age*size*.49,
          mesh.position.z+Math.cos(a)*r);
        marker.rotation.set(a,i+time*6,a*4);marker.scale.setScalar(.28+.45*(1+Math.sin(i*23.)));
        marker.updateMatrix();debris.setMatrixAt(i,marker.matrix);
      }
      debris.instanceMatrix.needsUpdate=true;
    }
  };
}

function showers(scene) {
  const rand=generator(19268);
  const geo=new T.BufferGeometry(),drops=3300,points=new Float32Array(drops*6);
  geo.setAttribute('position',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage));
  const seeds=Array.from({length:drops*3},()=>rand());
  const lines=new T.LineSegments(geo,new T.LineBasicMaterial({
    color:0xc7e5ff,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  scene.add(lines);lines.frustumCulled=false; lines.renderOrder=8;
  return (t,cam,rain,v)=>{
    lines.visible=rain>.02;
    if(!lines.visible)return;
    lines.position.copy(cam);
    lines.material.opacity=.235*rain;
    for(let i=0;i<drops;i++) {
      const k=i*6; const x=(seeds[i*3]*35+t*6)%35-17.5;
      const y=11-(seeds[i*3+1]*18+t*27)%18;
      const z=(seeds[i*3+2]*34+t*(3+v))%34-32;
      points[k]=x;points[k+1]=y;points[k+2]=z;
      points[k+3]=x-.127;points[k+4]=y+.52;points[k+5]=z-v*.013;
    }
    geo.attributes.position.needsUpdate=true;
  };
}
function lightning(scene,params) {
  const group=new T.Group();
  scene.add(group);
  const mats=[.95,.23,.058].map(opacity=>new T.MeshBasicMaterial({
    transparent:true,color:0xc0dfff,opacity,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,fog:false
  }));
  let last,session,randTime,next,fired;
  return (s,t,storm,weather)=>{
    // Distant storms have their own irregular rhythm, independent of damage.
    if(session!==weather) {
      session=weather;randTime=generator(weather.seed^0x82ecf41);
      next=1+randTime()*5;last=fired=-Infinity;
    }
    while(t>=next){fired=next;next+=2.7+randTime()*5.9;}
    const phase=t-fired;
    const flash=storm*(Math.exp(-phase*12)+.68*Math.exp(-Math.abs(phase-.245)*24));
    params.uFlash.value=flash;
    group.visible=flash>.02;
    if(!group.visible||last===fired)return false;
    last=fired;
    const rand=generator(weather.seed+Math.floor(1000*fired));
    for(const m of group.children)m.geometry.dispose();
    group.clear();
    group.position.copy(track.point(s+405));
    group.position.x+=(rand()-.5)*235;
    function bolt(x,y,dx,h,width,branch=false){
      const path=[[x,y]];
      for(let i=0;i<38;i++){
        x+=dx/38+(rand()-.5)*h*.058;
        y-=h*(.38+1.24*rand())/38;
        path.push([x,y]);
        if(!branch&&i>=6&&rand()<.145)bolt(x,y,(rand()-.5)*92,h*.33,width*.41,true);
      }
      mats.forEach((mat,j)=>{
        const p=[],idx=[];
        path.forEach(([x,y],i)=>{
          const w=width*[1,4,13][j]*(1-i/65)*(branch?1:smooth(-1,9,i));
          p.push(x-w,y,0,x+w,y,0);
          const k=i*2;
          if(i)idx.push(k-2,k-1,k,k,k-1,k+1);
        });
        const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(idx);
        const mesh=new T.Mesh(geo,mat);mesh.renderOrder=1;group.add(mesh);
      });
    }
    bolt(0,214,(rand()-.5)*127,243,.60);
    return true;
  };
}

// The single shared effect is dormant until a warning is actually issued.
// Render the same simulation-time impact window that the drivers see.
function roadsideStorm(scene) {
  const root=new T.Group();
  root.name='Road weather';scene.add(root);
  const random=generator(82586);
  const seeds=Array.from({length:84},()=>[random(),random(),random(),random()]);
  const temp=new T.Object3D(),col=new T.Color();
  const alpha={transparent:true,depthWrite:false};
  const additive={...alpha,blending:T.AdditiveBlending,toneMapped:false};
  function texture(draw) {
    const c=document.createElement('canvas');
    c.width=c.height=256;
    const ctx=c.getContext('2d');
    ctx.translate(128,128);
    draw(ctx);
    const tex=new T.CanvasTexture(c);
    tex.colorSpace=T.SRGBColorSpace;
    return tex;
  }
  const warning=texture(ctx=>{
    ctx.lineWidth=7;
    ctx.strokeStyle='#ff4809';ctx.fillStyle='#ff390042';
    ctx.shadowColor='#ff2a00';ctx.shadowBlur=14;
    ctx.beginPath();ctx.arc(0,0,117,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#fff79a';ctx.stroke();
    ctx.setLineDash([24,8]);ctx.lineWidth=6;
    ctx.strokeStyle='#ffab3b';
    ctx.beginPath();ctx.arc(0,0,102,0,Math.PI*2);ctx.stroke();
    ctx.setLineDash([]);ctx.strokeStyle='#ff6421';ctx.lineWidth=7;
    for(let i=0;i<4;i++){
      ctx.rotate(Math.PI*.5);
      ctx.beginPath();ctx.moveTo(-15,78);ctx.lineTo(0,63);ctx.lineTo(15,78);ctx.stroke();
    }
  });
  warning.anisotropy=4;
  const target=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:warning,...alpha}));
  target.rotation.x=-Math.PI/2;target.position.y=.095;target.renderOrder=4;root.add(target);

  // Branching ribbons run from the asphalt up to the cloud deck. A single
  // draw combines the white core, blue corona, forks and ground discharges.
  const positions=[],uv=[],indices=[];
  function discharge(x,y,z,dx,dy,dz,width,steps) {
    let anchor=x;
    for(let i=0;i<=steps;i++){
      const f=i/steps;
      const k=positions.length/3, w=width*(1-.76*f);
      if(i===steps)x=anchor+dx;
      const yy=y+dy*f, zz=z+dz*f;
      positions.push(x-w,yy,zz,x+w,yy,zz);
      uv.push(0,f,1,f);
      if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
      x+=dx/steps+(random()-.5)*Math.abs(dy/steps)*1.8;
    }
  }
  discharge(0,0,0,7,75,-2,.85,96);
  for(let i=0;i<12;i++){
    const a=i*2.4;
    discharge(0,1.2+random()*3,0,2.45*Math.cos(a),-1.28-random()*3,2.45*Math.sin(a),.29,13);
  }
  for(let j=5;j<54;j+=4) {
    const k=j*6;
    discharge((positions[k]+positions[k+3])*.5,positions[k+1],positions[k+2],(random()-.5)*13,6+random()*8,0,.29,21);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(indices);
  const bolt=new T.Mesh(geom,new T.ShaderMaterial({
    ...additive,side:T.DoubleSide,
    uniforms:{intensity:{value:1},clock:{value:0}},
    vertexShader:`
      uniform float clock;
      varying vec2 vUv;
      void main() {
        vUv=uv;
        vec3 p=position;
        p.x+=min(1.,max(p.y,0.))*(.15*sin(p.y*13.+clock*5.)+.19*sin(p.y*2.-clock*7.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      uniform float intensity;
      void main(){
        float d=abs(vUv.x*2.-1.);
        vec3 tint=mix(vec3(.22,.48,1.),vec3(.96,1.,1.),1.-smoothstep(.06,.18,d));
        float alpha=(exp(-d*4.)*.51+exp(-d*d*112.))*intensity;
        gl_FragColor=vec4(tint,alpha);
        #include <colorspace_fragment>
      }`
  }));
  bolt.renderOrder=9;root.add(bolt);
  const halo=new T.Sprite(new T.SpriteMaterial({map:texture(ctx=>{
    const glow=ctx.createRadialGradient(0,0,2,0,0,126);
    [[0,'#ffffff'],[.075,'#aef4ffde'],[.28,'#529aff8c'],[1,'#112cff00']]
      .forEach(([u,c])=>glow.addColorStop(u,c));
    ctx.fillStyle=glow;ctx.fillRect(-128,-128,256,256);
  }),...additive}));
  halo.renderOrder=9;halo.position.y=.72;root.add(halo);

  // Billowed dust and broken stone, batched separately for hard edges
  // and soft silhouettes. A vortex lifts fragments on spirals. Rockfalls
  // start at the shoulder and bounce down onto the marked lane.
  const cloud=texture(ctx=>{
    for(let i=0;i<240;i++){
      const a=random()*Math.PI*2,r=random()**.74*88;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      const grad=ctx.createRadialGradient(x,y,0,x,y,8+random()*31);
      grad.addColorStop(0,'#ffffff61');grad.addColorStop(1,'#ffffff00');
      ctx.fillStyle=grad;ctx.fillRect(x-40,y-40,80,80);
    }
  });
  const dust=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:cloud,...alpha,side:T.DoubleSide}),44);
  const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(.5),new T.MeshLambertMaterial({flatShading:true}),84);
  for(const mesh of [dust,rubble]) {
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
  }
  dust.renderOrder=6;rubble.castShadow=true;
  let cell,played=false;
  return (g,p)=>{
    const h=g.weather.active;
    root.visible=!!h&&h.s>g.s-110;
    if(!root.visible)return false;
    const sign=Math.sign(h.x), t=g.time,age=h.age+(g.finale?.age||0);
    const dt=age-h.delay,progress=clamp(age/h.delay);
    const electric=h.kind==='bolt',swirl=h.kind==='vortex';
    const fade=smooth(0,.075,age)*(1-smooth(h.duration-.14,h.duration,dt));
    if(!fade){root.visible=false;return false;}
    if(h!==cell) {
      cell=h;played=false;
      root.position.copy(track.point(h.s,h.x));
      root.rotation.set(Math.atan(track.grade(h.s)),-track.heading(h.s),0,'YXZ');
      bolt.scale.x=(h.variation>.5?1:-1)*(.86+h.variation*.3);
      halo.visible=bolt.visible=electric;
      dust.visible=rubble.visible=!electric;
      if(!electric){
        const desert=h.s>=starts[1]&&h.s<starts[2];
        const light=desert?0xffb76a:h.s<starts[1]?0xdddad6:0xaaa498;
        const rock=desert?0x9f5539:0x504944;
        for(const [i,[a,b]] of seeds.entries()) {
          if(i<dust.count)dust.setColorAt(i,col.setHex(light).multiplyScalar(.25+.82*a));
          rubble.setColorAt(i,col.setHex(rock).multiplyScalar(.43+1.4*b));
        }
        rubble.instanceColor.needsUpdate=dust.instanceColor.needsUpdate=true;
      }
    }
    target.scale.set(h.radius*2.17,7+7*(1-progress),1);
    target.material.opacity=fade*(.86+.14*Math.sin(14*age));
    if(electric) {
      // The blue charge marks the point of impact. No sustained bolt before
      // the actual strike. The second discharge fades while the road clears.
      const charge=dt<0?0:Math.exp(-dt*8)+.58*Math.exp(-Math.abs(dt-.21)*19);
      const amp=fade*(.44+charge*1.54)*(.92+.08*Math.sin(t*37));
      p.uStorm.value=Math.max(p.uStorm.value,fade*progress*.65);
      p.uFlash.value=Math.max(p.uFlash.value,charge*.48);
      bolt.visible=dt>=0;
      bolt.material.uniforms.intensity.value=amp;
      bolt.material.uniforms.clock.value=t;
      halo.material.opacity=dt<0?fade*(.38+.6*progress):amp;
      halo.scale.setScalar(4+3*progress+6*charge);
      if(dt>=0&&!played&&g.mode==='race') {played=true;return true;}
      return false;
    }
    dust.material.opacity=fade*(swirl?.37:.31*smooth(-.21,.1,dt));
    for(const [i,[a,b,c,e]] of seeds.entries()) {
      if(i<dust.count) {
        const f=(a+t*(swirl?.46:.89))%1, angle=b*6.28+t*4.6;
        const r=.32+f*f*1.9+c*.74;
        const x=swirl?Math.cos(angle)*r:(b-.5)*(1.5+3*f);
        const scale=(swirl?2.45+4.7*f:1.25+1.9*f)*Math.sin(Math.PI*f)**.42;
        temp.position.set(x,swirl?f*10:f*1.8,swirl?Math.sin(angle)*r:(c-.5)*4);
        temp.scale.set(scale,scale,1);temp.rotation.set(0,0,e+t*(.3+b));temp.updateMatrix();dust.setMatrixAt(i,temp.matrix);
      }
      // One avalanche, not a continuous shower. Larger pieces come down
      // first, then smaller fragments scatter and bounce through the dust.
      const f=swirl?(b+t*.53)%1:clamp((age/h.delay-.24*b)/(1-.24*b));
      const angle=6.28*a+t*(3+2*e);
      const radius=.27+2.6*f*f+c*1.2;
      const size=(.061+c**5*(swirl?.29:1.32))*fade*(swirl?smooth(0,.09,f)*(1-smooth(.9,1,f)):smooth(0,.17,f));
      const bounce=Math.max(0,dt+.11*c);
      const x=swirl?Math.cos(angle)*radius:sign*((1-f)*(5+3*h.variation)+a*3.9-1.95-bounce*.87);
      const y=swirl?f*(4.5+e*6):size*.39+(1-f*f)*(3.7+e*6.6)+
        Math.abs(Math.sin(bounce*(7+2*a)))*Math.exp(-3.3*bounce)*(1+2*c);
      temp.position.set(x,y,swirl?Math.sin(angle)*radius:(e-.5)*5);
      temp.rotation.set(angle,b+t*4,a-t*2);temp.scale.set(size,size*.65,size*.77);
      temp.updateMatrix();rubble.setMatrixAt(i,temp.matrix);
    }
    dust.instanceMatrix.needsUpdate=rubble.instanceMatrix.needsUpdate=true;
    return false;
  };
}

export function createWeather(scene,tex,fx) {
  const p={uTime:fx.uTime,uFlash:{value:0},uRain:{value:0},uStorm:{value:0},uSand:{value:0}};
  sky(scene,tex,p);
  const local=roadsideStorm(scene), vortex=tornado(scene,p), precipitation=showers(scene), flash=lightning(scene,p);
  const sun=new T.DirectionalLight(0xffebc9,2.6);
  const skyLight=new T.HemisphereLight(0xdfeeff,0xb9a48a,1.65);
  scene.add(sun,sun.target,skyLight);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-42,right:42,bottom:-38,top:38,near:1,far:195});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.026;sun.shadow.bias=-.00017;
  sun.shadow.radius=2;
  scene.fog=new T.FogExp2(0x9ab5c5,.0021);
  const lightDir=new T.Vector3(70,54,-41);
  const warm=new T.Color(0xffebc9),cold=new T.Color(0xaecbfa);
  const alpine=new T.Color(0x548096),dust=new T.Color(0xca8461),gloom=new T.Color(0x424e55);
  return (state,cam)=>{
    const {s,time,storm,rain,desert}=state;
    fx.uTime.value=time;fx.uWet.value=rain;fx.uLight.value=storm;
    p.uStorm.value=storm;p.uSand.value=desert;p.uRain.value=rain;
    const hit=flash(s,time,storm,state.weather);
    const strike=local(state,p);
    const power=p.uFlash.value;
    scene.fog.color.copy(alpine).lerp(dust,desert).lerp(gloom,storm).multiplyScalar(1+power*.7);
    scene.fog.density=.00181+rain*.002;
    sun.target.position.copy(track.point(s+16));
    sun.position.copy(sun.target.position).add(lightDir);
    sun.color.copy(warm).lerp(cold,p.uStorm.value);
    sun.intensity=mix(2.72,.61,p.uStorm.value)+power*3.4;
    skyLight.intensity=1.63-storm*.53+power*1.6;
    skyLight.color.setHex(0xdfeeff).lerp(cold,storm);
    vortex(s,time,cam.position);
    precipitation(time,cam.position,rain,state.speed);
    return strike?'close':hit?'distant':null;
  };
}
