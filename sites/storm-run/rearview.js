import * as T from 'three';

// A small, mirrored second view shares the road and patrol models. Render at
// most 20 Hz and only during a pursuit. The main camera keeps its full rate.
export function makeRearview(renderer,scene,track,fx,frame) {
  const rear=new T.PerspectiveCamera(19,4,.34,150);
  const target=new T.WebGLRenderTarget(480,120);
  const overlay=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const surface=new T.Mesh(new T.PlaneGeometry(2,2),
    new T.MeshBasicMaterial({map:target.texture,depthTest:false,depthWrite:false}));
  surface.scale.x=-1;surface.position.z=-1;overlay.add(surface);
  let next=-1, last, w,h,left,top;
  function layout(){
    w=Math.round(Math.min(380,innerWidth*(innerWidth<600?.52:.31),innerHeight*.44));
    h=Math.round(w/4);left=Math.round((innerWidth-w)/2);
    top=Math.round(innerWidth<600?72:Math.max(13,innerHeight*.032));
    Object.assign(frame.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
    next=-1;
  }
  addEventListener('resize',layout);layout();
  return (g,hide)=>{
    const visible=g.mode==='race'&&!hide&&g.patrol.length>0;
    frame.hidden=!visible;
    document.body.classList.toggle('pursued',visible);
    if(!visible){next=-1;return;}
    if(g!==last||g.time>=next) {
      next=g.time+.05;last=g;
      rear.position.copy(track.point(g.s-2.6,g.x));rear.position.y+=1.48;
      const p=track.point(g.s-24,g.x*.24);p.y+=.94;
      rear.lookAt(p);
      const wet=fx.uWet.value;
      fx.uWet.value=0;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);renderer.render(scene,rear);
      renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=true;fx.uWet.value=wet;
    }
    renderer.setViewport(left,innerHeight-top-h,w,h);
    renderer.autoClear=false;
    renderer.render(overlay,ortho);
    renderer.autoClear=true;
    renderer.setViewport(0,0,innerWidth,innerHeight);
  };
}
