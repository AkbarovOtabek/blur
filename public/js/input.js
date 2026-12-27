const keys = new Set(), hooks = {}; let touch = {};
export const on = (k, f) => hooks[k] = f; const fire = (k, ...a) => hooks[k]?.(...a);
const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
const DOWN = { KeyE: () => fire('use'), ControlLeft: () => fire('use'), ControlRight: () => fire('use'), KeyQ: () => fire('next'), Digit1: () => fire('slot', 0), Digit2: () => fire('slot', 1), Digit3: () => fire('slot', 2), KeyR: () => fire('reset'), KeyM: () => fire('music'), KeyN: () => fire('sound'), Escape: () => fire('menu'), KeyV: () => fire('view') };
addEventListener('keydown', e => { if (typing(e)) return; if (!e.repeat) DOWN[e.code]?.(); keys.add(e.code); if (hooks.racing?.() && (/^Arrow|^Space$|^Tab$/.test(e.code) || (e.ctrlKey && /^Key[WASDEQ]$/.test(e.code)))) e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
export function bindTouch(root) { root.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (k === 'use' || k === 'next') fire(k); else touch[k] = 1; }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => touch[k] = 0); }); }
export const isTouch = matchMedia('(pointer: coarse)').matches; let pb = [];
export function read() {
  const K = (...a) => a.some(k => keys.has(k)) ? 1 : 0; let steer = K('KeyD', 'ArrowRight') - K('KeyA', 'ArrowLeft') + (touch.right || 0) - (touch.left || 0), thr = K('KeyW', 'ArrowUp'), brk = K('KeyS', 'ArrowDown') || touch.brk || 0, hb = !!(K('Space') || touch.hb), back = !!K('KeyC');
  if (isTouch && !brk) thr = 1;
  const p = navigator.getGamepads?.().find?.(g => g?.connected && g.mapping === 'standard');
  if (p) { const b = i => p.buttons[i]?.value || 0, ax = p.axes[0] || 0; if (Math.abs(ax) > .12) steer += Math.sign(ax) * (Math.abs(ax) - .12) / .88; thr = Math.max(thr, b(7)); brk = Math.max(brk, b(6)); hb ||= b(0) > .5; back ||= b(4) > .5; const e = i => b(i) > .5 && !pb[i]; if (e(2) || e(5)) fire('use'); if (e(3)) fire('next'); if (e(1)) fire('reset'); pb = p.buttons.map(q => q.pressed); }
  return { steer: Math.max(-1, Math.min(1, steer)), thr, brk, hb, back };
}
