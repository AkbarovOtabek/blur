import * as THREE from 'three';
import { at } from '/shared/track.js';
import { ITEMS } from './items.js';
import { pbr, surface } from './pbr.js';
import { Street } from './street.js';
import { RoadMirror } from './reflect.js';
import { Volume } from './volume.js';

const THEMES = {
  pulse: { top:'#050720', mid:'#133455', low:'#ff615d', fog:'#202342', dens:.0029, ground:'#0d1629', line:'#ffad50', wall:'#22ffee', hemi:0x98cdff, sun:0xff9990, dir:[.2,.4,1], sunK:1.8, hemiK:1, env:.85, gloss:.5, sweep:1 },
  summit: { top:'#29538d', mid:'#93c6ef', low:'#ffe3bb', fog:'#cad8ed', dens:.00165, ground:'#c4d4de', line:'#ff8426', wall:'#2779ff', hemi:0xc6ddff, sun:0xffdcb4, dir:[-.6,.65,.9], sunK:2.65, hemiK:1.1, env:.65, day:1, bank:1, side:'#7b8594', dirt:'#957e68', light:1 },
  port:   { top: '#050a1c', mid: '#0d2b45', low: '#e0793a', fog: '#12283a', dens: 0.0030, ground: '#0d1a22', line: '#ffb03a', wall: '#19d3ff', hemi: 0x7fb4d8, sun: 0xffb27a, dir: [-1, 0.5, 0.4], sunK: 2.6, hemiK: .85, env: .55 },
  canyon: { top: '#231447', mid: '#a13a5c', low: '#ffb25e', fog: '#7a3a4e', dens: 0.0024, ground: '#6b3227', line: '#ffe27a', wall: '#ff5a3a', hemi: 0xffb9a0, sun: 0xffa060, dir: [0.7, 0.45, 0.6], sunK: 3.4, hemiK: .9, env: .5 },
  city:   { top: '#04040f', mid: '#1a1240', low: '#5a2a8a', fog: '#1a1438', dens: 0.0032, ground: '#0a0a16', line: '#5affd0', wall: '#ff4fa0', hemi: 0x9a90ff, sun: 0x8fb0ff, dir: [0.3, 0.8, -0.5], sunK: .9, hemiK: .9, env: .8, rain: 1, gloss: .62, sweep: 1 },
  north:  { top: '#050b22', mid: '#12395c', low: '#7fa6c8', fog: '#54789a', dens: 0.0034, ground: '#b9cde0', line: '#ff8a3a', wall: '#4ad8ff', hemi: 0xa9c8f0, sun: 0xd7e6ff, dir: [-0.5, 0.55, 0.6], sunK: 1.7, hemiK: .95, env: .6, aurora: 1, bank: 1, side: '#8fa6bd', snow: 1, light: .8 },
  coast:  { top: '#1f6fc4', mid: '#6db7ea', low: '#dff0f5', fog: '#bcdcec', dens: 0.0013, ground: '#d9bf8a', line: '#ffffff', wall: '#ff6a4a', hemi: 0xcfe8ff, sun: 0xfff0d0, dir: [0.55, 0.8, -0.35], sunK: 3.1, hemiK: 1.25, env: .55, day: 1, bank: 1, side: '#c2a673', dirt: '#d8b47a', light: 1.05 },
  plant:  { top: '#0f1712', mid: '#33452f', low: '#c9a04a', fog: '#4b5236', dens: 0.0042, ground: '#2a2c26', line: '#ffd21a', wall: '#ff7a1a', hemi: 0xb5c49a, sun: 0xffd58a, dir: [0.8, 0.42, 0.3], sunK: 2.3, hemiK: .85, env: .5, dirt: '#6d675c' },
};
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function tex(w, h, draw, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw)); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
const glow = (c, k = 1.6) => new THREE.Color(c).multiplyScalar(k);

// Лента вдоль трассы между двумя линиями; a и b: i -> [боковое смещение, высота]
function ribbon(trk, a, b, mat, vlen = 16) {
  const n = trk.n, pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx = [];
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    [a(i), b(i)].forEach(([lat, y], j) => {
      const o = k * 6 + j * 3;
      pos[o] = trk.px[i] - trk.tz[i] * lat; pos[o + 1] = y; pos[o + 2] = trk.pz[i] + trk.tx[i] * lat;
      uv[k * 4 + j * 2] = j; uv[k * 4 + j * 2 + 1] = k * trk.step / vlen;
    });
    if (k < n) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

export function makeSky(T) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(T.top) }, mid: { value: new THREE.Color(T.mid) }, low: { value: new THREE.Color(T.low) }, dir: { value: new THREE.Vector3(...T.dir).normalize() }, day: { value: T.day || 0 }, aur: { value: T.aurora || 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,dir; uniform float day,aur,time;
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec3 q=vec3(i,1.); return mix(mix(fract(sin(dot(q.xy,vec2(12.98,78.23)))*43758.5),fract(sin(dot(q.xy+vec2(1,0),vec2(12.98,78.23)))*43758.5),f.x),mix(fract(sin(dot(q.xy+vec2(0,1),vec2(12.98,78.23)))*43758.5),fract(sin(dot(q.xy+vec2(1,1),vec2(12.98,78.23)))*43758.5),f.x),f.y); }
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.98,78.23,37.72)))*43758.54); }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); 
        vec3 c=mix(mix(low,mid,smoothstep(0.,.16,y)),top,smoothstep(.12,.6,y));
        vec3 f=normalize(vec3(dir.x,.15*length(dir.xz),dir.z)); float s=max(dot(v,f),0.);
        c+=low*(pow(s,300.)*2.+pow(s,14.)*.35);
        c+=(low+.24)*smoothstep(.99905,.99928,s)*3.;
        if(day==0. && y>.015){
          vec2 uv=v.xz/(y+.09)*vec2(.64,1.8)+vec2(time*.009,0.);
          float veil=smoothstep(.39,.83,.65*n2(uv)+.35*n2(uv*2.6));
          c=mix(c,mid*.54+low*.14*pow(s,6.),veil*smoothstep(.02,.12,y)*.52);
        }
        vec3 g=floor(v*170.); float st=step(.9975,h(g))*smoothstep(.15,.5,y); c+=vec3(.8)*st*h(g+3.)*(1.-day);
        if(day>0.&&v.y>.02){ vec2 p=v.xz/(v.y+.12)*1.6+time*.01; float cl=0.,a=.5; for(int i=0;i<5;i++){ cl+=a*n2(p); p=p*2.1+7.; a*=.5; } c=mix(c,vec3(1.05),smoothstep(.5,.78,cl)*smoothstep(.02,.2,v.y)*.85); }
        if(aur>0.&&v.y>.05){ float x=atan(v.x,v.z)*3.; float w=sin(x*1.3+time*.12)*.09+n2(vec2(x*2.,time*.15))*.16; float b=v.y-.22-w; float s2=smoothstep(0.,.03,b)*exp(-max(b,0.)*7.)*(.55+.45*n2(vec2(x*16.,time*.4))); c+=mix(vec3(.1,1.1,.55),vec3(.5,.2,1.),clamp(b*4.,0.,1.))*s2*.8; }
        gl_FragColor=vec4(c,1.);
      }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 20), m); s.frustumCulled = false; s.renderOrder = -1; return s;
}

export class World {
  constructor(trk, env, hq = true, full = hq) {
    this.hq = hq; this.blocks = []; this.flat = []; // flat: всё, что лежит на дороге и не должно отражаться в ней самой
    this.trk = trk; this.scene = new THREE.Scene(); this.time = 0;
    const T = this.T = THEMES[trk.def.theme], S = this.scene, R = rng(77 + trk.n);
    S.fog = new THREE.FogExp2(T.fog, T.dens); S.environment = env; S.environmentIntensity = T.env;
    this.sky = makeSky(T); S.add(this.sky);
    S.add(new THREE.HemisphereLight(T.hemi, T.ground, T.hemiK));
    const sun = new THREE.DirectionalLight(T.sun, T.sunK); S.add(sun, sun.target); this.sun = sun;
    if (hq) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 10; c.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; }
    if (full && (trk.mix[1] || T.gloss)) this.mirror = new RoadMirror();
    this.road(R); this.ground(R); this.street = new Street(this, rng(311 + trk.n)); this.scenery(R); this.street.build(); this.lamps(); if (hq) this.volume = new Volume(this, this.heads); this.signs(); this.gate(); this.kerbs(); this.pads(); this.pickups(); if (T.rain) this.rain(); if (T.snow) this.snowfall();
  }
  clear(x, z, r) {
    const t = this.trk, q = (t.half + r) ** 2;
    for (let i = 0; i < t.n; i += 2) if ((x - t.px[i]) ** 2 + (z - t.pz[i]) ** 2 < q) return false;
    return true;
  }
  free(x, z, r) { return this.clear(x, z, r) && !this.blocks.some(b => (x - b[0]) ** 2 + (z - b[1]) ** 2 < (b[2] + r * .8) ** 2); }
  road(R) {
    const t = this.trk, T = this.T, S = this.scene, h = t.half, Y = d => i => t.py[i] + d, cany = t.id === 'canyon', bank = cany || !!T.bank;
    // рельеф: один шум даёт и карту нормалей, и карту луж
    const relief = (amp, big) => { const N = 512, hgt = new Float32Array(N * N), c = canvas(N, N, () => { }), g = c.getContext('2d'), im = g.createImageData(N, N);
      for (let k = 0; k < big; k++) { const x0 = R() * N, y0 = R() * N, rr = 4 + R() * 26, a = (R() - .5) * 3; for (let y = -rr | 0; y < rr; y++) for (let x = -rr | 0; x < rr; x++) { const d = Math.hypot(x, y) / rr; if (d < 1) hgt[((y0 + y + N | 0) % N) * N + (x0 + x + N | 0) % N] += a * (1 - d * d) ** 2; } }
      for (let k = 0; k < N * N; k++) hgt[k] += R() * amp;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (y * N + x) * 4, h0 = hgt[y * N + x], dx = hgt[y * N + (x + 1) % N] - h0, dy = hgt[((y + 1) % N) * N + x] - h0; im.data[q] = 128 - dx * 90; im.data[q + 1] = 128 - dy * 90; im.data[q + 2] = 255; im.data[q + 3] = 255; }
      g.putImageData(im, 0, 0); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.repeat.set(2, 1); m.anisotropy = 8; return m; };
    const grain = (g, w, H, base, lo, hi, tint) => { g.fillStyle = base; g.fillRect(0, 0, w, H); for (let i = 0; i < 16000; i++) { const v = lo + R() * (hi - lo) | 0; g.fillStyle = `rgba(${v + tint[0]},${v + tint[1]},${v + tint[2]},.4)`; g.fillRect(R() * w, R() * H, 1 + R() * 2, 1 + R() * 3); } };
    const marks = (g, w, H, a) => { g.fillStyle = `rgba(235,238,250,${a})`; g.fillRect(w / 3 - 4, 0, 8, H * .45); g.fillRect(w * 2 / 3 - 4, 0, 8, H * .45); };
    const cracks = (g, w, H) => { g.strokeStyle = 'rgba(8,9,13,.55)'; g.lineWidth = 2; for (let k = 0; k < 9; k++) { let x = R() * w, y = R() * H; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 9; q++) g.lineTo(x += (R() - .5) * 46, y += R() * 34); g.stroke(); } g.fillStyle = 'rgba(12,13,18,.4)'; for (let k = 0; k < 4; k++) g.fillRect(R() * w * .8, R() * H * .8, 60 + R() * 110, 50 + R() * 90); };
    const dry = tex(1024, 1024, (g, w, H) => { grain(g, w, H, cany ? '#4a4044' : '#33363f', 30, 100, cany ? [8, 2, 0] : [0, 1, 6]); cracks(g, w, H); g.fillStyle = 'rgba(0,0,0,.17)'; for (const x of [.09, .2, .42, .53, .75, .86]) g.fillRect(x * w, 0, w * .05, H); marks(g, w, H, .8); });
    const road = ribbon(t, i => [-h, Y(0)(i)], i => [h, Y(0)(i)], new THREE.MeshStandardMaterial({ map: dry, normalMap: relief(.35, 160), roughness: T.gloss ? .62 : .82, metalness: .02, side: 2 })); if (this.mirror && T.gloss) surface(road.material, { mirror: this.mirror, strength: T.gloss }); road.receiveShadow = true; S.add(road); this.flat.push(road);
    // мокрые и грунтовые участки ложатся сверху с мягким краем
    const over = (kind, mat, y) => { if (!t.mix[kind]) return; const m = ribbon(t, i => [-h, Y(y)(i)], i => [h, Y(y)(i)], mat), n = t.n, c = new Float32Array((n + 1) * 8).fill(1); let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = t.surf[i] === kind ? 1 : 0; for (let p = 0; p < 6; p++) a = a.map((v, i) => (a[(i + n - 1) % n] + v + a[(i + 1) % n]) / 3); for (let k = 0; k <= n; k++) c[k * 8 + 3] = c[k * 8 + 7] = a[k % n]; m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 4)); m.receiveShadow = true; m.renderOrder = 0; S.add(m); this.flat.push(m); };
    const lay = o => new THREE.MeshStandardMaterial({ side: 2, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...o });
    const wetMap = tex(1024, 1024, (g, w, H) => { grain(g, w, H, '#14161e', 10, 48, [0, 1, 6]); marks(g, w, H, .62); });
    const puddle = tex(512, 512, (g, w, H) => { g.fillStyle = 'rgb(0,95,0)'; g.fillRect(0, 0, w, H); for (let k = 0; k < 34; k++) { const x = R() * w, y = R() * H, rr = 20 + R() * 75; for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, H], [0, -H]]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr); q.addColorStop(0, 'rgba(0,14,0,1)'); q.addColorStop(.7, 'rgba(0,20,0,.9)'); q.addColorStop(1, 'rgba(0,20,0,0)'); g.fillStyle = q; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2); } } }); puddle.colorSpace = THREE.NoColorSpace;
    const wn = relief(.12, 60), wet = lay({ map: wetMap, normalMap: wn, normalScale: new THREE.Vector2(.35, .35), roughnessMap: puddle, roughness: 1, metalness: .25, envMapIntensity: 1.7 }); if (this.mirror) surface(wet, { mirror: this.mirror, strength: 1 }); over(1, wet, .012);
    const dirt = tex(1024, 1024, (g, w, H) => { grain(g, w, H, T.dirt || '#8d5534', 60, 150, t.id === 'plant' ? [0, 0, -6] : [40, 0, -30]); for (const x of [.13, .27, .46, .58, .74, .86]) { const q = g.createLinearGradient(x * w - 40, 0, x * w + 40, 0); q.addColorStop(0, 'rgba(60,28,14,0)'); q.addColorStop(.5, 'rgba(60,28,14,.55)'); q.addColorStop(1, 'rgba(60,28,14,0)'); g.fillStyle = q; g.fillRect(x * w - 40, 0, 80, H); } for (let k = 0; k < 420; k++) { const v = 90 + R() * 90 | 0; g.fillStyle = t.id === 'plant' ? `rgb(${v},${v - 4},${v - 14})` : t.id === 'coast' ? `rgb(${v + 60},${v + 38},${v + 4})` : `rgb(${v + 30},${v * .72 | 0},${v * .5 | 0})`; g.beginPath(); g.ellipse(R() * w, R() * H, 1 + R() * 5, 1 + R() * 4, R() * 3, 0, 7); g.fill(); } });
    const dn = relief(.8, 420); over(2, lay({ map: dirt, normalMap: dn, normalScale: new THREE.Vector2(1.6, 1.6), roughness: .97 }), .012);
    if (t.mix[3]) { const snow = tex(1024, 1024, (g, w, H) => { grain(g, w, H, '#dbe6f2', 190, 250, [-10, -2, 5]); for (const x of [.13, .27, .46, .58, .74, .86]) { const q = g.createLinearGradient(x * w - 42, 0, x * w + 42, 0); q.addColorStop(0, 'rgba(96,118,146,0)'); q.addColorStop(.5, 'rgba(96,118,146,.5)'); q.addColorStop(1, 'rgba(96,118,146,0)'); g.fillStyle = q; g.fillRect(x * w - 42, 0, 84, H); } }); over(3, lay({ map: snow, normalMap: relief(.3, 300), normalScale: new THREE.Vector2(.9, .9), roughness: .72 }), .012); }
    const line = new THREE.MeshBasicMaterial({ color: glow(T.line, 1.3), side: 2 }), wc = new THREE.Color(T.wall), rail = new THREE.MeshBasicMaterial({ color: glow(T.wall, Math.min(1.7, .72 / (wc.r * .21 + wc.g * .72 + wc.b * .07))), side: 2 });
    const panel = new THREE.MeshStandardMaterial({ side: 2, roughness: 0.6, metalness: 0.3, map: tex(128, 256, (g, w, H) => {
      g.fillStyle = '#2a2e3c'; g.fillRect(0, 0, w, H); g.fillStyle = '#d9dde8';
      for (let y = 0; y < H; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 40); g.lineTo(w, y + 76); g.lineTo(0, y + 36); g.fill(); }
      g.fillStyle = '#14161f'; g.fillRect(0, 0, w, 5);
    }) });
    const dark = new THREE.MeshStandardMaterial({ color: T.side || (cany ? '#5a2a22' : '#1b1e2a'), roughness: 0.9, side: 2 });
    const deck = i => !bank && t.py[i] > 5;
    const lay2 = m => { S.add(m); this.flat.push(m); };
    for (const q of [-1, 1]) {
      lay2(ribbon(t, i => [q * (h - 0.75), Y(0.03)(i)], i => [q * (h - 0.5), Y(0.03)(i)], line));
      S.add(ribbon(t, i => [q * h, Y(0)(i)], i => [q * h, Y(0.95)(i)], panel, 10));
      S.add(ribbon(t, i => [q * (h - 0.05), Y(0.95)(i)], i => [q * (h + 0.3), Y(1.08)(i)], rail));
      lay2(ribbon(t, i => [q * (h + 0.3), Y(1.05)(i)], i => [q * (h + 0.4 + (bank ? t.py[i] * 0.9 : 0)), deck(i) ? t.py[i] - 1.5 : -0.4], dark));
    }
    if (t.def.pts.some(p => p[1] > 5) && !bank) lay2(ribbon(t, i => [-h - 0.4, deck(i) ? t.py[i] - 1.5 : -0.6], i => [h + 0.4, deck(i) ? t.py[i] - 1.5 : -0.6], dark));
    const cols = [];
    if (!bank) for (let i = 0; i < t.n; i += 14) if (t.py[i] > 5) {
      let ok = true; for (let j = 0; j < t.n; j++) if (t.py[j] < t.py[i] - 5 && (t.px[j] - t.px[i]) ** 2 + (t.pz[j] - t.pz[i]) ** 2 < (h + 3) ** 2) { ok = false; break; }
      if (ok) cols.push([t.px[i], (t.py[i] - 1.5) / 2, t.pz[i], 3, t.py[i] - 1.5, 3, Math.atan2(t.tx[i], t.tz[i])]);
    }
    this.boxes(cols, dark);
  }
  boxes(list, mat, colors) {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach(([x, y, z, sx, sy, sz, r = 0], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(0, r, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (colors) m.setColorAt(i, c.set(colors[i])); });
    m.frustumCulled = false; if (!mat.isMeshBasicMaterial) m.castShadow = m.receiveShadow = true; this.scene.add(m); return m;
  }
  ground(R) {
    const T = this.T, id = this.trk.id;
    const map = tex(256, 256, (g, w, h) => {
      g.fillStyle = T.ground; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${R() > .5 ? '255,255,255' : '0,0,0'},${R() * .06})`; g.fillRect(R() * w, R() * h, 2 + R() * 9, 2 + R() * 9); }
      if (id === 'city' || id === 'port') { g.strokeStyle = id === 'city' ? 'rgba(120,110,255,.25)' : 'rgba(120,190,220,.12)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }
    }, 130, 130);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.position.y = -0.3; m.receiveShadow = true; this.scene.add(m); this.flat.push(m);
  }
  scenery(R) {
    const t = this.trk, S = this.scene, id = t.id;
    let ax = 0, az = 0; for (let i = 0; i < t.n; i++) { ax += t.px[i] / t.n; az += t.pz[i] / t.n; }
    const spot = (r, spread = 560) => { for (let k = 0; k < 30; k++) { const x = ax + (R() - .5) * 2 * spread, z = az + (R() - .5) * 2 * spread; if (this.free(x, z, r)) return [x, z]; } return null; };
    const near = (r, far) => { for (let k = 0; k < 30; k++) { const p = at(t, R() * t.len, (R() < .5 ? -1 : 1) * (t.half + r + R() * far)); if (this.free(p.x, p.z, r)) return [p.x, p.z, p.yaw]; } return null; };
    if (id === 'port') {
      const L = [], C = [], pal = ['#b8432f', '#2b6f8f', '#d39a2c', '#3c7a52', '#8a8f99', '#6a3f7a'];
      for (let k = 0; k < 260; k++) { const p = near(9, 45); if (!p) continue; const n = 1 + (R() * 4 | 0); for (let j = 0; j < n; j++) { L.push([p[0], 1.1 + j * 2.7, p[1], 2.6, 2.6, 12.500, p[2] + (R() < .2 ? .05 : 0)]); C.push(pal[R() * 6 | 0]); } }
      this.boxes(L, surface(new THREE.MeshStandardMaterial({ roughness: .6, metalness: .35, map: tex(128, 32, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.28)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h); }) }), { wear: { value: .5 } }), C);
      const steel = [], red = [];
      for (let k = 0; k < 14; k++) { const p = spot(22); if (!p) continue; const [x, z] = p; for (const a of [-9, 9]) for (const b of [-7, 7]) steel.push([x + a, 22, z + b, 1.4, 44, 1.4]); steel.push([x, 44, z, 20, 2, 16], [x + 14, 47, z, 62, 2.500, 4]); red.push([x + 45, 49, z, 1.2, 1.2, 1.2], [x - 17, 49, z, 1.2, 1.2, 1.2]); }
      this.boxes(steel, surface(new THREE.MeshStandardMaterial({ color: '#c2562e', roughness: .6 }), { wear: { value: .4 } })); this.boxes(red, new THREE.MeshBasicMaterial({ color: glow('#ff3020', 3) }));
      const sheds = []; for (let k = 0; k < 26; k++) { const p = spot(34); if (p) sheds.push([p[0], 7, p[1], 34, 15, 46, R() * 3]); }
      this.boxes(sheds, new THREE.MeshStandardMaterial({ color: '#26333f', roughness: .8 }));
    } else if (id === 'canyon') {
      const g = new THREE.CylinderGeometry(.62, 1, 1, 9, 5), a = g.attributes.position, r2 = rng(5);
      for (let i = 0; i < a.count; i++) { const an = Math.atan2(a.getZ(i), a.getX(i)), k = 1 + .16 * Math.sin(an * 3 + a.getY(i) * 5) + .1 * Math.sin(a.getY(i) * 17); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); }
      const flat = g.toNonIndexed(); flat.computeVertexNormals();
      const strata = tex(32, 256, (c, w, h) => { for (let y = 0; y < h; y += 8) { c.fillStyle = ['#a14a32', '#b9603c', '#8a3a2c', '#cf7d4c', '#94432f'][r2() * 5 | 0]; c.fillRect(0, y, w, 9); } });
      const rocks = []; for (let k = 0; k < 190; k++) { const big = k < 80, r = big ? 24 + R() * 38 : 4 + R() * 9, p = big ? spot(r * 1.35 + 24, 800) : near(r * 1.3 + 22, 40); if (p) rocks.push([p[0], p[1], r, big ? 40 + R() * 90 : 5 + R() * 16, R() * 6]); }
      const m = new THREE.InstancedMesh(flat, new THREE.MeshStandardMaterial({ map: strata, roughness: .95, flatShading: true }), rocks.length), o = new THREE.Object3D();
      rocks.forEach(([x, z, r, h, ro], i) => { o.position.set(x, h / 2 - 1, z); o.scale.set(r, h, r * (.7 + R() * .5)); o.rotation.y = ro; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; S.add(m);
    } else if (id === 'north' || id === 'summit') {
      this.north(R, S, spot, near);
      if (id === 'summit') this.balloons();
    } else if (id === 'coast') this.coast(R, S, spot, near); else if (id === 'plant') this.plant(R, S, spot, near); else {
      if (id === 'pulse') this.arches();
      const win = tex(128, 256, (g, w, h) => { g.fillStyle = '#080a16'; g.fillRect(0, 0, w, h); for (let y = 4; y < h; y += 12) for (let x = 4; x < w; x += 12) { if (R() < .45) { g.fillStyle = ['#ffd9a0', '#9fe8ff', '#ff9ad8', '#c9c2ff'][R() * 4 | 0]; g.globalAlpha = .25 + R() * .75; g.fillRect(x, y, 7, 6); g.globalAlpha = 1; } } });
      const mat = new THREE.MeshStandardMaterial({ map: win, emissiveMap: win, emissive: 0xffffff, emissiveIntensity: .85, roughness: .4, metalness: .4 });
      const L = [], tops = [];
      for (let k = 0; k < 330; k++) { const w = 14 + R() * 20, d = 14 + R() * 20, p = k < 190 ? near(Math.max(w, d) * .75 + 8, 80) : spot(26, 800); if (!p) continue; const h = 22 + R() ** 2 * 130, ro = p[2] ?? 0; L.push([p[0], h / 2 - .3, p[1], w, h, d, ro]); if (h > 60) tops.push([p[0], h + .3, p[1], w + .5, .8, d + .5, ro]); }
      this.boxes(L, mat); this.boxes(tops, new THREE.MeshBasicMaterial({ color: glow('#ff4fa0', 1.4) }));
    }
  }
  // много одинаковых предметов одной сеткой: list = [x, y, z, sx, sy, sz, поворот]
  many(geo, mat, list, colors) {
    if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach(([x, y, z, sx, sy, sz, r = 0, tilt = 0], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(tilt, r, 0, 'YXZ'); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (colors) m.setColorAt(i, c.set(colors[i])); });
    m.frustumCulled = false; if (!mat.isMeshBasicMaterial) m.castShadow = m.receiveShadow = true; this.scene.add(m); return m;
  }
  // гора с изломанным склоном; цвет вершин меняется с высотой
  peak(seed, lowC, topC, line) {
    const g = new THREE.ConeGeometry(1, 1, 14, 9), a = g.attributes.position, q = rng(seed); const ph = [q() * 6, q() * 6, q() * 6];
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), an = Math.atan2(z, x), k = 1 + .22 * Math.sin(an * 3 + ph[0] + y * 3) + .15 * Math.sin(an * 7 + ph[1] - y * 9) + .08 * Math.sin(y * 23 + ph[2]); a.setX(i, x * k); a.setZ(i, z * k); a.setY(i, y + .05 * Math.sin(an * 5 + ph[1]) * (0.5 - y)); }
    const f = g.toNonIndexed(), p = f.attributes.position, c = new Float32Array(p.count * 3), L = new THREE.Color(lowC), H = new THREE.Color(topC); f.computeVertexNormals();
    for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 + (q() - .5) * .16, k = y > line ? H : L; for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); }
    f.setAttribute('color', new THREE.BufferAttribute(c, 3)); return f;
  }
  north(R, S, spot, near) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9 });
    for (let v = 0; v < 3; v++) { const L = []; for (let k = 0; k < 16; k++) { const r = 70 + R() * 110, p = spot(r * 1.25, 1000); if (p) { const h = r * (1 + R() * .7); L.push([p[0], h / 2 - 4, p[1], r, h, r, R() * 6]); } } this.many(this.peak(11 + v, '#4d6078', '#eaf3ff', -.12), mat, L); }
    const T1 = [], T2 = [], T3 = [], W = [], C = [];
    for (let k = 0; k < 620; k++) { const p = k < 380 ? near(7, 46) : spot(12, 620); if (!p) continue; const s = 1 + R() * 1.3, r = R() * 6; C.push(['#1f4a44', '#28584c', '#1a3f42'][R() * 3 | 0]); W.push([p[0], s * .6, p[1], s * .35, s * 1.6, s * .35]); T1.push([p[0], s * 2.5, p[1], s * 2, s * 3.2, s * 2, r]); T2.push([p[0], s * 4.3, p[1], s * 1.5, s * 2.8, s * 1.5, r + 1]); T3.push([p[0], s * 5.9, p[1], s, s * 2.3, s, r + 2]); }
    const pine = this.peak(5, '#ffffff', '#ffffff', 9), white = this.peak(5, '#ffffff', '#ffffff', 9); const green = new THREE.MeshStandardMaterial({ flatShading: true, roughness: .95 }), cap = new THREE.MeshStandardMaterial({ color: '#e8f2ff', flatShading: true, roughness: .8 });
    for (const t of [T1, T2, T3]) { this.many(pine, green, t, C); this.many(white, cap, t.map(([x, y, z, a, b, c, r]) => [x, y + b * .24, z, a * .66, b * .62, c * .66, r + .3])); }
    this.many(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshStandardMaterial({ color: '#4a382e' }), W);
    // домики с тёплыми окнами
    const B = [], RF = [], WN = []; for (let k = 0; k < 16; k++) { const p = near(14, 30); if (!p) continue; const [x, z, yaw] = p, w = 9, d = 7; B.push([x, 2, z, w, 5, d, yaw]); RF.push([x, 6, z, 6.6, 4, 7.4, yaw + Math.PI / 4]); for (const q of [-1, 1]) for (const e of [-2.4, 2.4]) { const sx = Math.sin(yaw), cx = Math.cos(yaw); WN.push([x + cx * q * 4.55 + sx * e, 2.4, z - sx * q * 4.55 + cx * e, .1, 1.5, 1.3, yaw]); } }
    this.boxes(B, new THREE.MeshStandardMaterial({ color: '#6b4330', roughness: .9 })); this.many(new THREE.ConeGeometry(1, 1, 4), new THREE.MeshStandardMaterial({ color: '#e6f0fb', flatShading: true }), RF); this.boxes(WN, new THREE.MeshBasicMaterial({ color: glow('#ffb84a', 1.6) }));
  }
  coast(R, S, spot, near) {
    // море справа от стартовой прямой, x > 46
    const wave = tex(256, 256, (g, w, h) => { const im = g.createImageData(w, h), H = (x, y) => { let v = 0; for (const [a, b, c, d] of [[1, 2, .3, 1], [3, -1, 1.2, .7], [-2, 5, 2.1, .5], [6, 3, .5, .35], [-7, 8, 4, .22]]) v += d * Math.sin((a * x / w + b * y / h) * 6.2832 + c); return v; }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (y * w + x) * 4, v = H(x, y); im.data[q] = 128 + (v - H(x + 1, y)) * 420; im.data[q + 1] = 128 + (v - H(x, y + 1)) * 420; im.data[q + 2] = 255; im.data[q + 3] = 255; } g.putImageData(im, 0, 0); }, 90, 150); wave.colorSpace = THREE.NoColorSpace; this.wave = wave;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1500, 3200), new THREE.MeshStandardMaterial({ color: '#0f7f9e', roughness: .12, metalness: .35, normalMap: wave, normalScale: new THREE.Vector2(.7, .7), envMapIntensity: 1.6 })); sea.rotation.x = -Math.PI / 2; sea.position.set(796, -.12, 0); sea.receiveShadow = true; S.add(sea);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(5, 3200), new THREE.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: .75 })); foam.rotation.x = -Math.PI / 2; foam.position.set(46, -.06, 0); S.add(foam); this.foam = foam;
    const land = f => { for (let k = 0; k < 12; k++) { const p = f(); if (p && p[0] < 38) return p; } return null; };
    // трава подальше от берега
    const G = []; for (let k = 0; k < 90; k++) { const p = [-60 - R() * 1100, (R() - .5) * 1500]; G.push([p[0], -.28 + k * .0012, p[1], 60 + R() * 90, 1, 40 + R() * 80, R() * 3]); } const gr = this.many(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7f9a4c', roughness: 1 }), G); gr.castShadow = false;
    // пальмы
    const trunk = [], leaf = []; for (let k = 0; k < 210; k++) { const p = land(() => near(6, 34)); if (!p) continue; const h = 6 + R() * 5, r = R() * 6; trunk.push([p[0], h / 2 - .3, p[1], .3, h, .3, r, .06]); const tx = p[0] + Math.sin(r) * h * .03, tz = p[1] + Math.cos(r) * h * .03; for (let q = 0; q < 8; q++) leaf.push([tx, h - .4, tz, 1, 1, 1 + R() * .3, r + q * .785, .05 + (q % 2) * .35]); }
    this.many(new THREE.CylinderGeometry(.75, 1, 1, 7), new THREE.MeshStandardMaterial({ color: '#8b6b4a', roughness: .95 }), trunk);
    const lf = new THREE.PlaneGeometry(1.1, 4.2, 2, 5).rotateX(-Math.PI / 2).translate(0, 0, 2.1), la = lf.attributes.position; for (let i = 0; i < la.count; i++) { const z = la.getZ(i) / 4.2; la.setY(i, .9 * z - 2.1 * z * z - Math.abs(la.getX(i)) * .5); la.setX(i, la.getX(i) * Math.sin(Math.min(1, z * 1.1 + .12) * Math.PI) * 1.1); } lf.computeVertexNormals(); this.many(lf, new THREE.MeshStandardMaterial({ color: '#3f8a3a', roughness: .7, side: 2 }), leaf);
    // белые дома с цветными ставнями
    const B = [], BC = [], RO = [], WN = [], WC = []; for (let k = 0; k < 95; k++) { const p = land(() => k < 60 ? near(17, 40) : spot(24, 520)); if (!p) continue; const w = 9 + R() * 8, d = 9 + R() * 7, h = 6 + (R() * 4 | 0) * 3.2, yaw = p[2] ?? R() * 3; B.push([p[0], h / 2 - .3, p[1], w, h, d, yaw]); BC.push(['#fbf4e6', '#f6dfc6', '#ffe9d2', '#eaf0f2', '#f7c9ae'][R() * 5 | 0]); RO.push([p[0], h, p[1], w + .8, .6, d + .8, yaw]); const sx = Math.sin(yaw), cx = Math.cos(yaw), col = ['#2f7fb0', '#3c8f7a', '#b4553c'][R() * 3 | 0]; for (let y = 2; y < h - 1; y += 3.2) for (const e of [-.28, .28]) for (const q of [-1, 1]) { WN.push([p[0] + cx * q * (w / 2 + .03) + sx * e * d, y, p[1] - sx * q * (w / 2 + .03) + cx * e * d, .12, 1.7, 1.3, yaw], [p[0] + sx * q * (d / 2 + .03) + cx * e * w, y, p[1] + cx * q * (d / 2 + .03) - sx * e * w, 1.3, 1.7, .12, yaw]); WC.push(col, col); } }
    this.boxes(B, surface(new THREE.MeshStandardMaterial({ ...pbr('plaster'), color: new THREE.Color(1.55, 1.55, 1.55) }), { tile: 4 }), BC); this.boxes(RO, new THREE.MeshStandardMaterial({ color: '#c4633f', roughness: .8 })); this.boxes(WN, new THREE.MeshStandardMaterial({ roughness: .4 }), WC);
    // маяк, лодки, зонтики
    const L = []; for (let k = 0; k < 7; k++) L.push([92, 3 + k * 5, 60, 5.2 - k * .4, 5, 5.2 - k * .4]); this.many(new THREE.CylinderGeometry(.92, 1, 1, 20), new THREE.MeshStandardMaterial({ roughness: .6 }), L, L.map((_, i) => i % 2 ? '#d8402f' : '#f7f7f4')); const isle = new THREE.Mesh(this.peak(3, '#8a7a64', '#a4937a', 0), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })); isle.scale.set(24, 7, 24); isle.position.set(92, .6, 60); S.add(isle); this.boxes([[92, 37.5, 60, 2.6, 2.6, 2.6]], new THREE.MeshBasicMaterial({ color: glow('#fff2b0', 2) }));
    const H = [], SL = []; for (let k = 0; k < 26; k++) { const x = 85 + R() * 420, z = (R() - .5) * 1000, r = R() * 6; if (Math.hypot(x - 92, z - 60) < 40) continue; H.push([x, .4, z, 2.4, 1.2, 8, r]); SL.push([x, 6.500, z, .12, 11, 5.500, r]); } this.boxes(H, new THREE.MeshStandardMaterial({ color: '#f4f4f0' })); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, -.5, -.5, 0, -.5, .5, 0, .5, -.4], 3)); tri.computeVertexNormals(); this.many(tri, new THREE.MeshStandardMaterial({ color: '#ffffff', side: 2 }), SL);
    const U = [], UC = [], UP = []; for (let k = 0; k < 46; k++) { const x = 21 + R() * 17, z = -230 + R() * 480; if (!this.clear(x, z, 4)) continue; U.push([x, 2.6, z, 1.9, .8, 1.9, R() * 3]); UC.push(['#ff5a4a', '#ffc21a', '#2fa8d8', '#ffffff'][R() * 4 | 0]); UP.push([x, 1.2, z, .08, 2.6, .08]); } this.many(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshStandardMaterial({ flatShading: true }), U, UC); this.boxes(UP, new THREE.MeshStandardMaterial({ color: '#eeeeee' }));
    const HL = []; for (let k = 0; k < 22; k++) { const r = 90 + R() * 130; HL.push([-820 - R() * 420, r * .28, (R() - .5) * 1700, r, r * .7, r, R() * 6]); } this.many(this.peak(8, '#6f8a4a', '#93a566', .1), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), HL);
  }
  plant(R, S, spot, near) {
    const rusty = (o, v) => surface(new THREE.MeshStandardMaterial(o), { wear: { value: v } }), steel = rusty({ color: '#6a6f66', roughness: .55, metalness: .5 }, .5), rust = rusty({ color: '#8a5a3c', roughness: .7, metalness: .3 }, .72), conc = new THREE.MeshStandardMaterial({ color: '#8d8b80', roughness: .95, side: 2 });
    // градирни
    const prof = []; for (let i = 0; i <= 14; i++) { const y = i / 14; prof.push(new THREE.Vector2(.62 + .38 * Math.pow(Math.abs(1 - y * 1.28), 1.7), y)); } const tower = new THREE.LatheGeometry(prof, 28), CT = []; this.vents = [];
    for (let k = 0; k < 7; k++) { const p = spot(48, 520); if (!p) continue; const r = 26 + R() * 10; CT.push([p[0], -.3, p[1], r, r * 2.6, r]); this.vents.push([p[0], r * 2.6, p[1], r * .55]); } this.many(tower, conc, CT);
    // трубы с полосами
    const CH = [], CC = []; for (let k = 0; k < 16; k++) { const p = spot(10, 480); if (!p) continue; const h = 45 + R() * 40; for (let q = 0; q < 6; q++) { CH.push([p[0], h * (q + .5) / 6, p[1], 3.2 - q * .25, h / 6, 3.2 - q * .25]); CC.push(q > 3 ? (q % 2 ? '#d8d4c8' : '#b8402c') : '#9a968a'); } if (k < 6) this.vents.push([p[0], h, p[1], 2.4]); } this.many(new THREE.CylinderGeometry(.93, 1, 1, 16), new THREE.MeshStandardMaterial({ roughness: .85 }), CH, CC);
    // цеха с рядами окон
    for (let k = 0; k < 44; k++) { const p = k < 26 ? near(26, 40) : spot(36, 520); if (p) this.street.house(p[0], p[1], p[2] ?? R() * 3, 1, 27 + R() * 14, 20 + R() * 8, 1 + (R() * 3 | 0), k % 14, 9, true); }
    // резервуары, бочки, щебень
    const TK = [], TC = []; for (let k = 0; k < 44; k++) { const p = near(15, 34); if (!p) continue; const r = 5 + R() * 6; TK.push([p[0], r * .6, p[1], r, r * 1.3, r]); TC.push(['#a7a392', '#7a8a80', '#a5603a'][R() * 3 | 0]); } this.many(new THREE.CylinderGeometry(1, 1, 1, 22), rusty({ roughness: .5, metalness: .4 }, .55), TK, TC);
    const BR = [], BCo = []; for (let k = 0; k < 190; k++) { const p = near(3, 14); if (p) { BR.push([p[0], .6, p[1], .6, 1.7, .6]); BCo.push(['#c8781e', '#2f5f7a', '#7a3424'][R() * 3 | 0]); } } this.many(new THREE.CylinderGeometry(1, 1, 1, 12), rusty({ roughness: .6, metalness: .3 }, .6), BR, BCo);
    const PL = []; for (let k = 0; k < 40; k++) { const p = near(10, 24); if (p) PL.push([p[0], 1.6, p[1], 6 + R() * 4, 4 + R() * 3, 6 + R() * 4, R() * 6]); } this.many(this.peak(9, '#77716355'.slice(0, 7), '#8d8778', 0), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), PL);
    // трубопроводы над дорогой
    const t = this.trk, legs = [], pipes = [], lights = []; for (const f of [.15, .23, .4, .49, .6, .68, .78, .91]) { const p = at(t, f * t.len), w = t.width + 7, cx = Math.cos(p.yaw), sx = Math.sin(p.yaw); for (const q of [-1, 1]) for (const e of [-2, 2]) legs.push([p.x + cx * q * w / 2 + sx * e, p.y / 2 + 4.5, p.z - sx * q * w / 2 + cx * e, .5, p.y + 10, .5, p.yaw]); for (const [e, y, r] of [[-1.6, 9.3, .75], [0, 9.5, .95], [1.7, 9.2, .6]]) pipes.push([p.x + sx * e, p.y + y, p.z + cx * e, r, w + 26, r, p.yaw]); for (const q of [-.3, .3]) lights.push([p.x + cx * q * w - sx * 2.2, p.y + 8.3, p.z - sx * q * w - cx * 2.2, 2, .25, .25, p.yaw]); }
    this.boxes(legs, steel); this.many(new THREE.CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2).scale(1, 1, 1), rust, pipes.map(([x, y, z, r, l, , yaw]) => [x, y, z, l, r, r, yaw])); this.boxes(lights, new THREE.MeshBasicMaterial({ color: glow('#ffb03a', 2.4) }));
    // пар над градирнями
    const st = tex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }); this.steam = []; for (const v of this.vents) for (let k = 0; k < 5; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: '#c9c2a4', transparent: true, depthWrite: false })); this.steam.push({ s, v, u: k / 5 }); S.add(s); }
  }
  snowfall() {
    const n = this.hq ? 1700 : 600, p = new Float32Array(n * 3), g = new THREE.BufferGeometry(); this.flakes = Array.from({ length: n }, () => [Math.random() * 60, Math.random() * 24, Math.random() * 60, Math.random() * 6]); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.snowM = new THREE.Points(g, new THREE.PointsMaterial({ map: tex(32, 32, g => { const q = g.createRadialGradient(16, 16, 1, 16, 16, 16); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); }), color: '#f2f8ff', size: .17, transparent: true, opacity: .8, depthWrite: false })); this.snowM.frustumCulled = false; this.scene.add(this.snowM);
  }
  arches() {
    const t = this.trk, ribs = [], strips = [];
    for (const f of [.065, .43, .79]) for (let i = 0; i < 10; i++) {
      const s = f * t.len + i * 9, p = at(t, s);
      for (const side of [-1, 1]) {
        const a = at(t, s, side * (t.half + .7));
        ribs.push([a.x, a.y + 4.8, a.z, 1, 10, 1, p.yaw]);
        const b = at(t, s, side * (t.half + .14));
        strips.push([b.x, b.y + 5, b.z, .15, 9, .6, p.yaw]);
      }
      ribs.push([p.x, p.y + 10, p.z, t.width + 2.4, 1, 1, p.yaw]);
      strips.push([p.x, p.y + 9.4, p.z, t.width + .4, .22, .6, p.yaw]);
    }
    this.boxes(ribs, new THREE.MeshStandardMaterial({color:'#25304a', metalness:.6}));
    this.boxes(strips, new THREE.MeshBasicMaterial({color:glow(this.T.wall, 3)}));
  }
  balloons() {
    const stripes = tex(256, 128, (g,w,h) => {
      g.fillStyle = '#fff1cb'; g.fillRect(0,0,w,h);
      g.fillStyle = '#ed4322';
      for (let i=0;i<w;i+=32) g.fillRect(i,0,16,h);
    });
    const shells = [], baskets = [], necks = [];
    for (const [x,y,z] of [[-80,82,445],[-180,105,510],[-315,117,155],[-625,90,-435],[170,85,-165]]) {
      shells.push([x,y,z,13,16,13]);
      necks.push([x,y-15,z,4,6,4]);
      baskets.push([x,y-20,z,3,3,3]);
    }
    this.many(new THREE.SphereGeometry(1,32,16), new THREE.MeshStandardMaterial({map:stripes}), shells);
    this.many(new THREE.CylinderGeometry(1.9,.45,1,16), new THREE.MeshStandardMaterial({color:'#d84925'}), necks);
    this.boxes(baskets, new THREE.MeshStandardMaterial({color:'#683a28'}));
  }
  lamps() {
    const t = this.trk, poles = [], arms = [], heads = this.heads = [];
    // Один слой света вдоль полотна, повторяет уклон дороги.
    if (this.hq && !this.T.day) {
      const pools = tex(256, 1024, (g,w,h) => {
        for (const [x,y] of [[.84,34/44],[.16,12/44]]) {
          g.save(); g.translate(x*w,y*h); g.scale(110,155);
          const light = g.createRadialGradient(0,0,0,0,0,1);
          light.addColorStop(0,'white'); light.addColorStop(1,'rgba(255,255,255,0)');
          g.fillStyle=light; g.fillRect(-1,-1,2,2); g.restore();
        }
      });
      const mat = new THREE.MeshBasicMaterial({map:pools, color:this.T.line, transparent:true,
        opacity:.13, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.FrontSide});
      const light = ribbon(t,i=>[-t.half,t.py[i]+.021],i=>[t.half,t.py[i]+.021],mat,44*t.step);
      light.renderOrder=1; this.scene.add(light); this.flat.push(light);
    }
    for (let i = 10, q = 1; i < t.n; i += 22, q = -q) {
      const p = at(t, i * t.step, q * (t.half + 1)), h = at(t, i * t.step, q * (t.half - 2.4));
      if (t.py.some((y, j) => y > p.y + 5 && (t.px[j] - p.x) ** 2 + (t.pz[j] - p.z) ** 2 < 300)) continue;
      poles.push([p.x, p.y + 4.2, p.z, .25, 9, .25]); arms.push([(p.x + h.x) / 2, p.y + 8.6, (p.z + h.z) / 2, 3.6, .18, .25, p.yaw]); heads.push([h.x, p.y + 8.45, h.z, 1.5, .16, .6, p.yaw]);
    }
    const m = new THREE.MeshStandardMaterial({ color: '#30364a', roughness: .5, metalness: .6 });
    this.boxes(poles, m); this.boxes(arms, m); this.boxes(heads, new THREE.MeshBasicMaterial({ color: glow(this.T.line, 2.6) }));
  }
  signs() {
    const t = this.trk, L = [];
    for (let i = 0; i < t.n; i += 7) if (Math.abs(t.curv[i]) > 1 / 105) { const q = -Math.sign(t.curv[i]), p = at(t, i * t.step, q * (t.half + .7)); L.push([p, q]); }
    const map = tex(128, 128, (g, w, h) => { g.fillStyle = '#10121c'; g.fillRect(0, 0, w, h); g.fillStyle = this.T.line; g.beginPath(); g.moveTo(28, 14); g.lineTo(66, 14); g.lineTo(104, 64); g.lineTo(66, 114); g.lineTo(28, 114); g.lineTo(66, 64); g.fill(); });
    const mk = q => { const l = L.filter(e => e[1] === q); if (!l.length) return; const m2 = map.clone(); if (q > 0) { m2.repeat.x = -1; }
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: m2, side: 2 }), l.length), o = new THREE.Object3D();
      l.forEach(([p], i) => { o.position.set(p.x, p.y + 2.5, p.z); o.rotation.y = p.yaw + Math.PI + q * -.5; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; this.scene.add(m); };
    mk(1); mk(-1);
  }
  gate() {
    const t = this.trk, p = at(t, 0), g = new THREE.Group(), w = t.width + 3;
    const dark = new THREE.MeshStandardMaterial({ color: '#1a1e2c', metalness: .5, roughness: .4 });
    for (const q of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 1.4), dark); m.position.set(q * w / 2, 5, 0); g.add(m); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, 1), dark); b.position.y = 9.2; g.add(b);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, 2.2), new THREE.MeshBasicMaterial({ map: tex(1024, 110, (c, W, H) => { c.fillStyle = '#e8ff3a'; c.fillRect(0, 0, W, H); c.fillStyle = '#0b0e1a'; for (let x = 0; x < 160; x += 22) for (let y = 0; y < H; y += 22) if ((x + y) / 22 % 2) { c.fillRect(x, y, 22, 22); c.fillRect(W - x - 22, y, 22, 22); } c.font = 'italic 800 92px Bahnschrift, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('РАЗРЯД', W / 2, H / 2 + 6); }) }));
    sign.position.set(0, 9.2, -.52); sign.rotation.y = Math.PI; g.add(sign);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(t.width, 3), new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -2, map: tex(256, 32, (c) => { for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#dfe3ee' : '#101218'; c.fillRect(x * 8, y * 8, 8, 8); } }) }));
    line.rotation.x = -Math.PI / 2; line.position.y = .04; g.add(line);
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; this.scene.add(g);
  }
  kerbs() {
    const t = this.trk, n = t.n, h = t.half, map = tex(8, 64, (g, w, H) => { g.fillStyle = '#e4e5ea'; g.fillRect(0, 0, w, H); g.fillStyle = '#c92f2a'; g.fillRect(0, 0, w, H / 2); });
    let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.abs(t.curv[i]) > 1 / 150 ? 1 : 0; for (let p = 0; p < 4; p++) a = a.map((v, i) => (a[(i + n - 1) % n] + v + a[(i + 1) % n]) / 3);
    const c = new Float32Array((n + 1) * 8).fill(1); for (let k = 0; k <= n; k++) c[k * 8 + 3] = c[k * 8 + 7] = a[k % n];
    const mat = new THREE.MeshStandardMaterial({ map, side: 2, transparent: true, vertexColors: true, depthWrite: false, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const q of [-1, 1]) { const m = ribbon(t, i => [q * (h - 1.75), t.py[i] + .02], i => [q * (h - .8), t.py[i] + .035], mat, 4); m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 4)); m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m); this.flat.push(m); }
  }
  rain() {
    const n = this.hq ? 1500 : 500, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); this.drops = Array.from({ length: n }, () => [Math.random() * 70, Math.random() * 26, Math.random() * 70]); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.rainM = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fb4e6', transparent: true, opacity: .26, depthWrite: false })); this.rainM.frustumCulled = false; this.scene.add(this.rainM);
  }
  // отражения снимаем с самой трассы: в краске и лужах видны её огни и небо
  capture(renderer, pm) {
    const p = at(this.trk, 30), rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true }), cam = new THREE.CubeCamera(.5, 2500, rt); cam.position.set(p.x, p.y + 4, p.z); this.sky.position.copy(cam.position); const rm = this.rainM; if (rm) rm.visible = false;
    cam.update(renderer, this.scene); if (rm) rm.visible = true; this.envRT = pm.fromCubemap(rt.texture); this.scene.environment = this.envRT.texture; rt.dispose();
  }
  // зеркало дороги: плоскость берём чуть впереди машины, снимаем только рядом с мокрыми участками
  reflect(renderer, camera, hint, cars, dt) {
    if (!this.mirror || !(hint >= 0)) return; const t = this.trk, i = hint; let want = !!this.T.gloss; for (let k = -14; k < 90 && !want; k += 2) want = t.surf[(i + k + t.n) % t.n] === 1;
    const p = at(t, ((i + 5) % t.n) * t.step), s = p.slope || 0, l = Math.hypot(1, s); (this.pn ||= new THREE.Vector3()).set(-t.tx[(i + 5) % t.n] * s / l, 1 / l, -t.tz[(i + 5) % t.n] * s / l); (this.pp ||= new THREE.Vector3()).set(p.x, p.y + .012, p.z);
    const skip = this.street.far(camera, [this.rainM, this.snowM, ...this.flat]); for (const c of cars.values()) skip.push(c.mesh.tag, c.mesh.shadow, c.mesh.under, c.mesh.beam); this.mirror.render(renderer, this.scene, camera, this.pp, this.pn, want, dt, skip);
  }
  follow(x, y, z) { const d = this.sunDir ||= new THREE.Vector3(...this.T.dir).normalize(), k = 124 / 2048 * 4, q = v => Math.round(v / k) * k; this.sun.target.position.set(q(x), q(y), q(z)); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 200); }
  pads() {
    const map = tex(64, 128, (g, w, h) => { g.fillStyle = '#2a1a00'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc21a'; for (const y of [0, 64]) { g.beginPath(); g.moveTo(4, y + 50); g.lineTo(32, y + 16); g.lineTo(60, y + 50); g.lineTo(60, y + 30); g.lineTo(32, y - 4); g.lineTo(4, y + 30); g.fill(); } });
    this.padMap = map;
    for (const p of this.trk.pads) {
      const q = at(this.trk, p.s, p.lat), m = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), new THREE.MeshBasicMaterial({ map, color: glow('#ffffff', 1.5), side: 2 }));
      const g = new THREE.Group(); m.rotation.x = -Math.PI / 2; m.rotation.z = Math.PI; g.add(m); g.position.set(q.x, q.y + .1, q.z); g.rotation.order = 'YXZ'; g.rotation.y = q.yaw; g.rotation.x = -Math.atan(q.slope); this.scene.add(g);
    }
  }
  pickups() {
    this.mats = {};
    for (const k in ITEMS) this.mats[k] = new THREE.SpriteMaterial({ transparent: true, map: tex(128, 128, g => {
      g.fillStyle = 'rgba(8,10,20,.82)'; g.strokeStyle = ITEMS[k].color; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 5); g.lineTo(123, 64); g.lineTo(64, 123); g.lineTo(5, 64); g.closePath(); g.fill(); g.stroke();
      g.translate(34, 34); g.scale(2.5, 2.5); g.fillStyle = ITEMS[k].color; g.fill(new Path2D(ITEMS[k].d), 'evenodd'); }), color: glow('#fff', 1.25) });
    this.items = this.trk.items.map(p => { const s = new THREE.Sprite(this.mats.dash); s.position.set(p.x, p.y + 1.5, p.z); s.scale.setScalar(2.5); this.scene.add(s); return s; });
  }
  setItem(i, k) { const s = this.items[i]; if (!s) return; s.visible = !!k; if (k) { s.material = this.mats[k]; s.userData.t = 0; } }
  update(dt, cam, cars) {
    this.street.update(cam, this.time); this.volume?.update(this.time, cars);
    if (this.rainM) { const a = this.rainM.geometry.attributes.position, W = 70, w = v => ((v % W) + W) % W, c = cam.position; this.drops.forEach((d, i) => { d[1] -= 34 * dt; if (d[1] < -6) d[1] += 26; const x = c.x - 35 + w(d[0] - c.x), y = c.y + d[1] - 6, z = c.z - 35 + w(d[2] - c.z); a.setXYZ(i * 2, x, y, z); a.setXYZ(i * 2 + 1, x + .08, y + .95, z); }); a.needsUpdate = true; }
    this.time += dt; this.sky.material.uniforms.time.value = this.time;
    if (this.snowM) { const a = this.snowM.geometry.attributes.position, W = 60, w = v => ((v % W) + W) % W, c = cam.position; this.flakes.forEach((d, i) => { d[1] -= 3.4 * dt; if (d[1] < -6) d[1] += 24; const q = Math.sin(this.time + d[3]) * .7; a.setXYZ(i, c.x - 30 + w(d[0] + q + this.time * 2 - c.x), c.y + d[1] - 6, c.z - 30 + w(d[2] - c.z)); }); a.needsUpdate = true; }
    if (this.wave) { this.wave.offset.set(this.time * .02, this.time * .035); this.foam.position.x = 46 + Math.sin(this.time * .7) * 1.2; }
    if (this.steam) for (const e of this.steam) { e.u = (e.u + dt * .07) % 1; e.s.position.set(e.v[0] + e.u * e.u * 26, e.v[1] + e.u * 46, e.v[2]); e.s.scale.setScalar(e.v[3] * (1.6 + e.u * 3.4)); e.s.material.opacity = Math.min(1, e.u * 6) * (1 - e.u) * .6; } this.sky.position.copy(cam.position); this.padMap.offset.y = -(this.time * 1.8 % 1);
    this.items.forEach((s, i) => { const u = s.userData.t = Math.min(1, (s.userData.t ?? 1) + dt * 3); s.scale.setScalar(2.5 * u); s.position.y = this.trk.items[i].y + 1.5 + Math.sin(this.time * 2.5 + i) * .15; });
  }
  dispose() { this.envRT?.dispose(); this.mirror?.dispose(); this.sun.shadow.map?.dispose(); this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) m[k]?.dispose?.(); m.dispose(); } }); }
}
