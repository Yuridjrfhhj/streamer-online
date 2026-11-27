// Menu dos jogos de sala: sozinho, salas online, partida em andamento e resultado.
import { on } from '../core.js';
import { net } from '../net.js';
import { esc, toast } from '../ui/ui.js';
import { sfx } from '../audio.js';
import { gmHtml, gmCommon, gmChips, gmRow } from '../ui/gamemenu.js';
import { TRACKS, TRACK_IDS, RACE_CARS, RACE_COLORS } from '/shared/pista.js';
import { SAIDA_LEVELS } from '/shared/saida.js';
import { FORT_LEVELS } from '/shared/fortim.js';
import { MARE_LEVELS, SPECIES } from '/shared/mare.js';
import { TROPECO_LEVELS, KIND_NAME } from '/shared/tropeco.js';
import { CASCO_MAPS, CASCO_LEVELS, TEAM_NAME, TEAM_COLOR, GOAL } from '/shared/casco.js';
import { MOUNTS, NEVE_LEVELS, PEN } from '/shared/neve.js';
import { ORBITA_LEVELS } from '/shared/orbita.js';

const fmtT = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor(s * 10 % 10))}`;
const formKey = id => `vds-sala-${id}`;
const kg = v => (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace('.', ',') + ' kg';

const UI = {
  pistaquente: {
    solo: 'CORRIDA RÁPIDA', soloHint: 'Você contra os bots',
    online: 'Corrida online', onlineHint: 'Jogadores de qualquer servidor',
    form: { track: 'neon', laps: 3, bots: 5, level: 'normal', car: 'hatch', color: RACE_COLORS[0] },
    cfg: f => ({ track: f.track, laps: f.laps, bots: f.bots, level: f.level }),
    pick: f => ({ car: f.car, color: f.color }),
    panel(host, f) {
      const c = RACE_CARS[f.car];
      const bar = (n, v) => `<div class="pq-bar"><span>${n}</span><i><u style="width:${Math.round(v * 100)}%"></u></i></div>`;
      return `<div class="gm-panel"><h3>${esc(c.name)}</h3>${bar('Velocidade', c.max / 58)}${bar('Aceleração', c.accel / 15)}${bar('Curva', c.grip / 5.4)}
        ${gmRow('Carro', gmChips(Object.entries(RACE_CARS).map(([k, v]) => [k, esc(v.short)]), f.car, 'sl:o:car'))}
        ${gmRow('Cor', `<div class="gm-chips">${RACE_COLORS.map(x => `<button class="pq-swatch ${x === f.color ? 'on' : ''}" style="background:${x}" data-gw="sl:o:color:${x}"></button>`).join('')}</div>`)}
        ${gmRow('Circuito', gmChips(TRACK_IDS.map(k => [k, esc(TRACKS[k].name)]), f.track, 'sl:o:track'))}
        ${gmRow('Voltas', gmChips([2, 3, 5].map(n => [n, n]), f.laps, 'sl:n:laps'))}
        ${gmRow('Bots', gmChips([0, 3, 5, 7].map(n => [n, n]), f.bots, 'sl:n:bots'))}
        ${gmRow('Nível', gmChips([['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']], f.level, 'sl:o:level'))}
        <div class="gm-note">${esc(TRACKS[f.track].sub)}</div></div>`;
    },
    result(r) {
      const rows = r.rows.map((x, i) => `<div class="gm-li ${x.me ? 'me' : ''}"><b>${i + 1}º</b><span class="grow"><b>${esc(x.name)}</b>${x.bot ? '<small>bot</small>' : ''}</span><span>${x.t ? fmtT(x.t) : 'não terminou'}</span></div>`).join('');
      return { title: r.pos === 1 ? '1º lugar!' : `${r.pos}º lugar`, body: `${r.best ? `<div class="gm-note">Melhor volta: ${fmtT(r.best)}${r.record ? ' (seu recorde)' : ''}</div>` : ''}<div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.races || 0} corridas • ${s.wins || 0} vitórias` : ''),
  },
  fortim: {
    solo: 'Novo acampamento', soloHint: 'Sozinho, do primeiro dia',
    online: 'Jogar com amigos', onlineHint: 'Até 4 pessoas na mesma base',
    form: { level: 'normal' },
    cfg: f => ({ level: f.level }),
    pick: () => null,
    panel(host, f, d) {
      return `<div class="gm-panel"><h3>O acampamento</h3>
        ${d && d.save ? `<div class="gm-note" style="margin-bottom:.6em">Você parou no dia ${d.save.night}, com ${d.save.wood} de madeira e ${d.save.stone} de pedra.</div>` : ''}
        ${gmRow('Dificuldade', gmChips(Object.entries(FORT_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="gm-note">De dia, corte árvores e quebre pedras para levantar muros e torres. À noite, as hordas vêm atrás da fogueira: se ela apagar, acabou.${d && d.best ? ` Seu recorde: ${d.best} ${d.best === 1 ? 'noite' : 'noites'}.` : ''}</div></div>`;
    },
    result(r) {
      return { title: 'A fogueira apagou', body: `<div class="gm-stat"><span><b>${r.night}</b>${r.night === 1 ? 'noite' : 'noites'}</span><span><b>${r.kills}</b>abates</span><span><b>${r.built}</b>blocos</span></div>` };
    },
    extraItems: d => (d && d.save ? [['sl:cont', 'Continuar', `Dia ${d.save.night} • a partida salva`, 'pri']] : []),
    stats: () => '',
  },
  ultimasaida: {
    solo: 'Entrar sozinho', soloHint: 'Se ele te pegar, acabou',
    online: 'Entrar com amigos', onlineHint: 'De 1 a 4 pessoas',
    form: { level: 'normal' },
    cfg: f => ({ level: f.level }),
    pick: () => null,
    panel(host, f) {
      return `<div class="gm-panel"><h3>Ala norte, 3h da manhã</h3>
        ${gmRow('Dificuldade', gmChips(Object.entries(SAIDA_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="gm-note">Ache 3 fusíveis, ligue 2 geradores e corra para a saída. Correr faz barulho, e ele escuta. Dá para se esconder nos armários.</div></div>`;
    },
    result(r) {
      const rows = r.rows.map(x => `<div class="gm-li ${x.me ? 'me' : ''}"><span class="grow"><b>${esc(x.name)}</b></span><span>${x.out ? 'escapou' : 'ficou para trás'}</span></div>`).join('');
      return { title: r.win ? 'Você saiu.' : 'Ele te achou.', body: `<div class="gm-note">Tempo: ${fmtT(r.t)}</div><div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.tries || 0} tentativas • ${s.esc || 0} fugas` : ''),
  },
  maremansa: {
    solo: 'Pescar agora', soloHint: 'Você, o lago e quem mais aparecer',
    online: 'Torneio online', onlineHint: 'Até 6 pescadores, de qualquer servidor',
    form: { mins: 5, bots: 3, level: 'normal' },
    cfg: f => ({ mins: f.mins, bots: f.bots, level: f.level }),
    pick: () => null,
    panel(host, f, d) {
      const st = d && d.stats;
      return `<div class="gm-panel"><h3>Torneio do lago</h3>
        ${gmRow('Duração', gmChips([3, 5, 8].map(n => [n, `${n} min`]), f.mins, 'sl:n:mins'))}
        ${gmRow('Outros pescadores', gmChips([0, 1, 3, 5].map(n => [n, n ? `${n} bots` : 'ninguém']), f.bots, 'sl:n:bots'))}
        ${gmRow('Lago', gmChips(Object.entries(MARE_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="mm-fish">${SPECIES.map(s => `<i style="background:${s.c}"></i><span>${s.name}</span><span>${kg(s.a)} a ${kg(s.b)}</span>`).join('')}</div>
        <div class="gm-note">Ganha quem somar mais quilos. Lance perto das sombras: as maiores ficam no meio do lago, brigam mais e arrebentam a linha de quem não solta.${st && st.big ? ` Seu maior peixe: ${esc(st.bigName)} de ${kg(st.big)}.` : ''}</div></div>`;
    },
    result(r) {
      const rows = r.rows.map((x, i) => `<div class="gm-li ${x.me ? 'me' : ''}"><b>${i + 1}º</b><span class="grow"><b>${esc(x.name)}</b><small>${x.n} ${x.n === 1 ? 'peixe' : 'peixes'}${x.big ? ` • maior: ${esc(x.bigName)} de ${kg(x.big)}` : ''}</small></span><span>${kg(x.kg)}</span></div>`).join('');
      return { title: r.win ? 'Campeão do lago!' : r.n ? `${r.pos}º lugar` : 'Hoje o peixe ganhou', body: `<div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.games || 0} torneios • ${s.wins || 0} vitórias • ${s.fish || 0} peixes` : ''),
  },
  tropeco: {
    solo: 'CORRER!', soloHint: 'Você contra os bots',
    online: 'Festa online', onlineHint: 'Até 10 corredores, de qualquer servidor',
    form: { bots: 7, level: 'normal' },
    cfg: f => ({ bots: f.bots, level: f.level }),
    pick: () => null,
    panel(host, f, d) {
      const st = d && d.stats;
      return `<div class="gm-panel"><h3>A corrida</h3>
        ${gmRow('Bots', gmChips([0, 3, 5, 7, 9].map(n => [n, n]), f.bots, 'sl:n:bots'))}
        ${gmRow('Nível dos bots', gmChips(Object.entries(TROPECO_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="tp-kinds">${Object.values(KIND_NAME).map(n => `<span>${n}</span>`).join('')}</div>
        <div class="gm-note">Cada corrida sorteia 6 trechos dos 7. Quem cai volta do último ponto de controle, e ganha quem cruzar a chegada primeiro.${st && st.best ? ` Seu melhor tempo: ${fmtT(st.best)}.` : ''}</div></div>`;
    },
    result(r) {
      const rows = r.rows.map((x, i) => `<div class="gm-li ${x.me ? 'me' : ''}"><b>${i + 1}º</b><span class="grow"><b>${esc(x.name)}</b>${x.bot ? '<small>bot</small>' : ''}</span><span>${x.t ? fmtT(x.t) : `parou no trecho ${Math.min(6, x.cp + 1)}`}</span></div>`).join('');
      return { title: r.win ? 'A coroa é sua!' : r.t ? `${r.pos}º lugar` : 'Não deu tempo', body: `${r.record ? '<div class="gm-note">Seu melhor tempo até agora!</div>' : ''}<div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.races || 0} corridas • ${s.wins || 0} coroas • ${s.fin || 0} chegadas` : ''),
  },
  cascoduro: {
    solo: 'Entrar em combate', soloHint: 'Você e os bots contra os bots',
    online: 'Batalha online', onlineHint: 'Até 4 contra 4, de qualquer servidor',
    form: { map: 'duna', size: 4, level: 'normal', mins: 6 },
    cfg: f => ({ map: f.map, size: f.size, level: f.level, mins: f.mins, bots: 1 }),
    pick: () => null,
    panel(host, f) {
      return `<div class="gm-panel"><h3>Ordem de operação</h3>
        ${gmRow('Mapa', gmChips(Object.entries(CASCO_MAPS).map(([k, v]) => [k, esc(v.name)]), f.map, 'sl:o:map'))}
        ${gmRow('Times', gmChips([2, 3, 4].map(n => [n, `${n} contra ${n}`]), f.size, 'sl:n:size'))}
        ${gmRow('Duração', gmChips([4, 6, 10].map(n => [n, `${n} min`]), f.mins, 'sl:n:mins'))}
        ${gmRow('Bots', gmChips(Object.entries(CASCO_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="gm-note">Fique no círculo do meio para dominar o ponto: ele rende 1 ponto por segundo, e cada tanque destruído vale 4. Ganha quem fizer ${GOAL} ou estiver na frente quando o tempo acabar. Tiro por trás tira metade da blindagem.</div></div>`;
    },
    result(r) {
      const rows = r.rows.map(x => `<div class="gm-li ${x.me ? 'me' : ''}"><i style="width:.5em;height:1.6em;background:${TEAM_COLOR[x.team]}"></i><span class="grow"><b>${esc(x.name)}</b>${x.bot ? '<small>bot</small>' : ''}</span><span>${x.k} abates • ${x.d} perdas</span></div>`).join('');
      return { title: r.draw ? 'Empate' : r.win ? 'Vitória!' : 'Derrota', body: `<div class="gm-note">${TEAM_NAME[0]} ${r.sc[0]} × ${r.sc[1]} ${TEAM_NAME[1]} • você lutou pelo time ${TEAM_NAME[r.team]}</div><div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.games || 0} batalhas • ${s.wins || 0} vitórias • ${s.kills || 0} tanques destruídos` : ''),
  },
  nevesolta: {
    solo: 'Descer agora', soloHint: 'Contra os bots, ou sozinho contra o relógio',
    online: 'Desafio online', onlineHint: 'Até 6 na mesma montanha, de qualquer servidor',
    form: { mt: 'pico', bots: 3, level: 'normal' },
    cfg: f => ({ mt: f.mt, bots: f.bots, level: f.level }),
    pick: () => null,
    panel(host, f, d) {
      const best = (d && d.stats && d.stats.best) || {};
      return `<div class="gm-panel"><h3>Escolha a montanha</h3>
        <div class="ns-mounts">${Object.entries(MOUNTS).map(([k, m]) => `<button class="ns-m ${k === f.mt ? 'on' : ''}" data-gw="sl:o:mt:${k}"><b>${esc(m.name)}</b><small>${esc(m.sub)}</small><i>${best[k] ? `recorde ${fmtT(best[k])}` : 'sem recorde'}</i></button>`).join('')}</div>
        ${gmRow('Rivais', gmChips([0, 1, 3, 5].map(n => [n, n ? `${n} bots` : 'só o relógio']), f.bots, 'sl:n:bots'))}
        ${gmRow('Nível', gmChips(Object.entries(NEVE_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        <div class="gm-note">Passe entre as bandeiras: cada portão perdido soma ${PEN} segundos. Nas rampas, gire no ar com A ou D e aterrisse reto para ganhar velocidade.</div></div>`;
    },
    result(r) {
      const rows = r.rows.map((x, i) => `<div class="gm-li ${x.me ? 'me' : ''}"><b>${i + 1}º</b><span class="grow"><b>${esc(x.name)}</b><small>${x.gates}/${r.total} portões${x.pen ? ` • +${x.pen} s` : ''}</small></span><span>${x.t ? fmtT(x.t) : 'não chegou'}</span></div>`).join('');
      return { title: r.win ? 'Mais rápido da montanha!' : r.t ? `${r.pos}º lugar` : 'Não deu tempo', body: `<div class="gm-note">${esc(MOUNTS[r.mt].name)}${r.record ? ' • novo recorde seu!' : ''}</div><div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.runs || 0} descidas • ${s.wins || 0} vitórias` : ''),
  },
  orbitazero: {
    solo: 'Decolar', soloHint: 'Você contra os pilotos-robô',
    online: 'Combate online', onlineHint: 'Até 6 pilotos, de qualquer servidor',
    form: { bots: 5, level: 'normal', kills: 12, mins: 5 },
    cfg: f => ({ bots: f.bots, level: f.level, kills: f.kills, mins: f.mins }),
    pick: () => null,
    panel(host, f) {
      return `<div class="gm-panel"><h3>Missão: Estação Aurora</h3>
        ${gmRow('Pilotos-robô', gmChips([0, 2, 3, 5].map(n => [n, n]), f.bots, 'sl:n:bots'))}
        ${gmRow('Nível', gmChips(Object.entries(ORBITA_LEVELS).map(([k, v]) => [k, esc(v.name)]), f.level, 'sl:o:level'))}
        ${gmRow('Vence com', gmChips([8, 12, 20].map(n => [n, `${n} abates`]), f.kills, 'sl:n:kills'))}
        ${gmRow('Tempo', gmChips([3, 5, 8].map(n => [n, `${n} min`]), f.mins, 'sl:n:mins'))}
        <div class="gm-note">O escudo segura os primeiros tiros e volta sozinho se você ficar 3 segundos sem levar dano. Mire no losango à frente de cada nave: é onde ela vai estar quando o laser chegar. Atirar demais esquenta o laser.</div></div>`;
    },
    result(r) {
      const rows = r.rows.map((x, i) => `<div class="gm-li ${x.me ? 'me' : ''}"><b>${i + 1}º</b><i style="width:.5em;height:1.4em;background:${x.c}"></i><span class="grow"><b>${esc(x.name)}</b>${x.bot ? '<small>robô</small>' : ''}</span><span>${x.k} abates • ${x.d} quedas</span></div>`).join('');
      return { title: r.win ? 'Ás da órbita!' : `${r.pos}º lugar`, body: `<div class="gm-list" style="margin-top:.6em">${rows}</div>` };
    },
    stats: s => (s ? `${s.games || 0} combates • ${s.wins || 0} vitórias • ${s.kills || 0} abates` : ''),
  },
};

function form(host) {
  if (host.slForm) return host.slForm;
  const ui = UI[host.gameId];
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(formKey(host.gameId)) || '{}'); } catch { /* sem armazenamento */ }
  host.slForm = { ...ui.form, ...saved };
  return host.slForm;
}
function saveForm(host) { try { localStorage.setItem(formKey(host.gameId), JSON.stringify(host.slForm)); } catch { /* sem armazenamento */ } }

function roomsHtml(host, d, f) {
  const list = d.rooms.map(r => `<div class="gm-li"><span class="grow"><b>${esc(r.name)}</b><small>${r.n}/${r.max}${r.playing ? ' • em partida' : ''}</small></span><button class="btn small primary" data-gw="sl:join:${esc(r.id)}" ${r.playing || r.n >= r.max ? 'disabled' : ''}>Entrar</button></div>`).join('');
  return `<div class="gm-panel"><h3>Salas abertas</h3><div class="gm-list">${list || '<div class="gm-note">Nenhuma sala aberta. Crie a primeira!</div>'}</div>
    <div class="gm-inline" style="margin-top:.8em"><input id="slCode" class="gm-input" maxlength="5" placeholder="Código de sala privada" value="${esc(host.slCode || '')}"><button class="btn small" data-gw="sl:code">Entrar</button></div>
    <div class="gm-inline" style="margin-top:.5em"><button class="btn small primary" data-gw="sl:create:public">Criar sala pública</button><button class="btn small" data-gw="sl:create:private">Criar sala privada</button></div></div>`;
}

function lobbyHtml(host, r, f) {
  const ui = UI[host.gameId];
  const isHost = r.host === host.myId;
  const mem = r.members.map(m => `<div class="gm-li ${m.id === host.myId ? 'me' : ''}"><span class="grow"><b>${r.host === m.id ? '★ ' : ''}${esc(m.name)}</b>${m.pick && RACE_CARS[m.pick.car] ? `<small>${esc(RACE_CARS[m.pick.car].short)}</small>` : ''}</span></div>`).join('');
  return `<div class="gm-panel"><h3>${esc(r.name)}</h3>${r.code ? `<div class="gm-note" style="margin-bottom:.5em">Código: <b>${esc(r.code)}</b></div>` : ''}
      <div class="gm-list">${mem}</div><div class="gm-note" style="margin:.4em 0">${r.members.length}/${r.max} pessoas${isHost ? '' : '. Esperando quem criou a sala começar.'}</div></div>
    ${isHost ? ui.panel(host, f, host.slData) : ''}`;
}

export function salaMenu(host, first) {
  host.myId = window.__game && window.__game.S.myId;
  host.menuClick = k => click(host, k);
  stopPoll(host);
  if (host.sim.online) { pauseMenu(host); return; }
  host.slKey = '';
  draw(host, first);
  poll(host);
  host.lobbyT = setInterval(() => poll(host), 2500);
}

function stopPoll(host) { if (host.lobbyT) { clearInterval(host.lobbyT); host.lobbyT = null; } }

function poll(host) {
  net.call('salaHome', { game: host.gameId }).then(d => {
    if (host.dead || host.sim.online || !host.paused || host.gmPage) return;
    host.slData = d;
    draw(host, host.first);
  }).catch(() => {});
}

function draw(host, first) {
  const a = document.activeElement;
  if (a && a.id === 'slCode' && host.over.contains(a)) return;
  const ui = UI[host.gameId], f = form(host), d = host.slData;
  let items, main, foot = ui.stats(d && d.stats);
  if (host.slResult) {
    const r = ui.result(host.slResult);
    items = [['sl:ok', 'Continuar', '', 'pri']];
    main = `<div class="gm-panel"><div class="gm-big">${r.title}</div>${r.body}</div>`;
  } else if (d && d.room) {
    const isHost = d.room.host === host.myId;
    items = [isHost && ['sl:start', 'Começar', '', 'pri'], ['sl:leave', 'Sair da sala', ''], ...gmCommon()];
    main = lobbyHtml(host, d.room, f);
  } else if (host.slPage === 'salas') {
    items = [['sl:home', 'Voltar', ''], ...gmCommon()];
    main = d ? roomsHtml(host, d, f) : '<div class="gm-panel"><div class="spinner"></div></div>';
  } else {
    items = [...(ui.extraItems ? ui.extraItems(d) : []), ['sl:solo', ui.solo, ui.soloHint, ui.extraItems && d && d.save ? '' : 'pri'], ['sl:salas', ui.online, ui.onlineHint], ...gmCommon()];
    main = ui.panel(host, f, d);
  }
  const html = gmHtml(host, { items, main, foot });
  if (html === host.slKey) return;
  host.slKey = html;
  host.over.innerHTML = html;
  const cd = host.over.querySelector('#slCode');
  if (cd) cd.oninput = () => { host.slCode = cd.value.toUpperCase(); };
  void first;
}

function pauseMenu(host) {
  const alone = host.sim.kind === 'solo';
  host.over.innerHTML = gmHtml(host, {
    tag: alone ? 'Pausado' : 'A partida continua rolando',
    items: [['play', host.slReady ? 'Voltar ao jogo' : 'Entrar na partida', '', 'pri'], ['sl:give', alone ? 'Terminar a partida' : 'Sair da partida', ''], ['gm:gfx', 'Gráficos', '', 'sec'], ['gm:keys', 'Controles', '', 'sec']],
  });
  if (alone) net.call('salaPause', { on: true }).catch(() => {});
}

function act(host, p) { p.then(() => poll(host)).catch(e => { toast(e.message, 'bad'); poll(host); }); }

function startSolo(host, extra = {}) {
  const ui = UI[host.gameId], f = form(host);
  // o mouse só prende durante um clique: já pede agora, e a partida entra logo depois
  if (host.def.look) host.resume();
  net.call('salaCreate', { game: host.gameId, kind: 'solo', cfg: { ...ui.cfg(f), ...extra }, pick: ui.pick(f), start: true, name: 'Sozinho' }).catch(e => { toast(e.message, 'bad'); host.active = false; host.showMenu(host.first); });
}

function click(host, k) {
  const ui = UI[host.gameId], f = form(host);
  if (k === 'play' && host.sim.online) { net.call('salaPause', { on: false }).catch(() => {}); return false; }
  if (!k.startsWith('sl:')) return false;
  const parts = k.split(':');
  const cmd = parts[1];
  const redraw = () => { host.slKey = ''; draw(host, host.first); };
  switch (cmd) {
    case 'solo': startSolo(host); return true;
    case 'cont': startSolo(host, { cont: true }); return true;
    case 'salas': host.slPage = 'salas'; redraw(); poll(host); return true;
    case 'home': host.slPage = null; redraw(); return true;
    case 'ok': host.slResult = null; redraw(); poll(host); return true;
    case 'give': net.call('salaLeave').catch(() => {}); endMatch(host); return true;
    case 'leave': act(host, net.call('salaLeave')); return true;
    case 'start': act(host, net.call('salaStart')); return true;
    case 'code': {
      const c = (host.slCode || '').trim();
      if (!c) { toast('Digite o código da sala.', 'warn'); return true; }
      act(host, net.call('salaJoin', { code: c, pick: ui.pick(f) }));
      return true;
    }
    case 'join': act(host, net.call('salaJoin', { id: parts[2], pick: ui.pick(f) })); return true;
    case 'create': act(host, net.call('salaCreate', { game: host.gameId, kind: parts[2], cfg: ui.cfg(f), pick: ui.pick(f) })); return true;
    case 'o': case 'n': {
      const key = parts[2];
      f[key] = cmd === 'n' ? +parts[3] : parts.slice(3).join(':');
      saveForm(host);
      if (host.sim.setPreview) host.sim.setPreview(f);
      const room = host.slData && host.slData.room;
      if (room) {
        const pick = ui.pick(f);
        if (pick && key in pick) net.call('salaPick', { pick }).then(() => poll(host)).catch(() => {});
        else if (room.host === host.myId) net.call('salaCfg', { cfg: ui.cfg(f) }).then(() => poll(host)).catch(e => toast(e.message, 'bad'));
      }
      redraw();
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- começar e terminar
export function salaBegin(host, m) {
  if (!host.running) { host.pendingOnline = m; return; }
  stopPoll(host);
  host.slResult = null;
  host.slReady = false;
  host.gmPage = null;
  const wasActive = host.active;
  host.sim.begin(m);
  host.first = false;
  sfx('note');
  // quem não usa o mouse já entra jogando; quem usa precisa de um clique, se ele ainda não estiver preso
  if (!host.def.look) { host.active = true; host.hideOver(); host.slReady = true; return; }
  if (wasActive) { host.hideOver(); host.slReady = true; return; }
  host.showMenu(false);
}

function endMatch(host) {
  if (document.pointerLockElement) document.exitPointerLock();
  host.active = false;
  host.sim.end();
  host.first = true;
  host.slPage = null;
  host.showMenu(true);
}

export const salaClose = () => { net.call('salaLeave').catch(() => {}); };

const hostOf = game => {
  const os = window.__os;
  const w = os && os.wins.find(x => x.key === 'game:' + game);
  return w && w.host ? w.host : null;
};
const anyHost = () => Object.keys(UI).map(hostOf).find(h => h && h.sim && h.sim.online) || null;

on('msg:sls', m => { const h = anyHost(); if (h && h.sim && h.sim.online) h.sim.applySnap(m); });
on('msg:slstart', m => {
  const os = window.__os;
  const w = os && os.launchGame(m.game);
  if (!w || !w.host) { net.call('salaLeave').catch(() => {}); return; }
  os.focusWin(w);
  salaBegin(w.host, m);
});
on('msg:slroom', m => {
  const h = hostOf(m.r.game);
  if (!h || h.sim.online || !h.slData) return;
  h.slData.room = m.r;
  draw(h, h.first);
});
on('msg:slres', m => {
  const h = hostOf(m.game);
  if (!h) return;
  h.slResult = m.res;
  h.simEvent(m.res.win || m.res.pos === 1 ? 'win' : 'lose');
  sfx(m.res.win || m.res.pos === 1 ? 'ach' : 'miss');
});
on('msg:slend', m => { const h = hostOf(m.game); if (h && h.sim && h.sim.online) endMatch(h); });
