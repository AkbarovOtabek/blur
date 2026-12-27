import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Одна пара геометрий на все четыре колеса. Ось вращения — X.
export function alloyWheels(parts,kind) {
  const r=parts.r, w=parts.wheelFL.meshes.find(m=>m.role==='tyre').geo.boundingBox.max.x;
  const radius=r*(kind==='nomad'?.62:.755);
  const profile = [[0,-w],[radius,-w],[r*.93,-w],[r*.98,-w*.86],[r,-w*.62],
    [r,w*.62],[r*.98,w*.86],[r*.93,w],[radius,w],[0,w]];
  const tyre = new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),40).rotateZ(Math.PI/2);
  const pieces = [];
  for (const side of [-1,1]) {
    const x = side*(w+.009);
    pieces.push(new THREE.TorusGeometry(radius,.014,6,40).rotateY(Math.PI/2).translate(x,0,0));
    pieces.push(new THREE.CylinderGeometry(.064,.064,.05,16).rotateZ(Math.PI/2).translate(x,0,0));
    const count=kind==='rumble'?5:kind==='wasp'?8:10;
    for(let i=0;i<count;i++) {
      pieces.push(new THREE.BoxGeometry(.027,radius,count===5?.052:.025)
        .rotateX(.14).translate(x,radius*.5,0).rotateX(i*Math.PI*2/count));
    }
  }
  const meshes=[{role:'tyre',geo:tyre},{role:'rim',geo:mergeGeometries(pieces)}];
  for(const wheel of ['FL','FR','RL','RR']) parts['wheel'+wheel].meshes=meshes;
}

// В локальных координатах каждой модели, до масштабирования.
// Z кормы, высота диффузора, полуширина, высота номера, Z номера, высота и Z спойлера.
const fittings = {
  vector: [-2.24, .355, .68, .67, -2.25, 1.12, -2.06],
  wasp:   [-2.01, .326, .79, .41, -2.035, 1.59, -1.75],
  rumble: [-2.31, .352, .67, .47, -2.335, 1.06, -2.24],
  nomad:  [-2.20, .37, .93, .45, -2.235, 1.82, -1.87],
  swift:  [-2.28, .25, .74, .53, -2.30],
  bison:  [-2.32, 1.52, .92, 1.81, -2.335],
};

function texture(w,h,draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export const badge = texture(512,128,g => {
  g.fillStyle = '#0c1019'; g.fillRect(0,0,512,128);
  g.strokeStyle = '#bac5d5'; g.lineWidth = 6; g.strokeRect(8,8,496,112);
  g.fillStyle = '#f1f6ff'; g.font = 'italic 900 90px Arial'; g.textAlign = 'center';
  g.fillText('РАЗРЯД',256,96,395);
  for (const x of [35,477]) g.fillRect(x,55,13,13);
});
export const lens = texture(512,128,g => {
  g.fillStyle = '#51000a'; g.fillRect(0,0,512,128);
  for (let x=1;x<512;x+=16) {
    g.fillStyle='#d01a22'; g.fillRect(x,12,14,104);
    g.fillStyle='#ffafa2'; g.fillRect(x,22,14,26); g.fillRect(x,80,14,26);
  }
  g.fillStyle='#fff3dc'; g.fillRect(0,28,512,11); g.fillRect(0,87,512,10);
});

export const grille = texture(512,128,g => {
  g.fillStyle='#060910'; g.fillRect(0,0,512,128);
  g.strokeStyle='#454f5a'; g.lineWidth=2;
  for(let j=0;j<=8;j++) for(let i=-1;i<=16;i++) {
    g.beginPath();
    for(let n=0;n<6;n++) {
      const angle=n*Math.PI/3;
      g.lineTo(i*32+(j%2)*16+10.6*Math.cos(angle),j*16+9.2*Math.sin(angle));
    }
    g.closePath(); g.stroke();
  }
  g.fillStyle='#6b7682'; g.fillRect(0,0,512,5);
  g.fillStyle='#161920'; g.fillRect(0,119,512,9);
});

// Полуширина, высота центра, высота решётки, глубина, изгиб, высота губы,
// затем три точки контура правой фары. Левая строится зеркально.
const noses = {
  vector:[.56,.37,.19,2.25,.22,.22, [[.355,.601,2.16],[.55,.681,2.105],[.74,.764,1.966]]],
  wasp:[.46,.55,.19,2.064,.025,.266, [[.425,.775,2.054],[.625,.813,1.958],[.827,.878,1.826]]],
  rumble:[.51,.717,.17,2.322,0,.316, [[.55,.659,2.389],[.72,.648,2.39],[.815,.69,2.376]]],
  nomad:[.46,.783,.29,2.262,.012,.305, [[.483,1.01,2.205],[.695,1.04,2.133],[.94,1.124,1.995]]],
  swift:[.46,.36,.166,2.328,.028,.206, [[.41,.661,2.192],[.63,.685,2.136],[.852,.733,2.042]]],
  bison:[.42,1.68,.343,2.37,.003,1.46, [[.454,1.94,2.348],[.67,1.99,2.247],[.892,2.062,2.123]]],
};
function front(kind,add) {
  const [width,y,h,z,curve,base,points] = noses[kind];
  const panel = new THREE.PlaneGeometry(2,1,24,4), p = panel.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), v=p.getY(i);
    p.setXYZ(i,x*width*(1-.17*v),y+v*h*(1-.25*x**8),z-curve*x*x);
  }
  panel.computeVertexNormals(); add('grille',panel);
  const lip = new THREE.ExtrudeGeometry(new THREE.Shape([
    new THREE.Vector2(-.024,-.058),new THREE.Vector2(.024,-.058),
    new THREE.Vector2(.024,.058),new THREE.Vector2(-.024,.058)
  ]),{steps:24,bevelEnabled:false,extrudePath:new THREE.CatmullRomCurve3(
    [-1,-.5,0,.5,1].map(x=>new THREE.Vector3(x*(kind==='nomad'?.93:.828),base+.02*x*x,
      (kind==='rumble'?2.165:z)-({vector:.38,wasp:.24,swift:.223,nomad:.225,bison:.21}[kind]||.025)*x*x))
  )});
  add('black',lip);
  for(const side of [-1,1]) {
    const path = new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(side*x,y,z)));
    add('black',new THREE.TubeGeometry(path,12,.043,8));
    const led=path.clone();
    for(const v of led.points) v.z+=.035;
    add('led',new THREE.TubeGeometry(led,12,.019,8));
    const bulb=led.getPoint(.38);
    add('chrome',new THREE.TorusGeometry(.053,.011,8,24).translate(...bulb.toArray()));
    add('led',new THREE.SphereGeometry(.047,12,8).translate(...bulb.toArray()));
  }
  return points[1];
}

export function finishBody(parts, kind, scale) {
  for (const m of parts.meshes) {
    if (m.role === 'paint' && kind !== 'swift') m.geo = toCreasedNormals(m.geo, .98);
    if (m.role !== 'tail') continue;
    const g = m.geo, pos = g.attributes.position, uv = [];
    g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    for (let i=0;i<pos.count;i++) uv.push(Math.abs(pos.getX(i))/max.x,(pos.getY(i)-min.y)/(max.y-min.y));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  }
  const [z,y,w,plateY,plateZ,lipY,lipZ] = fittings[kind];
  const groups = {};
  const add = (role,g) => (groups[role] ||= []).push(g.index ? g.toNonIndexed() : g);
  const [lampX,lampY,lampZ] = front(kind,add);
  const box = (role,x,h,d,width,height,depth,r=.015) =>
    add(role,new RoundedBoxGeometry(width,height,depth,1,r).translate(x,h,d));
  // Выход трубы должен выступать за плоскость диффузора.
  const tip = w * .76;
  const depth = z - .014;
  box('black',0,y,z+.12,w*1.88,.172,.28,.055);
  for (let i=-2;i<=2;i++) box('black',i*w*.22,y-.066,z+.06,.026,.13,.23);
  for (const side of [-1,1]) {
    const x = side*tip;
    // Ободок трубы и утопленная тёмная сердцевина.
    add('chrome',new THREE.TorusGeometry(.084,.015,8,24).translate(x,y,depth-.058));
    add('black',new THREE.CylinderGeometry(.08,.08,.21,20).rotateX(Math.PI/2).translate(x,y,depth+.05));
    if (lipY) box('black',side*w*.61,lipY-.062,lipZ+.04,.055,.135,.105);
  }
  if (lipY) {
    box('black',0,lipY,lipZ,w*2.02,.05,.21);
    box('paint',0,lipY+.025,lipZ-.028,w*2.05,.038,.193);
    box('tail',0,lipY,lipZ-.11,.46,.028,.013);
  }
  if (['wasp','nomad','bison'].includes(kind)) {
    const h = {wasp:.872,nomad:1.13,bison:2.16}[kind];
    box('black',0,h,z-.005,1.25,.13,.037);
    box('tail',0,h,z-.026,1.23,.045,.014);
    box('chrome',0,h-.081,z-.013,1.28,.016,.022);
  }
  box('black',0,plateY,plateZ+.038,.51,.156,.09);
  add('badge',new THREE.PlaneGeometry(.46,.116).rotateY(Math.PI).translate(0,plateY,plateZ-.009));
  for (const [role,geos] of Object.entries(groups)) {
    const geo = mergeGeometries(geos);
    geo.scale(scale,scale,scale);
    parts.meshes.push({role,geo});
  }
  return {x:tip*scale,y:y*scale,z:(depth-.07)*scale,
    lamp:{x:lampX*scale,y:lampY*scale,z:(lampZ+.06)*scale}};
}
