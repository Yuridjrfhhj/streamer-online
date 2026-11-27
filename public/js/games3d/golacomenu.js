// Menu do Golaço Turbo: jogar contra o bot, escolher o adversário do X1 online e ver o resultado.
// Também recebe os convites de X1 em qualquer lugar do jogo.
import { S, on } from '../core.js';
import { net } from '../net.js';
import { esc, h, toast } from '../ui/ui.js';
import { sfx } from '../audio.js';
import { GolacoSim, GolacoNetSim, BOT_LEVELS } from './golaco.js';
import { gmHtml, gmCommon, gmChips, gmRow } from '../ui/gamemenu.js';

const LEVEL_KEY = 'vds-golaco-nivel';
export function savedLevel() {
  try { const v = localStorage.getItem(LEVEL_KEY); return BOT_LEVELS[v] ? v : 'normal'; } catch { return 'normal'; }
}

function mainHtml(host, first) {
  const level = host.sim.level || savedLevel();
  const items = gmCommon([
    ['play', first ? 'JOGAR' : 'CONTINUAR', '', 'pri'],
    !first && ['restart', 'Recomeçar', ''],
    ['x1', `X1 online${host.x1Incoming ? ` <i class="gw-badge">${host.x1Incoming}</i>` : ''}`, ''],
  ]);
  const main = `<div class="gm-panel">${gmRow('Dificuldade do bot', gmChips(Object.entries(BOT_LEVELS).map(([k, v]) => [k, v.name]), level, 'level'))}</div>`;
  return gmHtml(host, { items, main, foot: host.def.sub });
}

function onlinePauseHtml(host) {
  const other = host.sim.other ? host.sim.other.name : 'seu adversário';
  return gmHtml(host, { items: [['play', 'VOLTAR AO JOGO', '', 'pri'], ['give', 'Desistir', ''], ['gm:gfx', 'Gráficos', '', 'sec'], ['gm:keys', 'Controles', '', 'sec']], foot: `A partida contra ${esc(other)} continua rolando: online não dá para pausar.` });
}

function resultHtml(host, r) {
  const text = r.reason === 'wo' ? (r.won ? `${esc(r.rivalName)} saiu da partida. Vitória por W.O.!` : 'Você desistiu da partida.') : `Placar final: ${r.score[0]} × ${r.score[1]}`;
  return gmHtml(host, { items: [[`x1inv:${esc(r.rival)}`, 'REVANCHE', '', 'pri'], ['x1', 'Outro adversário', ''], ['main', 'Contra o bot', '']], main: `<div class="gm-panel"><div class="gm-big">${r.won ? '🏆 Você venceu!' : 'Não foi dessa vez'}</div><div class="gm-note">${text}</div></div>` });
}

function lobbyHtml(host, d) {
  if (!d) return gmHtml(host, { items: [['main', 'Voltar', '']], main: '<div class="gm-panel"><div class="spinner"></div></div>' });
  const inc = d.incoming.map(i => `<div class="gm-li hot"><span class="grow"><b>${esc(i.name)}</b> te chamou para um X1!</span><button class="btn small primary" data-gw="x1acc:${esc(i.id)}">Aceitar</button><button class="btn small" data-gw="x1rec:${esc(i.id)}">Recusar</button></div>`).join('');
  const rows = d.list.map(p => {
    const sent = d.sent === p.id;
    const tag = p.busy ? '<small>em outro X1</small>' : p.ready ? '<small class="ok">no PC</small>' : '<small>longe do PC</small>';
    const btn = p.busy ? '' : sent ? `<button class="btn small" data-gw="x1cancel">Cancelar</button>` : `<button class="btn small primary" data-gw="x1inv:${esc(p.id)}">Desafiar</button>`;
    return `<div class="gm-li"><span class="grow"><b>${esc(p.name)}</b> ${tag}<small>Servidor ${p.srv}</small><small>${p.x1.w}V • ${p.x1.l}D</small></span>${btn}</div>`;
  }).join('');
  return gmHtml(host, { items: [['main', 'Voltar', '']], main: `<div class="gm-panel"><h3>X1 online</h3><div class="gm-note" style="margin-bottom:.6em">Você: ${d.me.w} vitórias e ${d.me.l} derrotas. ${d.sent ? 'Esperando a resposta...' : 'Quem for chamado recebe um aviso e precisa estar no PC para aceitar.'}</div><div class="gm-list">${inc}${rows || '<div class="gm-note">Nenhum outro jogador online agora. Quando alguém entrar, em qualquer servidor, aparece aqui.</div>'}</div></div>` });
}

// ---------------------------------------------------------------- tela e cliques
export function golacoMenu(host, first) {
  host.menuClick = (k, btn) => click(host, k, btn);
  stopLobby(host);
  if (host.x1Result) { host.over.innerHTML = resultHtml(host, host.x1Result); return; }
  if (host.sim.online) { host.over.innerHTML = onlinePauseHtml(host); return; }
  if (host.menuMode === 'x1') { startLobby(host); return; }
  host.over.innerHTML = mainHtml(host, first);
}

function stopLobby(host) { if (host.lobbyT) { clearInterval(host.lobbyT); host.lobbyT = null; } }

function refreshLobby(host) {
  net.call('x1List').then(d => {
    if (host.dead || host.menuMode !== 'x1' || host.sim.online || !host.paused) return;
    // não redesenha com a lista igual, para o clique não cair no vazio
    const key = JSON.stringify(d);
    if (key === host.lobbyKey) return;
    host.lobbyKey = key;
    host.over.innerHTML = lobbyHtml(host, d);
  }).catch(() => {});
}

function startLobby(host) {
  host.lobbyKey = '';
  host.over.innerHTML = lobbyHtml(host, null);
  refreshLobby(host);
  host.lobbyT = setInterval(() => refreshLobby(host), 2000);
}

function click(host, k) {
  if (k.startsWith('level:')) {
    const level = k.slice(6);
    try { localStorage.setItem(LEVEL_KEY, level); } catch { /* sem armazenamento */ }
    newBotSim(host, level);
    host.showMenu(host.first);
    return true;
  }
  if (k === 'x1') { host.x1Result = null; host.menuMode = 'x1'; host.showMenu(host.first); return true; }
  if (k === 'main') { host.x1Result = null; host.menuMode = 'main'; host.showMenu(true); return true; }
  if (k === 'x1cancel') { net.call('x1Cancel').then(() => refreshLobby(host)).catch(() => {}); return true; }
  if (k === 'give') { net.call('x1Leave').catch(() => {}); return true; }
  if (k.startsWith('x1inv:')) {
    const id = k.slice(6);
    net.call('x1Invite', { id }).then(() => { toast('Convite enviado. Esperando a resposta...', 'info'); host.x1Result = null; host.menuMode = 'x1'; host.showMenu(host.first); }).catch(e => toast(e.message, 'bad'));
    return true;
  }
  if (k.startsWith('x1acc:')) { net.call('x1Respond', { from: k.slice(6), ok: true }).catch(e => { toast(e.message, 'bad'); refreshLobby(host); }); return true; }
  if (k.startsWith('x1rec:')) { net.call('x1Respond', { from: k.slice(6), ok: false }).then(() => refreshLobby(host)).catch(() => refreshLobby(host)); return true; }
  return false;
}

export function newBotSim(host, level = savedLevel()) {
  if (host.sim && host.sim.silence) host.sim.silence();
  host.sim = new GolacoSim({ name: S.me ? S.me.name : 'Você', onEvent: host.simEvent, level });
  host.first = true;
}

// ---------------------------------------------------------------- começar e terminar o X1
export function startOnline(host, m) {
  if (!host.running) { host.pendingOnline = m; return; }
  stopLobby(host);
  if (host.sim && host.sim.silence) host.sim.silence();
  host.x1Result = null;
  host.menuMode = 'main';
  host.sim = new GolacoNetSim({ you: m.you, names: m.names, name: S.me.name, onEvent: host.simEvent, send: o => net.send(o) });
  host.offX1 = on('msg:x1s', s => { if (host.sim.applySnap) host.sim.applySnap(s); });
  host.resume();
  sfx('gtWhistle');
}

export function endOnline(host, r) {
  if (host.offX1) { host.offX1(); host.offX1 = null; }
  if (!host.sim.online) return;
  newBotSim(host);
  host.x1Result = r;
  host.first = false;
  if (document.pointerLockElement) document.exitPointerLock();
  host.active = false;
  host.showMenu(false);
}

// ---------------------------------------------------------------- convites
let card = null;
function closeCard() { if (card) { card.remove(); card = null; } }

on('msg:x1inv', m => {
  sfx('note');
  closeCard();
  const atPc = !!window.__os;
  card = h(`<div class="x1-card"><b>🏁 ${esc(m.name)} te chamou para um X1 de Golaço Turbo!</b>
    <small>${atPc ? 'O jogo abre sozinho quando você aceitar.' : 'Vá até o seu PC para aceitar: o convite vale por 1 minuto.'}</small>
    <div class="x1-acts">${atPc ? '<button class="btn small primary" data-a="yes">Aceitar</button>' : ''}<button class="btn small" data-a="no">Recusar</button></div></div>`);
  document.body.appendChild(card);
  const here = card;
  card.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    closeCard();
    if (b.dataset.a === 'yes') {
      if (window.__os) window.__os.launchGame('golaco');
      net.call('x1Respond', { from: m.from, ok: true }).catch(err => toast(err.message, 'bad'));
    } else net.call('x1Respond', { from: m.from, ok: false }).catch(() => {});
  });
  setTimeout(() => { if (card === here) closeCard(); }, 60000);
});
on('msg:x1cancel', () => closeCard());

on('msg:x1start', m => {
  closeCard();
  const os = window.__os;
  const w = os && os.launchGame('golaco');
  if (!w || !w.host) { net.call('x1Leave').catch(() => {}); return; }
  os.focusWin(w);
  startOnline(w.host, m);
});

on('msg:x1end', m => {
  const os = window.__os;
  const w = os && os.wins.find(x => x.key === 'game:golaco');
  if (w && w.host) endOnline(w.host, m);
  else toast(m.won ? '🏆 Você venceu o X1!' : 'Você perdeu o X1.', m.won ? 'good' : 'warn');
});
