// Celular (tecla C): apps úteis em qualquer lugar da cidade.
import { S, on, off, gameMinute } from '../core.js';
import { h, esc, ui } from './ui.js';
import { appsFor, appById, mountApp } from './apps.js';
import { clock } from '/shared/logic.js';
import { requestLock } from '../player/input.js';
import { sfx } from '../audio.js';

const states = {};

export function openPhone(appId, title) {
  if (ui.isOpen('phone')) { ui.closeName('phone'); return; }
  const el = h(`<div class="phone"><div class="phone-top"><span id="phClock"></span><span>📶 5G 🔋</span></div>
    <div class="phone-body scroll" id="phBody"></div>
    <div class="phone-nav"><button class="btn small" data-nav="home">⌂ Início</button><button class="btn small" data-nav="close">✕ Fechar</button></div></div>`);
  let mounted = null;
  const body = el.querySelector('#phBody');
  const tick = () => { const c = el.querySelector('#phClock'); if (c) c.textContent = clock(gameMinute()).str; };
  const tm = setInterval(tick, 1000);
  tick();
  const entry = ui.open(el, { name: 'phone', onClose: () => { if (mounted) mounted.destroy(); clearInterval(tm); setTimeout(requestLock, 50); } });
  function home() {
    if (mounted) { mounted.destroy(); mounted = null; }
    body.innerHTML = `<div style="text-align:center;margin:6px 0 18px"><div style="font-size:34px;font-weight:800">${clock(gameMinute()).str}</div><div class="muted small">Dia ${clock(gameMinute()).day} • ${esc(S.me.name)}</div></div>
      <div class="phone-apps">${appsFor('phone').map(a => `<div class="papp" data-app="${a.id}"><div class="di" style="background:${a.color}">${a.icon}</div>${esc(a.name)}</div>`).join('')}</div>`;
  }
  function openApp(id, t) {
    const app = appById(id);
    if (!app) return;
    if (mounted) mounted.destroy();
    body.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn small" data-nav="home">‹</button><b>${app.icon} ${esc(t || app.name)}</b></div><div id="phApp"></div>`;
    mounted = mountApp(body.querySelector('#phApp'), app, { where: 'phone', pc: null, state: (states[id] ||= {}) });
  }
  el.addEventListener('click', e => {
    const n = e.target.closest('[data-nav]');
    if (n) { sfx('click'); if (n.dataset.nav === 'home') home(); else ui.close(entry); return; }
    const a = e.target.closest('[data-app]');
    if (a) { sfx('click'); openApp(a.dataset.app); }
  });
  if (appId) openApp(appId, title); else home();
  void on; void off;
  return entry;
}

export function openPhoneApp(id, title) {
  if (ui.isOpen('phone')) ui.closeName('phone');
  openPhone(id, title);
}
