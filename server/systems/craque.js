// X1 online do Craque 26: convites e partidas. O servidor roda a partida inteira (shared/craque.js),
// com os companheiros e os goleiros, e manda o estado oficial 15 vezes por segundo.
import { CraqueCore, ST, TEAMS, MATCH_MINS, clamp } from '../../shared/craque.js';
import { GAME_BY_ID } from '../../shared/games.js';
import { pcStats, gamePerf } from '../../shared/logic.js';
import { fail } from '../util.js';

const TICK = 1 / 45, SNAP_EVERY = 3, INVITE_MS = 60000;
const INPUT_STALE_MS = 400;     // sem comandos há esse tempo, o jogador para sozinho
const SILENT_WO_MS = 25000;     // sem comandos há esse tempo, perde por W.O. (caiu ou largou a aba)
const r2 = v => Math.round(v * 100) / 100;
const emptyInput = () => ({ mx: 0, mz: 0, sprint: false, j: false, k: false });

class Match extends CraqueCore {
  constructor(a, b, teams, mins) {
    super({ names: [a.name, b.name], teams, bots: [false, false], mins });
    this.ids = [a.id, b.id];
    this.autoRestart = false;
    this.inputs = [emptyInput(), emptyInput()];
    this.acks = [0, 0];
    this.lastIn = [Date.now(), Date.now()];
    this.evs = [[], []];
    this.fxq = [];
    this.acc = 0;
    this.n = 0;
    this.ended = false;
    this.goalsSent = -1;
  }

  fx(name, a) { if (this.fxq && this.fxq.length < 24) this.fxq.push([name, typeof a === 'number' ? r2(a) : a]); }
  emit(type, t) { if (this.evs) this.evs[t].push(type); }

  snapshot() {
    const b = this.ball;
    const S = this.state === ST.SET && this.set ? this.set : null;
    const s = {
      t: 'fcs', tk: r2(this.n * TICK), st: this.state, ck: Math.floor(this.clock), hf: this.half, sc: this.score,
      gt: r2(this.goalT), gc: this.goalTeam, gb: this.goalBy, wn: this.winner, et: r2(this.endT),
      ct: [this.T[0].ctrl, this.T[1].ctrl], o: b.owner, ba: [r2(b.x), r2(b.y), r2(b.z)], ak: this.acks,
      pl: this.players.map(p => [r2(p.x), r2(p.z), r2(p.yaw), r2(p.vx), r2(p.vz), p.anim, Math.round(p.stamina)]),
      set: S ? [S.type, S.team, r2(S.x), r2(S.z), S.taker, S.ready ? 1 : 0] : null,
      ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(this.msgT), fx: this.fxq, e: this.evs,
    };
    // cada jogador recebe a própria barra de força (ajustada no envio)
    s.pws = this.T.map(T => [r2(T.jT), r2(T.kT)]);
    if (this.goals.length !== this.goalsSent) { s.gl = this.goals; this.goalsSent = this.goals.length; }
    if (this.n % 45 === 0 || this.state === ST.END || this.state === ST.HALF) s.tb = this.T.map(T => [T.shots, T.passes, T.passOk, T.fouls, T.saves, Math.round(T.poss), T.tackles]);
    this.fxq = [];
    this.evs = [[], []];
    return s;
  }
}

function state(g) {
  if (!g.fc) g.fc = { invites: new Map(), matches: new Map(), timer: null, last: 0 };
  return g.fc;
}

function pcWithGame(g, p) {
  const pc = g.activePc(p);
  if (!pc || !pc.d || !pc.d.games || !pc.d.games.craque) return null;
  if (gamePerf(pcStats(pc), GAME_BY_ID.craque).f <= 0) return null;
  return pc;
}

const stats = p => p.fc || { w: 0, d: 0, l: 0 };
const busyElsewhere = (g, id) => !!(g.x1 && g.x1.matches.has(id));

function tick(g) {
  const X = state(g);
  const now = Date.now();
  const real = Math.min(0.1, (now - X.last) / 1000);
  X.last = now;
  for (const m of [...new Set(X.matches.values())]) {
    for (const i of [0, 1]) {
      const silent = now - m.lastIn[i];
      if (silent > SILENT_WO_MS) { finish(g, m, 1 - i, 'wo'); break; }
      if (silent > INPUT_STALE_MS) { const n = m.inputs[i]; n.mx = 0; n.mz = 0; n.sprint = false; n.j = false; n.k = false; }
    }
    if (m.ended) continue;
    m.acc += real;
    let steps = 0;
    while (m.acc >= TICK && steps < 6 && !m.ended) {
      m.acc -= TICK;
      steps++;
      m.step(TICK, m.inputs);
      m.n++;
      if (m.n % SNAP_EVERY === 0) broadcast(g, m);
      if (m.state === ST.END && m.endT <= 0) finish(g, m, m.winner, 'fim');
    }
  }
  if (!X.matches.size && X.timer) { clearInterval(X.timer); X.timer = null; }
}

function broadcast(g, m) {
  const s = m.snapshot();
  const pws = s.pws;
  delete s.pws;
  m.ids.forEach((id, i) => {
    const c = g.online.get(id);
    if (c && c.ws.readyState === 1) { s.pw = pws[i]; c.ws.send(JSON.stringify(s)); }
  });
}

function startMatch(g, a, b, teams, mins) {
  const X = state(g);
  const m = new Match(a, b, teams, mins);
  X.matches.set(a.id, m);
  X.matches.set(b.id, m);
  m.ids.forEach((id, you) => g.sendTo(g.data.players[id], { t: 'fcstart', you, names: [a.name, b.name], teams, mins }));
  if (!X.timer) { X.last = Date.now(); X.timer = setInterval(() => tick(g), 16); }
}

// winner: 0, 1 ou -1 (empate)
function finish(g, m, winner, reason) {
  if (m.ended) return;
  m.ended = true;
  const X = state(g);
  for (const id of m.ids) if (X.matches.get(id) === m) X.matches.delete(id);
  m.ids.forEach((id, i) => {
    const p = g.data.players[id];
    if (!p) return;
    p.fc ||= { w: 0, d: 0, l: 0 };
    const result = winner === -1 ? 'draw' : winner === i ? 'win' : 'lose';
    p.fc[result === 'win' ? 'w' : result === 'draw' ? 'd' : 'l']++;
    g.sendTo(p, { t: 'fcend', result, reason, score: m.score, rival: m.ids[1 - i], rivalName: m.names[1 - i] });
  });
}

// o jogador saiu, caiu ou fechou o jogo: quem ficou ganha por W.O.
export function craqueDrop(g, p) {
  const X = state(g);
  X.invites.delete(p.id);
  for (const [from, inv] of X.invites) if (inv.to === p.id) X.invites.delete(from);
  const m = X.matches.get(p.id);
  if (m) finish(g, m, m.ids[0] === p.id ? 1 : 0, 'wo');
}

// comandos do jogador, 30 vezes por segundo
export function craqueInput(g, c, msg) {
  const m = state(g).matches.get(c.p.id);
  if (!m || !Array.isArray(msg.i) || msg.i.length !== 5) return;
  const i = m.ids[0] === c.p.id ? 0 : 1;
  m.lastIn[i] = Date.now();
  const n = m.inputs[i];
  const [mx, mz, sp, j, k] = msg.i;
  n.mx = clamp(+mx || 0, -1.5, 1.5);
  n.mz = clamp(+mz || 0, -1.5, 1.5);
  n.sprint = !!sp;
  n.j = !!j;
  n.k = !!k;
  if (Number.isFinite(msg.q)) m.acks[i] = msg.q;
}

const cleanTeam = v => (TEAMS[+v] ? +v : 0);

export const craqueRpcs = {
  fcList(p) {
    const X = state(this);
    const now = Date.now();
    for (const [from, inv] of X.invites) if (now - inv.at > INVITE_MS) X.invites.delete(from);
    const list = [];
    for (const [id, c] of this.online) {
      if (id === p.id || !c.p) continue;
      list.push({ id, name: c.p.name, srv: c.shard ? c.shard.id : null, busy: X.matches.has(id) || busyElsewhere(this, id), ready: !!pcWithGame(this, c.p), fc: stats(c.p) });
    }
    const incoming = [];
    for (const [from, inv] of X.invites) if (inv.to === p.id && this.online.get(from)) incoming.push({ id: from, name: this.data.players[from].name, mins: inv.mins });
    const mine = X.invites.get(p.id);
    return { list, incoming, sent: mine ? mine.to : null, me: stats(p) };
  },

  fcInvite(p, a) {
    const X = state(this);
    if (!pcWithGame(this, p)) fail('Abra o Craque 26 no seu PC para chamar alguém.');
    if (X.matches.has(p.id) || busyElsewhere(this, p.id)) fail('Você já está em uma partida.');
    const id = String(a.id || '');
    const c = this.online.get(id);
    if (!c || id === p.id) fail('Esse jogador não está online.');
    if (X.matches.has(id) || busyElsewhere(this, id)) fail(`${c.p.name} já está em uma partida.`);
    const mins = MATCH_MINS.includes(+a.mins) ? +a.mins : 6;
    X.invites.set(p.id, { to: id, at: Date.now(), team: cleanTeam(a.team), mins });
    this.send(c, { t: 'fcinv', from: p.id, name: p.name, mins });
    return { ok: true };
  },

  fcCancel(p) {
    const X = state(this);
    const inv = X.invites.get(p.id);
    if (inv) {
      X.invites.delete(p.id);
      const c = this.online.get(inv.to);
      if (c) this.send(c, { t: 'fccancel', from: p.id });
    }
    return { ok: true };
  },

  fcRespond(p, a) {
    const X = state(this);
    const from = String(a.from || '');
    const inv = X.invites.get(from);
    if (!inv || inv.to !== p.id || Date.now() - inv.at > INVITE_MS) { X.invites.delete(from); fail('Esse convite já expirou.'); }
    X.invites.delete(from);
    const other = this.data.players[from];
    const oc = this.online.get(from);
    if (!other || !oc) fail('Esse jogador saiu do servidor.');
    if (!a.ok) { this.note(other, `${p.name} recusou o X1.`, 'warn'); return { ok: true }; }
    if (!pcWithGame(this, p)) fail('Sente no seu PC, com o Craque 26 instalado, para aceitar.');
    if (!pcWithGame(this, other)) fail(`${other.name} saiu do computador.`);
    if (X.matches.has(p.id) || X.matches.has(from) || busyElsewhere(this, p.id) || busyElsewhere(this, from)) fail('Alguém já está em outra partida.');
    startMatch(this, other, p, [inv.team, cleanTeam(a.team)], inv.mins);
    return { ok: true };
  },

  fcLeave(p) {
    craqueDrop(this, p);
    return { ok: true };
  },
};
