// Ponto de entrada: carrega o mundo, conecta ao servidor e roda o loop do jogo.
import { G, S, on, emit, gameMinute, syncMinute, store, settings } from './core.js';
import { net } from './net.js';
import { initEnv, updateEnv, warmWorld, env } from './engine/env.js';
import { animateMats } from './engine/mats.js';
import { updateScreens } from './engine/screens.js';
import { buildCity, animateCity } from './world/city.js';
import { initPlots, updatePlot, updatePlots, updateGarageAuto, plots } from './world/houses.js';
import { setPlayers, onPositions, updateOthers, setCars } from './world/others.js';
import { initNpcs, updateNpcs } from './world/npcs.js';
import { player, spawnAt, updatePlayer, sendMove, exitCar, standUp, sleepAt, wakeUp } from './player/controller.js';
import { initInput, input, requestLock } from './player/input.js';
import { touch, isTouchDevice } from './player/touchstate.js';
import { initTouch, updateTouch } from './player/touch.js';
import { updateInteract, interactKey, usePc } from './player/interact.js';
import { pcFocus } from './ui/pcfocus.js';
import { placement, updatePlacement, confirmPlace, cancel as cancelPlace, rotate, cycleStep, askAngle } from './player/placement.js';
import { ui, toast, h, esc } from './ui/ui.js';
import { initHud, updateHud, togglePopIndex, closePop, toggleFreeMouse } from './ui/hud.js';
import { addChat, openChat, chat, clearChat } from './ui/chat.js';
import { showLogin, hideLogin, loginOpen } from './ui/login.js';
import { applyOverrides } from '/shared/overrides.js';
import { openBag } from './ui/inventory.js';
import { openPhone } from './ui/phone.js';
import { openMenu, openMap } from './ui/menu.js';
import { initLive, hasPendingEvent } from './ui/live.js';
import { showSleep, hideSleep, updateSleep, sleeping } from './ui/overlays.js';
import { engineSound } from './audio.js';

G.inter = [];
G.clerks = [];
G.glowMats = [];
G.player = player;
G.occluders = () => { const out = []; for (const P of plots) for (const w of P.walls) out.push(w); return out; };
window.__game = { G, S, net, player, plots, ui, input, interactKey, usePc, openBag, openPhone, env, touch, settings };

const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
function setLoad(p, msg) {
  document.getElementById('loadBar').style.width = p + '%';
  document.getElementById('loadMsg').textContent = msg;
}

function fatal(msg) {
  if (document.getElementById('fatal')) return;
  document.getElementById('reconn')?.remove();
  const el = h(`<div class="overlay" id="fatal" style="z-index:200"><div class="panel" style="width:min(460px,92vw)"><div class="panel-h"><h2>⚠️ Ops!</h2></div>
    <div class="panel-b"><p>${esc(msg)}</p><button class="btn primary block" onclick="location.reload()">Recarregar o jogo</button></div></div></div>`);
  document.body.appendChild(el);
  if (document.pointerLockElement) document.exitPointerLock();
}

// Servidor reiniciando ou conexão caiu: espera o servidor voltar e recarrega sozinho
let reconnTimer = null;
function waitServer(title, msg) {
  if (G.kicked || document.getElementById('fatal')) return;
  let el = document.getElementById('reconn');
  if (!el) {
    el = h(`<div class="overlay" id="reconn" style="z-index:190"><div class="panel" style="width:min(440px,92vw)"><div class="panel-b" style="text-align:center">
      <div class="spinner"></div><h2 id="reconnT"></h2><p class="muted" id="reconnM"></p>
      <button class="btn block" onclick="location.reload()">Tentar agora</button></div></div></div>`);
    document.body.appendChild(el);
  }
  el.querySelector('#reconnT').textContent = title;
  el.querySelector('#reconnM').textContent = msg;
  if (document.pointerLockElement) document.exitPointerLock();
  if (reconnTimer) return;
  const t0 = Date.now();
  reconnTimer = setInterval(async () => {
    try {
      const r = await fetch('/api/info', { cache: 'no-store' });
      if (r.ok) { clearInterval(reconnTimer); location.reload(); }
    } catch { /* ainda fora do ar */ }
    if (Date.now() - t0 > 60000) el.querySelector('#reconnM').textContent = 'O servidor ainda não voltou. Ele continua tentando... (confira se a janela do servidor está aberta)';
  }, 2000);
}

// Aviso do administrador: faixa no topo da tela
function showAnnounce(m) {
  const box = h(`<div class="announce ${m.big ? 'big' : ''} ${m.private ? 'priv' : ''}"><b>${m.private ? '📩 Mensagem do administrador' : '📢 Aviso do administrador'}</b><span>${esc(m.text)}</span></div>`);
  document.getElementById('announces')?.remove();
  box.id = 'announces';
  document.body.appendChild(box);
  setTimeout(() => box.classList.add('fade'), m.big ? 9000 : 7000);
  setTimeout(() => box.remove(), m.big ? 10000 : 8000);
}

let info = null;

const IS_TOUCH = isTouchDevice();

async function boot() {
  try {
    setLoad(5, 'Iniciando gráficos 3D...');
    await nextFrame();
    if (IS_TOUCH && !store('vds_settings')) { settings.quality = 'media'; settings.shadows = false; settings.fov = 75; }
    initEnv(document.getElementById('game'));
    G.scene = env.scene; G.camera = env.camera; G.renderer = env.renderer;
    setLoad(15, 'Gerando texturas e construindo a cidade...');
    await nextFrame();
    buildCity(G.scene);
    setLoad(55, 'Preparando as casas...');
    await nextFrame();
    initPlots(G.scene);
    initNpcs(G.scene, IS_TOUCH);
    initInput();
    if (IS_TOUCH) initTouch();
    initLive();
    setLoad(70, 'Conectando ao servidor...');
    // tenta algumas vezes (o servidor pode estar terminando de reiniciar)
    for (let i = 0; ; i++) {
      try { info = await (await fetch('/api/info', { cache: 'no-store' })).json(); break; } catch (e) {
        if (i >= 30) throw e;
        setLoad(70, 'Esperando o servidor responder...');
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    S.name = info.name;
    S.msPerMin = info.msPerMin;
    syncMinute(info.minute);
    for (const p of info.plots) applyPlot(p);
    setCars(info.cars);
    setLoad(85, 'Preparando os shaders...');
    orbit(0);
    updateEnv(0, gameMinute(), G.camera.position);
    warmWorld();
    await nextFrame();
    for (let i = 0; ; i++) {
      try { await net.connect(); break; } catch (e) {
        if (i >= 15) throw e;
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    setLoad(100, 'Pronto!');
    document.getElementById('loading').classList.add('fade');
    requestAnimationFrame(loop);
    const token = store('vds_token');
    if (token) net.send({ t: 'auth', mode: 'token', token });
    else showLogin(info);
  } catch (e) {
    console.error(e);
    setLoad(100, 'Erro ao iniciar: ' + (e.message || e) + ' — o servidor está ligado?');
  }
}

function applyPlot(p) {
  S.plots[p.i] = p;
  updatePlot(p);
}

// ---------------------------------------------------------------- rede
on('msg:auth', m => {
  if (!m.ok) {
    if (m.badToken) store('vds_token', null);
    if (!loginOpen()) showLogin(info);
    if (!m.badToken) emit('login:error', m.e);
    return;
  }
  enterGame(m);
});

// trocou de servidor: a cidade em volta muda, mas a pessoa continua no jogo
on('server:moved', m => {
  G.lastPos = new Map();
  S.me = m.me;
  const w = m.world;
  S.server = w.server;
  S.lives = w.lives; S.lb = w.lb;
  for (const p of w.plots) applyPlot(p);
  setPlayers(w.players);
  setCars(w.cars);
  spawnAt(m.me.pos);
  clearChat();
  addChat({ sys: true, text: `Você entrou no Servidor ${w.server.id}.` });
  emit('me');
  emit('players');
  toast(`Você está no Servidor ${w.server.id} (${w.server.n}/${w.server.cap}).`, 'good');
});

function enterGame(m) {
  store('vds_token', m.token);
  hideLogin();
  const w = m.world;
  applyOverrides(w.catalog);
  S.me = m.me;
  if (m.me.now) S.skew = m.me.now - Date.now();
  S.myId = m.me.id;
  S.name = w.name;
  S.server = w.server;
  S.msPerMin = w.frozen ? 1e12 : w.msPerMin;
  syncMinute(w.minute);
  S.crypto = w.crypto; S.trends = w.trends; S.lives = w.lives; S.lb = w.lb;
  for (const p of w.plots) applyPlot(p);
  setPlayers(w.players);
  setCars(w.cars);
  spawnAt(m.me.pos);
  if (!G.inGame) { initHud(); G.inGame = true; }
  emit('me');
  toast(`Bem-vindo, ${m.me.name}! Você está no Servidor ${w.server.id} (${w.server.n}/${w.server.cap}). 🎉`, 'good');
  if (!m.me.ach.first_live) setTimeout(() => toast('Dica: entre em casa, aperte E no computador e abra o Navegador. No site BaixaTudo você baixa o Estúdio Live para fazer sua primeira live!', 'info', 9000), 2500);
  clickToPlay();
}

on('msg:me', m => {
  const was = S.me && S.me.sleeping;
  S.me = m.me;
  if (m.me.now) S.skew = m.me.now - Date.now();
  emit('me');
  syncSleep(was);
});
on('msg:st', m => {
  if (!S.me) return;
  if (m.mp !== undefined) S.msPerMin = m.mp || 1e12;
  syncMinute(m.m);
  const n = S.me.needs;
  [n.hunger, n.thirst, n.energy, n.hygiene] = m.n;
  S.me.money = m.$;
  S.me.crypto.coins = m.c;
  S.me.ch.followers = m.f;
  S.me.ch.subs = m.s;
  S.crypto.price = m.cp;
  updateSleep();
  emit('tick1');
});
on('msg:plot', m => applyPlot(m.plot));
on('msg:players', m => { setPlayers(m.list); if (m.server) S.server = m.server; emit('players'); });
on('msg:pos', m => onPositions(m.l));
on('msg:cars', m => setCars(m.list));
on('msg:chat', m => addChat(m));
on('msg:note', m => toast(m.text, m.kind || 'info'));
on('msg:lb', m => { S.lb = m.lb; emit('lb'); });
on('msg:lives', m => { S.lives = m.lives; emit('lives'); });
on('msg:trends', m => { S.trends = m.trends; });
on('msg:crypto', m => { S.crypto.price = m.price; S.crypto.hist = m.hist; emit('crypto'); });
on('msg:tp', m => {
  if (player.mode === 'drive') exitCar(true);
  ui.closeAll();
  player.mode = 'walk';
  player.seat = null;
  spawnAt(m);
});
on('msg:kick', m => { G.kicked = true; fatal(m.e); });
on('msg:announce', m => showAnnounce(m));
on('msg:chatClear', () => clearChat());
on('msg:catalog', m => {
  applyOverrides(m.o);
  emit('me');
  emit('catalog');
  toast('🏷️ O administrador atualizou os preços da cidade.', 'info');
});
on('msg:restart', m => {
  G.restarting = true;
  if (m.off) waitServer('🔌 Servidor desligado', 'O administrador desligou o servidor. O jogo volta sozinho quando ele for ligado de novo.');
  else waitServer('🔄 Reiniciando o servidor...', 'O administrador está reiniciando o servidor. Seu progresso foi salvo. Em alguns segundos você volta para o jogo.');
});
on('net:close', () => {
  if (G.kicked) return;
  if (G.restarting) return;
  waitServer('📡 Conexão perdida', 'Tentando reconectar ao servidor... (seu progresso fica salvo)');
});

function syncSleep(was) {
  const now = S.me.sleeping;
  if (now && !was) {
    if (player.mode === 'drive') exitCar(true);
    if (player.mode !== 'sleep') sleepAt({ x: player.pos.x, y: player.pos.y, z: player.pos.z, rot: player.yaw + Math.PI, side: { x: player.pos.x, y: player.pos.y, z: player.pos.z } });
    ui.closeAll();
    showSleep(!!now.forced);
  } else if (!now && (was || sleeping())) {
    hideSleep();
    if (player.mode === 'sleep') wakeUp();
    clickToPlay();
  }
}

// ---------------------------------------------------------------- teclado e mouse
let lastClose = 0;
on('ui:change', () => { lastClose = performance.now(); clickToPlay(); });
on('key', (code, e) => {
  if (!G.inGame || chat.open || sleeping()) return;
  if (placement.active) {
    if (ui.anyOpen()) return;
    if (code === 'KeyR') rotate(e && e.shiftKey ? -1 : 1);
    else if (code === 'KeyV') cycleStep();
    else if (code === 'KeyB') askAngle();
    else if (code === 'Escape' || code === 'KeyQ') cancelPlace();
    return;
  }
  if (ui.anyOpen()) {
    if ((code === 'Tab' || code === 'KeyI') && ui.isOpen('bag')) ui.closeName('bag');
    else if (code === 'KeyC' && ui.isOpen('phone')) ui.closeName('phone');
    else if (code === 'KeyM' && ui.isOpen('map')) ui.closeName('map');
    return;
  }
  if (player.mode === 'drive') {
    if (code === 'KeyE') exitCar();
    else if (code === 'KeyC') openPhone();
    else if (code === 'KeyM') openMap();
    else if (code === 'KeyT' || code === 'Enter') openChat();
    return;
  }
  if (player.mode === 'chair') {
    if (code === 'KeyE' || code === 'Space') { net.call('stand').catch(() => {}); standUp(); }
    return;
  }
  if (player.mode !== 'walk') return;
  if (interactKey(code)) return;
  switch (code) {
    case 'Tab': case 'KeyI': openBag(); break;
    case 'KeyC': openPhone(); break;
    case 'KeyM': openMap(); break;
    case 'KeyT': case 'Enter': openChat(); break;
    case 'KeyH':
      if (touch.on) break;
      if (G.freeMouse) { toggleFreeMouse(); requestLock(); } else toggleFreeMouse();
      break;
    case 'Escape':
      if (G.freeMouse) { toggleFreeMouse(); closePop(); openMenu(); }
      break;
    default:
      if (/^Digit[1-6]$/.test(code) && !hasPendingEvent()) togglePopIndex(+code.slice(5) - 1);
  }
});
on('mouse', btn => {
  if (!placement.active) return;
  if (btn === 0) confirmPlace();
  else if (btn === 2) cancelPlace();
});
on('lock', locked => {
  if (locked && G.freeMouse) { G.freeMouse = false; document.body.classList.remove('free-mouse'); emit('freemouse', false); }
  if (!locked && !G.freeMouse && G.inGame && !ui.anyOpen() && !chat.open && !sleeping() && performance.now() - lastClose > 400) {
    if (placement.active) cancelPlace();
    openMenu();
  }
  clickToPlay();
});

let clickEl = null;
function clickToPlay() {
  const show = !touch.on && G.inGame && !input.locked && !ui.anyOpen() && !chat.open && !sleeping();
  const msg = G.freeMouse ? '🖱️ Mouse solto: clique nos botões • H ou clique no mundo para voltar' : '🖱️ Clique na tela para jogar';
  if (show && !clickEl) { clickEl = h(`<div class="clickme">${msg}</div>`); document.body.appendChild(clickEl); }
  else if (show && clickEl && clickEl.textContent !== msg) clickEl.textContent = msg;
  else if (!show && clickEl) { clickEl.remove(); clickEl = null; }
}

// ---------------------------------------------------------------- loop
let orbitT = 0;
function orbit(dt) {
  orbitT += dt * 0.035;
  const cam = G.camera;
  cam.position.set(Math.cos(orbitT) * 105, 42 + Math.sin(orbitT * 2) * 6, 34 + Math.sin(orbitT) * 85);
  cam.lookAt(0, 4, 34);
}

let last = performance.now();
let clickT = 0;
let prevRaf = performance.now(), capAcc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  // limite de FPS: com o jogo em foco vale o que o jogador escolheu; atrás de um painel ou com outra janela na frente, o mundo pode ir devagar
  // a aproximação até o monitor roda no FPS normal, mesmo com o PC aberto
  const panel = ui.anyOpen() && !pcFocus.animating, behind = panel || !document.hasFocus();
  const slow = panel ? 20 : 30;
  const cap = behind ? (settings.fpsMax && settings.fpsMax < slow ? settings.fpsMax : slow) : settings.fpsMax;
  capAcc += now - prevRaf;
  prevRaf = now;
  if (cap > 0) {
    const need = 1000 / cap;
    if (capAcc < need - 1.5) return;
    capAcc = Math.min(capAcc - need, need);
    if (capAcc < 0) capAcc = 0;
  } else capAcc = 0;
  const frameMs = now - last;
  const dt = Math.min(0.05, frameMs / 1000);
  last = now;
  G.time += dt;
  let focus;
  if (G.inGame) {
    updatePlayer(dt);
    updatePlacement(dt);
    updateInteract();
    sendMove(dt);
    updateGarageAuto(dt, player);
    focus = player.mode === 'drive' ? player.car : player.pos;
    if (player.mode !== 'drive') engineSound(false);
  } else {
    orbit(dt);
    focus = { x: 0, z: 34 };
  }
  pcFocus.update(dt);
  updateOthers(dt, G.time);
  updateNpcs(dt, G.time, G.inGame && player.mode !== 'drive' ? player.pos : null, player.car);
  updatePlots(dt, G.camera.position);
  animateCity(G.time);
  animateMats(G.time);
  updateEnv(dt, gameMinute(), focus);
  if (!ui.isOpen('computer')) updateScreens(dt, G.camera.position);
  if (G.towerMat) G.towerMat.emissiveIntensity = 0.08 + env.night * 1.6;
  for (const m of G.glowMats) m.emissiveIntensity = 0.35 + env.night * 1.25;
  if (G.inGame) {
    updateHud(dt);
    if (touch.on) updateTouch();
    clickT += dt;
    if (clickT > 0.5) { clickT = 0; clickToPlay(); }
  }
  // com o PC aberto o mundo por trás só é desenhado durante a aproximação até o monitor e uma vez quando ela termina:
  // parado, o fundo não muda e a GPU fica para os jogos do PC
  const pcOpen = ui.isOpen('computer');
  if (!pcOpen || pcFocus.wantsRender()) {
    env.dyn.begin();
    env.draw();
    env.dyn.end();
    if (!pcOpen) env.dyn.update(frameMs, 1000 / (cap > 0 ? Math.min(cap, 75) : 60), settings.autoRes && !behind);
  }
}

boot();
