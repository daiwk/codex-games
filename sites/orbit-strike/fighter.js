import * as T from 'three';

// Local airframe coordinates are in metres, with the nose pointing down -Z.
const TAU = Math.PI * 2;
const colorways = [
  { number:'07', shell:0xd2d8db, inlay:0x8895a2, paint:0xff4414, trim:0xffb121, ink:'#111e2a', jet:0x098bff },
  { number:'12', shell:0x2161c7, inlay:0x153265, paint:0xcde9ff, trim:0x03e5ff, ink:'#e6f2ff', jet:0x373eff },
  { number:'29', shell:0xda2028, inlay:0x8a1721, paint:0x1b2432, trim:0xffb731, ink:'#f5e9d7', jet:0xff3616 },
  { number:'34', shell:0xffb017, inlay:0xf16707, paint:0x303335, trim:0x70ebff, ink:'#13171b', jet:0x0eaeff },
  { number:'48', shell:0xf7f4d6, inlay:0x159b93, paint:0x00525f, trim:0x71fff0, ink:'#023438', jet:0x05efd9 },
  { number:'55', shell:0x523580, inlay:0x2f2254, paint:0xaabbd5, trim:0xef92ff, ink:'#e7eafd', jet:0x882afe },
  { number:'61', shell:0x63814a, inlay:0x384833, paint:0xd28f1b, trim:0xffc864, ink:'#f4edce', jet:0xff671d },
  { number:'76', shell:0xf2f6fc, inlay:0xa06719, paint:0xf8bd49, trim:0xffe5a3, ink:'#543312', jet:0xff9731 },
  { number:'90', shell:0xe3152c, inlay:0x82101e, paint:0x151c29, trim:0xff6b34, ink:'#fff5df', jet:0xff1a23 },
];
const alloy = 0x8993a0, graphite = 0x252e38, steel = 0x4a5768, black = 0x10151c;

function texture(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new T.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

// Panel joints, inspection covers, screws and dust in the paint. All three
// ships share the same tile in world units, even across bevels and tapers.
let plating, halo;
function panelMap() {
  if (plating) return plating;
  plating = texture(1024, (g, n) => {
    let seed = 39291;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    g.fillStyle = 'white'; g.fillRect(0, 0, n, n);
    for (let x = 0; x < n;) {
      const w = Math.min(n - x, 78 + Math.floor(random() * 155));
      for (let z = 0; z < n;) {
        const d = Math.min(n - z, 92 + Math.floor(random() * 223));
        const a = 173 + random() * 82 | 0;
        g.fillStyle = 'rgb(' + [a, a, a] + ')'; g.fillRect(x, z, w, d);
        g.strokeStyle = '#242424'; g.lineWidth = 4;
        g.strokeRect(x, z, w, d);
        g.fillStyle = '#fff'; g.fillRect(x+2, z+2, w-4, 2);
        g.fillRect(x+2, z+2, 2, d-4);
        for (let j=12; j<w; j+=34) {
          g.fillStyle='#454545'; g.fillRect(x+j, z+7, 4, 4);
        }
        if (w>78 && d>100 && random()>.34) {
          g.lineWidth=3; g.beginPath(); g.roundRect(x+9,z+11,45,66,6); g.stroke();
          g.fillStyle='#494949'; g.fillRect(x+16,z+20,6,17);
          g.fillRect(x+16,z+48,6,17); g.fillRect(x+39,z+41,11,5);
          for (let j=0; j<4; j++) g.fillRect(x+13,z+83+j*3,20+random()*17,1.7);
        }
        if(w>115 && d>110 && random()>.58) {
          g.fillStyle='#232323';
          for(let k=0;k<5;k++) g.fillRect(x+w-51,z+d-11-k*8,36,5);
        }
        // Streaks of oxidised metal radiate from panel corners.
        const soil=g.createLinearGradient(0,z,0,z+d*.67);
        soil.addColorStop(0,'rgba(18,18,18,.57)');
        soil.addColorStop(1,'rgba(18,18,18,0)');
        g.fillStyle=soil;
        for(let j=0;j<9;j++) g.fillRect(x+random()*w,z+3,2+random()*8,d*.65*random());
        z += d;
      }
      x += w;
    }
    for (let i=0; i<6400; i++) {
      g.fillStyle='rgba(31,31,31,'+random()*.27+')';
      g.fillRect(random()*n, random()*n, random()*4, random()**4*75+3);
    }
    const pixels = g.getImageData(0,0,n,n);
    for (let i=0; i<pixels.data.length; i+=4) {
      const c = pixels.data[i] + (random()-.5)*44;
      pixels.data[i] = pixels.data[i+1] = pixels.data[i+2] = c;
    }
    g.putImageData(pixels,0,0);
  });
  plating.wrapS = plating.wrapT = T.RepeatWrapping;
  return plating;
}

function markings(livery) {
  const t = texture(512, g => {
    g.fillStyle=livery.ink;
    g.textAlign='center';
    g.font='italic 1000 262px "Arial Black", Arial, sans-serif';
    g.fillText(livery.number,250,219);
    for (const x of [176, 317]) g.clearRect(x,0,8,244);
    g.fillRect(75,233,356,8);
    // Fleet chevron, rescue arrow and service stencils.
    g.fillStyle='white'; g.beginPath();
    for (const [x,y] of [[16,388],[102,425],[121,422],[140,425],[226,388],[209,419],[121,465],[33,419]]) g.lineTo(x,y);
    g.fill();
    g.beginPath(); g.moveTo(90,413); g.lineTo(121,325); g.lineTo(152,413);
    g.lineTo(121,389); g.fill();
    g.font='900 38px Arial, sans-serif'; g.fillText('DANGER',376,382);
    g.fillRect(287,393,182,7); g.fillRect(287,321,182,7);
    g.font='700 16px monospace'; g.fillText('JET EXHAUST',376,421);
    for(let j=0; j<8; j++) g.fillRect(291+j*22,438,9,27);
  });
  t.colorSpace=T.SRGBColorSpace;
  return t;
}

// A long axis loft made of chamfered cross sections. Each station provides
// [z, half-width, roof height, keel height, x centre].
function loft(stations, flat=.68, chamfer=.24) {
  const p=[], idx=[];
  for (const [z,w,h,b,x=0] of stations) {
    const a=(h-b)*chamfer, f=w*flat;
    p.push(x+f,h,z, x-f,h,z, x-w,h-a,z, x-w,b+a,z, x-f,b,z, x+f,b,z, x+w,b+a,z, x+w,h-a,z);
  }
  const end=(stations.length-1)*8;
  for (let j=0; j<end; j++) {
    const k=j%8===7 ? j-7 : j+1;
    idx.push(j,k,j+8, k,k+8,j+8);
  }
  for (let j=1; j<7; j++) idx.push(0,j+1,j,end,end+j,end+j+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3)); geo.setIndex(idx);
  const flatGeo=geo.toNonIndexed();
  flatGeo.computeVertexNormals();
  return flatGeo;
}

// Assemble material batches directly, including mirrored geometry. Project the
// panel tile along the dominant local face normal of each triangle.
function makeMaterials(palette) {
  const map = panelMap();
  const painted = new T.MeshStandardMaterial({vertexColors:true, map, metalness:.41, roughness:.67, roughnessMap:map, bumpMap:map, bumpScale:.031});
  const metal = new T.MeshStandardMaterial({vertexColors:true, map, metalness:.74, roughness:.56, roughnessMap:map, bumpMap:map, bumpScale:.013});
  const glass = new T.MeshStandardMaterial({vertexColors:true, metalness:.78, roughness:.108, emissive:0x010410, envMapIntensity:1.4});
  const lamp = new T.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  const decal = new T.MeshStandardMaterial({vertexColors:true, map:markings(palette), alphaTest:.45, side:T.DoubleSide, metalness:.16, roughness:.52});
  return {painted,metal,glass,lamp,decal};
}

function builder(root, palette, engineX, materials=makeMaterials(palette)) {
  const {painted,metal,lamp,decal}=materials;
  const groups = new Map();
  let side=1, frame=new T.Matrix4();
  function place(geo, hex, material=painted, rect) {
    geo.applyMatrix4(frame);
    if (side<0) geo.scale(-1,1,1);
    const g=geo.index ? geo.toNonIndexed() : geo;
    const {position:p,normal:n,uv}=g.attributes;
    const color=new T.Color(hex);
    if (!groups.has(material)) groups.set(material,{position:[],normal:[],color:[],uv:[]});
    const out=groups.get(material);
    for (let i=0; i<p.count; i+=3) {
      const a=Math.abs(n.getX(i)), b=Math.abs(n.getY(i)), c=Math.abs(n.getZ(i));
      for (let j=0; j<3; j++) {
        const k=i+(side<0 ? 2-j : j);
        const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
        out.position.push(x,y,z);
        out.normal.push(n.getX(k),n.getY(k),n.getZ(k));
        // Bake cavity occlusion into the panel corners and brown the hot
        // ceramic by the nozzles. Keep lettering and emitters independent.
        const exposed = material===painted || material===metal;
        const dx=Math.abs(Math.abs(x)-engineX);
        const wear = exposed ? Math.max(0,Math.min(1,(z-1.33)/1.45))*Math.max(0,Math.min(1,2.21-1.53*dx)) : 0;
        const shade = exposed ? 1-.34*Math.max(0,Math.min(1,.48-y)) : 1;
        out.color.push(color.r*shade*(1-.32*wear),color.g*shade*(1-.43*wear),color.b*shade*(1-.52*wear));
        if (rect) out.uv.push(rect[0]+uv.getX(k)*rect[2],rect[1]+uv.getY(k)*rect[3]);
        else out.uv.push((a>b && a>c ? y : x)*.235, (c>a && c>b ? y : z)*.235);
      }
    }
  }
  function finish() {
    for (const [mat,attrs] of groups) {
      const geo=new T.BufferGeometry();
      for (const [attr,data] of Object.entries(attrs)) geo.setAttribute(attr,new T.Float32BufferAttribute(data, attr==='uv'?2:3));
      const mesh=new T.Mesh(geo,mat);
      mesh.castShadow=mat!==decal && mat!==lamp;
      mesh.receiveShadow=mat!==lamp;
      root.add(mesh);
    }
    groups.clear();
  }
  function transform(sign, x=0,y=0,z=0, tilt=0, sx=1, sy=1, sz=1) {
    side=sign; frame.makeRotationZ(tilt).setPosition(x,y,z);
    if (sx!==1 || sy!==1 || sz!==1) frame.scale(new T.Vector3(sx,sy,sz));
  }
  function box(x,y,z,w,h,d,col,mat=metal,angle=0) {
    place(new T.BoxGeometry(w,h,d).rotateX(angle).translate(x,y,z),col,mat);
  }
  function plate(coords,y,depth,col,bevel=.016,mat=painted) {
    const outline=new T.Shape(coords.map(([x,z])=>new T.Vector2(x,-z)));
    const b=Math.min(bevel,depth*.45);
    const geo=new T.ExtrudeGeometry(outline,{depth:depth-2*b,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:1});
    place(geo.rotateX(-Math.PI/2).translate(0,y-depth+b,0),col,mat);
  }
  function label(x,y,z,w,d,type=0,rotate=0,face=1) {
    const rect=[[0,.5,1,.5],[0,0,.5,.5],[.5,0,.5,.5]][type];
    const geo=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).rotateY(rotate);
    if (side*face<0 && type!==1) {
      const uv=geo.attributes.uv;
      for(let j=0;j<uv.count;j++) uv.setX(j,1-uv.getX(j));
    }
    place(geo.translate(x,y,z),0xffffff,decal,rect);
  }
  function cylinder(x,y,z,r1,r2,d,col,mat=metal,n=24) {
    place(new T.CylinderGeometry(r2,r1,d,n).rotateX(Math.PI/2).translate(x,y,z),col,mat);
  }
  function ring(x,y,z,r,t,col,mat=metal) {
    place(new T.TorusGeometry(r,t,6,40).translate(x,y,z),col,mat);
  }
  function point(x,y,z) {
    const p=new T.Vector3(x,y,z).applyMatrix4(frame);
    return [p.x*side,p.y,p.z];
  }
  // Hinged and rotating pieces keep their own geometry and re-use the
  // parent material set, including the same serial-number atlas.
  function joint(group) { return builder(group,palette,engineX,materials); }
  return { ...materials, place, box, plate, label, cylinder, ring, transform, point, joint, finish };
}

// Sweep elliptical sections over the canopy sill. The structural hoops use
// exactly the same surface, offset enough to stay clear of the glazing.
function cockpit(b) {
  const widths=new T.CatmullRomCurve3([
    new T.Vector3(.165,.362,-4.22),new T.Vector3(.45,.856,-3.28),
    new T.Vector3(.579,1.16,-2.55),new T.Vector3(.641,1.279,-1.57),
    new T.Vector3(.626,1.163,-.706),new T.Vector3(.483,.888,.08),
  ]);
  function shell(t0,t1,pad,rows) {
    const pos=[],indices=[],cols=24;
    for(let j=0;j<=rows;j++) {
      const {x:width,y:top,z}=widths.getPoint(t0+(t1-t0)*j/rows);
      const sill=.325+.069*(z+4.2);
      for(let i=0;i<=cols;i++) {
        const a=i*Math.PI/cols;
        const k=pos.length/3;
        pos.push((width+pad)*Math.cos(a),sill+(top-sill+pad)*Math.sin(a),z);
        if(j<rows && i<cols) indices.push(k,k+1,k+cols+1, k+cols+1,k+1,k+cols+2);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  b.place(shell(0,1,0,32),0x132d49,b.glass);
  for(const t of [.36,.727,.807]){
    b.place(shell(t-.014,t+.014,.018,3),graphite,b.metal);
    b.place(shell(t-.006,t+.006,.026,2),alloy,b.metal);
  }
}

function fuselage(b, p, type) {
  const {place,box,plate,metal,lamp,cylinder}=b;
  const nose=type===2 ? -5.5 : -6.3;
  place(loft([[nose,.15,.01,-.16],[-4,.57,.26,-.34],[-2,.86,.4,-.52],[.1,1.23,.48,-.74],[2.5,1,.38,-.67],[4,.54,.2,-.38]]),graphite,metal);
  place(loft([[nose+.04,.145,.065,-.07],[-4.05,.56,.37,.04],[-2.15,.86,.48,.03],[-.43,1.1,.57,-.06],[1,.89,.52,-.05]]),p.shell);
  place(loft([[nose+.01,.165,.09,-.14],[nose+.65,.28,.223,-.16]]),p.paint);
  cylinder(0,-.015,nose-.26,.019,.042,.58,alloy);
  cylinder(0,-.015,nose-.04,.04,.065,.18,graphite);
  // Canopy sill and separate glazed sections with their own specular finish.
  place(loft([[-4.27,.205,.344,.22],[-3.4,.47,.565,.23],[-1.21,.696,.691,.28],[.31,.55,.785,.4]]),black,metal);
  cockpit(b);
  place(loft([[-.66,.58,1.13,.4],[.12,.698,1.065,.35],[1.19,.59,.843,.44],[2.25,.54,.6,.33],[3.29,.35,.415,.17]],.57,.4),p.shell);
  place(loft([[-.61,.11,1.14,.83],[.14,.123,1.08,.83],[1.24,.1,.852,.71],[2.2,.085,.621,.51]]),p.paint);
  place(loft([[2,.72,.46,-.43],[3.08,.79,.43,-.37],[4.1,.43,.19,-.28],[4.6,.27,.1,-.135]]),steel,metal);
  plate([[-.59,2.68],[.59,2.68],[.49,3.77],[-.49,3.77]],.497,.32,graphite,.035);
  for(let j=0;j<9;j++) box(0,.52,2.8+j*.108,.81-j*.022,.073,.061,j%3?steel:alloy,metal,-.35);
  box(0,.042,4.602,.38,.035,.02,0x35ddff,lamp);
  for(const sign of [-1,1]) {
    b.transform(sign);
    // Side strakes, recessed muzzle ports and forward stabilisers.
    place(loft([[-4.72,.055,.1,-.11,.48],[-3.05,.206,.294,-.17,.713],[-1.98,.308,.348,-.24,1],[.38,.455,.285,-.18,1.13]]),p.shell);
    place(loft([[-4.49,.035,.141,-.074,.534],[-3.05,.067,.302,.122,.732],[-1.98,.102,.357,.17,1]]),p.paint);
    const tip=type===1?2.71:type===2?2.4:1.69;
    plate([[.58,-4.21],[tip,-2.6],[tip-.09,-2.26],[.71,-2.46]],-.04,.13,graphite);
    plate([[.6,-4.16],[tip-.14,-2.61],[tip-.2,-2.35],[.71,-2.5]],-.012,.061,p.shell);
    b.cylinder(.87,-.111,-3.63,.053,.072,1.82,steel);
    b.cylinder(.87,-.111,-4.31,.086,.07,.32,black);
    b.cylinder(.87,-.111,-4.41,.09,.09,.048,p.trim);
    // Equipment trough either side of the dorsal spine.
    box(.798,.493,1.54,.55,.19,3.47,black);
    for(let j=0;j<3;j++) cylinder(.657+j*.136,.59,1.6,.056,.056,3.06,[alloy,graphite,steel][j],metal,10);
    for(let j=0;j<6;j++) box(.766,.638,.35+j*.44,.393,.072,.065,steel);
    box(.815,.684,.74,.145,.028,.43,p.trim);
    box(.801,.621,3.13,.283,.115,.48,steel);
    box(.801,.641,3.38,.218,.053,.023,0x9dfaff,lamp);
    plate([[.43,3.33],[.746,3.2],[.704,3.89],[.42,4.47],[.32,4.46]],.499,.51,p.shell,.024);
  }
}

// Stations across the span. The three planforms have swept, forward-swept
// and broad clipped delta wings, respectively.
function wing(b,p,type,sign) {
  const {plate,box,cylinder,place,label,lamp,metal}=b;
  b.transform(sign,0,.077,0,[.008,-.088,.032][type]);
  const lead=x=>[-3.75+1.295*x,1.71-.76*x,-3.29+.8*x][type];
  const trail=x=>[3.06+.133*x,4.81-.94*x,3.98-.18*x][type];
  const strip=(x1,x2,f=0,t=0)=>[[x1,lead(x1)+f],[x2,lead(x2)+f],[x2,trail(x2)-t],[x1,trail(x1)-t]];
  plate(strip(.86,4.84),.025,.265,graphite,.035,metal);
  plate(strip(.99,4.779,.085,.112),.071,.228,p.inlay,.025);
  plate(strip(1.29,4.756,.157,.519),.099,.159,p.shell,.017);
  plate(strip(3.786,4.383,.156,.515),.109,.046,p.paint,.006);
  plate(strip(4.451,4.551,.151,.51),.109,.045,p.paint,.005);
  // Articulated trailing flaps and their actuator fairings.
  for(const [x1,x2] of [[2.19,3.54],[3.61,4.69]]) {
    plate([[x1,trail(x1)-.421],[x2,trail(x2)-.421],[x2,trail(x2)+.178],[x1,trail(x1)+.178]],.097,.204,p.inlay);
    plate([[x1,trail(x1)-.088],[x2,trail(x2)-.088],[x2,trail(x2)+.115],[x1,trail(x1)+.115]],.106,.036,p.paint,.005);
    box(x1,.032,trail(x1)-.311,.089,.193,.668,steel);
    box(x1,.013,trail(x1)+.047,.095,.061,.035,0x5ae5ff,lamp);
  }
  const mid=x=>.5*(lead(x)+trail(x));
  label(3.126,.111,mid(3.126)-.03,1.63,.916);
  for(let j=0;j<5;j++) box(2.664,.124,trail(2.664)-.76-j*.118,.56,.059,.073,graphite,metal,-.411);
  // Recessed wing guns with protected conduits and position lamps.
  const s=lead(4.82), e=trail(4.82);
  place(loft([[s-.64,.102,.069,-.167,4.793],[s+.006,.177,.179,-.237,4.793],[e-.19,.168,.135,-.18,4.793],[e+.349,.092,.076,-.116,4.793]]),graphite,metal);
  plate([[4.666,s+.18],[4.841,s-.225],[4.949,s+.129],[4.933,e-.057],[4.68,e-.057]],.19,.177,p.shell,.018);
  plate([[4.666,s+.23],[4.95,s+.23],[4.95,s+.47],[4.666,s+.47]],.199,.038,p.paint,.005);
  cylinder(4.795,-.04,s-.806,.054,.087,1.495,alloy,metal,12);
  cylinder(4.795,-.04,s-1.489,.077,.077,.394,steel,metal,12);
  box(4.799,.058,e+.324,.105,.038,.094,sign<0?0xff1303:0x54ffbc,lamp);
  box(4.956,.13,e-.448,.025,.066,.458,0x5feaff,lamp);
  if (type===2) {
    place(loft([[-1.72,.176,.102,-.193,3.37],[-.48,.351,.363,-.32,3.37],[3.12,.289,.339,-.266,3.37],[3.71,.233,.243,-.182,3.37]]),p.inlay);
    box(3.37,.325,1.2,.457,.092,3.37,p.shell,b.painted);
    for (const x of [3.259,3.481]) {
      cylinder(x,.05,-1.99,.087,.104,2.57,steel);
      cylinder(x,.05,-2.97,.132,.132,.429,graphite);
      cylinder(x,.05,3.68,.09,.074,.107,0xffb68b,lamp);
    }
  }
  return type===2 ? b.point(3.481,.05,-3.275) : b.point(4.795,-.04,s-1.686);
}

function reactor(b,p,type,sign,x,y,z,r) {
  const {place,box,cylinder,ring,lamp,label,metal,plate}=b;
  b.transform(sign,x,y);
  cylinder(0,0,2.01,r*.86,r,3.252,graphite);
  // Intake splitter, rim and bypass slots.
  const f=type===1?-2.4:-1.87;
  place(loft([[f,.419,.356,-.23],[f+.64,r*.91,r*.799,-r*.691],[.54,r*1.07,r*.897,-r*.846]]),p.shell);
  box(0,.06,f-.004,.65,.454,.04,black);
  for(let j=0;j<4;j++) box(0,-.111+j*.105,f-.025,.619,.03,.058,steel);
  place(loft([[f+.47,r*.752,r*.683,-r*.56],[.02,r*1.061,r*.978,-r*.837],[.41,r*1.076,r*.984,-r*.856]]),p.paint);
  place(loft([[.443,r*1.07,r-.01,-r*.84],[1.47,r*1.086,r+.049,-r*.91],[2.658,r*.98,r*.944,-r*.897]],.566,.28),p.shell);
  // A recessed maintenance rail and latches on the outboard side.
  place(loft([[.552,.046,.242,.076,r*1.06],[1.45,.055,.242,.076,r*1.07],[2.496,.05,.211,.065,r*.985]]),graphite,metal);
  for(let i=0;i<6;i++) {
    const l=r*(1.101-Math.max(0,i-2)*.029);
    box(l,.159,.697+i*.314,.042,.097,.19,i===4?p.trim:alloy,metal);
  }
  // Axial access hatch and heat exchanger.
  plate([[-.4,.325],[.2,.325],[.34,.45],[.27,1.773],[-.422,1.84]],r+.068,.211,p.inlay,.014);
  box(-.1,r+.075,1.014,.512,.042,.898,black);
  for(let j=0;j<8;j++) box(-.103,r+.108,.631+j*.108,.479,.049,.056,j%3?steel:graphite,metal,-.482);
  box(-.28,r+.072,2.161,.315,.115,.733,graphite);
  label(-.28,r+.134,2.11,.309,.458,2);
  for (let i=0;i<3;i++) box(-.385+i*.102,r+.137,2.417,.067,.02,.095,p.trim,lamp);
  // Alternating bands of titanium and ceramic over the exhaust manifold.
  cylinder(0,0,2.676,1.057*r,1.03*r,.19,steel);
  cylinder(0,0,2.923,r,r,.348,black);
  cylinder(0,0,3.114,r*1.051,r*1.056,.162,alloy);
  cylinder(0,0,3.261,r*1.059,r*1.043,.15,p.inlay,b.painted);
  cylinder(0,0,3.368,r*1.041,r*1.041,.081,p.paint,b.painted);
  cylinder(0,0,3.524,r*1.032,r*.94,.24,graphite);
  cylinder(0,0,(z+3.416)/2,.924*r,.803*r,z-3.802,black);
  ring(0,0,2.817,r,.044*r,steel);
  ring(0,0,3.034,r,.036*r,alloy);
  ring(0,0,3.651,.942*r,.041*r,steel);
  for(let i=0;i<18;i++) {
    b.transform(sign,x,y,0,i*TAU/18);
    box(0,r*1.026,2.922,r*.201,r*.075,.283,i%3?steel:alloy);
    box(0,r*1.033,3.445,r*.151,r*.073,.194,steel);
    place(loft([[3.66,.16*r,.997*r,.882*r],[z-.1,.134*r,.894*r,.772*r],[z+.049,.129*r,.826*r,.739*r]],.807,.32),i%3?steel:alloy,metal);
    box(0,.914*r,3.71+(z-3.72)*.41,.047*r,.068*r,(z-3.702)*.9,graphite,metal,.12*r/(z-3.68));
    box(0,.755*r,z-.064,.057*r,.064*r,.202,i%3?steel:alloy);
    box(0,.69*r,z-.038,.083*r,.052*r,.119,0x77ebff,lamp);
    box(0,.529*r,z-.091,.054*r,.177*r,.103,graphite);
    if(i%3===0) {
      box(0,r*1.069,2.969,.042,.047,.313,p.trim,metal);
      box(0,r*1.088,3.106,.061,.026,.037,p.trim,lamp);
    }
  }
  b.transform(sign,x,y);
  cylinder(0,0,z-.153,.756*r,.745*r,.019,p.jet,lamp);
  ring(0,0,z-.056,.724*r,.036*r,steel);
  ring(0,0,z-.043,.637*r,.027*r,0x98ffff,lamp);
  ring(0,0,z-.074,.566*r,.037*r,black);
  ring(0,0,z-.104,.424*r,.034*r,0x8cefff,lamp);
  ring(0,0,z-.067,.369*r,.029*r,steel);
  cylinder(0,0,z-.112,.299*r,.343*r,.052,0x65deff,lamp);
  cylinder(0,0,z-.078,.253*r,.255*r,.043,0xf6ffff,lamp);
}

function rudder(b,p,type,sign,x,y,z,r) {
  const {plate,box,label,lamp}=b;
  // A movable swept rudder behind a fixed canted stabilizer.
  b.transform(sign,x+.249,y+r*.704,0,[1.069,.551,1.32][type]);
  const h=[1.995,2.068,1.719][type];
  const a=type===2?1.94:1.024, c=type===1?2.691:3.336;
  const d=z+.071;
  plate([[0,a],[h,c],[h,d+.187],[.156,d-.723],[0,d-.956]],.068,.145,graphite,.022);
  plate([[.042,a+.175],[h-.043,c+.082],[h-.043,d-.171],[.636,d-.893],[.198,d-1.175]],.078,.163,p.shell,.014);
  plate([[.169,a+.343],[.382,a+.354+.207*(c-a)/h],[.382,d-1.025],[.17,d-1.13]],.09,.186,p.paint,.005);
  plate([[.697,d-.833],[h-.045,d-.104],[h-.045,d+.117],[.546,d-.54]],.085,.173,p.inlay,.012);
  const hi=h-.673;
  plate([[hi,c-.673*(c-a)/h+.048],[h-.019,c+.029],[h-.019,d+.153],[hi,d-.214]],.092,.189,p.paint,.008);
  plate([[hi-.151,c-.786*(c-a)/h+.057],[hi-.086,c-.742*(c-a)/h+.063],[hi-.086,d-.278],[hi-.151,d-.312]],.092,.191,p.paint,.005);
  for (const s of [-1,1]) {
    label(h-.354,.105*s,c+.355,.55,.514,1,-Math.PI/2);
    label(h*.432,.105*s,(a+c)*.5+.58,.87,.49,0,-Math.PI/2,s);
  }
  box(h,.002,d+.033,.028,.126,.173,0xff2b0e,lamp);
}

function plume(root,x,y,z,r,jet) {
  if (!halo) halo=texture(128,(g,n)=>{
    const a=n/2, grad=g.createRadialGradient(a,a,0,a,a,a);
    for(const [stop,alpha] of [[0,1],[.18,.75],[.31,.47],[.51,.17],[.87,.017],[1,0]]) grad.addColorStop(stop,'rgba(255,255,255,'+alpha+')');
    g.fillStyle=grad; g.fillRect(0,0,n,n);
  });
  const glow=(color,offset)=>{
    const m=new T.SpriteMaterial({map:halo,color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
    const sprite=new T.Sprite(m);
    sprite.position.set(x,y,z+offset*r); root.add(sprite);
    return sprite;
  };
  const light=glow(jet,.331), flare=glow(0x58dfff,.391);
  // Integrate a soft plasma volume along the local viewing ray. Only a few
  // pixels near the nozzle pay for this pass, even during a boosted flyby.
  const geometry=new T.BoxGeometry(1.8,1.8,1).translate(0,0,.5);
  const material=new T.ShaderMaterial({
    uniforms:{t:{value:0},jet:{value:new T.Color(jet)},gain:{value:0}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 entry, ray;
      void main() {
        entry=position;
        ray=position-(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 entry, ray;
      uniform float t,gain;
      uniform vec3 jet;
      void main() {
        vec3 dir=normalize(ray);
        vec3 boundary=mix(vec3(-.9,-.9,0.),vec3(.9,.9,1.),step(vec3(0.),dir));
        vec3 lengths=abs(boundary-entry)/max(abs(dir),vec3(.00001));
        float ds=min(lengths.x,min(lengths.y,lengths.z))/12.;
        float density=0., core=0.;
        for(int i=0;i<12;i++){
          vec3 q=entry+dir*(float(i)+.5)*ds;
          float shock=sin(29.*q.z-2.*t+sin(9.*q.y-4.*t));
          float radius=.413-.255*q.z+.042*shock;
          float d=dot(q.xy,q.xy)/(radius*radius);
          float sampleWeight=ds*(1.-q.z)*(1.-q.z);
          density+=sampleWeight*exp(-d)*(.93+shock*.19);
          core+=sampleWeight*exp(-d*4.)*(.8+shock*.43);
        }
        vec3 color=mix(jet,vec3(.73,1.,1.),clamp(core*2.85,0.,.94));
        gl_FragColor=vec4(color,min(1.,density*(1.7+gain*.84)));
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.position.set(x,y,z+.081); root.add(mesh);
  return (t,boost)=>{
    const flutter=Math.sin(t*39+x)*.049+Math.sin(t*23)*.034;
    material.uniforms.t.value=t;
    material.uniforms.gain.value=boost;
    mesh.scale.set(r,r,r*(3.97+boost*7.864)*(1+flutter));
    light.scale.setScalar(r*(4.329+boost*1.363+flutter));
    light.material.opacity=.674+flutter+boost*.25;
    flare.scale.set(r*(6.933+boost*2.133),r*.276,1);
    flare.material.opacity=.442+flutter+boost*.26;
  };
}

export function createFighter(index=0) {
  const root=new T.Group();
  const x=[1.685,1.575,1.814,2.336,1.119,2.149,2.371,0,1.583][index];
  const p=colorways[index], b=builder(root,p,x), jets=[], animate=[];
  if (index<3) {
    const r=[.798,.714,.92][index], y=.097, z=[4.289,4.04,4.492][index];
    const tips=[];
    fuselage(b,p,index);
    for (const sign of [-1,1]) {
      tips.push(wing(b,p,index,sign));
      reactor(b,p,index,sign,x,y,z,r);
      rudder(b,p,index,sign,x,y,z,r);
      jets.push([sign*x,y,z,r]);
    }
    root.userData.muzzles=tips;
  } else {
    const build=[marksman,manta,spectre,siege,aureole,scissor][index-3];
    root.userData.muzzles=build(b,p,jets,root,animate);
  }
  for(const [mx,my,mz,r] of jets) animate.push(plume(root,mx,my,mz,r,p.jet));
  b.finish();
  root.userData.update=(timeSec,boost01=0)=>{
    for(const update of animate) update(timeSec,boost01);
  };
  root.userData.update(0,0);
  return root;
}

// Mission-specific chassis share physical attachment standards. The gun tip
// and hot section are located in the exact same frame as their models.
function cannon(b,p,x,y,z,r=.117) {
  b.cylinder(x,y,z+5*r,.7*r,1.24*r,9.7*r,alloy,b.metal,12);
  b.cylinder(x,y,z+1.6*r,r,r,3.2*r,graphite,b.metal,12);
  b.cylinder(x,y,z+2.37*r,r*1.09,r*1.09,.54*r,p.trim,b.lamp,12);
  b.cylinder(x,y,z+.01*r,.683*r,.68*r,.026*r,black,b.metal,12);
  for(let i=0;i<4;i++) b.cylinder(x,y,z+(6+i*.94)*r,1.29*r,1.29*r,r*.38,steel,b.metal,12);
  return b.point(x,y,z);
}

function vents(b,x,y,z,w,d,count,accent=alloy) {
  b.box(x,y,z,w,.071,d,black);
  const pitch=d/count;
  for(let i=0;i<count;i++) b.box(x,y+.045,z+pitch*(i-(count-1)*.5),w*.88,.046,pitch*.55,i%4?steel:accent,b.metal,-.44);
}

function bridge(b,p,dy,dz,sx=1,sz=1) {
  b.transform(1,0,dy,dz,0,sx,1,sz);
  b.place(loft([[-4.31,.19,.378,.025],[-3.4,.535,.565,-.01],[-1.21,.712,.695,-.19],[.29,.58,.76,.07]]),graphite,b.metal);
  cockpit(b);
  b.place(loft([[-.628,.583,1.136,.213],[.113,.704,1.046,.014],[1.46,.471,.435,-.09]],.53,.32),p.shell);
  b.place(loft([[-.607,.113,1.145,.841],[.115,.133,1.063,.758],[1.47,.079,.456,.371]]),p.inlay);
  for(const sign of [-1,1]) {
    b.box(.652*sign,.612,-1.37,.053,.038,.49,p.trim,b.lamp);
    b.box(.666*sign,.427,-1.05,.069,.106,1.241,steel);
  }
  b.transform(1);
}

// Ceramic throat, cooling fins, magnetic confinement rings and a separate
// plasma volume. The full assembly scales to fit each thrust mount.
function motor(b,p,s,x,y,z,r,jets,petals=12) {
  const orient=a=>b.transform(s,x,y,z,a,r,r,r);
  orient(0);
  b.cylinder(0,0,-1.045,.88,1.029,1.139,graphite,b.metal,petals*2);
  b.cylinder(0,0,-.848,1.048,1.034,.221,p.inlay,b.painted,petals*2);
  b.cylinder(0,0,-.413,.958,.773,.666,black,b.metal,petals*2);
  b.ring(0,0,-.671,.973,.043,alloy);
  b.ring(0,0,-.124,.764,.038,steel);
  for(let k=0;k<petals;k++){
    orient(TAU*k/petals);
    const w=2.71/petals;
    b.place(loft([[-.652,w,1.041,.909],[-.442,w,.998,.871],[-.034,w*.86,.836,.727]]),k%3?steel:alloy,b.metal);
    b.box(0,1.018,-1.023,w*.51,.099,.284,steel);
    b.box(0,.716,-.025,.056,.062,.118,p.trim,b.lamp);
    b.box(0,.512,-.081,.069,.193,.078,black);
  }
  orient(0);
  b.cylinder(0,0,-.092,.733,.733,.012,p.jet,b.lamp);
  b.ring(0,0,-.031,.646,.031,p.trim,b.lamp);
  b.ring(0,0,-.038,.579,.043,graphite);
  b.ring(0,0,-.044,.408,.022,p.trim,b.lamp);
  b.cylinder(0,0,-.035,.37,.391,.086,graphite);
  b.cylinder(0,0,.012,.29,.286,.042,0xfffdf5,b.lamp);
  jets.push([s*x,y,z,r]);
}

// 34 — twin parallel coil accelerators. The flight deck hangs low between
// two armoured booms, leaving the entire forward half open.
function marksman(b,p,jets) {
  const {place,plate,box,label,transform,cylinder,metal,lamp}=b;
  place(loft([[-2.46,.36,.089,-.47],[-1.11,.89,.341,-.65],[1.52,1.22,.392,-.697],[3.73,.553,.17,-.345]]),graphite,metal);
  bridge(b,p,-.032,.837,1.065,.735);
  plate([[-.752,1.766],[.752,1.766],[.412,3.617],[-.412,3.617]],.438,.439,p.shell,.041);
  vents(b,0,.455,2.716,.71,1.174,7);
  const tips=[];
  for(const s of [-1,1]){
    transform(s);
    plate([[.56,-1.267],[2.527,-.978],[2.63,2.348],[.524,3.093]],.106,.627,steel,.122);
    plate([[.61,-.917],[2.11,-.723],[2.262,.064],[.81,.464]],.269,.24,p.shell,.035);
    for(let j=0;j<4;j++) box(1.283,.168,.663+j*.267,1.344,.161,.136,j===1?p.trim:graphite,j===1?lamp:metal);
    transform(s,2.336,0);
    place(loft([[-5.394,.326,.243,-.294],[-3.134,.622,.477,-.481],[-.677,.779,.717,-.671],[2.137,.882,.807,-.795],[3.832,.842,.743,-.642]]),graphite,metal);
    for(const a of [-1,1]){
      box(a*.244,.122,-4.08,.141,.323,3.882,steel);
      box(a*.217,.293,-4.084,.051,.041,3.513,p.trim,lamp);
      place(loft([[-5.953,.084,.267,-.237,.383*a],[-3.043,.176,.567,-.399,.527*a],[-1.721,.175,.65,-.327,.601*a]]),p.shell);
    }
    tips.push(cannon(b,p,0,.002,-6.53,.173));
    for(let k=0;k<6;k++) {
      const w=.61+k*.066;
      box(0,.398+k*.041,-4.313+k*.399,w,.128,.181,k%3?alloy:p.inlay);
      box(0,.468+k*.041,-4.313+k*.399,w*.42,.017,.08,p.trim,lamp);
    }
    place(loft([[-1.939,.647,.617,-.347],[-.241,.854,.922,-.564],[1.471,.915,.921,-.746],[2.014,.822,.823,-.671]]),p.shell);
    place(loft([[2.053,.84,.845,-.611],[2.95,.886,.899,-.747],[3.607,.892,.769,-.64]]),p.inlay);
    label(0,.936,.504,1.517,1.021);
    box(.423,.938,.516,.051,.029,1.898,graphite);
    vents(b,0,.929,1.543,.713,.47,4);
    vents(b,0,.896,2.514,.939,.813,6,p.trim);
    for(let j=0;j<3;j++) cylinder(.837,.244+j*.129,.567,.063,.063,3.414,j===2?alloy:steel,metal,8);
    transform(s,2.92,0,0,-.167);
    plate([[0,-.163],[1.196,.704],[2.146,3.241],[1.477,3.294],[.14,2.189]],.106,.284,graphite,.029);
    plate([[.053,.021],[1.053,.765],[1.893,3.041],[1.531,3.079],[.129,1.828]],.178,.163,p.shell,.023);
    for(let j=0;j<4;j++) box(.584+j*.181,.185,1.279+j*.2,.117,.098,.748,steel);
    transform(s,2.738,.494,0,1.066);
    plate([[0,.14],[1.482,2.472],[1.54,3.173],[.079,2.61]],.071,.136,p.paint);
    plate([[.973,1.801],[1.391,2.42],[1.487,3.088],[1.022,2.889]],.083,.164,p.shell);
    box(1.277,0,3.064,.349,.173,.039,p.trim,lamp);
    motor(b,p,s,2.336,0,4.577,.919,jets,16);
  }
  return tips;
}

// 48 — each manta foil is a set of nested ribbons sampled on the same
// spline, giving the edge emitters a continuous arc into the swept tips.
function manta(b,p,jets) {
  const {place,plate,box,label,transform,lamp}=b;
  place(loft([[-3.787,.084,.163,-.237],[-2.376,.782,.458,-.518],[.361,1.42,.595,-.665],[2.581,1.131,.283,-.451],[3.592,.319,.109,-.159]],.462,.372),p.shell);
  bridge(b,p,.026,.245,1.14,.945);
  const curve=new T.CatmullRomCurve3([
    [.512,-2.171,3.263],[1.681,-1.931,2.873],[3.474,-2.369,1.826],
    [4.631,-3.535,.303],[5.453,-4.279,-1.971],[5.647,-4.33,-4.156],
  ].map(a=>new T.Vector3(...a)));
  function band(t0,t1,a,d,y,h,color,material){
    const front=[],rear=[];
    for(let k=0;k<=26;k++){
      const q=curve.getPoint(t0+(t1-t0)*k/26),width=q.z-q.y;
      front.push([q.x,q.y+width*a]); rear.push([q.x,q.y+width*d]);
    }
    plate(front.concat(rear.reverse()),y,h,color,.007,material);
  }
  const tips=[];
  for(const s of [-1,1]){
    transform(s,0,-.228,0,.119);
    band(0,1,0,1,.057,.287,p.paint);
    band(.032,.973,.036,.931,.111,.132,p.inlay);
    band(.01,.931,.108,.812,.174,.137,p.shell);
    band(.201,.93,.825,.868,.144,.093,p.trim,lamp);
    band(.381,.918,.156,.231,.193,.093,p.paint);
    band(.33,.906,.058,.079,.154,.097,p.trim,lamp);
    band(.467,.49,.266,.793,.193,.092,p.inlay);
    label(3.143,.199,-.126,1.299,.847);
    vents(b,3.063,.197,.829,.671,.538,5);
    // Forked inner horns continue the broad leading edge.
    transform(s,1.679,.019);
    place(loft([[-5.208,.106,.059,-.091],[-3.783,.31,.237,-.184],[-1.872,.552,.481,-.286],[.336,.501,.392,-.352],[1.484,.311,.279,-.288]]),p.shell);
    place(loft([[-4.964,.049,.117,.056],[-2.631,.123,.438,.18],[-1.377,.174,.532,.256],[.416,.072,.439,.188]]),p.inlay);
    box(0,.516,-1.559,.054,.061,1.246,p.trim,lamp,-.04);
    tips.push(cannon(b,p,0,0,-5.721,.093));
    transform(s,1.119,-.028);
    place(loft([[-.243,.271,.437,-.387],[1.472,.613,.634,-.553],[2.874,.565,.508,-.529]]),p.paint);
    place(loft([[.047,.217,.528,.199],[1.452,.529,.713,.271],[2.768,.437,.565,.275]]),p.shell);
    vents(b,0,.692,1.736,.539,.676,5,p.inlay);
    motor(b,p,s,1.119,-.028,3.402,.598,jets);
  }
  return tips;
}

// 55 — shallow cranked delta with two free-standing, dorsal drive pods.
function spectre(b,p,jets) {
  const {place,plate,box,label,transform,lamp,metal}=b;
  place(loft([[-6.561,.041,.013,-.073],[-4.66,.456,.294,-.223],[-1.46,1.26,.49,-.58],[1.44,1.536,.522,-.642],[4.042,.08,.14,-.199]],.395,.36),p.inlay);
  bridge(b,p,.039,-.227,.874,1.09);
  const tips=[];
  for(const s of [-1,1]){
    transform(s,0,.104,0,-.065);
    plate([[.07,-5.811],[2.23,-2.253],[5.431,3.919],[4.433,3.774],[3.908,3.022],[2.551,3.983],[1.45,3.371],[.033,4.524]],.012,.31,p.inlay,.031);
    plate([[.117,-5.606],[2.166,-2.194],[5.283,3.731],[4.551,3.677],[3.915,2.716],[2.531,3.766],[1.418,3.16],[.142,4.195]],.093,.153,p.shell,.019);
    plate([[1.271,-3.493],[2.057,-2.223],[5.178,3.594],[4.793,3.48]],.119,.091,p.paint,.008);
    plate([[1.216,-3.329],[4.644,3.352],[4.519,3.216]],.128,.081,p.trim,.003,lamp);
    plate([[.793,-2.852],[3.523,2.568],[2.338,3.334],[1.134,2.656]],.139,.101,p.inlay,.01);
    plate([[.135,.443],[1.71,2.819],[.143,3.87]],.151,.135,graphite);
    vents(b,.827,.187,2.446,.561,.955,6,p.trim);
    label(3.407,.171,1.954,1.247,.787);
    place(loft([[-3.603,.092,.063,-.124,1.266],[-2.104,.269,.221,-.224,1.266],[-.641,.228,.14,-.132,1.266]]),p.paint);
    tips.push(cannon(b,p,1.266,-.039,-4.317,.112));
    // An exposed pylon supports each drive, above the low wing.
    transform(s,2.149,1.062);
    plate([[-.206,-.761],[.237,-.392],[.254,2.641],[-.286,2.759]],-.21,.963,steel,.064);
    box(0,-.542,2.71,.199,.58,.131,p.trim,lamp);
    place(loft([[-2.053,.057,.061,-.069],[-.107,.499,.38,-.345],[1.34,.694,.672,-.602],[3.296,.616,.558,-.492]],.541,.289),p.inlay);
    place(loft([[-1.307,.174,.251,-.158],[.684,.551,.615,.113],[2.146,.671,.699,.054],[3.015,.433,.575,.108]]),p.paint);
    vents(b,0,.696,1.728,.581,.789,6);
    for(const a of [-1,1]){
      box(a*.63,.113,1.916,.092,.106,1.56,p.trim,lamp);
      box(a*.652,.176,2.31,.116,.059,.86,graphite);
    }
    transform(s,2.463,1.318,0,.858);
    plate([[0,.029],[1.077,2.939],[1.571,5.039],[.169,2.611]],.084,.168,p.shell);
    plate([[.306,1.029],[1.027,2.987],[1.418,4.598],[.923,3.082]],.103,.203,p.trim,.009,lamp);
    motor(b,p,s,2.149,1.062,3.838,.638,jets,9);
  }
  return tips;
}

// 61 — short armoured bridge, twin six-cell vertical-launch batteries,
// outriggers with shielded side radiators and independent auxiliary drives.
function siege(b,p,jets) {
  const {place,plate,box,label,transform,cylinder,lamp,metal,painted}=b;
  place(loft([[-5.002,.579,.249,-.458],[-3.795,1.362,.754,-.814],[.571,1.771,.714,-.97],[3.404,1.467,.627,-.918],[4.127,.841,.321,-.61]]),p.inlay);
  bridge(b,p,.369,-.247,1.452,.994);
  place(loft([[.077,1.026,1.211,.416],[1.668,1.183,1.373,.593],[2.311,1.063,1.145,.419],[3.419,.593,.797,.083]]),p.shell);
  vents(b,0,1.365,1.362,1.356,.877,7);
  const tips=[];
  for(const s of [-1,1]){
    transform(s);
    plate([[.873,-3.693],[3.063,-3.37],[4.963,-.383],[4.526,2.546],[1.206,3.506]],.243,1.223,graphite,.137);
    place(loft([[-4.267,.477,.439,-.561,2.37],[-2.728,1.027,.92,-.79,2.37],[2.038,1.193,.993,-.92,2.37],[3.483,.936,.831,-.834,2.37]]),p.shell);
    tips.push(cannon(b,p,2.37,.002,-5.632,.275));
    box(2.37,.782,-2.77,1.067,.054,.276,p.paint,painted,-.288);
    box(2.37,.926,-2.08,1.432,.147,.761,p.inlay,painted);
    label(2.37,1.012,-2.084,1.376,.732);
    transform(s,2.348,1.012);
    place(loft([[-1.542,.787,.361,-.156],[-1.14,.946,.608,-.177],[1.964,.947,.607,-.164],[2.221,.755,.381,-.159]]),p.inlay);
    box(0,.612,.405,1.53,.099,3.09,black);
    for (const a of [-1,1]) {
      box(a*.834,.611,.395,.178,.22,3.307,p.shell,painted);
      for(let j=0;j<3;j++) {
        const z=-.638+j*1.042;
        box(a*.823,.729,z,.177,.032,.22,p.paint,painted);
        // Recessed tubes and visible warheads.
        const tube=(height,top,base,depth,color,mat)=>place(new T.CylinderGeometry(top,base,depth,12).translate(a*.39,height,z),color,mat);
        tube(.693,.358,.358,.164,alloy,metal);
        tube(.769,.302,.302,.146,black,metal);
        tube(.838,.232,.244,.141,0xede6d8,painted);
        tube(.922,.193,.233,.053,p.paint,painted);
        tube(1.04,.037,.194,.196,0xb34227,painted);
      }
    }
    transform(s,4.033,-.053);
    place(loft([[-2.257,.28,.322,-.39],[-.725,.77,.711,-.656],[1.997,.742,.727,-.741],[2.736,.486,.496,-.528]]),p.inlay);
    for(let j=0;j<4;j++){
      box(.014,.634,-.624+j*.753,1.286,.252,.601,p.shell,painted);
      box(.501,.765,-.624+j*.753,.152,.026,.546,p.paint,painted);
      box(.754,.147,-.624+j*.753,.099,.396,.548,steel);
      cylinder(.706,.254,-.625+j*.753,.085,.085,.577,alloy,metal,8);
    }
    vents(b,-.031,.781,.539,.716,2.417,14);
    transform(s,.699,1.195,1.067,1.49);
    box(.559,0,0,1.303,.062,.069,steel);
    box(1.239,0,0,.094,.087,.092,p.trim,lamp);
    motor(b,p,s,2.371,0,4.497,.981,jets,14);
    motor(b,p,s,4.033,-.053,3.292,.593,jets,8);
  }
  return tips;
}

// 76 — a gold field coil encloses the main motor. The inner commutator is
// assembled independently so its lights can orbit the longitudinal axis.
function aureole(b,p,jets,root,animate) {
  const {place,plate,box,label,transform,ring,metal,lamp}=b;
  place(loft([[-6.379,.103,.092,-.19],[-4.007,.489,.344,-.297],[-1.672,.91,.423,-.603],[1.503,1.17,.715,-.791],[3.147,.953,.859,-.814]]),p.shell);
  bridge(b,p,.014,-.213,.937,1.046);
  const tips=[];
  for(const s of [-1,1]) {
    transform(s,0,.045,0,.037);
    plate([[.384,-3.443],[1.942,-1.783],[5.527,2.174],[5.468,2.989],[3.097,1.903],[1.311,2.132],[.641,.177]],.013,.193,p.inlay,.026);
    plate([[.408,-3.272],[1.887,-1.638],[5.394,2.223],[5.323,2.779],[2.781,1.441],[1.238,1.891],[.749,-.012]],.102,.151,p.shell,.022);
    plate([[.891,-2.529],[4.931,1.891],[4.71,1.931],[1.102,-1.672]],.129,.086,p.paint,.008);
    plate([[2.617,-.067],[5.241,2.345],[4.461,2.164],[2.631,.744]],.137,.091,p.inlay,.007);
    label(2.101,.12,.37,1.055,.657);
    place(loft([[-3.427,.11,.116,-.122,1.038],[-1.635,.352,.251,-.212,1.253],[.619,.319,.196,-.223,1.746]]),p.paint);
    tips.push(cannon(b,p,1.038,-.045,-4.179,.126));
    transform(s,4.749,.156,0,.917);
    plate([[0,1.632],[.989,3.155],[.866,3.338],[0,2.521]],.047,.096,p.shell);
    box(.85,0,3.239,.127,.109,.064,p.trim,lamp);
  }
  // Four swept structural spokes connect the field coil to the spine.
  for(let j=0;j<4;j++) {
    transform(1,0,0,0,TAU*(j+.423)/4);
    plate([[.662,.064],[2.333,1.633],[2.359,2.615],[.877,1.777]],.151,.303,p.inlay,.022);
    plate([[.719,.222],[2.251,1.683],[2.222,2.387],[.89,1.546]],.19,.379,p.shell,.018);
    box(1.902,.181,1.722,.308,.069,.466,p.paint);
  }
  transform(1);
  ring(0,0,2.156,2.336,.218,graphite);
  ring(0,0,2.289,2.198,.094,p.paint);
  ring(0,0,2.317,2.087,.042,p.trim,lamp);
  ring(0,0,1.843,2.395,.129,p.inlay);
  ring(0,0,1.81,2.511,.034,p.trim,lamp);
  for(let i=0;i<24;i++){
    transform(1,0,0,0,i*TAU/24);
    const brace=i%6===0;
    place(loft([[1.658,.243,2.584,2.313],[1.891,.292,brace?2.795:2.634,2.252],[2.386,.299,brace?2.75:2.65,2.219],[2.637,.229,2.561,2.268]],.723,.23),brace?p.paint:p.shell);
    box(0,2.437,2.635,.393,.088,.042,p.inlay,metal);
    box(0,2.443,2.666,.243,.041,.029,p.trim,lamp);
    if(!brace) box(.015,2.642,2.211,.481,.032,.129,p.paint,metal);
  }
  const rotor=new T.Group(), inner=b.joint(rotor);
  for(let i=0;i<12;i++){
    inner.transform(1,0,0,0,i*TAU/12);
    inner.box(0,2.083,2.449,.323,.107,.123,p.inlay);
    inner.box(0,2.063,2.521,.254,.056,.044,0xfff7d7,inner.lamp);
  }
  inner.finish(); root.add(rotor);
  animate.push((time,boost)=>{rotor.rotation.z=time*.27+boost*.66;});
  motor(b,p,1,0,0,4.326,1.066,jets,18);
  return tips;
}

// 90 — opposed variable-incidence blades. The ventral pair sweeps forward
// while the dorsal blades trail aft. Each panel pivots at its engine mount.
function scissor(b,p,jets,root,animate) {
  const {place,plate,box,transform,cylinder,lamp,metal}=b;
  place(loft([[-6.377,.073,.056,-.079],[-3.56,.667,.33,-.518],[-1.631,.881,.53,-.751],[1.067,1.195,.833,-.896],[3.345,.649,.484,-.572],[4.492,.194,.103,-.168]]),p.paint);
  bridge(b,p,.135,-.03,1.069,1.141);
  place(loft([[.159,.659,1.194,.698],[1.714,.674,1.096,.428],[4.46,.159,.188,-.132]]),p.shell);
  vents(b,0,1.173,1.053,.725,1.267,7,p.trim);
  const tips=[];
  for(const s of [-1,1]){
    transform(s);
    place(loft([[-5.707,.056,.117,-.146,.291],[-3.313,.194,.357,-.231,.606],[-.07,.317,.513,-.325,.769],[2.76,.151,.54,-.573,.828]]),p.shell);
    place(loft([[-4.161,.108,.113,-.159,.819],[-2.479,.276,.307,-.228,.879],[-.746,.216,.297,-.327,.929]]),steel,metal);
    tips.push(cannon(b,p,.819,0,-4.986,.132));
    plate([[.523,-1.927],[1.701,-.634],[1.841,2.276],[.713,2.901]],.863,1.696,graphite,.136);
    for(const v of [-1,1]) {
      const x=1.583,y=v*.814;
      transform(s,x,y);
      place(loft([[-1.491,.101,.142,-.101],[.056,.493,.461,-.498],[1.471,.634,.649,-.662],[2.917,.584,.568,-.587]]),p.inlay);
      cylinder(0,0,.365,.559,.563,.173,steel);
      cylinder(0,0,.542,.602,.607,.103,p.trim,lamp);
      cylinder(0,0,1.82,.694,.701,.424,steel);
      cylinder(0,0,2.104,.696,.699,.128,p.shell,b.painted);
      const arm=new T.Group(), a=b.joint(arm);
      const upper=v>0;
      const silhouette=upper
        ? [[.262,-1.053],[1.431,-.293],[3.895,3.376],[4.063,5.027],[2.807,3.988],[1.921,2.469],[.339,2.083]]
        : [[.282,-.547],[2.896,-2.679],[4.012,-3.347],[3.735,-1.324],[2.335,1.483],[.36,2.158]];
      a.transform(s);
      a.plate(silhouette,.083,.257,p.paint,.036);
      a.plate(upper
        ? [[.49,-.734],[1.317,-.2],[3.824,3.452],[3.952,4.808],[2.898,3.897],[1.99,2.301],[.527,1.902]]
        : [[.526,-.566],[2.948,-2.564],[3.893,-3.143],[3.544,-1.358],[2.261,1.303],[.539,1.946]],.146,.168,p.shell,.019);
      a.plate(upper
        ? [[1.311,.173],[3.622,3.49],[3.819,4.505],[3.047,3.647]]
        : [[1.566,-.864],[3.744,-2.859],[3.347,-1.524],[2.087,.813]],.179,.108,p.inlay,.008);
      a.plate(upper
        ? [[1.776,.679],[3.646,3.397],[3.693,3.69],[1.784,.906]]
        : [[2.714,-1.963],[3.761,-2.991],[3.681,-2.687],[2.678,-1.749]],.202,.112,p.trim,.005,a.lamp);
      a.label(1.343,.186,upper?1.118:.237,1.153,.818);
      vents(a,.919,.178,upper?.053:1.183,.542,.487,4);
      a.finish();
      arm.position.set(s*x,y,0);
      root.add(arm);
      animate.push((t,boost)=>{arm.rotation.z=s*v*((upper?.531:.44)+.027*Math.sin(t*1.2)-.26*boost);});
      motor(b,p,s,x,y,3.668,.644,jets,10);
    }
  }
  return tips;
}
