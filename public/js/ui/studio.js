// Estúdio Live: o programa que transmite a tela. Abre, inicia a transmissão e pronto: ele captura a tela,
// a câmera e o microfone, e identifica sozinho o jogo que está rodando. Sem jogo aberto, a live é "Só conversando".
import { S, gameMinute } from '../core.js';
import { net } from '../net.js';
import { esc, act } from './ui.js';
import { sfx } from '../audio.js';
import { capture, detectedGame, deskSnap } from './capture.js';
import { drawDeskSnap } from '../games/desk.js';
import { chatLinesHtml, liveHandlers, stopLive, eventBoxHtml, statsHtml, warnsHtml, chalHtml } from './live.js';
import { ITEMS } from '/shared/items.js';
import { GAME_BY_ID } from '/shared/games.js';
import { NET_PLANS } from '/shared/data.js';
import { pcStats, setupFor, setupMissing, decorScore, streamQuality, compact, clock } from '/shared/logic.js';

const SCENES = [['tela', '🖥️', 'Tela + câmera'], ['camera', '📷', 'Só a câmera'], ['brb', '☕', 'Volto já']];
const ACTIONS = [['chat', '💬', 'Conversar'], ['joke', '😂', 'Piada'], ['follow', '💜', 'Pedir follow'], ['thanks', '🙏', 'Agradecer'], ['giveaway', '🎁', 'Sorteio'], ['snack', '🍫', 'Lanchar']];
const fl = { perf: 'Jogo no PC', net: 'Internet', enc: 'Codificação', audio: 'Áudio', video: 'Câmera e luz', scene: 'Cenário', periph: 'Periféricos', needs: 'Seu estado' };
const fmt = s => { s = Math.floor(s); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(v => String(v).padStart(2, '0')).join(':'); };

function deviceName(placed, pc, cat) {
  let best = null;
  for (const it of placed) {
    const d = ITEMS[it.id];
    if (!d || d.cat !== cat || it.uid === pc.uid) continue;
    if (Math.hypot(it.x - pc.x, it.z - pc.z) > 2.6) continue;
    if (!best || (d.tier || 0) > (best.tier || 0)) best = d;
  }
  return best ? best.name : null;
}

export const studioApp = {
  id: 'studio', name: 'Estúdio Live', icon: '⏺️', color: '#e0254a', where: ['pc'], noPad: true, win: { w: 1280, h: 800 }, events: ['live:change'],
  render(el, ctx) {
    const me = S.me;
    const pc = me.placed.find(x => x.uid === ctx.pc);
    if (!pc) { el.innerHTML = '<div class="empty">Computador não encontrado.</div>'; return {}; }
    const live = me.liveOn && S.live;
    const st = pcStats(pc);
    const setup = setupFor(me.placed, pc);
    const miss = setupMissing(setup);
    const gameId = detectedGame();
    const game = GAME_BY_ID[gameId];
    const mic = deviceName(me.placed, pc, 'mic') || (setup.mic ? deviceName(me.placed, pc, 'headset') : null);
    const cam = deviceName(me.placed, pc, 'webcam');
    const micMuted = capture.micOff, camHidden = capture.camOff;
    const q = streamQuality({ stats: st, game, setup: { ...setup, mic: micMuted ? 0 : setup.mic, cam: camHidden ? 0 : setup.cam }, plan: me.net, needs: me.needs, decor: decorScore(me.placed) });
    const title = ctx.state.title ?? (live ? S.live.title : '') ?? '';
    const blocked = !st.complete ? 'O PC não está funcionando.' : miss.length ? `Falta ${miss.join(', ')} perto do PC.` : me.bank.cut ? 'Energia e internet cortadas.' : '';
    el.innerHTML = `<div class="sd">
      <div class="sd-main">
        <div class="sd-preview"><canvas id="studioCv" width="960" height="540"></canvas>
          <div class="sd-tag">${live ? '<b class="on">● AO VIVO</b>' : '<b>PRÉVIA</b>'}<span id="sdSource"></span></div>
          <div id="lvEvent" class="lv-event">${eventBoxHtml()}</div></div>
        <div class="sd-docks">
          <section class="sd-dock"><h5>Cenas</h5>${SCENES.map(([k, i, n]) => `<button class="sd-li ${capture.scene === k ? 'on' : ''}" data-act="scene" data-k="${k}" ${k === 'camera' && !setup.cam ? 'disabled title="Você precisa de uma câmera"' : ''}><span>${i}</span>${n}</button>`).join('')}</section>
          <section class="sd-dock"><h5>Fontes</h5>
            <div class="sd-src"><span>🖥️</span><div class="grow">Captura de tela<small id="sdDetect">${game.noGame ? 'Nenhum jogo rodando' : `Jogo detectado: ${esc(game.name)}`}</small></div></div>
            <div class="sd-src"><span>📷</span><div class="grow">Câmera<small>${cam ? esc(cam) : 'Nenhuma perto do PC'}</small></div>${cam ? `<button class="sd-eye ${camHidden ? 'off' : ''}" data-act="cam" title="Mostrar ou esconder">${camHidden ? '🚫' : '👁️'}</button>` : ''}</div>
            <div class="sd-src"><span>🎙️</span><div class="grow">Microfone<small>${mic ? esc(mic) : 'Nenhum perto do PC'}</small></div>${mic ? `<button class="sd-eye ${micMuted ? 'off' : ''}" data-act="mic" title="Ligar ou mutar">${micMuted ? '🔇' : '🔊'}</button>` : ''}</div>
          </section>
          <section class="sd-dock"><h5>Áudio</h5>
            <div class="sd-vu"><label>Microfone${micMuted || !mic ? ' (mudo)' : ''}</label><div class="vu"><i id="vuMic"></i></div></div>
            <div class="sd-vu"><label>Som do PC</label><div class="vu"><i id="vuPc"></i></div></div>
            <div class="sd-vu sd-cat"><label>Categoria da live</label><b id="sdCat">${esc(game.name)}</b><small>Muda sozinha quando você abre ou fecha um jogo.</small></div>
          </section>
          <section class="sd-dock sd-ctrl"><h5>Controles</h5>
            ${live ? '<button class="btn danger block" data-act="stop">⏹ Encerrar transmissão</button>' : `<button class="btn sd-go block" data-act="start" ${blocked ? 'disabled' : ''}>⏺ Iniciar transmissão</button>`}
            ${blocked && !live ? `<div class="bad small">${esc(blocked)}</div>` : ''}
            <label class="small muted">Título da live</label>
            <input class="input" id="sdTitle" data-change="title" maxlength="60" placeholder="Live de ${esc(me.name)}" value="${esc(title)}">
          </section>
        </div>
      </div>
      <aside class="sd-side">
        ${live ? `
          <div class="sd-stats" id="lvStats">${statsHtml(S.live)}</div>
          <div class="sd-hype"><div class="row small"><b>Hype do chat</b><span class="grow"></span><span id="lvHypeTxt" class="muted"></span></div><div class="hype"><i id="lvHype" style="width:${Math.min(100, (S.live.hype || 0.5) * 50)}%"></i></div></div>
          <div id="lvChal">${chalHtml(S.live)}</div>
          <div class="sd-acts">${ACTIONS.map(([k, i, n]) => `<button class="btn small" data-act="la" data-k="${k}"><span>${i}</span>${n}<span class="cdbar" id="cd_${k}"></span></button>`).join('')}</div>
          <div class="sd-chat lines" id="lvChat">${chatLinesHtml()}</div>
          <div id="lvWarns" class="small sd-warn">${warnsHtml(S.live)}</div>`
    : `<h5>Antes de entrar ao vivo</h5>
          <div class="sd-q"><b>${Math.round(q.q * 100)}%</b><span class="muted small">qualidade da transmissão com o que está aberto agora</span></div>
          <div class="qbars">${Object.entries(q.f).map(([k, v]) => `<div class="qbar"><div class="row"><span class="grow">${fl[k] || k}</span><b>${Math.round(v * 100)}%</b></div><div class="bar"><i style="width:${Math.min(100, v * 85)}%"></i></div></div>`).join('')}</div>
          ${q.warns.length ? `<div class="sep"></div>${q.warns.map(w => `<div class="warn small">⚠️ ${esc(w)}</div>`).join('')}` : ''}
          <div class="sep"></div>
          <p class="small muted">A transmissão começa em <b>Só conversando</b>. Quando quiser jogar, é só abrir um jogo pelo Vapor: o Estúdio identifica sozinho e a live muda de categoria. Fechou o jogo, volta a ser só conversa.</p>`}
      </aside>
      <footer class="sd-status">
        <span id="sdLive">${live ? `<b class="on">● AO VIVO</b> ${fmt(S.live.sec || 0)}` : 'Fora do ar'}</span>
        <span id="sdView">👁 ${live ? compact(S.live.v) : 0}</span><span id="sdCpu"></span><span id="sdBit"></span><span id="sdFps"></span>
        <span class="grow"></span><span id="sdClock"></span>
      </footer></div>`;
    const chat = el.querySelector('#lvChat');
    if (chat) chat.scrollTop = chat.scrollHeight;
    const toggle = (k, field) => {
      capture[k] = !capture[k];
      if (S.me.liveOn) act(net.call('liveSet', { [field]: capture[k] }));
      ctx.rerender();
    };
    return {
      ...liveHandlers(),
      start: async () => {
        const t = el.querySelector('#sdTitle')?.value || '';
        ctx.state.title = t;
        const r = await act(net.call('liveStart', { pc: pc.uid, game: detectedGame(), title: t, micOff: capture.micOff, camOff: capture.camOff, scene: capture.scene }), '🔴 Você está AO VIVO! A tela já está sendo transmitida.');
        if (r) sfx('ach');
      },
      stop: () => stopLive(),
      scene: d => {
        capture.scene = d.k;
        if (S.me.liveOn) act(net.call('liveSet', { scene: d.k }));
        ctx.rerender();
      },
      mic: () => toggle('micOff', 'micOff'),
      cam: () => toggle('camOff', 'camOff'),
      title: v => {
        ctx.state.title = v;
        clearTimeout(ctx.titleT);
        if (S.me.liveOn) ctx.titleT = setTimeout(() => net.call('liveSet', { title: v }).catch(() => {}), 700);
      },
    };
  },
};

// ---------------------------------------------------------------- prévia, medidores e barra de status
let lastT = 0;
function loop() {
  const cv = document.getElementById('studioCv');
  if (!cv || !cv.offsetParent || !S.me) return;
  const t = performance.now() / 1000;
  const x = cv.getContext('2d');
  x.save();
  x.setTransform(cv.width / 640, 0, 0, cv.height / 360, 0, 0);
  const fg = capture.foreground;
  if (capture.scene === 'tela' && fg && fg.canvas) x.drawImage(fg.canvas, 0, 0, 640, 360);
  else drawDeskSnap(x, deskSnap(), t, cv);
  x.restore();
  // câmera por cima da captura, como na live
  if (capture.scene === 'tela' && S.me.look && !capture.camOff && camExists()) {
    const cw = cv.width * 0.2, ch = cw * 0.75, cx = cv.width - cw - 14, cy = cv.height - ch - 14;
    x.fillStyle = '#2a2340'; x.fillRect(cx, cy, cw, ch);
    x.fillStyle = S.me.look.skin; x.beginPath(); x.arc(cx + cw / 2, cy + ch * 0.45, ch * 0.25, 0, 7); x.fill();
    x.fillStyle = S.me.look.shirt; x.fillRect(cx + cw * 0.25, cy + ch * 0.72, cw * 0.5, ch * 0.28);
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(cx, cy, cw, ch);
  }
  // medidores de áudio
  const vu = (id, on, base) => {
    const e = document.getElementById(id);
    if (e) e.style.width = (on ? Math.min(100, base + Math.abs(Math.sin(t * 7.3)) * 24 + Math.random() * 18) : 0) + '%';
  };
  vu('vuMic', !capture.micOff && S.me.liveOn, 38);
  vu('vuPc', true, capture.running ? 42 : 14);

  if (t - lastT < 1) return;
  lastT = t;
  const set = (id, html) => { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  const pc = S.me.placed.find(i => i.uid === capture.pc);
  const L = S.me.liveOn && S.live;
  const g = GAME_BY_ID[detectedGame()];
  set('sdSource', g.noGame ? 'Área de trabalho' : esc(g.name));
  set('sdDetect', g.noGame ? 'Nenhum jogo rodando' : `Jogo detectado: ${esc(g.name)}`);
  set('sdCat', esc(g.name));
  set('sdLive', L ? `<b class="on">● AO VIVO</b> ${fmt(L.sec || 0)}` : 'Fora do ar');
  set('sdView', `👁 ${L ? compact(L.v) : 0}`);
  set('sdClock', clock(gameMinute()).str);
  const stats = pc ? pcStats(pc) : null;
  const plan = NET_PLANS[S.me.net] || NET_PLANS[0];
  if (stats) {
    const need = (g.cpu * 0.7) + (L ? 8 : 0);
    const cpu = Math.min(99, Math.round(need / Math.max(1, stats.cpu) * 100 * (0.9 + Math.random() * 0.2)) + 4);
    set('sdCpu', `CPU ${cpu}%`);
  }
  const kbps = Math.min(plan.up * 780, 8000);
  set('sdBit', L ? `${Math.round(kbps * (0.93 + Math.random() * 0.1)).toLocaleString('pt-BR')} kb/s` : 'Parado');
  set('sdFps', `${plan.up < 5 ? 30 : 60} FPS`);
}
function camExists() {
  const pc = S.me.placed.find(i => i.uid === capture.pc);
  return !!(pc && setupFor(S.me.placed, pc).cam);
}
setInterval(loop, 90);
