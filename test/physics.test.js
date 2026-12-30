import test from 'node:test'; import assert from 'node:assert/strict';
import { getTrack, at } from '../shared/track.js'; import { CARS, newCar, place, stepCar, collide, slipstream, applyEffect } from '../shared/physics.js';
const DT = 1 / 120, flat = () => { // бесконечная ровная прямая нужного покрытия
  const n = 4000, z = () => new Float64Array(n), t = { n, step: 2, len: 8000, half: 500, px: z(), py: z(), pz: Float64Array.from({ length: n }, (_, i) => i * 2), tx: z(), tz: new Float64Array(n).fill(1), slope: z(), curv: z(), pads: [], surf: new Uint8Array(n) }; return t; };
const roll = (c, inp, T, t, s) => { for (let i = 0; i < T / DT; i++) stepCar(c, inp, DT, t, s); return c; };
const start = v => { const c = newCar(); place(c, 0, 0, 100, 0); c.vz = v; return c; };
const sp = c => Math.hypot(c.vx, c.vz) * 3.6;
test('посадка даёт один импульс даже при малом шаге', () => {
  const c = start(35), t = flat();
  c.y = 2;
  let hits = 0;
  for (let i = 0; i < 120; i++) {
    stepCar(c, { thr: 0, brk: 0, steer: 0 }, DT, t, CARS.vector);
    if (c.land > 8) hits++;
  }
  assert.equal(hits, 1);
  assert.equal(c.air, false);
});
test('сцепление меняется плавно при въезде на снег', () => {
  const c = start(40), t = flat(), input = { thr: 1, brk: 0, steer: 0 };
  roll(c,input,DT,t,CARS.swift);
  t.surf.fill(3);
  roll(c,input,DT,t,CARS.swift);
  assert.ok(c.grip < 1 && c.grip > .9);
  roll(c,input,1,t,CARS.swift);
  assert.ok(Math.abs(c.grip - CARS.swift.on[3]) < .001);
});
test('разгон, торможение и покрытия', () => {
  for (const k in CARS) { const s = CARS[k], out = [0, 1, 2].map(q => { const t = flat(); t.surf.fill(q); const c = start(0); let T = 0; while (sp(c) < 100) { stepCar(c, { thr: 1, brk: 0, steer: 0 }, DT, t, s); T += DT; } const v = sp(roll(c, { thr: 1, brk: 0, steer: 0 }, 9, t, s)); const b = start(55), z0 = b.z; while (sp(b) > 3) stepCar(b, { thr: 0, brk: 1, steer: 0 }, DT, t, s); return [T, v, b.z - z0]; });
    console.log(k, out.map(o => `0-100 ${o[0].toFixed(2)}с, макс ${o[1] | 0}, тормозной ${o[2] | 0}м`).join(' | ')); assert.ok(out[2][0] >= out[0][0] && out[2][2] >= out[0][2]); }
});
test('занос управляем: угол держится, машину не разворачивает, даёт ускорение', () => {
  for (const k in CARS) { const t = flat(), c = start(50); let max = 0; for (let i = 0; i < 1.6 / DT; i++) { stepCar(c, { thr: 1, brk: 0, steer: 1, hb: true }, DT, t, CARS[k]); max = Math.max(max, Math.abs(c.slip)); } const v = sp(c); stepCar(c, { thr: 1, brk: 0, steer: 0 }, DT, t, CARS[k]); const m = c.miniBoost; roll(c, { thr: 1, brk: 0, steer: 0 }, 0.8, t, CARS[k]);
    console.log(k, 'угол заноса', (max * 57.3) | 0, '° скорость', v | 0, 'ускорение', m.toFixed(2), 'остаток угла', (c.slip * 57.3).toFixed(1)); assert.ok(max > 0.2 && max < 1.1); assert.ok(v > 115); assert.ok(m > 0.2); assert.ok(Math.abs(c.slip) < 0.08, 'не выровнялась'); }
});
test('машина слушается руля сразу, а ручник поворачивает круче руля', () => {
  for (const k in CARS) for (const q of [0, 1, 2, 3]) {
    const path = (hb, T) => { const t = flat(), c = start(50); t.surf.fill(q); let a = 0; for (let i = 0; i < T / DT; i++) { const h = Math.atan2(c.vx, c.vz); stepCar(c, { thr: 1, brk: 0, steer: 1, hb }, DT, t, CARS[k]); a += h - Math.atan2(c.vx, c.vz); } return a * 57.3 % 360; };
    assert.ok(path(false, .3) > 5.5, k + ' вяло входит в поворот'); assert.ok(path(false, 1) > (q ? 35 : 48), k + ' плохо поворачивает'); assert.ok(path(true, 1) > path(false, 1) * 1.2, k + ' занос не помогает повернуть');
  }
});
test('воздушный мешок и удар с учётом массы', () => {
  const a = start(60), b = start(60); b.z += 10; assert.ok(slipstream(a, [b]) > 0.6); assert.equal(slipstream(b, [a]), 0);
  const hit = (ma, mb) => { const x = start(60), y = start(40); y.z += 3.6; collide(x, y, ma, mb); return x.vz; }; assert.ok(hit(CARS.bison.mass, CARS.wasp.mass) > hit(CARS.wasp.mass, CARS.bison.mass) + 5);
});
test('наледь почти не действует на Кочевника', () => { const a = newCar(), b = newCar(); applyEffect(a, 'ice', CARS.nomad); applyEffect(b, 'ice', CARS.vector); assert.ok(a.iceT < b.iceT * 0.5); });
