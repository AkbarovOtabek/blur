// Трассы. Один и тот же код работает на сервере и в браузере.
// Точка: [x, y, z], y — высота полотна над землёй.
export const TRACKS = {
  pulse: {
    name: 'Неоновая петля', note: 'Ночной спринт под арками, мокрые связки поворотов', width: 20, theme: 'pulse',
    surf: [[.13,.38,1],[.61,.82,1]],
    pts: [[0,1,0],[0,1,140],[25,3,245],[130,8,270],[215,13,205],[310,16,220],[425,14,235],[500,9,150],[470,6,50],[360,4,10],[250,3,20],[175,2,-50],[195,1,-155],[145,1,-240],[45,1,-225],[0,1,-130]],
    items: [.08,.24,.39,.55,.71,.87], pads: [[.045,0],[.31,4],[.54,-4],[.9,0]],
  },
  summit: {
    name: 'Белая гряда', note: 'Утренние Альпы, три трамплина и спуск по гравию', width: 24, theme: 'summit',
    surf: [[.07,.25,2],[.25,.63,3],[.69,.84,2],[.88,.96,1]],
    pts: [[0,3,0],[0,4,140],[-65,12,245],[-190,25,260],[-265,36,340],[-380,43,390],[-490,46,335],[-505,42,210],[-440,38,115],[-425,34,5],[-510,30,-85],[-600,26,-175],[-575,21,-290],[-455,15,-330],[-340,12,-265],[-310,10,-150],[-230,8,-75],[-135,6,-135],[-105,4,-260],[-15,3,-305],[55,3,-225],[15,3,-115]],
    items: [.08,.18,.3,.42,.55,.67,.79,.91], ramps: [[.045,2.7,48],[.39,3,50],[.68,2.5,46]], pads: [[.025,0],[.2,-5],[.37,0],[.57,5],[.77,0],[.95,-4]],
  },
  port: {
    name: 'Грузовой порт', note: 'Сухой асфальт, быстрые прямые', width: 21, theme: 'port', surf: [[0.52,0.64,1]],
    pts: [[0,0,0],[0,0,110],[0,0,220],[35,0,320],[130,0,365],[225,0,330],[265,0,240],[335,0,175],[450,2,175],[545,4,120],[560,4,15],[495,2,-65],[390,0,-70],[310,0,-125],[270,0,-225],[170,0,-275],[60,0,-240],[5,0,-140]],
    items: [0.07,0.19,0.33,0.46,0.6,0.74,0.88], pads: [[0.03,-5],[0.4,4],[0.66,0],[0.95,5]],
  },
  canyon: {
    name: 'Красный каньон', note: 'Грунт, гребни и прыжки', width: 23, theme: 'canyon', surf: [[0.12,0.46,2],[0.53,0.89,2]],
    pts: [[0,2,0],[0,2,130],[-10,10,250],[-75,19,350],[-190,24,390],[-300,14,340],[-350,6,235],[-440,4,150],[-550,12,100],[-600,20,-10],[-555,22,-120],[-440,10,-165],[-335,3,-120],[-240,3,-165],[-215,8,-275],[-125,12,-345],[-25,8,-290],[0,3,-150]],
    items: [0.06,0.18,0.31,0.44,0.57,0.7,0.84], ramps: [[0.05,2.8,46],[0.91,2.8,46]], pads: [[0.1,0],[0.28,-5],[0.52,5],[0.93,0]],
  },
  city: {
    name: 'Верхний город', note: 'Дождь, эстакада-восьмёрка', width: 20, theme: 'city', surf: [[0.03,0.36,1],[0.5,0.97,1]],
    pts: [[0,0,0],[0,0,120],[0,0,250],[45,0,350],[150,2,390],[250,6,340],[280,11,235],[215,14,145],[100,14,105],[-20,14,95],[-140,13,85],[-245,10,120],[-345,6,80],[-375,3,-25],[-315,0,-115],[-205,0,-135],[-150,0,-225],[-65,0,-290],[0,0,-230],[0,0,-120]],
    items: [0.05,0.17,0.3,0.43,0.56,0.69,0.85], ramps: [[0.44,2.6,46]], pads: [[0.09,4],[0.39,0],[0.62,-4],[0.96,0]],
  },
  north: {
    name: 'Северный перевал', note: 'Снег, подъёмы и полярное сияние', width: 23, theme: 'north', surf: [[0.09,0.34,3],[0.42,0.82,3]],
    pts: [[0,3,0],[0,3,120],[12,8,235],[75,14,320],[170,20,330],[245,24,268],[335,26,240],[430,22,275],[525,15,245],[555,10,155],[500,8,75],[405,12,50],[345,16,-15],[345,12,-110],[405,7,-190],[385,4,-285],[290,3,-325],[180,3,-315],[80,3,-305],[15,3,-235],[0,3,-120]],
    items: [0.05,0.17,0.3,0.43,0.57,0.71,0.86], ramps: [[0.95,2.6,46]], pads: [[0.03,-5],[0.38,0],[0.66,4],[0.9,0]],
  },
  coast: {
    name: 'Солнечный берег', note: 'День у моря, шпильки и песок', width: 22, theme: 'coast', surf: [[0.16,0.34,2],[0.44,0.62,2],[0.74,0.8,1]],
    pts: [[0,1,0],[0,1,130],[-28,3,245],[-115,7,315],[-225,9,295],[-290,8,205],[-380,6,160],[-480,5,185],[-575,4,140],[-600,3,35],[-545,4,-60],[-440,7,-80],[-345,9,-35],[-255,7,-55],[-215,4,-145],[-235,2,-245],[-165,1,-325],[-55,1,-310],[0,1,-205],[0,1,-100]],
    items: [0.06,0.18,0.31,0.44,0.57,0.7,0.85], pads: [[0.04,4],[0.42,0],[0.64,-4],[0.95,0]],
  },
  plant: {
    name: 'Старый завод', note: 'Всего понемногу: асфальт, лужи, щебень', width: 21, theme: 'plant', surf: [[0.12,0.3,2],[0.37,0.55,1],[0.63,0.8,2],[0.86,0.94,1]],
    pts: [[0,0,0],[0,0,130],[35,0,240],[135,0,285],[235,2,235],[270,4,130],[345,5,60],[450,4,60],[540,2,-5],[535,0,-110],[445,0,-175],[340,0,-160],[250,0,-205],[185,0,-295],[80,0,-315],[10,0,-235],[0,0,-110]],
    items: [0.06,0.19,0.32,0.45,0.58,0.71,0.85], ramps: [[0.04,2.4,46]], pads: [[0.1,0],[0.35,4],[0.57,-4],[0.96,0]],
  },
};
export const STEP = 2;

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

const cache = new Map();
export function getTrack(id, rev = false) {
  const key = id + (rev ? '-r' : '');
  if (!cache.has(key)) cache.set(key, build(id, rev));
  return cache.get(key);
}

function build(id, rev) {
  const def = TRACKS[id];
  if (!def) throw new Error('Нет трассы ' + id);
  let pts = def.pts;
  if (rev) pts = [pts[0], ...pts.slice(1).reverse()];
  const N = pts.length, dense = [], SUB = 80;
  for (let i = 0; i < N; i++) {
    const a = pts[(i + N - 1) % N], b = pts[i], c = pts[(i + 1) % N], d = pts[(i + 2) % N];
    for (let k = 0; k < SUB; k++) dense.push([0, 1, 2].map(j => cr(a[j], b[j], c[j], d[j], k / SUB)));
  }
  const D = dense.length, cum = [0];
  for (let i = 0; i < D; i++) {
    const a = dense[i], b = dense[(i + 1) % D];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[2] - a[2]));
  }
  const n = Math.round(cum[D] / STEP), step = cum[D] / n;
  let px = new Float64Array(n), py = new Float64Array(n), pz = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * step;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j]), a = dense[j], b = dense[(j + 1) % D];
    px[i] = a[0] + (b[0] - a[0]) * f; py[i] = Math.max(0, a[1] + (b[1] - a[1]) * f); pz[i] = a[2] + (b[2] - a[2]) * f;
  }
  // сглаживание: убирает рывки кривизны на стыках сплайна
  const smooth = (a, passes) => {
    for (let p = 0; p < passes; p++) {
      const o = a.slice();
      for (let i = 0; i < n; i++) a[i] = (o[(i + n - 1) % n] + 2 * o[i] + o[(i + 1) % n]) / 4;
    }
  };
  smooth(px, 30); smooth(pz, 30); smooth(py, 30);
  // трамплины: гладкий горб, с которого машина срывается на скорости
  for (const [f, h, L] of def.ramps || []) {
    const c = (rev ? 1 - f : f) * n, half = L / 2 / step;
    for (let i = 0; i < n; i++) { let d = Math.abs(i - c); d = Math.min(d, n - d); if (d < half) py[i] += h * Math.cos(d / half * Math.PI / 2) ** 2; }
  }
  const tx = new Float64Array(n), tz = new Float64Array(n), slope = new Float64Array(n), curv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz);
    tx[i] = dx / l; tz[i] = dz / l; slope[i] = (py[b] - py[a]) / l;
  }
  for (let i = 0; i < n; i++) {
    const a = (i + n - 2) % n, b = (i + 2) % n;
    // > 0 — поворот направо
    curv[i] = -Math.asin(Math.max(-1, Math.min(1, tz[a] * tx[b] - tx[a] * tz[b]))) / (4 * step);
  }
  const trk = { id, rev, def, n, step, len: n * step, width: def.width, half: def.width / 2, px, py, pz, tx, tz, slope, curv };
  const mir = f => rev ? (1 - f) % 1 : f;
  trk.pads = def.pads.map(([f, lat]) => ({ s: mir(f) * trk.len, lat }));
  // покрытие каждого отрезка: 0 сухо, 1 мокро, 2 грунт, 3 снег
  trk.surf = new Uint8Array(n);
  for (const [a, b, k] of def.surf || []) for (let i = 0; i < n; i++) { const f = rev ? (n - i) % n / n : i / n; if (f >= a && f < b) trk.surf[i] = k; }
  trk.mix = [0, 1, 2, 3].map(k => trk.surf.reduce((q, v) => q + (v === k), 0) / n);
  trk.items = [];
  def.items.forEach(f => {
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      const s = mir(f) * trk.len, lat = k * def.width * 0.21, p = at(trk, s, lat);
      trk.items.push({ s, lat, x: p.x, y: p.y, z: p.z });
    }
  });
  return trk;
}

// Точка по расстоянию s и боковому смещению lat (плюс — вправо по ходу)
export function at(trk, s, lat = 0) {
  s = ((s % trk.len) + trk.len) % trk.len;
  const u = s / trk.step, i = Math.floor(u) % trk.n, f = u - Math.floor(u), j = (i + 1) % trk.n;
  const L = (a) => a[i] + (a[j] - a[i]) * f;
  let tx = L(trk.tx), tz = L(trk.tz); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
  return { x: L(trk.px) - tz * lat, y: L(trk.py), z: L(trk.pz) + tx * lat, tx, tz, yaw: Math.atan2(tx, tz), slope: L(trk.slope), curv: L(trk.curv) };
}

// Проекция точки на трассу. hint — прошлый индекс; благодаря ему эстакада не путается с дорогой под ней.
export function locate(trk, x, y, z, hint, out = {}) {
  const { n, px, py, pz } = trk;
  let best = -1, bd = Infinity;
  const test = i => {
    const dx = x - px[i], dz = z - pz[i], dy = (y - py[i]) * 2, d = dx * dx + dz * dz + dy * dy;
    if (d < bd) { bd = d; best = i; }
  };
  if (hint >= 0) for (let k = -14; k <= 14; k++) test((hint + k + n) % n);
  if (hint < 0 || bd > (trk.half + 14) ** 2) { bd = Infinity; for (let i = 0; i < n; i++) test(i); }
  const dx = x - px[best], dz = z - pz[best];
  const along = Math.max(-trk.step, Math.min(trk.step, dx * trk.tx[best] + dz * trk.tz[best]));
  const s = (best * trk.step + along + trk.len) % trk.len;
  const p = at(trk, s);
  out.i = best; out.s = s; out.tx = p.tx; out.tz = p.tz; out.gy = p.y; out.slope = p.slope;
  out.lat = (x - p.x) * -p.tz + (z - p.z) * p.tx;
  return out;
}
export function wrapDelta(d, len) { d %= len; if (d > len / 2) d -= len; if (d < -len / 2) d += len; return d; }
