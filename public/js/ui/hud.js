// HUD limpo: só a mira e uma barrinha de botões. As informações abrem quando você pede
// (teclas 1 a 6, ou clique com o mouse solto pela tecla H). Fome baixa, conta atrasada e
// encomenda chegando aparecem sozinhas, para nada importante passar batido.
import { G, S, gameMinute, emit } from '../core.js';
import { esc, partnerBarsHtml } from './ui.js';
import { sfx } from '../audio.js';
import { clock, money, compact, channelRank } from '/shared/logic.js';
import { ITEMS } from '/shared/items.js';
import { GAME_BY_ID } from '/shared/games.js';
import { RULES } from '/shared/data.js';

const BTNS = [
  ['wallet', '💰', 'Carteira'],
  ['needs', '❤️', 'Como você está'],
  ['channel', '💜', 'Seu canal'],
  ['day', '🕒', 'Dia e jogos em alta'],
  ['tips', '💡', 'Dicas'],
  ['keys', '⌨️', 'Controles'],
];
const NEEDS = [['hunger', '🍔', 'Fome'], ['thirst', '💧', 'Sede'], ['energy', '⚡', 'Energia'], ['hygiene', '🧼', 'Higiene']];

let el = {};
let acc = 0, popAcc = 0, lastMoney = null, deltaAcc = 0, deltaT = 0;
let openPop = null;

export function initHud() {
  const hud = document.getElementById('hud');
  hud.classList.remove('hidden');
  hud.innerHTML = `
    <div class="crosshair" id="hCross"></div>
    <div class="prompt" id="hPrompt"></div>
    <div class="chat" id="chat"><div class="lines"></div></div>
    <div class="live-mini hidden" id="liveMini"></div>`;
  // a barra fica fora do #hud para ficar acima dos controles de toque
  const dock = document.createElement('div');
  dock.id = 'hDockWrap';
  dock.innerHTML = `
    <div class="hud-dock" id="hDock">
      ${BTNS.map(([k, ic, name], i) => `<button class="dock-btn" data-pop="${k}" title="${name} (tecla ${i + 1})"><span>${ic}</span><i class="dock-n">${i + 1}</i><b class="dock-dot hidden" id="dot_${k}"></b></button>`).join('')}
      <span class="dock-clock" id="hClock"></span>
      <span class="dock-live hidden" id="hLive">● <span id="hViewers">0</span></span>
    </div>
    <div class="dock-alerts" id="hAlerts"></div>
    <div class="dock-delta" id="hDelta"></div>
    <div class="dock-hint" id="hDockHint">Teclas <b>1</b> a <b>6</b> mostram suas informações • <b>H</b> solta o mouse</div>
    <div class="hud-pop hidden" id="hPop"></div>`;
  document.body.appendChild(dock);
  for (const id of ['hLive', 'hViewers', 'hClock', 'hCross', 'hPrompt', 'hAlerts', 'hDelta', 'hDockHint', 'hPop', 'hDock']) el[id] = document.getElementById(id);
  el.dots = Object.fromEntries(BTNS.map(([k]) => [k, document.getElementById('dot_' + k)]));
  setTimeout(() => el.hDockHint && el.hDockHint.classList.add('off'), 16000);
  dock.addEventListener('click', e => {
    const b = e.target.closest('[data-pop]');
    if (b) { togglePop(b.dataset.pop); return; }
    const a = e.target.closest('[data-hub]');
    if (a) { sfx('click'); hubAction(a.dataset.hub); }
  });
}

async function hubAction(k) {
  closePop();
  if (k === 'bank') { const { openPhoneApp } = await import('./phone.js'); openPhoneApp('bank', 'Banco'); }
  else if (k === 'sponsor') { const { openPhoneApp } = await import('./phone.js'); openPhoneApp('sponsor', 'Patrocínios'); }
  else if (k === 'jobs') { const { openPhoneApp } = await import('./phone.js'); openPhoneApp('jobs', 'Serviços PC'); }
  else if (k === 'rank') { const { openRanking } = await import('./menu.js'); openRanking(); }
  else if (k === 'map') { const { openMap } = await import('./menu.js'); openMap(); }
  else if (k === 'help') { const { openHelp } = await import('./menu.js'); openHelp(); }
}

// ---------------------------------------------------------------- abrir e fechar
export function togglePop(k) {
  if (!el.hPop) return;
  sfx('click');
  if (openPop === k) { closePop(); return; }
  openPop = k;
  el.hPop.classList.remove('hidden');
  el.hDock.querySelectorAll('[data-pop]').forEach(b => b.classList.toggle('on', b.dataset.pop === k));
  el.hDockHint.classList.add('off');
  renderPop();
}
export function togglePopIndex(i) { const b = BTNS[i]; if (b) togglePop(b[0]); }
export function closePop() {
  openPop = null;
  if (!el.hPop) return;
  el.hPop.classList.add('hidden');
  el.hDock.querySelectorAll('[data-pop]').forEach(b => b.classList.remove('on'));
}

// H solta o mouse para clicar nos botões; H de novo (ou clicar no mundo) volta a jogar
export function toggleFreeMouse() {
  if (G.freeMouse) { G.freeMouse = false; document.body.classList.remove('free-mouse'); emit('freemouse', false); return true; }
  G.freeMouse = true;
  document.body.classList.add('free-mouse');
  if (document.pointerLockElement) document.exitPointerLock();
  emit('freemouse', true);
  return true;
}

// ---------------------------------------------------------------- conteúdo dos painéis
const row = (k, v, cls = '') => `<div class="pop-row"><span class="k">${k}</span><b class="${cls}">${v}</b></div>`;

function needColor(v) {
  if (v < 20) return '#ff5a6a';
  if (v < 45) return '#ffb547';
  return 'linear-gradient(90deg,#3ddc84,#00d9ff)';
}

const POP = {
  wallet() {
    const me = S.me, b = me.bank;
    const pend = b.bills.filter(x => !x.paid);
    const today = (b.acc.rent || 0) + (b.acc.net || 0) + (b.acc.power || 0);
    return `<h4>💰 Carteira</h4><div class="pop-big good">${money(me.money)}</div>
      ${row('Contas pendentes', money(pend.reduce((a, x) => a + x.total, 0)), pend.length ? 'warn' : '')}
      ${row('Próxima conta (até agora)', money(today))}
      ${b.loan ? row('Empréstimo a pagar', money(b.loan.left), 'warn') : ''}
      ${row('StreamCoin hoje', money(S.crypto.price || 0))}
      ${me.crypto.coins > 0.0001 ? row('Sua carteira STC', `${me.crypto.coins.toFixed(3)} ≈ ${money(me.crypto.coins * (S.crypto.price || 0))}`) : ''}
      ${b.cut ? '<div class="pop-warn">⚡ Luz e internet cortadas! Pague as contas.</div>' : ''}
      <div class="pop-acts"><button class="btn small" data-hub="bank">🏦 Abrir banco</button><button class="btn small" data-hub="jobs">🛠️ Serviços</button></div>`;
  },
  needs() {
    const n = S.me.needs;
    return `<h4>❤️ Como você está</h4>${NEEDS.map(([k, ic, name]) => {
      const v = Math.max(0, Math.min(100, n[k]));
      return `<div class="need ${v < 20 ? 'low' : ''}" title="${name}"><span class="ico">${ic}</span><div class="bar"><i style="width:${v}%;background:${needColor(v)}"></i></div><span class="v">${Math.round(v)}</span></div>`;
    }).join('')}
      <div class="pop-sub">Coma na geladeira, beba na torneira, durma na cama (E) e tome banho no chuveiro.</div>`;
  },
  channel() {
    const c = S.me.ch;
    const L = S.me.liveOn && S.live;
    return `<h4>💜 Seu canal</h4>
      ${row('Seguidores', compact(c.followers))}${row('Inscritos', compact(c.subs))}
      ${row('Status', channelRank(c), c.partner ? 'good' : '')}
      ${c.partner ? '' : partnerBarsHtml(c, L ? S.live.sec * 1000 / S.msPerMin : 0)}
      ${row('Recorde', `${compact(c.peak)} 👁`)}
      ${L ? row('Agora ao vivo', `${compact(S.live.v)} 👁`, 'bad') : ''}
      ${S.me.sponsor.active ? row('Patrocínio', esc(S.me.sponsor.active.name), 'good') : ''}
      <div class="pop-acts"><button class="btn small" data-hub="sponsor">🤝 Patrocínios</button><button class="btn small" data-hub="rank">🏆 Ranking</button></div>`;
  },
  day() {
    const c = clock(gameMinute());
    const names = l => (l || []).map(id => (GAME_BY_ID[id] ? esc(GAME_BY_ID[id].name) : '')).filter(Boolean).join(', ') || '—';
    return `<h4>🕒 Dia ${c.day} • ${c.str}</h4>
      <div class="pop-sub"><b>🔥 Em alta hoje:</b> ${names(S.trends.hot)}</div>
      <div class="pop-sub"><b>❄️ Em baixa:</b> ${names(S.trends.cold)}</div>
      <div class="pop-sub">O público é maior entre 18h e 22h.</div>
      <div class="pop-acts"><button class="btn small" data-hub="map">🗺️ Mapa</button></div>`;
  },
  tips() {
    const list = tipList();
    return `<h4>💡 Dicas</h4><div class="pop-tips">${list.slice(0, 5).map(t => `<div class="pop-tip ${t.u ? 'urgent' : ''}">${t.t}</div>`).join('')}</div>`;
  },
  keys() {
    return `<h4>⌨️ Controles</h4><div class="pop-keys">
      <span class="kbd">WASD</span> andar <span class="kbd">Shift</span> correr <span class="kbd">Espaço</span> pular<br>
      <span class="kbd">E</span> interagir <span class="kbd">R</span> ação 2 <span class="kbd">F</span> mover móvel <span class="kbd">G</span> guardar<br>
      <span class="kbd">Tab</span> mochila <span class="kbd">C</span> celular <span class="kbd">M</span> mapa <span class="kbd">T</span> chat<br>
      <span class="kbd">1</span>–<span class="kbd">6</span> informações <span class="kbd">H</span> soltar o mouse <span class="kbd">Esc</span> menu</div>
      <div class="pop-acts"><button class="btn small" data-hub="help">❓ Como jogar</button></div>`;
  },
};

function renderPop() {
  if (!openPop || !S.me) return;
  const fn = POP[openPop];
  if (fn) el.hPop.innerHTML = fn();
}

// ---------------------------------------------------------------- dicas
function tipList() {
  const me = S.me;
  const has = cat => me.placed.some(p => ITEMS[p.id] && ITEMS[p.id].cat === cat);
  const u = [], t = [];
  if (me.bank && me.bank.cut) u.push('⚡ Sua luz e internet foram cortadas! Abra o celular (C) → Banco e pague as contas.');
  if (me.needs.hunger < 30) u.push('🍔 Você está com fome: abra a geladeira ou coma algo da mochila (Tab).');
  if (me.needs.thirst < 30) u.push('💧 Sede! Beba água da torneira da cozinha ou algo da geladeira.');
  if (me.needs.energy < 25) u.push('⚡ Você está exausto. Durma na cama (E) ou tome um café/energético.');
  if (me.needs.hygiene < 30) u.push('🧼 Hora do banho! Use o chuveiro do banheiro.');
  if (me.boxes && me.boxes.length) u.push(`📦 Você tem ${me.boxes.length} encomenda(s) na porta de casa!`);
  if (!me.ach.first_live) t.push('🎥 Aperte <b>E</b> no PC, abra o <b>Navegador</b> e baixe o <b>Estúdio Live</b> no site BaixaTudo. Depois é só clicar em Iniciar transmissão.');
  else if (me.ch.followers < 50) t.push('💜 Na live, <b>jogue de verdade</b>: abates e vitórias animam o chat. Com 50 seguidores você vira afiliado e libera as inscrições.');
  if (me.money < 800) t.push('🛠️ Dinheiro curto? O app <b>Serviços PC</b> (no celular) tem pedidos novos todo dia. É o jeito mais seguro de começar.');
  t.push('🎮 Baixe o <b>Vapor</b> no site BaixaTudo para comprar e instalar jogos. Durante a live, o Estúdio identifica o jogo sozinho.');
  if (!has('webcam')) t.push('📷 Uma <b>webcam</b> perto do PC aumenta a qualidade da live.');
  if (!has('mic')) t.push('🎙️ Um <b>microfone</b> melhor deixa o áudio da live muito mais profissional.');
  if (me.net === 0 && me.ch.followers >= 10) t.push('📶 Internet lenta deixa a live pixelada. Troque de plano no site da <b>NetVelox</b>.');
  t.push('🔄 Movendo um móvel (<b>F</b>): <b>R</b> gira, <b>V</b> muda o passo do giro e <b>B</b> digita os graus.');
  t.push('🤝 Visite a casa dos amigos, assista às lives deles e mande doações!');
  return [...u.map(x => ({ t: x, u: true })), ...t.map(x => ({ t: x }))];
}

// ---------------------------------------------------------------- atualização
export function updateHud(dt) {
  acc += dt;
  popAcc += dt;
  if (deltaT > 0) { deltaT -= dt; if (deltaT <= 0) { el.hDelta.classList.remove('on'); deltaAcc = 0; } }
  if (acc < 0.25 || !S.me) return;
  acc = 0;
  const me = S.me;
  const c = clock(gameMinute());
  const sun = c.h >= 6 && c.h < 18 ? '☀️' : c.h >= 18 && c.h < 20 ? '🌇' : '🌙';
  el.hClock.textContent = `${sun} ${c.str}`;
  el.hLive.classList.toggle('hidden', !me.liveOn);
  if (me.liveOn && S.live) el.hViewers.textContent = compact(S.live.v);

  // valor ganho ou gasto aparece um instante perto da barra
  if (lastMoney !== null && Math.abs(me.money - lastMoney) >= 1) {
    deltaAcc += me.money - lastMoney;
    const up = deltaAcc >= 0;
    el.hDelta.textContent = `${up ? '+' : '−'}${money(Math.abs(deltaAcc))}`;
    el.hDelta.className = `dock-delta on ${up ? 'up' : 'down'}`;
    deltaT = 3;
  }
  lastMoney = me.money;

  // alertas só aparecem quando importam
  const low = NEEDS.filter(([k]) => me.needs[k] < 25);
  const key = low.map(([k]) => k + Math.round(me.needs[k])).join() + (me.bank.cut ? 'c' : '');
  if (el.hAlerts.dataset.k !== key) {
    el.hAlerts.dataset.k = key;
    el.hAlerts.innerHTML = low.map(([k, ic, name]) => `<span class="alert-chip" title="${name} baixa">${ic} ${Math.round(me.needs[k])}</span>`).join('') +
      (me.bank.cut ? '<span class="alert-chip">⚡ Luz cortada</span>' : '');
  }
  el.dots.wallet.classList.toggle('hidden', !(me.bank.cut || me.bank.bills.some(b => !b.paid)));
  el.dots.needs.classList.toggle('hidden', !low.length);
  el.dots.tips.classList.toggle('hidden', !(me.boxes && me.boxes.length));

  if (openPop && popAcc >= 0.5) { popAcc = 0; renderPop(); }
}

export function setPrompt(title, acts) {
  G.promptActs = title ? (acts || []) : [];
  emit('prompt');
  if (!el.hPrompt) return;
  if (!title) { el.hPrompt.innerHTML = ''; el.hCross.classList.remove('on'); return; }
  el.hCross.classList.add('on');
  el.hPrompt.innerHTML = `<div class="title">${esc(title)}</div><div class="acts">${(acts || []).map(([k, l, fn]) =>
    k ? `<div class="act ${fn === undefined && k.length === 1 ? 'off' : ''}"><span class="kbd">${esc(k)}</span>${esc(l)}</div>` : `<div class="act off">${esc(l)}</div>`).join('')}</div>`;
}

export function setCrosshair(show) { if (el.hCross) el.hCross.style.display = show ? '' : 'none'; }
