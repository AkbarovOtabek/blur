import test from 'node:test'; import assert from 'node:assert/strict'; import { Game } from '../server/game.js';
import { CARS, newCar, place, stepCar, applyEffect } from '../shared/physics.js'; import { getTrack, at } from '../shared/track.js'; import { drive } from '../shared/ai.js';
// Полный заезд без сети: два «человека» присылают своё положение, как браузеры
function run(cfg, limit = 700) {
  const ev = {}, inbox = new Map(); let results, race;
  const cast = m => { if(m.t==='hit' && m.kind!=='impact') ev.weaponHit=true; ev[m.t] = (ev[m.t] || 0) + 1; if (m.t === 'results') results = m; if (m.t === 'race') race = m; if (m.t === 'spawn') inbox.get(m.id)?.push(m); };
  const g = new Game((id, m) => inbox.get(id)?.push(m), cast);
  const H = ['Аня', 'Боря'].map(name => { const id = g.join({ name }); inbox.set(id, []); return { id, c: newCar(), r: 0, slots: [] }; });
  g.message(H[0].id, { t: 'cfg', cfg }); g.message(H[1].id, { t: 'start' }); assert.equal(g.state, 'lobby', 'не хозяин не может стартовать'); g.message(H[0].id, { t: 'start' });
  const trk = getTrack(g.cfg.track, g.cfg.rev); for (const h of H) { const s = race.cars.find(c => c.id === h.id); place(h.c, s.x, s.y, s.z, s.yaw); stepCar(h.c, { thr: 0, brk: 0, steer: 0 }, 1e-6, trk, CARS.vector); g.message(h.id, { t: 'loaded' }); }
  let t = 0; while (!results && t < limit) { t += 1 / 60; g.update(1 / 60);
    if (g.state === 'race') for (const h of H) { const c = h.c; for (const m of inbox.get(h.id).splice(0)) { if (m.t === 'fx') applyEffect(c, m.kind); if (m.t === 'slots') h.slots = m.s; if (m.t === 'spawn') { const p = m; place(c, p.x, p.y, p.z, p.yaw); h.r = m.r; } }
      stepCar(c, drive(c, trk, CARS.vector, { skill: .93 }), 1 / 60, trk, CARS.vector); g.message(h.id, { t: 's', r: h.r, x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: c.vx, vz: c.vz, f: 0, st: 0 }); if (h.slots.length && Math.random() < .01) g.message(h.id, { t: 'use', slot: 0 }); } }
  return { g, ev, results, t };
}
for (const track of ['pulse', 'summit']) test('без оружия на трассе ' + track, () => {
  const { results, ev, g } = run({ track, mode: 'clean', laps: 2, bots: 4, rev: track === 'summit' });
  assert.equal(results.mode, 'clean');
  assert.equal(g.items.length, 0);
  assert.ok(!ev.item && !ev.weaponHit && ev.lap && ev.fin);
  assert.ok(results.rows.filter(r => !r.bot).every(r => r.time > r.best && r.best > 0));
});
for (const track of ['port', 'canyon', 'city', 'north', 'coast', 'plant']) test('гонка целиком: ' + track, () => { const { results: r, ev, t } = run({ track, laps: 2, bots: 8, level: 'hard', rev: track === 'city' }); console.log(track, t.toFixed(0) + 'с', JSON.stringify(ev), r?.rows.map(x => x.name + ':' + x.time).join(' ')); assert.ok(r); assert.equal(r.rows.length, 10); assert.ok(r.rows.filter(x => !x.bot).every(x => x.time > 0)); assert.ok(ev.hit > 0 && ev.item > 0); });
test('битва по времени', () => { const { results: r, t } = run({ mode: 'battle', bots: 8 }); assert.ok(r && t > 180 && t < 200); assert.ok(r.rows[0].score >= r.rows[1].score); console.log('битва', r.rows.map(x => x.name + ':' + x.score).join(' ')); });
test('мусор от клиента не ломает сервер', () => { const g = new Game(() => { }, () => { }); const id = g.join({ name: {}, car: '__proto__', color: 5 }); for (const m of [null, 1, {}, { t: 'cfg', cfg: { track: '__proto__', laps: 1e9, bots: -5 } }, { t: 'chat', text: 7 }, { t: 'profile', car: 'constructor' }]) g.message(id, m); g.message(id, { t: 'start' }); for (const m of [{ t: 's', x: NaN }, { t: 's', r: 0, x: 1e300, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, { t: 'use', slot: 99 }]) g.message(id, m); for (let i = 0; i < 900; i++) g.update(1 / 60); assert.equal(g.cfg.laps, 9); assert.equal(g.cfg.track, 'port'); g.leave(id); assert.equal(g.state, 'lobby'); });
