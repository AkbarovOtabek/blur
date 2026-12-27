import { TRACKS, getTrack, at, locate, wrapDelta } from '../shared/track.js';
import { CARS, newCar, place, applyEffect, stepCar, collide, slipstream } from '../shared/physics.js';
import { drive } from '../shared/ai.js';

import { stages, setup, tuned } from '../shared/series.js';
export const MAX_CARS = 10;
const POINTS = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1];
const ITEMS = ['dash', 'dome', 'repair', 'comet', 'hook', 'ice', 'storm'];
const WEIGHTS = { race: [22, 14, 14, 20, 12, 13, 5], battle: [12, 13, 12, 31, 13, 13, 6] };
const BOT_NAMES = ['Гроза', 'Дизель', 'Лиса', 'Кварц', 'Молот', 'Искра', 'Туман', 'Рысь', 'Шторм', 'Сокол'];
const COLORS = ['#ff3d6e', '#19d3ff', '#ffc21a', '#7dff5a', '#b06bff', '#ff7a1a', '#f4f6ff', '#2f6bff', '#ff5ad1', '#14e0a4'];
const LEVELS = { easy: { skill: 0.8, power: 0.86, aim: 0.35 }, normal: { skill: 0.92, power: 0.95, aim: 0.6 }, hard: { skill: 1.0, power: 1.0, aim: 0.9 } };
const TICK = 1 / 60;
const num = v => typeof v === 'number' && Number.isFinite(v);
const rnd = (a, b) => a + Math.random() * (b - a);
const r2 = v => Math.round(v * 100) / 100;

export class Game {
  // send(id, msg) — одному игроку, cast(msg) — всем
  constructor(send, cast) {
    this.send = send; this.cast = cast;
    this.players = new Map(); this.nextId = 1; this.host = 0;
    this.cfg = { track: 'port', rev: false, laps: 3, mode: 'race', bots: 5, level: 'normal' };
    this.state = 'lobby'; this.cars = []; this.now = 0; this.acc = 0; this.snapN = 0;
  }

  // ---------- игроки и лобби ----------
  join(m) {
    if (this.players.size >= MAX_CARS) return 0;
    const id = this.nextId++;
    const used = new Set([...this.players.values()].map(p => p.color));
    const p = { id, name: 'Игрок ' + id, car: 'vector', color: COLORS.find(c => !used.has(c)) || COLORS[0], ready: false, score: 0, wins: 0 };
    this.players.set(id, p); this.profile(id, m, true);
    if (!this.host) this.host = id;
    return id;
  }
  profile(id, m, first) {
    const p = this.players.get(id); if (!p) return;
    if (typeof m.name === 'string') { const n = m.name.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14); if (n) p.name = n; }
    if (Object.hasOwn(CARS, m.car)) p.car = m.car;
    if (first || m.tune) p.tune=setup(m.tune);
    if (COLORS.includes(m.color) && ![...this.players.values()].some(o => o !== p && o.color === m.color)) p.color = m.color;
    if (!first) this.lobby();
  }
  leave(id) {
    this.players.delete(id);
    const c = this.cars.find(c => c.id === id);
    if (c) { this.cars.splice(this.cars.indexOf(c), 1); this.cast({ t: 'gone', id }); }
    if (this.host === id) this.host = this.players.keys().next().value || 0;
    if (!this.players.size) { this.state = 'lobby'; this.cars = []; }
    this.lobby();
  }
  lobby() {
    this.cast({ t: 'lobby', state: this.state, host: this.host, cfg: this.cfg, colors: COLORS, max: MAX_CARS, players: [...this.players.values()] });
  }
  message(id, m) {
    const p = this.players.get(id); if (!p || !m || typeof m !== 'object') return;
    const isHost = id === this.host, c = this.cars.find(c => c.id === id);
    switch (m.t) {
      case 's': if (c) this.carState(c, m); break;
      case 'use': if (c) this.use(c, m.slot | 0, !!m.back); break;
      case 'reset': if (c && !c.dead && this.state === 'race' && this.now > (c.resetAt || 0)) { c.resetAt = this.now + 2; this.respawn(c); } break;
      case 'loaded': if (c) { c.loaded = true; } break;
      case 'ping': this.send(id, { t: 'pong', c: m.c }); break;
      case 'profile': this.profile(id, m); break;
      case 'ready': p.ready = !!m.v; this.lobby(); break;
      case 'chat': if (typeof m.text === 'string' && m.text.trim() && this.now > (p.chatAt || 0)) { p.chatAt = this.now + 0.4; this.cast({ t: 'chat', name: p.name, color: p.color, text: m.text.trim().slice(0, 140) }); } break;
      case 'cfg': if (isHost && this.state === 'lobby' && m.cfg) {
        const n = m.cfg, g = this.cfg;
        if (Object.hasOwn(TRACKS, n.track)) g.track = n.track;
        if (typeof n.rev === 'boolean') g.rev = n.rev;
        if (num(n.laps)) g.laps = Math.max(1, Math.min(9, n.laps | 0));
        if (num(n.bots)) g.bots = Math.max(0, Math.min(MAX_CARS - 1, n.bots | 0));
        if (n.mode === 'race' || n.mode === 'battle' || n.mode === 'clean') g.mode = n.mode;
        if (Object.hasOwn(LEVELS, n.level)) g.level = n.level;
        this.lobby();
      } break;
      case 'impact': if (c && !c.bot && num(m.force) && m.r=== (c.rev || 0)) this.impact(c,m.force); break;
      case 'start': if (isHost && this.state === 'lobby') {
        if (Number.isInteger(m.stage)) {
          if (!stages[m.stage] || this.players.size!==1) return;
          this.start(stages[m.stage]);
        } else this.start();
      } break;
      case 'tolobby': if (isHost && this.state !== 'lobby') this.toLobby(); break;
    }
  }
  toLobby() {
    this.state = 'lobby'; this.cars = [];
    for (const p of this.players.values()) p.ready = false;
    this.lobby();
  }

  // ---------- заезд ----------
  start(stage) {
    this.stage=stage?.id;
    this.level=stage?.cfg.level ?? this.cfg.level;
    const g = stage?.cfg || this.cfg, trk = this.trk = getTrack(g.track, g.rev);
    this.mode = g.mode; this.laps = g.laps; this.goal = g.laps * trk.len; this.timeLimit = g.mode === 'battle' ? 180 : 0;
    this.items = g.mode === 'clean' ? [] : trk.items.map(p => ({ ...p, type: this.roll(), at: 0 }));
    this.shots = []; this.ices = []; this.ties = []; this.nextObj = 1; this.finished = 0; this.endAt = 0;
    const humans = [...this.players.values()].sort((a, b) => a.score - b.score);
    const nb = Math.min(g.bots, MAX_CARS - humans.length), keys = Object.keys(CARS);
    const used = new Set(humans.map(h => h.color)), names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    const shift = Math.random() * keys.length | 0, free = COLORS.filter(c => !used.has(c)), list = [];
    for (let i = 0; i < nb; i++) list.push({ id: 1000 + i, name: names[i], car: keys[(i + shift) % keys.length], color: free[i % free.length] || COLORS[i], bot: true });
    list.push(...humans.map(h => ({ id: h.id, name: h.name, car: h.car, color: h.color, tune:h.tune, bot: false })));
    this.cars = list.map((e, i) => {
      const s = -9 - i * 7, lat = i % 2 ? 4.2 : -4.2, p = at(trk, s, lat), spec = tuned(CARS[e.car],e.tune);
      const c = { ...e, spec, hp: spec.hp, prog: s, slots: [], sel: 0, dead: 0, safe: 0, dome: 0, fin: 0, score: 0, wrecks: 0, best: 0, lapAt: 0, lap: 1, seen: 0, flags: 0, b: newCar(), loaded: e.bot };
      place(c.b, p.x, p.y, p.z, p.yaw); locate(trk, p.x, p.y, p.z, -1, c.b.loc); c.b.hint = c.b.loc.i; c.s = c.b.loc.s; c.px = p.x; c.pz = p.z;
      if (e.bot) c.ai = { skill: LEVELS[g.level].skill * rnd(0.95, 1.04), lat: rnd(-4, 4), latT: 0, useT: rnd(2, 5), stuck: 0 };
      return c;
    });
    this.state = 'loading'; this.loadBy = this.now + 12;
    this.cast({ t: 'race', ...this.raceInfo() });
    this.lobby();
  }
  raceInfo() {
    return { stage:this.stage, track: this.trk.id, rev: this.trk.rev, laps: this.laps, mode: this.mode, limit: this.timeLimit,
      items: this.items.map(i => i.at ? 0 : i.type), ices: this.ices.map(i => [i.id, r2(i.x), r2(i.y), r2(i.z)]),
      cars: this.cars.map(c => ({ id: c.id, name: c.name, car: c.car, color: c.color, tune:c.tune, bot: c.bot, x: c.b.x, y: c.b.y, z: c.b.z, yaw: c.b.yaw })) };
  }
  roll() { let r = Math.random() * 100; for (let i = 0; i < ITEMS.length; i++) if ((r -= WEIGHTS[this.mode][i]) < 0) return ITEMS[i]; return 'dash'; }

  carState(c, m) {
    if (c.dead || c.bot || (this.state !== 'race' && this.state !== 'loading' && this.state !== 'count')) return;
    if (![m.x, m.y, m.z, m.yaw, m.vx, m.vz].every(num)) return;
    if (m.r !== (c.rev || 0)) return; // пакет отправлен до возрождения
    if (this.state !== 'race') return;
    const b = c.b;
    b.x = m.x; b.y = m.y; b.z = m.z; b.yaw = m.yaw % 6.283185307; b.vx = Math.max(-130, Math.min(130, m.vx)); b.vz = Math.max(-130, Math.min(130, m.vz));
    c.flags = m.f | 0; c.steer = num(m.st) ? Math.max(-1, Math.min(1, m.st)) : 0; c.seen = this.now;
    this.track(c);
  }
  // прогресс считает сервер: накопленный путь, поэтому срезать или крутиться на финише бесполезно
  track(c) {
    const b = c.b, l = locate(this.trk, b.x, b.y, b.z, b.hint, b.loc); b.hint = l.i;
    let d = wrapDelta(l.s - c.s, this.trk.len);
    if (Math.abs(d) > 60) d = 0;
    c.s = l.s; c.prog += d;
    if (this.mode === 'battle' || c.fin) return;
    const lap = Math.floor(c.prog / this.trk.len) + 1;
    if (lap > c.lap) {
      const T = this.now - this.goAt, lt = T - c.lapAt; c.lapAt = T; c.lap = lap;
      if (!c.best || lt < c.best) c.best = lt;
      if (c.prog >= this.goal) this.finish(c, T); else this.cast({ t: 'lap', id: c.id, lap, time: r2(lt) });
    }
  }
  finish(c, T) {
    c.fin = ++this.finished; c.time = T;
    this.cast({ t: 'fin', id: c.id, place: c.fin, time: r2(T), best: r2(c.best) });
    if (!c.bot && !this.endAt) this.endAt = this.now + 40;
    const humans = this.cars.filter(k => !k.bot);
    if (humans.every(k => k.fin)) this.endAt = Math.min(this.endAt || 1e9, this.now + 3.5);
  }
  ranking() {
    return this.cars.slice().sort((a, b) => this.mode === 'battle'
      ? b.score - a.score || b.prog - a.prog
      : (a.fin || 99) - (b.fin || 99) || b.prog - a.prog);
  }
  end() {
    const rank = this.ranking();
    const rows = rank.map((c, i) => {
      const pts = (POINTS[i] || 0) + c.wrecks * 2, p = this.players.get(c.id);
      if (p) { p.score += pts; if (i === 0) p.wins++; }
      return { id: c.id, name: c.name, color: c.color, car: c.car, bot: c.bot, time: c.fin ? r2(c.time) : 0, best: r2(c.best), wrecks: c.wrecks, score: Math.round(c.score), pts };
    });
    this.state = 'results'; this.endAt = this.now + 25;
    this.cast({ t: 'results', mode: this.mode, rows, table: [...this.players.values()].map(p => ({ name: p.name, color: p.color, score: p.score, wins: p.wins })).sort((a, b) => b.score - a.score) });
  }

  // ---------- бонусы ----------
  use(c, slot, back) {
    if (this.state !== 'race' || c.dead || c.fin || !c.slots[slot]) return;
    const kind = c.slots.splice(slot, 1)[0], trk = this.trk, b = c.b;
    this.sendSlots(c);
    this.cast({ t: 'use', id: c.id, kind });
    if (kind === 'dash') this.effect(c, 'boost');
    else if (kind === 'dome') c.dome = this.now + 4.5;
    else if (kind === 'repair') { c.hp = Math.min(c.spec.hp, c.hp + 50 * (c.spec.perk.repair || 1)); }
    else if (kind === 'comet') {
      const v = Math.hypot(b.vx, b.vz);
      this.shots.push({ id: this.nextObj++, by: c.id, s: c.s + (back ? -5 : 5), lat: b.loc.lat, v: back ? -55 : Math.max(98, v + 34), end: this.now + (back ? 3 : 5) });
    } else if (kind === 'hook') {
      let best, bd = 150;
      for (const o of this.cars) { const d = wrapDelta(o.s - c.s, trk.len); if (o !== c && !o.dead && !o.fin && d > 0 && d < bd) { bd = d; best = o; } }
      if (!best) { this.effect(c, 'pull'); return; }
      if (this.blocked(best, kind, c)) return;
      this.cast({ t: 'tie', a: c.id, b: best.id, d: 2 });
      this.effect(c, 'pull'); this.effect(best, 'slow'); this.hurt(best, 12, c, kind);
    } else if (kind === 'ice') {
      const p = at(trk, c.s - 7, b.loc.lat), o = { id: this.nextObj++, by: c.id, s: ((c.s - 7) % trk.len + trk.len) % trk.len, lat: b.loc.lat, x: p.x, y: p.y, z: p.z, end: this.now + 35, arm: this.now + 0.5 };
      this.ices.push(o); this.cast({ t: 'ice', i: [o.id, r2(o.x), r2(o.y), r2(o.z)] });
    } else if (kind === 'storm') {
      const marks = this.ranking().filter(o => o !== c && !o.dead && !o.fin && (this.mode === 'battle' || o.prog > c.prog)).slice(0, 3);
      for (const o of marks) { o.mark = { at: this.now + 2.4, by: c, dodge: 0 }; }
      this.cast({ t: 'storm', by: c.id, ids: marks.map(o => o.id), d: 2.4 });
    }
  }
  sendSlots(c) { if (!c.bot) this.send(c.id, { t: 'slots', s: c.slots }); }
  effect(c, kind) { if (c.bot) applyEffect(c.b, kind, c.spec); else this.send(c.id, { t: 'fx', kind }); }
  blocked(c, kind, by) {
    if (c.safe > this.now || c.dead) return true;
    if (c.dome > this.now) { c.dome = 0; this.cast({ t: 'block', id: c.id, by: by?.id }); return true; }
    return false;
  }
  impact(c,force) {
    if (this.state!=='race' || c.fin || c.dead || force<16 || this.now<(c.bumpAt||0) || c.safe>this.now || c.dome>this.now) return;
    c.bumpAt=this.now+.75;
    this.hurt(c,Math.min(24,4+(force-16)*.52),null,'impact');
  }
  hurt(c, dmg, by, kind) {
    if (c.dead) return;
    dmg = Math.round(dmg * (c.spec.perk.armor || 1));
    c.hp -= dmg; if (by && by !== c) by.score += dmg;
    this.cast({ t: 'hit', id: c.id, by: by?.id, kind, dmg });
    if (c.hp <= 0) {
      c.hp = 0; c.dead = this.now + 2.3; c.mark = null;
      if (by && by !== c) { by.wrecks++; by.score += 50; }
      this.cast({ t: 'wreck', id: c.id, by: by?.id, kind });
    }
  }
  respawn(c) {
    const p = at(this.trk, c.s, Math.max(-5, Math.min(5, c.b.loc.lat || 0)));
    if (c.dead) c.hp = c.spec.hp;
    c.dead = 0; c.safe = this.now + 2.2; c.rev = (c.rev || 0) + 1;
    place(c.b, p.x, p.y, p.z, p.yaw); locate(this.trk, p.x, p.y, p.z, -1, c.b.loc); c.b.hint = c.b.loc.i; c.px = p.x; c.pz = p.z;
    c.b.vx = p.tx * 22; c.b.vz = p.tz * 22;
    this.cast({ t: 'spawn', id: c.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, r: c.rev });
  }

  // ---------- шаг ----------
  update(dt) {
    this.acc = Math.min(this.acc + dt, 0.25);
    while (this.acc >= TICK) { this.acc -= TICK; this.now += TICK; this.tick(); }
  }
  tick() {
    if (this.state === 'loading') {
      if (this.cars.every(c => c.loaded) || this.now > this.loadBy) { this.state = 'count'; this.goAt = this.now + 4; this.cast({ t: 'count', d: 4 }); }
      return;
    }
    if (this.state === 'count') { if (this.now >= this.goAt) { this.state = 'race'; this.cars.forEach(c => c.seen = this.now); } this.snap(); return; }
    if (this.state === 'results') { if (this.now > this.endAt) this.toLobby(); return; }
    if (this.state !== 'race') return;
    this.bots(); this.pickups(); this.weapons();
    for (const c of this.cars) if (c.dead && this.now >= c.dead) this.respawn(c);
    this.snap();
    if (this.mode === 'battle' && this.now - this.goAt > this.timeLimit) return this.end();
    if (this.endAt && this.now > this.endAt) return this.end();
    if (this.now - this.goAt > 1200) this.end();
  }
  bots() {
    const lv = LEVELS[this.level], lead = Math.max(...this.cars.filter(c => !c.bot && !c.fin).map(c => c.prog), -1e9);
    for (const c of this.cars) {
      if (!c.bot) continue;
      if (c.dead) { c.b.vx *= 0.97; c.b.vz *= 0.97; continue; }
      const a = c.ai, trk = this.trk;
      if ((a.latT -= TICK) < 0) {
        a.latT = rnd(0.8, 2); a.lat = rnd(-5, 5);
        if (c.slots.length < 3) { const it = this.items.find(i => !i.at && (i.s - c.s + trk.len) % trk.len < 110 && Math.abs(i.lat - c.b.loc.lat) < 8); if (it) { a.lat = it.lat; a.latT = 1.6; } }
        for (const o of this.ices) { const d = (o.s - c.s + trk.len) % trk.len; if (d < 80 && Math.abs(o.lat - a.lat) < 5) a.lat = o.lat + (o.lat > 0 ? -6 : 6); }
      }
      a.drift = !!c.mark;
      let power = lv.power;
      if (this.mode !== 'battle' && lead > -1e8) { const gap = c.prog - lead; power *= gap > 0 ? Math.max(0.88, 1 - gap / 1800) : Math.min(1.07, 1 - gap / 3500); }
      const inp = drive(c.b, trk, c.spec, a);
      inp.draft = slipstream(c.b, this.cars.filter(o => o !== c && !o.dead).map(o => o.b));
      stepCar(c.b, inp, TICK, trk, c.spec, power);
      c.steer = c.b.steer; c.flags = (c.b.drift ? 1 : 0) | (c.b.boostT > 0 ? 2 : 0) | (inp.brk > 0 ? 4 : 0) | (c.b.spinT > 0 ? 8 : 0);
      let force=c.b.wall;
      for (const o of this.cars) if (o !== c && !o.dead) force=Math.max(force,collide(c.b, o.b, c.spec.mass, o.spec.mass));
      this.impact(c,force);
      if (c.dead) continue;
      this.track(c);
      if (Math.hypot(c.b.vx, c.b.vz) < 4) { if ((a.stuck += TICK) > 2.5) { a.stuck = 0; this.respawn(c); } } else a.stuck = 0;
      if ((a.useT -= TICK) < 0) { a.useT = rnd(0.5, 1.6) / lv.aim * (this.mode === 'battle' ? 0.5 : 1); this.botUse(c); }
    }
  }
  botUse(c) {
    const gap = f => Math.min(...this.cars.filter(o => o !== c && !o.dead).map(o => f * wrapDelta(o.s - c.s, this.trk.len)).filter(d => d > 0), 1e9);
    const ahead = gap(1), behind = gap(-1), curv = Math.abs(at(this.trk, c.s + 40).curv);
    for (let i = 0; i < c.slots.length; i++) {
      const k = c.slots[i];
      if (k === 'dash' && curv < 0.006) return this.use(c, i);
      if (k === 'dome' && (c.mark || this.shots.some(s => s.by !== c.id && Math.abs(wrapDelta(c.s - s.s, this.trk.len)) < 60))) return this.use(c, i);
      if (k === 'repair' && c.hp < c.spec.hp * 0.55) return this.use(c, i);
      if (k === 'comet' && ahead > 8 && ahead < 110) return this.use(c, i);
      if (k === 'hook' && ahead > 15 && ahead < 130) return this.use(c, i);
      if (k === 'ice' && behind < 45) return this.use(c, i);
      if (k === 'storm') return this.use(c, i);
    }
    if (c.slots.length === 3 && Math.random() < 0.1) this.use(c, 0);
  }
  pickups() {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.at) { if (this.now > it.at) { it.at = 0; it.type = this.roll(); this.cast({ t: 'item', i, k: it.type }); } }
    }
    for (const c of this.cars) {
      const b = c.b, dx = b.x - c.px, dz = b.z - c.pz, L = dx * dx + dz * dz;
      if (!c.dead && !c.fin && c.slots.length < 3) for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i]; if (it.at || Math.abs(it.y - b.y) > 4) continue;
        const u = L ? Math.max(0, Math.min(1, ((it.x - c.px) * dx + (it.z - c.pz) * dz) / L)) : 0;
        if (Math.hypot(c.px + dx * u - it.x, c.pz + dz * u - it.z) < 2.6) {
          it.at = this.now + (this.mode === 'battle' ? 2 : 4); c.slots.push(it.type); this.sendSlots(c);
          this.cast({ t: 'item', i, k: 0, by: c.id }); break;
        }
      }
      c.px = b.x; c.pz = b.z;
    }
  }
  weapons() {
    const trk = this.trk;
    this.shots = this.shots.filter(s => {
      if (s.v > 0) {
        let best, bd = 75;
        for (const o of this.cars) { const d = wrapDelta(o.s - s.s, trk.len); if (o.id !== s.by && !o.dead && d > -2 && d < bd) { bd = d; best = o; } }
        const want = best ? best.b.loc.lat : s.lat * 0.98, m = 15 * TICK;
        s.lat += Math.max(-m, Math.min(m, want - s.lat));
      }
      const from = s.s; s.s = (s.s + s.v * TICK + trk.len) % trk.len;
      for (const c of this.cars) {
        if (c.id === s.by || c.dead) continue;
        const d = wrapDelta(c.s - from, trk.len), mv = s.v * TICK;
        if (d > Math.min(0, mv) - 2.4 && d < Math.max(0, mv) + 2.4 && Math.abs(c.b.loc.lat - s.lat) < 2) {
          const by = this.cars.find(o => o.id === s.by), p = at(trk, s.s, s.lat);
          this.cast({ t: 'boom', x: r2(p.x), y: r2(p.y + 1), z: r2(p.z) });
          if (!this.blocked(c, 'comet', by)) { this.effect(c, 'spin'); this.hurt(c, 32, by, 'comet'); }
          return false;
        }
      }
      return this.now < s.end;
    });
    this.ices = this.ices.filter(o => {
      if (this.now > o.arm) for (const c of this.cars) {
        if (c.dead || Math.abs(c.b.loc.lat - o.lat) > 3.6 || Math.abs(wrapDelta(c.s - o.s, trk.len)) > 3.2 || c.b.y - c.b.loc.gy > 1) continue;
        const by = this.cars.find(k => k.id === o.by);
        if (!this.blocked(c, 'ice', by)) { this.effect(c, 'ice'); this.hurt(c, 10, by, 'ice'); }
        this.cast({ t: 'unice', id: o.id }); return false;
      }
      if (this.now > o.end) { this.cast({ t: 'unice', id: o.id }); return false; }
      return true;
    });
    for (const c of this.cars) if (c.mark) {
      const m = c.mark;
      if (c.flags & 1) m.dodge += TICK;
      if (m.dodge > 0.7) { c.mark = null; this.cast({ t: 'dodge', id: c.id }); }
      else if (this.now > m.at) { c.mark = null; if (!this.blocked(c, 'storm', m.by)) { this.effect(c, 'zap'); this.hurt(c, 25, m.by, 'storm'); this.cast({ t: 'bolt', id: c.id }); } }
    }
  }
  snap() {
    if (++this.snapN % 2) return;
    const rank = this.ranking(), n = this.now;
    this.cast({
      t: 'snap', T: r2(n - this.goAt),
      c: rank.map(c => { const b = c.b; return [c.id, r2(b.x), r2(b.y), r2(b.z), r2(b.yaw), r2(b.vx), r2(b.vz),
        c.flags | (c.dead ? 16 : 0) | (c.dome > n ? 32 : 0) | (c.safe > n ? 64 : 0) | (c.mark ? 128 : 0) | (c.fin ? 256 : 0),
        Math.ceil(c.hp / c.spec.hp * 100), r2(c.prog), this.mode === 'battle' ? Math.round(c.score) : Math.min(this.laps, Math.max(1, c.lap)), c.bot ? 0 : Math.round(Math.min(0.2, n - c.seen) * 1000), r2(c.steer || 0)]; }),
      p: this.shots.map(s => { const p = at(this.trk, s.s, s.lat); return [s.id, r2(p.x), r2(p.y + 1), r2(p.z), r2(p.tx * s.v), r2(p.tz * s.v)]; }),
    }, true);
  }
}
