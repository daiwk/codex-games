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
          float line=exp(-d2*66.)*abs(core);
          float bloom=mask*mask*exp(-d2*3.);
          float power=rgba.a*(core<0. ? 1. : .13+.87*along);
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

// Primary and secondary light in linear RGB, in garage order.
const palette=[
  [orange,gold], [[.005,.16,1],aqua], [[1,.88,.8],[1,.006,.021]],
  [[1,.72,.004],[1,.94,.46]], [[.004,1,.18],[.54,1,.11]],
  [[1,.009,.001],[1,.19,.008]], [[.42,.026,1],[1,.22,.94]],
  [[0,.94,1],[.006,.28,1]], [[.48,1,.004],[.79,1,.31]],
  [[1,.012,.38],[1,.36,.81]]
];
const tau=Math.PI*2;

export function createShotEffects(scene, track) {
  const glow=particles(scene,1280), dust=particles(scene,288,true);
  const at=(s,x,y)=>{
    const p=track.point(s,x);
    p.y+=y;
    return p;
  };
  const dot=(p,r,color,opacity)=>glow(p,p,r,color,opacity,0);

  // Negative core strength keeps adjoining segments equally bright. This
  // lets rings, broken arcs and petals share a batch with tapered sparks.
  function flash(id,s,x,y,r,k,phase) {
    const [color,accent]=palette[id], center=at(s,x,y);
    const local=(u,v,d=0)=>at(s+d*r,x+u*r,y+v*r);
    const polar=(a,h)=>local(Math.cos(a)*h,Math.sin(a)*h);
    dot(center,r*1.65,color,k);
    dot(center,r*.67,accent,k);
    if(k<.09)return;
    if(id===6||id===9||id===8){
      const count=id===6?20:id===9?10:4;
      const point=j=>polar(tau*j/count+phase,id===9&&j%2?.45:1);
      let prev=point(0);
      for(let j=1;j<=count;j++){
        const next=point(j);
        glow(next,prev,r*.17,color,k*.76,-.64);
        prev=next;
      }
      return;
    }
    if(id===1||id===2||id===7){
      for(const side of [-1,1]){
        const a=local(-1,side*.32), b=local(1,side*.32);
        if(id===1)glow(b,a,r*.24,color,k,-.85);
        else {
          const tip=local(0,side*(id===2?1:.84),.42);
          glow(tip,a,r*.19,color,k);
          glow(tip,b,r*.19,accent,k);
        }
      }
      return;
    }
    for(let j=0;j<7;j++){
      const angle=j*tau/7+phase;
      const tip=polar(angle,.65+.61*random(j*13));
      if(id===3||id===4){
        const mid=polar(angle+(id===3?.46:.85),.58);
        glow(mid,center,r*.15,color,k);
        glow(tip,mid,r*.12,accent,k*.78);
      }else if(id===5)dot(tip,r*.62,color,k*.94);
      else glow(tip,center,r*.15,j%2?color:accent,k);
    }
  }

  // Only the luminous wake moves off axis. Its head coincides with the
  // simulated projectile, and its tail can't reach behind the firing car.
  function tracer(shot,g) {
    const {owner:id,s,x,vx}=shot;
    const [color,accent]=palette[id];
    const mine=id===g.car;
    const k=mine?1:.72;
    const age=1.48-shot.life;
    const length=Math.min(11,Math.max(0,age*(g.mode==='preview'?145:65)));
    const pt=(t,u=0,v=0)=>at(s-length*t,x-vx*length*t/145+u,1.06+v);
    const head=pt(0);
    dust(head,head,.59,color,.52*k);
    dot(head,.76,color,k);
    glow(head,head,.21,accent,k);
    if(s-g.s>85||(!mine&&Math.abs(s-g.s)>47)){
      glow(head,pt(1),.27,color,k);
      return;
    }
    if(length<.01)return;
    switch(id){
      case 0: // Incandescent round shedding a spray of sparks.
        glow(head,pt(1),.31,color,k);
        glow(head,pt(.78),.105,accent,k);
        for(let j=0;j<10;j++){
          const t=(random(j)+age*6)%1, a=j*4.3;
          const p=u=>pt(u,.51*u*Math.cos(a),.36*u*Math.sin(a));
          glow(p(t),p(t+.1),.07,color,(1-t)*k);
        }
        break;
      case 1: // Parallel rails with a short cross-pulse.
        for(const side of [-1,1]){
          const edge=pt(.08,side*.39);
          glow(head,edge,.18,accent,k,-1);
          glow(edge,pt(1,side*.39),.25,color,k);
        }
        glow(pt(.37,.4),pt(.37,-.4),.12,accent,k,-1);
        break;
      case 2: // Three swept-back silver and red vanes.
        for(let j=0;j<3;j++)for(const sign of [-1,1]){
          const t=.31*j;
          const edge=pt(t+.25,sign*(.78-.12*j),.15);
          glow(pt(t),edge,.145,color,k*(1-.19*j),-.87);
          glow(edge,pt(t+.08),.19,accent,k);
        }
        break;
      case 3: { // Forked electric arc.
        let prev=head;
        const seed=Math.floor(age*31);
        for(let j=1;j<=12;j++){
          const p=pt(j/12,random(j*31+seed)-.5,.79*(random(j*17+seed)-.5));
          glow(prev,p,.155,color,k*(1-j/15),-.79);
          if(j%3===0)glow(p,pt(j/12+.13,j%2?.82:-.82,.38),.086,accent,k*.8);
          prev=p;
        }
        break;
      }
      case 4: // Two helical strands.
      case 7: // A horizontal wave with a pale crest.
        for(const side of [-1,1]){
          let prev=head;
          for(let j=1;j<=18;j++){
            const t=j/18,a=t*tau*1.6-age*17;
            const p=id===4?pt(t,side*.43*Math.cos(a),side*.43*Math.sin(a)):
              pt(t,.72*Math.sin(a),.16*side+Math.cos(a)*.1);
            glow(prev,p,.138,side>0?color:accent,k*(1-t*.83),-.81);
            prev=p;
          }
        }
        break;
      case 5: // Smoking embers and a hot molten core.
        for(let j=0;j<15;j++){
          const t=(j/15+age*3)%1;
          const p=pt(t,t*(random(j*7)-.5),t*t*.71);
          dust(p,p,.59+t*.45,j%3?color:smoke,.5*k*(1-t));
          dot(p,.23+.43*(1-t),j%4?color:accent,.68*k*(1-t));
        }
        glow(head,pt(.42),.43,accent,k);
        break;
      case 6: // Expanding rings.
      case 8: // A fan of lime crystal shards.
      case 9: // A spinning star and a trail of rose sparks.
        glow(head,pt(1),.19,color,k);
        for(let j=0;j<3;j++){
          const t=.13+j*.31;
          const u=id===8?(j-1)*.53:id===9?.27*Math.sin(j*3+age*15):0;
          flash(id,s-length*t,x-vx*length*t/145+u,1.06,
            id===6?.29+t*.7:id===8?.23:.54-t*.34,k*(1-.48*t),age*8+j);
          if(id===8)glow(pt(t,u),pt(t+.22,u),.13,accent,k);
        }
        break;
    }
  }

  // Particle ages come from simulation timers. No wall clock, retained
  // emitters or stale trails when a paused race restarts or jumps stages.
  function vehicle(v,g,camera) {
    const {s,x}=v, mine=v.car===g.car;
    if(s-g.s < -10 || s-g.s > 258)return;
    if(v.muzzle>0) {
      const f=clamp(v.muzzle/.16);
      for(const sign of [-1,1]) {
        const a=at(s+1.72,x+sign*1.01,1.08);
        const b=at(s+2.25+.91*f,x+sign*.79,1.08);
        const k=Math.sqrt(f)*clamp(camera.position.distanceTo(a)/4)*(mine?1:.63);
        glow(b,a,.26,palette[v.car][0],k);
        flash(v.car,s+1.72,x+sign*1.01,1.08,.43+.31*(1-f),k,sign*2*(1-f));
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
      const id=v.impactOwner??0;
      if(strike)flash(id,s-2.42,x,.82,.62+age*1.47,f*f,age*2.4);
      for(let j=0;j<(strike?24:13);j++) {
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
          strike?palette[id][j%2]:gold,1.15*(1-u));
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
        tracer(shot,g);
      }
      vehicle(g,g,camera);
      for(const opponent of g.opponents) vehicle(opponent,g,camera);
    }
    glow.flush(); dust.flush();
  };
}
