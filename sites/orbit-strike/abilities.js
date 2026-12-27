import * as T from 'three';

const {sin,cos,PI,min,max,pow}=Math, TAU=2*PI;
const V=T.Vector3;
const a=new V(),b=new V(),c=new V(),d=new V(),center=new V();
const colors={twin:0x58dfff,viper:0x9786ff,torpedo:0xff6922,sabre:0xffd771,volt:0x4affce,
  warp:0xdb66ff,cluster:0xbafa52,helix:0xffd965,razor:0xff3152,swarm:0xffad30,barrage:0xff8639};
const clamp=x=>min(1,max(0,x));
const frac=x=>x-Math.floor(x);

// Two sustained weapons have an opaque core. Composite it before the
// additive filaments so particles can appear to pass across its face.
function field(root){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{clock:{value:0},strength:{value:0},gravity:{value:0}},
    vertexShader:`varying vec2 st;
      void main(){
        st=2.*uv-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform float clock,strength,gravity;
      float hash(vec2 p){
        vec3 v=fract(vec3(p.xyx)*.1271);
        v+=dot(v,v.yzx+31.7);
        return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      float cloud(vec2 p){
        float n=0.;
        for(int i=0;i<5;i++){
          n+=noise(p)*(.51/exp2(float(i)));
          p=mat2(1.42,1.41,-1.41,1.42)*p+5.8;
        }
        return n;
      }
      void main(){
        vec2 p=st;
        float r=length(p);
        if(r>1.) discard;
        if(gravity>.5){
          // Bright inner photon ring and a tilted, differentially rotating disk.
          vec2 q=mat2(.941,-.338,.338,.941)*p;
          float disc=length(q*vec2(1.,3.25));
          float lens=abs(r-.27);
          float u=atan(q.y*3.25,q.x);
          float a=u+clock*2.8/(.33+disc)+disc*5.;
          float n=cloud(vec2(cos(a),sin(a))*2.+vec2(disc*30.,0.));
          float gas=(1.-smoothstep(.29,.98,disc))*smoothstep(.24,.34,disc)*(.42+n*n*1.7);
          float ring=exp(-lens*115.)+exp(-lens*27.)*.71;
          float halo=exp(-lens*7.)*.35;
          vec3 col=vec3(.46,.073,1.)*(halo+gas*1.35)+vec3(.47,.33,.85)*gas*n;
          col+=vec3(1.,.71,1.)*ring;
          float inside=1.-smoothstep(.235,.27,r);
          col=mix(col,vec3(.007,.003,.022),inside);
          gl_FragColor=vec4(col,min(1.,gas+inside+ring+halo)*strength);
        }else{
          vec2 normal=p/max(r,.015);
          vec2 q=normal*(r*3.8-clock*.96);
          float n=cloud(q+vec2(.4,clock*.16)+1.1*noise(p*5.+clock*.3));
          float h=1.-r*.98+(n-.5)*1.61;
          vec3 flame=mix(vec3(.14,.034,.027),vec3(.93,.116,.018),smoothstep(.03,.61,h));
          flame+=vec3(.43,.73,.094)*smoothstep(.49,.95,h);
          flame+=vec3(.26,.42,.72)*smoothstep(.85,1.25,h);
          float smoke=(1.-smoothstep(.43,.97,r-n*.3+.21))*smoothstep(.01,.33,h);
          gl_FragColor=vec4(flame,smoke*strength*.88);
        }
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.visible=false;mesh.renderOrder=2;
  root.add(mesh);return mesh;
}

export function createAbilities(root,{line,flare,electricArc}){
  const orb=field(root),pulses=[];
  const paths=Array.from({length:68},(_,j)=>[TAU*frac(.618*j),frac(sin(j*89+77)*164.2),frac(sin(j+544)*761.4)]);
  function trigger(e){
    if(e.type==='ability'||e.type==='detonate'){
      // Heat builds at the same location over several damage pulses.
      if(e.kind==='inferno' || e.kind==='vortex'){
        const old=pulses.find(p=>p.kind===e.kind);
        if(old)pulses.splice(pulses.indexOf(old),1);
      }
      pulses.push({...e,age:0,life:e.life||.46});
    }
    if(e.type==='special' && e.kind==='storm')pulses.push({...e,age:0,life:.9});
  }
  function tick(dt){
    for(let i=pulses.length-1;i>=0;i--){
      if((pulses[i].age+=dt)>=pulses[i].life)pulses.splice(i,1);
    }
  }
  // A ring in the XY plane, optionally tilted and rotated in world space.
  function ring(q,r,width,color,gain,tilt=0,angle=0,segments=48,split=0){
    const cs=cos(angle),sn=sin(angle),ct=cos(tilt),st=sin(tilt);
    for(let i=0;i<=segments;i++){
      const t=i*TAU/segments,x=cos(t)*r,y=sin(t)*r;
      b.set(q.x+x*cs-y*ct*sn,q.y+x*sn+y*ct*cs,q.z+y*st);
      if(i && (!split||i%split))line(a,b,width,color,gain);
      a.copy(b);
    }
  }
  function embers(q,r,u,color,power,n,reverse=false){
    for(let i=0;i<n;i++){
      const [theta,h,v]=paths[i],k=frac(u*1.35+h);
      const dist=(.26+.74*v)*r*(reverse?1-k:k);
      const ang=theta+(reverse?2.1*k:0);
      a.set(q.x+cos(ang)*dist,q.y+sin(ang)*dist,q.z+r*(.5-h)*.48);
      const trail=reverse?.12:.2;
      b.lerpVectors(a,q,trail);
      line(b,a,.12+v*.28,color,power*.04,power*(1-k));
    }
  }
  function showOrb(q,size,alpha,t,gravity){
    const uniforms=orb.material.uniforms;
    uniforms.clock.value=t;uniforms.strength.value=alpha;uniforms.gravity.value=gravity?1:0;
    orb.scale.setScalar(size);orb.position.copy(q);orb.visible=true;
  }
  function detonate(e,u){
    const col=colors[e.kind]||0xff9840;
    const fade=1-u,r=min(17,max(5,e.r||5)),wide=e.kind==='torpedo'||e.kind==='barrage';
    const size=r*(.28+1.14*(1-fade*fade));
    flare(center,r*.86,col,fade*1.6);
    flare(center,r*1.72,col,fade*1.2,.068);
    if(e.kind==='sabre'){
      a.copy(center);a.z+=24;
      b.copy(center);b.z-=58;
      line(a,b,1.25,col,fade*1.53,0);
      for(let i=0;i<4;i++){
        c.copy(center);c.z-=11*i+u*8;
        ring(c,2.9+u*6-i*.42,.38,col,fade,0,0,22);
      }
    }else if(e.kind==='volt'){
      for(let i=0;i<6;i++){
        const theta=i*TAU/6+u;
        c.set(center.x+size*cos(theta),center.y+size*sin(theta),center.z);
        electricArc(center,c,.42,col,fade*1.5,i+Math.floor(e.age*33));
      }
    }else if(e.kind==='razor'){
      for(const side of [-1,1]){
        ring(center,size,.8,col,fade*1.39,1.38,side*(.48+u),36);
      }
    }else if(e.kind==='warp'||e.kind==='helix'||e.kind==='viper'){
      for(const side of [-1,1])ring(center,size,.55,col,fade,side*(1.29-u),side*(u+.31),32);
    }else{
      ring(center,size,wide?.87:.44,col,fade*1.14,wide?1.21:0,0,36);
      if(wide)ring(center,size*.85,.53,0xffde76,fade*.85,.19,0,36);
    }
    embers(center,r*1.46,u,col,fade*1.6,wide?22:11);
  }
  function inferno(e,u,t){
    const heat=e.index+u,alpha=e.index===4?1-u:1;
    const r=e.r||32;
    const size=r*(.44+.28*min(1,heat)+.054*sin(heat*5));
    center.z+=3;
    showOrb(center,size,alpha,t,false);
    ring(center,r*(.2+.87*pow(u,.56)),1.2,0xff5a12,1-u,1.24,-.1);
    ring(center,r*(.15+.83*u),.46,0xffc751,1-u,.33,0);
    for(let i=0;i<42;i++){
      const [angle,dist,k]=paths[i],f=frac(dist+t*.54);
      const s=angle+f*2.17+t*.8;
      const r0=size*(.45+f*.67);
      a.set(center.x+r0*cos(s),center.y+r0*sin(s)*.79,center.z+r0*(k-.49));
      b.set(a.x+1.8*sin(s),a.y-4+2*k,a.z);
      line(b,a,.58+k*.87,0xff4706,.04,(1-f)*alpha);
      flare(a,(1-f)*3+.54,0xff6a16,(1-f)*alpha*.9);
    }
    flare(center,r*1.31,0xff6616,.86*alpha,.1);
  }
  function orbital(e,u){
    const k=1-u,drift=[-.18,.08,.27][e.index%3];
    const col=0xffad38;
    d.set(center.x+drift*154,center.y+154,center.z-36);
    line(d,center,6.3*k+1,col,k*.56,k*1.36);
    line(d,center,1.6,0xffedb2,k*1.16,k*2.6);
    for(let j=0;j<5;j++){
      const h=(j+1)*8*(1-u*.4);
      c.set(center.x+drift*h,center.y+h,center.z-36*h/154);
      ring(c,3.36+u*5,.41,col,k*1.42,1.37,-drift,26);
    }
    ring(center,7+16*u,.86,col,k,1.33);
    flare(center,16,col,k*1.9);
    flare(center,32,col,k*1.1,.049);
    embers(center,21,u,col,k*2,28);
  }
  function pulse(e,u,t){
    const col=0x38ffcf,k=1-u;
    const f=1-k*k;
    for(let i=0;i<4;i++){
      const p=clamp(f-.116*i);
      if(!p)continue;
      const r=2+74*p;
      c.set(center.x,center.y,center.z-8-152*p);
      ring(c,r,2.46,col,k*(i===0?.82:.3),.1,t,84);
      ring(c,r*.976,.77,0xa9ffe9,k*1.3,.1,t,84,4);
      if(i===0)for(let j=0;j<12;j++){
        const theta=j*TAU/12;
        a.set(c.x+r*cos(theta),c.y+r*sin(theta),c.z);
        b.set(c.x+r*cos(theta+TAU/12),c.y+r*sin(theta+TAU/12),c.z);
        electricArc(a,b,.78,0x41ffc0,k*1.08,j+Math.floor(t*11));
      }
    }
  }
  function vortex(e,u,t){
    const close=e.index===1,fade=close?1-u:clamp(u*9);
    const size=close?26*fade*fade:26*(.8+.2*fade+.05*sin(t*12));
    const col=0xbd56ff;
    center.z+=5;
    if(size>.01)showOrb(center,size,fade,t,true);
    if(close){
      ring(center,5+54*u,.93,0xeeabff,fade*1.27,1.33,.32);
      flare(center,12+26*u,col,fade*1.82);
      flare(center,66,col,fade*2.18,.046);
    }else{
      for(let j=0;j<5;j++){
        const ang=j*1.257-t*1.78;
        for(let i=0;i<=38;i++){
          const k=i/38,r=size*(.32+k*k*1.47);
          const theta=ang+4.45*pow(k,.63);
          a.set(center.x+r*cos(theta),center.y+r*sin(theta)*.7,center.z-9*k);
          if(i)line(b,a,.39+.52*k,col,fade*(1-k)*.77);
          b.copy(a);
        }
      }
      embers(center,52,u,col,1.48*fade,62,true);
    }
  }
  function slash(e,u){
    const sign=e.index%2?-1:1;
    const tilt=sign*PI/4,sn=sin(tilt),cs=cos(tilt);
    const col=0xff123d,extent=36+e.index*2;
    // A swept blade has a bright leading edge, a curved wake and a train
    // of ejected hot fragments. Alternate which diagonal crosses in front.
    for(let j=0;j<7;j++){
      const strength=(1-u)*(1-j/7);
      for(let i=0;i<=49;i++){
        const k=i/49*2-1,w=k*extent;
        const offset=(sign*3+3*u+j*.55)*(1-k*k)-sign*3;
        a.set(center.x+cs*w-sn*offset,center.y+sn*w+cs*offset,center.z+6-11*k*k);
        if(i)line(b,a,j===0?1.49:.91,j===0?0xff375a:col,strength*(1-k*k)*(j===0?2.4:.83));
        b.copy(a);
      }
    }
    flare(center,11,col,1-u);embers(center,24,u,col,1.78*(1-u),25);
  }
  function corona(g,u,t,lens){
    if(lens===2)return;
    c.set(g.player.x,g.player.y,-3);
    const gain=sin(PI*u),r=4.8+u*4.5;
    ring(c,r,.26,0xffdb6c,gain*.98,.38,0,56,5);
    for(let j=0;j<6;j++){
      const ang=TAU*j/6+u*2.41;
      a.set(c.x+r*cos(ang),c.y+r*.89*sin(ang),c.z+r*.3*sin(ang));
      flare(a,.92,0xffcc6b,gain*1.34);
      d.set(c.x+4.4*cos(ang),c.y+4*sin(ang),c.z-2);
      electricArc(a,d,.144,0xffdf6c,gain,Math.floor(t*18)+j);
    }
  }
  function draw(g,lens){
    orb.visible=false;
    for(const e of pulses){
      const u=clamp(e.age/e.life);
      center.set(e.x,e.y,e.z);
      if(e.type==='detonate')detonate(e,u);
      else if(e.kind==='inferno')inferno(e,u,g.time);
      else if(e.kind==='orbital')orbital(e,u);
      else if(e.kind==='emp')pulse(e,u,g.time);
      else if(e.kind==='vortex')vortex(e,u,g.time);
      else if(e.kind==='cross')slash(e,u);
      else if(e.kind==='storm')corona(g,u,g.time,lens);
    }
  }
  return {trigger,tick,draw,reset(){orb.visible=false;pulses.length=0;}};
}
