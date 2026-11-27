// Controles de toque para celular e tablet: joystick, arrastar para olhar e botões de ação na tela.
import { G, S, on } from '../core.js';
import { net } from '../net.js';
import { input } from './input.js';
import { touch } from './touchstate.js';
import { player, exitCar, standUp } from './controller.js';
import { placement, confirmPlace, cancel as cancelPlace, rotate, cycleStep, askAngle, rotStep, canRotate, placingDef } from './placement.js';
import { ui, h, esc } from '../ui/ui.js';
import { chat, openChat } from '../ui/chat.js';
import { sleeping } from '../ui/overlays.js';
import { openBag } from '../ui/inventory.js';
import { openPhone } from '../ui/phone.js';
import { openMenu, openMap } from '../ui/menu.js';
import { sfx } from '../audio.js';

const JOY_R = 58;
const LOOK_GAIN = 2.4;
let root, zone, joy, knob, right;
let joyId = null, joyO = null, lookId = null, lookLast = null;
let modeKey = '';

function toggleFullscreen() {
  const el = document.documentElement;
  if (!document.fullscreenElement) {
    const p = el.requestFullscreen ? el.requestFullscreen() : null;
    if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch { /* sem trava */ } }).catch(() => {});
  } else if (document.exitFullscreen) document.exitFullscreen();
}

export function initTouch() {
  touch.on = true;
  document.body.classList.add('touch');
  root = h(`<div id="touchUI" class="hidden">
    <div class="t-zone" id="tZone"></div>
    <div class="t-joy hidden" id="tJoy"><div class="t-knob"></div></div>
    <div class="t-top">
      <button class="t-ico" data-t="bag" title="Mochila">🎒</button><button class="t-ico" data-t="phone" title="Celular">📱</button>
      <button class="t-ico" data-t="map" title="Mapa">🗺️</button><button class="t-ico" data-t="chat" title="Chat">💬</button>
      <button class="t-ico" data-t="full" title="Tela cheia">⛶</button><button class="t-ico" data-t="menu" title="Menu">☰</button>
    </div>
    <div class="t-right" id="tRight"></div>
    <div class="rotate-hint hidden" id="tRotate">📱↻ Gire o celular (modo paisagem) para jogar melhor <button class="btn small" data-t="hideRotate">OK</button></div>
  </div>`);
  document.body.appendChild(root);
  zone = root.querySelector('#tZone');
  joy = root.querySelector('#tJoy');
  knob = joy.querySelector('.t-knob');
  right = root.querySelector('#tRight');

  zone.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    const leftSide = e.clientX < innerWidth * 0.45;
    if (leftSide && joyId === null) {
      joyId = e.pointerId;
      joyO = { x: e.clientX, y: e.clientY };
      joy.style.left = e.clientX + 'px';
      joy.style.top = e.clientY + 'px';
      knob.style.transform = '';
      joy.classList.remove('hidden');
    } else if (lookId === null) {
      lookId = e.pointerId;
      lookLast = { x: e.clientX, y: e.clientY };
    }
    try { zone.setPointerCapture(e.pointerId); } catch { /* ok */ }
  }, { passive: false });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyO.x, dy = e.clientY - joyO.y;
      const d = Math.hypot(dx, dy);
      if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
      touch.mx = dx / JOY_R;
      touch.my = dy / JOY_R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === lookId) {
      input.dx += (e.clientX - lookLast.x) * LOOK_GAIN;
      input.dy += (e.clientY - lookLast.y) * LOOK_GAIN;
      lookLast = { x: e.clientX, y: e.clientY };
    }
  }, { passive: false });
  const end = e => {
    if (e.pointerId === joyId) { joyId = null; touch.mx = touch.my = 0; joy.classList.add('hidden'); }
    if (e.pointerId === lookId) lookId = null;
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    e.preventDefault();
    sfx('click');
    const t = b.dataset.t;
    switch (t) {
      case 'bag': openBag(); break;
      case 'phone': openPhone(); break;
      case 'map': openMap(); break;
      case 'chat': openChat(); break;
      case 'menu': openMenu(); break;
      case 'full': toggleFullscreen(); break;
      case 'hideRotate': root.querySelector('#tRotate').classList.add('hidden'); root.dataset.rot = 'off'; break;
      case 'jump': touch.jump = true; break;
      case 'run': touch.run = !touch.run; b.classList.toggle('on', touch.run); break;
      case 'brake': touch.brake = true; b.classList.add('on'); break;
      case 'exitcar': exitCar(); break;
      case 'stand': net.call('stand').catch(() => {}); standUp(); break;
      case 'place': confirmPlace(); break;
      case 'rotate': rotate(1); break;
      case 'rotl': rotate(1); placement.hold = 1; break;
      case 'rotr': rotate(-1); placement.hold = -1; break;
      case 'step': cycleStep(); modeKey = ''; break;
      case 'angle': askAngle(); break;
      case 'cancel': cancelPlace(); break;
      case 'act': {
        const a = (G.promptActs || [])[+b.dataset.i];
        if (a && a[2]) a[2]();
        break;
      }
    }
  });
  const release = e => {
    placement.hold = 0;
    const b = e.target.closest && e.target.closest('[data-t="brake"]');
    if (b || touch.brake) { touch.brake = false; root.querySelectorAll('[data-t="brake"]').forEach(x => x.classList.remove('on')); }
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { placement.hold = 0; });
  on('prompt', () => { if (!placement.active) modeKey = ''; });
  const orient = () => {
    const portrait = innerHeight > innerWidth;
    document.body.classList.toggle('portrait', portrait);
    if (root.dataset.rot !== 'off') root.querySelector('#tRotate').classList.toggle('hidden', !portrait);
  };
  window.addEventListener('resize', orient);
  orient();
}

function rightHtml(mode) {
  if (mode === 'place') {
    const rot = canRotate(placingDef());
    return `<div class="t-acts"><button class="t-act" data-t="place">✔ Colocar aqui</button>
      ${rot ? `<div class="t-rot"><button class="t-act sec" data-t="rotl" title="Girar para a esquerda">⟲</button><button class="t-act sec" data-t="rotr" title="Girar para a direita">⟳</button><button class="t-act sec" data-t="step" title="Passo do giro">${rotStep()}°</button><button class="t-act sec" data-t="angle" title="Digitar os graus">📐</button></div>` : ''}
      <button class="t-act sec" data-t="cancel">✕ Cancelar</button></div>`;
  }
  if (mode === 'drive') {
    return `<div class="t-acts"><button class="t-act sec" data-t="exitcar">🚪 Sair do carro</button></div>
      <div class="t-row"><button class="t-btn big" data-t="brake">🛑<small>FREIO</small></button></div>`;
  }
  if (mode === 'chair') return `<div class="t-acts"><button class="t-act" data-t="stand">🧍 Levantar</button></div>`;
  const acts = (G.promptActs || []).map((a, i) => (a[2] ? `<button class="t-act ${i ? 'sec' : ''}" data-t="act" data-i="${i}">${esc(a[1])}</button>` : '')).join('');
  return `<div class="t-acts">${acts}</div>
    <div class="t-row"><button class="t-btn ${touch.run ? 'on' : ''}" data-t="run">🏃<small>CORRER</small></button><button class="t-btn big" data-t="jump">⤒<small>PULAR</small></button></div>`;
}

export function updateTouch() {
  if (!root) return;
  const show = G.inGame && !ui.anyOpen() && !chat.open && !sleeping() && player.mode !== 'seat' && player.mode !== 'sleep';
  root.classList.toggle('hidden', !show);
  if (!show) {
    if (joyId !== null) { joyId = null; touch.mx = touch.my = 0; joy.classList.add('hidden'); }
    lookId = null;
    return;
  }
  const mode = placement.active ? 'place' : player.mode === 'drive' ? 'drive' : player.mode === 'chair' ? 'chair' : 'walk';
  const key = mode + '|' + (mode === 'walk' ? (G.promptActs || []).map(a => a[1] + !!a[2]).join(',') : mode === 'place' ? rotStep() + (canRotate(placingDef()) ? 'r' : '') : '');
  if (key !== modeKey) { modeKey = key; right.innerHTML = rightHtml(mode); }
  void S;
}
