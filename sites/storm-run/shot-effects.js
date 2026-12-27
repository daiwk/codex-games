import * as T from 'three';

// Stretched camera-facing quads. A head-on tracer resolves into a circular
// flash instead of disappearing when the two projected ends coincide.
function particles(scene, count, dust = false) {
  const base = new T.PlaneGeometry(1, 1);
  const geom = new T.InstancedBufferGeometry();
  geom.index = base.index;
  geom.setAttribute('position', base.attributes.position);
  geom.setAttribute('uv', base.attributes.uv);
  const data = new T.InstancedInterleavedBuffer(new Float32Array(count * 12), 12);
  data.setUsage(T.DynamicDrawUsage);
  for (const [name,offset] of [['head',0],['tail',3],['tint',6],['style',9]]) {
    geom.setAttribute(name, new T.InterleavedBufferAttribute(data, 3, offset));
  }
  const mat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    blending:dust ? T.NormalBlending : T.AdditiveBlending,
    vertexShader:`
      attribute vec3 head, tail, tint, style;
      varying vec3 space;
      varying vec4 rgba;
      varying float core;
      void main() {
        vec3 a=(viewMatrix*vec4(tail,1.)).xyz;
        vec3 b=(viewMatrix*vec4(head,1.)).xyz;
        if(min(a.z,b.z)>-.42) { gl_Position=vec4(2.,2.,2.,1.); return; }
        if(a.z>-.42) a=mix(a,b,(a.z+.42)/(a.z-b.z));
        if(b.z>-.42) b=mix(b,a,(b.z+.42)/(b.z-a.z));
        vec2 dir=a.xy/a.z-b.xy/b.z;
        float size=length(dir);
        dir=size<.00001 ? vec2(1.,0.) : dir/size;
        float depth=-.5*(a.z+b.z);
        float r=style.x * (1.+1.9*smoothstep(10.,150.,depth));
        float span=size*depth/r;
        vec3 p=mix(a,b,uv.x);
        p.xy+=r*(dir*position.x+vec2(-dir.y,dir.x)*position.y)*2.;
        space=vec3(mix(-1.,span+1.,uv.x),position.y*2.,span);
        core=style.z;
        rgba=vec4(tint,style.y*(1.-smoothstep(140.,265.,depth))*smoothstep(.45,2.,-p.z));
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 space;
      varying vec4 rgba;
      varying float core;
      void main() {
        float end=max(0.,max(-space.x,space.x-space.z));
        float d2=end*end+space.y*space.y;
        float along=space.z<.1 ? 1. : clamp(space.x/space.z,0.,1.);
        float mask=max(0.,1.-d2);
        ${dust ? `
          float grain=sin(space.x*9.+space.y*6.)*sin(space.y*12.-space.x*8.);
          gl_FragColor=vec4(rgba.rgb,rgba.a*mask*mask*(.88+.12*grain));
        ` : `
          float line=exp(-d2*82.)*core;
          float bloom=mask*mask*exp(-d2*3.);
          float power=rgba.a*(.13+.87*along);
          vec3 hot=mix(rgba.rgb,vec3(1.,.96,.83),.72*line);
          gl_FragColor=vec4(hot,min(1.,power*(.69*bloom+line)));
        `}
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.Mesh(geom,mat);
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.renderOrder=dust ? 8 : 9;
  mesh.name=dust ? 'Road dust' : 'Tracer glow';
  scene.add(mesh);
  let n=0;
  function emit(a,b,r,color,alpha,core=1) {
    if(n>=count || alpha<=.002)return;
    const i=n++*12, out=data.array;
    a.toArray(out,i); b.toArray(out,i+3);
    out[i+6]=color[0];out[i+7]=color[1];out[i+8]=color[2];
    out[i+9]=r;out[i+10]=alpha;out[i+11]=core;
  }
  emit.flush=()=>{
    mesh.visible=n>0;
    geom.instanceCount=n;
    if(n) {
      data.clearUpdateRanges();
      data.addUpdateRange(0,n*12);
      data.needsUpdate=true;
    }
    n=0;
  };
  return emit;
}

const gold=[1,.48,.034], orange=[1,.073,.009], blue=[.012,.45,1], aqua=[.16,.95,1];
const sand=[.41,.246,.11], smoke=[.29,.245,.22], mist=[.46,.58,.69];
const random=i=>((i*16807+13451)%65521)/65521;
const clamp=x=>Math.min(1,Math.max(0,x));

export function createShotEffects(scene, track) {
  const glow=particles(scene,512), dust=particles(scene,96,true);
  const at=(s,x,y)=>{
    const p=track.point(s,x);
    p.y+=y;
    return p;
  };
  const dot=(p,r,color,opacity)=>glow(p,p,r,color,opacity,0);

  // Particle ages come from simulation timers. No wall clock, retained
  // emitters or stale trails when a paused race restarts or jumps stages.
  function vehicle(v,g,camera) {
    const {s,x}=v, mine=v.car===g.car;
    if(s-g.s < -10 || s-g.s > 258)return;
    const color=mine ? gold : orange;
    if(v.muzzle>0) {
      const f=clamp(v.muzzle/.16);
      for(const sign of [-1,1]) {
        const a=at(s+1.72,x+sign*.93,1.02);
        const b=at(s+2.25+.58*f,x+sign*1.03,1.07);
        const k=f*clamp(camera.position.distanceTo(a)/4);
        glow(b,a,.22,color,k);
        dot(a,.76,color,1.2*k);
        const l=at(s+1.84,x+sign*.46,1.06);
        const r=at(s+1.84,x+sign*1.48,1.06);
        glow(r,l,.062,color,.79*k,.57);
        for(let j=0;j<4;j++) {
          const spread=(1-f)*.85;
          const p=at(s+2.24+spread,x+sign*(.89+.19*j),1.09+spread*(.33+.5*random(j)));
          glow(p,a,.052,color,.8*k);
        }
      }
    }
    if(v.bonus>0||v.burstTime>0) {
      const strength=v.burstTime?1.48:clamp(v.bonus*3), t=g.time;
      for(const sign of [-1,1]) {
        const base=at(s-2.32,x+sign*.54,.345);
        const length=(2.36+.23*Math.sin(t*37+sign))*(.48+.52*strength);
        const tip=at(s-2.32-length,x+sign*.66,.24);
        glow(base,tip,.33,blue,strength);
        glow(base,tip,.118,aqua,.85*strength,.67);
        dot(base,.54,blue,strength);
        for(let j=0;j<6;j++) {
          const u=(t*2.75+random(j))%1;
          const p=at(s-2.27-2.92*u,x+sign*(.8+.53*u*random(j*7)),.26+.56*random(j*5));
          const tail=at(s-2.63-3.26*u,x+sign*(.87+.58*u*random(j*7)),.25+.56*random(j*5));
          glow(p,tail,.039,aqua,.68*strength*(1-u));
        }
      }
    }
    if(v.impact>0 || v.bump>0) {
      const strike=v.impact>0;
      const f=clamp(strike ? v.impact/.38 : v.bump/.5);
      const age=1-f, start=strike ? .8 : .09;
      if(strike) {
        dot(at(s-2.34,x,.78),1.46,orange,f*f);
        dot(at(s-2.36,x,.83),.67,gold,f*f);
      }
      for(let j=0;j<(strike?34:13);j++) {
        const seed=j*17+v.car*101;
        const sign=j%2?1:-1;
        const u=clamp(age*(.89+.72*random(seed+3)));
        const sx=x+sign*(strike?.63*random(seed+13):.91);
        const spread=sign*(.32+random(seed)*2.43);
        const length=.64+4.57*random(seed*3+17);
        const lift=.29+1.4*random(seed*9+7);
        const point=t=>at(s-2.36-t*length,sx+spread*t,
          Math.max(.055,start+lift*t*(2.4-2.11*t)-t*t));
        glow(point(u),point(Math.max(0,u-.105)),.033+.027*random(seed*7),
          j%4===0 ? orange : gold,1.15*(1-u));
      }
    }
    if(v.bump>0) {
      const f=clamp(v.bump/.5);
      for(let j=0;j<18;j++) {
        const u=(1-f)*(.8+.2*random(j*9));
        const p=at(s-1.76-u*(1.23+random(j)*4.2),x+(j%2?1:-1)*(.87+u*random(j*11)),.13+.76*u*random(j*3));
        dust(p,p,.29+u*(.59+.57*random(j*13)),g.rain>.4?mist:g.desert>.4?sand:smoke,.19*f);
      }
    }
  }

  return function update(g,camera) {
    if(g.mode!=='menu' && g.mode!=='help') {
      for(const shot of g.shots ?? []) {
        if(shot.s<g.s-10 || shot.s>g.s+265)continue;
        const color=shot.owner===g.car ? gold : orange;
        const a=at(shot.s,shot.x,1.02);
        const b=at(shot.s-145*.052,shot.x-shot.vx*.052,1.02);
        glow(a,b,.166,color,1.04);
        glow(a,b,.42,color,.21,0);
        dot(a,.41,color,1.19);
        glow(a,a,.137,color,1);
      }
      vehicle(g,g,camera);
      for(const opponent of g.opponents) vehicle(opponent,g,camera);
    }
    glow.flush(); dust.flush();
  };
}
