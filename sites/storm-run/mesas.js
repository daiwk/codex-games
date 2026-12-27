import * as T from 'three';
import {generator,smooth} from './track.js';

const {sin,cos,abs,pow,min,max,PI}=Math;

// Outcrops are sited independently along the bends. Width and length are the
// half axes of the caprock. The debris apron reaches well beyond that ledge.
// distance, cross-road offset, height, width, length, fracture pattern, yaw.
const outcrops=[
  [1655,-166,56,49,71,1,-.27], [1710,91,39,23,35,0,.16],
  [1840,-91,44,24,42,1,.09],   [1932,137,52,37,47,1,.34],
  [2010,-130,81,37,35,0,-.31],[2108,185,71,47,77,1,.18],
  [2183,-75,33,17,36,2,.07],  [2244,83,44,21,48,0,-.06],
  [2390,157,93,29,44,0,-.48], [2410,-164,88,57,81,1,.3],
  [2536,73,34,21,38,2,.03],   [2612,-92,60,26,32,0,.08],
  [2715,178,82,59,78,1,-.31],[2791,-157,60,29,49,2,.32],
  [2894,77,54,18,27,0,.02],   [2989,-91,50,20,49,1,-.18],
  [3105,164,91,42,67,0,-.19],[3154,-179,79,56,67,1,.33],
  [3265,84,36,19,45,2,-.16],  [3378,-110,50,24,33,0,.21]
];

// Further down the stage the opening formations become a shared rock library.
// Each entry gives metres from the desert start, source, cross-road offset,
// three independent scale factors, and the turn relative to the local bend.
// The placement is independent of the source order and of any other stage.
const valley=[
  // Long sight lines over a low basin.
  [1710,  0, 217, 1.33,.68,1.04,.13], [1875,  8,-190,.74,1.18,.61,.12],
  [1985,  2, 146, .80,.73,.91,-.31],  [2175, 11, -94,.64,1.31,.69,.08],
  // Broken pinnacles leading into a series of switchbacks.
  [2240,  5, 158, .91,.73,1.05,.07], [2365, 14, -77,.62,1.19,.77,-.11],
  [2435, 19,  92, .78,1.32,.74,.17], [2505,  6, -79,1.08,1.16,1.02,-.06],
  [2570,  4, 124, .72,1.17,.85,.26], [2645, 12,-169,1.02,.86,.92,.18],
  [2760, 15,  93, .79,.92,.93,.13],  [2825,  7, -82,.93,1.25,.77,-.02],
  // The canyon opens out, then narrows to a pair of offset cliff faces.
  [3020,  9, 218,1.20,.77,.91,-.18], [3105,  3,-179,1.28,.94,1.05,-.19],
  [3270, 13, 128, .97,1.22,.98,-.17],[3355,  1, -71,.84,1.13,.88,-.08],
  [3435,  2,  84, .77,1.25,1.03,-.17],[3500, 10, -69,.82,1.12,.92,.06],
  [3575, 18,  79,1.08,1.25,.9,.15],  [3655,  8,-162,1.22,.97,1.18,.24],
  // Wide terraces and an isolated fin, with a clear horizon on one side.
  [3785, 17, 222,1.33,.73,1.04,-.32],[3960,  4,-204,.61,1.45,.59,.22],
  [4060, 15,-120, .83,.66,1.26,.21], [4220,  0, 199,1.18,.84,1.17,.21],
  // Staggered gates below the storm front. Leave the last bend unobstructed.
  [4345, 11,  89,.73,1.17,.94,.02],  [4430,  6, -83,.94,1.32,1.18,.21],
  [4510,  3, 123,.89,1.12,1.08,-.29],[4590, 16,-164,1.13,.84,.96,.31],
  [4685, 19,  87,.81,1.23,1.07,-.25],[4785,  2, -85,.74,1.35,1.04,-.12],
  [4875,  7, 103,1.2,.76,.86,.19],   [4990,  5,-201,1.22,1.12,.74,-.18],
  [5140, 14, 129,.91,1.13,1.22,.29], [5290, 13,-163,.96,.71,1.04,-.12]
];

function sandstone(map){
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const mat=new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=sh=>{
    const attrs='varying vec3 rockPos,rockN;\n';
    sh.vertexShader=attrs+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      rockPos=(modelMatrix*vec4(position,1.)).xyz;
      mat3 mesaBasis=mat3(modelMatrix);
      vec3 scale2=vec3(dot(mesaBasis[0],mesaBasis[0]),dot(mesaBasis[1],mesaBasis[1]),dot(mesaBasis[2],mesaBasis[2]));
      rockN=normalize(mesaBasis*(normal/scale2));
    `);
    sh.fragmentShader=attrs+sh.fragmentShader.replace('#include <map_fragment>',`
      // Blend vertical projections. Strata continue around corners and across
      // separate fins. Tilt of the beds is independent of the apron slope.
      vec3 p=rockPos;
      float y=p.y+.009*p.z+.32*sin(p.x*.13+p.z*.072);
      vec2 w=pow(abs(rockN.xz),vec2(3.));
      float wx=(w.x+.001)/(w.x+w.y+.002);
      vec2 warp=vec2(sin(p.z*.144+p.y*.11)+.34*cos(.39*p.y),
                     .33*sin(p.x*.082+p.z*.081));
      vec3 faceA=texture2D(map,(vec2(p.z,y)+warp)*vec2(.0204,.0158)).rgb;
      vec3 faceB=texture2D(map,(vec2(p.x,y)+warp)*vec2(.0204,.0158)+vec2(.35,0.)).rgb;
      vec3 stone=mix(faceB,faceA,wx);
      vec3 grit=texture2D(map,vec2(.097*(p.x+p.z*.81),.107*(y-.37*p.z))).rgb;
      float slope=smoothstep(.29,.82,abs(rockN.y));
      stone=mix(stone,grit,.12+.59*slope);
      // Iron-rich red beds interleaved with pale ledges and dark seams.
      float stratum=sin(y*1.71+.19*p.x+.08*p.z)+.4*sin(4.51*y+.16*p.z);
      stone*=.98+.078*stratum+.34*(grit.r-.26);
      diffuseColor.rgb*=stone;
    `).replace('#include <opaque_fragment>',`
      // Skylight cools faces oriented away from the late afternoon sun.
      float shade=1.-smoothstep(-.21,.5,dot(normalize(rockN),vec3(.71,.55,-.42)));
      outgoingLight*=mix(vec3(1.20,1.12,1.04),vec3(.77,.88,1.19),shade);
      outgoingLight+=shade*vec3(.01,.012,.023)*vColor.r;
      #include <opaque_fragment>
    `).replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float haze=1.-exp(-.72*fogDensity*fogDensity*vFogDepth*vFogDepth);
        vec3 dust=mix(vec3(.432,.355,.422),vec3(.519,.437,.482),haze);
        dust=mix(dust,fogColor,.17);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,dust,haze);
      #endif
    `);
  };
  return mat;
}

// Bake occlusion into vertex colours. A coarse light-space depth pass lets a
// detached pinnacle throw its shadow across neighbouring cliffs even far
// outside the game's small moving shadow frustum.
function occlusion(pos,ix,color,sun){
  const size=sun?192:112;
  const depth=new Float32Array(size*size).fill(-1e5);
  const pts=new Float32Array(pos.length);
  let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    const u=sun?.506*x+.862*z:x,v=sun?-.477*x+.832*y+.279*z:z;
    pts[i]=u;pts[i+1]=v;pts[i+2]=sun?.718*x+.553*y-.421*z:y;
    left=min(left,u);right=max(right,u);top=max(top,v);bottom=min(bottom,v);
  }
  const scale=(size-3)/max(right-left,top-bottom);
  for(let i=0;i<pts.length;i+=3){
    pts[i]=1+(pts[i]-left)*scale;
    pts[i+1]=1+(pts[i+1]-bottom)*scale;
  }
  for(let j=0;j<ix.length;j+=3){
    const a=3*ix[j],b=3*ix[j+1],c=3*ix[j+2];
    const x=pts[a],y=pts[a+1],z=pts[a+2];
    const u=pts[b]-x,v=pts[b+1]-y,w=pts[c]-x,h=pts[c+1]-y;
    const det=u*h-v*w;
    if(abs(det)<.018)continue;
    const x0=Math.ceil(min(x,pts[b],pts[c])),x1=max(x,pts[b],pts[c]);
    const y0=Math.ceil(min(y,pts[b+1],pts[c+1])),y1=max(y,pts[b+1],pts[c+1]);
    for(let l=y0;l<=y1;l++)for(let k=x0;k<=x1;k++){
      const m=((k-x)*h-(l-y)*w)/det,n=(u*(l-y)-v*(k-x))/det;
      if(m<0||n<0||m+n>1)continue;
      const p=k+l*size;
      depth[p]=max(depth[p],z+m*(pts[b+2]-z)+n*(pts[c+2]-z));
    }
  }
  for(let i=0;i<pts.length;i+=3){
    const p=Math.round(pts[i])+size*Math.round(pts[i+1]);
    const blocked=smooth(1.1,4.9,(depth[p]-pts[i+2])*scale)*(sun?.44:.27);
    color[i]*=1-blocked;color[i+1]*=1-blocked*.88;color[i+2]*=1-blocked*.47;
  }
}

function buildOutcrop(track,spec,mat,begin){
  const [original,offset,height,rx,rz,kind,yaw]=spec;
  const s=begin+original-1800, seed=generator(831+original);
  const pos=[],rgb=[],ix=[],coarse=[],side=Math.sign(offset),angle=yaw+track.heading(s);
  const anchor=track.point(s,offset);
  anchor.y=max(track.height(s)-7,anchor.y);
  const bed=seed()*4, cap=seed()*.08+.266;
  // Vertical joints split a single sedimentary sequence into a main bluff,
  // secondary buttresses and detached needles. All share the same bedding.
  function stack(x0,z0,a,b,h,fan,rot,detail){
    const n=detail?min(152,Math.ceil(1.81*(a+b))):min(56,max(16,Math.ceil(1.52*(a+b))));
    const phase=seed()*17,power=2.3+seed()*2.45;
    const chisel=seed()*.3+.68;
    const rows=detail?[-.61,-.16,0,.066,.122,.174,.211,.257,.286,.317,.346,.377,.39,.422,.467,.514,.557,.594,.601,.625,.674,.762,.807,.851,.875,.884,.903,.948,.965,.986,.997,1]:
      [-.76,.01,.15,.282,.329,.39,.436,.527,.612,.693,.782,.855,.907,.966,.994,1];
    const start=pos.length/3,tiltX=seed()*.05-.025,tiltZ=seed()*.054-.027;
    const ca=cos(angle+rot),sa=sin(angle+rot);
    const cx=anchor.x+cos(angle)*x0-sin(angle)*z0,cz=anchor.z+sin(angle)*x0+cos(angle)*z0;
    const ring=[];
    for(let i=0;i<n;i++){
      const t=i*2*PI/n,dx=cos(t),dz=sin(t);
      const shape=pow(pow(abs(dx),power)+pow(abs(dz),power),-1/power);
      const edge=.076*sin(3*t+phase)+.063*sin(5*t-1.4*phase)+.03*sin(8*t+.5*phase);
      const joint=pow(1-abs(sin(6*t+phase+sin(4*t))),3);
      const trench=pow(1-abs(sin(13*t+phase+.81*sin(8*t))),3);
      const channel=joint*.16+trench*.079;
      const relief=shape*(1+edge-channel+.025*(seed()-.5));
      const ledge=.021*sin(4*t+phase)+.006*sin(10*t+phase);
      const notch=.132*pow(1-abs(sin(2*t+phase)),5)*joint;
      const tone=1-.32*joint-.17*trench+seed()*.093;
      const wx=cx+ca*dx*(a+fan*.57)-sa*dz*(b+fan*.57);
      const wz=cz+sa*dx*(a+fan*.57)+ca*dz*(b+fan*.57);
      const station=s+anchor.z-wz;
      const soil=track.point(station,wx-track.point(station).x).y;
      ring.push({dx,dz,relief,ledge,notch,tone,t,channel,soil});
    }
    for(let j=0;j<rows.length;j++){
      const f=rows[j],y=h*f;
      const slope=pow(1-smooth(-.143,cap+.061,f),1.2);
      const strata=(y+.15*height)/height;
      const shelf=.023*sin(strata*19+bed)+.015*sin(strata*51+2*bed);
      const taper=.073*(.75-f)+shelf+.066*(1-smooth(.53,.565,strata))+
                   .051*(1-smooth(.87,.897,strata))-.084*smooth(.944,1,f);
      const bedLight=.96+.079*sin(strata*31+bed)+.065*cos(strata*59+bed);
      for(let i=0;i<n;i++){
        const {dx,dz,relief,ledge,notch,tone,t,channel,soil}=ring[i];
        const capDamage=smooth(.813,1,f);
        const grain=(seed()-.5)*(.025+.031*capDamage+.03*slope);
        const r=relief*(1+taper+grain+.021*sin(2*t+f*11+phase))-.23*notch;
        const apron=fan*slope*(1+.103*sin(9*t+bed)+.067*sin(4*t+phase)+.046*(seed()-.5));
        const x=dx*(r*a+apron)+tiltX*y,z=dz*(r*b+apron)+tiltZ*y;
        const erode=h*(.45*ledge+.003*(seed()-.5)-notch*capDamage);
        const altitude=anchor.y+y+erode+.021*x-.013*z;
        pos.push(cx+ca*x-sa*z,altitude,cz+sa*x+ca*z);
        const dark=1-.23*(1-smooth(.22,.53,f))-.096*smooth(.95,1,f)-.41*channel;
        const toe=1-smooth(-1,9,altitude-soil);
        const lum=chisel*tone*bedLight*dark*(1-.25*toe);
        const chalk=smooth(.96,1,f)+.35*slope;
        rgb.push(lum*(1.29+chalk*.23),lum*(1.08+chalk*.41),lum*(.976+chalk*.58-.65*toe));
        if(j){
          const k=start+j*n+i,l=start+j*n+(i+1)%n;
          ix.push(k-n,k,l,l,l-n,k-n);
        }
      }
    }
    const k=pos.length/3;
    pos.push(cx,anchor.y+h,cz);rgb.push(1.33,1.24,1.16);
    for(let i=0;i<n;i++)ix.push(k,k-n+(i+1)%n,k-n+i);
    // Far meshes retain the skyline and the original normals but share a
    // reduced set of indices. No second vertex buffer or material is needed.
    const bands=detail?[0,2,4,6,9,12,15,17,19,21,23,25,27,29,31]:[0,2,4,6,8,10,12,14,15];
    for(let i=0;i<n;i+=2){
      const next=i+2>=n?0:i+2;
      for(let j=1;j<bands.length;j++){
        const upper=start+n*bands[j],lower=start+n*bands[j-1];
        coarse.push(lower+i,upper+i,upper+next,upper+next,lower+next,lower+i);
      }
      coarse.push(k,k-n+next,k-n+i);
    }
  }

  const fan=min(.57*height,max(7,(abs(offset)-rx-25)*.82));
  stack(0,0,rx,rz,height,fan,0,true);
  const buttresses=kind===1?10:7;
  for(let i=0;i<buttresses;i++){
    const t=2*PI*(i+seed()*.48)/buttresses;
    const w=.13+seed()*.22;
    const loc=.927+seed()*.188;
    const ridge=min(.98,.41+seed()*.7);
    stack(rx*loc*cos(t),rz*loc*sin(t),rx*w,rz*(w*.72+.069),height*ridge,fan*.43,.37*seed(),false);
  }
  if(kind===0){
    const h=height*(.81+.15*seed()),w=rx*(.106+.05*seed());
    stack(-side*rx*1.32,rz*.98,w,w*1.01,h,fan*.62,.37,false);
    stack(-side*rx*1.07,rz*.87,rx*.27,w*1.58,h*.41,fan*.68,-.11,false);
  }else{
    stack(side*rx*.11,rz*1.16,rx*.69,rz*.55,height*(kind===2?.49:.75),fan*.78,.25,false);
  }
  occlusion(pos,coarse,rgb,true);
  occlusion(pos,coarse,rgb,false);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingSphere();
  const distant=new T.BufferGeometry();
  for(const [key,attribute] of Object.entries(geo.attributes))distant.setAttribute(key,attribute);
  distant.setIndex(coarse);
  distant.boundingSphere=geo.boundingSphere;
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Sandstone '+s;
  mesh.matrixAutoUpdate=false;
  mesh.receiveShadow=true;
  return {mesh,near:geo,distant,anchor,s};
}

export async function makeMesas(scene,track){
  const mat=sandstone(await new T.TextureLoader().loadAsync('./assets/sandstone.webp'));
  const begin=track.stageLength??track.length/4;
  const parts=outcrops.map(spec=>{
    const part=buildOutcrop(track,spec,mat,begin);
    part.mesh.visible=false;
    scene.add(part.mesh);
    return {...part,extent:spec[4]*2.3+60};
  });
  for(const [distance,index,offset,sx,sy,sz,yaw] of valley){
    if(distance>=begin)break;
    const {anchor,near,distant,s:base}=parts[index];
    const s=begin+distance,position=track.point(s,offset);
    position.y=max(track.height(s)-7,position.y);
    const mesh=new T.Mesh(near,mat);
    mesh.name='Sandstone '+s;
    mesh.matrixAutoUpdate=false;
    mesh.matrix.makeRotationY(track.heading(base)-track.heading(s)-yaw)
      .scale(new T.Vector3(sx,sy,sz))
      .multiply(new T.Matrix4().makeTranslation(-anchor.x,-anchor.y,-anchor.z));
    mesh.matrix.premultiply(new T.Matrix4().makeTranslation(position.x,position.y,position.z));
    mesh.matrixWorldNeedsUpdate=true;
    mesh.receiveShadow=true;
    mesh.visible=false;
    scene.add(mesh);
    parts.push({mesh,near,distant,s,extent:max(sx,sz)*parts[index].extent});
  }
  return s=>{
    for(const {mesh,s:station,extent,near,distant} of parts){
      mesh.visible=station+extent>s-45&&station-extent<s+870;
      mesh.geometry=station-s<extent+208?near:distant;
      mesh.castShadow=mesh.visible&&Math.abs(station-s)<extent+35;
    }
  };
}
