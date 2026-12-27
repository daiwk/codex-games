import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {track,clamp,generator} from './track.js';
import {roadModel,scuffs,crumple,tumble,tyreMarks,aftermath} from './bodywork.js';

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
function finish(material,sky,wear,scratches) {
  const paint=material.name==='Paint';
  const glass=material.name==='Glass';
  if(paint)material.metalness=.25;
  const reflects=paint||glass||material.metalness>.33;
  const coat=paint?.32:glass?.44:.12;
  material.customProgramCacheKey=()=> 'coat-'+Number(!!wear)+'-'+Number(reflects);
  material.onBeforeCompile=shader=>{
    if(wear)crumple(shader,wear,scratches);
    if(!reflects)return;
    shader.uniforms.cloudProbe=sky;
    shader.uniforms.coatWeight={value:coat};
    shader.fragmentShader='uniform sampler2D cloudProbe; uniform float coatWeight;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      vec3 v=reflect(-viewDir,normal);
      vec3 r=inverseTransformDirection(v,viewMatrix);
      vec2 suv=vec2(.52+atan(r.x,-r.z)*.325, .235+asin(r.y)*.58);
      vec3 reflection=texture2D(cloudProbe,clamp(suv,vec2(-1.,.012),vec2(2.,.987))).rgb;
      float f=pow(max(0.,1.-abs(dot(viewDir,normal))),3.);
      float horizon=smoothstep(-.08,.04,r.y);
      float rim=smoothstep(.0,.09,r.y)*(1.-smoothstep(.09,.31,r.y));
      vec3 light = reflection*(.45+f*1.85)+vec3(.32,.34,.4)*rim;
      outgoingLight+=coatWeight*light*horizon+diffuseColor.rgb*coatWeight*.61;
      #include <opaque_fragment>
    `);
  };
}

const liveries=[
  {model:0},{model:1},{model:2},{model:3},
  {model:1,Paint:0x00bd82,Accent:0x096641,Porcelain:0xeaff99},
  {model:2,Paint:0xbb153a,Flame:0xffbb35,Black:0x250c1b},
  {model:3,Paint:0x8c38ef,Gold:0xddd9ff},
  {model:1,Paint:0x00c6f2,Accent:0xff480c,Porcelain:0x14223f},
  {model:2,Paint:0x30353d,Flame:0xc4ff27,Gold:0x96f642},
  {model:3,Paint:0xf65292,Gold:0xffffff}
];

function vehicle(scene,root,livery,shadow,glow,sky,scratches) {
  const jets=[],wheels=[],brakes=new Set(),body=new T.Group(),frame=new T.Group(),lights=[];
  const wear={value:0},materials=new Map();
  root.traverse(n=>{
    if(n.name.startsWith('Wheel_'))wheels.push(n);
    if(!n.isMesh)return;
    n.castShadow=n.receiveShadow=true;
    const wheel=wheels.includes(n.parent),name=n.material.name,key=name+(wheel?'_axle':'');
    if(!materials.has(key)){
      const mat=n.material.clone();
      if(livery[name]!==undefined){
        mat.color.setHex(livery[name]);
        if(name==='Paint')mat.emissive.copy(mat.color).multiplyScalar(.115);
      }
      if(name==='Brake')brakes.add(mat);
      finish(mat,sky,wheel?null:wear,scratches);
      materials.set(key,mat);
    }
    n.material=materials.get(key);
  });
  const distant=roadModel(root);
  body.add(distant);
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
  return (data,visible=true,storm=0,distance=0)=>{
    frame.visible=visible;
    if(!visible)return;
    const {s,x,steer=0,side=0,skid=0,brake=false,boost=false,speed}=data;
    const slide=data.driftSide||0, wreck=!!data.wrecked;
    wear.value=clamp(1-(data.hp??100)/100);
    root.visible=distance<10||wreck&&distance<22;
    distant.visible=!root.visible;
    distant.material.color.setScalar(1-.56*wear.value);
    distant.castShadow=distant.receiveShadow=distance<42;
    const drift=clamp((.011+skid*.008)*side+steer*skid*.054+slide*.37,-.57,.57);
    frame.position.copy(track.point(s,x));
    frame.rotation.set(track.grade(s),-track.heading(s),0,'YXZ');
    const roll=.03*steer*clamp(speed*.06);
    body.position.set(0,0,0);
    body.rotation.set((brake?-.012:boost?.009:0)*clamp(speed*.2),-drift,roll,'YXZ');
    shade.material.opacity=.89;
    shade.scale.setScalar(1);
    shade.rotation.z=-drift;
    frame.position.y+=.009+.007*clamp(speed*.018)*Math.sin(s*1.67);
    if(data.bump>0){
      frame.position.y+=.17*data.bump*Math.abs(Math.sin(data.bump*18));
      body.rotation.x+=.09*data.bump*Math.cos(data.bump*18);
    }
    if(wreck)tumble(body,shade,data);
    wheels.forEach(n=>{
      n.rotation.set(-s/.35,n.position.z<0?slide*.5-steer*.23:0,0,'YXZ');
    });
    for(const [i,jet] of jets.entries()) {
      jet.visible=!!(boost||data.driftKick)&&!wreck&&distance<52;
      if(jet.visible) {
        const pulse=.74+.24*Math.sin(s*1.26+i*.25);
        const kick=data.driftKick?clamp(data.driftKick*5):0;
        jet.material.opacity=pulse*[1,.73,.52][i%3]*(1+kick*.55);
        jet.position.z=2.34+(i%3)*(.2+kick*.23)*pulse;
      }
    }
    for(const m of brakes)m.emissiveIntensity=wreck?.04:brake?3.5:.78;
    for(const l of lights){
      l.visible=!wreck&&distance<90;
      l.material.opacity=brake?.91:.14+storm*.43;
    }
    return drift;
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
    spray.visible=g.mode!=='menu'&&!g.wrecked&&strength>.005;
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
  const originals=await Promise.all(['car','r','rs','x'].map(n=>loader.loadAsync('./assets/'+n+'.glb')));
  const scratches=scuffs();
  const cars=liveries.map(livery=>vehicle(scene,originals[livery.model].scene.clone(),livery,shadow,glow,sky,scratches));
  const tex=await maps,particles=spray(scene,glow),tracks=tyreMarks(scene),damage=aftermath(scene,glow);
  const under=new T.Mesh(new T.PlaneGeometry(5.25,7.4),new T.MeshBasicMaterial({
    map:glow,depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide
  }));
  under.renderOrder=3;scene.add(under);
  return (state,hood)=>{
    under.visible=!!(state.neon||state.burstTime)&&!hood&&!state.wrecked;
    if(under.visible){
      under.position.copy(track.point(state.s,state.x));
      under.position.y+=.078;
      under.rotation.set(track.grade(state.s)-Math.PI/2,-track.heading(state.s),0,'YXZ');
      under.material.color.setHex(state.burstTime ? 0x28edff : [0,0x00cfff,0xff8415,0xae39ff][state.neon]);
      under.material.opacity=state.burstTime?1.55:1.2;
    }
    sky.value=state.storm>.5?tex.storm:state.desert>.5?tex.desert:tex.alpine;
    for(const draw of cars)draw(null,false);
    const drift=cars[state.car](state,!hood||state.wrecked,state.storm)||0;
    for(const o of state.opponents) {
      const gap=o.s-state.s;
      if(state.mode==='menu'||state.mode==='help'||gap<=(state.heat||state.lookBack?-110:-10)||gap>=340)continue;
      // Don't let a tailgater fill the chase camera or a nearby car clip
      // through the hero during the timing-line orbit. Keep rear view live.
      if(state.finale&&Math.abs(gap)<12)continue;
      if(!state.lookBack&&!state.heat&&gap< -3.5&&Math.abs(o.x-state.x)<1.9)continue;
      cars[o.car](o,true,state.storm,Math.abs(gap));
    }
    particles(state);tracks(state,drift);damage(state,drift);
  };
}
