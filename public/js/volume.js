import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Объёмный свет. Конус считается честным проходом луча сквозь него, поэтому виден с любой стороны и без полос.
const VERT = `varying vec3 vP, vC; varying float vF, vD;
  void main() { mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    vP = position; vC = (inverse(m) * vec4(cameraPosition, 1.)).xyz; vec4 w = m * vec4(position, 1.); vD = distance(w.xyz, cameraPosition);
    // изнутри конуса луч гаснет, а не пропадает рывком
    vF = vC.y < 0. && vC.y > -1.15 ? smoothstep(.95, 1.7, length(vC.xz) / max(-vC.y, .06)) : 1.;
    gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `varying vec3 vP, vC; varying float vF, vD; uniform vec3 color; uniform float time, fade, haze, core;
  float dust(vec3 p) { return .72 + .28 * sin(p.x * 9. + time * .7 + sin(p.y * 7. - time * .5) * 1.7) * sin(p.z * 8. - time * .4 + sin(p.y * 11. + time * .3)); }
  void main() {
    vec3 d = normalize(vP - vC); float t0 = length(vP - vC), a = dot(d.xz, d.xz) - d.y * d.y, b = dot(vC.xz, d.xz) - vC.y * d.y, c = dot(vC.xz, vC.xz) - vC.y * vC.y, D = max(b * b - a * c, 0.), q = sqrt(D);
    float r1 = (-b - q) / a, r2 = (-b + q) / a, lo = min(r1, r2), hi = max(r1, r2), t1 = t0 + 3.; if (lo > t0 + 1e-3) t1 = lo; else if (hi > t0 + 1e-3) t1 = hi;
    if (d.y < -1e-4) t1 = min(t1, (-1. - vC.y) / d.y); if (d.y > 1e-4) t1 = min(t1, -vC.y / d.y); t1 = min(t1, t0 + 3.);
    float n = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), dt = max(t1 - t0, 0.) / 9., s = 0.;
    for (int i = 0; i < 9; i++) { vec3 p = vC + d * (t0 + (float(i) + n) * dt); float h = clamp(-p.y, .02, 1.), r = min(length(p.xz) / h, 1.); s += pow(1. - r * r, core) * dust(p) * (1. - smoothstep(fade, 1., h)) * smoothstep(.0, .05, h) / (.18 + h * h * 2.2); }
    float v = s * dt * vF * exp(-haze * haze * vD * vD) * smoothstep(3., 12., vD); gl_FragColor = vec4(color * v, 1.);
  }`;
const cone = () => new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -.5, 0);
const material = (color, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, fade: { value: o.fade ?? .72 }, haze: { value: o.haze ?? .003 }, core: { value: o.core ?? 1.6 } } });

export class Volume {
  // heads: [x, y, z] головок фонарей
  constructor(world, heads) {
    const T = world.T, S = world.scene, o = this.o = new THREE.Object3D(), c = new THREE.Color(T.line).lerp(new THREE.Color('#fff0dc'), .5); this.w = world; this.mats = [];
    if (T.day) return;
    const add = (n, color, opt) => { const m = new THREE.InstancedMesh(cone(), material(color, opt), n); m.frustumCulled = false; m.renderOrder = 4; S.add(m); this.mats.push(m.material); return m; };
    this.lamps = add(heads.length, c.multiplyScalar(T.snow ? .75 : .6), { haze: T.dens * 1.3 }); heads.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.scale.set(5.4, 8.6, 5.4); o.rotation.set(0, 0, 0); o.updateMatrix(); this.lamps.setMatrixAt(i, o.matrix); });
    this.beams = add(20, new THREE.Color('#cfe2ff').multiplyScalar(T.snow || T.rain ? .34 : .24), { haze: T.dens, core: 2.2, fade: .35 });
    if (T.sweep) { const R = world.trk; this.sky = add(6, new THREE.Color(T.wall).lerp(new THREE.Color('#dfe8ff'), .45).multiplyScalar(.4), { haze: .0006, core: 1.4, fade: .3 }); this.spots = Array.from({ length: 6 }, (_, i) => { const k = Math.floor((i + .5) / 6 * R.n), q = i % 2 ? 1 : -1; return [R.px[k] - R.tz[k] * q * 95, R.pz[k] + R.tx[k] * q * 95, i]; }); }
  }
  update(time, cars) {
    for (const m of this.mats) m.uniforms.time.value = time; const o = this.o;
    if (this.sky) { this.spots.forEach(([x, z, i], k) => { o.position.set(x, 6, z); o.scale.set(17, 330, 17); o.rotation.set(Math.PI + Math.sin(time * .21 + i * 2) * .5, 0, Math.cos(time * .17 + i * 1.3) * .5); o.updateMatrix(); this.sky.setMatrixAt(k, o.matrix); }); this.sky.instanceMatrix.needsUpdate = true; }
    if (this.beams && cars) { let n = 0; for (const c of cars.values()) { if (c.flags & 16 || n >= 20) continue; const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), L = c.mesh.lampAt; for (const q of [-1, 1]) { o.position.set(c.x + sx * L.z + sz * q * L.x, c.y + L.y, c.z + sz * L.z - sx * q * L.x); o.rotation.set(-Math.PI / 2 - Math.atan(c.slope || 0) + .02, c.yaw, 0, 'YXZ'); o.scale.set(2.3, 17, 1.3); o.updateMatrix(); this.beams.setMatrixAt(n++, o.matrix); } } o.rotation.order = 'XYZ'; this.beams.count = n; this.beams.instanceMatrix.needsUpdate = true; }
  }
}

// Лучи от солнца: яркие места кадра размываются по направлению к нему
export class Rays extends Pass {
  constructor() {
    super(); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.power = 0; this.v = new THREE.Vector3();
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, sun: { value: new THREE.Vector2() }, asp: { value: 1 }, cut: { value: new THREE.Vector2(.42, 1.2) } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform sampler2D t; uniform vec2 sun, cut; uniform float asp; varying vec2 u; void main(){ vec2 d=(sun-u)/30.; float n=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec3 s=vec3(0.); float w=1.; vec2 p=u+d*n;
        for(int i=0;i<30;i++){ vec3 c=min(texture2D(t,clamp(p,.001,.999)).rgb,vec3(4.)); vec2 q=(p-sun)*vec2(asp,1.); s+=c*smoothstep(cut.x,cut.y,dot(c,vec3(.21,.72,.07)))*exp(-dot(q,q)*7.)*w; w*=.965; p+=d; } s*=2.6/30.; gl_FragColor=vec4(s/(1.+dot(s,vec3(.33))*.9),1.); }` }); this.q = new FullScreenQuad(this.m);
  }
  setSize(w, h) { this.rt.setSize(Math.max(4, w >> 2), Math.max(4, h >> 2)); this.m.uniforms.asp.value = w / h; }
  // dir — направление на солнце; возвращает силу лучей для этого кадра
  aim(camera, dir, k, day) { this.m.uniforms.cut.value.set(day ? 1.02 : .42, day ? 2.1 : 1.2); const v = this.v.copy(camera.position).addScaledVector(dir, 1000).applyMatrix4(camera.matrixWorldInverse); if (v.z > -1) return this.power = 0; v.applyMatrix4(camera.projectionMatrix); this.m.uniforms.sun.value.set(v.x * .5 + .5, v.y * .5 + .5); return this.power = k * (1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(v.x), Math.abs(v.y)), .8, 1.7)); }
  render(renderer, write, read) { if (this.power < .01) return; this.m.uniforms.t.value = read.texture; renderer.setRenderTarget(this.rt); this.q.render(renderer); }
  dispose() { this.rt.dispose(); this.m.dispose(); this.q.dispose(); }
}
