import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';

const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));

function canvasMap(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function lettering() {
  // The same transparent artwork is printed black on the doors and ivory
  // on the bonnet. On the opposite side the projection flips, not the type.
  return canvasMap(768,256,ctx=>{
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.moveTo(38,56);ctx.lineTo(115,36);ctx.lineTo(192,56);
    ctx.lineTo(183,155);ctx.quadraticCurveTo(163,204,115,218);
    ctx.quadraticCurveTo(57,193,47,155);ctx.closePath();ctx.fill();
    ctx.globalCompositeOperation='destination-out';
    for(const y of [85,120,155]){
      ctx.beginPath();ctx.moveTo(67,y);ctx.lineTo(115,y-23);ctx.lineTo(163,y);
      ctx.lineTo(163,y+17);ctx.lineTo(115,y-6);ctx.lineTo(67,y+17);ctx.fill();
    }
    ctx.globalCompositeOperation='source-over';
    ctx.font='italic 900 146px Arial, sans-serif';
    ctx.fillText('PATROL',209,197,521);
    ctx.font='bold 42px Arial, sans-serif';
    ctx.fillText('H I G H W A Y',229,79,298);
    ctx.fillRect(541,57,190,10);
  });
}

function glowMap(shadow=false) {
  return canvasMap(128,128,ctx=>{
    const f=ctx.createRadialGradient(64,64,0,64,64,64);
    f.addColorStop(0,'#fff');
    f.addColorStop(shadow?.51:.09,shadow?'#fffffff2':'#ffffffad');
    f.addColorStop(shadow?.72:.35,shadow?'#ffffff82':'#ffffff39');
    f.addColorStop(1,'#ffffff00');
    ctx.fillStyle=f;ctx.fillRect(0,0,128,128);
  });
}

function respray(root,stamp,probe) {
  const paint=new T.MeshPhysicalMaterial({
    name:'Highway enamel',color:0x101621,metalness:.23,roughness:.26,
    clearcoat:1,clearcoatRoughness:.12,side:T.DoubleSide
  });
  paint.customProgramCacheKey=()=> 'patrol-enamel';
  paint.onBeforeCompile=sh=>{
    sh.uniforms.patrolInk={value:stamp};
    sh.uniforms.patrolSky=probe;
    sh.vertexShader='varying vec3 chassis;\n'+sh.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nchassis=position;');
    sh.fragmentShader='varying vec3 chassis; uniform sampler2D patrolInk,patrolSky;\n'+sh.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 p=chassis;
        vec3 black=vec3(.009,.013,.021),white=vec3(.91,.94,.97);
        float a=abs(p.x);
        vec3 enamel=black;
        float door=p.z-.18*(p.y-.4);
        if(a>.78&&p.y<.79&&door>-.89&&door<.885){
          enamel=white;
          vec2 uvSide=vec2(.5-sign(p.x)*(p.z+.14)/1.38,(p.y-.264)*2.16);
          float printSide=texture2D(patrolInk,uvSide).a;
          enamel=mix(enamel,black,printSide);
          if(p.y<.245||p.y>.73)enamel=black;
          if(abs(p.y-.278)<.012)enamel=vec3(.84,.47,.064);
        }
        if(p.z< -1.15&&p.y>.48){
          float stripe=a+.12*(p.z+1.6);
          if(stripe>.635)enamel=white;
          if(abs(stripe-.609)<.009)enamel=vec3(1.,.64,.13);
          vec2 uvHood=vec2(.5-p.x/1.24,(p.z+2.04)/.73);
          enamel=mix(enamel,white,texture2D(patrolInk,uvHood).a);
        }
        if(p.z>1.83&&p.y<.88)enamel=white;
        if(p.y<.159)enamel=black;
        diffuseColor.rgb=enamel;
      `).replace('#include <opaque_fragment>',`
        vec3 patrolView=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-patrolView,normal),viewMatrix);
        vec2 skyUV=vec2(.5+atan(ray.x,-ray.z)*.325,.235+asin(clamp(ray.y,-1.,1.))*.58);
        vec3 reflection=texture2D(patrolSky,clamp(skyUV,vec2(-1.,.012),vec2(2.,.987))).rgb;
        float fresnel=pow(max(0.,1.-abs(dot(patrolView,normal))),3.);
        outgoingLight+=reflection*(.14+.54*fresnel)*smoothstep(-.1,.13,ray.y)+.105*diffuseColor.rgb;
        #include <opaque_fragment>
      `);
  };
  root.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    if(o.material.name==='Paint')o.material=paint;
    else if(o.material.name==='Headlight')o.material.emissiveIntensity=3;
    else if(o.material.name==='Brake')o.material.emissiveIntensity=1.5;
  });
}

function fitUnit(scene,track,body,id,core,shadow) {
  const frame=new T.Group(),wheels=[];
  frame.name='Highway Patrol '+(12+id);
  frame.visible=false;
  scene.add(frame);frame.add(body);
  body.traverse(o=>{if(o.name.startsWith('Wheel_'))wheels.push(o);});
  const steel=new T.MeshStandardMaterial({color:0x323e49,metalness:.48,roughness:.29});
  const black=new T.MeshStandardMaterial({color:0x0b1016,metalness:.21,roughness:.48});
  const white=new T.MeshBasicMaterial({color:0xe4f9ff});
  const batch=new Map();
  function box(mat,x,y,z,w,h,d,tilt=0) {
    if(!batch.has(mat))batch.set(mat,[]);
    batch.get(mat).push([x,y,z,w,h,d,tilt]);
  }
  // Lightbar base, mounting pads, grille rail and auxiliary bumper.
  box(steel,0,1.261,.203,1.225,.048,.249);
  box(black,0,1.32,.204,1.19,.106,.224);
  box(steel,0,1.387,.204,1.223,.023,.244);
  box(white,0,1.32,.082,.175,.051,.017);
  box(black,0,.228,-2.277,1.65,.109,.112);
  box(steel,0,.548,-2.277,.93,.06,.08);
  box(steel,0,.365,-2.28,.89,.052,.069);
  const plate=canvasMap(384,112,(ctx,w,h)=>{
    ctx.fillStyle='#101a2a';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#efc063';ctx.lineWidth=7;ctx.strokeRect(4,4,w-8,h-8);
    ctx.font='bold 84px Arial, sans-serif';ctx.fillStyle='#fff';
    ctx.textAlign='center';ctx.fillText('HP  •  '+(12+id),w/2,87);
  });
  const tag=new T.Mesh(new T.PlaneGeometry(.497,.153),new T.MeshBasicMaterial({map:plate}));
  tag.position.set(0,.398,2.278);body.add(tag);
  function glow(color,x,y,z,w,h) {
    const flare=new T.Sprite(new T.SpriteMaterial({color,map:core,depthWrite:false,
      transparent:true,blending:T.AdditiveBlending}));
    flare.position.set(x,y,z);flare.scale.set(w,h,1);
    body.add(flare);
    return flare;
  }
  function ground(map,color,x,z,w,h,add=true) {
    const mat=new T.MeshBasicMaterial({map,color,depthWrite:false,transparent:true,
      blending:add?T.AdditiveBlending:T.NormalBlending});
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    plane.position.set(x,add?.067:.052,z);
    plane.rotation.x=-Math.PI/2;plane.renderOrder=add?2:1;
    frame.add(plane);
    return mat;
  }
  ground(shadow,0x03060a,0,0,3.54,6.29,false).opacity=.87;
  const strobes=[];
  for(const side of [-1,1]){
    box(black,side*.44,1.212,.21,.136,.071,.208);
    box(black,side*.439,.388,-2.298,.107,.493,.118,-.106);
    box(steel,side*.439,.389,-2.356,.036,.38,.008,-.106);
    box(steel,side*.653,.315,-2.257,.383,.04,.071);
    box(white,side*.648,.449,-2.194,.199,.047,.036);
    const tint=side===1?0xff1928:0x086dff;
    const led=new T.MeshBasicMaterial({color:tint});
    for(let j=0;j<4;j++)box(led,side*(.173+j*.121),1.327,.205,.109,.087,.244);
    box(led,side*.286,.435,-2.294,.159,.053,.052);
    box(led,side*.333,.552,2.212,.138,.039,.065);
    const roof=glow(tint,side*.388,1.415,.196,2.28,1.33);
    const beam=glow(tint,side*.316,.447,-2.356,1.34,.77);
    const tail=glow(tint,side*.333,.553,2.255,.83,.52);
    const head=glow(0xcaeaff,side*.661,.463,-2.238,1.39,.685);
    const wash=ground(core,tint,side*.951,-.255,4.91,7.96);
    const trail=ground(core,tint,side*.532,-2.95,3.18,5.26);
    const cone=ground(core,0xcee7ff,side*.711,-5.57,3.71,9.64);
    strobes.push({led,base:new T.Color(tint),roof,beam,tail,head,wash,trail,cone});
  }
  const cube=new T.BoxGeometry(),temp=new T.Object3D();
  for(const [mat,dimensions] of batch){
    const mesh=new T.InstancedMesh(cube,mat,dimensions.length);
    dimensions.forEach(([x,y,z,w,h,d,tilt],i)=>{
      temp.position.set(x,y,z);temp.scale.set(w,h,d);
      temp.rotation.x=tilt;temp.updateMatrix();
      mesh.setMatrixAt(i,temp.matrix);
    });
    body.add(mesh);
  }

  // Keep the light count constant to avoid shader recompilation on spawn.
  const beacon=new T.PointLight(0xffffff,0,8,1.75);
  scene.add(beacon);
  return (data,g,camera)=>{
    frame.visible=!!data?.active&&Math.abs(data.s-g.s)<=160&&g.mode!=='menu'&&g.mode!=='help';
    if(!frame.visible){beacon.intensity=0;return;}
    const {s,x,side=0,speed=0}=data;
    const steer=clamp(side/8,-1,1);
    frame.position.copy(track.point(s,x));
    frame.position.y+=.011+.006*clamp(speed/25)*Math.sin(s*1.69);
    frame.rotation.set(Math.atan(track.grade(s)),-track.heading(s)-steer*.119,0,'YXZ');
    body.rotation.z=steer*.032;
    for(const wheel of wheels)wheel.rotation.set(-s/.35,wheel.position.z<0?-steer*.205:0,0,'YXZ');
    const distance=camera?.position?.distanceTo(frame.position)??Math.abs(s-g.s);
    const size=1+Math.min(2.6,distance*.023),wet=g.rain||0;
    // Alternating double pulses, with a short dim hold on the other bank.
    const t=(g.time*2.02+id*.317)%1;
    const bank=t<.5?0:1,beat=t% .5;
    const pulse=beat<.148||beat>.21&&beat<.367?1:.28;
    for(let i=0;i<2;i++){
      const {led,base,roof,beam,tail,head,wash,trail,cone}=strobes[i];
      const level=i===bank?pulse:.075;
      led.color.copy(base).multiplyScalar(.19+level*2.3);
      roof.material.opacity=level*.96;
      roof.scale.set(2.28*size,1.33*size,1);
      beam.material.opacity=level*.81;
      tail.material.opacity=level*.79;
      head.material.opacity=.43+wet*.22;
      wash.opacity=level*(.32+.39*wet);
      trail.opacity=level*(.38+.44*wet);
      cone.opacity=.105+wet*.26;
    }
    beacon.position.copy(frame.position);beacon.position.y+=1.76;
    beacon.color.copy(strobes[bank].base);
    beacon.intensity=pulse*12*(1-clamp((distance-28)/37));
  };
}

export async function createPatrol(scene,track,maps) {
  const [{scene:car},tex]=await Promise.all([
    new GLTFLoader().loadAsync('./assets/car.glb'),maps
  ]);
  const probe={value:tex.alpine},core=glowMap(),shadow=glowMap(true);
  respray(car,lettering(),probe);
  const bodies=[car,car.clone(true)];
  const units=bodies.map((body,i)=>fitUnit(scene,track,body,i,core,shadow));
  return (g,camera)=>{
    probe.value=g.storm>.5?tex.storm:g.desert>.5?tex.desert:tex.alpine;
    units.forEach((draw,i)=>draw(g.patrol?.[i],g,camera));
  };
}
