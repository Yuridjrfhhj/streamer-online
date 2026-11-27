// Salas dos jogos (Pista Quente, Última Saída, Fortim, Maré Mansa, Tropeço, Casco Duro, Neve Solta e Órbita Zero):
// criar, entrar, começar e rodar o mundo de cada partida.
// O servidor roda o que é de todos (bots, criatura, monstros, blocos, placar). Cada jogador manda a própria posição.
import { PistaWorld } from '../../shared/pista.js';
import { SaidaWorld } from '../../shared/saida.js';
import { FortimWorld } from '../../shared/fortim.js';
import { MareWorld } from '../../shared/mare.js';
import { TropecoWorld } from '../../shared/tropeco.js';
import { CascoWorld } from '../../shared/casco.js';
import { NeveWorld } from '../../shared/neve.js';
import { OrbitaWorld } from '../../shared/orbita.js';
import { GAME_BY_ID } from '../../shared/games.js';
import { pcStats, gamePerf } from '../../shared/logic.js';
import { fail } from '../util.js';

const WORLDS = { pistaquente: PistaWorld, ultimasaida: SaidaWorld, fortim: FortimWorld, maremansa: MareWorld, tropeco: TropecoWorld, cascoduro: CascoWorld, nevesolta: NeveWorld, orbitazero: OrbitaWorld };
const TICK_MS = 50, SNAP_EVERY = 2;
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

function state(g) {
  if (!g.sala) g.sala = { rooms: new Map(), byPlayer: new Map(), timer: null, last: 0, seq: 0, n: 0 };
  return g.sala;
}

function okPc(g, p, game) {
  const pc = g.activePc(p);
  if (!pc || !pc.d || !pc.d.games || !pc.d.games[game]) return false;
  return gamePerf(pcStats(pc), GAME_BY_ID[game]).f > 0;
}
function needPc(g, p, game) {
  if (okPc(g, p, game)) return;
  const pc = g.activePc(p);
  if (pc && pc.d && pc.d.games && pc.d.games[game]) fail(`Seu PC não roda ${GAME_BY_ID[game].name}: veja as peças que faltam no Vapor.`);
  fail(`Abra ${GAME_BY_ID[game].name} no seu PC para jogar.`);
}

function roomState(g, r) {
  return {
    id: r.id, game: r.game, code: r.kind === 'private' ? r.code : '', name: r.name, kind: r.kind, host: r.hostId, cfg: r.cfg, playing: !!r.world, max: WORLDS[r.game].MAX,
    members: [...r.members.entries()].map(([id, m]) => ({ id, name: m.name, pick: m.pick || null })),
  };
}
function sendRoom(g, r) {
  const msg = { t: 'slroom', r: roomState(g, r) };
  for (const id of r.members.keys()) { const p = g.data.players[id]; if (p) g.sendTo(p, msg); }
}

function newRoom(g, o) {
  const X = state(g);
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); } while ([...X.rooms.values()].some(r => r.code === code));
  const r = { id: 's' + (++X.seq).toString(36), code, game: o.game, name: o.name, kind: o.kind, hostId: o.hostId, cfg: WORLDS[o.game].cleanCfg(o.cfg), members: new Map(), world: null, finished: false, paused: false };
  X.rooms.set(r.id, r);
  return r;
}

function addMember(g, r, p, pick) {
  const X = state(g);
  r.members.set(p.id, { name: p.name, look: p.look, pick: WORLDS[r.game].cleanPick ? WORLDS[r.game].cleanPick(pick) : null });
  X.byPlayer.set(p.id, r);
}

function deleteRoom(g, r) {
  const X = state(g);
  for (const id of r.members.keys()) if (X.byPlayer.get(id) === r) X.byPlayer.delete(id);
  X.rooms.delete(r.id);
}

function leaveRoom(g, p) {
  const X = state(g);
  const r = X.byPlayer.get(p.id);
  if (!r) return;
  X.byPlayer.delete(p.id);
  r.members.delete(p.id);
  if (r.world) {
    r.world.removePlayer(p.id);
    if (r.world.saving && r.hostId === p.id) saveWorld(g, r);
    r.paused = false;
  }
  if (r.hostId === p.id) r.hostId = r.members.keys().next().value || null;
  if (!r.members.size) { deleteRoom(g, r); return; }
  sendRoom(g, r);
}

// ---------------------------------------------------------------- partidas
function startMatch(g, r) {
  const X = state(g);
  const host = g.data.players[r.hostId];
  const list = [...r.members.entries()].map(([id, m]) => ({ id, name: m.name, look: m.look, pick: m.pick }));
  const saved = r.game === 'fortim' && r.cfg.cont && host ? host.fortim || null : null;
  r.world = new WORLDS[r.game](r.cfg, list, saved);
  r.finished = false;
  r.paused = false;
  r.saveAt = 0;
  for (const id of r.members.keys()) {
    const p = g.data.players[id];
    if (p) g.sendTo(p, { t: 'slstart', game: r.game, room: r.id, kind: r.kind, init: r.world.initFor(id) });
  }
  if (!X.timer) { X.last = Date.now(); X.timer = setInterval(() => tick(g), TICK_MS); }
}

function saveWorld(g, r) {
  const p = g.data.players[r.hostId];
  if (p && r.world && r.world.saveState) p.fortim = r.world.saveState();
}

function tick(g) {
  const X = state(g);
  const now = Date.now();
  const dt = Math.min(0.12, (now - X.last) / 1000);
  X.last = now;
  X.n++;
  let active = 0;
  for (const r of [...X.rooms.values()]) {
    const w = r.world;
    if (!w) continue;
    active++;
    if (!r.paused) w.tick(dt);
    if (X.n % SNAP_EVERY === 0) {
      const s = JSON.stringify({ ...w.snap(), pz: r.paused ? 1 : 0 });
      for (const id of r.members.keys()) {
        const c = g.online.get(id);
        if (c && c.ws.readyState === 1) c.ws.send(`{"t":"sls","s":${s},"y":${JSON.stringify(w.mine ? w.mine(id) : null)}}`);
      }
    }
    if (w.wantSave) { w.wantSave = false; saveWorld(g, r); g.save(); }
    if (w.done && !r.finished) onFinish(g, r);
    if (w.done && w.endT <= 0) closeMatch(g, r);
  }
  if (!active && X.timer) { clearInterval(X.timer); X.timer = null; }
}

function onFinish(g, r) {
  r.finished = true;
  const w = r.world;
  for (const id of r.members.keys()) {
    const p = g.data.players[id];
    if (!p) continue;
    p.sala ||= {};
    if (w.applyStats) w.applyStats(p.sala, id);
    g.markMe(p);
    g.sendTo(p, { t: 'slres', game: r.game, res: w.resultFor(id) });
  }
  // Fortim: quem perdeu a fogueira perde o save
  if (r.game === 'fortim') { const h = g.data.players[r.hostId]; if (h) { h.fortimBest = Math.max(h.fortimBest || 0, w.night || 0); delete h.fortim; } }
  g.save();
}

function closeMatch(g, r) {
  const game = r.game;
  r.world = null;
  for (const id of r.members.keys()) {
    const p = g.data.players[id];
    if (p) g.sendTo(p, { t: 'slend', game });
  }
  if (r.kind === 'solo') { deleteRoom(g, r); return; }
  sendRoom(g, r);
}

// posição e ações do jogador
export function salaInput(g, c, m) {
  const r = state(g).byPlayer.get(c.p.id);
  const w = r && r.world;
  if (!w) return;
  if (Array.isArray(m.p)) w.input(c.p.id, m.p);
  if (Array.isArray(m.a)) for (const a of m.a.slice(0, 8)) if (Array.isArray(a)) w.action(c.p.id, a);
}

export function salaDrop(g, p) { leaveRoom(g, p); }

export function salaSecond(g) {
  const X = state(g);
  for (const [id, r] of [...X.byPlayer.entries()]) {
    const p = g.data.players[id];
    if (p && g.online.get(id) && !okPc(g, p, r.game)) leaveRoom(g, p);
  }
}

// ---------------------------------------------------------------- comandos
function roomOf(g, p) { return state(g).byPlayer.get(p.id) || null; }

export const salaRpcs = {
  salaHome(p, a) {
    const X = state(this);
    const game = String(a.game || '');
    if (!WORLDS[game]) fail('Jogo inválido.');
    const rooms = [...X.rooms.values()].filter(r => r.game === game && r.kind === 'public').map(r => ({ id: r.id, name: r.name, n: r.members.size, max: WORLDS[game].MAX, playing: !!r.world, host: r.hostId && this.data.players[r.hostId] ? this.data.players[r.hostId].name : '', cfg: r.cfg }));
    const mine = roomOf(this, p);
    return {
      rooms,
      room: mine && mine.game === game ? roomState(this, mine) : null,
      stats: (p.sala && p.sala[game]) || null,
      save: game === 'fortim' && p.fortim ? { night: p.fortim.night, wood: p.fortim.wood, stone: p.fortim.stone } : null,
      best: game === 'fortim' ? p.fortimBest || 0 : 0,
    };
  },

  salaCreate(p, a) {
    const game = String(a.game || '');
    if (!WORLDS[game]) fail('Jogo inválido.');
    needPc(this, p, game);
    leaveRoom(this, p);
    const kind = a.kind === 'private' ? 'private' : a.kind === 'solo' ? 'solo' : 'public';
    const r = newRoom(this, { game, kind, name: clean(a.name, 32) || `Sala de ${p.name}`, hostId: p.id, cfg: a.cfg });
    addMember(this, r, p, a.pick);
    if (a.start) startMatch(this, r);
    return roomState(this, r);
  },

  salaJoin(p, a) {
    const X = state(this);
    let r = null;
    if (a.code) {
      const code = String(a.code).trim().toUpperCase();
      r = [...X.rooms.values()].find(o => o.code === code && o.kind !== 'solo');
      if (!r) fail('Não achei nenhuma sala com esse código.');
    } else {
      r = X.rooms.get(String(a.id || ''));
      if (!r) fail('Essa sala não existe mais.');
      if (r.kind !== 'public') fail('Essa sala é privada: entre com o código.');
    }
    needPc(this, p, r.game);
    if (X.byPlayer.get(p.id) === r) return roomState(this, r);
    if (r.world) fail('A partida dessa sala já começou.');
    if (r.members.size >= WORLDS[r.game].MAX) fail('Essa sala está cheia.');
    leaveRoom(this, p);
    addMember(this, r, p, a.pick);
    sendRoom(this, r);
    return roomState(this, r);
  },

  salaLeave(p) { leaveRoom(this, p); return true; },

  salaCfg(p, a) {
    const r = roomOf(this, p);
    if (!r || r.hostId !== p.id) fail('Só quem criou a sala pode mudar isso.');
    if (r.world) fail('A partida já começou.');
    r.cfg = WORLDS[r.game].cleanCfg({ ...r.cfg, ...(a.cfg && typeof a.cfg === 'object' ? a.cfg : {}) });
    sendRoom(this, r);
    return true;
  },

  salaPick(p, a) {
    const r = roomOf(this, p);
    if (!r) fail('Você não está em uma sala.');
    const m = r.members.get(p.id);
    if (m && WORLDS[r.game].cleanPick) m.pick = WORLDS[r.game].cleanPick(a.pick);
    sendRoom(this, r);
    return true;
  },

  salaStart(p) {
    const r = roomOf(this, p);
    if (!r || r.hostId !== p.id) fail('Só quem criou a sala pode começar.');
    if (r.world) fail('A partida já começou.');
    startMatch(this, r);
    return true;
  },

  // só sozinho dá para pausar
  salaPause(p, a) {
    const r = roomOf(this, p);
    if (!r || !r.world || r.members.size !== 1) return false;
    r.paused = !!a.on;
    return r.paused;
  },
};
