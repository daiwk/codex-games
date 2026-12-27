import {createArmory} from './armory.js';
import * as T from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { createFighter } from './fighter.js';
import { createStation, createEnemy } from './fleet.js';

const {sin,cos,PI,max,min}=Math;
const point=new T.Vector3();
const random=(seed=7712)=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);

// A small linear HDR environment for polished metal and glass. The bright
// strips represent the sunlit limb and the broad bounce from the planet.
function reflectionMap() {
  const w=256,h=128, data=new Float32Array(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const a=(j/h-.5)*PI,b=(i/w-.5)*2*PI;
    const y=sin(a),x=cos(a)*cos(b),z=cos(a)*sin(b);
    const d=y+.32*x-.18*z;
    const fill=d<0?.21+.18*cos(b*3)*sin(a*7):.038;
    const edge=1.68*Math.exp(-60*d*d);
    const key=18*Math.exp(-32*(1-(-.721*x+.60*y-.347*z)));
    const rim=5*Math.exp(-24*(1-(.76*x+.52*y+.386*z)));
    data.set([fill+edge*.45+key+rim*.75,fill*1.55+edge*.8+key*.88+rim,fill*2.55+edge+key*.68+rim*1.55,1],4*(i+w*j));
  }
  const tex=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

async function rocks(loader) {
  const [model,map,normalMap,arm]=await Promise.all([
    new GLTFLoader().loadAsync('./assets/rocks-outcrop.glb'),
    ...['diff','nor_gl','arm'].map(s=>loader.loadAsync('./assets/rocks-block-'+s+'.webp'))
  ]);
  for(const t of [map,normalMap,arm])t.flipY=false;
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshStandardMaterial({map,normalMap,aoMap:arm,roughnessMap:arm,
    color:0x99a7b9,normalScale:new T.Vector2(1.2,1.2),aoMapIntensity:1.45,envMapIntensity:.24});
  return ['Near','Far'].map(s=>{
    const g=model.scene.getObjectByName('block'+s).geometry;
    g.center();
    const v=g.boundingBox.getSize(new T.Vector3());
    g.scale(2/v.x,1.88/v.y,2/v.z);
    return new T.Mesh(g,mat);
  });
}

// Position objects in the empty periphery of the flight corridor. Recycle
// individual instances behind the camera, avoiding a repeating wall of rocks.
function belt(scene,rock) {
  const rng=random(), n=220, batch=new T.InstancedMesh(rock.geometry,rock.material,n);
  const dummy=new T.Object3D(), debris=[];
  for(let i=0;i<n;i++){
    const a=rng()*2*PI,d=64+175*rng(),r=.65+14*rng()**3;
    debris.push({x:cos(a)*d,y:sin(a)*d*.77,z:rng()*920,r,angle:6*rng(),spin:(rng()-.5)*.37});
  }
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  return (t,dist,stage,menu)=>{
    batch.count=stage===1?n:stage===0?(menu?12:39):90;
    for(let i=0;i<batch.count;i++){
      const {x,y,z,r,angle,spin}=debris[i],depth=20-(z-dist%920+920)%920;
      const size=r*(stage===1?1:.62)*min(1,(depth+900)/100)*(menu&&stage===0?.7:1);
      dummy.position.set(x,y,depth);
      dummy.rotation.set(angle+spin*t,angle*1.7,angle-spin*t*.3);
      dummy.scale.set(size,size*.82,size*1.23);
      dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);
    }
    batch.instanceMatrix.needsUpdate=true;
  };
}

function dust(scene) {
  const rng=random(77), n=780;
  const pos=new Float32Array(n*6),rgb=new Float32Array(n*6),seeds=[];
  for(let i=0;i<n;i++){
    const x=rng()*176-88,y=rng()*116-58,k=.28+rng()*.72;
    seeds.push([x,y,rng()*165]);
    rgb.set([0,.025,.05,.6*k,.83*k,k],i*6);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color',new T.BufferAttribute(rgb,3));
  const m=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}));
  m.frustumCulled=false;scene.add(m);
  return (dist,boost,menu)=>{
    m.visible=!menu;
    if(menu)return;
    const len=1.1+boost*9;
    m.material.opacity=.32+.36*boost;
    for(let i=0;i<n;i++){
      const [x,y,s]=seeds[i],z=22-(s-dist%165+165)%165;
      pos.set([x,y,z-len,x,y,z],i*6);
    }
    geo.attributes.position.needsUpdate=true;
  };
}

export async function createSpace(canvas,status) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.01;
  renderer.autoClear=false;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(41,1,.2,1900);
  const loader=new T.TextureLoader();
  const [rock,...sky]=await Promise.all([rocks(loader),...['earth','mars','rings'].map(n=>loader.loadAsync('./assets/'+n+'.webp'))]);
  for(const t of sky)t.colorSpace=T.SRGBColorSpace;
  const backdrop=new T.Scene(),screen=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const plate=new T.MeshBasicMaterial({map:sky[0],toneMapped:false,depthTest:false,depthWrite:false});
  backdrop.add(new T.Mesh(new T.PlaneGeometry(2,2),plate));
  scene.environment=reflectionMap();scene.environmentIntensity=.56;
  const armory=createArmory(renderer,scene.environment);
  let inspect=false,displayTime=0;
  const sun=new T.DirectionalLight(0xffe6c9,3.55);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-9,right:9,bottom:-9,top:9,near:.1,far:62});
  sun.shadow.normalBias=.015;sun.shadow.bias=-.00014;
  sun.shadow.camera.updateProjectionMatrix();
  const rim=new T.DirectionalLight(0xaccfff,1.65);
  rim.position.set(4,3,-5);
  scene.add(sun,sun.target,rim,new T.HemisphereLight(0xc1dafe,0x7694ce,.44));
  status('组装轨道空间站与战机');
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const station=createStation();
  scene.add(station);
  const moveBelt=belt(scene,rock[1]),moveDust=dust(scene);
  const fleet={fighter:createEnemy('fighter'),heavy:createEnemy('heavy'),boss:createEnemy('boss')};
  const fighters=[createFighter(0)];
  let craft=fighters[0],index=0,aspect;
  scene.add(craft);
  function select(value){
    if(value===index)return;
    index=value;
    scene.remove(craft);
    craft=fighters[index]??=createFighter(index);
    scene.add(craft);
  }
  // Back off the drawing buffer on slower devices. Keep all HUD pixels
  // at CSS resolution and avoid resizing as a response to a single stall.
  let scale=1,frames=0,totalMs=0;
  function adapt(ms){
    if(ms<=0)return;
    totalMs+=ms;
    if(++frames<90)return;
    const avg=totalMs/frames;
    frames=totalMs=0;
    const next=avg>27?max(.65,scale-.14):avg<18?min(1,scale+.06):scale;
    if(next!==scale){scale=next;resize();}
  }
  function resize(){
    aspect=camera.aspect=innerWidth/innerHeight;
    renderer.setPixelRatio(scale*min(devicePixelRatio,2,Math.sqrt(2600000/(innerWidth*innerHeight))));
    renderer.setSize(innerWidth,innerHeight,false);
  }
  resize();
  function project(x,y,z){
    point.set(x,y,z).project(camera);
    return {x:(1+point.x)*.5*innerWidth,y:(1-point.y)*.5*innerHeight};
  }
  function setLens(fov,offX=0,offY=0){
    camera.fov=fov;camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8]=-offX;
    camera.projectionMatrix.elements[9]=-offY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }
  let heading=0,tilt=0,boost=0,bank=0,kick=0,hit=0;
  function environment(stage,t,dist,x,y,menu){
    const tex=sky[stage],ratio=tex.image.width/tex.image.height;
    plate.map=tex;plate.color.setScalar(menu?1:.69);
    // Reserve enough space around the plate to roll without exposing its edges.
    const margin=menu?.982:.89-.04*boost;
    const rotation=menu?0:camera.rotation.z*.45+.012*sin(t*.16);
    tex.center.set(.5,.5);
    tex.rotation=rotation;
    const w=min(1,aspect/ratio)*margin,h=min(1,ratio/aspect)*margin;
    tex.repeat.set(w,h);
    const shift=aspect<.85&&stage===0?-.132:0;
    tex.offset.set(shift+.005*sin(t*.066)+x*.00095,
      (menu?.005:.024)*cos(t*.088)+y*.0012);
    station.rotation.set(-.42,.99+.1*sin(t*.1),.27+t*.043,'YXZ');
    const factor=menu?min(1,aspect/1.54):1;
    station.visible=stage!==1;
    const span=2*Math.tan(camera.fov*PI/360);
    if(menu){
      station.scale.setScalar(factor*span*1.86);
      station.position.set((aspect<.85?-.47:-.78)*aspect*span*365,(aspect<.85?.32:.19)*span*365+sin(t*.22)*2,-710);
    }else{
      station.scale.setScalar((stage===2?3.7:2.25)*(1+dist*.00003));
      station.position.set(-494+dist*.015,126+22*sin(t*.04),-920);
    }
    rock[0].material.color.setHex([0xb6c2d2,0xe0a58a,0x9bbad2][stage]);
    moveBelt(t,dist,stage,menu);
    moveDust(dist,boost,menu);
    sun.target.position.set(x,y,0);
    sun.position.set(x-18,y+22,menu?-12:9);
    sun.color.setHex([0xffe5c5,0xffb682,0xe4f4ff][stage]);
    sun.intensity=menu?3.45:3.4;
  }
  function menu(t,stage,i,spin,angle,hangar=false){
    select(i);
    inspect=hangar;displayTime=t;
    const narrow=aspect<.85;
    const size=min(1.09,aspect/(narrow?1.14:1.72))*(hangar?.72:1)*(i===7?.93:1);
    const fov=2*Math.atan(.367/size)*180/PI;
    camera.position.set(0,0,18);
    camera.rotation.set(0,0,0);
    setLens(fov,narrow?0:hangar?.45:.213,narrow?.165:hangar?.321:.108);
    craft.visible=true;
    craft.position.set(0,.105*sin(t*.7),0);
    craft.rotation.set((i===7?.29:.455)+.024*sin(.34*t)+angle,(i===7?.68:.86)+.10*sin(t*.19)+spin,-.11+.035*cos(.48*t),'XYZ');
    craft.userData.update(t,.02);
    environment(stage,t,t*1.7,0,0,true);
    if(hangar)station.visible=false;
  }
  function flight(g,dt,lens){
    inspect=false;
    const p=g.player,t=g.time;
    const release=1-Math.exp(-dt*7.4);
    boost+=((p.boosting?1:0)-boost)*release;
    bank+=(-p.vx*.013-bank)*release;
    heading+=(-p.vx*.004-heading)*release;
    tilt+=(p.vy*.0052-tilt)*release;
    kick*=Math.exp(-dt*12);hit*=Math.exp(-dt*7);
    select(g.craft);
    craft.position.set(p.x,p.y,0);
    craft.rotation.set(.055+tilt,heading,bank+p.roll,'YXZ');
    craft.userData.update(t,boost);
    craft.visible=lens!==2 && g.status!=='lost';
    const far=lens===1,cockpit=lens===2;
    const close=aspect<.86;
    const range=far?35:27;
    const sway=kick*.05+hit*.24;
    const followX=close?.86:.81;
    camera.position.set(p.x*(cockpit?1:followX)+sway*sin(t*87),p.y*(cockpit?1:.88)+(cockpit?1:far?10.8:8)+sway*cos(t*98),
      cockpit?-3.4:range+(close?2:0)+boost*2+kick*.16);
    camera.rotation.set(cockpit?0:-.087+tilt*.055,heading*.15,bank*(cockpit?.24:.085),'YXZ');
    setLens((close?65:far?52:49)+boost*9);
    environment(g.stage,t,g.distance,p.x,p.y,false);
  }
  function draw(){
    renderer.clear();renderer.render(backdrop,screen);renderer.render(scene,camera);
    if(inspect)armory.render(index,displayTime);
  }
  return {scene,camera,project,rock:rock[0],fleet,resize,menu,flight,draw,adapt,
    orientation:()=>craft.quaternion,muzzles:()=>craft.userData.muzzles,
    reset(){heading=tilt=boost=bank=kick=hit=0;},
    impact(e){if(e.type==='fire')kick=e.kind==='rail'?3:e.kind==='plasma'?2:e.kind==='rapid'?.4:1;else if(e.type==='special')kick=3;else if(e.type==='damage')hit=1;else if(e.type==='missile')kick=1.8;}};
}
