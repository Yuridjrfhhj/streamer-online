// Menu do Craque 26: escolher time, nível e duração, jogar contra o bot, chamar alguém para o X1 e ver o resultado.
// Também recebe os convites de X1 em qualquer lugar do jogo.
import { S, on } from '../core.js';
import { net } from '../net.js';
import { esc, h, toast } from '../ui/ui.js';
import { sfx } from '../audio.js';
import { CraqueSim, CraqueNetSim, craqueCfg, saveCraqueCfg, TEAMS, LEVELS, MATCH_MINS } from './craque.js';
import { gmHtml, gmCommon, gmChips, gmRow } from '../ui/gamemenu.js';

const KEY = 'game:craque';

function mainHtml(host, first) {
  const cfg = craqueCfg();
  const t = TEAMS[cfg.team];
  if (!first) {
    return gmHtml(host, { items: gmCommon([['play', 'CONTINUAR', '', 'pri'], ['fcnew', 'Nova partida', ''], ['fcx1', 'X1 online', '']]), tag: 'Pausado', foot: host.def.sub });
  }
  const swatch = `<i class="gm-swatch" style="background:linear-gradient(90deg,${t.home[0]} 50%,${t.home[1]} 50%)"></i>`;
  const items = [
    ['play', 'JOGAR', `${esc(t.name)} • ${LEVELS[cfg.level].name} • ${cfg.mins} min`, 'pri'],
    ['fcx1', `X1 Online${host.fcIncoming ? ` <i class="gw-badge">${host.fcIncoming}</i>` : ''}`, 'Desafie alguém de qualquer servidor', 'tall'],
    ['fcopts', `${swatch}Meu time`, esc(t.name), 'tall'],
    ['gm:gfx', 'Gráficos', 'Qualidade, DLSZ e FSZ', 'sec'],
    ['gm:keys', 'Controles', 'Teclas do jogo', 'sec'],
    ['min', 'Área de trabalho', '', 'low'],
    ['quit', 'Sair do jogo', '', 'low'],
  ];
  return gmHtml(host, { items, foot: host.def.sub });
}

function optsHtml(host) {
  const cfg = craqueCfg();
  const levels = Object.entries(LEVELS).filter(([k]) => k !== 'time').map(([k, v]) => [k, v.name]);
  const teams = TEAMS.map((t, i) => [i, `<i class="gm-swatch" style="background:linear-gradient(90deg,${t.home[0]} 50%,${t.home[1]} 50%)"></i>${esc(t.name)}`]);
  const main = `<div class="gm-panel"><h3>Meu time</h3>${gmRow('Time', gmChips(teams, cfg.team, 'fcteam'))}${gmRow('Nível do bot', gmChips(levels, cfg.level, 'fclevel'))}${gmRow('Duração', gmChips(MATCH_MINS.map(m => [m, m + ' min']), cfg.mins, 'fcmins'))}</div>`;
  return gmHtml(host, { cls: 'has-main', items: [['fcmain', 'Pronto', '', 'pri']], main });
}

function onlinePauseHtml(host) {
  const other = host.sim.names ? host.sim.names[1 - host.sim.mi] : 'seu adversário';
  return gmHtml(host, { items: [['play', 'VOLTAR AO JOGO', '', 'pri'], ['fcgive', 'Desistir', ''], ['gm:gfx', 'Gráficos', '', 'sec'], ['gm:keys', 'Controles', '', 'sec']], foot: `A partida contra ${esc(other)} continua rolando: online não dá para pausar.` });
}

function resultHtml(host, r) {
  const title = r.result === 'win' ? '🏆 Você venceu!' : r.result === 'draw' ? '🤝 Empate' : 'Não foi dessa vez';
  const text = r.reason === 'wo' ? (r.result === 'win' ? `${esc(r.rivalName)} saiu da partida. Vitória por W.O.!` : 'Você desistiu da partida.') : `Placar final: ${r.score[0]} × ${r.score[1]}`;
  return gmHtml(host, { cls: 'has-main', items: [[`fcinv:${esc(r.rival)}`, 'Revanche', '', 'pri'], ['fcx1', 'Outro adversário', ''], ['fcmain', 'Contra o bot', '']], main: `<div class="gm-panel"><div class="gm-big">${title}</div><div class="gm-note">${text}</div></div>` });
}

function lobbyHtml(host, d) {
  if (!d) return gmHtml(host, { cls: 'has-main', items: [['fcmain', 'Voltar', '']], main: '<div class="gm-panel"><div class="spinner"></div></div>' });
  const inc = d.incoming.map(i => `<div class="gm-li hot"><span class="grow"><b>${esc(i.name)}</b> te chamou para um X1 (${i.mins} min)!</span><button class="btn small primary" data-gw="fcacc:${esc(i.id)}">Aceitar</button><button class="btn small" data-gw="fcrec:${esc(i.id)}">Recusar</button></div>`).join('');
  const rows = d.list.map(p => {
    const sent = d.sent === p.id;
    const tag = p.busy ? '<small>em outra partida</small>' : p.ready ? '<small class="ok">no PC</small>' : '<small>longe do PC</small>';
    const btn = p.busy ? '' : sent ? '<button class="btn small" data-gw="fccancel">Cancelar</button>' : `<button class="btn small primary" data-gw="fcinv:${esc(p.id)}">Desafiar</button>`;
    return `<div class="gm-li"><span class="grow"><b>${esc(p.name)}</b> ${tag}<small>Servidor ${p.srv}</small><small>${p.fc.w}V • ${p.fc.d}E • ${p.fc.l}D</small></span>${btn}</div>`;
  }).join('');
  return gmHtml(host, { cls: 'has-main', items: [['fcmain', 'Voltar', '']], main: `<div class="gm-panel"><h3>X1 online</h3><div class="gm-note" style="margin-bottom:.6em">Você: ${d.me.w} vitórias, ${d.me.d} empates e ${d.me.l} derrotas. ${d.sent ? 'Esperando a resposta...' : 'Quem for chamado recebe um aviso e precisa estar no PC para aceitar.'}</div><div class="gm-list">${inc}${rows || '<div class="gm-note">Nenhum outro jogador online agora. Quando alguém entrar, em qualquer servidor, aparece aqui.</div>'}</div></div>` });
}

// ---------------------------------------------------------------- tela e cliques
export function craqueMenu(host, first) {
  host.menuClick = k => click(host, k);
  stopLobby(host);
  if (host.fcResult) { host.over.innerHTML = resultHtml(host, host.fcResult); return; }
  if (host.sim.online) { host.over.innerHTML = onlinePauseHtml(host); return; }
  if (host.menuMode === 'x1') { startLobby(host); return; }
  if (host.menuMode === 'opts') { host.over.innerHTML = optsHtml(host); return; }
  host.over.innerHTML = mainHtml(host, first);
}

function stopLobby(host) { if (host.lobbyT) { clearInterval(host.lobbyT); host.lobbyT = null; } }

function refreshLobby(host) {
  net.call('fcList').then(d => {
    if (host.dead || host.menuMode !== 'x1' || host.sim.online || !host.paused) return;
    host.fcIncoming = d.incoming.length;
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

function setCfg(host, patch) {
  saveCraqueCfg({ ...craqueCfg(), ...patch });
  newBotSim(host);
  host.showMenu(host.first);
}

function click(host, k) {
  if (k.startsWith('fcteam:')) { setCfg(host, { team: +k.slice(7) }); return true; }
  if (k.startsWith('fclevel:')) { setCfg(host, { level: k.slice(8) }); return true; }
  if (k.startsWith('fcmins:')) { setCfg(host, { mins: +k.slice(7) }); return true; }
  if (k === 'fcopts') { host.menuMode = 'opts'; host.showMenu(host.first); return true; }
  if (k === 'fcnew') { newBotSim(host); host.menuMode = 'main'; host.showMenu(true); return true; }
  if (k === 'fcx1') { host.fcResult = null; host.menuMode = 'x1'; host.showMenu(host.first); return true; }
  if (k === 'fcmain') { host.fcResult = null; host.menuMode = 'main'; host.showMenu(true); return true; }
  if (k === 'fccancel') { net.call('fcCancel').then(() => refreshLobby(host)).catch(() => {}); return true; }
  if (k === 'fcgive') { net.call('fcLeave').catch(() => {}); return true; }
  if (k.startsWith('fcinv:')) {
    const cfg = craqueCfg();
    net.call('fcInvite', { id: k.slice(6), team: cfg.team, mins: cfg.mins }).then(() => { toast('Convite enviado. Esperando a resposta...', 'info'); host.fcResult = null; host.menuMode = 'x1'; host.showMenu(host.first); }).catch(e => toast(e.message, 'bad'));
    return true;
  }
  if (k.startsWith('fcacc:')) { net.call('fcRespond', { from: k.slice(6), ok: true, team: craqueCfg().team }).catch(e => { toast(e.message, 'bad'); refreshLobby(host); }); return true; }
  if (k.startsWith('fcrec:')) { net.call('fcRespond', { from: k.slice(6), ok: false }).then(() => refreshLobby(host)).catch(() => refreshLobby(host)); return true; }
  return false;
}

export function newBotSim(host) {
  if (host.sim && host.sim.silence) host.sim.silence();
  host.sim = new CraqueSim({ name: S.me ? S.me.name : 'Você', onEvent: host.simEvent });
  host.first = true;
}

// ---------------------------------------------------------------- começar e terminar o X1
export function startCraqueOnline(host, m) {
  if (!host.running) { host.pendingOnline = m; return; }
  stopLobby(host);
  if (host.sim && host.sim.silence) host.sim.silence();
  host.fcResult = null;
  host.menuMode = 'main';
  host.sim = new CraqueNetSim({ you: m.you, names: m.names, teams: m.teams, mins: m.mins, name: S.me.name, onEvent: host.simEvent, send: o => net.send(o) });
  host.offX1 = on('msg:fcs', s => { if (host.sim.applySnap) host.sim.applySnap(s); });
  host.resume();
  sfx('gtWhistle');
}

function endOnline(host, r) {
  if (host.offX1) { host.offX1(); host.offX1 = null; }
  if (!host.sim.online) return;
  newBotSim(host);
  host.fcResult = r;
  host.first = false;
  host.active = false;
  host.showMenu(false);
}

// ---------------------------------------------------------------- convites
let card = null;
function closeCard() { if (card) { card.remove(); card = null; } }

on('msg:fcinv', m => {
  sfx('note');
  closeCard();
  const atPc = !!window.__os;
  card = h(`<div class="x1-card"><b>⚽ ${esc(m.name)} te chamou para um X1 de Craque 26 (${m.mins} min)!</b>
    <small>${atPc ? 'O jogo abre sozinho quando você aceitar.' : 'Vá até o seu PC para aceitar: o convite vale por 1 minuto.'}</small>
    <div class="x1-acts">${atPc ? '<button class="btn small primary" data-a="yes">Aceitar</button>' : ''}<button class="btn small" data-a="no">Recusar</button></div></div>`);
  document.body.appendChild(card);
  const here = card;
  card.addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    closeCard();
    if (b.dataset.a === 'yes') {
      if (window.__os) window.__os.launchGame('craque');
      net.call('fcRespond', { from: m.from, ok: true, team: craqueCfg().team }).catch(err => toast(err.message, 'bad'));
    } else net.call('fcRespond', { from: m.from, ok: false }).catch(() => {});
  });
  setTimeout(() => { if (card === here) closeCard(); }, 60000);
});
on('msg:fccancel', () => closeCard());

on('msg:fcstart', m => {
  closeCard();
  const os = window.__os;
  const w = os && os.launchGame('craque');
  if (!w || !w.host) { net.call('fcLeave').catch(() => {}); return; }
  os.focusWin(w);
  startCraqueOnline(w.host, m);
});

on('msg:fcend', m => {
  const os = window.__os;
  const w = os && os.wins.find(x => x.key === KEY);
  if (w && w.host) endOnline(w.host, m);
  else toast(m.result === 'win' ? '🏆 Você venceu o X1 de Craque 26!' : m.result === 'draw' ? 'O X1 de Craque 26 empatou.' : 'Você perdeu o X1 de Craque 26.', m.result === 'win' ? 'good' : 'warn');
});
