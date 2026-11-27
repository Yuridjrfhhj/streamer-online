// Tiro Certo no servidor: salas (públicas, privadas, com bots), ranqueada e o campeonato organizado pelo administrador.
// Toda partida roda aqui: o servidor é o juiz, e os jogadores só mandam comandos e recebem o estado oficial.
import { TiroMatch, BOT_LEVELS, MAX_TEAM, RANKS, rankOf, PRIMARY } from '../../shared/tirosim.js';
import { TIRO_MAP_IDS } from '../../shared/tiromaps.js';
import { GAME_BY_ID } from '../../shared/games.js';
import { pcStats, gamePerf, money } from '../../shared/logic.js';
import { fail } from '../util.js';

const GAME_ID = 'tirocerto';
const TICK_MS = 33, SNAP_EVERY = 2;
const QUEUE_WAIT_MS = 8000, CALL_MS = 45000, BREAK_MS = 20000, ROSTER_ELO_K = 32;
const BOT_NAMES = ['Tonho', 'Zé Bala', 'Dona Cida', 'Marreta', 'Parafuso', 'Bigode', 'Seu Jorge', 'Tia Neide', 'Pneu', 'Biela', 'Careca', 'Maricota'];

function state(g) {
  if (!g.tiro) g.tiro = { rooms: new Map(), byPlayer: new Map(), queue: new Map(), queueAt: 0, timer: null, last: 0, seq: 0, n: 0, resumed: false };
  return g.tiro;
}

export function statsOf(p) {
  return (p.tiro ||= { mmr: 1000, rw: 0, rl: 0, rd: 0, games: 0, w: 0, l: 0, k: 0, de: 0, a: 0, mvp: 0, titles: 0 });
}

function atPc(g, p) {
  const pc = g.activePc(p);
  if (!pc || !pc.d || !pc.d.games || !pc.d.games[GAME_ID]) return false;
  return gamePerf(pcStats(pc), GAME_BY_ID[GAME_ID]).f > 0;
}
function needPc(g, p) {
  if (!atPc(g, p)) fail('Abra o Tiro Certo no seu PC para jogar.');
}
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// ---------------------------------------------------------------- salas
function newRoom(g, o) {
  const X = state(g);
  const id = 'r' + (++X.seq).toString(36);
  let code = '';
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  do { code = Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); } while ([...X.rooms.values()].some(r => r.code === code));
  const r = { id, code, name: o.name, kind: o.kind, hostId: o.hostId || null, map: o.map, size: o.size, fill: !!o.fill, level: o.level || 'normal', members: new Map(), match: null, finished: false, roster: null, tm: o.tm || null, mustWin: !!o.mustWin };
  X.rooms.set(id, r);
  return r;
}

function teamCounts(r) {
  const n = [0, 0];
  for (const m of r.members.values()) n[m.team]++;
  return n;
}

function roomState(g, r) {
  return {
    id: r.id, code: r.kind === 'private' ? r.code : '', name: r.name, kind: r.kind, host: r.hostId, map: r.map, size: r.size, fill: r.fill, level: r.level, playing: !!r.match,
    members: [...r.members.entries()].map(([id, m]) => ({ id, name: g.data.players[id] ? g.data.players[id].name : '?', team: m.team, tier: g.data.players[id] ? rankOf(statsOf(g.data.players[id]).mmr).name : '' })),
  };
}

function sendRoom(g, r) {
  const msg = { t: 'tiroom', r: roomState(g, r) };
  for (const id of r.members.keys()) { const p = g.data.players[id]; if (p) g.sendTo(p, msg); }
}

function addMember(g, r, p, team = null) {
  const X = state(g);
  const n = teamCounts(r);
  const t = team ?? (n[0] <= n[1] ? 0 : 1);
  if (n[t] >= r.size) fail('Esse time está cheio.');
  r.members.set(p.id, { team: t, weapon: 1 });
  X.byPlayer.set(p.id, r);
  X.queue.delete(p.id);
  return t;
}

function deleteRoom(g, r) {
  const X = state(g);
  for (const id of r.members.keys()) if (X.byPlayer.get(id) === r) X.byPlayer.delete(id);
  X.rooms.delete(r.id);
}

function botName(used) {
  const free = BOT_NAMES.filter(n => !used.has(n));
  const n = free.length ? free[Math.floor(Math.random() * free.length)] : `Bot ${used.size + 1}`;
  used.add(n);
  return `${n} [BOT]`;
}

function botEntry(r, team, used) {
  const level = BOT_LEVELS[r.level] || BOT_LEVELS.normal;
  const name = botName(used);
  return { id: 'bot:' + name, name, team, bot: true, skill: Math.max(0.1, Math.min(0.95, level.skill + (Math.random() - 0.5) * 0.12)) };
}

// ---------------------------------------------------------------- início e laço das partidas
function startMatch(g, r) {
  const X = state(g);
  const players = [];
  const used = new Set();
  for (const [id, m] of r.members) {
    const p = g.data.players[id];
    if (p) players.push({ id, name: p.name, team: m.team, weapon: m.weapon });
  }
  if (r.fill) {
    const n = teamCounts(r);
    for (const t of [0, 1]) for (let i = n[t]; i < r.size; i++) players.push(botEntry(r, t, used));
  }
  r.match = new TiroMatch({ map: r.map, players, mustWin: r.mustWin, kind: r.kind });
  r.finished = false;
  r.usedBots = used;
  r.roster = players.filter(e => !e.bot).map(e => ({ id: e.id, team: e.team, left: false, mmr: statsOf(g.data.players[e.id]).mmr }));
  for (const [id] of r.members) {
    const p = g.data.players[id];
    const e = r.match.entOf(id);
    if (p && e) g.sendTo(p, { t: 'tistart', room: r.id, map: r.map, kind: r.kind, i: e.i, team: e.team, name: r.name });
  }
  if (!X.timer) { X.last = Date.now(); X.timer = setInterval(() => tick(g), TICK_MS); }
}

function tick(g) {
  const X = state(g);
  const now = Date.now();
  const dt = Math.min(0.1, (now - X.last) / 1000);
  X.last = now;
  X.n++;
  let active = 0;
  for (const r of [...X.rooms.values()]) {
    const m = r.match;
    if (!m) continue;
    active++;
    m.tick(dt);
    if (X.n % SNAP_EVERY === 0) broadcast(g, r);
    if (m.state === 2 && !r.finished) onFinish(g, r);
    if (m.state === 2 && m.endT <= 0) closeMatch(g, r);
  }
  if (!active && X.timer) { clearInterval(X.timer); X.timer = null; }
}

function broadcast(g, r) {
  const m = r.match;
  const shared = JSON.stringify(m.sharedSnap());
  for (const e of m.ents) {
    if (e.bot) continue;
    const c = g.online.get(e.id);
    if (c && c.ws.readyState === 1) c.ws.send(`{"t":"tis","s":${shared},"y":${JSON.stringify(m.personalSnap(e))}}`);
    else e.ev.length = 0;
  }
}

// comandos do jogador: movimento, tiros, troca de arma e recarga
export function tiroInput(g, c, msg) {
  const r = state(g).byPlayer.get(c.p.id);
  const m = r && r.match;
  if (!m) return;
  const e = m.entOf(c.p.id);
  if (!e) return;
  if (Number.isFinite(msg.rt)) e.lagMs = Math.max(0, Math.min(300, msg.rt / 2 + 100));
  if (Number.isFinite(msg.ts)) e.lastTs = msg.ts;
  if (Number.isInteger(msg.pw) && PRIMARY.includes(msg.pw)) { m.choosePrimary(e, msg.pw); const mem = r.members.get(c.p.id); if (mem) mem.weapon = msg.pw; }
  if (Number.isInteger(msg.w)) m.setWeapon(e, msg.w);
  if (msg.rl) m.reload(e);
  if (Array.isArray(msg.c)) for (const cmd of msg.c.slice(0, 16)) m.applyCmd(e, cmd);
  if (Array.isArray(msg.f)) for (const f of msg.f.slice(0, 6)) if (Array.isArray(f)) m.fireFrom(e, f[0], f[1], f[2]);
}

// ---------------------------------------------------------------- fim de partida: estatísticas, ranqueada e campeonato
function onFinish(g, r) {
  r.finished = true;
  const m = r.match, res = m.result;
  const deltas = {};
  // estatísticas de quem jogou
  for (const row of res.rows) {
    if (row.bot) continue;
    const p = g.data.players[row.id];
    if (!p) continue;
    const s = statsOf(p);
    s.games++; s.k += row.k; s.de += row.d; s.a += row.a;
    if (res.winner >= 0) { if (row.team === res.winner) s.w++; else s.l++; }
    if (res.mvp && res.mvp.id === row.id) s.mvp++;
  }
  if (r.kind === 'ranked') {
    const avg = t => { const l = r.roster.filter(x => x.team === t); return l.reduce((a, x) => a + x.mmr, 0) / Math.max(1, l.length); };
    const A = [avg(0), avg(1)];
    for (const x of r.roster) {
      const p = g.data.players[x.id];
      if (!p) continue;
      const s = statsOf(p);
      const exp = 1 / (1 + Math.pow(10, (A[1 - x.team] - A[x.team]) / 400));
      const score = x.left ? 0 : res.winner < 0 ? 0.5 : res.winner === x.team ? 1 : 0;
      let d = Math.round(ROSTER_ELO_K * (score - exp));
      if (res.mvp && res.mvp.id === x.id) d += 3;
      s.mmr = Math.max(0, s.mmr + d);
      if (x.left || (res.winner >= 0 && res.winner !== x.team)) s.rl++;
      else if (res.winner < 0) s.rd++;
      else s.rw++;
      deltas[x.id] = { d, mmr: s.mmr, rank: rankOf(s.mmr).name };
    }
  }
  if (r.kind === 'tourney' && r.tm) tourneyResult(g, r, res.winner);
  for (const row of res.rows) {
    if (row.bot) continue;
    const p = g.data.players[row.id];
    if (p) g.sendTo(p, { t: 'tir', res, me: deltas[row.id] || null, kind: r.kind });
  }
  g.save();
}

function closeMatch(g, r) {
  r.match = null;
  const X = state(g);
  for (const id of r.members.keys()) {
    const p = g.data.players[id];
    if (p) g.sendTo(p, { t: 'tiend' });
  }
  // ranqueada e campeonato acabam com a partida; as outras salas voltam para a espera
  if (r.kind === 'ranked' || r.kind === 'tourney') { deleteRoom(g, r); return; }
  // quem saiu no meio já não está mais entre os membros; só sobra a sala se ainda houver gente
  if (!r.members.size) { deleteRoom(g, r); return; }
  sendRoom(g, r);
  void X;
}

function leaveRoom(g, p) {
  const X = state(g);
  const r = X.byPlayer.get(p.id);
  X.queue.delete(p.id);
  if (!r) return;
  X.byPlayer.delete(p.id);
  const mem = r.members.get(p.id);
  r.members.delete(p.id);
  if (r.match) {
    const m = r.match;
    if (m.state !== 2) {
      const team = mem ? mem.team : 0;
      m.removeEnt(p.id);
      if (r.roster) { const x = r.roster.find(o => o.id === p.id); if (x) x.left = true; }
      // numa sala com bots, um bot assume o lugar de quem saiu
      if (r.fill && r.members.size) m.addEnt(botEntry(r, team, r.usedBots));
      // um time inteiro saiu: o outro ganha por W.O.
      const h = [m.humansIn(0), m.humansIn(1)];
      const c = [m.teamCount(0), m.teamCount(1)];
      if (m.state !== 2 && (c[0] === 0 || c[1] === 0 || (!r.fill && (h[0] === 0 || h[1] === 0)))) {
        const winner = h[0] === 0 && h[1] === 0 ? (team === 0 ? 1 : 0) : h[0] === 0 ? 1 : 0;
        m.finish(winner, 'wo');
      }
    }
  }
  if (r.hostId === p.id) r.hostId = r.members.keys().next().value || null;
  if (!r.members.size && !r.match) { deleteRoom(g, r); return; }
  if (!r.members.size && r.match && !r.tm) { deleteRoom(g, r); return; }
  sendRoom(g, r);
}

export function tiroDrop(g, p) { leaveRoom(g, p); }

// ---------------------------------------------------------------- ranqueada
function formRanked(g) {
  const X = state(g);
  for (const id of [...X.queue.keys()]) {
    const p = g.data.players[id];
    if (!p || !g.online.get(id) || !atPc(g, p)) X.queue.delete(id);
  }
  const n = X.queue.size;
  if (n < 2) return;
  if (n < MAX_TEAM * 2 && Date.now() - X.queueAt < QUEUE_WAIT_MS) return;
  const count = Math.min(Math.floor(n / 2), MAX_TEAM) * 2;
  const ids = [...X.queue.keys()].slice(0, count);
  const sorted = ids.map(id => g.data.players[id]).sort((a, b) => statsOf(b).mmr - statsOf(a).mmr);
  const map = TIRO_MAP_IDS[Math.floor(Math.random() * TIRO_MAP_IDS.length)];
  const r = newRoom(g, { name: 'Ranqueada', kind: 'ranked', map, size: count / 2, fill: false, mustWin: false });
  // melhor e pior no mesmo time, para equilibrar
  sorted.forEach((p, i) => {
    const t = [0, 1, 1, 0][i % 4];
    r.members.set(p.id, { team: t, weapon: 1 });
    X.byPlayer.set(p.id, r);
    X.queue.delete(p.id);
  });
  startMatch(g, r);
}

function queueInfo(g, p) {
  const X = state(g);
  return { in: X.queue.has(p.id), n: X.queue.size, wait: X.queue.size >= 2 ? Math.max(0, Math.ceil((QUEUE_WAIT_MS - (Date.now() - X.queueAt)) / 1000)) : null };
}

// ---------------------------------------------------------------- campeonato
const T = g => g.data.world.tourney || null;

function tourneyPublic(g, p) {
  const t = T(g);
  if (!t) return null;
  const name = id => (g.data.players[id] ? g.data.players[id].name : '?');
  const myTeam = p ? t.teams.findIndex(tt => tt.ids.includes(p.id)) : -1;
  const cur = t.rounds[t.round];
  const myMatch = cur && p ? cur.find(m => (m.a === myTeam || m.b === myTeam) && m.state !== 'done') : null;
  return {
    id: t.id, name: t.name, at: t.at, teamSize: t.teamSize, prize: t.prize, status: t.status, now: Date.now(),
    entrants: t.entrants.map(name), joined: p ? t.entrants.includes(p.id) : false,
    teams: t.teams.map(tt => ({ name: tt.name, members: tt.ids.map(name), out: !!tt.out })),
    rounds: t.rounds.map(rd => rd.map(m => ({ a: m.a, b: m.b, w: m.w, state: m.state, score: m.score || null, at: m.at || 0 }))),
    round: t.round, champion: t.champion ?? null, myTeam, myMatch: myMatch ? { state: myMatch.state, at: myMatch.at, room: myMatch.room || null } : null, note: t.note || '',
  };
}

function say(g, text) { g.broadcast({ t: 'chat', sys: true, text }); }

function startTourney(g) {
  const t = T(g);
  // só entra quem está no servidor na hora de começar
  const ids = t.entrants.filter(id => g.online.get(id));
  const size = t.teamSize;
  const count = Math.floor(ids.length / size);
  if (count < 2) {
    t.status = 'canceled';
    t.note = `Faltou gente: ${ids.length} inscrito${ids.length === 1 ? '' : 's'} online e o mínimo era ${size * 2}.`;
    say(g, `🏆 O campeonato "${t.name}" foi cancelado: ${t.note}`);
    g.save();
    return;
  }
  const sorted = ids.map(id => g.data.players[id]).sort((a, b) => statsOf(b).mmr - statsOf(a).mmr);
  const teams = Array.from({ length: count }, () => ({ ids: [], name: '', out: false }));
  // sorteio em cobra pelo ranking: os times ficam parecidos
  sorted.slice(0, count * size).forEach((p, i) => {
    const round = Math.floor(i / count), k = i % count;
    teams[round % 2 ? count - 1 - k : k].ids.push(p.id);
  });
  // quem sobrou reforça os times menores, até o limite de 5
  sorted.slice(count * size).forEach((p, i) => { const tm = teams[teams.length - 1 - (i % count)]; if (tm.ids.length < MAX_TEAM) tm.ids.push(p.id); });
  teams.forEach((tm, i) => { tm.name = size === 1 && tm.ids.length === 1 ? g.data.players[tm.ids[0]].name : `Equipe ${i + 1}`; });
  t.teams = teams;
  t.status = 'running';
  t.round = 0;
  t.rounds = [firstRound(count)];
  t.note = '';
  t.mapI = 0;
  say(g, `🏆 Começou o campeonato "${t.name}" com ${count} ${size === 1 ? 'jogadores' : 'equipes'}! Vá para o seu PC e abra o Tiro Certo.`);
  g.save();
}

function firstRound(count) {
  let N = 2;
  while (N < count) N *= 2;
  const out = [];
  for (let i = 0; i < N / 2; i++) {
    const a = i, b = N - 1 - i;
    const A = a < count ? a : null, B = b < count ? b : null;
    if (A !== null && B !== null) out.push({ a: A, b: B, w: null, state: 'wait', at: 0, room: null });
    else if (A !== null || B !== null) out.push({ a: A ?? B, b: null, w: A ?? B, state: 'done', at: 0, room: null, bye: true });
  }
  return out;
}

function callMatch(g, t, m) {
  m.state = 'call';
  m.at = Date.now() + CALL_MS;
  const A = t.teams[m.a], B = t.teams[m.b];
  for (const [mine, rival] of [[A, B], [B, A]]) {
    for (const id of mine.ids) {
      const p = g.data.players[id];
      if (p) {
        g.sendTo(p, { t: 'ticall', secs: Math.round(CALL_MS / 1000), rival: rival.name, name: t.name });
        g.note(p, `🏆 Sua partida do campeonato contra ${rival.name} começa em ${Math.round(CALL_MS / 1000)} segundos. Vá para o seu PC e abra o Tiro Certo!`, 'warn');
      }
    }
  }
}

function launchMatch(g, t, m) {
  const X = state(g);
  const A = t.teams[m.a], B = t.teams[m.b];
  const here = tm => tm.ids.filter(id => { const p = g.data.players[id]; return p && g.online.get(id) && atPc(g, p) && !X.byPlayer.get(id); });
  const a = here(A), b = here(B);
  if (!a.length || !b.length) {
    // time sem ninguém no PC perde por W.O.; se os dois faltarem, passa o de melhor posição
    m.w = !a.length && b.length ? m.b : m.a;
    m.state = 'done';
    m.wo = true;
    say(g, `🏆 ${t.teams[m.w].name} avançou por W.O. no campeonato.`);
    t.teams[m.w === m.a ? m.b : m.a].out = true;
    return;
  }
  const map = TIRO_MAP_IDS[(t.mapI = (t.mapI || 0) + 1) % TIRO_MAP_IDS.length];
  const size = Math.max(A.ids.length, B.ids.length);
  const r = newRoom(g, { name: `${t.name}: ${A.name} x ${B.name}`, kind: 'tourney', map, size, fill: false, mustWin: true, tm: { id: t.id, round: t.round, a: m.a, b: m.b } });
  a.forEach(id => { r.members.set(id, { team: 0, weapon: 1 }); X.byPlayer.set(id, r); X.queue.delete(id); });
  b.forEach(id => { r.members.set(id, { team: 1, weapon: 1 }); X.byPlayer.set(id, r); X.queue.delete(id); });
  m.state = 'play';
  m.room = r.id;
  startMatch(g, r);
}

function tourneyResult(g, r, winner) {
  const t = T(g);
  if (!t || t.id !== r.tm.id) return;
  const m = (t.rounds[r.tm.round] || []).find(x => x.a === r.tm.a && x.b === r.tm.b);
  if (!m || m.state === 'done') return;
  const res = r.match.result;
  m.w = winner === 1 ? m.b : m.a;
  m.state = 'done';
  m.room = null;
  m.score = res.score;
  t.teams[m.w === m.a ? m.b : m.a].out = true;
  say(g, `🏆 ${t.teams[m.a].name} ${res.score[0]} x ${res.score[1]} ${t.teams[m.b].name}: ${t.teams[m.w].name} avançou no campeonato!`);
  g.save();
}

function tourneySecond(g) {
  const t = T(g);
  if (!t) return;
  const now = Date.now();
  if (t.status === 'open') {
    // avisos antes de começar
    for (const [mins, key] of [[10, 'm10'], [5, 'm5'], [1, 'm1']]) {
      if (!t[key] && t.at - now <= mins * 60000 && t.at - now > 0) {
        t[key] = 1;
        say(g, `🏆 O campeonato "${t.name}" começa em ${mins} minuto${mins > 1 ? 's' : ''}! ${t.entrants.length} inscritos. Inscreva-se no Tiro Certo.`);
      }
    }
    if (now >= t.at) startTourney(g);
    return;
  }
  if (t.status !== 'running') return;
  const cur = t.rounds[t.round];
  for (const m of cur) {
    if (m.state === 'wait') callMatch(g, t, m);
    else if (m.state === 'call' && now >= m.at) launchMatch(g, t, m);
  }
  if (!cur.every(m => m.state === 'done')) return;
  const winners = cur.map(m => m.w);
  if (winners.length === 1) {
    finishTourney(g, t, winners[0]);
    return;
  }
  if (!t.breakAt) { t.breakAt = now + BREAK_MS; say(g, '🏆 Fim da rodada do campeonato. A próxima começa em 20 segundos.'); return; }
  if (now < t.breakAt) return;
  t.breakAt = 0;
  const next = [];
  for (let i = 0; i < winners.length; i += 2) next.push({ a: winners[i], b: winners[i + 1], w: null, state: 'wait', at: 0, room: null });
  t.rounds.push(next);
  t.round++;
}

function finishTourney(g, t, champ) {
  t.status = 'done';
  t.champion = champ;
  const team = t.teams[champ];
  const share = team.ids.length ? Math.round(t.prize / team.ids.length * 100) / 100 : 0;
  for (const id of team.ids) {
    const p = g.data.players[id];
    if (!p) continue;
    statsOf(p).titles++;
    if (share > 0) g.earn(p, share, `Prêmio do campeonato ${t.name}`);
    g.note(p, `🏆 Vocês venceram o campeonato "${t.name}"!${share > 0 ? ` Prêmio: ${money(share)}.` : ''}`, 'good');
    g.markMe(p);
  }
  say(g, `🏆 ${team.name} é ${team.ids.length > 1 ? 'a campeã' : 'campeão'} do campeonato "${t.name}"!${t.prize > 0 ? ` Prêmio de ${money(t.prize)}.` : ''}`);
  g.save();
}

// roda uma vez por segundo, junto com o resto do servidor
export function tiroSecond(g) {
  const X = state(g);
  if (!X.resumed) {
    X.resumed = true;
    // servidor reiniciou no meio do campeonato: a partida que estava rolando recomeça
    const t = T(g);
    if (t && t.status === 'running') for (const rd of t.rounds) for (const m of rd) if (m.state === 'play' || m.state === 'call') { m.state = 'wait'; m.room = null; }
  }
  formRanked(g);
  tourneySecond(g);
  // quem desligou o PC sai da sala e da fila (levantar com o jogo aberto não tira ninguém da partida)
  for (const id of [...X.byPlayer.keys(), ...X.queue.keys()]) {
    const p = g.data.players[id];
    if (p && g.online.get(id) && !g.activePc(p)) leaveRoom(g, p);
  }
}

// ---------------------------------------------------------------- comandos do administrador (painel)
export const tiroAdmin = {
  view(g) {
    const t = tourneyPublic(g, null);
    return { tourney: t, rooms: [...state(g).rooms.values()].map(r => ({ name: r.name, kind: r.kind, map: r.map, players: r.members.size, playing: !!r.match })), queue: state(g).queue.size };
  },
  create(g, { name, at, teamSize, prize }) {
    const cur = T(g);
    if (cur && (cur.status === 'open' || cur.status === 'running')) fail('Já existe um campeonato marcado. Cancele o atual primeiro.');
    const n = clean(name, 50);
    if (!n) fail('Dê um nome ao campeonato.');
    const when = Number(at);
    if (!Number.isFinite(when)) fail('Escolha o dia e o horário.');
    if (when < Date.now() - 60000) fail('Esse horário já passou.');
    const size = Math.round(Number(teamSize));
    if (!(size >= 1 && size <= MAX_TEAM)) fail(`Cada time tem de 1 a ${MAX_TEAM} jogadores.`);
    const pr = Math.max(0, Math.min(1e9, Number(prize) || 0));
    g.data.world.tourney = { id: 't' + Date.now().toString(36), name: n, at: when, teamSize: size, prize: pr, status: 'open', entrants: [], teams: [], rounds: [], round: 0, champion: null, note: '' };
    say(g, `🏆 Campeonato marcado: "${n}", dia ${new Date(when).toLocaleDateString('pt-BR')} às ${new Date(when).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Inscreva-se dentro do Tiro Certo!`);
    g.save();
    return true;
  },
  start(g) {
    const t = T(g);
    if (!t || t.status !== 'open') fail('Não há campeonato esperando para começar.');
    t.at = Date.now();
    startTourney(g);
    return true;
  },
  // encerra na hora as partidas que estão rolando, valendo o placar do momento
  endMatches(g) {
    let n = 0;
    for (const r of state(g).rooms.values()) {
      const m = r.match;
      if (!m || m.state === 2) continue;
      n++;
      const [a, b] = m.score;
      if (a !== b) m.finish(a > b ? 0 : 1, 'admin');
      else if (m.mustWin) m.finish(m.teamPoints(0) >= m.teamPoints(1) ? 0 : 1, 'admin');
      else m.finish(-1, 'admin');
    }
    return n;
  },
  cancel(g) {
    const t = T(g);
    if (!t || (t.status !== 'open' && t.status !== 'running')) fail('Não há campeonato ativo para cancelar.');
    const X = state(g);
    for (const r of [...X.rooms.values()]) if (r.kind === 'tourney') { for (const id of r.members.keys()) { const p = g.data.players[id]; if (p) g.sendTo(p, { t: 'tiend' }); } r.match = null; deleteRoom(g, r); }
    t.status = 'canceled';
    t.note = 'Cancelado pelo administrador.';
    say(g, `🏆 O campeonato "${t.name}" foi cancelado pelo administrador.`);
    g.save();
    return true;
  },
};

// ---------------------------------------------------------------- comandos do jogador
export const tiroRpcs = {
  // tudo o que o menu do jogo precisa
  tiroHome(p) {
    const X = state(this);
    const rooms = [...X.rooms.values()].filter(r => r.kind === 'public').map(r => ({ id: r.id, name: r.name, map: r.map, size: r.size, fill: r.fill, level: r.level, n: r.members.size, playing: !!r.match, host: r.hostId && this.data.players[r.hostId] ? this.data.players[r.hostId].name : '' }));
    const s = statsOf(p);
    const mine = X.byPlayer.get(p.id);
    const top = Object.values(this.data.players).map(o => ({ name: o.name, s: statsOf(o) })).sort((a, b) => b.s.mmr - a.s.mmr || (b.s.rw - a.s.rw)).slice(0, 15).map(o => ({ name: o.name, mmr: o.s.mmr, rank: rankOf(o.s.mmr).name, rw: o.s.rw, rl: o.s.rl, titles: o.s.titles }));
    return { rooms, me: { ...s, rank: rankOf(s.mmr).name, color: rankOf(s.mmr).color }, ranks: RANKS, room: mine ? roomState(this, mine) : null, queue: queueInfo(this, p), tourney: tourneyPublic(this, p), top };
  },

  tiroCreate(p, a) {
    const X = state(this);
    needPc(this, p);
    leaveRoom(this, p);
    const kind = a.kind === 'private' ? 'private' : 'public';
    const map = TIRO_MAP_IDS.includes(a.map) ? a.map : TIRO_MAP_IDS[0];
    const size = Math.max(1, Math.min(MAX_TEAM, Math.round(Number(a.size) || 5)));
    const name = clean(a.name, 32) || `Sala de ${p.name}`;
    const r = newRoom(this, { name, kind, hostId: p.id, map, size, fill: !!a.fill, level: BOT_LEVELS[a.level] ? a.level : 'normal' });
    addMember(this, r, p);
    void X;
    return roomState(this, r);
  },

  tiroJoin(p, a) {
    const X = state(this);
    needPc(this, p);
    let r = null;
    if (a.code) {
      const code = String(a.code).trim().toUpperCase();
      r = [...X.rooms.values()].find(o => o.code === code && (o.kind === 'private' || o.kind === 'public'));
      if (!r) fail('Não achei nenhuma sala com esse código.');
    } else {
      r = X.rooms.get(String(a.id || ''));
      if (!r) fail('Essa sala não existe mais.');
    }
    if (a.id && r.kind === 'private') fail('Essa sala é privada: entre com o código.');
    // ranqueada e campeonato: só volta quem já estava na partida
    if (r.kind === 'ranked' || r.kind === 'tourney') {
      let team = r.roster ? (r.roster.find(x => x.id === p.id) || {}).team : undefined;
      if (r.tm && team === undefined) {
        const t = T(this);
        if (t && t.teams[r.tm.a] && t.teams[r.tm.a].ids.includes(p.id)) team = 0;
        if (t && t.teams[r.tm.b] && t.teams[r.tm.b].ids.includes(p.id)) team = 1;
      }
      if (team === undefined) fail('Você não faz parte dessa partida.');
      leaveRoom(this, p);
      r.members.set(p.id, { team, weapon: 1 });
      X.byPlayer.set(p.id, r);
      if (r.roster) { const x = r.roster.find(o => o.id === p.id); if (x) x.left = false; else r.roster.push({ id: p.id, team, left: false, mmr: statsOf(p).mmr }); }
      if (r.match && !r.match.entOf(p.id) && r.match.state !== 2) r.match.addEnt({ id: p.id, name: p.name, team });
      if (r.match) { const e = r.match.entOf(p.id); if (e) this.sendTo(p, { t: 'tistart', room: r.id, map: r.map, kind: r.kind, i: e.i, team: e.team, name: r.name }); }
      return roomState(this, r);
    }
    if (X.byPlayer.get(p.id) === r) return roomState(this, r);
    leaveRoom(this, p);
    if (r.match && r.match.state === 2) fail('A partida dessa sala está terminando. Tente de novo em instantes.');
    const n = teamCounts(r);
    if (n[0] >= r.size && n[1] >= r.size) fail('Essa sala está cheia.');
    const team = addMember(this, r, p);
    if (r.match) {
      // entra com a partida rolando, no lugar de um bot se houver
      const m = r.match;
      if (r.fill) { const bot = m.ents.find(e => e.bot && e.team === team); if (bot) m.removeEnt(bot.id); }
      const e = m.addEnt({ id: p.id, name: p.name, team });
      if (r.roster) r.roster.push({ id: p.id, team, left: false, mmr: statsOf(p).mmr });
      this.sendTo(p, { t: 'tistart', room: r.id, map: r.map, kind: r.kind, i: e.i, team: e.team, name: r.name });
    }
    sendRoom(this, r);
    return roomState(this, r);
  },

  tiroLeave(p) {
    leaveRoom(this, p);
    return true;
  },

  tiroSet(p, a) {
    const r = state(this).byPlayer.get(p.id);
    if (!r || r.hostId !== p.id) fail('Só quem criou a sala pode mudar isso.');
    if (r.match) fail('A partida já começou.');
    if (TIRO_MAP_IDS.includes(a.map)) r.map = a.map;
    if (a.size !== undefined) {
      const size = Math.max(1, Math.min(MAX_TEAM, Math.round(Number(a.size) || 1)));
      const n = teamCounts(r);
      if (Math.max(n[0], n[1]) > size) fail('Tem gente demais nos times para esse tamanho.');
      r.size = size;
    }
    if (a.fill !== undefined) r.fill = !!a.fill;
    if (BOT_LEVELS[a.level]) r.level = a.level;
    sendRoom(this, r);
    return true;
  },

  tiroTeam(p, a) {
    const r = state(this).byPlayer.get(p.id);
    if (!r) fail('Você não está em uma sala.');
    if (r.match) fail('A partida já começou.');
    const t = a.team === 1 ? 1 : 0;
    const mem = r.members.get(p.id);
    if (mem.team === t) return true;
    if (teamCounts(r)[t] >= r.size) fail('Esse time está cheio.');
    mem.team = t;
    sendRoom(this, r);
    return true;
  },

  tiroStart(p) {
    const r = state(this).byPlayer.get(p.id);
    if (!r || r.hostId !== p.id) fail('Só quem criou a sala pode começar.');
    if (r.match) fail('A partida já começou.');
    const n = teamCounts(r);
    if (!r.fill && (n[0] < 1 || n[1] < 1)) fail('Cada time precisa de pelo menos 1 jogador. Chame alguém ou ligue os bots.');
    startMatch(this, r);
    return true;
  },

  tiroQueue(p) {
    const X = state(this);
    needPc(this, p);
    if (X.byPlayer.get(p.id)) leaveRoom(this, p);
    X.queue.set(p.id, Date.now());
    X.queueAt = Date.now();
    return queueInfo(this, p);
  },

  tiroUnqueue(p) {
    state(this).queue.delete(p.id);
    return true;
  },

  tiroTourney(p, a) {
    const t = T(this);
    if (!t || t.status !== 'open') fail('As inscrições não estão abertas.');
    if (a.join) { if (!t.entrants.includes(p.id)) t.entrants.push(p.id); }
    else t.entrants = t.entrants.filter(id => id !== p.id);
    this.save();
    return tourneyPublic(this, p);
  },
};
