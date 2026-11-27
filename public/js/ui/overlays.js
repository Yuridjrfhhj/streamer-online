// Sobreposições temporárias: barra de progresso (banho, micro-ondas...), sono e desmaio.
import { S } from '../core.js';
import { net } from '../net.js';
import { h, esc, act } from './ui.js';

let busy = false;

// Mostra uma barra de progresso; resolve true ao terminar (ou false se cancelado)
export function progress(text, secs, steam = false) {
  if (busy) return Promise.resolve(false);
  busy = true;
  return new Promise(res => {
    const box = h(`<div class="progress-ov"><div>${esc(text)}</div><div class="bar"><i></i></div><div class="small muted" style="margin-top:6px">Esc cancela</div></div>`);
    const st = steam ? h('<div class="steam"></div>') : null;
    document.body.appendChild(box);
    if (st) document.body.appendChild(st);
    const bar = box.querySelector('i');
    const t0 = performance.now();
    let done = false;
    const finish = ok => {
      if (done) return;
      done = true;
      busy = false;
      box.remove();
      if (st) st.remove();
      window.removeEventListener('keydown', onKey, true);
      res(ok);
    };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    window.addEventListener('keydown', onKey, true);
    const step = () => {
      if (done) return;
      const p = (performance.now() - t0) / (secs * 1000);
      bar.style.width = Math.min(100, p * 100) + '%';
      if (p >= 1) finish(true); else requestAnimationFrame(step);
    };
    step();
  });
}

let sleepEl = null;
export function showSleep(forced) {
  hideSleep();
  if (document.pointerLockElement) document.exitPointerLock();
  sleepEl = h(`<div class="sleep"><div class="z">${forced ? '😵' : '💤'}</div>
    <h2>${forced ? 'Você desmaiou de cansaço...' : 'Dormindo...'}</h2>
    <div class="muted">${forced ? 'Quando acordar, vá dormir direito numa cama!' : 'A energia volta enquanto você dorme. O mundo continua rodando para os outros.'}</div>
    <div class="bar"><i id="sleepBar"></i></div>
    ${forced ? '' : '<button class="btn primary" id="wakeBtn">Acordar agora</button>'}</div>`);
  document.body.appendChild(sleepEl);
  const btn = sleepEl.querySelector('#wakeBtn');
  if (btn) btn.onclick = () => act(net.call('wake'));
  updateSleep();
}
export function updateSleep() {
  if (!sleepEl || !S.me) return;
  const b = sleepEl.querySelector('#sleepBar');
  if (b) b.style.width = Math.round(S.me.needs.energy) + '%';
}
export function hideSleep() { if (sleepEl) { sleepEl.remove(); sleepEl = null; } }
export const sleeping = () => !!sleepEl;
