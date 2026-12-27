import * as T from 'three';
import {terrainMaterial,loadSoils} from './terrain.js';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x,b));
export const mix = (a,b,f) => a+(b-a)*f;
export function smooth(a,b,x) {
  const t = clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}
export function generator(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const { sin, cos, abs } = Math;
const stageLength=5400;
export const starts = Array.from({length:4},(_,i)=>i*stageLength);
export const titles = ['雪岭天路','赤岩荒漠','风暴走廊','雷雨峡谷','全程挑战'];
const length=starts.length*stageLength;
const zone = s => smooth(-290,120,s-starts[1])+smooth(-350,110,s-starts[2])+smooth(-350,110,s-starts[3]);

// Keep each opening vista. Between them, blend into a distinct mountain
// climb, long sweep through the mesas, fast prairie or winding wet descent.
const profiles=[
  {radius:104, turn:.33, bends:52, rise:24},
  {radius:168, turn:.39, bends:74, rise:-13},
  {radius:215, turn:.32, bends:93, rise:6},
  {radius:119, turn:.34, bends:51, rise:-25}
];
function profile(s) {
  const sector=clamp(Math.floor(s/stageLength),0,profiles.length-1);
  const u=s-starts[sector], {radius,turn,bends,rise}=profiles[sector];
  // The two ends join the same approach, including slope and tangent.
  const finish=u>stageLength*.5;
  const p=(sector+(finish?1:0))*1800+u-(finish?stageLength:0);
  const baseAngle=.293*sin(p/123-.5)+.115*sin(p/62+.3)+.053*sin(p/38-1.4)+.052*cos(p/288);
  const baseLevel=5.3*cos(p/144+.43)+1.15*cos(p/56+1.25)+11*cos(p/495)+1.4*sin(p/77);
  const weight=smooth(840,1690,u)*(1-smooth(stageLength-1390,stageLength-360,u));
  const twists=.76+.24*cos(s/387);
  const angle=turn*sin(s/radius)+.129*twists*sin(s/bends+.77)+.052*sin(s/45)+.053*cos(s/339);
  const level=rise*sin((u-970)*Math.PI/(stageLength-1830))+5.1*cos(s/152)+1.2*sin(s/61);
  return [mix(baseAngle,angle,weight),mix(baseLevel,level,weight)];
}

// Sample once per metre. Both the simulation and scenery use this centreline.
const margin=220, count=margin+length+1001;
const X=new Float64Array(count), Z=new Float64Array(count);
const angles=new Float64Array(count), levels=new Float64Array(count);
for(let i=0;i<count;i++) {
  [angles[i],levels[i]]=profile(i-margin);
  if(i===0)continue;
  const a=.5*(angles[i-1]+angles[i]);
  X[i]=X[i-1]+sin(a); Z[i]=Z[i-1]-cos(a);
}
function sample(table,s) {
  const offset=clamp(s+margin,0,count-1), i=Math.min(count-2,Math.floor(offset));
  return mix(table[i],table[i+1],offset-i);
}
const heading=s=>sample(angles,s), height=s=>sample(levels,s);
const grade = s => (height(s+2)-height(s-2))*.25;
const curve = s => (heading(s+5)-heading(s-5))*.1;
const seed=generator(4513);
const detail=Float32Array.from({length:65536},()=>seed()*2-1);
function noise(a,b) {
  const x=Math.floor(a), y=Math.floor(b), u=smooth(0,1,a-x),v=smooth(0,1,b-y);
  const i=(x+y*256)&65535;
  return mix(mix(detail[i],detail[(i+1)&65535],u),mix(detail[(i+256)&65535],detail[(i+257)&65535],u),v);
}
function hills(s,x) {
  const r=abs(x), k=Math.sign(x), b=zone(s);
  const valley=(1-smooth(0,1,b)) + smooth(2,3,b)*.72;
  const dry=1-abs(clamp(b,0,2)-1);
  const f=sin(.028*s+1.5*k)+sin(.072*s+.05*x)*.45+sin(.16*s+x*.17)*.21+sin(s*.32+x*.42)*.11;
  const side=sin(.012*s+.86)*k;
  const wall=valley*(.1-side*.62)+dry*(.12+.16*sin(s*.03+k));
  const ridge=1-smooth(62,172,r);
  const foothill=(sin(.022*s+.026*x)+.34*sin(.079*s+.051*x)+.13*cos(.23*s+.19*x))*
     smooth(38,88,r)*(valley*5+dry*3+1);
  const rough=(.23+.57*valley+.4*dry);
  const shelf=smooth(7.3,15,r)*rough*(.52*noise(.21*x,.31*s)+.22*noise(.88*x,.65*s)
    +smooth(10,28,r)*(2.2*noise(.145*x,.065*s)+2.4*noise(.05*x,.03*s)));
  const rut=.11*noise(.9*s,1.7*x)*smooth(6,8,r);
  return shelf+rut+47*Math.tanh((r-7)/47)*smooth(7,17,r)*ridge*(wall+(.036+.042*valley)*f+.052*sin(.08*x+s*.01))
    + foothill - smooth(100,270,r)*22 +
    (.3*sin(s*.63+x)+.34*f+.22*cos(.43*x))*smooth(7,14,r)
    - .18*smooth(6,7.8,r);
}
function point(s,x=0) {
  const i=Math.floor(s), a=i+margin, f=s-i, th=heading(s);
  const fade = smooth(32,160,abs(x));
  return new T.Vector3(mix(X[a],X[a+1],f)+x*mix(cos(th),1,fade),
    height(s)+(abs(x)>6?hills(s,x):0),mix(Z[a],Z[a+1],f)+x*sin(th)*(1-fade));
}
const cols=[6,6.25,6.5,6.75,7,7.25,7.6,8,8.5,9,9.5,10,10.5,11,11.5,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,28,30,32,34,36,39,42,45,48,52,56,60,65,70,76,83,90,100,115,135,160,195,235,290];
export const track = {cols, rowStep:1, stageLength, length, zone, point, heading, grade, curve, height};

export async function textures() {
  const loader = new T.TextureLoader();
  const soils=loadSoils(loader);
  const pairs = await Promise.all(['asphalt','normal','alpine','desert','storm'].map(async (name,i)=>{
    const map=await loader.loadAsync('./assets/'+name+'.webp');
    if (name!=='normal') map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=i<2?8:1;
    if(i<2) map.wrapS=map.wrapT=T.RepeatWrapping;
    else map.wrapS=T.MirroredRepeatWrapping;
    return [name,map];
  }));
  return {...Object.fromEntries(pairs),soils:await soils};
}

function mesh(pos,uv,index,mat,colors) {
  const geo=new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  if(colors) geo.setAttribute('groundData',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const obj=new T.Mesh(geo,mat);
  obj.receiveShadow=true;
  return obj;
}

function roadMaterial(tex,fx) {
  const mat=new T.MeshStandardMaterial({map:tex.asphalt,normalMap:tex.normal,
    roughness:.85,normalScale:new T.Vector2(.35,.35),envMapIntensity:.25});
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,fx);
    sh.uniforms.uGrit={value:tex.soils.talusColor.value};
    sh.fragmentShader=`
      uniform float uFinish,uWet,uRear,uBrake,uWheel,uX,uLight;
      uniform mat4 uProject;
      uniform sampler2D uReflection,uGrit;
      varying vec3 roadWorld;
      float stripe(float x,float w) {
        float aa = max(fwidth(x)*.62,.002);
        return 1.-smoothstep(w-aa,w+aa,abs(x));
      }
    `+sh.fragmentShader;
    sh.vertexShader='varying vec3 roadWorld;\n'+sh.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nroadWorld = (modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`
      vec2 road=vMapUv*5.;
      float x=abs(road.x);
      float edge=stripe(x-5.35,.09);
      float center=stripe(x-.15,.063);
      float cat=step(.935,fract(road.y/9.))*stripe(x-5.61,.042);
      float start=step(uFinish-2.,road.y)*step(road.y,uFinish)*mod(floor(road.x*2.)+floor(road.y*2.),2.);
      float dust=texture2D(map,vMapUv*.173).r;
      float sealer=texture2D(map,vMapUv*vec2(-.41,.48)).g;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(sealer),.22);
      float wear=clamp(.8+diffuseColor.r*3.8-.32*step(.146,dust),.52,1.);
      float rut=exp(-5.*pow(abs(abs(x-2.7)-.94),2.));
      float rubber=.76+.16*sin(x*4.+sin(road.y*.2)*.16)+.08*cos(x*17.);
      diffuseColor.rgb*= (.6+.9*dust)*mix(1.,rubber,rut);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.52,.045),center*wear*.89);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.87,.8),clamp(edge+start+cat,0.,1.)*wear*.88);
      vec3 grit=texture2D(uGrit,vMapUv*2.1).rgb;
      float chipped=smoothstep(5.63,6.05,x+grit.r*.47+sealer*.34);
      float dry=smoothstep(-300.,40.,road.y-${starts[1]}.0)-smoothstep(-330.,40.,road.y-${starts[2]}.0);
      diffuseColor.rgb=mix(diffuseColor.rgb,grit*mix(vec3(.76,.88,.95),vec3(1.9,1.12,.76),dry),chipped);
      diffuseColor.rgb*=1.-uWet*.46;
      float water=clamp(.07+uWet*(.6+smoothstep(.04,.15,dust)*.34),0.,1.);
      float trail=abs(abs(road.x-uX)-uWheel);
      float behind=uRear-road.y;
      float red=exp(-trail*4.5)*exp(-max(behind,0.)*.51)*smoothstep(-.2,.15,behind);
      float beam=exp(-trail*.94)*smoothstep(1.,8.,-behind)*(1.-smoothstep(8.,31.,-behind));
      totalEmissiveRadiance+=vec3(1.,.018,.003)*red*water*(.29+uBrake*.82)
        +vec3(.6,.78,1.)*beam*.17*uLight;
    `).replace('#include <roughnessmap_fragment>',
      'float roughnessFactor = mix(.93,.37,water);').replace('#include <opaque_fragment>',`
      if (uWet>.01) {
        vec4 proj=uProject*vec4(roadWorld,1.);
        vec2 ripples = texture2D(normalMap, vMapUv*.28).xy-.5;
        vec2 refUV = proj.xy/proj.w*.5+.5 + ripples*vec2(.06,.16)+
          (texture2D(normalMap,vMapUv).xy-.5)*vec2(.036,.09);
        float fresnel=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),3.);
        vec3 reflected=texture2D(uReflection,clamp(refUV,0.001,.999)).rgb;
        outgoingLight=mix(outgoingLight,reflected,uWet*(.17+.46*fresnel)*water);
      }
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function* strip(group,s0,s1,columns,mat,ground) {
  const pos=[],uv=[],idx=[],rgb=[],w=columns.length;

  for(let s=s0,j=0;s<=s1;s++,j++) {
    if(ground&&j>0&&j%25===0)yield;
    const z=zone(s), forest=clamp(1-z)+smooth(2,3,z), desert=1-abs(clamp(z,0,2)-1);
    for(let i=0;i<w;i++) {
      const x=columns[i],p=point(s,x),k=i+j*w;
      pos.push(p.x,p.y,p.z);
      if(ground) {
        rgb.push(forest,desert,1);
        uv.push(x,s);
      } else uv.push(x/5,s/5);
      if(i&&j) idx.push(k-w-1,k-w,k,k-w-1,k,k-1);
    }
  }
  if(ground) {
    // Sample curvature without making a second pass through the height field.
    for(let i=w;i<pos.length/3-w;i++) {
      const col=i%w;
      if(!col||col===w-1)continue;
      const k=3*i+1;
      const valley=.25*(pos[k-3]+pos[k+3]+pos[k-3*w]+pos[k+3*w])-pos[k];
      rgb[k+1]=clamp(.97-.66*valley,.6,1.16);
    }
  }
  const obj=mesh(pos,uv,idx,mat,ground?rgb:null);
  group.add(obj);
}

function signage() {
  const c=document.createElement('canvas'); c.width=512; c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#141920';g.fillRect(0,0,512,256);
  g.fillStyle='#ffc52b';
  for(let i=0;i<3;i++) {
    const x=i*162;
    g.beginPath();g.moveTo(x+6,5);g.lineTo(x+83,5);g.lineTo(x+167,128);
    g.lineTo(x+83,251);g.lineTo(x+6,251);g.lineTo(x+89,128);g.fill();
  }
  const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,emissive:0x141006});
}

// A double corrugation catches thin sunlit edges, with overlap plates at
// the supports. Geometry is shared between aligned four-metre spans.
function barrier() {
  const profile=[[0,-.17],[.015,-.133],[.067,-.11],[.076,-.072],
    [.014,-.026],[.014,.026],[.076,.072],[.067,.11],[.015,.133],[0,.17]];
  const pos=[],uv=[],idx=[],rgb=[];
  for(let j=0;j<2;j++)for(let i=0;i<profile.length;i++) {
    const [x,y]=profile[i],k=pos.length/3;
    pos.push(x,y,j-.5);uv.push(j,y);
    const shade=[.54,.64,.85,1.54,.59,.37,.97,1.54,.79,1.18][i];
    rgb.push(shade*.92,shade*.97,shade);
    if(j&&i)idx.push(k-11,k-10,k,k-11,k,k-1);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geom.setIndex(idx);geom.computeVertexNormals();return geom;
}

function furniture(group,s0,materials,finish=0) {
  const temp=new T.Object3D();
  function batch(mat,geometry,items,shadow=true) {
    if(!items.length)return;
    const obj=new T.InstancedMesh(geometry,mat,items.length);
    items.forEach(([s,x,h,w,y,d,angle=0],i)=>{
      temp.position.copy(point(s,x));
      if(abs(x)<6.8)temp.position.y=height(s)-.044;
      temp.position.y+=h;
      temp.rotation.set(grade(s),-heading(s)+angle,0,'YXZ');
      temp.scale.set(w,y,d);temp.updateMatrix();obj.setMatrixAt(i,temp.matrix);
    });
    obj.castShadow=shadow;obj.receiveShadow=true;group.add(obj);
  }
  const steel=[],black=[],orange=[],white=[],arrows=[],rails=[];
  for(let s=s0;s<s0+(finish?0:200);s+=4) for(const sign of [-1,1]) {
    let x=sign*6.57, bend=curve(s);
    if(zone(s)<.62||zone(s)>2.6||Math.abs(bend)>.0031||s%100<24) {
      steel.push([s,x,.36,.135,.92,.13]);
      rails.push([s+2,x-sign*.072,.595,-sign,1,4.1]);
      steel.push([s,x-sign*.102,.59,.08,.07,.09]);
      if(s%12===0)orange.push([s,x-sign*.18,.69,.05,.108,.265]);
    }
    if(s%24===0) {
      white.push([s,x+sign*.22,.48,.13,1.2,.13]);
      black.push([s,x+sign*.22,.876,.135,.202,.136]);
      orange.push([s,x+sign*.22,.89,.091,.128,.14]);
    }
    if(s%28===0&&bend*sign<-.00325) {
      steel.push([s,sign*7.38,.93,.09,2.15,.08]);
      arrows.push([s,sign*7.38,1.87,-sign*1.71,.89,1,-sign*.3]);
    }
  }
  if(finish) {
    for(const sign of [-1,1]) {
      black.push([finish,sign*6.21,3.5,.42,7,.42]);
      orange.push([finish,sign*5.98,3.5,.09,7,.43]);
    }
    black.push([finish,0,7.26,13,.99,.49]);
    for(let i=0;i<26;i++)white.push([finish,i*.5-6.25,7+.5*(i%2),.5,.5,.51]);
  }
  batch(materials[7],materials[8],rails);
  for(const [i,list] of [steel,black,orange,white,arrows].entries())
    batch(materials[i],i===4?materials[6]:materials[5],list,i!==2);
}

export function buildWorld(scene,tex,fx,plantAO) {
  fx.uFinish={value:length};
  const road=roadMaterial(tex,fx), ground=terrainMaterial(tex.soils,plantAO);
  const props=[new T.MeshStandardMaterial({color:0x858c90,metalness:.55,roughness:.46}),
    new T.MeshLambertMaterial({color:0x171b21}),new T.MeshLambertMaterial({color:0xff6c0a,emissive:0xbd3104}),
    new T.MeshLambertMaterial({color:0xece8dc}),signage(),new T.BoxGeometry(),new T.PlaneGeometry(),
    new T.MeshStandardMaterial({color:0xafb0aa,vertexColors:true,side:T.DoubleSide,metalness:.46,roughness:.47}),
    barrier()];
  const gates=starts.map(start=>{
    const group=new T.Group();
    furniture(group,start,props,start+stageLength);scene.add(group);
    return group;
  });
  // Keep a small moving window of terrain, including a block of look-ahead
  // for the next bend. Dispose instance data but keep shared prop geometry.
  const blocks=new Map(), west=cols.slice().reverse().map(x=>-x);
  function* buildBlock(s) {
    const group=new T.Group();
    yield* strip(group,s,s+200,[-6,0,6],road,false);
    yield* strip(group,s,s+200,cols,ground,true);
    yield* strip(group,s,s+200,west,ground,true);
    furniture(group,s,props);
    return group;
  }
  let preview;
  // Build the next 200 metres over 17 frames while they are out of view.
  // Jumping to another stage finishes only the visible blocks synchronously.
  function prepare(start,required) {
    if(preview?.start!==start)preview={start,task:buildBlock(start)};
    if(!preview.group) {
      do {
        const result=preview.task.next();
        if(result.done)preview.group=result.value;
      }while(required&&!preview.group);
    }
    if(required) {
      scene.add(preview.group);
      blocks.set(start,preview.group);
      preview=null;
    }
  }
  return {
    road,
    update(s,finish=length) {
      fx.uFinish.value=finish;
      gates.forEach((gate,i)=>gate.visible=starts[i]+stageLength===finish&&finish-s<810);
      const first=Math.max(-200,Math.floor((s-175)/200)*200);
      const last=Math.min(length+400,Math.floor((s+850)/200)*200);
      for(const [start,group] of blocks) {
        if(start<first||start>last) {
          scene.remove(group);
          for(const obj of group.children) {
            if(obj.isInstancedMesh)obj.dispose();
            else obj.geometry.dispose();
          }
          blocks.delete(start);
        }
      }
      for(let start=first;start<=last;start+=200) {
        if(!blocks.has(start))prepare(start,true);
        for(const child of blocks.get(start).children)
          if(child.isInstancedMesh)child.castShadow=start<s+85;
      }
      if(last<length+400)prepare(last+200,false);
    }
  };
}
