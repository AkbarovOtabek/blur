import { locate, wrapDelta } from './track.js';

export const SURFACES = [
  { id: 'road', name: 'Сухой асфальт' },
  { id: 'wet', name: 'Мокрый асфальт' },
  { id: 'dirt', name: 'Грунт' },
  { id: 'snow', name: 'Снег' },
];
// vmax — м/с, acc и lat — м/с² (разгон и боковой хват), slide — охота к заносу
// on — какая доля хвата остаётся на [сухом, мокром, грунте, снегу]; perk — особенность машины
export const CARS = {
  vector: { name: 'Вектор', kind: 'Универсал', note: 'Ровно едет везде, прощает ошибки', vmax: 68, acc: 28.5, lat: 47, slide: 1, mass: 1, hp: 105, on: [1, 0.91, 0.87, 0.79],
    perk: { repair: 1.6, text: 'Починка возвращает 80 прочности вместо 50' } },
  swift: { name: 'Стриж', kind: 'Гиперкар', note: 'Король сухих прямых, на грунте беспомощен', vmax: 71.5, acc: 28, lat: 47.5, slide: 0.95, mass: 0.95, hp: 80, on: [1, 0.79, 0.69, 0.66],
    perk: { pad: 1.6, text: 'Полосы ускорения действуют на 60% дольше' } },
  wasp: { name: 'Оса', kind: 'Городской хот-хэтч', note: 'Липнет к мокрой дороге, юркая в поворотах', vmax: 65.5, acc: 32, lat: 52, slide: 0.9, mass: 0.85, hp: 90, on: [1, 0.97, 0.76, 0.74],
    perk: { drift: 1.5, text: 'Занос заряжает ускорение в полтора раза быстрее' } },
  rumble: { name: 'Рокот', kind: 'Масл-кар', note: 'Мощный рывок, любит ходить боком', vmax: 70, acc: 32, lat: 45.8, slide: 1.25, mass: 1.15, hp: 110, on: [1, 0.82, 0.84, 0.70],
    perk: { dash: 1.35, text: 'Бонус «Рывок» действует на треть дольше' } },
  nomad: { name: 'Кочевник', kind: 'Внедорожник', note: 'На грунте как на асфальте', vmax: 66.2, acc: 28.5, lat: 45, slide: 1, mass: 1.25, hp: 120, on: [1, 0.90, 0.96, 0.93],
    perk: { ice: 0.35, text: 'Наледь почти не сбивает с курса' } },
  bison: { name: 'Бизон', kind: 'Монстр-трак', note: 'Тяжёлый таран на огромных колёсах', vmax: 66.5, acc: 27.5, lat: 44, slide: 1.05, mass: 1.8, hp: 145, on: [1, 0.86, 1, 0.82],
    perk: { armor: 0.8, text: 'Получает на 20% меньше урона' } },
  phantom: { name: 'Фантом', kind: 'Спортивное купе GT', note: 'Быстрые дуги и затяжной дрифт', vmax: 70.2, acc: 29.4, lat: 46.9, slide: 1.16, mass: 1.09, hp: 94, on: [1,.86,.77,.72],
    perk: { drift: 1.28, text: 'Заряд ускорения в заносе на 28% быстрее' } },
  rally: { name: 'Вихрь', kind: 'Раллийный седан', note: 'Резвый старт и устойчивость на гравии', vmax: 65.9, acc: 31.6, lat: 47, slide: 1.04, mass: 1.14, hp: 112, on: [1,.9,.94,.86],
    perk: { ice:.6, text: 'Время скольжения на наледи сокращено на 40%' } },
  mirage: { name: 'Мираж', kind: 'Среднемоторный суперкар', note: 'Низкий силуэт, точный руль, лёгкий кузов', vmax: 70.8, acc: 29.2, lat: 48.6, slide: .91, mass: .91, hp: 82, on: [1,.81,.72,.68],
    perk: { dash:1.22, text: 'Бонус «Рывок» действует на 22% дольше' } },
};
// Занос: angle — угол при полном руле (рад), kick — как резко ручник срывает корму (рад/с), pull — насколько он круче обычного поворота
const DRIFT = { angle: 0.6, kick: 1.7, pull: 1.3 };
const G = 26, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ZERO = { grip: 0, w: 0, vx: 0, vz: 0, vy: 0, steer: 0, drift: false, driftT: 0, boostT: 0, spinT: 0, iceT: 0, slowT: 0, wall: 0, slip: 0, ax: 0, ay: 0, surf: 0, hint: -1 };

export const newCar = (x = 0, y = 0, z = 0, yaw = 0) => ({ x, y, z, yaw, air: false, land: 0, loc: {}, ...ZERO });
export const place = (c, x, y, z, yaw) => Object.assign(c, { x, y, z, yaw, air: false, land: 0 }, ZERO);

export function applyEffect(c, kind, spec) {
  const p = spec?.perk || {};
  if (kind === 'boost') c.boostT = Math.max(c.boostT, 1.9 * (p.dash || 1));
  else if (kind === 'pull') c.boostT = Math.max(c.boostT, 1.5);
  else if (kind === 'slow') c.slowT = 2;
  else if (kind === 'ice') c.iceT = 1.5 * (p.ice || 1);
  else if (kind === 'spin') { c.spinT = 1.0; c.boostT = 0; c.driftT = 0; c.w = 0; c.vx *= 0.55; c.vz *= 0.55; }
  else if (kind === 'zap') { c.spinT = 0.6; c.boostT = 0; c.w = 0; c.vx *= 0.7; c.vz *= 0.7; }
}
// Предельное боковое ускорение на данном покрытии: по нему же планирует повороты автопилот
// TURN — аркадный запас: во столько раз машина цепче, чем говорит её паспортный хват.
const TURN = 1.3;
export const gripOn = (spec, surf) => spec.lat * TURN * spec.on[surf];

// inp: {thr:0..1, brk:0..1, steer:-1..1 (плюс — вправо), hb:bool, draft:0..1 — воздушный мешок за соперником}
export function stepCar(c, inp, dt, trk, spec, power = 1) {
  for (const k of ['boostT', 'spinT', 'iceT', 'slowT']) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt);
  c.wall = 0; c.pad = false; c.miniBoost = 0;
  let { thr, brk, hb } = inp, steer = clamp(inp.steer, -1, 1);
  if (c.spinT > 0) { thr = 0; brk = 0; hb = false; steer = 0; }
  // руль: до упора за десятую секунды, назад и в другую сторону ещё быстрее
  const turnIn = (steer === 0 || steer * c.steer < 0 ? 16 : 10) * dt;
  c.steer += clamp(steer - c.steer, -turnIn, turnIn);

  if (c.hint < 0) c.hint = locate(trk, c.x, c.y, c.z, -1, c.loc).i;
  const surf = c.surf = trk.surf[c.hint];
  // Передняя и задняя оси пересекают границу покрытия в разное время.
  if (!c.grip) c.grip = spec.on[surf];
  if (!c.air) c.grip += (spec.on[surf] - c.grip) * (1 - Math.exp(-dt * (6 + Math.hypot(c.vx, c.vz) / 3)));
  const on = c.grip, ice = c.iceT > 0, boost = c.boostT > 0;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx;
  let vf = c.vx * fx + c.vz * fz, vl = c.vx * rx + c.vz * rz;
  const vf0 = vf, speed = Math.abs(vf), beta = Math.atan2(vl, Math.max(4, speed)); // угол скольжения
  c.slip = beta;

  const wantDrift = hb && !c.air && speed > 15 && (Math.abs(c.steer) > 0.2 || c.drift);
  if (wantDrift) c.driftT = Math.min(1.4 / .62, c.driftT + dt * Math.min(1, Math.abs(vl) / 5) * (spec.perk.drift || 1));
  else if (c.driftT > 0) {
    if (c.driftT > 0.5 && !c.air && !c.spinT && !brk) { c.miniBoost = Math.min(1.4, c.driftT * 0.62); c.boostT = Math.max(c.boostT, c.miniBoost); }
    c.driftT = 0;
  }
  c.drift = wantDrift;

  const latMax = spec.lat * TURN * on;
  let turn = 0; // как быстро шины поворачивают саму траекторию, рад/с
  if (!c.air) {
    // --- продольная сила ---
    const draft = inp.draft || 0;
    const vmax = spec.vmax * power * (1 - (1 - on) * 0.34) * (boost ? 1.26 : 1) * (c.slowT > 0 ? 0.62 : 1) * (1 + draft * 0.055);
    if (boost) thr = 1;
    let a = 0;
    if (thr > 0) {
      const r = Math.max(0, vf) / vmax, pull = spec.acc * (0.45 + 0.55 * on) * (boost ? 1.9 : 1) * (1 + draft * 0.2);
      a = r < 1 ? pull * thr * (1 - r ** 2.4) : -Math.min(26, (vf - vmax) * 1.6);
      if (vf < 0) a += 20;
    }
    if (brk > 0) a = vf > 1 ? -50 * brk * (0.4 + 0.6 * on) : (vf > -15 ? -19 * brk : 0);
    if (thr === 0 && brk === 0) a = -Math.sign(vf) * Math.min(speed / dt, 4.5 + speed * 0.12 + (surf >= 2 ? 3 : 0));
    if (hb && !c.drift) a -= Math.sign(vf) * Math.min(speed / dt, 17);
    // Сила тяжести направлена вдоль дороги даже при езде боком или задом.
    const downhill = -9.81 * trk.slope[c.hint];
    const gx = downhill * trk.tx[c.hint], gz = downhill * trk.tz[c.hint];
    vf += (a + gx * fx + gz * fz) * dt;
    vl += (gx * rx + gz * rz) * dt;
    // --- боковая сила: шина держит до предела, дальше срывается в скольжение ---
    // Общий запас сцепления для разгона, торможения и поворота.
    const load = Math.min(.88, Math.abs(a) / (65 * on));
    // В заносе тянет тем сильнее, чем глубже угол: ручник поворачивает круче, чем один руль.
    const cap = latMax * (c.drift ? DRIFT.pull * Math.min(1.15, 0.45 + Math.abs(beta) / DRIFT.angle * 0.7) : 1.5) * (ice ? 0.1 : 1) * Math.sqrt(1 - load * load);
    const before = Math.hypot(vf, vl), push = clamp(vl * Math.min(1, 16 * dt), -cap * dt, cap * dt);
    vl -= push; turn = push / dt / Math.max(before, 6);
    if (!ice) vf += Math.sign(vf) * (before - Math.hypot(vf, vl)) * (c.drift ? 0.93 : 0.85); // бок переходит в ход
  }
  // --- поворот: у кузова есть инерция, но она почти не задерживает руль; около центра руль мягче ---
  const agile = Math.min(2.9, latMax * (1 + 0.25 * brk) / Math.max(speed, 6)) * Math.min(1, speed / 6);
  let wT = -c.steer * (0.6 + 0.4 * Math.abs(c.steer)) * agile * Math.sign(vf || 1);
  if (c.drift) {
    // Руль задаёт угол заноса: полный — глубокий, отпущенный — почти прямо, обратный выводит из заноса.
    const aim = -c.steer * DRIFT.angle * (0.75 + 0.25 * spec.slide);
    wT = turn + clamp((aim - beta) * 6, -DRIFT.kick, DRIFT.kick);
  } else if (Math.abs(beta) > 0.1 && speed > 12) wT -= beta * 2.6; // без ручника кузов сам выравнивается по ходу
  if (c.air) wT *= 0.35;
  if (ice) wT *= 0.5;
  c.w += (wT - c.w) * (1 - Math.exp(-(c.air ? 2.5 : ice ? 3 : c.drift ? 14 : 18) * dt));
  c.vx = fx * vf + rx * vl; c.vz = fz * vf + rz * vl;
  c.yaw += c.w * dt;
  if (c.spinT > 0) { const d = Math.exp(-0.9 * dt); c.vx *= d; c.vz *= d; }
  // сглаженные перегрузки: по ним клиент качает подвеску
  const s = 1 - Math.exp(-10 * dt);
  c.ax += ((vf - vf0) / dt - c.ax) * s; c.ay += (-c.w * vf - c.ay) * s;

  c.x += c.vx * dt; c.z += c.vz * dt;
  const l = locate(trk, c.x, c.y, c.z, c.hint, c.loc); c.hint = l.i;

  // бортики: скользящий удар почти не тормозит, лобовой — сильно
  const lim = trk.half - 1.08 - 1.12 * Math.abs(fx * l.tz - fz * l.tx);
  if (Math.abs(l.lat) > lim) {
    const sg = Math.sign(l.lat), nx = -l.tz * sg, nz = l.tx * sg, over = Math.abs(l.lat) - lim;
    c.x -= nx * over; c.z -= nz * over; l.lat = lim * sg;
    const vn = c.vx * nx + c.vz * nz;
    if (vn > 0) {
      const v = Math.hypot(c.vx, c.vz) || 1, hard = vn / v;
      c.wall = vn;
      const rebound = 1 + Math.min(.25, vn * .015);
      c.vx -= nx * vn * rebound; c.vz -= nz * vn * rebound;
      const k = 1 - Math.min(0.45, hard * hard * 0.55 + vn * 0.004); c.vx *= k; c.vz *= k;
      const dir = Math.sin(c.yaw) * l.tx + Math.cos(c.yaw) * l.tz >= 0 ? 1 : -1;
      c.yaw += angDiff(Math.atan2(l.tx * dir, l.tz * dir), c.yaw) * Math.min(1, 0.05 + vn * 0.012); c.w *= 0.5;
    }
  }
  // высота
  const vt = c.vx * l.tx + c.vz * l.tz;
  c.vy -= G * dt; c.y += c.vy * dt;
  if (c.y <= l.gy) { c.land = c.air ? Math.max(0, l.slope * vt - c.vy) : 0; c.y = l.gy; c.vy = l.slope * vt; } else c.land = 0;
  // После отрыва сохраняем полёт до касания, чтобы не потерять импульс посадки.
  c.air = c.y - l.gy > (c.air ? 0 : 0.3);

  if (!c.air && vt > 0) for (const p of trk.pads) {
    if (Math.abs(l.lat - p.lat) < 3.2 && Math.abs(wrapDelta(l.s - p.s, trk.len)) < 4.5) {
      const t = 1.1 * (spec.perk.pad || 1);
      if (c.boostT < t - 0.25) c.pad = true;
      c.boostT = Math.max(c.boostT, t);
    }
  }
}
export function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

// Воздушный мешок: 0..1 в зависимости от того, насколько точно машина сидит на хвосте у другой
export function slipstream(c, others) {
  const v = Math.hypot(c.vx, c.vz); if (v < 35) return 0;
  const fx = c.vx / v, fz = c.vz / v; let best = 0;
  for (const o of others) {
    const dx = o.x - c.x, dz = o.z - c.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    if (along < 4 || along > 30 || side > 2.6 || Math.abs(o.y - c.y) > 3 || o.vx * fx + o.vz * fz < 25) continue;
    best = Math.max(best, (1 - along / 34) * (1 - side / 4));
  }
  return Math.min(1, best * 1.5);
}

// Столкновение: меняет только машину a. Каждая сторона считает свою половину удара.
export function collide(a, b, ma, mb) {
  if (Math.abs(a.y - b.y) > 2) return 0;
  const dx0 = a.x - b.x, dz0 = a.z - b.z;
  if (dx0 * dx0 + dz0 * dz0 > 30) return 0;
  const R = 2.15; let deep = 0, nx = 0, nz = 0, arm = 0;
  for (const i of [-1.15, 1.15]) for (const j of [-1.15, 1.15]) {
    const dx = dx0 + Math.sin(a.yaw) * i - Math.sin(b.yaw) * j, dz = dz0 + Math.cos(a.yaw) * i - Math.cos(b.yaw) * j;
    const d = Math.hypot(dx, dz);
    if (R - d > deep) { deep = R - d; arm = i; if (d > 0.01) { nx = dx / d; nz = dz / d; } else { nx = 1; nz = 0; } }
  }
  if (!deep) return 0;
  const share = mb / (ma + mb);
  a.x += nx * deep * share; a.z += nz * deep * share;
  const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (rel >= 0) return 0;
  const j = -rel * 1.35 * share; a.vx += nx * j; a.vz += nz * j;
  // удар в угол закручивает кузов
  if ('w' in a) a.w = clamp(a.w + (Math.cos(a.yaw) * nx - Math.sin(a.yaw) * nz) * arm * j * 0.05, -2.6, 2.6);
  return -rel;
}
