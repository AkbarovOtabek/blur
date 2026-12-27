import test from 'node:test'; import assert from 'node:assert/strict';
import { TRACKS, getTrack, at, locate } from '../shared/track.js';
import { CARS, newCar, place, stepCar } from '../shared/physics.js';
import { drive, lapTime } from '../shared/ai.js';
for (const id in TRACKS) for (const rev of [false, true]) {
  test(`геометрия ${id} rev=${rev}`, () => {
    const t = getTrack(id, rev);
    let minR = 1e9, gap = 1e9, where;
    for (let i = 0; i < t.n; i++) minR = Math.min(minR, 1 / Math.abs(t.curv[i]));
    for (let i = 0; i < t.n; i += 2) for (let j = i + 30; j < t.n; j += 2) {
      if (Math.min(j - i, t.n - j + i) < 40 || Math.abs(t.py[i] - t.py[j]) > 8) continue;
      const d = Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]); if (d < gap) { gap = d; where = [i, j]; }
    }
    console.log(id, rev, 'длина', t.len | 0, 'мин.радиус', minR | 0, 'зазор', gap | 0, where);
    assert.ok(minR > t.half + 8, 'слишком крутой поворот'); assert.ok(gap > t.width + 6, 'дорога касается сама себя');
    const p = at(t, 333, 4), l = locate(t, p.x, p.y, p.z, -1);
    assert.ok(Math.abs(l.s - 333) < 0.5 && Math.abs(l.lat - 4) < 0.3);
  });
  test(`круг проезжается ${id} rev=${rev}`, () => {
    const t = getTrack(id, rev), out = [];
    for (const k in CARS) {
      const c = newCar(), p = at(t, 0); place(c, p.x, p.y, p.z, p.yaw); c.loc.s = 0;
      let dist = 0, last = 0, T = 0, walls = 0, air = 0, top = 0;
      while (dist < t.len && T < 120) {
        stepCar(c, drive(c, t, CARS[k]), 1 / 60, t, CARS[k]); T += 1 / 60;
        let d = c.loc.s - last; if (d < -t.len / 2) d += t.len; if (d > t.len / 2) d -= t.len; dist += d; last = c.loc.s;
        if (c.wall > 3) walls++; if (c.air) air++; top = Math.max(top, Math.hypot(c.vx, c.vz));
        assert.ok(Number.isFinite(c.x + c.y + c.z));
      }
      out.push(`${k}:${T.toFixed(1)}с стен${walls} возд${air} max${(top * 3.6) | 0}`); assert.ok(T < 100, 'бот не доехал');
    }
    console.log(id, rev, out.join(' | '));
  });
}

test('каждая карта подходит своей машине', () => {
  const best = {};
  for (const id in TRACKS) for (const rev of [false, true]) {
    const t = getTrack(id, rev), r = Object.keys(CARS).map(k => [k, lapTime(t, k, CARS[k])]).sort((a, b) => a[1] - b[1]);
    console.log('баланс', id, rev, t.mix.map(v => Math.round(v * 100)).join('/'), r.map(([k, v]) => k + ':' + v.toFixed(2)).join(' '));
    assert.ok(r.at(-1)[1] / r[0][1] < 1.09, 'разрыв между машинами слишком велик'); (best[id] ||= []).push(r[0][0]);
  }
  console.log('фавориты', JSON.stringify(best));
  assert.ok(new Set(Object.values(best).flat()).size >= 5, 'на разных картах должны быть разные фавориты');
});
