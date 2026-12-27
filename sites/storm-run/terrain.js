import * as T from 'three';

const layers=['rocky_terrain','rocky_terrain_02','dry_ground_rocks','terrain_red_01'];
const labels=['bed','meadow','earth','talus'];
export async function loadSoils(loader) {
  const maps={};
  await Promise.all(layers.flatMap((layer,i)=>['diff','nor_gl','ao'].map(async (kind,k)=>{
    const map=await loader.loadAsync('./assets/'+layer+'_'+kind+'.webp');
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=k===0?4:2;
    if(k===0)map.colorSpace=T.SRGBColorSpace;
    maps[labels[i]+['Color','Normal','Occlusion'][k]]={value:map};
  })));
  return maps;
}

// Each area uses scans at four scales: bedrock, grassland, eroded soil and
// loose stones. The same terrain weights control albedo, occlusion and normal.
export function terrainMaterial(soils,ao) {
  const mat=new T.MeshLambertMaterial({map:soils.earthColor.value,normalMap:soils.earthNormal.value,side:T.DoubleSide});
  mat.onBeforeCompile=sh=>{
    const samplers={...soils};
    delete samplers.earthColor; delete samplers.earthNormal;
    if(ao)samplers.plantAO={value:ao};
    Object.assign(sh.uniforms,samplers);
    const declarations=Object.keys(samplers).map(n=>'uniform sampler2D '+n+';').join('\n');
    const paths=`
      varying vec3 soil;
      varying vec3 slope;
      varying vec3 terrainPos;
    `;
    sh.vertexShader=paths+'attribute vec3 groundData;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      soil=groundData;
      slope=normal;
      terrainPos=position;
    `);
    sh.fragmentShader=paths+declarations+`
    float hashGround(vec2 p) {
      vec3 u=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      u+=dot(u,u.yzx+33.33);
      return fract((u.x+u.y)*u.z);
    }
    float dirtNoise(vec2 uv) {
      vec2 i=floor(uv),f=fract(uv);
      f=f*f*(3.-2.*f);
      return mix(mix(hashGround(i),hashGround(i+vec2(1,0)),f.x),
        mix(hashGround(i+vec2(0,1)),hashGround(i+vec2(1,1)),f.x),f.y);
    }
    `+sh.fragmentShader.replace('#include <map_fragment>',`
      float x=vMapUv.x, s=vMapUv.y;
      float forest=soil.x, desert=soil.y;
      float plain=clamp(1.-forest-desert,0.,1.);
      float steep=1.-abs(normalize(slope).y);
      float wall=smoothstep(.10,.38,steep);
      float side=sign(x);
      vec2 p=vec2(x+side*terrainPos.y*.32,s+terrainPos.y*.14);
      float large=dirtNoise(p*.060);
      float mid=dirtNoise(p*.32);
      float small=dirtNoise(p*1.21);
      float pattern=large*.48+mid*.31+small*.21;
      vec2 warp=vec2(mid,small)*.21+vec2(large,-large)*.52;
      vec2 a=(p+warp)*vec2(.047,.031);
      vec2 b=(p+.7*warp)*.027;
      vec2 c=p*.193;
      vec2 d=p*.355;
      vec3 rockCol=texture2D(bedColor,a).rgb;
      vec3 grassCol=texture2D(meadowColor,b).rgb;
      vec3 earthCol=texture2D(map,c).rgb;
      vec3 stoneCol=texture2D(talusColor,d).rgb;
      float offset=abs(x)-6.;
      float shoulder=1.-smoothstep(.2,1.85,offset+small*.65);
      float veins=pattern+.34*(stoneCol.r-.13)+.26*(rockCol.g-.1);
      float outcrop=smoothstep(.47,.77,veins+.48*wall+.10*steep-.11*desert-.15*plain);
      float stones=smoothstep(.48,.71,.28*small+.23*large+.49*mid+.28*shoulder);
      float turf=smoothstep(.26,.53,veins-.19*wall);
      // The bedrock scan has earthen red tones. Neutralise these for granite
      // and keep the oxidised hues on sandstone in the desert section.
      vec3 granite=vec3(dot(rockCol,vec3(.34,.44,.22)))*vec3(.96,1.01,1.055);
      rockCol=mix(granite,rockCol*vec3(1.86,1.17,.71),desert);
      grassCol*=mix(vec3(2.38,1.44,.77),vec3(1.36,1.81,1.41),forest);
      earthCol*=mix(vec3(.75,1.,.84),vec3(1.32,.79,.51),desert);
      stoneCol*=mix(vec3(.86,1.17,1.30),vec3(1.65,1.08,.80),desert);
      vec4 weights;
      float stone=clamp(stones+shoulder*.41,0.,1.);
      float grass=clamp((forest*.97+plain*.84)*turf*(1.-shoulder),0.,1.);
      float ledge=outcrop*(1.-shoulder);
      weights.x=ledge;
      weights.y=(1.-ledge)*grass;
      weights.z=(1.-ledge)*(1.-grass)*(1.-stone);
      weights.w=(1.-ledge)*(1.-grass)*stone;
      vec4 cavities=vec4(texture2D(bedOcclusion,a).r,texture2D(meadowOcclusion,b).r,
        texture2D(earthOcclusion,c).r,texture2D(talusOcclusion,d).r);
      float occ=mix(.12,1.,pow(dot(cavities,weights),1.28));
      vec3 blended=rockCol*weights.x+grassCol*weights.y+earthCol*weights.z+stoneCol*weights.w;
      blended*=mix(vec3(1.24,1.33,1.24),vec3(2.5,2.23,1.98),desert);
      float grain=clamp(.51+stoneCol.r*2.65+earthCol.g*1.39,.47,1.42);
      diffuseColor.rgb=blended*occ*soil.z*mix(.67,1.36,large)*mix(1.,grain,.69);
      diffuseColor.rgb*=mix(1.,.63,shoulder*(1.-smoothstep(.01,.53,offset)));
      ${ao?`
      float band=clamp(floor((s+200.)/3200.),0.,6.);
      vec2 aoUV=vec2((band+clamp(x/128.+.5,.003,.997))/7.,((s+200.-band*3200.)*2.5+96.)/8192.);
      vec2 aoBasis=vMapUv*vec2(1./896.,2.5/8192.);
      diffuseColor.rgb*=mix(.18,1.,textureGrad(plantAO,aoUV,dFdx(aoBasis),dFdy(aoBasis)).r);
      `:''}
    `).replace('#include <normal_fragment_maps>',`
      vec3 detailN=(texture2D(bedNormal,a).xyz*weights.x+texture2D(meadowNormal,b).xyz*weights.y
        + texture2D(normalMap,c).xyz*weights.z+texture2D(talusNormal,d).xyz*weights.w)*2.-1.;
      detailN.xy=detailN.xy*1.27+(texture2D(talusNormal,d).xy-.5)*.59;
      normal=normalize(tbn*detailN);
    `);
  };
  return mat;
}
