// X1 online do Golaço Turbo: convites entre jogadores e as partidas, com o servidor como juiz.
// O servidor roda a mesma física dos jogadores (shared/golaco.js) e manda o estado oficial 20 vezes por segundo.
import { GolacoCore, clamp } from '../../shared/golaco.js';
import { GAME_BY_ID } from '../../shared/games.js';
import { pcStats, gamePerf } from '../../shared/logic.js';
import { fail } from '../util.js';

const TICK = 1 / 60, SNAP_EVERY = 3, INVITE_MS = 60000;
const INPUT_STALE_MS = 400;     // sem comandos há esse tempo, o carro para de acelerar sozinho
const SILENT_WO_MS = 20000;     // sem comandos há esse tempo, o jogador perde por W.O. (caiu ou largou a aba)
const r2 = v => Math.round(v * 100) / 100;

class Match extends GolacoCore {
  constructor(a, b) {
    super({ names: [a.name, b.name], bots: [false, false] });
    this.ids = [a.id, b.id];
    this.autoRestart = false;
    this.inputs = [{ t: 0, s: 0, b: false, j: false, d: false }, { t: 0, s: 0, b: false, j: false, d: false }];
    this.acks = [0, 0];
    this.lastIn = [Date.now(), Date.now()];
    this.evs = [[], []];
    this.acc = 0;
    this.n = 0;
    this.ended = false;
  }
  emit(type, i) { if (this.evs) this.evs[i].push(type); }
  snapshot() {
    const b = this.ball;
    const s = {
      t: 'x1s', st: this.state, ct: r2(this.countT), tl: r2(this.timeLeft), ot: this.over ? 1 : 0, gt: r2(this.goalT), gc: this.goalTeam, wn: this.winner, et: r2(this.endT), sc: this.score,
      pk: this.pads.map(p => (p.cd > 0 ? 0 : 1)).join(''), ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(this.msgT),
      ca: this.cars.map((c, i) => {
        const n = this.inputs[i];
        return [r2(c.x), r2(c.y), r2(c.z), r2(c.vx), r2(c.vy), r2(c.vz), r2(c.yaw), r2(c.pitch), r2(c.spin), c.flame ? 1 : 0, Math.round(c.boost), r2(c.steer), c.ground ? 1 : 0, this.acks[i], n.t, n.s, n.b ? 1 : 0, n.d ? 1 : 0, c.goals, c.hits, c.saves, c.score];
      }),
      ba: [r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vy), r2(b.vz)],
      e: this.evs,
    };
    this.evs = [[], []];
    return s;
  }
}

function state(g) {
  if (!g.x1) g.x1 = { invites: new Map(), matches: new Map(), timer: null, last: 0 };
  return g.x1;
}

function pcWithGolaco(g, p) {
  const pc = g.activePc(p);
  if (!pc || !pc.d || !pc.d.games || !pc.d.games.golaco) return null;
  if (gamePerf(pcStats(pc), GAME_BY_ID.golaco).f <= 0) return null;
  return pc;
}

function tick(g) {
  const X = state(g);
  const now = Date.now();
  const real = Math.min(0.1, (now - X.last) / 1000);
  X.last = now;
  for (const m of [...new Set(X.matches.values())]) {
    for (const i of [0, 1]) {
      const silent = now - m.lastIn[i];
      if (silent > SILENT_WO_MS) { finish(g, m, 1 - i, 'wo'); break; }
      if (silent > INPUT_STALE_MS) { const n = m.inputs[i]; n.t = 0; n.s = 0; n.b = false; n.d = false; }
    }
    if (m.ended) continue;
    m.acc += real;
    let steps = 0;
    while (m.acc >= TICK && steps < 8 && !m.ended) {
      m.acc -= TICK;
      steps++;
      m.step(TICK, m.inputs);
      m.inputs[0].j = false; m.inputs[1].j = false;
      m.n++;
      if (m.n % SNAP_EVERY === 0) broadcast(g, m);
      if (m.state === 3 && m.endT <= 0) finish(g, m, m.winner, 'fim');
    }
  }
  if (!X.matches.size && X.timer) { clearInterval(X.timer); X.timer = null; }
}

function broadcast(g, m) {
  const text = JSON.stringify(m.snapshot());
  for (const id of m.ids) {
    const c = g.online.get(id);
    if (c && c.ws.readyState === 1) c.ws.send(text);
  }
}

function startMatch(g, a, b) {
  const X = state(g);
  const m = new Match(a, b);
  X.matches.set(a.id, m);
  X.matches.set(b.id, m);
  m.ids.forEach((id, you) => g.sendTo(g.data.players[id], { t: 'x1start', you, names: [a.name, b.name] }));
  if (!X.timer) { X.last = Date.now(); X.timer = setInterval(() => tick(g), 16); }
}

function finish(g, m, winner, reason) {
  if (m.ended) return;
  m.ended = true;
  const X = state(g);
  for (const id of m.ids) if (X.matches.get(id) === m) X.matches.delete(id);
  const won = g.data.players[m.ids[winner]], lost = g.data.players[m.ids[1 - winner]];
  if (won && lost) {
    won.x1 ||= { w: 0, l: 0 }; lost.x1 ||= { w: 0, l: 0 };
    won.x1.w++; lost.x1.l++;
  }
  m.ids.forEach(id => {
    const p = g.data.players[id];
    if (p) g.sendTo(p, { t: 'x1end', won: id === m.ids[winner], reason, score: m.score, rival: m.ids.find(o => o !== id), rivalName: m.cars[m.ids[0] === id ? 1 : 0].name });
  });
}

// o jogador saiu, caiu ou fechou o jogo: quem ficou ganha por W.O.
export function x1Drop(g, p) {
  const X = state(g);
  X.invites.delete(p.id);
  for (const [from, inv] of X.invites) if (inv.to === p.id) X.invites.delete(from);
  const m = X.matches.get(p.id);
  if (m) finish(g, m, m.ids[0] === p.id ? 1 : 0, 'wo');
}

// comandos do carro, 30 vezes por segundo
export function x1Input(g, c, msg) {
  const m = state(g).matches.get(c.p.id);
  if (!m || !Array.isArray(msg.i) || msg.i.length !== 5) return;
  const i = m.ids[0] === c.p.id ? 0 : 1;
  m.lastIn[i] = Date.now();
  const n = m.inputs[i];
  const [t, s, b, j, d] = msg.i;
  n.t = clamp(+t || 0, -1, 1);
  n.s = clamp(+s || 0, -1, 1);
  n.b = !!b;
  if (j) n.j = true;
  n.d = !!d;
  if (Number.isFinite(msg.q)) m.acks[i] = msg.q;
}

export const x1Rpcs = {
  x1List(p) {
    const X = state(this);
    const now = Date.now();
    for (const [from, inv] of X.invites) if (now - inv.at > INVITE_MS) X.invites.delete(from);
    const list = [];
    for (const [id, c] of this.online) {
      if (id === p.id || !c.p) continue;
      list.push({ id, name: c.p.name, srv: c.shard ? c.shard.id : null, busy: X.matches.has(id), ready: !!pcWithGolaco(this, c.p), x1: c.p.x1 || { w: 0, l: 0 } });
    }
    const incoming = [];
    for (const [from, inv] of X.invites) if (inv.to === p.id && this.online.get(from)) incoming.push({ id: from, name: this.data.players[from].name });
    const mine = X.invites.get(p.id);
    return { list, incoming, sent: mine ? mine.to : null, me: p.x1 || { w: 0, l: 0 } };
  },

  x1Invite(p, a) {
    const X = state(this);
    if (!pcWithGolaco(this, p)) fail('Abra o Golaço Turbo no seu PC para chamar alguém.');
    if (X.matches.has(p.id)) fail('Você já está em um X1.');
    const id = String(a.id || '');
    const c = this.online.get(id);
    if (!c || id === p.id) fail('Esse jogador não está online.');
    if (X.matches.has(id)) fail(`${c.p.name} já está em um X1.`);
    X.invites.set(p.id, { to: id, at: Date.now() });
    this.send(c, { t: 'x1inv', from: p.id, name: p.name });
    return { ok: true };
  },

  x1Cancel(p) {
    const X = state(this);
    const inv = X.invites.get(p.id);
    if (inv) {
      X.invites.delete(p.id);
      const c = this.online.get(inv.to);
      if (c) this.send(c, { t: 'x1cancel', from: p.id });
    }
    return { ok: true };
  },

  x1Respond(p, a) {
    const X = state(this);
    const from = String(a.from || '');
    const inv = X.invites.get(from);
    if (!inv || inv.to !== p.id || Date.now() - inv.at > INVITE_MS) { X.invites.delete(from); fail('Esse convite já expirou.'); }
    X.invites.delete(from);
    const other = this.data.players[from];
    const oc = this.online.get(from);
    if (!other || !oc) fail('Esse jogador saiu do servidor.');
    if (!a.ok) { this.note(other, `${p.name} recusou o X1.`, 'warn'); return { ok: true }; }
    if (!pcWithGolaco(this, p)) fail('Sente no seu PC, com o Golaço Turbo instalado, para aceitar.');
    if (!pcWithGolaco(this, other)) fail(`${other.name} saiu do computador.`);
    if (X.matches.has(p.id) || X.matches.has(from)) fail('Alguém já está em outra partida.');
    startMatch(this, other, p);
    return { ok: true };
  },

  x1Leave(p) {
    x1Drop(this, p);
    return { ok: true };
  },
};
