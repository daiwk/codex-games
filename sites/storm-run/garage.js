import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {track,clamp,generator} from './track.js';

function gradient(shadow) {
  const c=document.createElement('canvas'); c.width=c.height=128;
  const g=c.getContext('2d');
  const grad=g.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'#fff');grad.addColorStop(shadow?.56:.13,shadow?'#ffffffea':'#ffffff73');grad.addColorStop(1,'#ffffff00');
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}

// Use the active landscape for large clearcoat and glass reflections. This
// avoids prefiltering three full sky probes when the page opens.
function finish(material,sky) {
  const paint=material.name==='Paint';
  const glass=material.name==='Glass';
  if(paint)material.metalness=.25;
  if(!(paint||glass||material.metalness>.33))return;
  const coat=paint?.32:glass?.44:.12;
  material.customProgramCacheKey=()=> 'coat';
  material.onBeforeCompile=shader=>{
    shader.uniforms.cloudProbe=sky;
    shader.uniforms.coatWeight={value:coat};
    shader.fragmentShader='uniform sampler2D cloudProbe; uniform float coatWeight;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      vec3 v=reflect(-viewDir,normal);
      vec3 r=inverseTransformDirection(v,viewMatrix);
      vec2 suv=vec2(.52+atan(r.x,-r.z)*.325, .235+asin(r.y)*.58);
      vec3 reflection=texture2D(cloudProbe,clamp(suv,vec2(-1.,.012),vec2(2.,.987))).rgb;
      float f=pow(1.-abs(dot(viewDir,normal)),3.);
      float horizon=smoothstep(-.08,.04,r.y);
      float rim=smoothstep(.0,.09,r.y)*(1.-smoothstep(.09,.31,r.y));
      vec3 light = reflection*(.45+f*1.85)+vec3(.32,.34,.4)*rim;
      outgoingLight+=coatWeight*light*horizon+diffuseColor.rgb*coatWeight*.61;
      #include <opaque_fragment>
    `);
  };
}

function vehicle(scene,root,shadow,glow,sky) {
  const jets=[],wheels=[],brakes=new Set(),body=new T.Group(),frame=new T.Group(),lights=[];
  root.traverse(n=>{
    if(n.name.startsWith('Wheel_'))wheels.push(n);
    if(!n.isMesh)return;
    n.castShadow=n.receiveShadow=true;
    if(n.material.name==='Brake') {n.material=n.material.clone();brakes.add(n.material);}
    finish(n.material,sky);
  });
  for(const sign of [-1,1]){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xff240a,transparent:true,
      depthWrite:false,depthTest:true,blending:T.AdditiveBlending}));
    sprite.position.set(sign*.76,.74,2.28);
    sprite.scale.set(1.25,.68,1);body.add(sprite);lights.push(sprite);
    // Twin overrun flares sit in the recessed titanium exhaust tips.
    for(let j=0;j<3;j++) {
      const jet=new T.Sprite(new T.SpriteMaterial({map:glow,color:[0xccefff,0x3797ff,0x5553ff][j],
        depthWrite:false,blending:T.AdditiveBlending}));
      jet.position.set(sign*.535,.339,2.34+j*.14);
      jet.scale.setScalar([.33,.64,.43][j]);
      jets.push(jet);body.add(jet);
    }
  }
  frame.add(body);body.add(root);scene.add(frame);
  const shade=new T.Mesh(new T.PlaneGeometry(3.4,6.2),
    new T.MeshBasicMaterial({map:shadow,color:0x04060a,transparent:true,opacity:.89,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.y=.048;
  frame.add(shade);
  return (data,visible=true,storm=0)=>{
    frame.visible=visible;
    if(!visible)return;
    const {s,x,steer=0,side=0,skid=0,brake=false,boost=false,speed}=data;
    const drift=(.011+skid*.013)*side+steer*skid*.091;
    frame.position.copy(track.point(s,x));
    frame.rotation.set(track.grade(s),-track.heading(s),0,'YXZ');
    const roll=.03*steer*clamp(speed*.06);
    body.rotation.set((brake?-.012:boost?.009:0)*clamp(speed*.2),-drift,roll,'YXZ');
    frame.position.y+=.009+.007*clamp(speed*.018)*Math.sin(s*1.67);
    if(data.bump>0){
      frame.position.y+=.17*data.bump*Math.abs(Math.sin(data.bump*18));
      body.rotation.x+=.09*data.bump*Math.cos(data.bump*18);
    }
    wheels.forEach(n=>{
      n.rotation.set(-s/.35,n.position.z<0?-steer*.23:0,0,'YXZ');
    });
    for(const [i,jet] of jets.entries()) {
      jet.visible=boost;
      if(boost) {
        const pulse=.74+.24*Math.sin(s*1.26+i*.25);
        jet.material.opacity=pulse*[1,.73,.52][i%3];
        jet.position.z=2.34+(i%3)*.2*pulse;
      }
    }
    for(const m of brakes)m.emissiveIntensity=brake?3.5:.78;
    for(const l of lights)l.material.opacity=brake?.91:.14+storm*.43;
  };
}
function spray(scene,texture) {
  const rand=generator(423);
  const p=new Float32Array(210*3),geo=new T.BufferGeometry();
  const seeds=Array.from({length:p.length},()=>rand());
  geo.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
  const spray=new T.Points(geo,new T.PointsMaterial({map:texture,color:0xc6d9ec,
    size:1.95,transparent:true,depthWrite:false,opacity:.09}));
  scene.add(spray);spray.frustumCulled=false;spray.renderOrder=7;
  return g=>{
    const strength=clamp(g.rain*.72+g.skid*.51+(Math.abs(g.x)>4?.8:0))*clamp(g.speed/29);
    spray.visible=g.mode!=='menu'&&strength>.005;
    if(!spray.visible)return;
    spray.material.color.setHex(g.rain>.4?0xc6d9ec:0xceab87);
    spray.material.opacity=.115*strength;
    for(let i=0;i<210;i++){
      const j=i*3,age=(g.time*1.9+seeds[j])%1;
      const x=g.x+(i%2?1:-1)*((.88)+age*(seeds[j+1]-.34)*2.7);
      const pt=track.point(g.s-(1.93)-age*(g.speed*.37+2),x);
      p[j]=pt.x;p[j+1]=pt.y+age*seeds[j+2]*1.62;p[j+2]=pt.z;
    }
    geo.attributes.position.needsUpdate=true;
  };
}

export async function garage(scene,maps) {
  const loader=new GLTFLoader(),shadow=gradient(true),glow=gradient(false);
  const sky={value:null};
  const cars=await Promise.all(['car','r','rs','x'].map(async n=>{
    const {scene:root}=await loader.loadAsync('./assets/'+n+'.glb');
    return vehicle(scene,root,shadow,glow,sky);
  }));
  const tex=await maps,particles=spray(scene,glow);
  const under=new T.Mesh(new T.PlaneGeometry(5.25,7.4),new T.MeshBasicMaterial({
    map:glow,depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide
  }));
  under.renderOrder=3;scene.add(under);
  return (state,hood)=>{
    under.visible=!!(state.neon||state.burstTime)&&!hood;
    if(under.visible){
      under.position.copy(track.point(state.s,state.x));
      under.position.y+=.078;
      under.rotation.set(track.grade(state.s)-Math.PI/2,-track.heading(state.s),0,'YXZ');
      under.material.color.setHex(state.burstTime ? 0x28edff : [0,0x00cfff,0xff8415,0xae39ff][state.neon]);
      under.material.opacity=state.burstTime?1.55:1.2;
    }
    sky.value=state.storm>.5?tex.storm:state.desert>.5?tex.desert:tex.alpine;
    cars[state.car](state,!hood,state.storm);
    for(const o of state.opponents) {
      cars[o.car](o,!['menu','help'].includes(state.mode)&&o.s-state.s>(state.heat||state.lookBack?-110:-10)&&o.s-state.s<340,state.storm);
    }
    particles(state);
  };
}
