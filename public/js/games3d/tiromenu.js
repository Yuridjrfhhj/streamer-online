// Menu do Tiro Certo: salas, ranqueada, campeonato e o que acontece fora da partida. Recebe também as mensagens do servidor.
import { S, on } from '../core.js';
import { net } from '../net.js';
import { esc, toast } from '../ui/ui.js';
import { sfx } from '../audio.js';
import { TIRO_MAPS, TIRO_MAP_IDS } from '/shared/tiromaps.js';
import { BOT_LEVELS, MAX_TEAM, TEAM_NAMES, TEAM_COLORS, RANKS, WEAPONS } from '/shared/tirosim.js';
import { money } from '/shared/logic.js';
import { gmHtml } from '../ui/gamemenu.js';

const GAME_KEY = 'game:tirocerto';
const TABS = [['jogar', 'Jogar'], ['rank', 'Ranqueada'], ['camp', 'Campeonato']];

const chips = (list, cur, prefix) => `<div class="gw-chips tm-chips">${list.map(([k, n]) => `<button class="gw-chip ${k === cur ? 'on' : ''}" data-gw="${prefix}:${k}">${esc(n)}</button>`).join('')}</div>`;
const MAP_LIST = TIRO_MAP_IDS.map(id => [id, TIRO_MAPS[id].name]);
const SIZE_LIST = [1, 2, 3, 4, 5].map(n => [String(n), `${n} × ${n}`]);
const LEVEL_LIST = Object.entries(BOT_LEVELS).map(([k, v]) => [k, v.name]);
const fmtWhen = at => { const d = new Date(at); return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
function countdown(ms) {
  if (ms <= 0) return 'agora';
  const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}min`;
  return m ? `${m}min ${s % 60}s` : `${s}s`;
}

// ---------------------------------------------------------------- abas
function roomHtml(host, r) {
  const me = S.myId;
  const isHost = r.host === me;
  const col = t => {
    const list = r.members.filter(m => m.team === t);
    const free = Math.max(0, r.size - list.length);
    const botRow = r.fill && free ? `<div class="tm-mem bot">🤖 ${free} bot${free > 1 ? 's' : ''} (${BOT_LEVELS[r.level].name})</div>` : '';
    return `<div class="tm-team" style="--tc:${TEAM_COLORS[t]}"><div class="tm-team-h"><b>TIME ${TEAM_NAMES[t]}</b><span>${list.length}/${r.size}</span></div>
      ${list.map(m => `<div class="tm-mem ${m.id === me ? 'me' : ''}">${m.id === r.host ? '👑 ' : ''}${esc(m.name)}<small>${esc(m.tier)}</small></div>`).join('')}${botRow}
      ${list.some(m => m.id === me) || free <= 0 ? '' : `<button class="btn small" data-gw="team:${t}">Entrar neste time</button>`}</div>`;
  };
  const n = [0, 1].map(t => r.members.filter(m => m.team === t).length);
  const canStart = r.fill || (n[0] >= 1 && n[1] >= 1);
  return `<div class="tm-body"><div class="tm-room-h"><h3>${esc(r.name)}</h3>
      <span class="tm-tag">${r.kind === 'private' ? '🔒 Privada' : '🌐 Pública'}</span>
      ${r.code ? `<span class="tm-code">Código: <b>${esc(r.code)}</b></span>` : ''}</div>
    <div class="tm-teams">${col(0)}${col(1)}</div>
    ${isHost ? `<div class="tm-opts">
        <label>Mapa</label>${chips(MAP_LIST, r.map, 'map')}
        <label>Tamanho</label>${chips(SIZE_LIST, String(r.size), 'size')}
        <label>Bots</label><div class="gw-chips tm-chips"><button class="gw-chip ${r.fill ? 'on' : ''}" data-gw="fill:1">Completar com bots</button><button class="gw-chip ${r.fill ? '' : 'on'}" data-gw="fill:0">Sem bots</button></div>
        ${r.fill ? `<label>Dificuldade</label>${chips(LEVEL_LIST, r.level, 'level')}` : ''}
      </div>` : `<div class="tm-info">Mapa: <b>${esc(TIRO_MAPS[r.map].name)}</b> • ${r.size} × ${r.size}${r.fill ? ` • com bots ${BOT_LEVELS[r.level].name.toLowerCase()}s` : ''}. Esperando o dono da sala começar.</div>`}
    <div class="gw-btns">
      ${isHost ? `<button class="btn primary" data-gw="start" ${canStart ? '' : 'disabled'}>▶ Começar partida</button>` : ''}
      <button class="btn" data-gw="leave">Sair da sala</button>
    </div>
    ${isHost && !canStart ? '<div class="tm-info">Cada time precisa de pelo menos 1 jogador. Chame alguém ou ligue os bots.</div>' : ''}</div>`;
}

function jogarHtml(host, d) {
  const f = host.tiroForm;
  const rooms = d.rooms.map(r => `<div class="gw-li"><span class="grow"><b>${esc(r.name)}</b><small>${esc(TIRO_MAPS[r.map].name)} • ${r.size} × ${r.size}${r.fill ? ' • com bots' : ''}${r.playing ? ' • em partida' : ''}</small></span><span class="tm-n">${r.n}/${r.size * 2}</span><button class="btn small primary" data-gw="join:${esc(r.id)}">Entrar</button></div>`).join('');
  return `<div class="tm-body tm-cols">
    <div class="tm-col"><h4>Salas públicas</h4><div class="gw-list tm-list">${rooms || '<div class="gw-empty">Nenhuma sala aberta. Crie a primeira!</div>'}</div>
      <h4>Entrar com código</h4><div class="tm-row"><input id="tmCode" class="tm-input" maxlength="5" placeholder="Código da sala privada" value="${esc(f.code || '')}"><button class="btn" data-gw="code">Entrar</button></div>
      <h4>Treinar sozinho</h4><div class="tm-row"><button class="btn primary" data-gw="quick">🤖 Jogar agora contra bots</button></div></div>
    <div class="tm-col"><div class="tm-row tm-between"><h4>Criar sala</h4><button class="btn primary small" data-gw="create">Criar sala</button></div>
      <input id="tmName" class="tm-input" maxlength="32" placeholder="Nome da sala (opcional)" value="${esc(f.name || '')}">
      <label>Quem pode entrar</label>${chips([['public', '🌐 Pública'], ['private', '🔒 Privada, com código']], f.kind, 'fk')}
      <label>Mapa</label>${chips(MAP_LIST, f.map, 'fm')}
      <small class="tm-sub">${esc(TIRO_MAPS[f.map].sub)}</small>
      <label>Tamanho dos times</label>${chips(SIZE_LIST, String(f.size), 'fs')}
      <label>Bots</label>${chips([['1', 'Completar com bots'], ['0', 'Só jogadores']], f.fill ? '1' : '0', 'ff')}
      ${f.fill ? `<label>Dificuldade dos bots</label>${chips(LEVEL_LIST, f.level, 'fl')}` : ''}</div></div>`;
}

function rankHtml(host, d) {
  const me = d.me, q = d.queue;
  const tot = me.rw + me.rl + me.rd;
  const next = RANKS.find(r => r.min > me.mmr);
  return `<div class="tm-body tm-cols">
    <div class="tm-col"><div class="tm-rank" style="--rc:${me.color}"><small>SUA DIVISÃO</small><b>${esc(me.rank)}</b><span>${me.mmr} pontos${next ? ` • faltam ${next.min - me.mmr} para ${esc(next.name)}` : ''}</span>
        <em>${me.rw} vitórias • ${me.rl} derrotas • ${tot} ranqueadas</em></div>
      <div class="tm-info">Só jogadores, sem bots: o servidor junta quem estiver na fila, equilibra os times pelos pontos e sorteia o mapa. A partir de 2 pessoas já começa; quanto mais gente na fila, maiores os times, até 5 × 5. Quem sair no meio perde pontos.</div>
      ${q.in ? `<div class="tm-queue"><div class="spinner"></div><b>Na fila: ${q.n} jogador${q.n === 1 ? '' : 'es'}</b><span>${q.n < 2 ? 'Esperando mais alguém entrar...' : `Começa em ${q.wait ?? 0}s`}</span></div><div class="tm-row"><button class="btn" data-gw="unq">Sair da fila</button></div>` : `<div class="tm-row"><button class="btn primary" data-gw="queue">🏅 Entrar na fila</button></div>`}
      <h4>Suas estatísticas</h4><div class="tm-info">${me.games} partidas • ${me.k} abates • ${me.de} mortes • ${me.a} assistências • ${me.mvp} vezes MVP • ${me.titles} campeonatos</div></div>
    <div class="tm-col"><h4>Ranking do servidor</h4><div class="gw-list tm-list tm-top">${d.top.map((p, i) => `<div class="gw-li"><b class="tm-pos">${i + 1}º</b><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.rank)} • ${p.rw}V ${p.rl}D${p.titles ? ` • 🏆 ${p.titles}` : ''}</small></span><span class="tm-n">${p.mmr}</span></div>`).join('')}</div></div></div>`;
}

function bracketHtml(t) {
  const names = i => (i === null || i === undefined ? '—' : esc(t.teams[i].name));
  return `<div class="tm-bracket">${t.rounds.map((rd, i) => {
    const left = t.rounds.length - i;
    const label = t.status === 'done' && i === t.rounds.length - 1 ? 'Final' : rd.length === 1 ? 'Final' : rd.length === 2 ? 'Semifinal' : `Rodada ${i + 1}`;
    void left;
    return `<div class="tm-round"><h5>${label}</h5>${rd.map(m => `<div class="tm-match ${m.state}"><div class="${m.w === m.a ? 'won' : ''}">${names(m.a)}${m.score ? `<b>${m.score[0]}</b>` : ''}</div><div class="${m.w !== null && m.w === m.b ? 'won' : ''}">${m.b === null ? '<i>passa direto</i>' : names(m.b)}${m.score ? `<b>${m.score[1]}</b>` : ''}</div>${m.state === 'play' ? '<small>ao vivo</small>' : m.state === 'call' ? '<small>chamando...</small>' : ''}</div>`).join('')}</div>`;
  }).join('')}</div>`;
}

function campHtml(host, d) {
  const t = d.tourney;
  if (!t || t.status === 'canceled') {
    return `<div class="tm-body"><div class="gw-empty">🏆 Nenhum campeonato marcado agora.<br>Só o administrador do servidor pode marcar: quando ele definir o dia e o horário, as inscrições abrem aqui.${t && t.note ? `<br><small>${esc(t.name)}: ${esc(t.note)}</small>` : ''}</div></div>`;
  }
  const head = `<div class="tm-camp-h"><h3>🏆 ${esc(t.name)}</h3><span>${fmtWhen(t.at)}</span><span>${t.teamSize} × ${t.teamSize}</span>${t.prize > 0 ? `<span class="tm-prize">Prêmio: ${money(t.prize)}</span>` : ''}</div>`;
  if (t.status === 'open') {
    return `<div class="tm-body">${head}
      <div class="tm-count">Começa em <b>${countdown(t.at - t.now)}</b></div>
      <div class="tm-info">No horário, o servidor monta os times pelos pontos da ranqueada e faz um mata-mata. Cada partida vale 5 minutos, e não existe empate. Na hora da sua partida você recebe um aviso e tem 45 segundos para estar no PC, senão seu time pode perder por W.O.</div>
      <div class="gw-btns">${t.joined ? '<button class="btn" data-gw="tleave">Cancelar inscrição</button>' : '<button class="btn primary" data-gw="tjoin">✍️ Inscrever-se</button>'}</div>
      <h4>${t.entrants.length} inscrito${t.entrants.length === 1 ? '' : 's'}</h4><div class="tm-names">${t.entrants.map(n => `<span>${esc(n)}</span>`).join('') || '<em>Ninguém ainda. Seja o primeiro!</em>'}</div></div>`;
  }
  const myM = t.myMatch;
  const alert = t.status === 'running' && myM ? `<div class="tm-alert">${myM.state === 'call' ? `Sua partida começa em <b>${countdown(myM.at - t.now)}</b>. Fique no PC!` : myM.state === 'play' ? `Sua partida está rolando. <button class="btn small primary" data-gw="join:${esc(myM.room)}">Entrar</button>` : 'Sua partida é a próxima.'}</div>` : '';
  const champ = t.status === 'done' && t.champion !== null ? `<div class="tm-champ">🏆 Campeão: <b>${esc(t.teams[t.champion].name)}</b> ${t.teamSize > 1 ? `<small>${t.teams[t.champion].members.map(esc).join(', ')}</small>` : ''}</div>` : '';
  return `<div class="tm-body">${head}${champ}${alert}${bracketHtml(t)}
    <h4>Times</h4><div class="tm-names">${t.teams.map(tt => `<span class="${tt.out ? 'out' : ''}"><b>${esc(tt.name)}</b>${tt.members.length === 1 && tt.members[0] === tt.name ? '' : `: ${tt.members.map(esc).join(', ')}`}</span>`).join('')}</div></div>`;
}

function resultHtml(r) {
  const res = r.res;
  const win = r.team === res.winner, tie = res.winner < 0;
  return `<div class="tm-body tm-result"><h3 style="color:${tie ? '#fff' : win ? '#ffd166' : '#ff9d8a'}">${tie ? 'Empate' : win ? 'Vitória!' : 'Derrota'} • ${res.score[0]} × ${res.score[1]}</h3>
    ${res.mvp ? `<div class="tm-info">★ MVP: <b>${esc(res.mvp.name)}</b> com ${res.mvp.k} abates e ${res.mvp.score} pontos</div>` : ''}
    ${r.me ? `<div class="tm-info" style="color:${r.me.d >= 0 ? '#8affb2' : '#ff9d8a'}">Ranqueada: ${r.me.d >= 0 ? '+' : ''}${r.me.d} pontos • ${r.me.mmr} (${esc(r.me.rank)})</div>` : ''}
    <div class="gw-btns"><button class="btn primary" data-gw="okres">Continuar</button></div></div>`;
}

// ---------------------------------------------------------------- tela e cliques
export function tiroMenu(host, first) {
  host.menuClick = k => click(host, k);
  host.tiroForm ||= { kind: 'public', map: TIRO_MAP_IDS[0], size: 5, fill: true, level: 'normal', name: '', code: '' };
  host.tiroTab ||= 'jogar';
  stopPoll(host);
  if (host.sim.online) {
    const st = host.sim.st;
    const panel = `<div class="gm-panel"><div class="gm-big">${host.tiroReady ? 'Partida em andamento' : 'Partida encontrada'}</div><div class="gm-note">${esc(TIRO_MAPS[host.sim.mapId].name)} • ${st === 0 ? 'prepare-se' : 'a partida não pausa'}</div></div>`;
    host.over.innerHTML = gmHtml(host, { main: panel, items: [['play', host.tiroReady ? 'Voltar ao jogo' : 'Entrar na partida', '', 'pri'], ['giveup', 'Sair da partida', ''], ['gm:gfx', 'Gráficos', ''], ['gm:keys', 'Controles', '']] });
    return;
  }
  draw(host, first);
  host.lobbyT = setInterval(() => refresh(host), 2500);
  refresh(host);
}

function stopPoll(host) { if (host.lobbyT) { clearInterval(host.lobbyT); host.lobbyT = null; } }

function refresh(host) {
  net.call('tiroHome').then(d => {
    if (host.dead || host.sim.online || !host.paused) return;
    host.tiroData = d;
    draw(host, host.first);
  }).catch(() => {});
}

function draw(host, first) {
  // não redesenha enquanto a pessoa digita
  const a = document.activeElement;
  if (a && a.classList && a.classList.contains('tm-input') && host.over.contains(a)) return;
  const d = host.tiroData;
  let body = '<div class="tm-body"><div class="spinner"></div></div>';
  if (host.tiroResult) body = resultHtml(host.tiroResult);
  else if (d) {
    if (d.room) body = roomHtml(host, d.room);
    else if (host.tiroTab === 'rank') body = rankHtml(host, d);
    else if (host.tiroTab === 'camp') body = campHtml(host, d);
    else body = jogarHtml(host, d);
  }
  const key = body + host.tiroTab;
  if (key === host.tiroKey) return;
  host.tiroKey = key;
  const scroll = host.over.querySelector('.tm-body') ? host.over.querySelector('.tm-body').scrollTop : 0;
  const tourneyDot = d && d.tourney && (d.tourney.status === 'open' || d.tourney.status === 'running');
  const items = [
    ...(d && d.room ? [] : TABS.map(([k, n]) => [`tab:${k}`, `${n}${k === 'camp' && tourneyDot ? ' <i class="gw-badge">!</i>' : ''}`, '', host.tiroTab === k ? 'on' : ''])),
    ['gm:gfx', 'Gráficos', ''], ['gm:keys', 'Controles', ''], ['min', 'Área de trabalho', '', 'low'], ['quit', 'Sair do jogo', '', 'low'],
  ];
  host.over.innerHTML = gmHtml(host, { items, main: body, tag: d && d.me ? `${esc(d.me.rank)} • ${d.me.mmr} pontos` : '' });
  const nb = host.over.querySelector('.tm-body');
  if (nb) nb.scrollTop = scroll;
  // o que foi digitado continua guardado
  const f = host.tiroForm;
  const nm = host.over.querySelector('#tmName'), cd = host.over.querySelector('#tmCode');
  if (nm) nm.oninput = () => { f.name = nm.value; };
  if (cd) cd.oninput = () => { f.code = cd.value.toUpperCase(); };
  void first;
}

function act(host, p) {
  p.then(() => refresh(host)).catch(e => { toast(e.message, 'bad'); refresh(host); });
}

function click(host, k) {
  const f = host.tiroForm;
  const [cmd, arg] = k.includes(':') ? [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)] : [k, ''];
  const redraw = () => { host.tiroKey = ''; draw(host, host.first); };
  switch (cmd) {
    case 'tab': host.tiroTab = arg; redraw(); return true;
    case 'fk': f.kind = arg; redraw(); return true;
    case 'fm': f.map = arg; redraw(); return true;
    case 'fs': f.size = +arg; redraw(); return true;
    case 'ff': f.fill = arg === '1'; redraw(); return true;
    case 'fl': f.level = arg; redraw(); return true;
    case 'create': act(host, net.call('tiroCreate', { name: f.name, kind: f.kind, map: f.map, size: f.size, fill: f.fill, level: f.level })); return true;
    case 'quick': {
      // sala só sua, já com bots e começando
      net.call('tiroCreate', { name: `Treino de ${S.me.name}`, kind: 'private', map: f.map, size: f.size, fill: true, level: f.level }).then(() => net.call('tiroStart')).catch(e => toast(e.message, 'bad'));
      return true;
    }
    case 'join': act(host, net.call('tiroJoin', { id: arg })); return true;
    case 'code': {
      const c = (f.code || '').trim();
      if (!c) { toast('Digite o código da sala.', 'warn'); return true; }
      act(host, net.call('tiroJoin', { code: c }));
      return true;
    }
    case 'leave': act(host, net.call('tiroLeave')); return true;
    case 'team': act(host, net.call('tiroTeam', { team: +arg })); return true;
    case 'map': act(host, net.call('tiroSet', { map: arg })); return true;
    case 'size': act(host, net.call('tiroSet', { size: +arg })); return true;
    case 'fill': act(host, net.call('tiroSet', { fill: arg === '1' })); return true;
    case 'level': act(host, net.call('tiroSet', { level: arg })); return true;
    case 'start': act(host, net.call('tiroStart')); return true;
    case 'queue': act(host, net.call('tiroQueue')); return true;
    case 'unq': act(host, net.call('tiroUnqueue')); return true;
    case 'tjoin': act(host, net.call('tiroTourney', { join: true })); return true;
    case 'tleave': act(host, net.call('tiroTourney', { join: false })); return true;
    case 'okres': host.tiroResult = null; redraw(); refresh(host); return true;
    case 'giveup': net.call('tiroLeave').catch(() => {}); endMatch(host); return true;
  }
  return false;
}

// ---------------------------------------------------------------- começar e terminar a partida
export function beginMatch(host, m) {
  if (!host.running) { host.pendingOnline = m; return; }
  stopPoll(host);
  host.tiroResult = null;
  host.tiroReady = false;
  host.tiroKey = '';
  host.sim.begin(m);
  host.first = false;
  // o navegador só prende o mouse depois de um clique: enquanto isso a partida já está na tela
  host.active = false;
  host.showMenu(false);
  sfx('note');
}

function endMatch(host) {
  if (document.pointerLockElement) document.exitPointerLock();
  host.active = false;
  host.sim.end();
  host.tiroKey = '';
  host.first = true;
  host.showMenu(true);
}

const hostNow = () => {
  const os = window.__os;
  const w = os && os.wins.find(x => x.key === GAME_KEY);
  return w && w.host ? w.host : null;
};

on('msg:tis', m => { const h = hostNow(); if (h && h.sim && h.sim.online) h.sim.applySnap(m); });
on('msg:tistart', m => {
  const os = window.__os;
  const w = os && os.launchGame('tirocerto');
  if (!w || !w.host) { net.call('tiroLeave').catch(() => {}); return; }
  os.focusWin(w);
  beginMatch(w.host, m);
});
on('msg:tiroom', m => {
  const h = hostNow();
  if (!h || h.sim.online || !h.tiroData) return;
  h.tiroData.room = m.r;
  draw(h, h.first);
});
on('msg:tir', m => {
  const h = hostNow();
  if (!h || !h.sim) return;
  h.sim.rank = m.me;
  const mine = h.sim.team;
  h.tiroResult = { res: m.res, me: m.me, team: mine };
  h.simEvent(m.res.winner === mine ? 'win' : m.res.winner < 0 ? 'lose' : 'lose');
  sfx(m.res.winner === mine ? 'ach' : 'miss');
});
on('msg:tiend', () => { const h = hostNow(); if (h && h.sim && h.sim.online) endMatch(h); });
on('msg:ticall', m => {
  sfx('note');
  const os = window.__os;
  if (os) os.launchGame('tirocerto');
});

export const tiroClose = () => { net.call('tiroLeave').catch(() => {}); };
void MAX_TEAM; void WEAPONS;
