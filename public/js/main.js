import * as THREE from 'three';
import { drawMirror } from './mirror.js';
import { workshop, tuneFor, report } from './workshop.js';
import { tuned, stages } from '/shared/series.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TRACKS, getTrack, at, locate, wrapDelta } from '/shared/track.js';
import { CARS, newCar, place, stepCar, collide, applyEffect, angDiff, gripOn, slipstream, SURFACES } from '/shared/physics.js';
import { drive, lapTime } from '/shared/ai.js'; import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { World } from './world.js'; import { Rays } from './volume.js'; import { grade, setLook } from './grade.js'; import { CarMesh, loadCars } from './cars.js'; import { Fx } from './fx.js';
import { ITEMS, icon } from './items.js'; import * as snd from './audio.js'; import * as input from './input.js';

const $ = s => document.querySelector(s), body = document.body, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const AUTO = new URLSearchParams(location.search).has('auto'); // автопилот для проверки
const screen = s => { body.dataset.screen = s; }; const fmt = t => `${t / 60 | 0}:${(t % 60).toFixed(2).padStart(5, '0')}`;
if (input.isTouch) body.classList.add('touch');

// ---------- графика ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const camera = new THREE.PerspectiveCamera(68, 1, .2, 2600);
const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), .04).texture;
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const rp = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .32, .45, 1.1);
const rays = new Rays(); composer.addPass(rp); composer.addPass(rays); composer.addPass(bloom);
// скоростное размытие к краям и лучи солнца; цвет правит последний проход, grade.js
const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, k: { value: 0 }, tRay: { value: null }, ray: { value: 0 }, sunC: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse, tRay; uniform float k, ray; uniform vec3 sunC; varying vec2 u; void main(){ vec2 d=u-vec2(.5,.47); float e=smoothstep(.16,.75,length(d)); vec3 c=vec3(0.); for(int i=0;i<7;i++) c+=texture2D(tDiffuse,u-d*e*k*float(i)/7.).rgb; c/=7.;
    if(ray>.01){ vec2 q=1.5/vec2(textureSize(tRay,0)); c+=(texture2D(tRay,u+q).rgb+texture2D(tRay,u-q).rgb+texture2D(tRay,u+vec2(q.x,-q.y)).rgb+texture2D(tRay,u+vec2(-q.x,q.y)).rgb)*.25*sunC*ray; } gl_FragColor=vec4(c,1.); }` });
lens.uniforms.tRay.value = rays.rt.texture; composer.addPass(lens); composer.addPass(new OutputPass()); composer.addPass(grade);
let R = null; // текущий заезд
// high: всё; mid: без зеркальной дороги и солнечных лучей; low: для слабых машин
let quality = localStorage.rzQ || (input.isTouch ? 'low' : 'high'); const hq = () => quality !== 'low';
function resize() { const w = innerWidth, h = innerHeight, pr = hq() ? Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1.25) : Math.min(devicePixelRatio, 1) * .85; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); bloom.enabled = lens.enabled = hq(); rays.enabled = quality === 'high'; renderer.shadowMap.enabled = hq(); R?.world.mirror?.size(w * pr, h * pr); }
renderer.shadowMap.type = THREE.PCFShadowMap; addEventListener('resize', resize); resize();

// гараж за лобби
const garage = new THREE.Scene(); garage.background = new THREE.Color('#0b0e1a'); garage.fog = new THREE.Fog('#0b0e1a', 12, 34); garage.environment = env; garage.environmentIntensity = .55;
{ garage.add(new THREE.HemisphereLight(0x8fb0ff, 0x101428, .7)); const l = new THREE.DirectionalLight(0xfff0d0, 1.5); l.position.set(4, 7, 5); garage.add(l);
  const f = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: '#10142a', roughness: .6, metalness: .3 })); f.rotation.x = -Math.PI / 2; garage.add(f);
  const r = new THREE.Mesh(new THREE.RingGeometry(3.5, 3.58, 80), new THREE.MeshBasicMaterial({ color: new THREE.Color(.86, 1.04, .2) })); r.rotation.x = -Math.PI / 2; r.position.y = .02; garage.add(r);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.1, 7, .1), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? '#19d3ff' : '#e8ff3a').multiplyScalar(1.4) })); const a = Math.PI + (i - 3) * .2; b.position.set(Math.sin(a) * 13, 3.5, Math.cos(a) * 13); garage.add(b); } }
let gCar, gKey = '', studioYaw=.65, drag=null;
$('#inspect').onclick=()=>{
  $('#modelName').textContent=CARS[prof.car].name+' · '+CARS[prof.car].kind;
  studioYaw=.65;
  screen('studio');
};
$('#studioPrev').onclick=()=>swap(-1);
$('#studioNext').onclick=()=>swap(1);
$('#frontView').onclick=()=>studioYaw=0;
$('#rearView').onclick=()=>studioYaw=Math.PI;
$('#sideView').onclick=()=>studioYaw=Math.PI/2;
$('#leaveStudio').onclick=()=>screen('lobby');
const turntable=$('#turntable');
turntable.onpointerdown=e=>{ turntable.setPointerCapture(e.pointerId); drag=[e.clientX,studioYaw]; };
turntable.onpointermove=e=>{ if(drag) studioYaw=drag[1]+(e.clientX-drag[0])*.012; };
turntable.onlostpointercapture=()=>drag=null;
function garageCar(kind, color) { const t=tuneFor(kind), k = kind + color + JSON.stringify(t); if (k === gKey) return; gKey = k; gCar?.dispose(); gCar = new CarMesh(kind, color, null, t); garage.add(gCar.root);
  $('#modelName').textContent=CARS[kind].name+' · '+CARS[kind].kind; }
await loadCars(Object.keys(CARS), v => $('#load').style.width = v * 100 + '%'); body.classList.add('ready'); garageCar(CARS[localStorage.rzCar] ? localStorage.rzCar : 'vector', localStorage.rzColor || '#ff3d6e');

// ---------- сеть ----------
let ws, me = 0, lobby = null, urls = [], retry = 0, rtt = 20, prof = { name: localStorage.rzName || '', car: localStorage.rzCar || 'vector', color: localStorage.rzColor || '' };
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`); const w = ws; let full = false;
  ws.onopen = () => { retry = 0; $('#lost').classList.remove('on'); send({ t: 'join', ...prof, tune:tuneFor(prof.car) }); };
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'full') { full = true; $('#joinErr').textContent = 'Все десять мест заняты. Попробуйте позже.'; screen('join'); } else on[m.t]?.(m); };
  ws.onclose = () => { if (w !== ws || full) return; endRace(); if (me) $('#lost').classList.add('on'); else $('#joinErr').textContent = 'Сервер не отвечает, пробуем ещё раз…'; setTimeout(connect, Math.min(4000, 700 * ++retry)); };
}
setInterval(() => send({ t: 'ping', c: performance.now() }), 1500);

// ---------- заезд ----------
const recordKey = (cfg, car) => ['rzLap', cfg.track, +cfg.rev, cfg.mode, car].join('.');
function recordLap(time) {
  if (AUTO || !R.me || !(time > 0)) return;
  const key = recordKey(R.m, R.me.car);
  if (+localStorage[key] <= time) return;
  localStorage[key] = time;
  feed('Личный рекорд круга • ' + fmt(time));
}
function endRace() { if (!R) return; for (const c of R.cars.values()) c.mesh.dispose(); R.world.dispose(); R = null; snd.engine(0, 0, false); snd.setIntense(false); $('#warn').textContent = ''; }
function startRace(m) {
  $('#garagePanel').close();
  $('#pace').textContent='';
  endRace(); const trk = getTrack(m.track, m.rev), world = new World(trk, env, hq(), quality === 'high'), fx = new Fx(world.scene); fx.light = world.T.light || .55;
  R = { m, trk, world, fx, peak:0, skid:0, flight:0, cars: new Map(), shots: new Map(), ices: new Map(), slots: [], sel: 0, state: 'wait', T: 0, order: [], acc: 0, me: null, view: 0, shake: 0, camYaw: null, rev: 0, laps: m.laps, sentAt: 0, best: 0, wrong: 0, warnAt: 0 };
  world.mirror?.size(renderer.domElement.width, renderer.domElement.height); world.capture(renderer, pm); if (hq()) { const hl = R.lamp = new THREE.SpotLight(0xdfe8ff, 0, 75, .44, .9, 1); world.scene.add(hl, hl.target); }
  world.items.forEach((_, i) => world.setItem(i, m.items[i])); m.ices.forEach(addIce);
  for (const c of m.cars) { const own = c.id === me, o = { ...c, mesh: new CarMesh(c.car, c.color, own ? null : c.name, c.tune), x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: 0, vz: 0, steer: 0, flags: 0, hp: 100, hint: -1, loc: {}, own }; world.scene.add(o.mesh.root); R.cars.set(c.id, o); if (own) R.me = o; }
  if (R.me) { const c = R.car = newCar(); place(c, R.me.x, R.me.y, R.me.z, R.me.yaw); locate(trk, c.x, c.y, c.z, -1, c.loc); c.hint = c.loc.i; R.spec = tuned(CARS[R.me.car],R.me.tune); R.prev = { ...c }; }
  R.order = m.cars.map(c => c.id); drawMapBase(); renderSlots(); $('#board').replaceChildren(); $('#feed').replaceChildren(); $('#lap').textContent = ''; $('#timer').textContent = ''; $('#pos').style.visibility = $('#speed').style.visibility = R.me ? '' : 'hidden';
  $('#slots').style.visibility = R.me && m.mode !== 'clean' ? '' : 'hidden';
  if (m.spectate) feed('Заезд уже идёт. Вы зритель, на старт выйдете в следующем.'); $('#help').classList.remove('on'); screen('race'); snd.setIntense(true);
  camera.position.set(R.order.length ? m.cars[0].x : 0, 12, 0); R.camYaw = null;
  // первая отрисовка собирает шейдеры и грузит текстуры: делаем её до отсчёта, чтобы старт не дёргался
  const hidden = []; world.scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; hidden.push(o); o.userData.fc = 1; } });
  const warm = new THREE.Mesh(new THREE.SphereGeometry(.1), new THREE.MeshPhysicalMaterial({ transparent: true, polygonOffset: true })); world.scene.add(warm);
  setLook(trk.def.theme, bloom); rp.scene = world.scene; composer.render(.016); warm.removeFromParent(); hidden.forEach(o => { if (o.userData.fc) { o.frustumCulled = true; delete o.userData.fc; } else o.visible = false; });
  requestAnimationFrame(() => send({ t: 'loaded' }));
}
function addIce([id, x, y, z]) { const g = new THREE.Mesh(new THREE.CircleGeometry(3.7, 9), new THREE.MeshPhysicalMaterial({ color: '#bfefff', emissive: '#2a9fd0', emissiveIntensity: .6, roughness: .08, metalness: .2, transparent: true, opacity: .82, polygonOffset: true, polygonOffsetFactor: -4 })); g.rotation.x = -Math.PI / 2; g.position.set(x, y + .08, z); R.world.scene.add(g); R.ices.set(id, g); }
const nm = id => R?.cars.get(id)?.name || '—', near = o => o && R ? Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < 130 : false;
const VERB = { comet: 'кометой', hook: 'гарпуном', ice: 'на наледи', storm: 'грозой' };

const on = {
  welcome(m) { me = m.id; urls = m.urls; const u = urls.find(u => u.includes(location.hostname)) || urls[0]; $('#copy').textContent = (u || location.origin).replace('http://', ''); $('#copy').dataset.u = u || location.origin; screen('lobby'); },
  pong(m) { rtt = rtt * .7 + (performance.now() - m.c) * .3; },
  lobby(m) { lobby = m; const p = m.players.find(p => p.id === me); if (p) { prof.color = p.color; prof.car = p.car; garageCar(p.car, p.color); } if (m.state === 'lobby') { endRace(); if(body.dataset.screen!=='studio') screen('lobby'); } renderLobby(); },
  chat(m) { const d = el('div'), b = el('b', '', m.name + ' '); b.style.color = m.color; d.append(b, m.text); const c = $('#chat'); c.append(d); while (c.childElementCount > 60) c.firstChild.remove(); c.scrollTop = 1e6; },
  race: startRace,
  count(m) { if (!R) return; const r = R; r.state = 'count'; for (let i = 3; i > 0; i--) setTimeout(() => { if (R === r) { big(i, .9); snd.play('beep'); } }, (m.d - i) * 1000); setTimeout(() => { if (R === r && r.state === 'count') go(); }, m.d * 1000); },
  snap(m) {
    if (!R) return; const now = performance.now(); if (m.T >= 0 && R.state !== 'go') { if (R.state !== 'go') go(); } R.T = m.T; R.tAt = now; R.order = m.c.map(c => c[0]);
    for (const [id, x, y, z, yaw, vx, vz, f, hp, prog, lap, age, st] of m.c) { const c = R.cars.get(id); if (!c) continue; c.hp = hp; c.prog = prog; c.lap = lap; c.sf = f;
      if (!c.own) { const jump = Math.hypot(x - c.x, z - c.z) > 25; c.net = { x, y, z, yaw, vx, vz, at: now - age - rtt / 2 }; c.flags = f; c.steer = st; if (jump) { Object.assign(c, { x, y, z, yaw }); c.hint = -1; } c.vx = vx; c.vz = vz; } }
    const seen = new Set(); for (const [id, x, y, z, vx, vz] of m.p) { seen.add(id); let s = R.shots.get(id); if (!s) { const mesh = new THREE.Mesh(new THREE.SphereGeometry(.55, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, .5) })); R.world.scene.add(mesh); s = { mesh }; R.shots.set(id, s); mesh.position.set(x, y, z); } Object.assign(s, { x, y, z, vx, vz, at: now }); }
    for (const [id, s] of R.shots) if (!seen.has(id)) { s.mesh.removeFromParent(); R.shots.delete(id); }
  },
  item(m) { R?.world.setItem(m.i, m.k); if (m.by === me) snd.play('pick'); },
  slots(m) { if (!R) return; R.slots = m.s; R.sel = Math.min(R.sel, Math.max(0, m.s.length - 1)); renderSlots(); },
  use(m) { const c = R?.cars.get(m.id); if (near(c)) snd.play(m.kind); if (c && m.kind === 'repair') R.fx.burst(c.x, c.y + 1, c.z, 24, 5, [.6, 2.4, .5], .6, .8, { grav: -4 }); },
  fx(m) { if (R?.car) { applyEffect(R.car, m.kind, R.spec); if (m.kind !== 'boost' && m.kind !== 'pull') R.shake = Math.max(R.shake, .7); } },
  tie(m) { if (!R) return; const r = R; R.fx.tie(() => [r.cars.get(m.a)?.mesh.root.position, r.cars.get(m.b)?.mesh.root.position], m.d); if (m.b === me) feed(`${nm(m.a)} зацепил вас гарпуном`); },
  ice(m) { if (R) addIce(m.i); }, unice(m) { const g = R?.ices.get(m.id); if (g) { R.fx.burst(g.position.x, .5 + g.position.y, g.position.z, 24, 9, [1, 2, 2.5], .4, .6); g.removeFromParent(); R.ices.delete(m.id); } },
  storm(m) { if (m.ids.includes(me)) { big('Уйди в занос!', 1.6); snd.play('storm'); } },
  dodge(m) { if (m.id === me) { feed('Метка сброшена'); snd.play('block'); } }, bolt(m) { const c = R?.cars.get(m.id); if (c) { R.fx.bolt(c.x, c.y, c.z); if (near(c)) snd.play('bolt'); } },
  block(m) { const c = R?.cars.get(m.id); if (!c) return; R.fx.ring(c.x, c.y, c.z, '#19d3ff', 7); if (near(c)) snd.play('block'); if (m.id === me) feed('Купол погасил удар'); if (m.by === me) feed(`${c.name} закрылся куполом`); },
  boom(m) { if (!R) return; R.fx.burst(m.x, m.y, m.z, 45, 17, [3, 1.1, .3], .6, .7); R.fx.ring(m.x, m.y - 1, m.z, '#ff6a2a', 9); if (near(m)) snd.play('hit'); },
  hit(m) { if (!R) return; if (m.id === me) { flash(m.kind==='impact'?.3:.9); if(m.kind==='impact') feed('Удар • −'+m.dmg+' прочности'); if (m.by && m.by !== me) feed(`${nm(m.by)} задел вас ${VERB[m.kind] || ''}`); } else if (m.by === me) feed(`Попадание: ${nm(m.id)}, −${m.dmg}`); },
  wreck(m) { const c = R?.cars.get(m.id); if (!c) return; R.fx.explode(c.x, c.y + .8, c.z); if (near(c)) snd.play('boom'); if (m.id === me) { R.dead = true; big('Разбит', 1.6); } else if (m.by === me) big('Разгром!', 1.1); if (m.by) feed(m.by === m.id ? `${nm(m.id)} подорвался сам` : `${nm(m.by)} разбил: ${nm(m.id)}`); },
  spawn(m) { const c = R?.cars.get(m.id); if (!c) return; if (m.id === me) { place(R.car, m.x, m.y, m.z, m.yaw); locate(R.trk, m.x, m.y, m.z, -1, R.car.loc); R.car.hint = R.car.loc.i; R.car.vx = Math.sin(m.yaw) * 22; R.car.vz = Math.cos(m.yaw) * 22; R.prev = { ...R.car }; R.rev = m.r; R.dead = false; R.camYaw = m.yaw; } else { Object.assign(c, { x: m.x, y: m.y, z: m.z, yaw: m.yaw, hint: -1 }); c.net = null; } },
  lap(m) { if (m.id !== me || !R) return; snd.play('lap'); recordLap(m.time); const b = !R.best || m.time < R.best; if (b) R.best = m.time; big(m.lap === R.laps ? 'Последний круг' : `Круг ${m.lap}`, 1.2); feed(`Круг за ${fmt(m.time)}${b ? ', ваш лучший' : ''}`); },
  fin(m) { if (!R) return; if (m.id === me) { R.done = true; recordLap(m.best); big(m.place === 1 ? 'Победа!' : `${m.place}-е место`, 2.6); snd.play('win'); } else feed(`${nm(m.id)} финиширует, место ${m.place}`); },
  gone(m) { const c = R?.cars.get(m.id); if (c) { feed(`${c.name} вышел из заезда`); c.mesh.dispose(); R.cars.delete(m.id); R.order = R.order.filter(i => i !== m.id); } },
  results(m) { if (R) R.state = 'over'; snd.engine(0, 0, false); snd.setIntense(false); report(R,m.rows,me,AUTO,send); renderResults(m); screen('results'); },
};
function go() { R.state = 'go';
  const stage=stages[R.m.stage];
  if(stage) feed('Этап '+(stage.id+1)+' • '+stage.name+' • '+(stage.goal===1?'Победи':'Финишируй в топ-'+stage.goal)); big('Вперёд!', .9); snd.play('go'); }

// ---------- лобби ----------
function trackSvg(id) { const t = getTrack(id); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, -t.px[i]); x1 = Math.max(x1, -t.px[i]); z0 = Math.min(z0, -t.pz[i]); z1 = Math.max(z1, -t.pz[i]); } let d = ''; for (let i = 0; i < t.n; i += 8) d += `${i ? 'L' : 'M'}${-t.px[i] | 0} ${-t.pz[i] | 0}`; const p = 30; return `<svg viewBox="${x0 - p} ${z0 - p} ${x1 - x0 + 2 * p} ${z1 - z0 + 2 * p}"><path d="${d}Z" fill="none" stroke="currentColor" stroke-width="26" stroke-linejoin="round"/></svg>`; }
for (const id in TRACKS) { const b = el('button'); b.dataset.id = id; b.innerHTML = trackSvg(id); const s = el('span'); s.append(el('b', '', TRACKS[id].name)); b.title = TRACKS[id].note; const mx = el('div', 'mix'); getTrack(id).mix.forEach((v, k) => { if (v > .01) { const q = el('i', 'm' + k); q.style.flex = v; q.title = `${SURFACES[k].name} ${Math.round(v * 100)}%`; mx.append(q); } }); s.append(mx); b.append(s); b.onclick = () => cfg({ track: id }); $('#tracks').append(b); }
const cfg = c => send({ t: 'cfg', cfg: c });
document.querySelectorAll('.seg').forEach(s => s.onclick = e => { const v = e.target.dataset.v; if (v) cfg({ [s.dataset.cfg]: s.dataset.cfg === 'rev' ? v === 'true' : v }); });
document.querySelectorAll('.num').forEach(s => s.onclick = e => { const d = +e.target.dataset.d; if (d) cfg({ [s.dataset.cfg]: lobby.cfg[s.dataset.cfg] + d }); });
function renderLobby() {
  const L = lobby, host = L.host === me, mine = L.players.find(p => p.id === me); if (!mine) return;
  $('#count').textContent = `${L.players.length} из ${L.max}`; $('#players').replaceChildren(...L.players.map(p => { const li = el('li'), i = el('i'); i.style.background = p.color; li.append(i, el('b', '', p.name + (p.id === me ? ' (вы)' : '')), el('span', p.ready || p.id === L.host ? 'ok' : '', p.id === L.host ? 'хозяин' : p.ready ? 'готов' : `${CARS[p.car].name}`)); return li; }));
  workshop(mine,send,host && L.players.length===1);
  const c = tuned(CARS[mine.car],tuneFor(mine.car)); $('#carName').textContent = c.name; $('#carNote').textContent = c.note;
  $('#carKind').textContent = c.kind; $('#perk').textContent = c.perk.text;
  const trk = getTrack(L.cfg.track, L.cfg.rev), n01 = (v, a, b) => .12 + .88 * (v - a) / (b - a);
  $('#stats').replaceChildren(...[['Скорость', n01(c.vmax, 64, 71.5), Math.round(c.vmax * 3.6)], ['Разгон', n01(c.acc, 25, 32), ''], ['Повороты', n01(c.lat, 42, 52), ''], ['Прочность', n01(c.hp, 70, 145), c.hp], ['Масса', n01(c.mass, .7, 1.8), ''], ['Занос', n01(c.slide, .8, 1.25), ''],
    ...[0, 1, 2, 3].map(k => [['Сухо', 'Мокро', 'Грунт', 'Снег'][k], n01(c.on[k], .6, 1), `${Math.round(c.on[k] * 100)}%`, k])]
    .map(([n, v, t, k]) => { const d = el('div', k === undefined ? '' : 'sf sf' + k + (trk.mix[k] < .05 ? ' off' : '')), b = el('div', 'br'), i = el('i'); i.style.width = Math.min(1, v) * 100 + '%'; b.append(i); const h = el('div', 'hd', n); h.append(el('span', '', t)); d.append(h, b); return d; }));
  const rank = Object.keys(CARS).map(k => [k, lapTime(trk, k+tuneFor(k).kit, tuned(CARS[k],tuneFor(k)))]).sort((a, b) => a[1] - b[1]), pos = rank.findIndex(q => q[0] === mine.car), gap = rank[pos][1] / rank[0][1] - 1;
  $('#fit').replaceChildren(el('b', gap < .018 ? 'good' : gap > .05 ? 'bad' : '', pos === 0 ? 'Лучшая машина для этой карты' : gap < .018 ? 'Отлично подходит этой карте' : gap <= .05 ? 'Подходит этой карте' : 'Тяжело придётся на этой карте'), el('span', '', `Круг около ${rank[pos][1].toFixed(1)} с` + (pos ? `, у «${CARS[rank[0][0]].name}» ${rank[0][1].toFixed(1)} с` : '')));
  $('#dots').replaceChildren(...rank.map(([k, t], i) => { const b = el('button', k === mine.car ? 'on' : ''); b.append(el('b', '', CARS[k].name), el('span', '', t.toFixed(1) + ' с')); b.onclick = () => { localStorage.rzCar = k; send({ t: 'profile', car: k, tune:tuneFor(k) }); }; return b; }));
  $('#colors').replaceChildren(...L.colors.map((k, i) => { const b = el('button', k === mine.color ? 'on' : ''); b.style.background = k; b.setAttribute('aria-label', 'Цвет ' + (i + 1)); b.disabled = L.players.some(p => p.id !== me && p.color === k); b.onclick = () => { localStorage.rzColor = k; send({ t: 'profile', color: k }); }; return b; }));
  $('#trackNote').textContent = TRACKS[L.cfg.track].note + '. Покрытие: ' + getTrack(L.cfg.track).mix.map((v, k) => v > .01 ? `${SURFACES[k].name.toLowerCase()} ${Math.round(v * 100)}%` : '').filter(Boolean).join(', ');
  const bestLap = +localStorage[recordKey(L.cfg, mine.car)];
  if (bestLap > 0) $('#trackNote').append(el('strong', 'record', 'Рекорд на этой машине • ' + fmt(bestLap)));
  $('#hostNote').textContent = host ? 'настраиваете вы' : 'настраивает хозяин';
  document.querySelectorAll('#tracks button').forEach(b => { b.classList.toggle('on', b.dataset.id === L.cfg.track); b.disabled = !host; });
  document.querySelectorAll('.seg').forEach(s => s.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === String(L.cfg[s.dataset.cfg])); b.disabled = !host; }));
  document.querySelectorAll('.num').forEach(s => { s.querySelector('b').textContent = L.cfg[s.dataset.cfg]; s.querySelectorAll('button').forEach(b => b.disabled = !host); });
  $('#lapsOpt').style.display = L.cfg.mode !== 'battle' ? '' : 'none'; $('#modeNote').textContent = L.cfg.mode === 'clean' ? 'Гонка без бонусов. Ускоряйтесь в заносе и на полосах.' : L.cfg.mode === 'race' ? 'Побеждает тот, кто первым пройдёт все круги.' : 'Три минуты. Очки дают за урон и разбитые машины.';
  $('#start').style.display = host ? '' : 'none'; $('#ready').style.display = host ? 'none' : ''; $('#ready').classList.toggle('on', mine.ready); $('#ready').textContent = mine.ready ? 'Готов. Ждём старта' : 'Готов';
  if(!host || L.players.length>1) $('#again').hidden=true;
  $('#toLobby').style.display = host ? '' : 'none'; $('#resWait').textContent = host ? '' : 'Скоро вернёмся в лобби';
}
function swap(d) { const k = Object.keys(CARS), i = k.indexOf(prof.car); const n = k[(i + d + k.length) % k.length]; localStorage.rzCar = n; send({ t: 'profile', car: n, tune:tuneFor(n) }); }
$('#prevCar').onclick = () => swap(-1); $('#nextCar').onclick = () => swap(1); $('#ready').onclick = () => send({ t: 'ready', v: !lobby.players.find(p => p.id === me).ready }); $('#start').onclick = () => send({ t: 'start' }); $('#toLobby').onclick = () => send({ t: 'tolobby' });
$('#copy').onclick = async e => { const b = e.currentTarget, u = b.dataset.u; let ok = false; try { await navigator.clipboard.writeText(u); ok = true; } catch { const t = el('textarea'); t.value = u; body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); } const o = u.replace('http://', ''); b.textContent = ok ? 'Скопировано' : o; setTimeout(() => b.textContent = o, 1200); };
$('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatIn').value; if (v.trim()) send({ t: 'chat', text: v }); $('#chatIn').value = ''; };
$('#name').value = prof.name; $('#joinForm').onsubmit = e => { e.preventDefault(); snd.initAudio(); prof.name = $('#name').value.trim() || 'Гонщик'; localStorage.rzName = prof.name; $('#joinErr').textContent = ''; connect(); };
function assist(id,key,label,cls) {
  const button=$(id);
  function refresh() {
    body.classList.toggle(cls,localStorage[key]==='off');
    button.textContent=label+' · '+(localStorage[key]==='off'?'выкл':'вкл');
  }
  button.onclick=()=>{localStorage[key]=localStorage[key]==='off'?'on':'off'; refresh();};
  refresh();
}
assist('#mirrorBtn','rzMirror','Зеркало','noMirror');
assist('#guideBtn','rzGuide','Повороты','noGuide');
addEventListener('keydown',e=>{
  if (!e.repeat && R && e.code==='KeyB') $('#mirrorBtn').click();
  if (!e.repeat && R && e.code==='KeyG') $('#guideBtn').click();
});
function toggles() { const a = snd.audioState(); $('#music').textContent = 'Музыка: ' + (a.music ? 'вкл' : 'выкл'); $('#sound').textContent = 'Звук: ' + (a.sound ? 'вкл' : 'выкл'); $('#quality').textContent = 'Графика: ' + { high: 'максимум', mid: 'средняя', low: 'лёгкая' }[quality]; } toggles();
const tg = k => () => { snd.toggle(k); toggles(); }; $('#music').onclick = tg('music'); $('#sound').onclick = tg('sound'); $('#quality').onclick = () => { quality = { high: 'mid', mid: 'low', low: 'high' }[quality]; localStorage.rzQ = quality; resize(); toggles(); };
$('#keysList').replaceChildren(...[['W A S D / стрелки', 'газ, тормоз, руль'], ['Пробел', 'занос, даёт ускорение'], ['E или Ctrl', 'применить бонус'], ['Q', 'сменить бонус'], ['1 2 3', 'бонус по номеру'], ['C', 'смотреть и стрелять назад'], ['R', 'вернуть на трассу'], ['V', 'сменить камеру'], ['B / G','зеркало / подсказки поворотов'], ['M / N', 'музыка / звук'], ['Esc', 'это окно']].flatMap(([a, b]) => [el('dt', '', a), el('dd', '', b)]));
$('#itemsList').innerHTML = Object.keys(ITEMS).map(k => `<li><span style="color:${ITEMS[k].color}">${icon(k)}</span><div>${ITEMS[k].name}<small>${ITEMS[k].note}</small></div></li>`).join('');
const help = v => { $('#help').classList.toggle('on', v); const h = lobby?.host === me; $('#quit').style.display = R ? '' : 'none'; $('#quit').textContent = h ? 'Завершить заезд для всех' : 'Выйти из игры'; }; $('#helpBtn').onclick = () => help(true); $('#closeHelp').onclick = () => help(false); $('#quit').onclick = () => { if (lobby?.host === me) { send({ t: 'tolobby' }); help(false); } else location.reload(); };

// ---------- HUD ----------
function big(t, d) { const b = $('#big'); b.textContent = t; b.style.setProperty('--d', d + 's'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
function feed(t) { const d = el('div', '', t), f = $('#feed'); f.append(d); while (f.childElementCount > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 3400); }
function flash(v) { $('#flash').animate([{ opacity: v }, { opacity: 0 }], 450); }
function renderSlots() { document.querySelectorAll('#slots .s').forEach((s, i) => { const k = R.slots[i]; s.innerHTML = k ? icon(k) : ''; s.style.color = k ? ITEMS[k].color : ''; s.classList.toggle('on', !!k && i === R.sel); }); const k = R.slots[R.sel]; $('#slotNote').textContent = k ? ITEMS[k].name : ''; }
let mapT, mapBase; const mc = $('#map').getContext('2d');
function drawMapBase() { const t = R.trk; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.px[i]); x1 = Math.max(x1, t.px[i]); z0 = Math.min(z0, t.pz[i]); z1 = Math.max(z1, t.pz[i]); } const k = 200 / Math.max(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; mapT = (x, z) => [115 - (x - cx) * k, 115 - (z - cz) * k];
  mapBase = new Path2D(); for (let i = 0; i < t.n; i += 3) mapBase.lineTo(...mapT(t.px[i], t.pz[i])); mapBase.closePath(); }
function drawMap() { mc.clearRect(0, 0, 230, 230); mc.lineJoin = 'round'; mc.strokeStyle = 'rgba(11,14,26,.8)'; mc.lineWidth = 10; mc.stroke(mapBase); mc.strokeStyle = 'rgba(225,232,255,.85)'; mc.lineWidth = 4; mc.stroke(mapBase); for (const id of R.order.slice().reverse()) { const c = R.cars.get(id); if (!c || c.sf & 16) continue; const [x, y] = mapT(c.x, c.z); mc.beginPath(); mc.arc(x, y, c.own ? 7 : 5, 0, 7); mc.fillStyle = c.color; mc.fill(); mc.lineWidth = 2; mc.strokeStyle = c.own ? '#fff' : '#0b0e1a'; mc.stroke(); } }
let hudAt = 0;
function hud(now) {
  const v = R.car ? Math.hypot(R.car.vx, R.car.vz) : 0; if (R.car) $('#speed b').textContent = Math.round(v * 3.6); if (now - hudAt < 100) return; hudAt = now; drawMap();
  const T = R.state === 'go' ? Math.max(0, R.T + (now - R.tAt) / 1000) : 0, bt = R.m.mode === 'battle'; $('#timer').textContent = R.state === 'go' ? fmt(bt ? Math.max(0, R.m.limit - T) : T) : '';
  const lead = R.cars.get(R.order[0]); $('#board').replaceChildren(...R.order.map((id, i) => { const c = R.cars.get(id); if (!c) return ''; const li = el('li', (c.own ? 'me ' : '') + (c.sf & 16 ? 'dead' : '')); li.style.borderColor = c.color; li.append(`${i + 1}  ${c.name}`, el('span', '', bt ? c.lap || 0 : c.sf & 256 ? 'финиш' : i && lead?.prog ? `+${Math.max(0, Math.round(lead.prog - c.prog))} м` : '')); return li; }));
  if (R.me) { $('#pos b').textContent = R.order.indexOf(me) + 1; $('#pos span').textContent = '/' + R.order.length; $('#lap').textContent = (stages[R.m.stage] ? 'Топ-'+stages[R.m.stage].goal+' · ' : '') + (bt ? `Очки: ${R.me.lap || 0}` : `Круг ${R.me.lap || 1} из ${R.laps}`); $('.bar i').style.width = R.me.hp + '%'; $('.bar').classList.toggle('low', R.me.hp < 35); $('#speed em').textContent = `прочность ${Math.round(R.spec.hp * R.me.hp / 100)}`; { const q = R.car.surf, g = Math.round((R.car.grip || R.spec.on[q]) * 100); $('#surf').textContent = `${SURFACES[q].name}, хват ${g}%`; $('#surf').className = g > 92 ? 'good' : g < 80 ? 'bad' : ''; $('#draft').textContent = R.draft > .35 ? 'Воздушный мешок' : ''; } }
  if (R.car) {
    const { drift, driftT, boostT } = R.car, meter = $('#charge');
    meter.hidden = !drift && !boostT;
    if (!meter.hidden) {
      meter.classList.toggle('ready', !drift || driftT > .5);
      meter.querySelector('strong').textContent = drift
        ? driftT > .5 ? 'Отпусти ручник • +' + (driftT * .62).toFixed(1) + ' с' : 'Занос'
        : 'Ускорение • ' + boostT.toFixed(1) + ' с';
      meter.querySelector('i').style.width = Math.min(100, 100 * (drift ? driftT * .62 / 1.4 : boostT / (1.9 * (R.spec.perk.dash || 1)))) + '%';
    }
  }
  for (const c of R.cars.values()) if (!c.own) c.mesh.drawTag(c.hp);
  let w = ''; if (R.car && R.state === 'go' && !R.done) { const c = R.car, dot = c.vx * c.loc.tx + c.vz * c.loc.tz; R.wrong = dot < -6 ? R.wrong + 1 : 0; if (R.wrong > 8) w = 'Вы едете не туда';
    for (const s of R.shots.values()) { const dx = c.x - s.x, dz = c.z - s.z, d = Math.hypot(dx, dz); if (d < 80 && d > 4 && dx * s.vx + dz * s.vz > 0 && Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dz > 0) { w = `Комета сзади: ${Math.round(d)} м`; if (now - R.warnAt > 260) { R.warnAt = now; snd.play('warn'); } } }
    if ((R.me.sf || 0) & 128) w = 'На вас метка грозы: держите занос'; } $('#warn').textContent = w;
  let cue='';
  if (!w && !R.done && !R.dead && R.state==='go' && R.car && v>18 && !body.classList.contains('noGuide')) {
    for(let d=15;d<=Math.min(140,v*2.6);d+=5) {
      const k=at(R.trk,R.car.loc.s+d).curv;
      if(Math.abs(k)<.0105) continue;
      const speed=Math.sqrt(gripOn(R.spec,R.trk.surf[Math.floor(((R.car.loc.s+d)%R.trk.len)/R.trk.step)])*.9/Math.abs(k));
      cue=(k>0?'↱ Направо':'↰ Налево')+' · '+d+' м'+(v>speed+3?' · тормози':'');
      break;
    }
  }
  $('#pace').textContent=cue;
}
function renderResults(m) { const win = m.rows[0], mi = m.rows.findIndex(r => r.id === me); $('#resTitle').textContent = mi === 0 ? 'Вы победили' : `Победитель: ${win?.name ?? '—'}`; const bt = m.mode === 'battle', t = $('#resTable'), h = el('tr'); for (const x of ['Место', 'Гонщик', 'Машина', ...(bt ? ['Счёт'] : ['Время', 'Лучший круг']), 'Разбил', 'Очки']) h.append(el('th', '', x));
  t.replaceChildren(h, ...m.rows.map((r, i) => { const tr = el('tr', r.id === me ? 'me' : ''), n = el('td'), c = el('i'); c.style.background = r.color; n.append(c, r.name); tr.append(el('td', '', i + 1), n, el('td', '', CARS[r.car].name)); if (bt) tr.append(el('td', '', r.score)); else tr.append(el('td', '', r.time ? fmt(r.time) : 'не доехал'), el('td', '', r.best ? fmt(r.best) : '—')); tr.append(el('td', '', r.wrecks), el('td', '', '+' + r.pts)); return tr; }));
  $('#overall').textContent = 'Общий зачёт вечера: ' + m.table.map(p => `${p.name} ${p.score}`).join(', '); }

// ---------- управление ----------
let back = false; input.on('racing', () => !!R); input.on('use', () => { if (R?.slots.length && !R.dead) send({ t: 'use', slot: R.sel, back }); }); input.on('next', () => { if (R?.slots.length) { R.sel = (R.sel + 1) % R.slots.length; renderSlots(); } }); input.on('slot', i => { if (R?.slots[i]) send({ t: 'use', slot: i, back }); });
input.on('reset', () => { if (R?.state === 'go' && !R.done) send({ t: 'reset' }); }); input.on('music', () => { snd.toggle('music'); toggles(); }); input.on('sound', () => { snd.toggle('sound'); toggles(); }); input.on('menu', () => body.dataset.screen==='studio' ? screen('lobby') : me && !$('#garagePanel').open && help(!$('#help').classList.contains('on'))); input.on('view', () => { if (R) R.view = (R.view + 1) % 3; }); input.bindTouch($('#touch'));

// ---------- кадр ----------
const DT = 1 / 120, GOLD = [2.6, 1.6, .4]; let last = performance.now(), camV = new THREE.Vector3(), lookV = new THREE.Vector3();
function dust(c, n) { for (let i = 0; i < n; i++) R.fx.smoke(c.x + (Math.random() - .5) * 2, c.y + .25, c.z + (Math.random() - .5) * 2, (Math.random() - .5) * 7 + c.vx * .2, 1 + Math.random() * 2, (Math.random() - .5) * 7 + c.vz * .2, 2, 1.4, .5, puff(R.trk, R.trk.surf[c.hint])); }
const puff = (t, k) => k === 3 ? [.93, .97, 1] : t.id === 'coast' ? [.86, .72, .5] : t.id === 'plant' ? [.55, .52, .46] : [.62, .4, .26];
function simulate(dt) {
  const c = R.car; R.acc += dt; const inp = R.done || AUTO ? drive(c, R.trk, R.spec, { skill: R.done ? .8 : .97 }) : { ...R.inp };
  if (AUTO && R.slots.length && Math.random() < .01) send({ t: 'use', slot: 0 });
  R.brk = inp.brk > 0; R.thr = inp.thr; inp.draft = R.draft = slipstream(c, [...R.cars.values()].filter(o => !o.own && !(o.flags & 16)));
  while (R.acc >= DT) { R.acc -= DT; Object.assign(R.prev, { x: c.x, y: c.y, z: c.z, yaw: c.yaw }); stepCar(c, inp, DT, R.trk, R.spec);
    let force=c.wall;
    if (!R.done) {
      R.peak=Math.max(R.peak,Math.hypot(c.vx,c.vz)*3.6);
      if(c.drift) R.skid+=DT;
      if(c.air) R.flight+=DT;
    }
    for (const o of R.cars.values()) if (!o.own && !(o.flags & 16)) { const h = collide(c, o, R.spec.mass, CARS[o.car].mass); force=Math.max(force,h); if (h > 3) { R.fx.burst((c.x + o.x) / 2, c.y + .7, (c.z + o.z) / 2, 10, 9, GOLD, .3, .4); R.shake = Math.max(R.shake, Math.min(.6, h * .03)); if (h > 6) snd.play('wall'); } }
    if(force>=16 && !R.done && R.T >= (R.bumpAt || 0)) {
      send({t:'impact',force,r:R.rev}); R.bumpAt=R.T+.75;
    }
    if (c.wall > 2) { const q = Math.sign(c.loc.lat), k = R.trk.half; R.fx.burst(c.x - c.loc.tz * q * 1.1, c.y + .5, c.z + c.loc.tx * q * 1.1, Math.min(14, 2 + c.wall | 0), 8, GOLD, .28, .4); R.me.mesh.sp.rv += q * Math.min(1.2, c.wall * .06); if (c.wall > 7) { snd.play('wall'); R.shake = Math.max(R.shake, Math.min(.7, c.wall * .03)); } }
    if (c.land > 3) { R.me.mesh.bump(Math.min(2.4, c.land * .16)); if (R.trk.surf[c.hint] >= 2) dust(c, 14); } if (c.land > 6) { snd.play('land'); R.shake = Math.max(R.shake, .35); } if (c.miniBoost || c.pad) snd.play('dash'); }
}
function look(id, now) { look.L = setLook(id, bloom); grade.uniforms.time.value = now / 1000 % 60; }
// если компьютер не тянет, на ходу убираем самые дорогие эффекты
function lighten(dt) { const r = R; if (r.lite || quality !== 'high' || document.hidden) return; r.slow = (r.slow ?? .012) + (dt - (r.slow ?? .012)) * .02; r.slowT = r.slow > 1 / 27 ? (r.slowT || 0) + dt : 0; if (r.slowT > 4) { r.lite = true; if (r.world.mirror) r.world.mirror.uniforms.kMir.value = 0; feed('Графика упрощена, чтобы игра шла плавно'); } }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; if (!R) { look('garage', now); lens.uniforms.ray.value = rays.power = 0; }
  if (!R && body.dataset.screen==='studio') {
    gCar.update({x:0,y:0,z:0,yaw:studioYaw,steer:0,v:0,flags:0},dt);
    camera.fov=36;
    camera.position.set(0,2.08,Math.max(6.8,9.5/camera.aspect));
    camera.lookAt(0,.385,0); camera.updateProjectionMatrix();
    lens.uniforms.k.value=0; rp.scene=garage; composer.render(dt); return;
  }
  if (!R) { if (gCar) { gCar.update({ x: 0, y: 0, z: 0, yaw: .75 + Math.sin(now * .00022) * .9, steer: Math.sin(now * .0008) * .6, v: 0, flags: 0 }, dt); } const nar = innerWidth < 1050; camera.fov = 42; camera.position.set(0, nar ? 2.6 : 2.3, nar ? 13 : 11); camera.lookAt(0, nar ? -1.2 : -.75, 0); lens.uniforms.k.value = 0; camera.updateProjectionMatrix(); rp.scene = garage; composer.render(dt); return; }
  const r = R; r.inp = input.read(); back = r.inp.back;
  if (r.car) {
    if (r.state === 'go' && !r.dead) simulate(dt); const c = r.car, a = r.acc / DT, o = r.me, L = (p, q) => p + (q - p) * a;
    o.x = L(r.prev.x, c.x); o.y = L(r.prev.y, c.y); o.z = L(r.prev.z, c.z); o.yaw = c.yaw - angDiff(c.yaw, r.prev.yaw) * (1 - a); o.vx = c.vx; o.vz = c.vz; o.steer = c.steer; o.slope = c.loc.slope * Math.sign(Math.sin(c.yaw) * c.loc.tx + Math.cos(c.yaw) * c.loc.tz || 1); o.gy = c.loc.gy;
    o.flags = (c.drift ? 1 : 0) | (c.boostT > 0 ? 2 : 0) | (r.brk ? 4 : 0) | (c.spinT > 0 ? 8 : 0) | ((o.sf || 0) & 0x1e0) | (r.dead ? 16 : 0);
    if (r.state === 'go' && now - r.sentAt > 30) { r.sentAt = now; const q = v => Math.round(v * 1000) / 1000; send({ t: 's', r: r.rev, x: q(c.x), y: q(c.y), z: q(c.z), yaw: q(c.yaw), vx: q(c.vx), vz: q(c.vz), f: o.flags & 15, st: q(c.steer) }); }
    snd.engine(Math.hypot(c.vx, c.vz), r.thr || (r.state !== 'go' ? r.inp.thr * .6 : 0), !r.dead && r.state !== 'over', c.drift && !c.air ? (c.surf >= 2 ? .5 : 1) : 0, c.boostT > 0, c.surf >= 2 && !c.air ? (c.surf === 3 ? .5 : 1) * Math.min(1, Math.hypot(c.vx, c.vz) / 50) : 0);
  }
  for (const c of r.cars.values()) {
    if (!c.own) {
      // чужие машины: экстраполяция до текущего момента и плавная поправка
      c.x += c.vx * dt; c.z += c.vz * dt; if (c.net) { const age = Math.min(.25, (now - c.net.at) / 1000), k = 1 - Math.exp(-12 * dt); c.x += (c.net.x + c.net.vx * age - c.x) * k; c.z += (c.net.z + c.net.vz * age - c.z) * k; c.yaw += angDiff(c.net.yaw, c.yaw) * k; }
      const l = locate(r.trk, c.x, c.y, c.z, c.hint, c.loc); c.hint = l.i; const air = c.net ? Math.max(0, c.net.y - at(r.trk, locate(r.trk, c.net.x, c.net.y, c.net.z, c.hint, {}).s).y) : 0; c.y += (l.gy + air - c.y) * (1 - Math.exp(-22 * dt)); c.gy = l.gy; c.slope = l.slope;
    }
    c.v = Math.hypot(c.vx, c.vz); c.rough = c.surf >= 2 && c.y - (c.gy ?? c.y) < .2 ? (c.surf === 3 ? .25 : .5) : 0;
    if (c.own) { c.ax = r.car.ax; c.ay = r.car.ay; } else { const k = 1 - Math.exp(-8 * dt), v0 = c.v0 ?? c.v, y0 = c.y0 ?? c.yaw; c.ax = (c.ax || 0) + (Math.max(-45, Math.min(45, (c.v - v0) / Math.max(dt, .004))) - (c.ax || 0)) * k; c.ay = (c.ay || 0) + (Math.max(-60, Math.min(60, -angDiff(c.yaw, y0) / Math.max(dt, .004) * c.v)) - (c.ay || 0)) * k; c.v0 = c.v; c.y0 = c.yaw; if (c.wasAir && !(c.y - c.gy > .3)) c.mesh.bump(1.4); c.wasAir = c.y - c.gy > .3; }
    c.cam = camera.position; c.lit = c.own && !!r.lamp; c.mesh.update(c, dt); const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), dead = c.flags & 16, ground = c.y - (c.gy ?? c.y) < .2;
    const surf = r.trk.surf[Math.max(0, c.own ? r.car.hint : c.hint)] || 0; c.surf = surf;
    if (!dead && ground && surf >= 2 && c.v > 9 && Math.random() < dt * (18 + c.v * .7) * (hq() ? 1 : .4)) { const q = Math.random() < .5 ? -.8 : .8; r.fx.smoke(c.x - sx * 1.7 - sz * q, c.y + .25, c.z - sz * 1.7 + sx * q, c.vx * .22 + (Math.random() - .5) * 3, 1 + Math.random() * 1.6, c.vz * .22 + (Math.random() - .5) * 3, 1.1, 1.3, .3, puff(r.trk, surf)); }
    if (!dead && ground && surf === 1 && c.v > 14 && Math.random() < dt * c.v * 1.3 * (hq() ? 1 : .4)) { const q = Math.random() < .5 ? -.8 : .8; r.fx.smoke(c.x - sx * 1.9 - sz * q, c.y + .2, c.z - sz * 1.9 + sx * q, c.vx * .35 + (Math.random() - .5) * 3, 1.6 + Math.random() * 2, c.vz * .35 + (Math.random() - .5) * 3, .6, .6, .22, [.62, .7, .85]); }
    if (!dead && ground && (c.flags & 9) && c.v > 8) { r.fx.skid(c.id, c.x - sx * 1.3, c.gy, c.z - sz * 1.3, c.yaw); if (Math.random() < dt * 60) r.fx.smoke(c.x - sx * 1.7 + Math.random() - .5, c.y + .3, c.z - sz * 1.7 + Math.random() - .5, c.vx * .25, 1.2, c.vz * .25, 1.1, 1.1, surf === 1 ? .16 : .34, surf >= 2 ? puff(r.trk, surf) : [.72, .74, .8]); } else r.fx.noSkid(c.id);
    if (!dead && c.flags & 2 && Math.random() < dt * 90) r.fx.emit(c.x - sx * 2.4, c.y + .45, c.z - sz * 2.4, c.vx * .5, .5, c.vz * .5, [.5, 1, 2.6], .8, .35);
    if (!dead && c.hp < 55 && Math.random() < dt * (55-c.hp)*.45)
      r.fx.smoke(c.x+sx*1.5,c.y+1.05,c.z+sz*1.5,c.vx*.38,2.2,c.vz*.38,1.15,1.4,.64,[.17,.17,.19]);
    if (!dead && c.hp < 35 && Math.random() < dt * 25) r.fx.emit(c.x + sx, c.y + 1, c.z + sz, c.vx * .7, 2, c.vz * .7, [.9, .35, .1], .7, .6, { grow: 2 });
  }
  for (const s of r.shots.values()) { const a = (now - s.at) / 1000; s.mesh.position.lerp(camV.set(s.x + s.vx * a, s.y, s.z + s.vz * a), 1 - Math.exp(-25 * dt)); const p = s.mesh.position; for (let i = 0; i < 2; i++) r.fx.emit(p.x, p.y, p.z, (Math.random() - .5) * 4, (Math.random() - .5) * 4, (Math.random() - .5) * 4, [3, 1, .25], 1, .4); }
  // камера
  const f = r.me || r.cars.get(r.order[0]);
  if (f) {
    const vdir = f.v > 8 ? Math.atan2(f.vx, f.vz) : f.yaw; let want = f.yaw + angDiff(vdir, f.yaw) * .55; if (Math.abs(angDiff(vdir, f.yaw)) > 1.8) want = f.yaw; r.camYaw = r.camYaw === null ? want : r.camYaw + angDiff(want, r.camYaw) * (1 - Math.exp(-9.5 * dt));
    const yaw = r.camYaw + (back && r.me ? Math.PI : 0), bo = f.flags & 2 ? 1 : 0; r.boost = (r.boost || 0) + (bo - (r.boost || 0)) * (1 - Math.exp(-5 * dt)); const [d, h, lk] = [[7.05, 2.4, 1.06], [10.5, 4.4, 1.5], [-.3, 1.5, 1.35]][r.view]; const D = d + (d > 0 ? r.boost * 1.1 : 0), sx = Math.sin(yaw), sz = Math.cos(yaw); f.mesh.body.visible &&= r.view !== 2;
    r.shake *= Math.exp(-6 * dt); const sh = () => (Math.random() - .5) * r.shake; const cy = r.camY = r.camY === undefined || Math.abs(r.camY - f.y) > 12 ? f.y : r.camY + (f.y - r.camY) * (1 - Math.exp(-14 * dt));
    camera.position.set(f.x - sx * D + sh(), Math.max(cy + h, f.gy + .8) - (f.slope || 0) * D * .6 + sh(), f.z - sz * D + sh()); lookV.set(f.x + sx * 9, cy + lk + (f.slope || 0) * 7, f.z + sz * 9); camera.lookAt(lookV);
    const fov = (camera.aspect < 1 ? 82 : r.view === 0 ? 59 : 66) + Math.min(1, f.v / 75) * (r.view === 0 ? 9 : 14) + r.boost * 9; camera.fov += (fov - camera.fov) * (1 - Math.exp(-6 * dt)); camera.updateProjectionMatrix();
  }
  if (f) { r.world.follow(f.x + Math.sin(f.yaw) * 30, f.y, f.z + Math.cos(f.yaw) * 30); if (r.lamp) { const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw); r.lamp.intensity = f.flags & 16 || r.world.T.day ? 0 : r.world.T.snow ? 14 : 34; r.lamp.position.set(f.x + sx * 1.5, f.y + 1.3, f.z + sz * 1.5); r.lamp.target.position.set(f.x + sx * 26, f.y - .6 + (f.slope || 0) * 26, f.z + sz * 26); } lens.uniforms.k.value = r.view === 2 ? 0 : Math.max(0, (f.v - 42) / 40) * .045 + r.boost * .06; }
  r.world.update(dt, camera, r.cars); r.fx.update(dt); hud(now); look(r.trk.def.theme, now); camera.updateMatrixWorld(); if (r.state === 'go') lighten(dt); if (!r.lite) r.world.reflect(renderer, camera, f?.own ? r.car.hint : f?.hint, r.cars, dt); if (rays.enabled) { const L = look.L.rays; lens.uniforms.ray.value = L && !r.lite ? rays.aim(camera, r.sunAt ||= new THREE.Vector3(r.world.T.dir[0], .15 * Math.hypot(r.world.T.dir[0], r.world.T.dir[2]), r.world.T.dir[2]).normalize(), L, r.world.T.day) : (rays.power = 0); lens.uniforms.sunC.value.set(r.world.T.low).lerp(new THREE.Color('#ffffff'), .3); } rp.scene = r.world.scene; composer.render(dt);
  drawMirror(renderer,r,f,now,hq());
}
requestAnimationFrame(frame);
if (AUTO) { prof.name = 'Автопилот'; connect(); window.__rz = { on, get R() { return R; }, get lobby() { return lobby; }, send, camera, renderer, rays, lens }; }
