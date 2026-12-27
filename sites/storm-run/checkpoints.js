import * as T from 'three';

// High-contrast illuminated faces. The two directions use separate arrow
// artwork so the warning points towards the open lane even in the mirror.
function panel(key) {
  const speed = typeof key === 'number';
  const c=document.createElement('canvas');
  c.width=speed?1024:512; c.height=speed?384:288;
  const ctx=c.getContext('2d'), accent=speed?'#53f3fa':'#ffbf17';
  ctx.fillStyle='#090f17';ctx.fillRect(0,0,c.width,c.height);
  ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle=accent;ctx.lineWidth=10;
  ctx.strokeRect(12,12,c.width-24,c.height-24);
  if(speed){
    ctx.fillStyle='#0b3039';ctx.fillRect(28,28,308,328);
    // Lens, iris, shutter and a bracket of radar waves.
    ctx.lineWidth=16;
    ctx.strokeRect(78,142,198,119);
    ctx.beginPath();ctx.arc(178,201,36,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle=accent;ctx.fillRect(95,108,67,17);
    for(const radius of [43,79]){
      ctx.beginPath();ctx.arc(214,127,radius,-1.43,-.21);ctx.stroke();
    }
    ctx.fillStyle='#f6feff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='900 298px "Arial Black", Arial, sans-serif';
    ctx.fillText(String(key),610,209,489);
    ctx.fillStyle=accent;ctx.font='bold 51px Arial';
    ctx.fillText('KM/H',926,273,135);
    for(let i=0;i<5;i++)ctx.fillRect(873+i*23,117-i*12,14,80+i*12);
  }else{
    if(key==='left'){ctx.translate(512,0);ctx.scale(-1,1);}
    ctx.fillStyle=accent;ctx.shadowColor='#ff6d00';ctx.shadowBlur=9;
    for(let i=0;i<3;i++){
      const x=47+i*133;
      ctx.beginPath();ctx.moveTo(x,44);ctx.lineTo(x+78,44);
      ctx.lineTo(x+156,144);ctx.lineTo(x+78,244);
      ctx.lineTo(x,244);ctx.lineTo(x+78,144);ctx.closePath();ctx.fill();
    }
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,toneMapped:false});
}

function flareMap(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [u,a] of [[0,1],[.11,.86],[.29,.36],[.58,.09],[1,0]])
    gradient.addColorStop(u,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}

export function createCheckpoints(scene,track){
  const root=new T.Group(), active=new Map(), panels=new Map();
  root.name='Sector gates';scene.add(root);
  const cube=new T.BoxGeometry(), face=new T.PlaneGeometry();
  const cone=new T.CylinderGeometry(.052,.17,.51,12);
  const collar=new T.CylinderGeometry(.09,.114,.093,12);
  const tooth=new T.ConeGeometry(.091,.167,4);
  const iron=new T.MeshStandardMaterial({metalness:.43,roughness:.47});
  const marking=new T.MeshLambertMaterial();
  const leds=new T.MeshBasicMaterial({toneMapped:false});
  const white=0xeaf5ff, black=0x141b22, metal=0x8495a2, yellow=0xffb709;
  const flare=flareMap(), temp=new T.Object3D(), color=new T.Color();

  function build(gate){
    const group=new T.Group(), parts=[], lit=[], lamps=[];
    root.add(group);group.name=gate.kind+' '+gate.s;
    group.position.copy(track.point(gate.s,0));
    group.rotation.set(Math.atan(track.grade(gate.s)),-track.heading(gate.s),0,'YXZ');
    function batch(geometry,material,items,shadow=true){
      if(!items.length)return;
      const mesh=new T.InstancedMesh(geometry,material,items.length);
      items.forEach(([x,y,z,w=1,h=1,d=1,tint=white,angle=0,yaw=0],i)=>{
        temp.position.set(x,y,z);
        temp.rotation.set(0,yaw,angle);
        temp.scale.set(w,h,d);temp.updateMatrix();
        mesh.setMatrixAt(i,temp.matrix);mesh.setColorAt(i,color.setHex(tint));
      });
      mesh.castShadow=shadow;mesh.receiveShadow=shadow;group.add(mesh);
    }
    function sign(key,x,y,w,h,z){
      if(!panels.has(key))panels.set(key,panel(key));
      const screen=new T.Mesh(face,panels.get(key));
      screen.position.set(x,y,z);screen.scale.set(w,h,1);
      if(z<0)screen.rotation.y=Math.PI;
      group.add(screen);
    }
    function lamp(x,y,z,tint,phase,size){
      const mat=new T.SpriteMaterial({map:flare,color:tint,depthWrite:false,
        transparent:true,blending:T.AdditiveBlending,toneMapped:false});
      const light=new T.Sprite(mat);
      light.position.set(x,y,z);light.renderOrder=5;
      group.add(light);
      const spill=new T.Mesh(face,new T.MeshBasicMaterial({
        color:tint,map:flare,transparent:true,blending:T.AdditiveBlending,
        depthWrite:false,toneMapped:false,
      }));
      spill.position.set(x*.87,.039,z+.72);
      spill.rotation.x=-Math.PI/2;spill.scale.set(3.2,5,1);group.add(spill);
      lamps.push({light,spill,phase,size});
    }

    if(gate.kind==='speed'){
      const cyan=0x4de6ff;
      for(const side of [-1,1]){
        const x=side*6.25;
        parts.push([x,.46,0,.56,1.25,.82,black],[x,2.83,0,.27,5.48,.36,metal],
          [x,1.93,.29,.53,.73,.4,black],[x,2.21,.51,.57,.085,.25,metal],
          [x,1.87,.51,.37,.28,.033,white],
          [side*5.74,4.74,0,.13,1.65,.21,metal,-side*.72]);
        lit.push([x,3.42,.192,.113,1.96,.038,cyan],[x,1.87,.55,.29,.195,.044,white]);
        for(let j=0;j<3;j++)lit.push([x,.26+j*.28,.424,.53,.088,.03,cyan]);
        lamp(x,1.89,.63,0xe4f9ff,0,2.87);
        for(const z of [-.23,.23]){
          for(const h of [5.13,5.96])parts.push([side*3.125,h,z,6.39,.125,.113,metal]);
          for(let j=0;j<6;j++)
            parts.push([side*(.53+j*1.04),5.54,z,.079,1.3,.082,metal,(j%2?1:-1)*.9]);
        }
        lit.push([side*4.56,5.08,.315,3.12,.082,.045,cyan]);
      }
      parts.push([0,5.55,0,6.02,2.34,.75,black],[0,6.76,0,6.14,.122,1.06,metal]);
      for(const z of [-.39,.39])sign(Number(gate.limit),0,5.55,5.89,2.21,z);
      for(let i=0;i<20;i++)lit.push([-5.7+.6*i,.022,0,.29,.013,.29,cyan]);
    }else{
      const side=Math.sign(gate.x)||1, x=gate.x, w=gate.width;
      const post=side*7.12, red=0xff1b0b, blue=0x167bff;
      parts.push([post,1.15,0,.16,3.22,.19,metal],[post,2.09,0,2.08,1.22,.23,black],
        [post,2.79,0,1.73,.18,.27,black]);
      sign(side>0?'left':'right',post,2.09,2,1.13,.125);
      sign(side>0?'right':'left',post,2.09,2,1.13,-.125);
      for(const k of [-1,1]){
        const tint=k<0?red:blue;
        lit.push([post+k*.49,2.86,0,.68,.16,.27,tint]);
        lamp(post+k*.49,2.87,.18,tint,k,2.25);
        lamp(x+k*(w*.5-.23),.205,.63,tint,k,1.33);
      }
      // Everything in the lane is a low, flat game marker.
      const teeth=[], cones=[];
      parts.push([x,.057,0,w,.089,1.15,black]);
      const n=Math.max(6,Math.round(w/.35));
      for(let i=0;i<n;i++){
        const cx=x+w*((i+.5)/n-.5);
        teeth.push([cx,.167,.018,1,1,1,white]);
        for(const k of [-1,1])lit.push([cx,.113,.41*k,.16,.026,.28,yellow,0,.54]);
        lit.push([cx,.067,.584,.19,.067,.022,i%2===0?yellow:0xf55113]);
      }
      for(const k of [-1,1]) {
        const cx=x+k*(w*.5-.23);
        parts.push([cx,.062,.88,.4,.088,.4,black]);
        cones.push([cx,.36,.88,1,1,1,0xff4c0a]);
      }
      batch(tooth,iron,teeth,false);
      batch(cone,marking,cones);
      batch(collar,leds,cones.map(([a,b,c])=>[a,b+.084,c]));
    }
    batch(cube,iron,parts);
    batch(cube,leds,lit,false);
    return {group,lamps};
  }

  function remove(gate,item){
    root.remove(item.group);
    item.group.traverse(obj=>{if(obj.isInstancedMesh)obj.dispose();});
    for(const {light,spill} of item.lamps){
      light.material.dispose();spill.material.dispose();
    }
    active.delete(gate);
  }

  let route;
  return function update(g,camera){
    root.visible=['race','paused','replay','finish'].includes(g.mode);
    if(!root.visible)return;
    const front=g.s+400,back=g.s-150;
    for(const [gate,item] of active){
      if(route!==g.gates||gate.s<back||gate.s>front)remove(gate,item);
    }
    route=g.gates;
    for(const gate of route??[]){
      if(gate.s<back||gate.s>front)continue;
      if(!active.has(gate))active.set(gate,build(gate));
      const {group,lamps}=active.get(gate);
      const distance=camera.position.distanceTo(group.position);
      const pulse=(g.time*2.15)%1;
      const flash=Math.abs(g.s-gate.s)<40 ? (g.flash||0) : 0;
      for(const {light,spill,phase,size} of lamps){
        const t=(pulse+(phase>0?.5:0))%1;
        const on=t<.12||(t>.19&&t<.32);
        const intensity=phase ? (on?1:.09) : .11+flash*1.2;
        light.material.opacity=intensity;
        light.scale.setScalar(size*(1+Math.min(distance,160)*.009)*(phase?1:1+flash*.89));
        spill.material.opacity=intensity*.47;
      }
    }
  };
}
