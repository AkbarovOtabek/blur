// Весь звук синтезируется на лету: двигатель, эффекты и собственная музыка
let ac, master, sfx, mus, eng, noise; let musicOn = localStorage.rzMusic !== '0', soundOn = localStorage.rzSound !== '0';
export function initAudio() {
  if (ac) { ac.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ac = new A(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
  sfx = ac.createGain(); sfx.gain.value = soundOn ? .55 : 0; sfx.connect(master); mus = ac.createGain(); mus.gain.value = musicOn ? .2 : 0; mus.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 3; f.connect(g); g.connect(sfx);
  const os = [['sawtooth', 1], ['square', .5], ['sawtooth', 1.01]].map(([t, k]) => { const o = ac.createOscillator(); o.type = t; o.connect(f); o.start(); return [o, k]; });
  const sk = ac.createBufferSource(), sb = ac.createBiquadFilter(), sg = ac.createGain(); sk.buffer = noise; sk.loop = true; sb.type = 'bandpass'; sb.frequency.value = 1700; sb.Q.value = 5; sg.gain.value = 0; sk.connect(sb); sb.connect(sg); sg.connect(sfx); sk.start();
  const gs = ac.createBufferSource(), gf = ac.createBiquadFilter(), gg = ac.createGain(); gs.buffer = noise; gs.loop = true; gf.type = 'lowpass'; gf.frequency.value = 420; gg.gain.value = 0; gs.connect(gf); gf.connect(gg); gg.connect(sfx); gs.start();
  eng = { g, f, os, sg, gg }; next = ac.currentTime + .1; setInterval(seq, 60);
}
export function engine(v, thr, on, drift, boost, gravel = 0) {
  if (!eng) return; const t = ac.currentTime, gear = Math.min(5, Math.floor(v / 13)), r = (v - gear * 13) / 13, hz = 48 + gear * 7 + r * 58 + (boost ? 18 : 0);
  eng.os.forEach(([o, k]) => o.frequency.setTargetAtTime(hz * k, t, .05)); eng.f.frequency.setTargetAtTime(280 + thr * 700 + v * 12, t, .08); eng.g.gain.setTargetAtTime(on ? .09 + thr * .07 : 0, t, .1); eng.sg.gain.setTargetAtTime(on && drift ? .16 * drift : 0, t, .06); eng.gg.gain.setTargetAtTime(on ? gravel * .5 : 0, t, .1);
}
function tone(type, f0, f1, d, vol, at = 0, out = sfx) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d); }
function hiss(ft, f0, f1, d, vol, t = ac.currentTime, out = sfx) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = ft; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + d); }
const S = {
  pick: () => { tone('triangle', 620, 940, .09, .3); tone('triangle', 940, 1400, .12, .25, .07); }, dash: () => { hiss('bandpass', 400, 3500, .7, .7); tone('sawtooth', 90, 320, .5, .25); }, dome: () => tone('sine', 300, 900, .4, .35), repair: () => [0, .08, .16].forEach((t, i) => tone('triangle', 440 * 1.25 ** i, 440 * 1.25 ** i, .16, .3, t)),
  comet: () => { hiss('lowpass', 3000, 300, .6, .6); tone('square', 700, 120, .4, .15); }, hook: () => { tone('sawtooth', 200, 1300, .16, .25); tone('square', 1300, 400, .2, .12, .16); }, ice: () => tone('sine', 1800, 700, .35, .25), storm: () => { hiss('lowpass', 500, 90, 1.3, .9); },
  hit: () => { hiss('lowpass', 1800, 120, .4, 1); tone('sine', 170, 40, .35, .7); }, boom: () => { hiss('lowpass', 1200, 60, 1, 1.2); tone('sine', 120, 28, .8, .9); }, wall: () => hiss('bandpass', 900, 300, .16, .5), bolt: () => { hiss('highpass', 3000, 700, .5, .9); tone('sawtooth', 900, 60, .4, .4); }, block: () => { tone('sine', 1200, 500, .3, .4); },
  beep: () => tone('square', 440, 440, .16, .2), go: () => tone('square', 880, 880, .5, .25), lap: () => { tone('triangle', 660, 660, .12, .3); tone('triangle', 990, 990, .25, .3, .12); }, warn: () => tone('square', 1100, 900, .08, .16), win: () => [0, 4, 7, 12, 16].forEach((n, i) => tone('triangle', 392 * 2 ** (n / 12), 392 * 2 ** (n / 12), .35, .3, i * .11)), land: () => hiss('lowpass', 500, 80, .2, .7),
};
export function play(k) { if (ac && soundOn) S[k]?.(); }
// Музыка: 122 удара в минуту, ля-минорный ход из четырёх аккордов
let step = 0, next = 0, intense = false; const ROOT = [45, 41, 48, 43], MINOR = [1, 0, 0, 0], hz = n => 440 * 2 ** ((n - 69) / 12);
export function setIntense(v) { intense = v; }
function note(type, n, t, d, vol, cut) { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = type; o.frequency.value = hz(n); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * .3), t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + d); }
function seq() {
  if (!musicOn || ac.state !== 'running') { next = ac.currentTime + .1; return; }
  if (next < ac.currentTime) next = ac.currentTime + .05;
  while (next < ac.currentTime + .2) {
    const s = step % 16, bar = (step >> 5) % 4, r = ROOT[bar], ch = [0, MINOR[bar] ? 3 : 4, 7, 12, 14], t = next;
    if ([0, 3, 6, 10, 11, 14].includes(s)) note('sawtooth', r - (s === 14 ? 0 : 12), t, .2, .5, 700);
    if ((step * 5 + (step >> 4) * 3) % 8 < (intense ? 5 : 3)) note('square', r + 24 + ch[(step * 3 + (step >> 3)) % 5], t, .16, .13, 2600);
    if (s === 0) ch.slice(0, 3).forEach(c => note('sawtooth', r + 12 + c, t, 1.8, .1, 900));
    if (intense) { if (s % 4 === 0) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g); g.connect(mus); o.start(t); o.stop(t + .25); } if (s % 4 === 2) hiss('highpass', 7000, 7000, .05, .35, t, mus); if (s % 8 === 4) hiss('bandpass', 1900, 1400, .16, .7, t, mus); }
    step++; next += 60 / 122 / 4;
  }
}
export function toggle(w) { if (w === 'music') { musicOn = !musicOn; localStorage.rzMusic = musicOn ? 1 : 0; if (mus) mus.gain.value = musicOn ? .2 : 0; return musicOn; } soundOn = !soundOn; localStorage.rzSound = soundOn ? 1 : 0; if (sfx) sfx.gain.value = soundOn ? .55 : 0; return soundOn; }
export const audioState = () => ({ music: musicOn, sound: soundOn });
