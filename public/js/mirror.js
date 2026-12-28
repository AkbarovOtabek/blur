import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Рендерим задний обзор реже основного кадра, без повторного расчёта теней.
const rear = new THREE.PerspectiveCamera(30,4,.25,1800);
const target = new THREE.WebGLRenderTarget(512,128,{type:THREE.HalfFloatType});
target.texture.repeat.x = -1;
target.texture.offset.x = 1;
const quad = new FullScreenQuad(new THREE.MeshBasicMaterial({
  map:target.texture,depthWrite:false,depthTest:false
}));
const frame = document.querySelector('#mirror');
let rect;
function measure() { rect = frame.getBoundingClientRect(); }
new ResizeObserver(measure).observe(frame);
addEventListener('resize',measure);
export function drawMirror(renderer,r,f,now,high) {
  if (!f || document.body.classList.contains('noMirror')) return;
  if (!rect?.width) measure();
  if (!rect.width) return;
  if (!r.rearAt || now-r.rearAt >= (high ? 45 : 95)) {
    r.rearAt = now;
    const x = Math.sin(f.yaw), z = Math.cos(f.yaw), slope = f.slope || 0;
    rear.position.set(f.x-x*1.9,f.y+1.66-slope*1.9,f.z-z*1.9);
    rear.lookAt(f.x-x*25,f.y+.78-slope*25,f.z-z*25);
    const visible = f.mesh.root.visible, shadows = renderer.shadowMap.autoUpdate;
    let left=false, right=false;
    const tags=[];
    for(const c of r.cars.values()) {
      if(c===f || !c.mesh.root.visible) continue;
      if(c.mesh.tag?.visible) { tags.push(c.mesh.tag); c.mesh.tag.visible=false; }
      const dx=c.x-f.x, dz=c.z-f.z, along=dx*x+dz*z, side=dz*x-dx*z;
      if(Math.abs(c.y-f.y)>2.5 || along>2 || along< -8 || Math.abs(side)>5.4 || Math.abs(side)<1.2) continue;
      if(side<0) left=true; else right=true;
    }
    frame.classList.toggle('dangerL',left);
    frame.classList.toggle('dangerR',right);
    f.mesh.root.visible=false;
    renderer.shadowMap.autoUpdate=false;
    const road = r.world.mirror?.uniforms.kMir, wet = road?.value;
    if (road) road.value = 0;
    renderer.setRenderTarget(target);
    renderer.render(r.world.scene,rear);
    if (road) road.value = wet;
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate=shadows;
    f.mesh.root.visible=visible;
    for(const tag of tags) tag.visible=true;
  }
  renderer.autoClear=false;
  renderer.setViewport(rect.left,innerHeight-rect.bottom,rect.width,rect.height);
  quad.render(renderer);
  renderer.setViewport(0,0,innerWidth,innerHeight);
  renderer.autoClear=true;
}
