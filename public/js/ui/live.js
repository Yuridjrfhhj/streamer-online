// Live: painel do streamer com a gameplay jogável, eventos e desafios do chat, resumo e assistir amigos.
import { G, S, on, emit } from '../core.js';
import { net } from '../net.js';
import { h, esc, panel, ui, act, toast, promptBox, delegate } from './ui.js';
import { sfx } from '../audio.js';
import { drawGame, drawLiveOverlay } from '../engine/gameplay.js';
import { drawSnap } from '../games/runner.js';
import { capture, resetCapture } from './capture.js';
import { GAME_BY_ID } from '/shared/games.js';
import { RULES } from '/shared/data.js';
import { money, compact } from '/shared/logic.js';

const chatBuf = [];
let pendingEvent = null;
const cds = {};
S.gsnap = new Map();

const GS_LABEL = { kill: 'abates', win: 'vitórias', goal: 'gols', collect: 'coletas', boss: 'chefes derrotados', streak: 'sequências', hit: 'acertos', death: 'mortes', epic: 'jogadas épicas' };

function lineHtml(l) {
  const name = l.u ? `<b style="color:${esc(l.c || '#c9b6ff')}">${l.k === 'real' ? '<span class="badge">AMIGO</span>' : ''}${esc(l.u)}</b>${l.k === 'msg' || l.k === 'real' || l.k === 'don' ? ':' : ''} ` : '';
  const amt = l.k === 'don' ? `<b class="good">${money(l.a)}</b> — ` : '';
  return `<div class="cl ${l.k}">${l.k === 'don' ? '💸 ' : l.k === 'sub' ? '⭐ ' : ''}${name}${amt}${esc(l.m)}</div>`;
}

const fmtTime = s => { s = Math.floor(s); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0'); };

const ACTIONS = [
  ['chat', '💬', 'Conversar', 'Aumenta o hype'], ['joke', '😂', 'Contar piada', 'Pode dar certo...'], ['follow', '💜', 'Pedir follow', 'Mais seguidores por 30s'],
  ['thanks', '🙏', 'Agradecer', 'Após doações'], ['giveaway', '🎁', 'Sorteio', 'Custa dinheiro, lota o chat'], ['snack', '🍫', 'Lanchar', 'Come/bebe da mochila'],
];

// "Minha live" no celular: acompanha a transmissão quando você está longe do PC
export function liveDashboardHtml() {
  const L = S.live || {};
  return `<div class="live-wrap"><div class="live-left">
      <div class="row wrap lv-tags"><span class="chip live">● AO VIVO</span><span class="chip" id="lvViewers">👁 ${compact(L.v || 0)}</span><span class="chip" id="lvTime">${fmtTime(L.sec || 0)}</span>
        <span class="small muted grow">${esc(GAME_BY_ID[L.game]?.name || '')}</span></div>
      <div id="lvEvent" class="lv-event-inline">${eventHtml()}</div>
      <div id="lvChal">${chalHtml(L)}</div>
      <div class="stat-row" id="lvStats" style="margin:0">${statsHtml(L)}</div>
      <div><div class="row small"><b>Hype do chat</b><span class="grow"></span><span id="lvHypeTxt" class="muted"></span></div><div class="hype"><i id="lvHype" style="width:${Math.min(100, (L.hype || 0.5) * 50)}%"></i></div></div>
      <div class="live-actions">${ACTIONS.map(([k, e, n, d]) => `<button class="btn" data-act="la" data-k="${k}" title="${d}"><span class="e">${e}</span>${n}<span class="cdbar" id="cd_${k}"></span></button>`).join('')}</div>
      <div class="row wrap"><span class="grow"></span><button class="btn danger" data-act="stop">⏹ Encerrar live</button></div>
      <div id="lvWarns" class="small">${warnsHtml(L)}</div>
    </div>
    <div class="live-chat"><div class="lines" id="lvChat">${chatBuf.map(lineHtml).join('')}</div></div></div>`;
}

export function statsHtml(L) {
  const g = L.g || { f: 0, s: 0, d: 0, ads: 0, sp: 0 };
  return `<div class="stat"><div class="l">Seguidores</div><div class="v">${compact(L.f ?? S.me.ch.followers)}</div><div class="small good">+${g.f} nesta live</div></div>
    <div class="stat"><div class="l">Inscritos</div><div class="v">${compact(L.s ?? S.me.ch.subs)}</div><div class="small good">+${g.s}</div></div>
    <div class="stat"><div class="l">Ganhos da live</div><div class="v good">${money(g.d + g.ads + (g.sm || 0) + (g.sp || 0))}</div><div class="small muted">doações ${money(g.d)}</div></div>
    <div class="stat"><div class="l">Qualidade</div><div class="v">${Math.round((L.q || 0) * 100)}%</div><div class="small muted">jogo: ${esc(L.perf || '-')}</div></div>`;
}
export function warnsHtml(L) {
  const chatting = L.game && GAME_BY_ID[L.game] && GAME_BY_ID[L.game].noGame;
  return (L.idle ? `<div class="warn">${chatting ? '💬 O chat está sem atenção: converse com eles ou abra um jogo.' : '🎮 Você parou de jogar: o chat quer ação! Volte para o jogo.'}</div>` : '') +
    (L.warns || []).map(w => `<div class="warn">⚠️ ${esc(w)}</div>`).join('') +
    (L.afk ? '<div class="bad">😴 Você está longe do PC: o público está indo embora!</div>' : '');
}
export function chalHtml(L) {
  const c = L.ch;
  if (!c) return '';
  return `<div class="chal"><div class="row"><b>🎯 Desafio do chat:</b><span class="grow">${esc(c.text)}</span><b>${c.got}/${c.need}</b><span class="chip">${c.left}s</span></div>
    <div class="hype"><i style="width:${Math.min(100, c.got / c.need * 100)}%"></i></div></div>`;
}
function eventHtml() {
  const ev = pendingEvent;
  if (!ev) return '';
  const left = Math.max(0, (ev.until - performance.now()) / 1000);
  return `<div class="event-card"><div class="t">💬 ${esc(ev.text)}</div><div class="row wrap">${ev.opts.map(([k, l], i) => `<button class="btn small ${i === 0 ? 'primary' : ''}" data-act="ev" data-k="${k}"><span class="kbd">${i + 1}</span> ${esc(l)}</button>`).join('')}</div><div class="tm"><i style="width:${left / ev.ttl * 100}%"></i></div></div>`;
}

export function liveHandlers() {
  return {
    la: d => {
      act(net.call('liveAction', { k: d.k })).then(r => {
        if (!r) return;
        if (r.msg) toast(r.msg, 'info', 2500);
        cds[d.k] = { t0: performance.now(), dur: r.cd * 1000 };
      });
    },
    ev: d => answerEvent(d.k),
    stop: () => stopLive(),
  };
}

export async function stopLive() {
  const others = S.lives.filter(l => l.id !== S.myId);
  if (!others.length) { act(net.call('liveStop', {})); return; }
  const p = panel('Encerrar live', `<p class="muted">Quer fazer uma <b>raid</b>? Seus espectadores vão para a live de um amigo!</p>
    <div class="list">${others.map(l => `<div class="li"><div class="grow"><div class="t">${esc(l.name)}</div><div class="small muted">${esc(GAME_BY_ID[l.game]?.name || '')} • ${l.v} 👁${l.srv ? ` • Servidor ${l.srv}` : ''}</div></div><button class="btn small primary" data-act="raid" data-id="${l.id}">🚀 Raid</button></div>`).join('')}</div>
    <div class="sep"></div><button class="btn danger block" data-act="just">Só encerrar</button>`, { name: 'endlive', keep: true, width: 480 });
  delegate(p.body, {
    raid: d => { p.close(); act(net.call('liveStop', { raid: d.id })); },
    just: () => { p.close(); act(net.call('liveStop', {})); },
  });
}

export function hasPendingEvent() { return !!pendingEvent; }
// usados pelo jogo 3D para mostrar o chat e os eventos em cima da gameplay
export function liveTailHtml(n) { return chatBuf.slice(-n).map(lineHtml).join(''); }
export function eventBoxHtml() { return eventHtml(); }
export function chatLinesHtml() { return chatBuf.map(lineHtml).join(''); }

function answerEvent(k) {
  if (!pendingEvent) return;
  const id = pendingEvent.id;
  pendingEvent = null;
  refreshEvent();
  act(net.call('liveEvent', { id, k }));
}

function refreshEvent() {
  const box = document.getElementById('lvEvent');
  if (box) box.innerHTML = eventHtml();
  if (G.fvRunning) G.fvRunning.renderEvent();
  const fl = document.getElementById('evFloat');
  if (pendingEvent && !ui.isOpen('computer')) {
    if (!fl) document.body.appendChild(h(`<div class="event-float" id="evFloat">${eventHtml()}</div>`));
    else fl.innerHTML = eventHtml();
  } else if (fl) fl.remove();
}

// ---------------------------------------------------------------- mensagens do servidor
export function initLive() {
  on('msg:live', m => {
    const first = !S.live;
    S.live = m;
    if (first) emit('live:change');
    for (const l of m.chat) {
      chatBuf.push(l);
      if (l.k === 'don') sfx('donation');
      else if (l.k === 'sub') sfx('ach');
      else if (l.k === 'fol' || l.k === 'raid') sfx('follow');
    }
    while (chatBuf.length > 120) chatBuf.shift();
    const box = document.getElementById('lvChat');
    if (box) {
      const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      box.insertAdjacentHTML('beforeend', m.chat.map(lineHtml).join(''));
      while (box.children.length > 120) box.firstChild.remove();
      if (atBottom) box.scrollTop = box.scrollHeight;
    }
    const set = (id, v, html) => { const e = document.getElementById(id); if (e) e[html ? 'innerHTML' : 'textContent'] = v; };
    set('lvViewers', '👁 ' + compact(m.v));
    set('lvTime', fmtTime(m.sec));
    set('lvStats', statsHtml(m), true);
    set('lvWarns', warnsHtml(m), true);
    set('lvChal', chalHtml(m), true);
    set('lvHypeTxt', m.hype > 1.3 ? '🔥 em chamas' : m.hype > 0.9 ? 'animado' : m.hype > 0.45 ? 'normal' : 'morno');
    const hy = document.getElementById('lvHype');
    if (hy) hy.style.width = Math.min(100, m.hype * 50) + '%';
    updateMini();
    emit('live:update');
  });
  on('msg:liveEvent', m => {
    pendingEvent = { ...m.ev, until: performance.now() + m.ev.ttl * 1000 };
    sfx('note');
    refreshEvent();
  });
  on('msg:liveEventEnd', m => {
    if (pendingEvent && pendingEvent.id === m.id) pendingEvent = null;
    refreshEvent();
    if (m.msg) toast(m.msg, 'info', 2600);
    if (m.launch) emit('pc:launch', m.launch);
  });
  on('msg:liveEnd', m => {
    S.live = null;
    emit('live:change');
    pendingEvent = null;
    refreshEvent();
    chatBuf.length = 0;
    updateMini();
    resetCapture();
    const s = m.summary;
    const total = s.d + s.ads + (s.sm ?? s.s * RULES.subPay) + (s.sponsor || 0);
    const gs = Object.entries(s.gs || {}).filter(([k, v]) => GS_LABEL[k] && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const p = panel('🎬 Live encerrada!', `<div class="stat-row">
        <div class="stat"><div class="l">Duração</div><div class="v">${Math.floor(s.minutes / 60)}h${String(s.minutes % 60).padStart(2, '0')}</div></div>
        <div class="stat"><div class="l">Pico</div><div class="v">${s.peak} 👁</div></div>
        <div class="stat"><div class="l">Novos seguidores</div><div class="v good">+${s.f}</div></div>
        <div class="stat"><div class="l">Novos inscritos</div><div class="v good">+${s.s}</div></div></div>
      ${gs.length ? `<div class="hint" style="margin-bottom:12px">🎮 Destaques da gameplay: ${gs.map(([k, v]) => `<b>${v}</b> ${GS_LABEL[k]}`).join(' • ')}</div>` : ''}
      <div class="kv"><span class="k">Doações</span><span>${money(s.d)}</span><span class="k">Anúncios</span><span>${money(s.ads)}</span><span class="k">Inscrições</span><span>${money(s.sm ?? s.s * RULES.subPay)}</span><span class="k">Patrocínio</span><span>${money(s.sponsor || 0)}</span><span class="k"><b>Total</b></span><span><b class="good">${money(total)}</b></span></div>
      ${s.raid ? `<div class="hint" style="margin-top:12px">🚀 Você fez uma raid para ${esc(s.raid)}!</div>` : ''}
      <button class="btn primary block" style="margin-top:14px" data-act="ok">Fechar</button>`, { name: 'summary', keep: true, width: 560 });
    delegate(p.body, { ok: () => p.close() });
    sfx('ach');
  });
  on('msg:gs', m => {
    try { S.gsnap.set(m.id, { g: m.g, s: JSON.parse(m.s), at: performance.now() }); } catch { /* snapshot inválido */ }
  });
  on('msg:watch', m => onWatch(m));
  on('msg:watchEnd', m => {
    if (watching && watching.id === m.id) {
      toast(m.raid ? '🚀 A live acabou com uma raid!' : 'A live terminou.', 'info');
      ui.closeName('watch');
      if (m.raid && S.lives.some(l => l.id === m.raid)) setTimeout(() => openWatch(m.raid), 600);
    }
  });
  on('key', code => {
    if (pendingEvent && /^Digit[1-3]$/.test(code)) {
      const o = pendingEvent.opts[+code.slice(5) - 1];
      if (o) answerEvent(o[0]);
    }
  });
  requestAnimationFrame(drawLoop);
  setInterval(() => {
    if (pendingEvent && performance.now() > pendingEvent.until) { pendingEvent = null; refreshEvent(); }
    else if (pendingEvent) {
      const bar = document.querySelector('#gwEvent .tm i, #lvEvent .tm i, #evFloat .tm i');
      if (bar) bar.style.width = Math.max(0, (pendingEvent.until - performance.now()) / (pendingEvent.ttl * 1000) * 100) + '%';
    }
    for (const [k, c] of Object.entries(cds)) {
      const e = document.getElementById('cd_' + k);
      const left = 1 - (performance.now() - c.t0) / c.dur;
      if (e) e.style.width = Math.max(0, left * 100) + '%';
      if (left <= 0) delete cds[k];
    }
  }, 250);
  on('ui:change', () => { refreshEvent(); updateMini(); });
}

// ---------------------------------------------------------------- mini painel fora do PC
function updateMini() {
  const box = document.getElementById('liveMini');
  if (!box) return;
  const show = S.me && S.me.liveOn && S.live && !ui.isOpen('computer');
  box.classList.toggle('hidden', !show);
  if (!show) return;
  const L = S.live;
  box.innerHTML = `<div class="head"><span>🔴 AO VIVO • ${compact(L.v)} 👁</span><span class="small muted">${fmtTime(L.sec)}</span></div>
    ${L.afk ? '<div class="bad small">Volte para o PC! O público está saindo.</div>' : ''}
    <div class="hype"><i style="width:${Math.min(100, L.hype * 50)}%"></i></div>
    <div class="lines">${chatBuf.slice(-7).map(lineHtml).join('')}</div>`;
}

// ---------------------------------------------------------------- assistir amigos
let watching = null;
export async function openWatch(id) {
  const r = await act(net.call('watch', { id }));
  if (!r) return;
  ui.closeName('watch');
  watching = { id, game: r.game, v: r.v, title: r.title, following: r.following, name: r.name, look: r.look };
  const p = panel(`📺 ${esc(r.name)} — ao vivo`, `<div class="live-wrap">
      <div class="live-left"><div class="row wrap lv-tags"><span class="chip live">● AO VIVO</span><span class="chip" id="wViewers">👁 ${r.v}</span></div>
        <div class="live-video"><canvas id="watchCanvas" width="640" height="360"></canvas></div>
        <div><b id="wTitle">${esc(r.title)}</b><div class="small muted" id="wGame">${esc(GAME_BY_ID[r.game]?.name || '')} • ${compact(r.f)} seguidores</div></div>
        <div class="row wrap"><button class="btn ${r.following ? '' : 'primary'}" data-act="follow" id="wFollow">${r.following ? '💜 Seguindo' : '💜 Seguir'}</button>
          <button class="btn" data-act="sub">⭐ Inscrever-se (${money(RULES.subPrice)})</button><button class="btn good" data-act="donate">💸 Doar</button></div>
        <div class="small muted">Você está vendo a tela do streamer ao vivo. Suas mensagens aparecem destacadas no chat dele e as doações vão direto para a conta.</div></div>
      <div class="live-chat"><div class="lines" id="wChat">${r.chat.map(lineHtml).join('')}</div>
        <form id="wForm"><input class="input" id="wMsg" maxlength="140" placeholder="Mande uma mensagem no chat..."><button class="btn primary">Enviar</button></form></div></div>`,
  { name: 'watch', keep: true, width: 1100, onClose: () => { watching = null; net.call('unwatch').catch(() => {}); } });
  const box = p.body.querySelector('#wChat');
  box.scrollTop = box.scrollHeight;
  p.body.querySelector('#wForm').addEventListener('submit', e => {
    e.preventDefault();
    const inp = p.body.querySelector('#wMsg');
    const t = inp.value.trim();
    if (!t) return;
    inp.value = '';
    act(net.call('liveChat', { id, text: t }));
  });
  delegate(p.body, {
    follow: async () => {
      const f = await act(net.call('follow', { id }));
      if (f === undefined) return;
      watching && (watching.following = f);
      const b = document.getElementById('wFollow');
      if (b) { b.textContent = f ? '💜 Seguindo' : '💜 Seguir'; b.classList.toggle('primary', !f); }
      if (f) sfx('follow');
    },
    sub: () => act(net.call('sub', { id }), `⭐ Você se inscreveu no canal de ${r.name}!`),
    donate: async () => {
      const v = await promptBox(`Doar para ${r.name}`, [{ label: 'Valor (R$)', type: 'number', value: 10, min: 1 }, { label: 'Mensagem', value: 'Salve! 🔥', maxlength: 100 }], 'Doar');
      if (v) act(net.call('donate', { id, amount: +v[0], msg: v[1] }), '💸 Doação enviada!').then(x => x && sfx('cash'));
    },
  });
}

function onWatch(m) {
  if (!watching || watching.id !== m.id) return;
  watching.v = m.v; watching.game = m.game;
  const v = document.getElementById('wViewers');
  if (v) v.textContent = '👁 ' + compact(m.v);
  const g = document.getElementById('wGame');
  if (g) g.textContent = `${GAME_BY_ID[m.game]?.name || ''} • ${compact(m.f)} seguidores`;
  const box = document.getElementById('wChat');
  if (box && m.chat.length) {
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.insertAdjacentHTML('beforeend', m.chat.map(lineHtml).join(''));
    while (box.children.length > 120) box.firstChild.remove();
    if (atBottom) box.scrollTop = box.scrollHeight;
  }
}

// gameplay de um jogador (a minha, ou o snapshot recente de outro) ou animação genérica
export function drawRemoteGame(x, w, h, id, gameId, t, scale = 1) {
  const sn = S.gsnap.get(id);
  if (sn && performance.now() - sn.at < 4000) { drawSnap(x, sn.g, sn.s, t, scale); return true; }
  drawGame(x, w, h, gameId, t);
  return false;
}

// ---------------------------------------------------------------- quem assiste
// a câmera aparece por cima da gameplay? (o streamer pode esconder, e as outras cenas já mostram tudo)
export function camOnFor(id) {
  const sn = S.gsnap.get(id);
  if (!sn || !sn.s) return true;
  return sn.s.cm !== 0 && (!sn.s.sc || sn.s.sc === 'tela');
}

function drawLoop() {
  requestAnimationFrame(drawLoop);
  const wc = document.getElementById('watchCanvas');
  if (wc && watching) {
    const x = wc.getContext('2d');
    const real = drawRemoteGame(x, wc.width, wc.height, watching.id, watching.game, G.time);
    drawLiveOverlay(x, wc.width, wc.height, { v: watching.v, cam: camOnFor(watching.id), badge: false, skin: watching.look?.skin, shirt: watching.look?.shirt });
    if (!real) { x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, wc.height - 34, wc.width, 34); x.fillStyle = '#fff'; x.font = '600 14px Segoe UI'; x.textAlign = 'center'; x.fillText('O streamer está longe do PC ou pausou o jogo...', wc.width / 2, wc.height - 13); x.textAlign = 'left'; }
  }
}
