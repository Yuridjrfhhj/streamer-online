// Computador do jogo (StreamOS): área de trabalho, menu iniciar, barra de tarefas e janelas de verdade
// (arrastar, redimensionar, minimizar, maximizar, várias abertas ao mesmo tempo).
import { S, on, gameMinute } from '../core.js';
import { net } from '../net.js';
import { h, esc, ui, toast } from './ui.js';
import { appById, mountApp } from './apps.js';
import { SITES } from './browser.js';
import { appIcon, osLogo } from './icons.js';
import { GameHost } from './gamewin.js';
import { capture } from './capture.js';
import { is3dGame } from '../games/runner.js';
import { monitorDisplay } from './monitor.js';
import { pcFocus } from './pcfocus.js';
import { monitorFor } from '../engine/screens.js';
import { clock, money, pcStats, gamePerf, setupFor } from '/shared/logic.js';
import { GAME_BY_ID, GAMES } from '/shared/games.js';
import { PROGRAMS, PROGRAM_BY_ID } from '/shared/software.js';
import { NET_PLANS } from '/shared/data.js';
import { touch } from '../player/touchstate.js';
import { standUp } from '../player/controller.js';
import { requestLock } from '../player/input.js';
import { sfx } from '../audio.js';

const appStates = {};

// O que já vem no computador. Os programas e os jogos aparecem depois de instalados;
// os sites nunca viram ícone: só abrem pelo Navegador (ou pela busca do menu iniciar).
const BUILTIN = [
  { key: 'trash', name: 'Lixeira', icon: 'trash', app: 'trash' },
  { key: 'sys', name: 'Este Computador', icon: 'sys', app: 'sys' },
  { key: 'browser', name: 'Navegador', icon: 'browser', app: 'browser' },
  { key: 'settings', name: 'Configurações', icon: 'settings', app: 'settings' },
];
const PROGRAM_ENTRIES = PROGRAMS.map(a => ({ key: a.id, name: a.name, icon: a.icon, app: a.id, program: true }));
const GAME_ICON = { golaco: 'golaco', tirocerto: 'tirocerto', craque: 'craque', pistaquente: 'pistaquente', fortim: 'fortim', ultimasaida: 'ultimasaida', maremansa: 'maremansa', tropeco: 'tropeco', cascoduro: 'cascoduro', nevesolta: 'nevesolta', orbitazero: 'orbitazero' };
const GAME_ENTRIES = GAMES.map(g => ({ key: g.id, name: g.name, icon: GAME_ICON[g.id] || 'game', game: g.id }));
const PINNED = ['browser', 'sys', 'vapor', 'studio'];
const ICON_OF = { browser: 'browser', vapor: 'vapor', studio: 'studio', sys: 'sys', trash: 'trash', jobs: 'jobs', crypto: 'crypto', settings: 'settings' };
const smallScreen = () => matchMedia('(max-width: 900px), (max-height: 520px)').matches;

// O PC continua ligado quando a pessoa levanta: janelas e jogos seguem abertos até voltar ou desligar.
let session = null;
export const pcSession = () => session;

export function openComputer(P, pc) {
  if (session && session.uid === pc.uid) { session.resume(); return session.entry(); }
  if (session) session.shutdown();
  const fullPc = () => S.me.placed.find(x => x.uid === pc.uid) || pc;
  let monId = setupFor(S.me.placed, fullPc()).monId;
  const isInstalled = id => { const d = fullPc().d; return !!(d && d.apps && d.apps[id]); };
  const hasGame = id => { const d = fullPc().d; return !!(d && d.games && d.games[id]); };
  // sites também aparecem na busca do menu iniciar, mas abrem no Navegador
  const SITE_ENTRIES = Object.entries(SITES).filter(([k]) => k !== 'home').map(([k, s]) => ({ key: 'site:' + k, name: s.title, fav: s.fav, site: k }));
  const entries = () => [...BUILTIN, ...PROGRAM_ENTRIES.filter(e => isInstalled(e.app)), ...GAME_ENTRIES.filter(e => hasGame(e.game))];
  const entryBy = key => [...BUILTIN, ...PROGRAM_ENTRIES, ...GAME_ENTRIES, ...SITE_ENTRIES].find(e => e.key === key);
  const el = h(`<div class="pc"><div class="mon" id="mon"><div class="mon-screen" id="monScreen"><div class="os boot" id="os">
      <div class="os-wall"><i class="ring"></i><i class="ring blur"></i></div>
      <div class="os-desk" id="osDesk"></div>
      <div class="os-wins" id="osWins"></div>
      <div class="os-start hidden" id="osStart">
        <div class="ss-search"><span>🔍</span><input id="ssQ" placeholder="Pesquise aplicativos e sites" spellcheck="false"></div>
        <div class="ss-t">Fixados</div>
        <div class="ss-grid" id="ssGrid"></div>
        <div class="ss-foot"><span class="ss-user"><i>${esc(S.me.name[0] || '?').toUpperCase()}</i>${esc(S.me.name)}</span><span class="ss-pow"><button class="ss-power" data-off title="Levanta e deixa tudo aberto">🚶 Levantar</button><button class="ss-power" data-poweroff title="Fecha tudo e desliga o PC">⏻ Desligar</button></span></div>
      </div>
      <div class="os-bar">
        <div class="os-widget" id="tbWidget" title="Seu saldo"><b id="tbMoney"></b><span class="chip live hidden" id="tbLive">● AO VIVO</span></div>
        <div class="os-center" id="tbCenter"></div>
        <div class="os-tray">
          <span class="tray-i" id="tbNet" title="">📶</span><span class="tray-i" title="Volume">🔊</span><span class="tray-t">POR</span>
          <div class="tray-clock"><b id="tbClock"></b><small id="tbDay"></small></div>
          <button class="tray-off" data-off title="Levantar do computador: o que estiver aberto continua aberto">🚶</button>
        </div>
      </div>
      <div class="os-bootscreen">${osLogo(84)}<div class="os-dots"><i></i><i></i><i></i><i></i><i></i></div></div>
    </div><div class="mon-fx"></div></div><div class="mon-chin"><span class="mon-name"></span><i class="mon-led"></i></div><div class="mon-neck"></div><div class="mon-foot"></div></div>
    <svg width="0" height="0" style="position:absolute"><filter id="px2" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood x="1" y="1" width="1" height="1"/><feComposite width="2" height="2"/><feTile result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="1"/></filter><filter id="px3" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood x="1" y="1" width="1" height="1"/><feComposite width="3" height="3"/><feTile result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="1"/></filter></svg>
    </div>`);

  const wins = [];
  let zTop = 10;
  let focused = null;
  let cascade = 0;
  let display = null;

  // levantar: a tela sai da frente, mas o que está aberto continua rodando
  const onStand = () => {
    entry = null;
    for (const w of wins) if (w.host) { w.host.setFocus(false); w.host.setMinimized(true); }
    const keep = wins.length > 0;
    net.call('stand', { keep, pc: pc.uid }).catch(() => {});
    // a câmera se afasta do monitor e só então o jogador levanta
    pcFocus.leave(() => { standUp(); setTimeout(requestLock, 50); });
    if (!keep) shutdown();
  };
  let entry = ui.open(el, { name: 'computer', noEsc: true, onClose: onStand });

  function resume() {
    entry = ui.open(el, { name: 'computer', noEsc: true, onClose: onStand });
    monId = setupFor(S.me.placed, fullPc()).monId;
    applyMonitor();
    startFocus();
    for (const w of wins) if (w.host) w.host.setMinimized(w.min);
    focusWin(focused && wins.includes(focused) ? focused : topVisible());
    renderDesk();
  }

  // desligar de verdade: fecha tudo, e só aí o jogo sai da partida online
  function shutdown() {
    if (session !== me) return;
    session = null;
    if (entry) { const e = entry; entry = null; e.onClose = null; ui.close(e); net.call('stand').catch(() => {}); pcFocus.leave(() => { standUp(); setTimeout(requestLock, 50); }); }
    for (const w of [...wins]) destroyWin(w);
    offLaunch();
    window.__os = null;
    capture.windows = null;
    capture.pc = null;
    syncCapture();
    offMe();
    clearInterval(tm);
    window.removeEventListener('resize', applyMonitor);
    window.removeEventListener('keydown', onKey, true);
    net.call('pcOff').catch(() => {});
  }
  const me = { uid: pc.uid, resume, shutdown, entry: () => entry };
  session = me;
  const os = el.querySelector('#os');
  const layer = el.querySelector('#osWins');
  const center = el.querySelector('#tbCenter');
  const startEl = el.querySelector('#osStart');
  const ssGrid = el.querySelector('#ssGrid');
  const ssQ = el.querySelector('#ssQ');

  // ------------------------------------------------------------ o monitor da mesa
  function applyMonitor() {
    // com um monitor 3D na mesa, a tela do computador fica dentro dele (no celular continua ocupando tudo)
    const scr3d = !touch.on && monitorFor(pc.uid);
    display = monitorDisplay(monId, window.innerWidth, window.innerHeight, touch.on, scr3d ? scr3d.userData.screen.w / scr3d.userData.screen.h : 0);
    const d = display;
    el.classList.toggle('pc-3d', !!scr3d);
    const mon = el.querySelector('#mon'), screen = el.querySelector('#monScreen');
    el.classList.toggle('mon-full', !!d.full);
    el.dataset.panel = d.panel;
    el.dataset.cell = d.cell;
    mon.style.setProperty('--bz', `${d.inch >= 32 ? 4 : d.inch >= 27 ? 6 : d.inch >= 22 ? 10 : 16}px`);
    screen.style.width = d.rectW + 'px';
    screen.style.height = d.rectH + 'px';
    os.style.width = d.logicalW + 'px';
    os.style.height = d.logicalH + 'px';
    os.style.transform = d.k === 1 ? 'none' : `scale(${d.k})`;
    os.style.setProperty('--lh', d.logicalH / 100 + 'px');
    os.style.setProperty('--lw', d.logicalW / 100 + 'px');
    el.querySelector('.mon-name').textContent = `${d.inch}" • ${d.res[0]}×${d.res[1]} • ${d.hz} Hz`;
    for (const w of wins) if (w.host) { w.host.display = d; w.host.resize(); }
    if (scr3d && pcFocus.active) pcFocus.relayout({ w: d.rectW, h: d.rectH });
  }
  // a câmera vai da cabeça do jogador até a tela do monitor de verdade
  function startFocus() {
    if (!el.classList.contains('pc-3d')) return;
    if (!pcFocus.enter(pc.uid, el.querySelector('#monScreen'), { w: display.rectW, h: display.rectH })) { el.classList.remove('pc-3d'); applyMonitor(); }
  }
  applyMonitor();
  startFocus();
  window.addEventListener('resize', applyMonitor);

  // ------------------------------------------------------------ o que a live captura
  function syncCapture() {
    const games = wins.filter(w => w.gameId);
    capture.running = games.length ? games[games.length - 1].gameId : null;
    const front = focused && wins.includes(focused) && focused.gameId && !focused.min ? focused : null;
    capture.foreground = front ? { gameId: front.gameId, canvas: front.canvas || null } : null;
  }
  capture.pc = pc.uid;
  capture.windows = () => {
    const rect = os.getBoundingClientRect();
    const kx = 640 / (rect.width || 1), ky = 360 / (rect.height || 1);
    return wins.filter(w => !w.min).sort((a, b) => +a.el.style.zIndex - +b.el.style.zIndex).map(w => {
      const r = w.el.getBoundingClientRect();
      return [Math.round((r.left - rect.left) * kx), Math.round((r.top - rect.top) * ky), Math.round(r.width * kx), Math.round(r.height * ky), w.gameId ? 'game' : w.key, w.title, w === focused ? 1 : 0];
    });
  };

  // ------------------------------------------------------------ janelas
  function iconKey(w) { return w.icon; }

  function focusWin(w) {
    for (const o of wins) if (o.host && o !== w) o.host.setFocus(false);
    if (!w) { focused = null; layer.querySelectorAll('.oswin').forEach(n => n.classList.remove('active')); syncCapture(); renderBar(); return; }
    w.min = false;
    w.el.classList.remove('hidden');
    w.el.style.zIndex = ++zTop;
    focused = w;
    layer.querySelectorAll('.oswin').forEach(n => n.classList.toggle('active', n === w.el));
    if (w.host) { w.host.setMinimized(false); w.host.setFocus(true); }
    syncCapture();
    renderBar();
  }

  function topVisible() {
    return wins.filter(w => !w.min).sort((a, b) => +b.el.style.zIndex - +a.el.style.zIndex)[0] || null;
  }

  function minimizeWin(w) {
    w.min = true;
    w.el.classList.add('hidden');
    if (w.host) w.host.setMinimized(true);
    focusWin(topVisible());
  }

  function destroyWin(w) {
    const i = wins.indexOf(w);
    if (i >= 0) wins.splice(i, 1);
    try { if (w.mounted) w.mounted.destroy(); } catch (e) { console.error(e); }
    if (w.host) w.host.destroy();
    if (w.stop) w.stop();
    w.el.remove();
    syncCapture();
  }
  function closeWin(w) {
    destroyWin(w);
    focusWin(topVisible());
  }

  function makeWin({ key, title, icon, w: ww = 980, h: hh = 660, noPad = false, max = false, game = false, appAttr }) {
    const area = { w: os.clientWidth, h: os.clientHeight - 48 };
    const W = Math.min(ww, area.w - 20), H = Math.min(hh, area.h - 20);
    cascade = (cascade + 1) % 6;
    const x = Math.max(8, Math.min(area.w - W - 8, (area.w - W) / 2 - 70 + cascade * 26)), y = Math.max(6, Math.min(area.h - H - 6, (area.h - H) / 2 - 30 + cascade * 22));
    const n = h(`<div class="oswin ${game ? 'gamewin' : ''}" data-app="${esc(appAttr || key)}">
      <div class="oswin-h"><span class="oswin-i">${appIcon(icon, 16)}</span><span class="oswin-t">${esc(title)}</span>
        <div class="oswin-ctl"><button data-w="min" title="Minimizar">—</button><button data-w="max" title="Maximizar">▢</button><button data-w="x" class="cl" title="Fechar">✕</button></div></div>
      <div class="oswin-b ${noPad ? 'nopad' : 'scroll'}"></div>
      <i class="rs rs-e"></i><i class="rs rs-s"></i><i class="rs rs-se"></i></div>`);
    n.style.left = x + 'px'; n.style.top = y + 'px'; n.style.width = W + 'px'; n.style.height = H + 'px';
    layer.appendChild(n);
    const w = { key, title, icon, el: n, body: n.querySelector('.oswin-b'), min: false, max: false };
    if (max || smallScreen()) { w.max = true; n.classList.add('max'); }
    n.addEventListener('pointerdown', () => { if (focused !== w) focusWin(w); }, true);
    n.querySelector('.oswin-ctl').addEventListener('click', e => {
      const b = e.target.closest('[data-w]');
      if (!b) return;
      sfx('click');
      if (b.dataset.w === 'x') closeWin(w);
      else if (b.dataset.w === 'min') minimizeWin(w);
      else { w.max = !w.max; n.classList.toggle('max', w.max); }
    });
    bindDrag(w);
    wins.push(w);
    focusWin(w);
    return w;
  }

  function bindDrag(w) {
    const n = w.el;
    const head = n.querySelector('.oswin-h');
    head.addEventListener('dblclick', e => {
      if (e.target.closest('.oswin-ctl') || smallScreen()) return;
      w.max = !w.max;
      n.classList.toggle('max', w.max);
    });
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('.oswin-ctl') || smallScreen()) return;
      const r = n.getBoundingClientRect(), o = os.getBoundingClientRect();
      // a tela do monitor tem escala própria: tudo aqui é convertido para os pontos dela
      const k = display.k || 1;
      let ox = (e.clientX - r.left) / k;
      const oy = (e.clientY - r.top) / k;
      const oW = os.clientWidth, oH = os.clientHeight;
      head.setPointerCapture(e.pointerId);
      const move = ev => {
        if (w.max) {
          // arrastar uma janela maximizada volta ao tamanho normal, sob o ponteiro
          w.max = false;
          n.classList.remove('max');
          ox = Math.min(ox, n.offsetWidth - 150);
        }
        n.style.left = Math.max(-n.offsetWidth + 120, Math.min(oW - 120, (ev.clientX - o.left) / k - ox)) + 'px';
        n.style.top = Math.max(0, Math.min(oH - 90, (ev.clientY - o.top) / k - oy)) + 'px';
      };
      const up = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up); };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
      head.addEventListener('pointercancel', up);
    });
    for (const rs of n.querySelectorAll('.rs')) {
      rs.addEventListener('pointerdown', e => {
        if (w.max) return;
        e.preventDefault();
        e.stopPropagation();
        rs.setPointerCapture(e.pointerId);
        const sw = n.offsetWidth, sh = n.offsetHeight, sx = e.clientX, sy = e.clientY, k = display.k || 1;
        const horiz = !rs.classList.contains('rs-s'), vert = !rs.classList.contains('rs-e');
        const move = ev => {
          if (horiz) n.style.width = Math.max(420, sw + (ev.clientX - sx) / k) + 'px';
          if (vert) n.style.height = Math.max(280, sh + (ev.clientY - sy) / k) + 'px';
        };
        const up = () => { rs.removeEventListener('pointermove', move); rs.removeEventListener('pointerup', up); rs.removeEventListener('pointercancel', up); };
        rs.addEventListener('pointermove', move);
        rs.addEventListener('pointerup', up);
        rs.addEventListener('pointercancel', up);
      });
    }
  }

  // ------------------------------------------------------------ abrir programas
  function openApp(id, opt = {}) {
    const app = appById(id);
    if (!app) return null;
    // programa que não foi baixado: leva para o site de downloads
    if (PROGRAM_BY_ID[id] && !isInstalled(id)) {
      toast(`${PROGRAM_BY_ID[id].name} não está instalado. Baixe no site BaixaTudo.`, 'warn');
      return openApp('browser', { site: 'baixa' });
    }
    const ex = wins.find(w => w.key === id);
    const state = (appStates[id] ||= {});
    if (opt.site) state.pending = opt.site;
    if (opt.tab) state.tab = opt.tab;
    if (ex) {
      focusWin(ex);
      if (ex.mounted && ex.ctx) ex.ctx.rerender();
      return ex;
    }
    const size = app.win || {};
    const w = makeWin({ key: id, title: app.name, icon: ICON_OF[id] || 'sys', w: size.w, h: size.h, noPad: !!app.noPad, max: !!size.max });
    w.ctx = { where: 'pc', pc: pc.uid, plot: P.i, state, launch: launchGame, open: openApp };
    w.mounted = mountApp(w.body, app, w.ctx);
    return w;
  }

  function openEntry(e) {
    if (e.site) return openApp('browser', { site: e.site });
    if (e.game) return launchGame(e.game);
    return openApp(e.app);
  }

  function launchGame(gameId) {
    const g = GAME_BY_ID[gameId];
    if (!g) return null;
    const cur = fullPc();
    if (!cur.d || !cur.d.games || !cur.d.games[gameId]) {
      toast(`${g.name} não está instalado neste PC.${isInstalled('vapor') ? ' Instale pelo Vapor.' : ' Baixe o Vapor no site BaixaTudo.'}`, 'warn');
      openApp('vapor', { tab: 'lib' });
      return null;
    }
    const st = pcStats(cur);
    if (!st.complete) { toast('O PC precisa estar funcionando.', 'bad'); return null; }
    if (gamePerf(st, g).f <= 0) { toast(`Seu PC não roda ${g.name}. Melhore as peças!`, 'bad'); return null; }
    const key = 'game:' + gameId;
    const ex = wins.find(w => w.key === key);
    if (ex) { focusWin(ex); return ex; }
    if (is3dGame(gameId)) {
      // só um jogo 3D por vez, como num PC de verdade
      for (const o of wins.filter(x => x.host)) destroyWin(o);
      // janela 16:9 com a barra de título, que dá para mover, redimensionar e maximizar
      const area = { w: os.clientWidth - 20, h: os.clientHeight - 68 };
      const gw = Math.min(1120, area.w * 0.9, (area.h * 0.94 - 32) * 16 / 9);
      const w = makeWin({ key, title: g.name, icon: GAME_ICON[gameId] || 'game', w: Math.round(gw), h: Math.round(gw * 9 / 16 + 32), noPad: true, game: true, appAttr: 'game' });
      w.gameId = gameId;
      syncCapture();
      w.host = new GameHost(w.body, gameId, cur, { display, onQuit: () => closeWin(w), onMinimize: () => minimizeWin(w) });
      return w;
    }
    return null;
  }

  // ------------------------------------------------------------ área de trabalho
  let deskKey = '';
  function renderDesk() {
    const list = entries();
    const k = list.map(e => e.key).join(',');
    if (k === deskKey) return;
    deskKey = k;
    el.querySelector('#osDesk').innerHTML = list.map(e => `<button class="dicon" data-e="${e.key}">${appIcon(e.icon, 46)}<span>${esc(e.name)}</span></button>`).join('');
    renderBar();
  }

  // ------------------------------------------------------------ barra de tarefas
  function renderBar() {
    const running = wins.map(w => w.key);
    const items = [];
    items.push(`<button class="tb-b tb-start ${startEl.classList.contains('hidden') ? '' : 'on'}" data-start title="Iniciar">${osLogo(22)}</button>`);
    const pinned = PINNED.filter(k => !PROGRAM_BY_ID[k] || isInstalled(k));
    for (const k of pinned) {
      const e = entryBy(k);
      const w = wins.find(x => x.key === k);
      items.push(`<button class="tb-b ${w ? 'run' : ''} ${w && focused === w ? 'act' : ''}" data-tb="${k}" title="${esc(e.name)}">${appIcon(e.icon, 26)}</button>`);
    }
    for (const w of wins) {
      if (pinned.includes(w.key)) continue;
      items.push(`<button class="tb-b run ${focused === w ? 'act' : ''}" data-tb="${esc(w.key)}" title="${esc(w.title)}">${appIcon(iconKey(w), 26)}</button>`);
    }
    center.innerHTML = items.join('');
    void running;
  }

  function renderStart(q = '') {
    const t = q.trim().toLowerCase();
    const hit = e => e.name.toLowerCase().includes(t);
    const apps = entries().filter(e => !t || hit(e)).map(e => `<button class="ss-app" data-e="${e.key}">${appIcon(e.icon, 34)}<span>${esc(e.name)}</span></button>`);
    const sites = t ? SITE_ENTRIES.filter(hit).map(e => `<button class="ss-app" data-e="${e.key}"><span class="ss-fav">${e.fav}</span><span>${esc(e.name)}</span><small>site</small></button>`) : [];
    ssGrid.innerHTML = [...apps, ...sites].join('') || '<div class="muted small">Nada encontrado.</div>';
  }
  function toggleStart(show) {
    const v = show ?? startEl.classList.contains('hidden');
    startEl.classList.toggle('hidden', !v);
    if (v) { ssQ.value = ''; renderStart(); }
    renderBar();
  }

  center.addEventListener('click', e => {
    if (e.target.closest('[data-start]')) { sfx('click'); toggleStart(); return; }
    const b = e.target.closest('[data-tb]');
    if (!b) return;
    sfx('click');
    toggleStart(false);
    const k = b.dataset.tb;
    const w = wins.find(x => x.key === k);
    if (!w) { openEntry(entryBy(k)); return; }
    if (w.min) focusWin(w);
    else if (focused === w) minimizeWin(w);
    else focusWin(w);
  });
  startEl.addEventListener('click', e => {
    const a = e.target.closest('[data-e]');
    if (a) { sfx('click'); toggleStart(false); openEntry(entryBy(a.dataset.e)); }
  });
  ssQ.addEventListener('input', () => renderStart(ssQ.value));
  ssQ.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      const first = ssGrid.querySelector('[data-e]');
      if (first) { toggleStart(false); openEntry(entryBy(first.dataset.e)); }
    } else if (e.key === 'Escape') toggleStart(false);
  });

  // área de trabalho: um clique seleciona, dois abrem (no toque, um toque abre)
  el.addEventListener('click', e => {
    const icon = e.target.closest('.dicon');
    if (e.target.closest('[data-poweroff]')) { sfx('click'); shutdown(); return; }
    if (e.target.closest('[data-off]')) { ui.close(entry); return; }
    if (!e.target.closest('#osStart') && !e.target.closest('[data-start]')) {
      if (!startEl.classList.contains('hidden')) toggleStart(false);
    }
    // composedPath: o botão clicado pode ter sido redesenhado e já não estar mais na janela
    const path = e.composedPath();
    const inside = sel => path.some(n => n.matches && n.matches(sel));
    if (!inside('.oswin') && !inside('.os-bar') && !icon) focusWin(null);
    el.querySelectorAll('.dicon.sel').forEach(n => n.classList.remove('sel'));
    if (!icon) return;
    icon.classList.add('sel');
    if (touch.on || smallScreen()) { sfx('click'); openEntry(entryBy(icon.dataset.e)); }
  });
  el.addEventListener('dblclick', e => {
    const icon = e.target.closest('.dicon');
    if (!icon || touch.on) return;
    sfx('click');
    openEntry(entryBy(icon.dataset.e));
  });

  // Esc fecha o menu iniciar, depois a janela em foco e, sem janelas, levanta do PC.
  // No jogo, quem cuida do Esc é o próprio jogo.
  const onKey = e => {
    if (e.key !== 'Escape' || !entry || ui.top() !== entry) return;
    if (focused && focused.host) return;
    e.preventDefault();
    e.stopPropagation();
    if (!startEl.classList.contains('hidden')) { toggleStart(false); return; }
    if (focused) closeWin(focused);
    else ui.close(entry);
  };
  window.addEventListener('keydown', onKey, true);

  const offLaunch = on('pc:launch', id => { if (entry && ui.top() === entry) launchGame(id); });

  function bar() {
    const c = clock(gameMinute());
    el.querySelector('#tbMoney').textContent = money(S.me.money);
    el.querySelector('#tbClock').textContent = c.str;
    el.querySelector('#tbDay').textContent = `Dia ${c.day}`;
    el.querySelector('#tbLive').classList.toggle('hidden', !S.me.liveOn);
    const plan = NET_PLANS[S.me.net] || NET_PLANS[0];
    el.querySelector('#tbNet').title = S.me.bank.cut ? 'Sem internet: contas atrasadas' : `${plan.name}: ${plan.down} Mbps`;
    el.querySelector('#tbNet').textContent = S.me.bank.cut ? '🚫' : '📶';
  }
  const offMe = on('me', () => {
    // o PC saiu de casa, perdeu peças ou cortaram a luz: aí não tem como continuar ligado
    const cur = S.me.placed.find(x => x.uid === pc.uid);
    if (!cur || S.me.bank.cut || !pcStats(cur).complete) { shutdown(); return; }
    bar();
    renderDesk();
    // programa desinstalado com a janela aberta
    for (const w of [...wins]) if (PROGRAM_BY_ID[w.key] && !isInstalled(w.key)) closeWin(w);
  });
  const tm = setInterval(bar, 1000);
  bar();
  renderDesk();
  renderBar();
  setTimeout(() => os.classList.remove('boot'), 1300);
  if (S.me.liveOn) openApp('studio');
  window.__os = { openApp, launchGame, wins, closeWin, focusWin, shutdown, get entry() { return entry; } };
  return entry;
}
