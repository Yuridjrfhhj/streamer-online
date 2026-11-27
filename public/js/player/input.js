// Teclado, mouse e trava do ponteiro (pointer lock).
import { G, emit } from '../core.js';
import { ui } from '../ui/ui.js';
import { touch } from './touchstate.js';

export const input = { keys: new Set(), dx: 0, dy: 0, wheel: 0, locked: false, lastUnlock: 0 };

const typing = e => {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

export function requestLock() {
  if (touch.on) return;
  const c = G.renderer && G.renderer.domElement;
  if (!c || document.pointerLockElement === c || ui.anyOpen()) return;
  try {
    const p = c.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch { /* navegador recusou */ }
}

export function initInput() {
  const c = G.renderer.domElement;
  c.addEventListener('mousedown', e => {
    if (!G.inGame) return;
    if (!input.locked && !ui.anyOpen()) { requestLock(); return; }
    emit('mouse', e.button);
  });
  c.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === c;
    if (!input.locked) { input.lastUnlock = performance.now(); input.keys.clear(); }
    emit('lock', input.locked);
  });
  document.addEventListener('mousemove', e => {
    if (!input.locked) return;
    input.dx += e.movementX;
    input.dy += e.movementY;
  });
  document.addEventListener('wheel', e => { if (input.locked) input.wheel += Math.sign(e.deltaY); }, { passive: true });
  window.addEventListener('keydown', e => {
    if (typing(e)) return;
    if (['Tab', 'Space'].includes(e.code) && G.inGame) e.preventDefault();
    if (!e.repeat) emit('key', e.code, e);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', e => { input.keys.delete(e.code); });
  window.addEventListener('blur', () => input.keys.clear());
}

export function takeMouse() {
  const r = [input.dx, input.dy];
  input.dx = 0; input.dy = 0;
  return r;
}
export function takeWheel() { const w = input.wheel; input.wheel = 0; return w; }
export const down = code => input.keys.has(code);
