import { at } from './track.js';
import { angDiff, gripOn, newCar, place, stepCar } from './physics.js';
// Водитель-автомат: боты на сервере, автопилот после финиша и прогноз круга в лобби
export function drive(c, trk, spec, ai = {}) {
  const s = c.loc.s ?? 0, v = Math.hypot(c.vx, c.vz), skill = ai.skill ?? 0.95;
  const look = 9 + v * 0.42, ahead = at(trk, s + look + 14);
  const lim = trk.half - 3;
  let lat = (ai.lat ?? 0) + Math.max(-lim, Math.min(lim, ahead.curv * 420));
  lat = Math.max(-lim, Math.min(lim, lat));
  const p = at(trk, s + look, lat);
  const err = angDiff(Math.atan2(p.x - c.x, p.z - c.z), c.yaw);
  let allowed = 999;
  for (let d = 0; d < 120; d += 8) {
    const k = Math.abs(at(trk, s + d).curv);
    if (k > 0.002) { const q = trk.surf[Math.floor(((s + d) % trk.len) / trk.step) % trk.n]; allowed = Math.min(allowed, Math.sqrt(gripOn(spec, q) * 0.93 * skill / k + 2 * 28 * spec.on[q] * d)); }
  }
  const over = v - allowed;
  return { thr: over < 0 ? 1 : 0, brk: over > 2 ? Math.min(1, over / 8) : 0, steer: Math.max(-1, Math.min(1, -err * 3.2)), hb: !!ai.drift && Math.abs(err) > 0.12 && v > 25 };
}

// Прогноз: круг с ходу на настоящей физике без соперников и бонусов
const memo = new Map();
export function lapTime(trk, key, spec) {
  const id = trk.id + trk.rev + key;
  if (!memo.has(id)) {
    const c = newCar(), p = at(trk, 0); place(c, p.x, p.y, p.z, p.yaw); c.loc.s = 0; c.hint = 0;
    let dist = 0, last = 0, t = 0, t0 = 0;
    while (dist < trk.len * 2 && t < 200) {
      stepCar(c, drive(c, trk, spec, { skill: 1 }), 1 / 60, trk, spec); t += 1 / 60;
      let d = c.loc.s - last; if (d < -trk.len / 2) d += trk.len; if (d > trk.len / 2) d -= trk.len;
      if (dist < trk.len && dist + d >= trk.len) t0 = t;
      dist += d; last = c.loc.s;
    }
    memo.set(id, t - t0);
  }
  return memo.get(id);
}
