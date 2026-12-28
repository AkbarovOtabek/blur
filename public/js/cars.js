import * as THREE from 'three';
import { buildModel, isCustom } from './models.js';
import { setup } from '/shared/series.js';
import { surface } from './pbr.js';

// Общие для всех экземпляров модели смещения. Вес зависит от прочности каждой машины.
function dent(geo) {
  const p = geo.attributes.position, delta = new Float32Array(p.count * 3);
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const end=THREE.MathUtils.smoothstep(Math.abs(z),1.2,2.35);
    const crease=Math.sin(x*19+y*9)*.04 + Math.sin(y*24-z*6)*.035;
    const impact=end*(.65+.35*Math.sin(x*4+z));
    delta[i*3]=-x*impact*.13;
    delta[i*3+1]=impact*(crease-.105);
    delta[i*3+2]=-Math.sign(z)*impact*(.35+crease);
  }
  geo.morphTargetsRelative=true;
  geo.morphAttributes.position=[new THREE.BufferAttribute(delta,3)];
}
import { alloyWheels, finishBody, badge, lens, grille } from './trim.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// Готовые модели (см. /models/CREDITS.md). В каждой: body и четыре колеса, детали названы по роли материала.
const SCALE = { bison: .84, nomad: 1.02, swift: .97 };
const LIB = {};
export async function loadCars(keys, progress) {
  const L = new GLTFLoader(); let n = 0;
  await Promise.all(keys.map(async k => {
    if (isCustom(k)) {
      const parts=buildModel(k);
      parts.box=new THREE.Box3();
      for (const m of parts.body.meshes) {
        dent(m.geo); m.geo.computeBoundingBox(); parts.box.union(m.geo.boundingBox);
      }
      parts.head=parts.pipe.lamp;
      LIB[k]=parts;
      progress?.(++n/keys.length);
      return;
    }
    const g = (await L.loadAsync(`/models/${k}.glb`)).scene, s = SCALE[k] || 1, parts = {}; g.updateMatrixWorld(true);
    for (const G of g.children) parts[G.name] = { pos: G.position.clone().multiplyScalar(s), meshes: (G.isMesh ? [G] : G.children).map(m => { const geo = m.geometry.clone(); geo.scale(s, s, s); if (G.name !== 'body' && k !== 'swift' && k !== 'bison') geo.scale(1.25, 1.1, 1.1); return { geo, role: (m.material.name || m.name).replace(/[^a-z]/g, '') }; }) };
    parts.pipe = finishBody(parts.body, k, s);
    const b = new THREE.Box3(); if (k !== 'swift' && k !== 'bison') for (const w of ['FL', 'FR', 'RL', 'RR']) { parts['wheel' + w].pos.x *= 1.07; parts['wheel' + w].pos.y *= 1.1; }
    for (const m of parts.body.meshes) { dent(m.geo); m.geo.computeBoundingBox(); b.union(m.geo.boundingBox); }
    parts.box = b; const tb = new THREE.Box3(), ty = parts.wheelFL.meshes.find(m => m.role === 'tyre'); ty.geo.computeBoundingBox(); tb.copy(ty.geo.boundingBox); parts.r = (tb.max.y - tb.min.y) / 2;
    if (k !== 'swift' && k !== 'bison') alloyWheels(parts,k);
    const lights = r => { const m = parts.body.meshes.find(q => q.role === r); if (!m) return null; m.geo.computeBoundingBox(); const q = m.geo.boundingBox; return { x: q.max.x * .78, y: (q.min.y + q.max.y) / 2, z: r === 'head' ? q.max.z : q.min.z }; };
    parts.head = parts.pipe.lamp; parts.tail = lights('tail'); LIB[k] = parts; progress?.(++n / keys.length);
  }));
}
const S = (o) => new THREE.MeshStandardMaterial(o);
const M = {
  seam: S({ color:'#141621', roughness:.65 }),
  rotor: S({color:'#565a63',metalness:.75,roughness:.42}),
  badge: S({map: badge, emissiveMap: badge, emissive: 0xffffff, emissiveIntensity:.55, roughness:.32}),
  glass: new THREE.MeshPhysicalMaterial({ color: '#101e30', roughness: .095, metalness: .45, clearcoat: 1, clearcoatRoughness:.08, envMapIntensity: 1.25 }),
  black: S({ color: '#101218', roughness: .45, metalness: .35 }), tyre: S({ color: '#0b0b0d', roughness: .92 }), plate: S({ color: '#aeb4c2', roughness: .5 }),
  rim: S({ color: '#aab2c2', roughness: .22, metalness: .95 }), chrome: S({ color: '#d5dae6', roughness: .15, metalness: 1 }),
  grille: S({ map:grille, roughness:.44, metalness:.42 }),
  head: S({ color:'#283445', metalness:.7, roughness:.16, emissive:0x395071 }),
  led: new THREE.MeshBasicMaterial({ color:new THREE.Color(2.1,3.7,5.3) }),
};
function dot(stops) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 2, 64, 64, 64); stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
const softTex = dot([[0, 1], [.35, .75], [1, 0]]), flareTex = dot([[0, 1], [.12, .5], [.4, .1], [1, 0]]);
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); for (const x of [40, 88]) { const r = g.createRadialGradient(x, 235, 2, x, 150, 118); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.45, 'rgba(255,255,255,.32)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 256); } return new THREE.CanvasTexture(c); })();
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const BEAM = new THREE.MeshBasicMaterial({ map: beamTex, color: new THREE.Color('#cfe0ff').multiplyScalar(.13), ...add, polygonOffset: true, polygonOffsetFactor: -3 });
const FLARE = new THREE.SpriteMaterial({ map: flareTex, color: new THREE.Color(.46, .8, 1.3), ...add });
const DOME = { v: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }', f: 'varying vec3 n,v; void main(){ float f=pow(1.-abs(dot(n,v)),2.2); gl_FragColor=vec4(vec3(.15,.9,1.4)*(f*1.5+.06),1.); }' };

// Мягкое отражение горизонта поверх окружения трассы.
function horizon(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal), viewMatrix);
    float skyBand = smoothstep(-.04,.075,reflected.y) * (1. - smoothstep(.08,.45,reflected.y));
    float fresnelEdge = pow(1. - saturate(dot(normal,normalize(vViewPosition))), 3.);
    outgoingLight += vec3(.74,.86,1.) * (skyBand * .115 + fresnelEdge * .16);
    // Ограничиваем блики на лаке, чтобы они не заслоняли машину при обгоне.
    float peakLight = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
    outgoingLight /= 1. + .42 * max(0.,peakLight-1.);
    #include <opaque_fragment>
  `);
}
M.glass.onBeforeCompile = horizon;

export class CarMesh {
  constructor(kind, color, name, tune) {
    const style=setup(tune);
    this.rim=M.rim.clone();
    this.rim.color.set({silver:'#aab2c2',gold:'#ffb846',carbon:'#30343e'}[style.rims]);
    const P = LIB[kind] || LIB.vector, col = new THREE.Color(color), box = P.box, len = box.max.z - box.min.z, wid = box.max.x - box.min.x;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.body = new THREE.Group(); this.root.add(this.body); this.r = P.r;
    this.paint = new THREE.MeshPhysicalMaterial({ color: col, roughness: .235, metalness: .48, clearcoat: 1, clearcoatRoughness: .105, envMapIntensity: 1.52 });
    this.tail = new THREE.MeshBasicMaterial({ map:lens, color: new THREE.Color(2.1, .26, .16) });
    // заводской износ есть у всех, остальное добавляют удары
    this.rust = { value: .2 }; this.lampAt = P.head || { x: .6, y: .7, z: box.max.z };
    surface(this.paint, { wear: this.rust, extra: horizon, seed: new THREE.Vector3(Math.random() * 7, 0, Math.random() * 7), low: [box.min.y + .02, box.min.y + (box.max.y - box.min.y) * .36] });
    if (style.finish==='matte') this.paint.setValues({roughness:.8,clearcoat:.06,metalness:.12,envMapIntensity:.52});
    if (style.finish==='pearl') this.paint.setValues({iridescence:.85,iridescenceIOR:1.55,roughness:.17,metalness:.68});
    this.baseRoughness=this.paint.roughness;
    const mat = r => r === 'rim' ? this.rim : r === 'paint' ? this.paint : r === 'tail' ? this.tail : M[r] || M.black;
    const put = (part, to) => part.meshes.forEach(({ geo, role }) => { const m = new THREE.Mesh(geo, mat(role)); m.castShadow = role !== 'head' && role !== 'led' && role !== 'tail'; m.receiveShadow = role === 'paint' || role === 'black'; to.add(m); });
    put(P.body, this.body);
    this.wheels = ['FL', 'FR', 'RL', 'RR'].map((w, i) => { const h = new THREE.Group(), g = new THREE.Group(), p = P['wheel' + w]; put(p, g); h.add(g); h.position.copy(p.pos); this.root.add(h); return { h, g, front: i < 2, y: p.pos.y, sx: Math.sign(p.pos.x), sz: Math.sign(p.pos.z) }; });
    const flat = (m, w, l, y, z = 0, order = 1) => { const o = new THREE.Mesh(PLANE, m); o.scale.set(w, 1, l); o.position.set(0, y, z); o.renderOrder = order; this.root.add(o); return o; };
    this.shadow = flat(new THREE.MeshBasicMaterial({ map: softTex, color: 0, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), wid * 1.5, len * 1.38, .04);
    this.under = flat(new THREE.MeshBasicMaterial({ map: softTex, color: col.clone().multiplyScalar(.085), ...add, polygonOffset: true, polygonOffsetFactor: -4 }), wid * 1.75, len * 1.35, .05, 0, 2);
    this.beam = flat(BEAM, 9, 20, .06, len / 2 + 10.2, 2);
    this.flares = P.head ? [-1, 1].map(q => { const f = new THREE.Sprite(FLARE); f.scale.setScalar(.95); f.position.set(q * P.head.x, P.head.y, P.head.z + .06); this.body.add(f); return f; }) : [];
    this.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.28, .92, 2.6), ...add, opacity: .64 });
    this.flames = [-1, 1].map(q => { const m = new THREE.Mesh(new THREE.ConeGeometry(.09, 1, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -.5), this.flameMat); m.position.set(q * P.pipe.x, P.pipe.y, P.pipe.z); this.body.add(m); return m; });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2.95, 28, 18), new THREE.ShaderMaterial({ ...add, vertexShader: DOME.v, fragmentShader: DOME.f })); this.dome.scale.y = .75; this.dome.position.y = .8; this.dome.visible = false; this.root.add(this.dome);
    this.top = box.max.y; this.mark = new THREE.Mesh(new THREE.TorusGeometry(1.5, .09, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.8, .5) })); this.mark.position.y = this.top + 1.3; this.mark.visible = false; this.root.add(this.mark);
    if (name) { this.tag = this.label(name, color); this.root.add(this.tag); }
    this.sp = { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0 }; this.spinA = 0; this.slopeA = 0; this.t = Math.random() * 9;
  }
  label(name, color) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; this.tc = c; this.tn = name; this.tcol = color; this.tt = new THREE.CanvasTexture(c); this.tt.colorSpace = THREE.SRGBColorSpace; this.drawTag(100);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tt, transparent: true, depthWrite: false, fog: false })); s.scale.set(4.2, 1.05, 1); s.position.y = this.top + 1.15; return s;
  }
  drawTag(hp) {
    if (!this.tc || hp === this.hp) return; this.hp = hp; const g = this.tc.getContext('2d'); g.clearRect(0, 0, 256, 64);
    g.font = '700 30px Bahnschrift, Arial'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(5,7,16,.85)'; g.strokeText(this.tn, 128, 32, 240); g.fillStyle = '#fff'; g.fillText(this.tn, 128, 32, 240);
    g.fillStyle = 'rgba(5,7,16,.8)'; g.fillRect(56, 44, 144, 10); g.fillStyle = hp < 35 ? '#ff4d5e' : this.tcol; g.fillRect(58, 46, 140 * hp / 100, 6); this.tt.needsUpdate = true;
  }
  bump(v) { this.sp.hv -= v; } // удар по подвеске
  // s: {x,y,z,yaw,steer,v,slope,flags,ax,ay,rough}
  update(s, dt) {
    const wear=1-(s.hp ?? 100)/100;
    if (wear!==this.wear) {
      this.wear=wear; this.rust.value=.2+wear*.75;
      this.paint.roughness=Math.min(1,this.baseRoughness+wear*.42);
      for (const part of this.body.children) if (part.morphTargetInfluences) part.morphTargetInfluences[0]=wear;
    }
    this.t += dt; const f = s.flags, R = this.root, q = this.sp;
    R.visible = !(f & 16); R.position.set(s.x, s.y, s.z);
    this.spinA = f & 8 ? this.spinA + dt * 11 : this.spinA % 6.2832 < .25 ? 0 : this.spinA + dt * 11;
    this.slopeA += (-Math.atan(s.slope || 0) - this.slopeA) * (1 - Math.exp(-12 * dt)); R.rotation.set(this.slopeA, s.yaw + this.spinA, 0);
    // подвеска: клевок при торможении, приседание при разгоне, крен в повороте
    const h = Math.min(dt, .033), spring = (p, v, want, k, d) => { const a = (want - q[p]) * k - q[v] * d; q[v] += a * h; q[p] += q[v] * h; };
    const C = (v, m) => Math.max(-m, Math.min(m, v)); if (s.rough) q.hv += (Math.random() - .5) * s.rough * Math.min(1, s.v / 25);
    spring('p', 'pv', C(-(s.ax || 0) * .0016, .06), 130, 13); spring('r', 'rv', C((s.ay || 0) * .0019, .1), 110, 12); spring('h', 'hv', 0, 170, 14); q.h = C(q.h, .16);
    this.body.rotation.set(q.p, 0, q.r); this.body.position.y = q.h;
    for (const w of this.wheels) { w.g.rotation.x += (s.v * dt / this.r) * (s.rev ? -1 : 1); if (w.front) w.h.rotation.y = -(s.steer || 0) * .45; w.h.position.y = w.y + C(-q.r * w.sx * .5 + (s.rough ? (Math.random() - .5) * .04 * Math.min(1, s.v / 25) : 0), .07); }
    this.tail.color.setRGB(f & 4 ? 6 : 2.1, f & 4 ? .82 : .26, f & 4 ? .5 : .16);
    this.tail.color.multiplyScalar(1-wear*.6);
    this.under.material.color.copy(this.paint.color).multiplyScalar(f & 2 ? .42 : .085);
    if (f & 4) this.under.material.color.r += .48;
    const bo = !!(f & 2); this.flames.forEach(m => { m.visible = bo; m.scale.set(1, 1, .68 + Math.random() * .66); });
    this.dome.visible = !!(f & 32); this.mark.visible = !!(f & 128); this.mark.rotation.y = this.t * 3; this.mark.scale.setScalar(1 + Math.sin(this.t * 12) * .12);
    this.body.visible = !(f & 64) || Math.sin(this.t * 38) > -.2;
    const face = s.cam ? Math.max(0, (s.cam.x - s.x) * Math.sin(s.yaw) + (s.cam.z - s.z) * Math.cos(s.yaw)) / (Math.hypot(s.cam.x - s.x, s.cam.z - s.z) || 1) : .4; this.flares.forEach(m => { m.visible = face > .05; m.scale.setScalar(.25 + face * 1.1); });
    this.beam.visible = !s.lit;
    if (this.tag && s.cam) { const d = Math.hypot(s.cam.x - s.x, s.cam.z - s.z), k = Math.min(1.5, Math.max(.3, d / 26)); this.tag.visible = d > 6; this.tag.scale.set(4.2 * k, 1.05 * k, 1); this.tag.position.y = this.top + .35 + .8 * k; this.tag.material.opacity = Math.min(1, (d - 6) / 5); }
    const up = Math.max(0, (s.gy ?? s.y) - s.y), hi = Math.max(0, s.y - (s.gy ?? s.y)); this.shadow.position.y = .04 + up - hi; this.under.position.y = .05 + up - hi; this.beam.position.y = .06 + up - hi; this.shadow.material.opacity = .8 / (1 + hi);
  }
  dispose() { this.root.removeFromParent(); this.tt?.dispose(); this.tag?.material.dispose(); for (const m of [this.rim, this.paint, this.tail, this.flameMat, this.shadow.material, this.under.material, this.dome.material, this.mark.material]) m.dispose(); this.flames.forEach(m => m.geometry.dispose()); this.dome.geometry.dispose(); this.mark.geometry.dispose(); }
}
