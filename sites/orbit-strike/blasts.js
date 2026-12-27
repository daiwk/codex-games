import * as T from 'three';

// Colour ramps in the effects shaders are authored directly for the final
// display, like the other cockpit glows. Smoke uses ordinary alpha compositing
// so the dark ejecta can be seen even against a sunlit planet.
const ember = [1,.42,.09];
const palette = {
  pulse:[.19,.82,1], rapid:[.54,.46,1], scatter:[1,.24,.046], rail:[1,.66,.12],
  arc:[.08,1,.64], plasma:[.79,.21,1], beam:[.22,1,1], storm:[.51,.76,1],
  missile:[1,.54,.08], swarm:[1,.63,.14], barrage:[1,.44,.08],
  twin:[.29,.88,1],viper:[.62,.4,1],torpedo:[1,.23,.04],sabre:[1,.74,.24],
  volt:[.19,1,.74],warp:[.82,.26,1],cluster:[.65,1,.28],helix:[1,.79,.27],
  razor:[1,.1,.27],inferno:[1,.36,.05],orbital:[1,.72,.19],emp:[.16,1,.79],
  vortex:[.68,.25,1],cross:[1,.1,.28]
};
const tau = Math.PI*2;
const {sin,cos,min,max,sqrt} = Math;

// Tile seamless octaves on the CPU once. The fragment program can then advect
// the hot gas through a changing flow field with just three filtered samples.
function turbulence() {
  const n=256, data=new Uint8Array(n*n*4);
  const field=new Float32Array(n*n), grid=new Float32Array(n*n);
  let seed=7709;
  for (let channel=0;channel<3;channel++) {
    field.fill(0);
    for (let cells=8, amp=.53; cells<=n; cells*=2, amp*=.56) {
      for (let i=0;i<cells*cells;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        grid[i]=seed/4294967296-.5;
      }
      for (let y=0;y<n;y++) {
        const b=y*cells/n, row=Math.floor(b), next=(row+1)%cells;
        const t=b-row, v=t*t*(3-2*t);
        for (let x=0;x<n;x++) {
          const a=x*cells/n, col=Math.floor(a), right=(col+1)%cells;
          const s=a-col, u=s*s*(3-2*s);
          const top=grid[row*cells+col]*(1-u)+grid[row*cells+right]*u;
          const bottom=grid[next*cells+col]*(1-u)+grid[next*cells+right]*u;
          field[y*n+x]+=amp*(top+(bottom-top)*v);
        }
      }
    }
    for (let i=0;i<n*n;i++) data[4*i+channel]=max(0,min(255,128+field[i]*296));
  }
  const tex=new T.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}

const attributes = `
  attribute vec3 centerXYZ;
  attribute vec4 extentCS;
  attribute vec4 params;
  attribute vec3 tint;
  varying vec4 vParams;
  varying vec3 vTint;
  varying vec2 xy;
`;

const billboard = attributes + `
  void main() {
    vParams=params;
    vTint=tint;
    xy=position.xy;
    vec4 mv=modelViewMatrix*vec4(centerXYZ,1.);
    vec2 d=xy*extentCS.xy;
    mv.xy+=mat2(extentCS.z,extentCS.w,-extentCS.w,extentCS.z)*d;
    gl_Position=projectionMatrix*mv;
  }
`;

const varyings = `
  varying vec4 vParams;
  varying vec3 vTint;
  varying vec2 xy;
`;

const fire = varyings + `
  uniform sampler2D gas;
  void main(){
    float r2=dot(xy,xy);
    if(r2>1.) discard;
    float age=vParams.y;
    vec2 p=xy*(.27-.057*age)+vec2(vParams.x,.613*vParams.x);
    vec3 flow=texture2D(gas,p*.73+vec2(.083,-.15)*age).rgb;
    vec2 swirl=p+(.094+.057*age)*(flow.gb-.5);
    vec3 foam=texture2D(gas,swirl-vec2(.064,.12)*age).rgb;
    vec3 fine=texture2D(gas,swirl*2.31+vec2(.1,.078)*age).rgb;
    float f=flow.r*.25+foam.g*.5+fine.b*.25;
    float mass=.73-r2+1.58*(f-.5);
    float alpha=smoothstep(-.15,.24,mass)*(1.-smoothstep(.64,1.,r2));
    // The outer edge cools first. Bright filaments survive as the expanding
    // gas cools through yellow, orange, oxide red, then charcoal.
    float temp=vParams.z+.46*mass+.87*(foam.r-.5)+.51*(fine.g-.5)-1.12*age;
    vec3 rgb=mix(vec3(.038,.044,.06),vec3(.29,.294,.32),f*.9+.13*xy.y);
    rgb=mix(rgb,vec3(.57,.115,.025),smoothstep(-.03,.24,temp));
    rgb=mix(rgb,vec3(1.,.35,.026),smoothstep(.19,.5,temp));
    rgb=mix(rgb,vec3(1.,.77,.24),smoothstep(.44,.77,temp));
    rgb=mix(rgb,vec3(1.,.982,.869),smoothstep(.68,.97,temp));
    gl_FragColor=vec4(rgb,alpha*vParams.w);
  }
`;

const glare = varyings + `
  void main(){
    float r=length(xy);
    if (r>1.) discard;
    float opacity;
    vec3 rgb=vTint;
    if(vParams.z<.5) {
      // A bloom halo with a narrow white core.
      float q=1.-r;
      opacity=q*q*q;
      rgb=mix(rgb,vec3(1.),.83*q*q*q);
    } else {
      // The first pressure front is a fine bright line, with a broader,
      // fainter echo. The shorter shield ripple has a broken outer shell.
      float phase=atan(xy.y,xy.x)*9.+vParams.x;
      float shield=step(1.5,vParams.z);
      float crest=.89+.012*shield*sin(phase*2.+9.*vParams.y);
      float width=max(fwidth(r),.009+.009*shield);
      float edge=1.-smoothstep(.003,width*1.75,abs(r-crest));
      float echo=1.-smoothstep(.004,width*2.,abs(r-crest+.088));
      float shell=smoothstep(.56,.89,r)*(1.-smoothstep(crest,.99,r));
      float breakup=mix(1.,.65+.35*cos(phase),shield);
      opacity=(edge+.21*echo+.31*shell)*breakup;
      rgb=mix(rgb,vec3(1.,.97,.9),.59*edge);
    }
    gl_FragColor=vec4(rgb,opacity*vParams.w);
  }
`;

const streak = varyings + `
  void main(){
    float d=abs(xy.y);
    float head=smoothstep(-.75,.9,xy.x);
    float core=1.-smoothstep(.02,.19+.31*head,d);
    float energy=(1.-d)*(1.-d)*.39+core*.79;
    float tail=(.5+.5*xy.x)*(1.-smoothstep(.7,1.,xy.x));
    gl_FragColor=vec4(mix(vTint,vec3(1.,.94,.67),head*core),tail*energy*vParams.w);
  }
`;

// Each panel has its own orientation, angular velocity and cooling time.
// The forward-facing metal picks up a cool rim as its torn edges go dark.
const tumble = attributes + `
  varying float shade;
  void main(){
    vTint=tint;
    vParams=params;
    xy=position.xy;
    vec3 p=position;
    p.x+=p.y*.36;
    p.y*=.8+.29*p.x;
    p*=vec3(extentCS.xy,extentCS.y*.27);
    float angle=params.x*33.+params.y*17.;
    float a=cos(angle), b=sin(angle), c=extentCS.z, s=extentCS.w;
    mat3 spin=mat3(c,s,0.,-s,c,0.,0.,0.,1.)*mat3(a,0.,b,0.,1.,0.,-b,0.,a);
    shade=max(0.,dot(spin*normal,vec3(-.54,.72,.43)));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(centerXYZ+spin*p,1.);
  }
`;
const steel = varyings + `
  varying float shade;
  void main(){
    float edge=smoothstep(.68,.94,max(abs(xy.x),abs(xy.y)));
    vec3 albedo=vec3(.054,.071,.088)+vec3(.51,.57,.67)*shade;
    float heat=clamp(vParams.z-vParams.y*1.54+.44*edge,0.,1.);
    vec3 rgb=mix(albedo,vec3(1.,.156+.47*heat,.03),heat);
    gl_FragColor=vec4(rgb,vParams.w);
  }
`;

// The same four instanced draws serve all active bursts. Only the used prefix
// of each instance buffer is rendered, with no per-shot meshes or materials.
function batch(root,capacity,order,fragmentShader,map=null,metal=false) {
  const g=new T.InstancedBufferGeometry();
  const template=metal ? new T.BoxGeometry(2,2,2) : new T.PlaneGeometry(2,2);
  g.setIndex(template.index);
  g.setAttribute('position',template.attributes.position);
  if(metal)g.setAttribute('normal',template.attributes.normal);
  function attribute(key,size) {
    const a=new T.InstancedBufferAttribute(new Float32Array(size*capacity),size);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(key,a);
    return a;
  }
  const pos=attribute('centerXYZ',3), scale=attribute('extentCS',4);
  const p=attribute('params',4), rgb=attribute('tint',3);
  const m=new T.Mesh(g,new T.ShaderMaterial({
    vertexShader:metal ? tumble : billboard,fragmentShader,
    uniforms:map?{gas:{value:map}}:{},
    transparent:true,depthWrite:false,toneMapped:false,
    blending:map||metal ? T.NormalBlending : T.AdditiveBlending
  }));
  m.renderOrder=order;
  m.frustumCulled=false;
  m.visible=false;
  root.add(m);
  let count=0;
  return {
    push(x,y,z,w,h,c,s,seed,t,k,alpha,tint=ember) {
      if(count>=capacity || alpha<=.002) return;
      pos.setXYZ(count,x,y,z);
      scale.setXYZW(count,w,h,c,s);
      p.setXYZW(count,seed,t,k,alpha);
      rgb.setXYZ(count,tint[0],tint[1],tint[2]);
      count++;
    },
    submit(){
      m.visible=count>0;
      g.instanceCount=count;
      if(count) pos.needsUpdate=scale.needsUpdate=p.needsUpdate=rgb.needsUpdate=true;
      count=0;
    }
  };
}

export function createBlasts(root) {
  const smoke=batch(root,280,2,fire,turbulence());
  const panels=batch(root,172,3,steel,null,true);
  const shine=batch(root,224,4,glare);
  const sparks=batch(root,1152,5,streak);

  // Static random directions keep trails coherent regardless of frame rate.
  const paths=Array.from({length:512},()=>{
    const a=Math.random()*tau;
    return {c:cos(a),s:sin(a),z:Math.random()-.5,u:Math.random(),v:Math.random(),w:Math.random()};
  });
  const pool=Array.from({length:40},()=>({
    alive:false,id:0,x:0,y:0,z:0,age:0,life:1,r:1,offset:0,
    hit:false,secondary:false,strong:false,color:ember
  }));
  function spawn(id,x,y,z,r,life,color,hit,strong,delay=0) {
    let b=pool[0];
    for(let i=0;i<pool.length;i++){
      const q=pool[i];
      if(!q.alive){b=q;break;}
      // A dense beam barrage may replace the oldest tiny hit but shouldn't
      // cut off a command ship's staggered chain of secondary explosions.
      if(q.hit && (!b.hit || q.age>b.age)) b=q;
    }
    b.alive=true;
    b.hit=hit; b.strong=strong;
    b.secondary=delay>0;
    b.id=id;
    b.x=x; b.y=y; b.z=z;
    b.r=r; b.life=life; b.age=-delay;
    b.offset=Math.floor(Math.random()*paths.length);
    b.color=color;
  }

  function trigger(e) {
    if(e.type==='detonate'){
      const heavy=e.kind==='torpedo'||e.kind==='barrage';
      const r=heavy?(e.special?5.6:8.5):e.special?2.42:4.4;
      spawn(e.id,e.x,e.y,e.z,r,heavy?.85:.59,palette[e.kind]||ember,!heavy,true);
      return;
    }
    if(e.type==='hit'){
      const strong=e.value>=45 || e.weapon==='rail' || e.weapon==='missile';
      // Twin lasers and the pellets of a shotgun arrive as a single impact.
      for (let i=0;i<pool.length;i++){
        const q=pool[i];
        if(q.alive && q.hit && q.id===e.id && q.age<.053 && (!strong || q.strong)) return;
      }
      const hull=e.r || 4;
      const x=e.x+hull*(Math.random()-.5)*1.18;
      const y=e.y+hull*(Math.random()-.5)*.51;
      const r=strong ? 3.2 : 1.45+min(1.05,e.value*.043);
      const color=palette[e.weapon] || (strong?palette.missile:palette.pulse);
      spawn(e.id,x,y,e.z+hull*.81,r,strong?.58:.36,color,true,strong);
      return;
    }
    if(e.type!=='kill' && e.type!=='lose') return;
    const boss=e.kind==='boss', heavy=e.kind==='heavy';
    const r=e.type==='lose'?3.5:boss?14:(e.r || 4.5)*1.24;
    const life=boss?1.92:heavy?1.62:1.32;
    spawn(e.id,e.x,e.y,e.z,r,life,ember,false,true);
    if (boss || heavy) {
      const count=boss?5:1;
      for(let i=0;i<count;i++) {
        const side=i%2?1:-1;
        const offset=boss?1.2-.24*i:.54;
        const delay=.115+i*.132;
        spawn(e.id,e.x+side*r*offset,e.y+r*(Math.random()-.5)*.8,
          e.z+r*.32+delay*6,r*(boss?.47:.55),life*.7,ember,false,true,delay);
      }
    }
  }

  function tick(dt) {
    for(let i=0;i<pool.length;i++) {
      const b=pool[i];
      if(b.alive && (b.age+=dt)>=b.life) b.alive=false;
    }
  }

  function drawBurst(b) {
    const t=b.age/b.life, r=b.r, rootT=sqrt(t);
    const x=b.x, y=b.y, z=b.z+b.age*(b.hit?1.6:7.1);
    const hit=b.hit, secondary=b.secondary;
    const v=paths[b.offset];

    // Dark fragments of the outer plume expand first. The central combustion
    // catches up a few frames later and stays hotter than the envelope.
    const clouds=hit?(b.strong?7:3):secondary?9:18;
    for(let i=0;i<clouds;i++) {
      const path=paths[(b.offset+i*19)&511];
      const inner=i>clouds*.55;
      const age=t-path.v*(hit?.09:.088);
      if(age<0) continue;
      const reach=sqrt(age)*r*(hit?.82:1.08);
      const d=reach*(inner?.31+.91*path.u:1.46+path.u*.88);
      const radius=r*(inner?.81: .5)*(.74+.58*path.v)*(.37+1.49*sqrt(age));
      const a=age*(path.w-.5)*1.7+path.u*tau;
      const heat=(inner?.68:.21)+.34*path.w-(hit?.19:0);
      const alpha=min(1,(1-t)*1.84)*(hit?.66:.97);
      smoke.push(x+path.c*d, y+path.s*d, z+reach*path.z,
        radius,radius*(.73+.52*path.u),cos(a),sin(a),
        path.w*17,age,heat,alpha);
    }

    // The envelope has two time scales: an abrupt optical flash and a
    // longer afterglow fed by the fire. Keep the initial flare screen-level.
    const flash=max(0,1-t*(hit?2.35:3.9));
    const halo=max(0,1-t*1.44);
    const core=r*(hit?2.16:2.85)*(.49+rootT);
    shine.push(x,y,z+r*.25,core,core,1,0,0,t,0,halo*halo*.87+flash*.8,b.color);
    const length=r*(hit?3.5:6.4)*(.65+rootT);
    shine.push(x,y,z+r*.27,length,r*.17,1,0,0,t,0,flash*1.35,b.color);
    shine.push(x,y,z+r*.31,r*.74,r*.65,1,0,0,t,0,flash*1.6,b.color);
    if(!secondary) {
      const waveT=min(1,t*(hit?1.26:1.83));
      const radius=r*(.51+sqrt(waveT)*(hit?1.58:4.16));
      const a=(v.u-.5)*(hit?1.22:.49);
      const opacity=(1-waveT)*(hit?.98:.77);
      shine.push(x,y,z,radius,radius*(hit?.79:.45+.21*v.v),cos(a),sin(a),
        v.w*tau,waveT,hit?2:1,opacity,b.color);
    }

    // Incandescent material has a spread of ejection speeds and cooling
    // times. Stretch each hot particle along the projected velocity.
    const count=hit?(b.strong?41:18):secondary?49:111;
    for(let i=0;i<count;i++) {
      const dir=paths[(b.offset+i)&511];
      const u=t/(.39+.61*dir.w);
      if(u>=1)continue;
      const speed=(.86+dir.v*3.71)*(hit?.69:1);
      const d=r*(.11+speed*(1.56*t-.56*t*t));
      const len=r*(.036+.26*dir.u*dir.u)*(1-.7*u);
      const width=.058+r*.016*(.61+dir.w);
      sparks.push(x+dir.c*d,y+dir.s*d,z+dir.z*d,
        len,width,dir.c,dir.s,dir.u,u,0,min(1.7,(1-u)*3.4),
        hit && i%3 ? b.color : ember);
    }

    if(!hit || b.strong) {
      const pieces=hit?3:secondary?7:16;
      for(let i=0;i<pieces;i++) {
        const dir=paths[(b.offset+i*11+27)&511];
        const d=r*(.13+t*(1.65+dir.u*2.31));
        const a=tau*dir.u+b.age*(dir.v-.51)*17;
        const size=r*(.041+.106*dir.w)*(hit?.57:1);
        panels.push(x+dir.c*d,y+dir.s*d,z+dir.z*d,size,size*(.18+.37*dir.v),
          cos(a),sin(a),dir.w,t,.67+.34*dir.v,min(1,(1-t)*4));
      }
    }
  }

  function draw() {
    for(let i=0;i<pool.length;i++){
      const b=pool[i];
      if(b.alive && b.age>=0) drawBurst(b);
    }
    smoke.submit(); panels.submit(); shine.submit(); sparks.submit();
  }

  function reset() {
    for(let i=0;i<pool.length;i++) pool[i].alive=false;
    draw();
  }

  return {trigger,tick,draw,reset};
}
