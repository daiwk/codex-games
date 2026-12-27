import * as T from 'three';
import {createMissile} from './missiles.js';
import {ships} from './arsenal.js';

// Use the flight mesh in a separate viewport, under inspection lighting.
// Sharing the renderer avoids another WebGL context and texture uploads.
export function createArmory(renderer,environment){
  const view=document.getElementById('munition');
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-3,3,1.5,-1.5,.1,30);
  const key=new T.DirectionalLight(0xfff6e8,3.4),edge=new T.DirectionalLight(0x9dcfff,4.1);
  key.position.set(-3,5,3);edge.position.set(2,4,-3);
  scene.add(key,edge,new T.HemisphereLight(0xe6f0ff,0xa6bfdc,1.54));
  scene.environment=environment;scene.environmentIntensity=.92;
  camera.position.set(0,0,10);
  const models=[];
  let current,selected=-1;
  function render(index,time){
    const {left,bottom,width,height}=view.getBoundingClientRect();
    if(!width||!height)return;
    if(selected!==index){
      selected=index;
      if(current)scene.remove(current);
      current=models[index]??=createMissile(ships[index].missile);
      scene.add(current);
    }
    const aspect=width/height;
    const w=Math.max(current.userData.tail*1.12,aspect*1.41);
    camera.left=-w;camera.right=w;camera.top=w/aspect;camera.bottom=-w/aspect;
    camera.updateProjectionMatrix();
    current.rotation.set(-.14,1.43+.08*Math.sin(.54*time),time*.39+.45,'XYZ');
    renderer.setViewport(left,innerHeight-bottom,width,height);
    renderer.clearDepth();
    const exposure=renderer.toneMappingExposure;
    renderer.toneMappingExposure=1.51;
    renderer.render(scene,camera);
    renderer.toneMappingExposure=exposure;
    renderer.setViewport(0,0,innerWidth,innerHeight);
  }
  return {render};
}
