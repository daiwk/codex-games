import * as T from 'three';

// The strip and its post share one draw call. u runs from -1 to 1 across
// the lane, v increases along the road, from the approach to the departure.
function finish(boost,clock) {
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide});
  mat.customProgramCacheKey=()=>boost?'turbo-plate':'rubber-ramp';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.padTime=clock;
    const varying='varying vec2 pad; varying float part;\n';
    shader.vertexShader=varying+'attribute float piece;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\npad=uv;part=piece;');
    shader.fragmentShader=varying+`
      uniform float padTime;
      float maskEdge(float d,float aa){return 1.-smoothstep(-aa,aa,d);}
      float arrow(float x,float y,float aa){
        return maskEdge(max(abs(y+.223*x)-.052, (x-.795)*.44),aa);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      float x=abs(pad.x), y=pad.y;
      float aa=clamp(.6*fwidth(y),.0004,.037);
      float ax=clamp(.6*fwidth(x),.001,.07);
      vec3 base=vec3(.016,.021,.028);
      vec3 glow=vec3(0.);
      vec3 amber=vec3(1.,.59,.007), ice=vec3(.27,1.,1.);
      vec3 blue=vec3(.004,.58,1.);
      if(part<.5){
        ${boost?`
          float v=y+.223*x;
          float sweep=.65+.35*sin(6.283185*(v*1.42-padTime*1.87));
          float arrows=arrow(x,y-.272,aa)+arrow(x,y-.593,aa)+arrow(x,y-.914,aa);
          float halo=min(min(abs(v-.272),abs(v-.593)),abs(v-.914));
          float edge=maskEdge(abs(x-.91)-.039,ax);
          float notch=1.-.39*step(.83,fract(y*12.));
          float cap=maskEdge(min(y,1.-y)-.018,aa);
          float bevel=maskEdge(.956-x,ax);
          base=mix(vec3(.003,.048,.13),vec3(.032,.042,.052),bevel);
          base*=.65+.35*smoothstep(0.,.02,abs(fract(y*3.)-.5));
          glow=blue*(.114+.147*sweep+.39*exp(-10.*halo)+.37*pow(x,6.));
          glow*=1.-bevel;
          glow+=edge*notch*mix(blue,ice,sweep*.52)+cap*blue*.95;
          glow+=arrows*mix(vec3(.21,.91,1.),vec3(.83,1.,1.),sweep)*1.36;
        `:`
          float stripe=(pad.x+1.)*3.5;
          float row=fract(y*3.);
          float tile=fract(stripe);
          float lip=maskEdge(.115-min(row,1.-row),min(.09,aa*3.));
          float line=maskEdge(.018-min(tile,1.-tile),min(.049,ax*3.5));
          float rubber=smoothstep(.49,.52,mod(floor(stripe),2.));
          float raised=(1.-lip)*(.52+.48*sin(3.14159*row));
          float painted=mix(.08,1.,raised)*(1.-.75*line)*(1.-rubber);
          base=mix(vec3(.019,.023,.028),amber,painted);
          glow=amber*.24*painted;
          float marker=maskEdge(abs(row-.194)-.031,.009)*maskEdge(abs(tile-.5)-.29,.02);
          float rim=maskEdge(abs(x-.955)-.018,ax);
          glow+=vec3(1.,.78,.17)*(marker*.73+rim*.59);
          // A recessed socket with a reflective steel hex head in each panel.
          vec2 d=vec2((tile-.5)*.47,(abs(row-.5)-.165)*1.13);
          float r=length(d);
          float bolt=maskEdge(max(abs(d.y),.866*abs(d.x)+.5*abs(d.y))-.023,.003);
          base=mix(base,vec3(.007),maskEdge(r-.039,.004));
          base=mix(base,vec3(.29,.32,.35)*(.82+15.*d.y),bolt);
          glow*=smoothstep(.033,.043,r);
          glow+=vec3(.55)*bolt*step(.015,d.y);
        `}
      }else if(part<1.5){
        // Shoulder marker. Chamfered reflector with the matching road symbol.
        vec2 q=abs(pad);
        float edge=max(max(q.x,q.y),.7071*(q.x+q.y)-.27);
        float border=maskEdge(edge-.911,.014);
        float face=maskEdge(edge-.821,.014);
        ${boost?`
          float bars=maskEdge(max(abs(abs(y+.88*x-.265)-.30)-.122,x-.58),.025);
          base=vec3(.008,.043,.10);
          glow=blue*(.14*face+.96*(border-face))+bars*ice;
        `:`
          float hump=maskEdge(max(abs(y+.255-.285*(1.-smoothstep(.09,.61,x)))-.09,x-.66),.025);
          base=mix(base,amber,border*(1.-hump));
          glow=amber*.35*border*(1.-hump);
        `}
      }else if(part<2.5){
        base=vec3(.13,.15,.17);
      }
      diffuseColor.rgb=base;
      totalEmissiveRadiance+=glow;
    `);
  };
  return mat;
}

function build(track,p,side,material,spill) {
  const boost=p.kind==='boost',half=p.width*.5;
  const xyz=[],uv=[],parts=[],indices=[];
  function grid(rows,kind) {
    const w=rows[0].length;
    rows.forEach((row,j)=>row.forEach(([pt,u,v],i)=>{
      const k=xyz.length/3;
      xyz.push(pt.x,pt.y,pt.z);uv.push(u,v);parts.push(kind);
      if(i&&j)indices.push(k-w-1,k-w,k,k-w-1,k,k-1);
    }));
  }
  const steps=boost?24:36;
  const rows=[];
  for(let i=0;i<=steps;i++) {
    const v=i/steps,s=p.s+(v-.5)*p.length;
    const profile=boost?.038*Math.min(1,24*v,24*(1-v)):.125*Math.sin(3*Math.PI*v)**2;
    rows.push([-1,-.96,-.89,0,.89,.96,1].map(u=>{
      const pt=track.point(s,p.x+half*u);
      pt.y+=.014+profile*(Math.abs(u)===1?.09:1);
      return [pt,u,v];
    }));
  }
  grid(rows,0);
  // Mount the sign outside the rail. Its front faces approaching traffic.
  const origin=track.point(p.s,side*6.96),angle=track.heading(p.s);
  const post=(x,y,z,u=0,v=0)=>[new T.Vector3(origin.x+x*Math.cos(angle)-z*Math.sin(angle),
      origin.y+y,origin.z+x*Math.sin(angle)+z*Math.cos(angle)),u,v];
  grid([-.35,1.88].map(y=>Array.from({length:9},(_,i)=>
    post(.047*Math.cos(i*Math.PI/4),y,.047*Math.sin(i*Math.PI/4)))),2);
  const corners=[[-.78,-1],[.78,-1],[1,-.78],[1,.78],[.78,1],[-.78,1],[-1,.78],[-1,-.78],[-.78,-1]];
  const sign=(u,v,z)=>post(.559*u,1.764+.559*v,z,u,v);
  grid([-.026,.085].map(z=>corners.map(([u,v])=>sign(u,v,z))),3);
  const start=xyz.length/3;
  for(const [u,v] of corners.slice(0,8)) {
    const [pt]=sign(u,v,.085);
    xyz.push(pt.x,pt.y,pt.z);uv.push(u,v);parts.push(1);
  }
  for(let i=1;i<7;i++)indices.push(start,start+i,start+i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('piece',new T.Float32BufferAttribute(parts,1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const obj=new T.Mesh(geo,material);
  obj.name=p.kind+' '+p.s;
  obj.receiveShadow=true;
  if(boost) {
    const halo=new T.PlaneGeometry(p.width+1.44,p.length+1.8,4,16);
    const attr=halo.attributes.position;
    for(let i=0;i<attr.count;i++){
      const pt=track.point(p.s+attr.getY(i),p.x+attr.getX(i));
      attr.setXYZ(i,pt.x,pt.y+.012,pt.z);
    }
    obj.add(new T.Mesh(halo,spill));
  }
  return obj;
}

export function createPads(scene,track) {
  const clock={value:0};
  const materials={boost:finish(true,clock),bump:finish(false,clock)};
  const spill=new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 localUV;
      void main(){localUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 localUV;
      void main(){
        vec2 d=max(abs(localUV-.5)-vec2(.341,.43),0.)*vec2(6.4,14.);
        float light=pow(max(0.,1.-length(d)),2.);
        gl_FragColor=vec4(.006,.44,.99,.44*light);
        #include <colorspace_fragment>
      }`
  });
  const group=new T.Group(),visible=new Map();
  group.name='Road pads';scene.add(group);
  return g=>{
    group.visible=g.mode!=='menu'&&g.mode!=='help';
    if(!group.visible)return;
    clock.value=g.time||0;
    const pads=g.pads||[],front=g.s+325,back=g.s-27;
    for(const [p,obj] of visible){
      if(p.s>=back&&p.s<=front&&pads===group.userData.route)continue;
      group.remove(obj);
      obj.traverse(o=>o.geometry.dispose());
      visible.delete(p);
    }
    group.userData.route=pads;
    for(let i=0;i<pads.length;i++) {
      const p=pads[i];
      if(p.s>front)break;
      if(p.s<back||visible.has(p))continue;
      const other=pads[i+1]?.s===p.s?pads[i+1]:pads[i-1]?.s===p.s?pads[i-1]:null;
      const side=Math.sign(p.x)||-Math.sign(other?.x||-1);
      const obj=build(track,p,side,materials[p.kind],spill);
      group.add(obj);visible.set(p,obj);
    }
  };
}
