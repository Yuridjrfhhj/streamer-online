// Tela de entrada: login, criação de personagem e editor de visual.
import { on, store } from '../core.js';
import { net } from '../net.js';
import { h, esc } from './ui.js';
import { lookEditorHtml } from './apps.js';
import { sfx } from '../audio.js';

let root = null;
const look = { skin: '#e0ac69', hair: '#3b2a1e', hairStyle: 0, shirt: '#5b6ee1', pants: '#2d3142', shoes: '#f1f1f1' };

function drawPreview(cv) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H);
  const cx = W / 2;
  const rr = (px, py, w, hh, r, c) => { x.fillStyle = c; x.beginPath(); x.roundRect(px, py, w, hh, r); x.fill(); };
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(cx, H - 22, 60, 12, 0, 0, Math.PI * 2); x.fill();
  rr(cx - 34, 190, 30, 112, 10, look.pants); rr(cx + 4, 190, 30, 112, 10, look.pants);
  rr(cx - 38, 292, 36, 18, 7, look.shoes); rr(cx + 2, 292, 36, 18, 7, look.shoes);
  rr(cx - 46, 100, 92, 100, 18, look.shirt);
  rr(cx - 70, 104, 24, 60, 10, look.shirt); rr(cx + 46, 104, 24, 60, 10, look.shirt);
  rr(cx - 68, 158, 20, 50, 9, look.skin); rr(cx + 48, 158, 20, 50, 9, look.skin);
  rr(cx - 10, 84, 20, 20, 6, look.skin);
  rr(cx - 34, 26, 68, 66, 18, look.skin);
  const hs = look.hairStyle;
  x.fillStyle = look.hair;
  if (hs === 0) { rr(cx - 36, 18, 72, 24, 12, look.hair); }
  if (hs === 1) { rr(cx - 38, 18, 76, 26, 12, look.hair); rr(cx - 40, 30, 14, 70, 7, look.hair); rr(cx + 26, 30, 14, 70, 7, look.hair); }
  if (hs === 2) { rr(cx - 9, 8, 18, 36, 8, look.hair); }
  if (hs === 4) { for (let i = 0; i < 7; i++) { x.beginPath(); x.arc(cx - 30 + i * 10, 26 + (i % 2) * 4, 13, 0, Math.PI * 2); x.fill(); } }
  if (hs === 5) { rr(cx - 38, 16, 76, 24, 12, look.shirt); rr(cx - 10, 32, 56, 8, 4, look.shirt); }
  x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx - 13, 56, 7, 8, 0, 0, Math.PI * 2); x.ellipse(cx + 13, 56, 7, 8, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#2b1d14'; x.beginPath(); x.arc(cx - 12, 57, 4, 0, Math.PI * 2); x.arc(cx + 12, 57, 4, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#7a3b2e'; x.lineWidth = 3; x.beginPath(); x.arc(cx, 70, 9, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
}

export function showLogin(info) {
  hideLogin();
  let mode = 'login';
  root = h(`<div id="login">
    <div class="login-title"><h1>VIDA DE<b>STREAMER</b></h1><p>Monte seu setup, faça lives e vire o maior streamer da cidade — junto com seus amigos.</p><div class="tag">● ONLINE</div></div>
    <div class="login-card">
      <div class="srv"><span>🖥️ ${esc(info.name)}</span><span>${info.online} online${info.servers > 1 ? ` • ${info.servers} servidores` : ''}</span></div>
      ${info.maint ? `<div class="login-warn">🛠️ ${esc(info.maint)}</div>` : ''}
      <div class="tabs"><div class="tab on" data-mode="login">Entrar</div>${info.closedReg ? '' : '<div class="tab" data-mode="register">Criar personagem</div>'}</div>
      ${info.closedReg ? '<div class="small muted" style="margin:-4px 0 8px">O cadastro de novos personagens está fechado no momento.</div>' : ''}
      <label>Nome</label><input class="input" id="lgName" maxlength="16" autocomplete="username" value="${esc(store('vds_name') || '')}">
      <label>Senha</label><input class="input" id="lgPass" type="password" maxlength="64">
      ${info.needPass ? '<label>Senha do servidor</label><input class="input" id="lgSrv" type="password">' : ''}
      <div id="lgAvatar" class="hidden"><label>Visual do personagem</label><div class="avatar-edit"><canvas id="lgPrev" width="240" height="340"></canvas><div id="lgLook"></div></div></div>
      <div class="login-err" id="lgErr"></div>
      <button class="btn primary block" id="lgGo">Entrar</button>
    </div></div>`);
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const renderLook = () => { $('#lgLook').innerHTML = lookEditorHtml(look); drawPreview($('#lgPrev')); };
  root.querySelectorAll('[data-mode]').forEach(t => t.onclick = () => {
    mode = t.dataset.mode;
    root.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === t));
    $('#lgAvatar').classList.toggle('hidden', mode !== 'register');
    $('#lgGo').textContent = mode === 'register' ? 'Criar e entrar' : 'Entrar';
    $('#lgErr').textContent = '';
    if (mode === 'register') renderLook();
    sfx('click');
  });
  $('#lgLook').addEventListener('click', e => {
    const t = e.target.closest('[data-act="lk"]');
    if (!t) return;
    look[t.dataset.k] = t.dataset.k === 'hairStyle' ? +t.dataset.v : t.dataset.v;
    renderLook();
  });
  const go = () => {
    const name = $('#lgName').value.trim(), pass = $('#lgPass').value;
    if (name.length < 3) { $('#lgErr').textContent = 'Digite um nome com pelo menos 3 letras.'; return; }
    if (!pass) { $('#lgErr').textContent = 'Digite uma senha.'; return; }
    store('vds_name', name);
    $('#lgErr').textContent = 'Conectando...';
    $('#lgGo').disabled = true;
    net.send({ t: 'auth', mode, name, pass, look, serverPass: $('#lgSrv') ? $('#lgSrv').value : '' });
  };
  $('#lgGo').onclick = go;
  root.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  setTimeout(() => { if (root) ($('#lgName').value ? $('#lgPass') : $('#lgName')).focus(); }, 100);
}

on('login:error', msg => {
  if (!root) return;
  root.querySelector('#lgErr').textContent = msg;
  root.querySelector('#lgGo').disabled = false;
  sfx('bad');
});

export function hideLogin() { if (root) { root.remove(); root = null; } }
export function loginOpen() { return !!root; }
