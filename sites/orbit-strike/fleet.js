import * as THREE from 'three';

// Draw in the ship's transverse plane. X is across the wings, +Z faces the pilot.
// All the plating, self-lit details and flares are batched separately so copies
// of a fighter can share just three buffers, regardless of the number of parts.
const TAU = Math.PI * 2;
const BLACK = 0x101520, JOINT = 0x222934, STEEL = 0x495869, SKIN = 0x788593;
const EDGE = 0xaeb8bd, RED = 0xd93419, RED_HOT = 0xff2012, WHITE_HOT = 0xffe5ad;
const COOL = 0xbaf3ff, GOLD = 0xef8438;
const COS = Math.cos, SIN = Math.sin;
const hullMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true, metalness: .47, roughness: .52
});
const lightMaterial = new THREE.MeshBasicMaterial({
  vertexColors: true, toneMapped: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
});
const haloMaterial = new THREE.MeshBasicMaterial({
  map: makeFalloff(), vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false,
  side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false
});

function makeFalloff() {
  const n = 96, data = new Uint8Array(n*n*4);
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const r = Math.hypot((x+.5)*2/n-1, (y+.5)*2/n-1);
    const a = Math.max(0, 1-r);
    data.set([255,255,255,255*(.65*a**3 + .35*a**8)], (x+y*n)*4);
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function octagon([z,x,y,w,h,cut=.19]) {
  const a=w*.5, b=h*.5, k=Math.min(w,h)*cut;
  return [[x+a-k,y+b,z],[x-a+k,y+b,z],[x-a,y+b-k,z],[x-a,y-b+k,z],
    [x-a+k,y-b,z],[x+a-k,y-b,z],[x+a,y-b+k,z],[x+a,y+b-k,z]];
}

function circle(x,y,z,r,n) {
  const p=[];
  for (let i=0;i<n;i++) p.push([x+r*COS(TAU*i/n),y+r*SIN(TAU*i/n),z]);
  return p;
}

class Yard {
  constructor() {
    this.layers = [hullMaterial, lightMaterial, haloMaterial].map(material =>
      ({material, pos:[], rgb:[], uv:[]}));
    this.color = new THREE.Color();
    this.frame();
  }

  // Rotate around the bore axis, optionally reflecting a starboard assembly.
  frame(angle=0, mirror=1) {
    this.c=COS(angle); this.s=SIN(angle); this.m=mirror;
  }

  tri(a,b,c) {
    const {pos,rgb}=this.layer, color=this.color;
    if (this.m<0) [b,c]=[c,b];
    for (const [x,y,z] of [a,b,c]) {
      pos.push(x*this.c*this.m-y*this.s, x*this.s*this.m+y*this.c, z);
      rgb.push(color.r,color.g,color.b);
    }
  }

  quad(a,b,c,d) {
    this.tri(a,b,c);
    this.tri(a,c,d);
  }

  paint(hex,layer=0) {
    this.layer=this.layers[layer];
    this.color.setHex(hex);
  }

  cap(a,reverse=false) {
    for (let i=1; i<a.length-1; i++) {
      if (reverse) this.tri(a[0],a[i+1],a[i]);
      else this.tri(a[0],a[i],a[i+1]);
    }
  }

  skin(a,b) {
    for (let i=0; i<a.length; i++) {
      const j=(i+1)%a.length;
      this.quad(a[i],a[j],b[j],b[i]);
    }
  }

  loft(hex, ...sections) {
    this.paint(hex);
    let a=octagon(sections[0]);
    this.cap(a,true);
    for (let i=1;i<sections.length;i++) {
      const b=octagon(sections[i]);
      this.skin(a,b); a=b;
    }
    this.cap(a);
  }

  // Extrude a convex panel between two Z planes.
  panel(hex,points,z0,z1) {
    this.paint(hex);
    const a=points.map(([x,y])=>[x,y,z0]), b=points.map(([x,y])=>[x,y,z1]);
    const area = points.reduce((sum,[x,y],i) => {
      const [u,v]=points[(i+1)%points.length];
      return sum+x*v-y*u;
    },0);
    if (area<0) { a.reverse(); b.reverse(); }
    this.skin(a,b); this.cap(a,true); this.cap(b);
  }

  box(hex,x,y,z,w,h,d) {
    const a=w*.5,b=h*.5;
    this.panel(hex,[[x-a,y-b],[x+a,y-b],[x+a,y+b],[x-a,y+b]],z-d*.5,z+d*.5);
  }

  cyl(hex,x,y,z0,z1,r0,r1=r0,n=16) {
    this.paint(hex);
    const a=circle(x,y,z0,r0,n), b=circle(x,y,z1,r1,n);
    this.skin(a,b); this.cap(a,true); this.cap(b);
  }

  // A segment of a revolved housing, with an optional bevel along both rims.
  arc(hex,r,w,z,d,a0,a1,n,bevel=0,layer=0) {
    this.paint(hex,layer);
    const section = octagon([0,r,z,w,d,bevel]).filter((_,i)=>bevel || i%2===0);
    const at=t=>section.map(([radius,depth])=>[radius*COS(t),radius*SIN(t),depth]);
    let a=at(a0);
    this.cap(a);
    for (let i=1;i<=n;i++) {
      const b=at(a0+(a1-a0)*i/n);
      this.skin(b,a); a=b;
    }
    this.cap(a,true);
  }

  strut(hex,from,to,w) {
    this.paint(hex);
    const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to);
    const n=b.clone().sub(a).normalize();
    const right = new THREE.Vector3(0,0,1);
    if (Math.abs(n.z)>.95) right.set(0,1,0);
    right.cross(n).normalize().multiplyScalar(w*.5);
    const up=n.clone().cross(right);
    const section=p=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>
      p.clone().addScaledVector(right,i).addScaledVector(up,j).toArray());
    const f=section(a),g=section(b);
    this.skin(f,g); this.cap(f,true); this.cap(g);
  }

  lamp(hex,x,y,z,w,h) {
    this.paint(hex,1);
    const a=w*.5,b=h*.5;
    this.quad([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z]);
  }

  lens(hex,x,y,z,r,n=16) {
    this.paint(hex,1);
    this.cap(circle(x,y,z,r,n));
  }

  // Luminous inlays follow the angled edges of the armour.
  inlay(hex,points,z) {
    this.paint(hex,1);
    const p=points.map(([x,y])=>[x,y,z]);
    this.cap(p);
    this.cap(p,true);
  }

  halo(hex,x,y,z,w,h=w) {
    this.paint(hex,2);
    const a=w*.5,b=h*.5;
    this.quad([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z]);
    if (this.m<0) this.layer.uv.push(0,0,1,1,1,0, 0,0,0,1,1,1);
    else this.layer.uv.push(0,0,1,0,1,1, 0,0,1,1,0,1);
  }

  finish(name) {
    const group=new THREE.Group();
    group.name=name;
    for (const {material,pos,rgb,uv} of this.layers) {
      if (!pos.length) continue;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      if (uv.length) geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      if (material===hullMaterial) geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo,material));
    }
    return group;
  }
}

// Nested sleeves and a white-hot inner aperture. The glowing disc sits slightly
// in front of its steel collar, so it remains readable in a fast banking turn.
function emitter(g,x,y,z,r) {
  g.cyl(BLACK,x,y,z-2*r,z-.35*r,r,r*.94);
  g.cyl(SKIN,x,y,z-.36*r,z-.24*r,r,r*.93);
  g.cyl(RED,x,y,z-.23*r,z-.12*r,r*.84,r*.82);
  g.cyl(BLACK,x,y,z-.12*r,z,r*.8);
  g.lens(RED_HOT,x,y,z+.01,r*.67);
  g.lens(WHITE_HOT,x,y,z+.02,r*.32);
  g.halo(RED_HOT,x,y,z+.08,7*r);
  g.halo(RED_HOT,x,y,z+.1,10*r,r*.73);
}

function interceptor(g) {
  // Narrow armoured pilot cell between two forward-swept blade wings.
  g.loft(JOINT,[-4,0,.12,1.3,1.16],[-1,0,.12,2.8,2.04],[3,0,-.16,1.15,.84]);
  g.loft(SKIN,[-2,0,.85,.93,.94],[.6,0,.87,1.47,.79],[2.85,0,.24,.7,.28]);
  g.loft(STEEL,[.5,0,-.49,1.92,1.16],[3.56,0,-.57,.74,.46]);
  g.loft(BLACK,[1,0,.23,2.03,.87],[3.12,0,.06,1.65,.49]);
  g.lamp(RED_HOT,0,.06,3.13,1.43,.22);
  g.lamp(WHITE_HOT,0,.08,3.14,.87,.06);
  g.halo(RED_HOT,0,.08,3.18,4.8,1.75);
  for (const s of [-1,1]) {
    g.frame(0,s);
    g.panel(JOINT,[[.75,.52],[3.37,1.13],[4.88,-.51],[3.14,-.11],[.83,-.44]],-2.2,.44);
    g.panel(SKIN,[[.9,.67],[3.38,1.38],[4.12,.41],[2.61,.71]],-1.87,.69);
    g.panel(RED,[[2.74,.96],[3.38,1.38],[3.93,.66],[3.51,.7]],-1.9,.72);
    g.loft(STEEL,[-2,2.16,.38,1.35,1.35],[1.96,1.97,.13,1.14,1.02],[2.43,1.96,.06,.89,.83]);
    g.loft(RED,[-.62,2.14,.85,.76,.46],[1.48,2.02,.71,.54,.22]);
    g.box(BLACK,1.93,.07,2.47,.67,.54,.15);
    for (let i=-1;i<=1;i++) g.box(SKIN,1.93,.07+i*.16,2.57,.55,.05,.08);
    g.loft(JOINT,[-1.6,3.32,.72,.74,1.11],[2.61,4.34,-.56,.83,1.41],[3.5,4.61,-1.17,.49,.53]);
    g.panel(STEEL,[[3.85,.14],[4.98,-1.06],[5,-2.3],[4.4,-1.6]],.2,2.13);
    g.panel(RED,[[4.44,-.48],[4.98,-1.06],[4.99,-1.47],[4.55,-.93]],1.36,2.16);
    g.panel(SKIN,[[1.16,.55],[2.16,2.53],[2.32,2.55],[2.15,.54]],-3,-1.47);
    g.panel(RED,[[1.92,2.08],[2.16,2.53],[2.32,2.55],[2.27,2.08]],-3.04,-1.43);
    g.cyl(BLACK,3.65,-.67,-.86,3.47,.33,.23);
    emitter(g,3.65,-.67,3.82,.34);
    g.lamp(RED_HOT,4.61,-1.17,3.51,.29,.13);
  }
}

function gunship(g) {
  // A slow assault craft with paired cannons and underslung missile racks.
  g.loft(JOINT,[-5,0,0,4.65,2.88],[1,0,0,6.5,3.32],[4.4,0,-.23,3.48,2.34]);
  g.loft(STEEL,[-3,0,1.22,2.58,1.8],[2.8,0,1.48,3.66,1.44],[4.75,0,.99,2.71,.92]);
  g.loft(BLACK,[3,0,.25,3.79,1.43],[5.05,0,.24,2.91,.86]);
  g.lamp(RED_HOT,0,.28,5.06,2.69,.46);
  g.lamp(WHITE_HOT,0,.29,5.07,1.9,.1);
  g.halo(RED_HOT,0,.29,5.12,8,2.1);
  g.loft(SKIN,[2,0,-.99,2.21,1.86],[5.73,0,-.79,1.67,.72]);
  for (const s of [-1,1]) {
    g.frame(0,s);
    g.panel(JOINT,[[1.2,1.27],[5.5,1.58],[7.65,-.66],[2.08,-1.38]],-4.57,1.8);
    g.panel(STEEL,[[4.8,.69],[5.33,3.72],[6.11,4.02],[6.38,.07]],-3.75,-.56);
    g.panel(RED,[[5.18,2.99],[5.33,3.72],[6.11,4.02],[6.17,3.23]],-3.77,-.53);
    g.loft(STEEL,[-4.96,3.91,.59,3.24,3.76,.27],[2.43,4.13,.68,3.8,3.65,.28],[4,4.12,.37,3.26,2.97,.26]);
    g.loft(SKIN,[-2,3.63,1.97,2.97,1.18],[2.43,3.86,2.11,3.32,1.16],[4.37,4.11,1.39,2.76,.64]);
    g.loft(RED,[.9,3.91,2.29,3.47,1],[1.85,3.91,2.31,3.46,1.06]);
    g.box(BLACK,4.06,-1.61,.78,3.04,1.76,5.41);
    g.box(RED,4.06,-2.57,1.75,2.98,.2,3.17);
    for (let i=0;i<4;i++) for (let j=0;j<2;j++) {
      const x=3.03+.69*i, y=-1.37-.64*j;
      g.cyl(STEEL,x,y,3.47,3.64,.29,.26,8);
      g.cyl(BLACK,x,y,3.63,3.7,.18,.18,8);
      g.lens(i===0?RED_HOT:EDGE,x,y,3.72,.11,8);
    }
    g.panel(SKIN,[[5.66,1.25],[7.7,.61],[7.98,-2.52],[6.48,-1.11]],-2.1,1.32);
    g.panel(JOINT,[[6.32,.23],[7.6,-.04],[7.95,-3.79],[7.13,-2.97]],-1.84,2.18);
    g.panel(RED,[[6.81,-1.69],[7.83,-2.37],[7.89,-3.09],[6.99,-2.37]],-.74,2.2);
    g.box(BLACK,6.92,.37,1.33,1,.67,.36);
    g.lamp(RED_HOT,6.92,.39,1.53,.82,.19);
    emitter(g,4.1,.32,5.76,1.17);
  }
}

function dreadnought(g) {
  // Two stepped broadside batteries, a command island and central siege bore.
  g.loft(JOINT,[-12,0,0,15,8],[-2,0,0,19,10],[6,0,0,14,9.7]);
  g.loft(STEEL,[-11,0,3.7,9,4.5],[-4,0,4.6,12,4.3],[3,0,4,8,2.9]);
  g.loft(SKIN,[-7,0,6.8,5,2.4],[-2,0,6.7,7.1,2],[1,0,6,5.5,1]);
  g.box(BLACK,0,5.71,1.04,5.1,.72,.2);
  for (let i=-7;i<=7;i++) g.lamp(i%3?RED_HOT:WHITE_HOT,i*.31,5.76,1.18,.23,.23);
  g.box(JOINT,0,8.7,-4,.33,3.7,.63);
  g.box(EDGE,0,8.56,-4,3,.15,.5);
  g.loft(STEEL,[-9,0,-4.35,7,4.1],[3,0,-5.18,6.2,4.1],[6,0,-4.9,5,3]);
  for (const s of [-1,1]) {
    g.frame(0,s);
    g.panel(JOINT,[[4,4],[16.4,2.36],[21,0],[17,-3.4],[3,-5.5]],-8,2);
    for (let i=0;i<3;i++) {
      const x=8.25+i*4.72,y=.75-i*1.04,w=5.7-i*.5,z=8.7-i*2.37;
      g.loft(STEEL,[-9,x,y,w,6.7-i],[z-2,x,y,w,8-i],[z,x,y,w*.86,6.8-i]);
      g.loft(SKIN,[-6,x,y+3.26-i*.46,w,2.84],[z-1,x,y+3.31-i*.51,w,2.72],[z+.4,x,y+2.66-i*.48,w*.91,1.91]);
      g.loft(RED,[z-2.8,x,y+3.72-i*.52,w+.17,2.21],[z-1.38,x,y+3.72-i*.52,w+.17,2.2]);
      g.box(BLACK,x,y+.94,z+.11,w*.78,.96,.4);
      for (let j=-3;j<=3;j++) {
        g.lamp(j%2?WHITE_HOT:RED_HOT,x+j*.47,y+.94,z+.33,.34,.17);
        g.box(JOINT,x+j*.45,y-2.07+i*.36,z+.11,.21,.64,.47);
      }
      g.loft(JOINT,[z-3,x,y-.55,w*.83,2.2],[z+1.5,x,y-.55,w*.69,2.05]);
      for (const j of [-1,1]) {
        g.cyl(BLACK,x+j*.82,y-.55,z+1,z+2.66,.66,.57);
        emitter(g,x+j*.82,y-.55,z+3.17,.56);
      }
      g.box(RED,x,y-3.3+i*.57,z-2,w*.69,.51,3);
    }
    g.panel(STEEL,[[7,4.2],[10.38,8.26],[11.56,8.58],[11,.84]],-7,-3.6);
    g.box(JOINT,10.91,8,-5.2,.22,3.6,.38);
    g.lamp(RED_HOT,10.91,9.8,-4.95,.32,.29);
    g.panel(STEEL,[[18,1],[21.5,2.86],[21.2,-5.4],[20,-5.42],[18,-1]],-6,2.4);
    g.panel(RED,[[20,-2.34],[21.39,-1.67],[21.35,-3.23],[20,-3.75]],-6.1,2.46);
    g.panel(JOINT,[[6,-2],[12,-2],[10,-6.8],[7,-8.7]],-5,4);
    for (let i=0;i<5;i++) g.box(SKIN,9,-4.5-i*.46,4.11,3.1-i*.31,.21,.25);
    g.loft(SKIN,[-5,4.92,-.1,1.65,8.4],[7.35,4.92,-.1,1.93,6.3]);
    g.box(RED,5.01,-.31,7.36,.47,4.59,.19);
    // Twin scarlet pennants and a row of tracer lights above the bridge.
    g.panel(JOINT,[[4,4],[7.44,12.62],[8.88,13.18],[8.31,3.83]],-8,-2.56);
    g.panel(RED,[[4.5,5],[7.58,12.57],[8.34,12.73],[7.8,4.5]],-4,-2.45);
    g.inlay(RED_HOT,[[5.76,6.59],[7.68,11.98],[7.31,7.59]],-2.39);
    g.halo(RED_HOT,7.19,9.38,-2,3.7,8);
    for(let i=0;i<4;i++) g.lamp(WHITE_HOT,7.46,5.27+i*.43,-2.26,.61,.16);
  }

  g.frame();
  g.cyl(BLACK,0,0,4.41,7.5,5.5,4.71,32);
  g.cyl(STEEL,0,0,7.5,8.7,4.66,4,32);
  g.cyl(BLACK,0,0,8.7,8.86,3.79,3.72,32);
  g.lens(RED_HOT,0,0,8.9,3.47,32);
  g.cyl(JOINT,0,0,8.94,9.55,3.14,2.83,32);
  for (let i=0;i<16;i++) {
    g.frame(TAU*i/16);
    g.box(i%4?SKIN:RED,3.69,0,8.73,1.61,.63,1.78);
    g.lamp(RED_HOT,3.82,0,9.65,.47,.26);
  }
  g.frame();
  emitter(g,0,0,10.1,2.72);
}

// Mars. Salvaged mining vehicles with rotary cutters, steel tracks, hazard
// stripes and refractory orange armour around the open furnace chambers.
const BRASS=0xf7ad2b, RUST=0xa34b1d, SOOT=0x372828, HEAT=0xff5509, MOLTEN=0xffbd37;

function hazard(g,x,y,z,w,h) {
  g.box(BRASS,x,y,z,w,h,.16);
  for(let i=0;i<4;i++) {
    const l=x-w*.5+i*w*.25;
    g.panel(BLACK,[[l,y-h*.5],[l+w*.115,y-h*.5],
      [l+w*.24,y+h*.5],[l+w*.125,y+h*.5]],z+.081,z+.1);
  }
}

function cutter(g) {
  g.loft(SOOT,[-3.84,0,0,2.88,3.6],[1.8,0,.25,4.34,3.71],[3.18,0,.17,3.2,2.81]);
  g.loft(BRASS,[-2.85,0,1.18,2.78,2.8],[2.84,0,1.41,3.82,1.84],[3.64,0,1.24,2.73,1.07]);
  g.box(BLACK,0,.39,3.28,2.99,.89,.43);
  g.lamp(HEAT,0,.39,3.51,2.62,.48);
  for(let i=-2;i<=2;i++) g.lamp(WHITE_HOT,i*.52,.39,3.54,.39,.22);
  g.halo(HEAT,0,.39,3.56,5.82,2.32);
  hazard(g,0,-.86,3.23,2.31,.52);
  for(const s of [-1,1]) {
    g.frame(0,s);
    g.box(STEEL,2.72,.16,-.9,3.4,1.87,4.92);
    g.loft(SOOT,[-3.73,3.44,.46,2.35,4],[2.1,3.42,.18,2.61,4.36]);
    for(let i=0;i<8;i++) g.box(i%3?STEEL:SKIN,4.73,1.95-i*.53,.68,.63,.32,3.2);
    g.loft(BRASS,[-2.96,3.55,.58,2.73,4.69],[.94,3.38,.45,2.76,4.82],
      [2.46,3.49,.21,2.36,4.13]);
    g.box(RUST,3.39,.23,2.49,2.34,2.92,.4);
    g.cyl(BLACK,3.42,.21,2.1,2.96,1.38,1.22,12);
    for(let j=0;j<3;j++) {
      const z=2.96+.65*j,r=1.09-j*.31;
      g.cyl(j===1?BRASS:SKIN,3.42,.21,z,z+.57,r,r-.36,8);
      g.lens(j===2?WHITE_HOT:HEAT,3.42,.21,z+.6,r-.12,8);
    }
    g.halo(HEAT,3.42,.21,4.95,5.8);
    // Concave claws are constructed from a hinge and a tapering tooth.
    g.panel(RUST,[[2.13,-.86],[4.2,-1.61],[2.81,-3.18],[1.77,-2.61]],1.2,3.1);
    g.panel(BRASS,[[2.47,-1.54],[4.15,-1.67],[2.79,-3.16],[2.02,-2.56]],2.9,3.46);
    g.loft(EDGE,[3.38,2.38,-2.53,1.39,1.13],[4.19,1.78,-2.54,1.2,.94],
      [5.35,.87,-1.71,.23,.3]);
    g.box(SOOT,3.41,2.1,2.41,1.54,.54,.54);
    g.lamp(MOLTEN,3.41,2.11,2.71,1.17,.22);
  }
}

function bomber(g) {
  g.loft(SOOT,[-5,0,.65,7.28,3.85],[1,0,1,8,4.1],[4.52,0,1.27,4.17,2.76]);
  g.loft(BRASS,[-4.71,0,2.3,6.84,2.22],[2.62,0,2.7,6.61,2.53],[4.86,0,2.2,4.36,1.31]);
  g.box(BLACK,0,1.1,4.41,4.37,1.08,.43);
  for(let i=-3;i<=3;i++) g.lamp(i?MOLTEN:WHITE_HOT,i*.56,1.12,4.66,.4,.56);
  g.halo(HEAT,0,1.12,4.68,7,3);
  g.loft(RUST,[-4.8,0,-1.8,3.22,4.19],[2.89,0,-2.13,3.78,4.98],[4.18,0,-2.16,2.88,4.27]);
  for(let i=0;i<5;i++) {
    g.box(BLACK,0,-.69-i*.69,4.28,2.64,.46,.28);
    g.lamp(i%2?HEAT:MOLTEN,0,-.69-i*.69,4.45,2.15,.17);
  }
  for(const s of [-1,1]) {
    g.frame(0,s);
    // Armoured side pontoons and a bank of nine open bomb tubes.
    g.loft(STEEL,[-5.3,5.5,.52,4.21,5.93],[2.51,5.48,.29,4.86,6.58]);
    g.loft(BRASS,[-5.46,5.6,2.94,4.86,2.04],[2.57,5.46,2.67,4.85,2.51],
      [3.88,5.46,2.33,4.11,2.15]);
    g.loft(SOOT,[-3.93,5.34,-1.31,4.81,5.27],[3.68,5.34,-1.29,4.85,5.08]);
    hazard(g,5.38,2.39,3.88,3.74,.87);
    g.box(BRASS,7.71,-1.21,.79,.63,4.41,6.41);
    g.box(RUST,5.4,-3.81,1.56,4.79,.53,4.94);
    for(let i=0;i<9;i++) {
      const x=3.96+(i%3)*1.37,y=.07-Math.floor(i/3)*1.33;
      g.cyl(SKIN,x,y,3.61,4.1,.65,.61,8);
      g.cyl(BLACK,x,y,4.1,4.26,.51,.51,8);
      g.lens(i%3?HEAT:MOLTEN,x,y,4.27,.31,8);
      g.lens(WHITE_HOT,x,y,4.29,.12,8);
    }
    g.box(RUST,6.11,4.34,-1.29,1.97,1.14,4.1);
    for(let i=0;i<4;i++)g.box(STEEL,5.43+i*.45,4.46,-.91,.24,1.24,3.61);
  }
}

function foundry(g) {
  // A floating strip mine, with a six-sided blast furnace at the centre.
  g.loft(SOOT,[-11,0,.37,32,9.8],[.11,0,.46,42,10.5],[4,0,.43,38,9.2]);
  g.loft(RUST,[-10,0,-1,15.4,17.5],[4.24,0,0,16.4,18.7],[7.58,0,0,13.46,16.1]);
  g.box(JOINT,0,9.23,-1.6,10.6,2.46,7.4);
  g.box(BRASS,0,10.32,-1.41,12,1.08,7.2);
  for(let i=-7;i<=7;i++)g.lamp(i%2?WHITE_HOT:HEAT,.67*i,9.39,2.14,.5,.51);
  for(const s of [-1,1]) {
    g.frame(0,s);
    g.box(BLACK,14.76,.18,.8,14.55,11.55,6.94);
    g.box(RUST,21.88,.1,-2,2.74,9.17,10.5);
    for(let i=0;i<4;i++) {
      const x=9.16+i*3.72, z=6.91-i*.36;
      // Turret collars, twin hot bores and retractable ore crushers.
      g.loft(BRASS,[-7,x,3.87,3.53,5.44],[z,x,3.58,3.46,5.71,.26]);
      g.loft(RUST,[-7,x,-3.08,3.52,6.66],[z-.26,x,-3.57,3.46,6.22]);
      g.box(STEEL,x,.02,z-.33,3.55,5.84,1.2);
      g.box(BLACK,x,.12,z+.31,3,4.86,.61);
      for(const y of [-1.04,1.16]) {
        g.cyl(SKIN,x,y,z+.63,z+1.42,1.19,.96,10);
        g.cyl(BLACK,x,y,z+1.34,z+2.03,.74,.84,10);
        g.lens(HEAT,x,y,z+2.05,.61,10);
        g.lens(WHITE_HOT,x,y,z+2.07,.34,10);
        g.halo(HEAT,x,y,z+2.14,4.47);
      }
      hazard(g,x,4.6,z+.14,3,.96);
      g.box(SOOT,x,-4.62,z,2.71,2.6,.67);
      for(let j=0;j<4;j++)g.lamp(HEAT,x,-3.87-.52*j,z+.36,2.26,.28);
      g.loft(BRASS,[-3,x,-6.69,3.4,2.61],[z,x,-6.69,3.17,2.49],
        [z+1.36,x,-7.56,1.76,.78]);
      g.box(JOINT,x,6.96,-1.16,2.59,2.06,6.73);
      for(let j=0;j<4;j++) g.box(SKIN,x-.93+.62*j,7.69,-1.16,.33,1.43,6.06);
    }
    g.box(BRASS,22.64,0,2.37,1.74,9.41,5.43);
    for(let i=0;i<7;i++)g.box(STEEL,23.63,4.17-i*1.39,1.03,1.14,.81,5.16);
  }
  g.frame();
  g.cyl(SOOT,0,0,7.41,8.35,8.37,7.84,6);
  g.cyl(BRASS,0,0,8.34,9.26,7.7,7,6);
  g.cyl(BLACK,0,0,9.26,9.48,6.66,6.51,6);
  g.lens(HEAT,0,0,9.51,6.02,6);
  g.lens(MOLTEN,0,0,9.55,4.68,6);
  g.lens(WHITE_HOT,0,0,9.59,3.23,6);
  for(let i=0;i<6;i++) {
    g.frame(TAU*(i+.5)/6);
    g.loft(STEEL,[9.6,5.31,0,3.45,2.14],[10.62,5.64,0,2.87,1.52]);
    g.lamp(MOLTEN,5.45,0,10.65,1.6,.64);
  }
  g.frame();
  g.halo(HEAT,0,0,11,26);
  g.halo(MOLTEN,0,0,11.2,42,2.16);
}

// Saturn. Separated monolithic vanes orbit a faceted, luminous eye.
const NIGHT=0x211735, IRIS=0x674298, PEARL=0xb299de, VIOLET=0xbe50ff, AQUA=0x21faff;

function eye(g,r,z) {
  g.cyl(NIGHT,0,0,z-r*1.85,z-r*.14,r*.81,r,12);
  g.cyl(PEARL,0,0,z-r*.14,z,r,r*.91,12);
  g.lens(VIOLET,0,0,z+.02,r*.86,12);
  g.cyl(NIGHT,0,0,z+.04,z+r*.22,r*.76,r*.64,12);
  g.lens(AQUA,0,0,z+r*.23,r*.61,16);
  g.lens(COOL,0,0,z+r*.24,r*.44,16);
  g.panel(NIGHT,[[0,r*.58],[-r*.16,0],[0,-r*.58],[r*.16,0]],z+r*.25,z+r*.28);
  // Keep the slit silhouetted by placing the glow behind its front face.
  g.halo(AQUA,0,0,z+r*.245,r*4.71,r*2.73);
}

function shard(g) {
  g.panel(NIGHT,[[0,3.82],[-2.48,0],[0,-3.82],[2.48,0]],-2.77,1.16);
  for(const s of [-1,1]) {
    g.frame(0,s);
    g.panel(IRIS,[[0,3.77],[2.37,0],[.77,0]],1.17,1.36);
    g.panel(IRIS,[[.77,0],[2.37,0],[0,-3.77]],1.17,1.36);
    g.inlay(VIOLET,[[0,3.77],[2.37,0],[1.88,0]],1.4);
    g.panel(PEARL,[[1.29,-2.56],[1.99,-1.17],[.12,-3.69]],1.36,1.48);
    g.panel(IRIS,[[2.09,2.88],[5.34,.52],[3.43,.28]],-1.72,1.81);
    g.panel(IRIS,[[3.43,.28],[5.34,.52],[2.44,-2.11]],-1.72,1.81);
    g.panel(NIGHT,[[3.22,1.87],[5.34,.52],[3.91,.37]],1.81,2.09);
    g.panel(NIGHT,[[3.91,.37],[5.34,.52],[3.42,-1.09]],1.81,2.09);
    g.inlay(AQUA,[[2.38,2.66],[5.28,.51],[4.32,.72]],2.11);
    g.inlay(VIOLET,[[2.44,-2.11],[5.34,.52],[4.34,.07]],2.12);
    g.halo(VIOLET,4.51,.42,2.16,2.82,4.32);
  }
  g.frame();
  eye(g,1.64,2.37);
}

function scythe(g) {
  g.loft(NIGHT,[-3,0,0,2.8,8.6,.48],[1.26,0,0,7.6,6.28,.46],
    [3.23,0,0,4.62,4.16,.48]);
  for(const s of [-1,1]) {
    g.frame(0,s);
    // Paired sickles with bright bladed tips, floating apart from the hull.
    g.panel(IRIS,[[2.54,-1.62],[4.5,5.89],[7.21,1.81],[6.36,-2.34]],-3,.43);
    g.panel(PEARL,[[4.5,5.89],[7.26,1.74],[6.24,-1.63],[5.48,1.81]],.43,1.31);
    g.panel(NIGHT,[[3.15,-.72],[4.49,5.41],[5.42,1.69],[5.14,-2.76]],.48,1.44);
    g.panel(IRIS,[[5.01,1.34],[7.19,1.49],[5.98,-3.06],[3.48,-6.49]],1.44,2.86);
    g.panel(NIGHT,[[5.43,1.22],[6.75,1.29],[5.81,-3],[3.79,-5.79]],2.86,3.12);
    g.inlay(AQUA,[[5.13,1.41],[5.61,-1.21],[3.48,-6.49]],3.21);
    g.inlay(VIOLET,[[4.5,5.89],[5.31,1.82],[4.37,-.29]],3.22);
    g.panel(PEARL,[[6.26,4.73],[8.31,1.95],[7.11,-2.33],[7.65,1.23]],-.51,.46);
    g.inlay(VIOLET,[[6.26,4.73],[8.31,1.95],[7.65,1.23]],.47);
    g.lens(AQUA,5.96,.22,3.17,.42,4);
    g.halo(AQUA,5.96,.22,3.3,4.68);
  }
  g.frame();
  eye(g,2.62,4.4);
}

function oracle(g) {
  // The fixed pair of crescent horns is visible behind the two counter-
  // rotating gyroscopes. Keep the core rigid so its vertical pupil tracks us.
  for(const side of [-1,1]) {
    g.frame(0,side);
    g.panel(NIGHT,[[3.2,6.6],[16.7,11.7],[23.8,0],[14.22,-5.96]],-8.38,-3.1);
    g.panel(PEARL,[[12.1,7.22],[19.25,13.19],[23.8,0],[17.33,2.68]],-7.6,-3);
    g.panel(IRIS,[[11.55,-5.51],[23.8,0],[19.05,-13.23]],-7.8,-3.1);
    g.inlay(VIOLET,[[19.25,13.19],[23.8,0],[21.4,1.54]],-2.85);
    g.inlay(AQUA,[[19.05,-13.23],[23.8,0],[21.08,-2.09]],-2.86);
    g.panel(NIGHT,[[15.81,0],[18.88,7.21],[22.78,0],[18.88,-7.21]],-4.1,.72);
    g.lens(VIOLET,19.15,0,.78,2.09,4);
    g.lens(COOL,19.15,0,.83,1.12,4);
    g.halo(VIOLET,19.15,0,.92,12);
  }
  g.frame();
  eye(g,7.54,5.88);
  for(let i=0;i<36;i++) {
    g.frame(TAU*i/36);
    g.lamp(i%3?COOL:VIOLET,3.99,0,7.81,i%3?.71:1.15,.2);
  }
}

function gyroscope(outer) {
  const g=new Yard(), n=outer?9:6, r=outer?14.45:9.53;
  const light=outer?VIOLET:AQUA;
  for(let i=0;i<n;i++){
    g.frame(TAU*i/n);
    const a=TAU*.46/n;
    g.arc(NIGHT,r,3.14,0,4.7,-a,a,9,.19);
    g.arc(i%2?IRIS:PEARL,r,2.49,2.43,.87,-a*.97,a*.97,9,.19);
    g.arc(light,r-.53,.51,2.97,.19,-a*.93,a*.93,10,0,1);
    g.panel(NIGHT,[[r-1.65,0],[r+.57,1.97],[r+3.07,0],[r+.57,-1.97]],-2.13,3.38);
    g.inlay(light,[[r-.98,0],[r+.57,1.28],[r+2.81,0],[r+.57,-1.28]],3.41);
    g.lens(COOL,r+.52,0,3.47,.58,4);
    g.halo(light,r+.52,0,3.51,6.78);
  }
  return g.finish(outer?'orbit':'iris');
}

// These are independent, deployable assemblies exposed at half hull.
function overdrive(stage) {
  const g=new Yard();
  if(stage===2){
    for(let i=0;i<12;i++) {
      g.frame(TAU*i/12);
      g.panel(IRIS,[[15,0],[17.6,1.39],[20.33,.06],[17.6,-1.39]],-.73,1.51);
      g.inlay(AQUA,[[15.61,0],[17.6,.79],[20.33,.06],[17.6,-.79]],1.63);
      g.halo(VIOLET,17.6,0,1.81,7.61);
    }
  }else for(const sign of [-1,1]) {
    g.frame(0,sign);
    if(stage===1) {
      for(let i=0;i<4;i++) {
        const x=9+i*3.69,h=6+i*.98;
        g.box(SOOT,x,5.22+h*.5,1.3,3.43,h,4.14);
        g.box(BRASS,x,5.22+h,1.3,3.42,.89,4.13);
        for(let j=0;j<4;j++) g.lamp(j%2?HEAT:MOLTEN,x-1.15+j*.72,5.2+h*.49,3.42,.42,h*.81);
        g.halo(HEAT,x,5.2+h*.49,3.48,5.31,h*1.6);
      }
    }else {
      g.panel(RED,[[11,-1],[22,-2.91],[24.23,-12.06],[17.1,-10.6]],-3,1.29);
      g.panel(BLACK,[[13,-2],[20,-3.02],[23.81,-11.71],[16.2,-8.45]],1.3,2.56);
      g.inlay(RED_HOT,[[14,-3],[20,-3.72],[23.81,-11.71]],2.59);
      emitter(g,18.41,-6.13,5.73,2.01);
      emitter(g,21.6,-8.67,4.79,1.31);
    }
  }
  return g.finish('overdrive');
}

const designs=[
  {fighter:interceptor,heavy:gunship,boss:dreadnought},
  {fighter:cutter,heavy:bomber,boss:foundry},
  {fighter:shard,heavy:scythe,boss:oracle}
];

export function createEnemy(type,stage=0) {
  const g=new Yard();
  designs[stage][type](g);
  const result=g.finish(type);
  if(type==='boss') {
    if(stage===2)result.add(gyroscope(true),gyroscope(false));
    const phase=overdrive(stage);
    phase.visible=false;
    result.add(phase);
  }
  return result;
}

const CERAMIC=0xe3e4dd, IVORY=0xf2efe4, DULL=0xb6c0c3, TARNISH=0x80888b;
const WHITE_PANEL=[CERAMIC,0xb4bcbf,0xcfcebf,IVORY,0xa1a9ae,0xd9d8cf,0xc9ced1];

// Large rotating habitation ring. A recessed band of windows sits between two
// armoured lips and a separate rail runs around the rear of the station.
function habitat(g) {
  const step=TAU/36;
  g.arc(JOINT,38,5.8,0,6.2,0,TAU,108,.16);
  g.arc(TARNISH,42,1.12,-4.53,1.12,0,TAU,108);
  g.arc(STEEL,34,.67,3.97,.83,0,TAU,108);
  for (let i=0;i<36;i++) {
    g.frame(i*step);
    const wall=WHITE_PANEL[i%7], accent=i%6===0;
    g.arc(wall,38,6.9,.11,7,-.081,.081,3,.17);
    g.arc(accent?GOLD:DULL,41.26,.83,-1.04,2.17,-.075,.075,3);
    g.arc(BLACK,38,4.76,3.64,.41,-.08,.08,3);
    g.arc(accent?GOLD:wall,39.82,2.33,3.72,1.21,-.079,.079,3,.18);
    g.arc(TARNISH,36.49,1.84,3.65,.89,-.078,.078,3);
    g.arc(IVORY,36.2,1.03,4.07,.64,-.076,.076,3);
    for (let j=-3;j<=3;j++) {
      const lit=(i*7+j*3+11)%11;
      if (lit>2) g.lamp(lit>7?WHITE_HOT:COOL,37.99,j*.73,3.92,.31,.5);
    }
    g.box(TARNISH,40.01,0,4.39,1.52,3.45,.29);
    for (let j=-1;j<=1;j++) g.box(STEEL,40.01,j*.95,4.58,1.06,.48,.19);
    g.box(STEEL,41.66,0,-3.57,.87,.8,2.1);
    g.box(DULL,34.94,0,3.97,2.67,.47,.7);
    if (i%3===0) {
      // Cargo coupling collars interrupt the otherwise smooth wheel silhouette.
      g.loft(JOINT,[-5,38,0,9,3.6],[5,38,0,9,3.6]);
      g.loft(DULL,[-4.5,38,0,9.91,2.78],[4.63,38,0,9.91,2.78],[5.84,38,0,8.81,2.1]);
      g.box(GOLD,38,0,5.88,4.65,1.61,.23);
      g.box(STEEL,38,0,6.11,3.93,1.12,.27);
      g.lamp(COOL,38,0,6.28,2.5,.32);
      g.halo(0x54c7ff,38,0,6.41,8,6);
      g.box(STEEL,43.56,0,0,2.16,1.87,3.18);
      g.box(DULL,44.83,0,0,1.47,1.71,2.7);
      g.box(DULL,46.87,0,0,3.35,.17,.17);
      g.lamp(RED_HOT,48.54,0,.14,.47,.4);
      g.halo(RED_HOT,48.54,0,.18,3.31);
    }
  }
}

function spokes(g) {
  g.frame();
  g.arc(STEEL,16.1,2.38,-3.5,4.15,0,TAU,60,.18);
  for (let i=0;i<6;i++) {
    g.frame((i+.5)*TAU/6);
    g.arc(CERAMIC,16.1,3.14,-3.1,4.58,-.47,.47,10,.18);
    g.arc(BLACK,16.1,1.09,-.84,.32,-.43,.43,10);
    g.arc(GOLD,16.1,3.34,-3.1,4.96,-.03,.03,2,.17);
    g.frame(i*TAU/6);
    g.box(STEEL,19.5,0,-1.11,31,2.03,3.17);
    g.box(CERAMIC,19.5,0,.85,31,1.29,1.3);
    g.box(TARNISH,20,0,1.65,29,.61,.53);
    for (const sign of [-1,1]) {
      g.box(DULL,20,sign*2.69,2,29.6,.59,.68);
      for (let k=0;k<8;k++) {
        const y=k%2?2.69:.35;
        g.strut(TARNISH,[6+k*3.6,sign*y,1.75],[9.6+k*3.6,sign*(3.04-y),1.75],.32);
      }
      g.strut(CERAMIC,[6,sign*1.3,9],[19,sign*2.67,2],.65);
      g.strut(STEEL,[7,sign*1.3,-10],[34,sign*2.61,-1.5],.6);
    }
    g.box(DULL,28.64,0,1.99,4.82,5.81,2.12);
    g.box(STEEL,28.64,0,3.12,3.64,4.77,.45);
    for (let j=-2;j<=2;j++) g.box(IVORY,28.64,j*.88,3.43,3.2,.59,.34);
    g.box(GOLD,31.43,0,2.09,.68,5.75,2.17);
    g.box(CERAMIC,14.64,0,2.14,2.25,5.66,1.48);
  }
}

function dockingHub(g) {
  g.frame();
  // Modules taper out from the central drum towards the pressurised dock.
  for (const [z0,z1,r0,r1,hex] of [
    [-31,-28,1.8,3.2,DULL],[-28,-21,3.15,3.15,CERAMIC],
    [-21,-17,4.5,4.5,STEEL],[-17,-12,4.26,6.7,DULL],
    [-12,-8,6.25,6.25,JOINT],[-8,7,7,7,TARNISH],
    [7,9,7.5,7.5,IVORY],[9,12,7,6,JOINT],
    [12,13,6.25,6.25,GOLD],[13,17,6,4,CERAMIC],
    [17,19,4,4,STEEL],[19,20,4.85,4.85,DULL],
    [20,24,3.91,3.91,JOINT],[24,25.5,4.55,4.55,IVORY],
    [25.5,26,4.1,3.81,GOLD],[26,26.2,3.6,3.6,BLACK],
    [26.2,26.4,2.6,2.6,STEEL],[26.4,26.5,2.1,2.1,BLACK]
  ]) g.cyl(hex,0,0,z0,z1,r0,r1,32);

  for (let i=0;i<12;i++) {
    g.frame(TAU*i/12);
    g.cyl(WHITE_PANEL[i%7],7.51,0,-7.9,6.08,1.61,1.61,8);
    g.cyl(DULL,7.51,0,6.08,7.2,1.61,1.02,8);
    g.cyl(STEEL,7.51,0,7.21,7.54,.81,.81,8);
    g.box(CERAMIC,6.45,0,10.6,1,1.64,3);
    g.box(i%2?DULL:STEEL,3.99,0,22,1.1,1.39,3.67);
    g.lamp(COOL,3.14,0,26.3,.3,.96);
    if (i%3===0) {
      g.box(DULL,6.67,0,15.82,1.43,1.7,8.51);
      g.box(GOLD,6.67,0,17.95,1.54,1.81,.81);
      g.strut(TARNISH,[5,0,15],[10,0,20],.62);
      g.box(CERAMIC,9.74,0,20.1,2.46,1.22,1.9);
      g.lamp(COOL,9.74,0,21.08,1.61,.58);
      g.halo(0x6ddfff,9.74,0,21.25,5.35);
    }
  }
  g.halo(0x6fdcff,0,0,26.58,13);
}

function solarArrays(g) {
  for (const sign of [-1,1]) {
    g.frame(.26,sign);
    g.box(TARNISH,24,0,-22.13,44,.91,1.02);
    for (let j=0;j<4;j++) {
      const x=14.3+9.5*j;
      g.box(DULL,x,0,-22,8.89,14.21,.39);
      g.box(0x182a44,x,0,-21.99,8.58,13.77,.51);
      g.box(GOLD,x,0,-21.68,8.94,.44,.33);
      for (let k=-3;k<=3;k++) {
        if (k===0) continue;
        g.box(k%2?0x324e78:0x223c5a,x,k*2.09,-21.94,8.27,1.86,.63);
      }
      g.box(TARNISH,x,0,-21.51,.15,13.89,.13);
    }
  }
}

export function createStation() {
  const g=new Yard();
  habitat(g);
  spokes(g);
  dockingHub(g);
  solarArrays(g);
  return g.finish('Kepler relay');
}
