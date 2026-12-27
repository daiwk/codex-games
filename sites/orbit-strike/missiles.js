import * as T from 'three';

const TAU=Math.PI*2;
const {sin,cos}=Math;
const steel=0x78879b, nickel=0xc2c9ce, carbon=0x202633, rubber=0x080d16;
const pearl=0xf1f2eb, orange=0xff5816, brass=0xf8bc3c;

// Dimensions are in metres. Profiles are built around a 5 m reference body
// with the seeker at -2.5 and the hot end of the exhaust at +2.5.
const designs={
  twin:    {id:'07',length:4.61,girth:1,   skin:pearl,    accent:orange,   jet:0x60e8ff,spin:.66},
  viper:   {id:'12',length:4.73,girth:.94, skin:0x2864db, accent:pearl,    jet:0x9772ff,spin:2.4},
  torpedo: {id:'29',length:4.51,girth:1.19,skin:0xe2251b, accent:brass,    jet:0xff6822,spin:.32},
  sabre:   {id:'34',length:5.32,girth:.95, skin:0xf9a81b, accent:carbon,   jet:0xffcd57,spin:.46},
  volt:    {id:'48',length:4.35,girth:1.04,skin:0xe0f5dc, accent:0x00958c, jet:0x27ffcc,spin:1.6},
  warp:    {id:'55',length:4.91,girth:1,   skin:0x7337ae, accent:nickel,   jet:0xd262ff,spin:1.1},
  cluster: {id:'61',length:4.56,girth:1.14,skin:0x819651, accent:0xffa623, jet:0xbaff54,spin:.32},
  helix:   {id:'76',length:4.78,girth:1.02,skin:pearl,    accent:brass,    jet:0xffd258,spin:5.6},
  razor:   {id:'90',length:4.51,girth:1,   skin:0xec1727, accent:0x202634, jet:0xff2546,spin:7.2},
  swarm:   {id:'S4',length:2.76,girth:.62, skin:0xff9c18, accent:pearl,    jet:0xffa930,spin:2.7},
  barrage: {id:'B6',length:3.76,girth:.94, skin:0xad3821, accent:pearl,    jet:0xff7519,spin:1.9},
  child:   {id:'C1',length:2.36,girth:.54, skin:0xe4e5c2, accent:orange,   jet:0xbaff54,spin:3.4}
};
const models=new Map();
let enamel,light;

// Brushed aluminium, inspection hatches and fasteners in the top half.
// Masked stencils occupy the lower half of the same texture. Colour comes
// from the mesh, so the full-sized and miniature variants can share it.
function finishMap(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const g=canvas.getContext('2d');
  let seed=41;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.fillStyle='#eee';g.fillRect(0,0,1024,512);
  for(let i=0;i<8000;i++){
    g.fillStyle='rgba(22,22,22,'+rand()*.15+')';
    g.fillRect(rand()*1024,rand()*512,1+rand()**3*63,.6+rand()*2);
  }
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const x=256*i, y=170*j;
    g.strokeStyle='#444';g.lineWidth=2;g.strokeRect(x,y,256,170);
    for(let k=0;k<6;k++){
      g.fillStyle='#555';g.fillRect(x+13+40*k,y+7,4,4);
    }
    if((i+j)%3===0){
      g.strokeRect(x+34,y+25,104,107);
      for(let k=0;k<5;k++)g.fillRect(x+51,y+38+k*16,57,6);
    }
  }
  g.clearRect(0,512,1024,512);
  g.fillStyle='white';
  Object.values(designs).forEach(({id},i)=>{
    const x=256*(i%4),y=512+Math.floor(i/4)*160;
    g.font='italic 900 112px Arial, sans-serif';
    g.fillText(id,x+9,y+112);
    g.clearRect(x+37,y+16,5,100);
    g.fillRect(x+10,y+122,229,6);
    for(let k=0;k<8;k++)g.fillRect(x+166+k*9,y+37,3+Math.floor(rand()*5),51);
    g.fillRect(x+167,y+99,67,9);
  });
  const map=new T.CanvasTexture(canvas);
  map.anisotropy=4;
  return map;
}

function build(type){
  const spec=designs[type];
  const {skin,accent,jet}=spec;
  const batches=[0,1].map(()=>({position:[],normal:[],color:[],uv:[]}));
  const scale=new T.Matrix4().makeScale(spec.girth,spec.girth,spec.length/5);
  let angle=0;
  function part(geometry,hex,lit=false,print=false){
    geometry.rotateZ(angle).applyMatrix4(scale);
    const attrs=(geometry.index?geometry.toNonIndexed():geometry).attributes;
    const {position:p,normal:n,uv}=attrs,out=batches[Number(lit)];
    const color=new T.Color(hex);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      out.position.push(x,y,z);
      out.normal.push(n.getX(i),n.getY(i),n.getZ(i));
      out.color.push(color.r,color.g,color.b);
      if(print)out.uv.push(uv.getX(i),uv.getY(i));
      else out.uv.push(.501+z*.173,.747+(absDominantX(n,i)?y:x)*.166);
    }
  }
  function absDominantX(n,i){return Math.abs(n.getX(i))>Math.abs(n.getY(i));}
  function lathe(a,b,r1,r2,color,lit=false,n=20,x=0){
    part(new T.CylinderGeometry(r2,r1,b-a,n).rotateX(Math.PI/2).translate(x,0,(a+b)/2),color,lit);
  }
  function band(z,width,r,color,lit=false){
    lathe(z-width/2,z+width/2,r,r,color,lit);
  }
  function ring(z,r,w,color,lit=false){
    part(new T.TorusGeometry(r,w,5,32).translate(0,0,z),color,lit);
  }
  function block(x,z,h,w,d,color,lit=false){
    part(new T.BoxGeometry(h,w,d).translate(x,0,z),color,lit);
  }
  function around(count,offset,fn){
    const initial=angle;
    for(let i=0;i<count;i++){
      angle=initial+offset+i*TAU/count;
      fn(i);
    }
    angle=initial;
  }
  // Chord is parallel to Z, span points out along the local +X axis.
  function vane(outline,width,color,lit=false){
    const shape=new T.Shape(outline.map(([r,z])=>new T.Vector2(r,-z)));
    const bevel=Math.min(width*.2,.013);
    const geo=new T.ExtrudeGeometry(shape,{depth:width-2*bevel,
      bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1});
    part(geo.rotateX(-Math.PI/2).translate(0,bevel-width*.5,0),color,lit);
  }
  function serial(z,r,w=1,color=carbon){
    // A curved, flush label on both sides of the casing.
    const id=Object.keys(designs).indexOf(type);
    around(2,0,()=>{
      const points=[],uv=[],indices=[];
      for(let k=0;k<=10;k++){
        const v=k/10, a=(v-.5)*Math.min(1.34,w*.56/r);
        for(let j=0;j<2;j++){
          points.push(-(r+.007)*cos(a),(r+.007)*sin(a),z+w*(j-.5));
          uv.push((id%4+(j?.985:.015))/4,1-(512+Math.floor(id/4)*160+151-v*143)/1024);
        }
        const n=k*2;
        if(k)indices.push(n-2,n-1,n,n-1,n+1,n);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(indices);g.computeVertexNormals();
      part(g,color,false,true);
    });
  }
  function nozzle(r,segments=12){
    lathe(1.64,2.178,r*1.12,r,carbon);
    band(1.913,.115,r*1.109,steel);
    band(2.039,.066,r*1.062,nickel);
    lathe(2.073,2.435,r,r*.905,rubber);
    around(segments,0,i=>{
      vane([[r*.846,2.084],[r*1.016,2.084],[r*.93,2.484],[r*.821,2.468]],
        r*4.31/segments,i%3?steel:nickel);
      block(r*.767,2.465,r*.079,r*.119,.062,jet,true);
    });
    band(2.447,.011,.811*r,jet,true);
    ring(2.462,r*.709,r*.052,rubber);
    ring(2.458,r*.591,r*.041,0xffefce,true);
    band(2.467,.031,r*.493,carbon);
    band(2.489,.022,r*.356,0xfffee8,true);
  }
  if(type==='twin'||type==='swarm'||type==='child'){
    // Articulated canards, faceted seeker and paired orange service bands.
    lathe(-2.50,-2.395,.068,.199,carbon);
    lathe(-2.395,-2.107,.199,.317,0x294660);
    ring(-2.366,.209,.018,jet,true);
    lathe(-2.107,-1.613,.317,.459,skin);
    lathe(-1.613,1.787,.459,.459,skin);
    for(const z of [-1.569,.843]){
      band(z,.189,.468,accent);
      band(z+.171,.055,.472,accent);
    }
    band(-.844,.042,.465,steel);
    serial(-.104,.459,1.163);
    around(4,.785,()=>{
      vane([[.425,-1.866],[.78,-1.366],[.762,-1.119],[.424,-1.234]],.079,accent);
      block(.467,.117,.092,.107,2.354,steel);
      block(.516,-.423,.018,.081,.224,jet,true);
      vane([[.358,.425],[1.11,1.576],[1.063,2.185],[.355,1.948]],.127,skin);
      vane([[.897,1.321],[1.101,1.599],[1.038,2.136],[.896,2.062]],.151,accent);
      block(.57,1.947,.329,.161,.064,steel);
    });
    nozzle(.437);
  }else if(type==='viper'){
    // Inverted delta control surfaces and recessed ion channels.
    lathe(-2.5,-1.52,.018,.368,nickel);
    lathe(-1.52,-.982,.368,.427,skin);
    lathe(-.982,1.358,.427,.427,skin);
    lathe(1.358,2.067,.427,.328,accent);
    band(-1.447,.108,.388,carbon);
    band(-1.223,.044,.413,jet,true);
    serial(-.351,.427,1.096,pearl);
    around(3,.49,()=>{
      vane([[.379,-.888],[1.212,.024],[1.081,.493],[.388,1.093]],.11,accent);
      vane([[.456,-.713],[1.118,.037],[.972,.262],[.455,.446]],.131,skin);
      vane([[.34,1.373],[.891,.667],[.868,1.763],[.293,2.215]],.113,skin);
      vane([[.742,1.013],[.883,.737],[.848,1.579],[.715,1.766]],.137,nickel);
      block(.438,.741,.077,.137,1.639,carbon);
      block(.482,.747,.032,.068,1.366,jet,true);
    });
    nozzle(.363,9);
  }else if(type==='torpedo'||type==='barrage'){
    // A blunt heat shield, six longitudinal armour rails, clipped fins.
    lathe(-2.5,-2.307,.231,.498,nickel,false,12);
    lathe(-2.307,-1.976,.498,.547,carbon,false,12);
    lathe(-1.976,-1.258,.557,.557,skin,false,12);
    lathe(-1.258,1.589,.536,.536,skin);
    lathe(1.589,1.95,.536,.46,steel);
    for(const z of [-1.253,.58]){
      band(z,.227,.575,carbon);
      band(z,.081,.587,accent);
    }
    around(6,Math.PI/6,i=>{
      block(.538,-1.63,.109,.15,.406,i%2?nickel:accent);
      block(.52,.146,.112,.137,2.567,steel);
      block(.581,.201,.017,.088,1.882,nickel);
      vane([[.449,.769],[.913,1.158],[.913,2.251],[.454,2.015]],.149,skin);
      vane([[.782,1.123],[.91,1.191],[.91,2.161],[.784,2.11]],.172,carbon);
      block(.926,1.661,.036,.111,.254,jet,true);
    });
    serial(-.333,.536,1.057,pearl);
    nozzle(.489,16);
  }else if(type==='sabre'){
    // Exposed penetrator, split sabot and paired acceleration rails.
    lathe(-2.50,-1.224,.008,.266,nickel,false,8);
    lathe(-1.224,-.689,.266,.439,steel,false,8);
    lathe(-.689,1.628,.422,.422,skin);
    lathe(1.628,1.961,.422,.342,carbon);
    serial(-.071,.422,1.031);
    for(let i=0;i<5;i++)band(.587+i*.143,.073,.451,i%2?steel:carbon);
    around(4,Math.PI/4,()=>{
      vane([[.168,-1.583],[.333,-1.058],[.422,-.815],[.418,.093],[.241,-.272]],.12,skin);
      block(.462,.457,.068,.13,2.325,steel);
      block(.501,.311,.027,.091,1.779,jet,true);
      vane([[.403,.664],[1.128,2.17],[1.082,2.377],[.348,2.034]],.106,nickel);
      vane([[.503,1.061],[.954,1.938],[.887,2.212],[.492,2.001]],.132,skin);
    });
    nozzle(.388,10);
  }else if(type==='volt'){
    // Bridge-mounted electromagnetic coils around a cyan core.
    lathe(-2.50,-2.355,.179,.329,0x124f5a);
    lathe(-2.355,-1.932,.329,.459,accent);
    lathe(-1.932,-.581,.459,.459,skin);
    ring(-2.341,.336,.029,jet,true);
    serial(-1.267,.459,1.069);
    lathe(-.581,1.026,.339,.339,carbon);
    lathe(1.026,1.87,.494,.471,skin);
    for(let i=0;i<3;i++){
      const z=-.371+i*.568;
      ring(z,.579,.116,accent);
      ring(z+.093,.601,.031,jet,true);
      band(z,.226,.379,jet,true);
    }
    around(4,Math.PI/4,()=>{
      block(.428,.17,.209,.161,1.849,nickel);
      block(.538,.134,.021,.087,1.957,jet,true);
      vane([[.38,.994],[1.119,.833],[1.022,1.559],[.343,2.108]],.114,accent);
      vane([[.621,1.02],[1.098,.859],[1.011,1.305],[.764,1.47]],.138,skin);
      block(.535,-1.317,.171,.079,1.581,accent);
    });
    band(1.537,.147,.501,accent);
    nozzle(.451);
  }else if(type==='warp'){
    // A floating, faceted dart suspended between four field generators.
    lathe(-2.5,-1.58,.012,.402,skin,false,8);
    lathe(-1.58,-.142,.402,.402,accent,false,8);
    lathe(-.142,1.85,.387,.387,carbon,false,8);
    band(-1.534,.063,.414,jet,true);
    band(-.137,.125,.434,skin);
    serial(-.795,.402,.966);
    around(4,.772,()=>{
      block(.497,.848,.359,.191,.773,steel);
      lathe(-.994,-.03,.028,.187,skin,false,7,.716);
      lathe(-.03,1.789,.187,.189,skin,false,7,.716);
      lathe(1.789,2.353,.19,.087,accent,false,7,.716);
      lathe(2.354,2.377,.086,.081,jet,true,7,.716);
      vane([[.76,-.522],[1.199,1.175],[.93,2.072],[.763,1.123]],.112,skin);
      vane([[.93,.229],[1.143,1.139],[1.016,1.53],[.902,1.309]],.136,jet,true);
      block(.411,.881,.111,.077,1.399,jet,true);
    });
    nozzle(.416,8);
  }else if(type==='cluster'){
    // Four discrete submunitions match the four-way burst in guidance.js.
    lathe(-2.5,-2.249,.181,.462,accent);
    lathe(-2.249,-1.232,.462,.462,skin);
    lathe(-1.232,1.808,.364,.364,steel);
    band(-2.176,.059,.471,carbon);
    serial(-1.729,.462,.883,pearl);
    around(4,0,()=>{
      lathe(-1.396,-.94,.034,.244,pearl,false,10,.493);
      lathe(-.944,-.805,.246,.246,accent,false,10,.493);
      lathe(-.805,1.396,.241,.241,skin,false,10,.493);
      lathe(1.396,1.576,.241,.167,steel,false,10,.493);
      lathe(1.579,1.605,.116,.113,jet,true,10,.493);
      block(.734,.274,.032,.063,.464,pearl);
    });
    around(4,Math.PI/4,()=>{
      vane([[.343,1.342],[1.071,1.533],[1.061,2.341],[.34,2.084]],.132,skin);
      block(1.061,1.946,.078,.158,.719,accent);
    });
    for(const z of [-.614,1.15]){
      band(z,.169,.74,carbon);
      band(z,.045,.749,accent);
    }
    nozzle(.487);
  }else if(type==='helix'){
    lathe(-2.5,-1.956,.048,.409,accent);
    lathe(-1.956,-.449,.414,.414,skin);
    lathe(-.449,1.579,.367,.367,steel);
    lathe(1.579,1.931,.495,.471,accent);
    ring(-1.809,.416,.029,accent);
    serial(-1.132,.414,1.129);
    around(3,Math.PI/6,()=>{
      // Twisted gold vanes continue around the engine as a hollow halo.
      const spine=[];
      for(let i=0;i<=23;i++){
        const u=i/23,a=3.853*u,r=.438+.114*sin(u*Math.PI);
        spine.push(new T.Vector3(r*cos(a),r*sin(a),-.56+u*2.166));
      }
      part(new T.TubeGeometry(new T.CatmullRomCurve3(spine),26,.084,6,false),accent);
      vane([[.365,1.146],[.956,1.767],[.939,2.118],[.375,1.902]],.129,skin);
      vane([[.493,1.399],[.882,1.836],[.86,1.95],[.5,1.763]],.151,accent);
    });
    ring(1.871,.935,.087,accent);
    ring(1.994,.899,.042,jet,true);
    around(12,0,i=>block(.926,1.89,.237,.118,.378,i%3?nickel:skin));
    nozzle(.447);
  }else if(type==='razor'){
    lathe(-2.50,-1.641,.018,.38,accent,false,10);
    lathe(-1.641,-.238,.402,.402,skin);
    lathe(-.238,1.727,.409,.409,accent);
    ring(-1.551,.406,.035,nickel);
    serial(-.883,.402,.945,pearl);
    for(const z of [.157,.287,1.44])band(z,.086,.456,skin);
    around(4,.752,()=>{
      vane([[.329,-1.964],[.653,-.922],[.341,-1.188]],.073,nickel);
      vane([[.337,-.29],[.666,.007],[1.081,.682],[1.187,1.189],[1.166,2.351],[.817,1.642],[.393,1.226]],.117,skin);
      vane([[.546,.044],[1.016,.792],[1.116,1.603],[.759,1.004]],.139,accent);
      vane([[1.108,1.041],[1.174,1.194],[1.151,2.234],[1.021,1.856]],.152,nickel);
      block(.458,.854,.127,.211,1.024,steel);
      block(.52,.867,.044,.079,.894,jet,true);
    });
    nozzle(.42,10);
  }
  return batches.map(attrs=>{
    const g=new T.BufferGeometry();
    for(const [name,array] of Object.entries(attrs))g.setAttribute(name,new T.Float32BufferAttribute(array,name==='uv'?2:3));
    g.computeBoundingSphere();
    return g;
  });
}

function model(type){
  if(!enamel){
    const map=finishMap();
    enamel=new T.MeshStandardMaterial({map,vertexColors:true,metalness:.36,roughness:.46,
      bumpMap:map,bumpScale:.009,alphaTest:.36});
    light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
  }
  if(!models.has(type))models.set(type,build(type));
  return models.get(type);
}

function validType(type){
  return Object.hasOwn(designs,type)?type:'twin';
}

// Preview objects have independent transforms but share GPU buffers with the
// in-flight batches. Both use the same dimensions and nozzle attachment point.
export function createMissile(type){
  type=validType(type);
  const [body,glow]=model(type);
  const group=new T.Group();
  const shell=new T.Mesh(body,enamel);
  shell.castShadow=shell.receiveShadow=true;
  group.add(shell,new T.Mesh(glow,light));
  group.userData.tail=designs[type].length*.5;
  return group;
}

// Maintain two instanced draws per active type even for a full salvo.
// Capacity doubles only when a larger group of that type appears.
export function createMissileFleet(root){
  const pools=new Map(), matrix=new T.Matrix4();
  const forward=new T.Vector3(0,0,-1),direction=new T.Vector3();
  const position=new T.Vector3(),one=new T.Vector3(1,1,1);
  const orientation=new T.Quaternion(),roll=new T.Quaternion();
  function variant(s){return s.child?'child':validType(s.weapon);}
  function heading(s){
    direction.set(s.vx,s.vy,s.vz);
    if(direction.lengthSq()<.000001)return direction.copy(forward);
    return direction.normalize();
  }
  function poolFor(type){
    let bucket=pools.get(type);
    if(!bucket){
      bucket={count:0,capacity:0,meshes:[]};pools.set(type,bucket);
    }
    if(bucket.count===bucket.capacity){
      bucket.capacity=Math.max(4,bucket.capacity*2);
      bucket.meshes=model(type).map((geo,i)=>{
        const item=new T.InstancedMesh(geo,i?light:enamel,bucket.capacity);
        item.instanceMatrix.setUsage(T.DynamicDrawUsage);
        item.frustumCulled=false;
        const old=bucket.meshes[i];
        if(old){
          item.instanceMatrix.array.set(old.instanceMatrix.array);
          root.remove(old);old.dispose();
        }
        root.add(item);
        return item;
      });
    }
    return bucket;
  }
  function reset(){
    for(const bucket of pools.values()){
      bucket.count=0;
      for(const m of bucket.meshes){m.count=0;m.visible=false;}
    }
  }
  function draw(shots){
    for(const bucket of pools.values())bucket.count=0;
    for(const s of shots){
      if(s.type!=='missile')continue;
      const type=variant(s),bucket=poolFor(type),spec=designs[type];
      const t=s.age||0;
      const bank=(s.side||1)*(.23+spec.spin*t+.32*sin(5.24*t));
      orientation.setFromUnitVectors(forward,heading(s)).multiply(roll.setFromAxisAngle(forward,bank));
      matrix.compose(position.set(s.x,s.y,s.z),orientation,one);
      for(const mesh of bucket.meshes)mesh.setMatrixAt(bucket.count,matrix);
      bucket.count++;
    }
    for(const {count,meshes} of pools.values())for(const m of meshes){
      m.count=count;m.visible=count>0;
      if(count)m.instanceMatrix.needsUpdate=true;
    }
  }
  function tail(s,out){
    // Roll about the centre line leaves this point invariant, including
    // between draws when the trail sampler is running at the simulation rate.
    out.set(s.x,s.y,s.z).addScaledVector(heading(s),-designs[variant(s)].length*.5);
    return root.localToWorld(out);
  }
  return {draw,reset,tail};
}
