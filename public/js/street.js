import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at } from '/shared/track.js';
import { pbr, surface } from './pbr.js';

// Улица собирается из повторяющихся деталей: стены, рамы, стёкла, витрины, лестницы, вывески.
// Каждая деталь — одна сетка, а копии разложены по участкам трассы, чтобы не рисовать то, чего не видно.
const BAY = 3.2, FLOOR = 3.3, GROUND = 4.3, SET = 5.6;
const STYLE = {
  city:  { fill: 1, floors: [3, 8], brick: .78, lit: .46, shop: .72, neon: 1, tints: ['#a65a44', '#8c4a3c', '#b8745a', '#7d423c', '#a08c84', '#c0906e'], glass: ['#ffc477', '#ffd9a0', '#9fdcff', '#ff9ad8', '#c9b8ff'], words: [0, 16] },
  pulse: { fill: 1, floors: [2, 7], brick: .7, lit: .42, shop: .66, neon: 1, tints: ['#8d5a5c', '#6e4650', '#a8705c', '#5f5568', '#9a7f78'], glass: ['#ffb27a', '#ffd9a0', '#7ff0ff', '#ff8fb4'], words: [0, 16] },
  plant: { fill: .5, floors: [1, 3], brick: .95, lit: .34, shop: 0, neon: .3, tints: ['#96543a', '#7c4634', '#a8683e', '#6e4a3c'], glass: ['#ffb84e', '#ffcf7a'], words: [16, 24] },
  port:  { fill: .34, floors: [1, 3], brick: .85, lit: .3, shop: 0, neon: .35, tints: ['#8e5244', '#74463e', '#6d6a6c', '#a06a50'], glass: ['#ffbe6a', '#a8e2ff'], words: [16, 24] },
};
const WORDS = ['КАФЕ', 'ЦВЕТЫ', 'ЛАПША', 'АПТЕКА', 'КНИГИ', 'ИСКРА-БАР', 'ПЕКАРНЯ', 'ШИНЫ', 'РЕМОНТ', '24 ЧАСА', 'КИНО', 'ПЛАСТИНКИ', 'ЧАЙНАЯ', 'НОЧНОЙ РЫНОК', '380 ВОЛЬТ', 'ИГРОТЕКА', 'ЦЕХ 4', 'СКЛАД 12', 'ПРОХОДНАЯ', 'ЛИТЕЙКА', 'ДОКИ', 'ВЕСОВАЯ', 'СТОЛОВАЯ', 'КРАНЫ'];
const TALL = ['ОТЕЛЬ', 'КИНО', 'ТАНЦЫ', 'ЛАПША', 'БИЛЬЯРД', 'ЧАЙ', 'СПОРТ', 'РАЗРЯД'], NEON = ['#ff3f8e', '#35e6ff', '#ffb52e', '#8dff5a', '#b57bff', '#ff5a3a', '#4d8dff', '#ffe95a'];

const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// Атлас неона: слева 24 таблички 2:1, справа 8 вертикальных 1:4
let atlasTex; const atlas = () => atlasTex ||= canvasTex(2048, 1024, g => {
  const tube = (c, draw) => { g.shadowColor = c; g.strokeStyle = c; g.fillStyle = c; g.shadowBlur = 22; draw(); g.shadowBlur = 7; draw(); g.shadowBlur = 0; g.globalAlpha = .75; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth *= .35; draw(true); g.globalAlpha = 1; };
  g.fillStyle = '#07080d'; g.fillRect(0, 0, 2048, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  WORDS.forEach((s, i) => { const x = i % 4 * 256, y = (i >> 2) * 128 + 0, c = NEON[i * 5 % 8]; g.save(); g.beginPath(); g.rect(x, y, 256, 128); g.clip(); g.lineWidth = 5; tube(c, () => g.strokeRect(x + 14, y + 14, 228, 100)); let f = 58; do g.font = `700 ${f--}px Bahnschrift, Arial`; while (g.measureText(s).width > 196); g.lineWidth = 4; tube(NEON[(i * 5 + 3) % 8], thin => thin ? g.strokeText(s, x + 128, y + 67) : g.fillText(s, x + 128, y + 67)); g.restore(); });
  TALL.forEach((s, i) => { const x = 1024 + i * 128, c = NEON[(i * 3 + 1) % 8]; g.save(); g.beginPath(); g.rect(x, 0, 128, 512); g.clip(); g.lineWidth = 5; tube(c, () => g.strokeRect(x + 13, 13, 102, 486)); const k = Math.min(78, 440 / s.length); g.font = `700 ${k * .98}px Bahnschrift, Arial`; g.lineWidth = 4; [...s].forEach((l, j) => tube(NEON[(i * 3 + 4) % 8], thin => thin ? g.strokeText(l, x + 64, 262 + (j - (s.length - 1) / 2) * k) : g.fillText(l, x + 64, 262 + (j - (s.length - 1) / 2) * k))); g.restore(); });
  // четыре больших щита на крыши
  ['НЕ ТОРМОЗИ', 'ВЫШЕ НАПРЯЖЕНИЕ', 'НОЧНАЯ СМЕНА', 'ИСКРИ КРАСИВО'].forEach((s, i) => { const x = 1024 + i % 2 * 512, y = 512 + (i >> 1) * 256, q = g.createLinearGradient(x, y, x + 512, y + 256); q.addColorStop(0, ['#3a0f5e', '#003d52', '#5a1024', '#10204e'][i]); q.addColorStop(1, ['#d42a7a', '#0fb39a', '#ff7a2a', '#4d6bff'][i]); g.fillStyle = q; g.fillRect(x, y, 512, 256); g.fillStyle = 'rgba(255,255,255,.1)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x + k * 110 - 60, y + 256); g.lineTo(x + k * 110 + 50, y); g.lineTo(x + k * 110 + 80, y); g.lineTo(x + k * 110 - 30, y + 256); g.fill(); } let f = 86; do g.font = `italic 800 ${f--}px Bahnschrift, Arial`; while (g.measureText(s).width > 450); g.fillStyle = '#fff'; g.fillText(s, x + 256, y + 132); });
});
// Комнаты за стеклом: занавески, жалюзи, лампа, цветок
let roomsTex; const rooms = () => roomsTex ||= [0, 1, 2].map(i => canvasTex(128, 160, g => {
  const q = g.createRadialGradient(64, 46, 6, 64, 70, 120); q.addColorStop(0, '#fff'); q.addColorStop(.45, '#c9b9a4'); q.addColorStop(1, '#4a3f38'); g.fillStyle = q; g.fillRect(0, 0, 128, 160);
  g.fillStyle = 'rgba(50,34,28,.75)'; if (i === 0) { for (const s of [0, 1]) for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(${120 + k * 18},${86 + k * 14},${74 + k * 12},.9)`; g.fillRect(s ? 128 - (k + 1) * 8 : k * 8, 0, 8, 160); } g.fillStyle = '#2c211d'; g.fillRect(52, 0, 3, 26); g.beginPath(); g.moveTo(40, 40); g.lineTo(67, 40); g.lineTo(58, 24); g.lineTo(49, 24); g.fill(); }
  if (i === 1) { for (let y = 0; y < 96; y += 7) { g.fillStyle = 'rgba(70,56,48,.62)'; g.fillRect(0, y, 128, 3); } g.fillStyle = '#33271f'; g.fillRect(0, 128, 128, 32); }
  if (i === 2) { g.fillRect(8, 92, 40, 68); g.fillRect(14, 58, 28, 30); g.beginPath(); g.arc(92, 104, 13, 0, 7); g.fill(); g.fillRect(78, 116, 28, 44); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(17, 62, 22, 20); }
}));
let shopTex; const shops = () => shopTex ||= canvasTex(256, 224, g => {
  const q = g.createLinearGradient(0, 0, 0, 224); q.addColorStop(0, '#fff'); q.addColorStop(.6, '#cdb8a0'); q.addColorStop(1, '#5a4638'); g.fillStyle = q; g.fillRect(0, 0, 256, 224);
  for (let y = 0; y < 3; y++) { g.fillStyle = '#4a372c'; g.fillRect(8, 74 + y * 46, 240, 5); for (let x = 0; x < 18; x++) { g.fillStyle = ['#a03a34', '#2f6a78', '#c78a2a', '#5a7a3a', '#6a4a7a', '#e8dcc8'][(x * 7 + y * 5) % 6]; const h = 14 + (x * 13 + y * 7) % 20; g.fillRect(12 + x * 13, 74 + y * 46 - h, 10, h); } }
  g.fillStyle = 'rgba(30,20,18,.85)'; g.beginPath(); g.arc(196, 108, 13, 0, 7); g.fill(); g.fillRect(180, 122, 32, 102);
});
let haloTex; const halo = () => haloTex ||= canvasTex(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.4, 'rgba(255,255,255,.36)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });

const B = (sx, sy, sz, x = 0, y = 0, z = 0, rx = 0) => new THREE.BoxGeometry(sx, sy, sz).rotateX(rx).translate(x, y, z), join = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g));
// Все детали смотрят в сторону +X, ширина вдоль Z
const PARTS = {
  box: () => B(1, 1, 1), pane: () => new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2),
  frame: () => join([B(.3, .12, 1.96, .1, -1.08), B(.2, .26, 2, .05, 1.12), B(.14, 2, .12, .03, 0, -.8), B(.14, 2, .12, .03, 0, .8), B(.09, .08, 1.5, .02, .22), B(.09, 2, .07, .02, 0, 0)]),
  store: () => join([B(.22, 3.1, .16, .08, 0, -1.52), B(.22, 3.1, .16, .08, 0, 1.52), B(.26, .5, 3.1, .08, -1.3), B(.22, .12, 3.1, .08, .72), B(.1, 2.2, .07, .06, -.2, -.5), B(.1, 2.2, .07, .06, -.2, .5)]),
  awning: () => { const g = B(1.5, .07, 3.1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setX(i, x + .75); p.setY(i, p.getY(i) - (x + .75) * .42); } g.computeVertexNormals(); return join([g, B(.05, .3, 3.1, 1.5, -.72)]); },
  ac: () => join([B(.62, .62, .96, .34), B(.05, .5, .5, .66, 0, -.14), B(.5, .05, .06, .3, -.36, -.36), B(.5, .05, .06, .3, -.36, .36)]),
  escape: () => { const l = [B(1.25, .07, 4.4, .68), B(.05, .05, 4.4, 1.28, 1), B(.05, .05, 4.4, 1.28, .52)]; for (let i = 0; i <= 11; i++) l.push(B(.035, 1, .035, 1.28, .5, -2.2 + i * .4)); for (const z of [-2.2, 2.2]) l.push(B(1.2, .05, .05, .68, 1, z), B(.05, .9, .05, .3, -.42, z)); for (const x of [.42, .98]) l.push(B(.05, .14, 4.6, x, 1.65, 0, .79)); for (let i = 0; i < 9; i++) l.push(B(.56, .04, .2, .7, .2 + i * .36, 1.46 - i * .362)); return join(l); },
  tank: () => join([new THREE.CylinderGeometry(1.5, 1.6, 2.6, 14).translate(0, 3.3, 0), new THREE.ConeGeometry(1.75, 1, 14).translate(0, 5.1, 0), ...[-1, 1].flatMap(x => [-1, 1].map(z => B(.14, 2.1, .14, x, 1, z))), B(2.2, .1, .1, 0, 1.1, 1), B(2.2, .1, .1, 0, 1.1, -1)]),
  vent: () => join([B(1.6, 1.1, 1.6, 0, .55), new THREE.CylinderGeometry(.5, .5, .5, 12).translate(0, 1.3, 0)]),
  mast: () => join([B(.07, 5, .07, 0, 2.5), B(.04, .04, 1.5, 0, 4.4), B(.04, .04, 1.1, 0, 3.9), B(.04, .04, .8, 0, 3.4)]),
  bin: () => join([B(1.15, 1.05, 2, 0, .62), B(1.25, .1, 2.1, 0, 1.2), B(.1, .1, 2.2, .6, .9)]), bollard: () => join([new THREE.CylinderGeometry(.11, .13, 1, 10).translate(0, .5, 0), new THREE.SphereGeometry(.13, 10, 6).translate(0, 1.02, 0)]),
};

class Quads { // плоские таблички и пятна света одной сеткой
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; }
  add(o, r, up, uv = [0, 0, 1, 1], col = [1, 1, 1]) { const n = this.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(o[0] + r[0] * a + up[0] * b, o[1] + r[1] * a + up[1] * b, o[2] + r[2] * a + up[2] * b); this.u.push(a < 0 ? uv[0] : uv[2], b < 0 ? uv[1] : uv[3]); this.c.push(...col); } this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  mesh(mat) { if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return new THREE.Mesh(g, mat); }
}

export class Street {
  constructor(world, R) {
    this.w = world; this.R = R; this.style = STYLE[world.trk.id]; this.lists = {}; this.neon = {}; this.dim = {}; this.glow = {}; this.parts = []; this.roofs = []; this.houses = 0; this.cells = 14;
    if (!this.style) return; this.lay();
  }
  static has(id) { return !!STYLE[id]; }
  cell(s) { return Math.min(this.cells - 1, Math.floor((s % this.w.trk.len) / this.w.trk.len * this.cells)); }
  put(kind, c, x, y, z, sx, sy, sz, ry, col) { ((this.lists[kind] ||= {})[c] ||= []).push([x, y, z, sx, sy, sz, ry, col]); }
  lay() {
    const { w: W, R, style: st } = this, t = W.trk, near = [];
    // тротуар плитами вдоль низких участков
    for (let i = 0; i < t.n; i++) if (t.py[i] < 2.6) for (const q of [-1, 1]) { const p = at(t, i * t.step, q * (t.half + .5 + SET / 2 - .1)), far = t.py.every((y, j) => Math.min((j - i + t.n) % t.n, (i - j + t.n) % t.n) < 24 || (t.px[j] - p.x) ** 2 + (t.pz[j] - p.z) ** 2 > (t.half + 3.4) ** 2); if (!far) continue; const h = p.y + .5; this.put('walk', this.cell(i * t.step), p.x, p.y + .1 - h / 2, p.z, SET - .1, h, 2.16, p.yaw); if (i % 5 === 0 && R() < .5) { const b = at(t, i * t.step, q * (t.half + 1.7)); this.put('bollard', this.cell(i * t.step), b.x, b.y + .08, b.z, 1, 1, 1, b.yaw); } }
    // дома вплотную друг к другу по обе стороны
    for (const q of [-1, 1]) for (let s = 14; s < t.len - 14;) {
      const bays = 4 + (R() * 3 | 0), wide = bays * BAY + .7, deep = 11 + R() * 5, off = q * (t.half + SET + .2); let e = s, run = 0; while (run < wide && e < s + 60) { const a = at(t, e, off), b = at(t, e + 1, off); run += Math.hypot(a.x - b.x, a.z - b.z); e++; }
      const mid = (s + e) / 2, p = at(t, mid, q * (t.half + SET + .3 + deep / 2)), cx = Math.cos(p.yaw), sx = Math.sin(p.yaw); let ok = R() < st.fill;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [-1, 0], [1, 0]]) ok &&= W.clear(p.x + cx * a * deep / 2 + sx * b * wide / 2, p.z - sx * a * deep / 2 + cx * b * wide / 2, 2.6);
      ok &&= !near.some(([x, z, ss]) => Math.abs(ss - mid) > 40 && (x - p.x) ** 2 + (z - p.z) ** 2 < 330);
      if (!ok) { s += 7; continue; }
      const fl = st.floors[0] + (R() * (st.floors[1] - st.floors[0] + 1) | 0); near.push([p.x, p.z, mid]); W.blocks.push([p.x, p.z, Math.max(wide, deep) * .62]);
      this.house(p.x, p.z, p.yaw, q, wide, deep, fl, this.cell(mid), at(t, mid).y); s = e + (R() < .14 ? 5 : .4);
    }
  }
  // дом: q — сторона, куда смотрит фасад по местной оси X
  house(x, z, yaw, q, wide, deep, fl, c, roadY = 0, all = false) {
    const { R, style: st } = this, H = GROUND + fl * FLOOR, pick = a => a[R() * a.length | 0], brick = R() < st.brick, tint = pick(st.tints), stone = pick(['#b9b0a2', '#8f8a88', '#cfc4b0', '#6f6a70']), cy = Math.cos(yaw), sy = Math.sin(yaw); this.houses++;
    const box = (kind, y, d, h, w, col) => this.put(kind, c, x, y, z, d, h, w, yaw, col);
    box(brick ? 'brick' : 'plaster', H / 2 - .2, deep, H + .4, wide, brick ? tint : pick(['#b8a898', '#93a0a0', '#b08a78', '#8d8798'])); box('trim', H + .1, deep + .7, .34, wide + .7, stone); box('trim', H - .3, deep + .36, .3, wide + .36, stone); box('trim', GROUND - .1, deep + .22, .26, wide + .22, stone); box('trim', .1, deep + .16, .9, wide + .16, '#77757a');
    const faces = all ? [[q, 0], [-q, 0], [0, 1], [0, -1]] : [[q, 0], [0, 1], [0, -1]];
    for (const [nx, nz] of faces) {
      const a = nx ? (nx > 0 ? 0 : Math.PI) : -nz * Math.PI / 2, L = nx ? wide : deep, n = Math.floor((L - .5) / BAY), front = nx === q, ext = (nx ? deep : wide) / 2, tx = Math.sin(a), tz = Math.cos(a);
      const pos = (u, out = 0) => { const lx = nx * (ext + out) + tx * u, lz = nz * (ext + out) + tz * u; return [x + cy * lx + sy * lz, z - sy * lx + cy * lz]; }, ry = yaw + a, put = (k, u, y, sc = [1, 1, 1], col, out = 0) => { const p = pos(u, out); this.put(k, c, p[0], y, p[1], ...sc, ry, col); };
      const nrm = [Math.cos(ry), 0, -Math.sin(ry)], rt = [-Math.sin(ry), 0, -Math.cos(ry)], mul = (v, k) => v.map(e => e * k);
      const sign = (u, y, w, h, uv, col, out = .2) => { const p = pos(u, out), g = pos(u, .06), set = R() < .1 ? this.dim : this.neon; (set[c] ||= new Quads()).add([p[0], y, p[1]], mul(rt, w / 2), [0, h / 2, 0], uv); (this.glow[c] ||= new Quads()).add([g[0], y, g[1]], mul(rt, w * 1.25), [0, h * 2.2, 0], undefined, mul(col, .3)); };
      const rgb = h => new THREE.Color(h).toArray();
      const esc = front && fl > 2 && R() < .4 ? (R() * (n - 1) | 0) - (n - 1) / 2 + .5 : null;
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * BAY;
        for (let j = 0; j < fl; j++) {
          const y = GROUND + j * FLOOR + 1.75; put('frame', u, y, undefined, stone); const lit = R() < st.lit; if (lit) { const k = .7 + R() * 1.5, h = new THREE.Color(pick(st.glass)).multiplyScalar(k); put('room' + (R() * 3 | 0), u, y, [1, 1.96, 1.5], h, .03); } else put('dark', u, y, [1, 1.96, 1.5], undefined, .03);
          if (R() < .07) put('ac', u + .1, y - 1.5, undefined, '#b9bcc0');
        }
        if (front && R() < st.shop) { put('store', u, 1.95, undefined, pick(['#2c3a40', '#4a2a26', '#26302a', '#3a3440'])); const h = new THREE.Color(pick(st.glass)).multiplyScalar(1.15 + R() * .8); put('shop', u, 1.85, [1, 2.2, 2.9], h, .04); const p = pos(u, 2); (this.glow[c] ||= new Quads()).add([p[0], roadY < 1 ? roadY + .14 : .02, p[1]], mul(rt, 2.6), mul(nrm, -2.6), undefined, h.toArray().map(v => v * .16)); if (R() < .45) put('awning', u, 3.35, undefined, pick(['#a8322e', '#2c6a5a', '#c7912e', '#3a4f8a', '#d8d0c0'])); }
        else if (i === (n >> 1) && front) { put('door', u, 1.45, [.12, 2.7, 1.5], pick(['#4a2f22', '#28404a', '#5a2420', '#2f3a2c'])); put('trim', u, 2.95, [.9, .16, 2.2], stone, .4); }
        else if (R() < .6) { put('frame', u, 2.05, undefined, stone); if (R() < st.lit * .7) put('room1', u, 2.05, [1, 1.96, 1.5], new THREE.Color(pick(st.glass)), .03); else put('dark', u, 2.05, [1, 1.96, 1.5], undefined, .03); }
        if (front && R() < .16) put('bin', u, .06, undefined, pick(['#2f5a48', '#3a4a66', '#6a4a30']), .9);
      }
      if (esc !== null) for (let j = 0; j < fl; j++) put('escape', esc * BAY, GROUND + j * FLOOR + .35, undefined, '#3b3a40');
      for (const e of [-1, 1]) if (R() < .7) put('pipe', e * (L / 2 - .3), H / 2, [.13, H, .13], '#5a5d62', .1);
      if (front) {
        const [w0, w1] = st.words; if (R() < .85 * st.neon) { const k = w0 + (R() * (w1 - w0) | 0), X = k % 4 / 8, Y = 1 - (k >> 2) / 8, col = rgb(NEON[k * 5 % 8]); sign((R() - .5) * (L - 6), 3.72, 3.5, 1.45, [X, Y - .125, X + .125, Y], col, .34); }
        if (st.shop && R() < .5) { // вывеска-флажок, видна вдоль улицы с обеих сторон
          const k = R() * 8 | 0, u = (R() < .5 ? -1 : 1) * (L / 2 - 1.1), p = pos(u, 1.05), y = GROUND + 3.4, uv = [.5 + k / 16, .5, .5 + (k + 1) / 16, 1], col = rgb(NEON[(k * 3 + 1) % 8]), set = R() < .12 ? this.dim : this.neon, up = [0, 2.7, 0];
          const Q = set[c] ||= new Quads(), tan = mul(rt, .1); Q.add([p[0] + tan[0], y, p[1] + tan[2]], mul(nrm, -.68), up, uv); Q.add([p[0] - tan[0], y, p[1] - tan[2]], mul(nrm, .68), up, uv); put('trim', u, y, [1.36, 5.4, .16], '#16181f', 1.05); put('trim', u, y + 2, [.5, .1, .1], '#16181f', .2);
          const g = pos(u, .07); (this.glow[c] ||= new Quads()).add([g[0], y, g[1]], mul(rt, 3), [0, 4.6, 0], undefined, mul(col, .32));
        }
      }
    }
    const top = H + .25, spot = () => [x + cy * (R() - .5) * deep * .6 + sy * (R() - .5) * wide * .6, z - sy * (R() - .5) * deep * .6 + cy * (R() - .5) * wide * .6];
    if (R() < .3) { const p = spot(); this.put('tank', c, p[0], top, p[1], 1, 1, 1, R() * 3, pick(['#7a5640', '#6a5a50', '#8a4a30'])); } for (let k = 0; k < 2; k++) { const p = spot(); this.put(R() < .6 ? 'vent' : 'mast', c, p[0], top, p[1], 1, 1, 1, yaw, '#8a8e94'); }
    if (st.shop && fl < 6 && R() < .2) this.board(x + cy * q * deep * .3, z - sy * q * deep * .3, top, yaw + (q > 0 ? 0 : Math.PI), c);
  }
  board(x, z, y, ry, c) { const k = this.R() * 4 | 0, X = .5 + k % 2 * .25, Y = .5 - (k >> 1) * .25, r = [-Math.sin(ry), 0, -Math.cos(ry)], n = [Math.cos(ry), 0, -Math.sin(ry)]; (this.bills ||= {}); (this.bills[c] ||= new Quads()).add([x + n[0] * .2, y + 4.4, z + n[2] * .2], r.map(v => v * 5.4), [0, 2.7, 0], [X, Y - .25, X + .25, Y]); this.put('trim', c, x, y + 4.4, z, .2, 5.7, 11.1, ry, '#1a1c22'); for (const s of [-3.8, 0, 3.8]) this.put('trim', c, x - n[0] * .3 + r[0] * s, y + 2, z - n[2] * .3 + r[2] * s, .2, 4.4, .2, ry, '#2c2e36'); }
  // раскладываем собранные списки в сетки
  build() {
    const S = this.w.scene, hq = this.w.hq, T = this.w.T, lamp = new THREE.Color(T.line).lerp(new THREE.Color('#ffd8a8'), .55).multiplyScalar(T.day ? 0 : .34), std = (o, x = {}) => surface(new THREE.MeshStandardMaterial(o), { lamp, ...x }), basic = o => new THREE.MeshBasicMaterial(o), wear = v => ({ value: v });
    const metal = std({ roughness: .5, metalness: .55 }, { wear: wear(.42) }), paint = std({ roughness: .8 }), trim = std({ ...pbr('plaster') }, { tile: 3 });
    const kinds = {
      brick: ['box', std({ ...pbr('brick'), normalScale: new THREE.Vector2(1.15, 1.15) }, { tile: 2 }), 1], plaster: ['box', std({ ...pbr('plaster') }, { tile: 4 }), 1], walk: ['box', std({ ...pbr('slab'), color: '#8d8f98', envMapIntensity: 1.2 }, { tile: 2 }), 1], trim: ['box', trim, 0],
      frame: ['frame', paint, 0], store: ['store', paint, 0], door: ['box', paint, 0], awning: ['awning', std({ roughness: .85, side: 2 }), 0], dark: ['pane', std({ color: '#0d1420', roughness: .07, metalness: .6, envMapIntensity: 1.6 }), 0], shop: ['pane', basic({ map: shops() }), 0],
      ac: ['ac', metal, 0, 1], escape: ['escape', metal, 0, 1], pipe: ['box', metal, 0, 1], bin: ['bin', metal, 0, 1], bollard: ['bollard', metal, 0, 1], tank: ['tank', metal, 0], vent: ['vent', metal, 0, 1], mast: ['mast', metal, 0, 1],
    }; rooms().forEach((map, i) => { kinds['room' + i] = ['pane', basic({ map }), 0]; });
    const geo = {}, o = new THREE.Object3D(), col = new THREE.Color(); let copies = 0;
    for (const [k, cells] of Object.entries(this.lists)) { const [g, mat, shadow, small] = kinds[k]; if (small && !hq) continue; geo[g] ||= PARTS[g]();
      for (const l of Object.values(cells)) { const m = new THREE.InstancedMesh(geo[g], mat, l.length); l.forEach(([x, y, z, a, b, c, ry, tint], i) => { o.position.set(x, y, z); o.scale.set(a, b, c); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, tint?.isColor ? tint : col.set(tint || '#ffffff')); }); m.castShadow = !!shadow; m.receiveShadow = !mat.isMeshBasicMaterial; m.computeBoundingSphere(); this.add(m, small ? 170 : 430, small || k === 'frame'); copies += l.length; } }
    const lit = k => basic({ map: atlas(), vertexColors: true, color: new THREE.Color(k, k, k), side: 2 }); this.flick = lit(2.1);
    const plain = lit(2.1), bill = lit(1.05), hal = basic({ map: halo(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2, fog: false });
    for (const [set, mat] of [[this.neon, plain], [this.dim, this.flick], [this.bills || {}, bill], [this.glow, hal]]) for (const q of Object.values(set)) { const m = q.mesh(mat); if (!m) continue; m.geometry.computeBoundingSphere(); if (mat === hal) m.renderOrder = 2; this.add(m, 430); }
    this.copies = copies; this.lists = this.neon = this.dim = this.glow = this.bills = null;
  }
  add(m, far, small) { const s = m.boundingSphere || m.geometry.boundingSphere; this.w.scene.add(m); this.parts.push([m, s.center, s.radius + far, small, s.radius]); }
  // для отражения мелочь и дальние дома не нужны
  far(cam, out) { for (const [m, c, r, small, rad] of this.parts) if (m.visible && (small || c.distanceToSquared(cam.position) > (rad + 190) ** 2)) out.push(m); return out; }
  update(cam, time) {
    for (const [m, c, r] of this.parts) m.visible = c.distanceToSquared(cam.position) < r * r;
    if (this.flick) { const f = Math.sin(time * 31) * Math.sin(time * 7.3) * Math.sin(time * 2.1); this.flick.color.setScalar(f > .22 ? .3 : 2.1); }
  }
}
