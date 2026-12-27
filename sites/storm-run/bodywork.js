import * as T from 'three';
import {clamp, generator, smooth, track} from './track.js';

// One draw for a distant car. Weld the sub-pixel details of each material
// in chassis space, keeping the silhouette, tyre openings and livery.
export function roadModel(root) {
  root.updateMatrixWorld(true);
  const p=[],c=[],index=[],v=new T.Vector3();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {geometry,material:m}=mesh, {position}=geometry.attributes;
    const reverse=mesh.matrixWorld.determinant()<0;
    const color=m.color.clone().add(m.emissive.clone().multiplyScalar(.74));
    const cells=new Map(), ids=[];
    for(let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      const key=Math.round(v.x*16)+256*(Math.round(v.y*16)+256*Math.round(v.z*16));
      if(!cells.has(key)){
        cells.set(key,p.length/3);
        p.push(v.x,v.y,v.z);
        c.push(color.r,color.g,color.b);
      }
      ids.push(cells.get(key));
    }
    const triangles=geometry.index.array;
    for(let i=0;i<triangles.length;i+=3) {
      const a=ids[triangles[i]], b=ids[triangles[i+1]], d=ids[triangles[i+2]];
      if(a!==b&&a!==d&&b!==d)index.push(a,reverse?d:b,reverse?b:d);
    }
  });
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(c,3));
  geom.setIndex(index);
  geom.computeVertexNormals();
  return new T.Mesh(geom,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,
    metalness:.14,roughness:.37}));
}

// Object-space weathering mask. Fine bare-metal cuts and dark chipped
// edges follow a few broad scuffs, so the finish wears in patches.
export function scuffs() {
  const c=document.createElement('canvas');
  c.width=1024;c.height=512;
  const ctx=c.getContext('2d'), random=generator(175);
  ctx.fillStyle='#888';ctx.fillRect(0,0,c.width,c.height);
  for(let i=0;i<48;i++){
    ctx.save();
    ctx.translate(1024*random(),512*random());
    ctx.rotate((random()-.5)*.74);
    for(let j=0;j<23;j++){
      const x=random()*92-46, y=random()*36-18;
      ctx.lineWidth=.75+random()*3;
      ctx.strokeStyle=random()>.3?'#202020':'#f8f8f8';
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+6+Math.pow(random(),2)*96,y+random()*4-2);ctx.stroke();
    }
    ctx.restore();
  }
  const texture=new T.CanvasTexture(c);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  return texture;
}

export function crumple(shader,wear,scratches) {
  shader.uniforms.wear=wear;
  shader.uniforms.scratches={value:scratches};
  shader.vertexShader='uniform float wear; varying vec2 rashUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 p=position;
    rashUV=vec2(.27*(p.x+abs(p.z)),.62*p.y+.25*p.z);
    float impact=smoothstep(1.46,2.21,abs(p.z));
    float fold=sin(p.x*17.+p.z*4.)*.53+.47*sin(27.*p.y+p.x*14.);
    float dent=wear*wear;
    transformed.z-=sign(p.z)*impact*dent*(.09+.145*abs(p.x)+.08*fold);
    transformed.y+=impact*dent*(fold*.093+.045*p.x);
    transformed.x-=dent*sign(p.x)*smoothstep(.84,1.,abs(p.x))*(1.-smoothstep(.38,.91,abs(p.z)))*(.048+.042*fold);
  `);
  shader.fragmentShader='uniform float wear; uniform sampler2D scratches; varying vec2 rashUV;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(wear>.001){
      float mark=texture2D(scratches,rashUV).r-.5333;
      outgoingLight*=1.-.57*wear;
      outgoingLight=mix(outgoingLight,vec3(.033,.021,.016),smoothstep(.0,.37,-mark)*wear);
      outgoingLight=mix(outgoingLight,vec3(.52,.49,.47),smoothstep(.04,.35,mark)*wear);
    }
    #include <opaque_fragment>
  `);
}

// Rotate about the car's centre of mass. The ballistic arcs lose energy on
// each impact. A support height keeps the roof and flanks above the road.
export function tumble(body,shade,data) {
  const t=Math.min(2.32,data.wreckTime||0);
  const sign=data.x<0?-1:1;
  const first=t<1.24, second=t<1.92;
  const start=first?0:second?1.24:1.92, end=first?1.24:second?1.92:2.32;
  const flight=4.905*(t-start)*(end-t);
  const roll=sign*Math.PI*(first?2.08*t/1.24:second?2.08+.82*(t-start)/.68:2.9+.1*smooth(start,end,t));
  const pitch=.32*Math.sin(t*4.75)*clamp(1-t/2.32);
  body.rotation.set(pitch,-sign*.45*smooth(0,2.32,t),roll,'YXZ');
  const support=.616*Math.abs(Math.cos(roll))+.98*Math.abs(Math.sin(roll))+Math.abs(pitch)*1.34;
  const altitude=Math.max(.614+flight,support);
  body.position.set(0,-.6,0).applyQuaternion(body.quaternion);
  body.position.y+=altitude;
  shade.material.opacity=.89/(1+flight*1.55);
  shade.scale.setScalar(1+flight*.23);
  shade.rotation.z=body.rotation.y;
}

// A short ring buffer of actual rear contact points. Keep the marks at
// their original world positions even when the driver changes lock.
export function tyreMarks(scene) {
  const count=128, geom=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage);
  const order=[];
  for(let i=0;i<count;i++){
    const j=4*i;
    order.push(j,j+1,j+2,j+1,j+3,j+2);
  }
  geom.setAttribute('position',vertices);geom.setIndex(order);
  const marks=new T.Mesh(geom,new T.MeshBasicMaterial({color:0x17181c,transparent:true,
    opacity:.56,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));
  scene.add(marks);marks.frustumCulled=false;marks.renderOrder=1;
  let last=null,car=null,offset=0,size=0;
  return (g,yaw)=>{
    if(car!==g){last=null;car=g;offset=size=0;marks.visible=false;}
    if(!g.drifting||g.wrecked){last=null;return;}
    if(last&&Math.abs(g.s-last.s)<.22)return;
    const now={s:g.s, points:[]};
    for(const x of [-1,-.78,.78,1]){
      const s=g.s-1.345*Math.cos(yaw)-x*Math.sin(yaw);
      const p=track.point(s,clamp(g.x-1.345*Math.sin(yaw)+x*Math.cos(yaw),-6,6));
      p.y+=.018;now.points.push(p);
    }
    if(last&&g.s-last.s<10){
      for(let i=0;i<4;i+=2){
        const j=offset*4;
        for(let k=0;k<2;k++){
          last.points[i+k].toArray(vertices.array,(j+k)*3);
          now.points[i+k].toArray(vertices.array,(j+k+2)*3);
        }
        offset=(offset+1)%count;
        size=Math.min(count,size+1);
      }
      vertices.needsUpdate=true;geom.setDrawRange(0,size*6);marks.visible=true;
    }
    last=now;
  };
}

// Batch exhaust smoke, tyre smoke and sparks from the whole field. Every
// particle is a function of simulation time and the source car's state.
export function aftermath(scene,texture) {
  const geo=new T.BufferGeometry(), random=generator(802);
  const seeds=Array.from({length:300},()=>random());
  const points=new T.BufferAttribute(new Float32Array(1000*3),3).setUsage(T.DynamicDrawUsage);
  const tint=new T.BufferAttribute(new Float32Array(1000*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',points);geo.setAttribute('tint',tint);
  const cloud=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{disc:{value:texture}},
    vertexShader:`
      attribute vec4 tint;
      varying vec4 color;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(tint.z/max(.2,-p.z),1.,144.);
        color=vec4(mix(vec3(tint.x),vec3(1.,tint.x,.04),tint.y),
          tint.w*smoothstep(.33,1.9,-p.z));
      }`,
    fragmentShader:`
      varying vec4 color;
      uniform sampler2D disc;
      void main(){
        gl_FragColor=vec4(color.rgb,color.a*texture2D(disc,gl_PointCoord).a);
        #include <colorspace_fragment>
      }`
  }));
  scene.add(cloud);cloud.frustumCulled=false;cloud.renderOrder=8;
  let count=0;
  function emit(s,x,h,value,spark,size,opacity){
    const p=track.point(s,clamp(x,-6,6));
    points.setXYZ(count,p.x,p.y+h,p.z);tint.setXYZW(count++,value,spark,size,opacity);
  }
  function effects(car,g,yaw) {
    const {s,x,hp=100,hurt=0,wrecked,wreckTime=0}=car;
    if(Math.abs(s-g.s)>115||s-g.s< -16&&!g.lookBack)return;
    const smoke=clamp((55-hp)/42);
    const time=g.time;
    if(smoke>0){
      for(let i=0;i<30;i++){
        const age=(time*1.06+seeds[i])%1;
        const tail=wrecked?1+3*age:1.45+age*(car.speed*.41+1);
        const off=.61+age*(seeds[i+51]-.5)*2.4;
        const z=s-tail;
        emit(z,x+off,1.05+age*(wrecked?3.5:1.8)*(.67+seeds[i+77]),.023+.065*seeds[i],0,
          340+age*760,.48*smoke*(1-age));
      }
    }
    if(car===g&&!wrecked&&(g.drifting||Math.abs(g.driftSide)>.1)){
      for(let i=0;i<80;i++){
        const age=(time*2.65+seeds[i])%1;
        const sign=i%2?1:-1;
        const z=s-1.38-age*(g.speed*.24+3)-sign*.88*Math.sin(yaw);
        const off=sign*(.9+age*(seeds[i+51]-.25)*2.4)-1.345*Math.sin(yaw)-g.side*age*.14;
        emit(z,x+off,.14+age*seeds[i+99]*1.35,.53+seeds[i]*.29,0,
          260+age*820,.32*(1-age)*clamp(.28+Math.abs(g.driftSide)));
      }
    }
    const age=wrecked ? wreckTime<1.24?wreckTime:wreckTime<1.92?wreckTime-1.24:wreckTime-1.92 : .65-hurt;
    if(age>=0&&age<.54&&(wrecked||!car.impact)){
      for(let i=0;i<36;i++){
        const a=age*(.84+seeds[i]*.69),sign=i%2?1:-1;
        const height= Math.max(.045,.36+a*seeds[i+68]*4.6-6.6*a*a);
        const trail=wrecked?1.3:2.29;
        emit(s-trail-a*(1.8+8*seeds[i+120]),x+sign*(.75+seeds[i+101]*a*4),
          height,.33+.47*seeds[i+54],1,36+22*seeds[i+127],1.8*clamp(1-a*1.77));
      }
    }
  }
  return (g,yaw)=>{
    count=0;
    if(g.mode!=='menu'&&g.mode!=='help'){
      effects(g,g,yaw);
      for(const car of g.opponents)effects(car,g,0);
    }
    cloud.visible=count>0;
    if(count){
      geo.setDrawRange(0,count);points.needsUpdate=tint.needsUpdate=true;
    }
  };
}
