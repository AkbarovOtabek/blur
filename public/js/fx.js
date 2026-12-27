import * as THREE from 'three';
const N = 1400, SK = 700;
export class Fx {
  constructor(scene) {
    this.scene = scene; this.i = 0; this.temp = [];
    this.p = Array.from({ length: N }, () => ({ life: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3).fill(-999); this.col = new Float32Array(N * 4); this.size = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('c', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('s', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 c; attribute float s; varying vec4 k; void main(){ k=c; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(220.,s*620./max(.5,-p.z)); }',
      fragmentShader: 'varying vec4 k; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-d); gl_FragColor=vec4(k.rgb*a*a*k.a,1.); }' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; scene.add(this.pts);
    // дым и пыль: обычное смешивание, цвет не светится
    this.sm = Array.from({ length: 420 }, () => ({ life: 0 })); this.smi = 0; const zg = this.zg = new THREE.BufferGeometry(); this.zp = new Float32Array(1260).fill(-999); this.zc = new Float32Array(1680); this.zs = new Float32Array(420);
    zg.setAttribute('position', new THREE.BufferAttribute(this.zp, 3)); zg.setAttribute('c', new THREE.BufferAttribute(this.zc, 4)); zg.setAttribute('s', new THREE.BufferAttribute(this.zs, 1));
    const zm = new THREE.Points(zg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: m.vertexShader.replace('220.', '420.').replace('gl_PointSize', 'k.a*=smoothstep(3.,11.,-p.z); gl_PointSize'), fragmentShader: 'varying vec4 k; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,d); gl_FragColor=vec4(k.rgb,a*k.a); }' })); zm.frustumCulled = false; zm.renderOrder = 3; scene.add(zm);
    const sg = this.sg = new THREE.BufferGeometry(); this.sp = new Float32Array(SK * 12); sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); const ix = []; for (let i = 0; i < SK; i++) { const o = i * 4; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } sg.setIndex(ix);
    const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#05060a', transparent: true, opacity: .55, side: 2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); sm.frustumCulled = false; scene.add(sm); this.si = 0; this.last = new Map();
  }
  emit(x, y, z, vx, vy, vz, col, size, life, o = {}) { const p = this.p[this.i = (this.i + 1) % N]; Object.assign(p, { x, y, z, vx, vy, vz, r: col[0], g: col[1], b: col[2], size, life, max: life, grav: o.grav || 0, grow: o.grow || 0 }); }
  smoke(x, y, z, vx, vy, vz, size, life, a, c) { const p = this.sm[this.smi = (this.smi + 1) % 420]; const L = this.light || .55; Object.assign(p, { x, y, z, vx, vy, vz, size, life, max: life, a, c: [c[0] * L, c[1] * L, c[2] * L] }); }
  burst(x, y, z, n, sp, col, size = .5, life = .6, o = { grav: 14 }) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random(), s = sp * (.3 + Math.random()); this.emit(x, y, z, Math.cos(a) * s, u * s * .8, Math.sin(a) * s, col, size * (.5 + Math.random()), life * (.5 + Math.random()), o); } }
  explode(x, y, z) { this.burst(x, y, z, 60, 22, [3, 1.2, .3], .7, .8); this.burst(x, y, z, 24, 7, [1.6, .5, .2], 3, .7, { grow: 5 }); this.ring(x, y, z, '#ff9a4a', 14); }
  ring(x, y, z, color, r) { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, side: 2, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.set(x, y + .3, z); this.add(m, .5, u => { m.scale.setScalar(.5 + r * u); m.material.opacity = 1 - u; }); }
  bolt(x, y, z) {
    const pts = []; for (let i = 0; i <= 14; i++) { const k = i / 14; pts.push(new THREE.Vector3(x + (Math.random() - .5) * 9 * k, y + k * 85, z + (Math.random() - .5) * 9 * k)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .05), 40, .35, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.4, 2), transparent: true })); this.add(m, .35, u => { m.material.opacity = (1 - u) * (Math.random() > .3 ? 1 : .3); }); this.ring(x, y, z, '#f1ff4a', 9); this.burst(x, y + 1, z, 40, 18, [3, 3, 1], .5, .6);
  }
  tie(get, d) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1, 3) })); this.add(m, d, () => { const [a, b] = get(); if (!a || !b) { m.visible = false; return; } m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .8, (a.z + b.z) / 2); m.scale.z = Math.max(.1, a.distanceTo(b)); m.lookAt(b.x, b.y + .8, b.z); }); }
  add(m, life, fn) { this.scene.add(m); this.temp.push({ m, t: 0, life, fn }); fn(0); }
  skid(id, x, y, z, yaw) {
    const rx = -Math.cos(yaw), rz = Math.sin(yaw), l = this.last.get(id);
    if (l && Math.hypot(x - l.x, z - l.z) < .7) return;
    if (l && Math.hypot(x - l.x, z - l.z) < 6) for (const q of [-.85, .85]) { const o = this.si * 12; this.si = (this.si + 1) % SK; this.sp.set([l.x + l.rx * (q - .13), l.y + .035, l.z + l.rz * (q - .13), l.x + l.rx * (q + .13), l.y + .035, l.z + l.rz * (q + .13), x + rx * (q - .13), y + .035, z + rz * (q - .13), x + rx * (q + .13), y + .035, z + rz * (q + .13)], o); this.sg.attributes.position.needsUpdate = true; }
    this.last.set(id, { x, y, z, rx, rz });
  }
  noSkid(id) { this.last.delete(id); }
  update(dt) {
    for (let i = 0; i < N; i++) { const p = this.p[i]; if (p.life <= 0) { if (this.size[i]) { this.size[i] = 0; this.pos[i * 3 + 1] = -999; } continue; }
      p.life -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt; const a = Math.max(0, p.life / p.max);
      this.pos.set([p.x, p.y, p.z], i * 3); this.col.set([p.r, p.g, p.b, a], i * 4); this.size[i] = p.size; }
    for (const k of ['position', 'c', 's']) this.g.attributes[k].needsUpdate = true;
    for (let i = 0; i < 420; i++) { const p = this.sm[i]; if (p.life <= 0) { if (this.zs[i]) { this.zs[i] = 0; this.zp[i * 3 + 1] = -999; } continue; } p.life -= dt; const d = Math.exp(-1.8 * dt); p.vx *= d; p.vz *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += 3.2 * dt; this.zp.set([p.x, p.y, p.z], i * 3); this.zc.set([...p.c, p.a * Math.max(0, p.life / p.max)], i * 4); this.zs[i] = p.size; }
    for (const k of ['position', 'c', 's']) this.zg.attributes[k].needsUpdate = true;
    this.temp = this.temp.filter(e => { e.t += dt; if (e.t >= e.life) { e.m.removeFromParent(); e.m.geometry.dispose(); e.m.material.dispose(); return false; } e.fn(e.t / e.life); return true; });
  }
}
