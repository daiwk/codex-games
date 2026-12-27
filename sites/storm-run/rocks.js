// Roadside geology. Scan sources and build instructions are in tools/rocks-sources.md.
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {generator, clamp} from './track.js';
import {groundSampler} from './vegetation.js';

const {sin,cos,min,max,abs,PI}=Math;
const layers=['strata','crag','block','shale'];
const span=80;

async function library() {
  const loader=new THREE.TextureLoader();
  const model=new GLTFLoader().loadAsync('./assets/rocks-outcrop.glb');
  return Promise.all(layers.map(async id=>{
    const [map,normalMap,arm]=await Promise.all(['diff','nor_gl','arm'].map(async channel=>{
      const texture=await loader.loadAsync('./assets/rocks-'+id+'-'+channel+'.webp');
      texture.flipY=false;
      texture.anisotropy=channel==='diff'?4:2;
      return texture;
    }));
    map.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshStandardMaterial({
      map,normalMap,aoMap:arm,roughnessMap:arm,roughness:1,
      normalScale:new THREE.Vector2(1.14,1.14),vertexColors:true,
      aoMapIntensity:1.16,envMapIntensity:.3
    });
    const modelRoot=(await model).scene;
    const meshes=['Near','Far'].map(suffix=>{
      const geo=modelRoot.getObjectByName(id+suffix).geometry;
      geo.computeBoundingBox();
      const size=geo.boundingBox.getSize(new THREE.Vector3());
      geo.center();
      geo.scale(1/size.x,1/size.y,1/size.z);
      // Deepen self-shadow where the undersides meet the ground.
      const {position}=geo.attributes;
      const values=new Float32Array(position.count*3);
      for(let i=0;i<position.count;i++){
        const v=.34+.66*THREE.MathUtils.smoothstep(position.getY(i),-.45,.18);
        values.fill(v,3*i,3*i+3);
      }
      geo.setAttribute('color',new THREE.BufferAttribute(values,3));
      geo.computeBoundingSphere();
      return geo;
    });
    return {material,meshes};
  }));
}

export async function makeRocks(scene,track) {
  const maps=library(), plans=new Map(), active=new Map();
  const dummy=new THREE.Object3D(), up=new THREE.Vector3(0,1,0);
  const granite=new THREE.Color(.90,1.24,1.88);
  const sandstone=new THREE.Color(2.23,.92,.54);
  const rng=generator(99554);
  const rand=(a,b)=>a+(b-a)*rng();

  // Keep compact placement records for the full course so the ground shadow
  // atlas is stamped once, even when a race is restarted at a different stage.
  const stride=12;
  for(let start=-span;start<track.length+320;start+=span) {
    const plan=[];
    function place(id,s,x,width,height,depth,yaw,lift,bank) {
      plan.push(id,s,x,width,height,depth,yaw,lift,bank,rand(.75,1.18),
        id>1?rand(-.22,.22):0,id>1?rand(-.2,.2):0);
    }

    for(const sign of [-1,1]) {
      function fragment(s,r,size,angle,small=false) {
        const x=sign*max(r,6.75+size*.86);
        const height=small?size*rand(.23,.47):size*rand(.43,.88);
        place(small?3:2,s,x,size*rand(.59,.95),height,size,angle,
          height*(small?.18:rand(-.07,.16)),small?.86:.36);
      }

      // Overlap the two different exposed rock faces along the rising side
      // of a cutting. Fit their height to the measured rise, leaving the
      // opposite side of each valley open to the sky.
      for(let i=0;i<5;i++) {
        const s=start+(i+rand(.15,.85))*16;
        const dry=max(0,1-abs(track.zone(s)-1));
        const rise=track.point(s,sign*24).y-track.point(s,sign*10).y;
        const vein=sin(s*.033+sign*1.7)+.49*cos(s*.078-sign);
        if(rise<3.25 || vein<-.87)continue;
        const depth=rand(11,16), width=rand(19,28)*(1-.16*dry);
        const r=rand(10,13)+depth*.5;
        const y0=track.point(s,sign*(r-.5*depth)).y;
        const height=min(15,max(6,rise*rand(.91,1.25)+2.5));
        place(rng()<.52?0:1,s,sign*r,width,height,depth,-sign*rand(1.32,1.57),
          y0+height*.32,0);
        // Jointed fragments and loose talus accumulate at the foot of the face.
        const yaw=rand(-.45,.45);
        for(let j=0;j<8;j++){
          const size=rand(1.2,6.4)*(1+.13*dry);
          fragment(s+rand(-10,10),r-depth*.36+rand(-2.5,2),size,
            yaw+rand(-.84,.84)+(j%3)*PI*.68);
        }
      }

      // Eroded ledges and weathered piles. Each cluster shares a bedding
      // direction, with smaller fragments moving downhill towards the verge.
      for(let i=0;i<7;i++) {
        const s=start+rng()*span, z=track.zone(s), dry=max(0,1-abs(z-1));
        const plain=max(0,1-abs(z-2));
        if(rng()<.13+.77*plain)continue;
        const r=rand(11.5,36), heading=rand(-PI,PI);
        const size=rand(1.4,5.6)*(1+dry*.50)*(1-plain*.73);
        for(let j=0;j<6;j++) {
          const d=j===0?0:rand(.22,1.37);
          fragment(s+sin(j*2.4)*d*size,r+cos(j*2.4)*d*size,
            size*(1-.53*d),heading+rand(-.6,.6)+(j%2)*PI);
        }
        for(let j=0;j<10;j++){
          fragment(s+rand(-1.5,1.5)*size,r+rand(-1.8,.8)*size,
            rand(.09,.37)*size,rand(-PI,PI),true);
        }
      }
      for(let i=0;i<21;i++) {
        const s=start+span*rng(),r=6.88+6.2*rng()**1.6;
        const plain=max(0,1-abs(track.zone(s)-2));
        if(rng()<.71*plain)continue;
        const size=rand(.18,.85)*min(1,(r-6)*.32);
        for(let j=0;j<8;j++){
          fragment(s+rand(-2,2),r+rand(-.7,.7),size*rand(.27,1.1),rand(-PI,PI),true);
        }
      }
    }

    plans.set(start,new Float32Array(plan));
  }

  const libraryData=await maps;
  function build(start) {
    const batches=[], plan=plans.get(start);
    const surface=groundSampler(track,start-20);
    const items=layers.map(()=>[]);
    for(let i=0;i<plan.length;i+=stride) {
      const id=plan[i],s=plan[i+1],x=plan[i+2];
      const {point,normal}=surface(s,x);
      const dry=max(0,1-abs(track.zone(s)-1));
      const tone=granite.clone().lerp(sandstone,dry);
      tone.multiplyScalar(plan[i+9]*(id===3?1.52:1));
      dummy.position.copy(point);
      // Faces rise from the measured toe of the slope. Loose fragments sit
      // on their own terrain triangle, including small bumps at the shoulder.
      dummy.position.y=id<2?plan[i+7]:point.y+plan[i+7];
      dummy.scale.set(plan[i+3],plan[i+4],plan[i+5]);
      dummy.rotation.set(0,-track.heading(s)+plan[i+6],0,'YXZ');
      if(id>1) {
        const axis=up.clone().lerp(normal,plan[i+8]).normalize();
        dummy.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(up,axis));
        dummy.rotateX(plan[i+10]);
        dummy.rotateZ(plan[i+11]);
      }
      dummy.updateMatrix();
      items[id].push([dummy.matrix.clone(),tone,s]);
    }

    function batch(list,id,offset,length) {
      if(!list.length)return;
      const {material,meshes}=libraryData[id];
      const mesh=new THREE.InstancedMesh(meshes[0],material,list.length);
      mesh.name='Outcrop '+layers[id]+' '+offset;
      list.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color);
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow=true;
      mesh.visible=false;
      scene.add(mesh);
      batches.push({mesh,start:offset,length,id,meshes});
    }
    items.forEach((list,id)=>{
      if(id<2)return batch(list,id,start,span);
      const half=span*.5;
      batch(list.filter(o=>o[2]<start+half),id,start,half);
      batch(list.filter(o=>o[2]>=start+half),id,start+half,half);
    });
    return batches;
  }

  // Only instantiate neighbouring 80 m sections. Mesh disposal releases
  // instance buffers while leaving shared scan geometries and materials intact.
  let previous;
  function update(s) {
    const section=Math.floor(s/span)*span;
    if(section!==previous) {
      previous=section;
      const first=section-2*span, last=section+7*span;
      for(const [start,batches] of active) {
        if(start>=first&&start<=last)continue;
        for(const {mesh} of batches) {
          scene.remove(mesh);
          mesh.dispose();
        }
        active.delete(start);
      }
      for(let start=first;start<=last;start+=span)
        if(plans.has(start)&&!active.has(start))active.set(start,build(start));
    }
    for(const batches of active.values())for(const {mesh,start,length,id,meshes} of batches) {
      const d=start-s;
      mesh.visible=d>-length-18 && d<(id===3?82:id===2?275:410);
      if(!mesh.visible)continue;
      mesh.geometry=meshes[d>-length-2&&d<(id===3?13:id===2?44:90)?0:1];
      mesh.castShadow=id<3&&d<48;
    }
  }
  const stamped=new WeakSet();
  update.stampAO=atlas=>{
    const stamp=atlas?.userData?.stamp;
    if(!stamp||stamped.has(atlas))return;
    stamped.add(atlas);
    for(const plan of plans.values())for(let i=0;i<plan.length;i+=stride) {
      const id=plan[i],s=plan[i+1],x=plan[i+2],width=plan[i+3],depth=plan[i+5];
      if(id<2) {
        for(const j of [-1,0,1])stamp(s+j*width*.28,x,width*.36,.52);
      } else if(depth>.17)stamp(s,x,.14+.67*depth,.82);
    }
    atlas.needsUpdate=true;
  };
  return update;
}
