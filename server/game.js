// Núcleo do servidor: contas, conexões, relógio do mundo, sincronização e persistência.
import crypto from 'node:crypto';
import { Store } from './store.js';
import { ITEMS } from '../shared/items.js';
import { GAMES, GAME_BY_ID } from '../shared/games.js';
import { PROGRAMS } from '../shared/software.js';
import { RULES, STARTER, WALL_COLORS, FLOOR_STYLES } from '../shared/data.js';
import { PLOTS, plotToWorld, worldToPlot, plotAt } from '../shared/city.js';
import { starterPlacement, houseLayout, PLOT_W, PLOT_D } from '../shared/houses.js';
import { emptyParts, money, pcStats, partnerStatus } from '../shared/logic.js';
import { homeRpcs, tickNeeds } from './systems/home.js';
import { shopRpcs, tickDeliveries, tickInstalls } from './systems/shop.js';
import { pcRpcs } from './systems/pc.js';
import { bankRpcs, accrueCosts, billIfDue } from './systems/bank.js';
import { cryptoRpcs, cryptoInit, cryptoTick, mineTick } from './systems/crypto.js';
import { streamRpcs, streamTick, endLive, unwatchAll } from './systems/stream.js';
import { jobRpcs, jobsDay, ensureOffers, checkAchievements, resetBuildCache } from './systems/jobs.js';
import { carRpcs, freeSpot } from './systems/cars.js';
import { x1Rpcs, x1Drop, x1Input } from './systems/x1.js';
import { tiroRpcs, tiroInput, tiroDrop, tiroSecond } from './systems/tiro.js';
import { salaRpcs, salaInput, salaDrop, salaSecond } from './systems/sala.js';
import { craqueRpcs, craqueInput, craqueDrop } from './systems/craque.js';
import { applyOverrides } from '../shared/overrides.js';
import { GameError, fail, round2, realIp } from './util.js';

const LOOK_DEFAULT = { skin: '#e0ac69', hair: '#3b2a1e', hairStyle: 0, shirt: '#5b6ee1', pants: '#2d3142', shoes: '#f1f1f1' };
const COLOR_RE = /^#[0-9a-f]{6}$/i;

// Cada servidor é uma cidade com até 20 pessoas e 20 lotes. Contas, lives, X1, Tiro Certo, ranking e dinheiro
// são de todos os servidores; quem está na rua, as casas, os carros e o chat são só do servidor de cada um.
export const SERVER_CAP = 20;

export function sanitizeLook(look) {
  const L = { ...LOOK_DEFAULT };
  if (look && typeof look === 'object') {
    for (const k of ['skin', 'hair', 'shirt', 'pants', 'shoes']) if (COLOR_RE.test(look[k])) L[k] = look[k];
    if (Number.isInteger(look.hairStyle) && look.hairStyle >= 0 && look.hairStyle <= 5) L.hairStyle = look.hairStyle;
  }
  return L;
}

// Dados iniciais que alguns itens carregam (PC, rigs, geladeira...)
export function initData(def) {
  if (def.cat === 'case') return { parts: emptyParts(), games: {}, apps: {} };
  if (def.cat === 'rig') return { gpus: Array.from({ length: def.slots || 6 }, () => null), on: true };
  if (def.cat === 'asic') return { on: true };
  if (def.slots) return { items: [] };
  if (def.cat === 'tv' && def.id === 'tv_50') return { on: false };
  if (def.cat === 'lamp' || ['globe_lamp', 'neon_live', 'hex_lights', 'led_strip', 'arcade', 'aquarium', 'light_panel', 'light_ring', 'light_softbox', 'light_key', 'light_bar', 'light_tube'].includes(def.id)) return { on: true };
  if (def.id === 'poster_game') return { v: Math.floor(Math.random() * 6) };
  if (def.id === 'painting') return { v: Math.floor(Math.random() * 4) };
  return null;
}

export class Game {
  constructor(cfg, file) {
    this.cfg = cfg;
    this.store = new Store(file);
    this.data = this.store.load() || this.fresh();
    this.normalize();
    this.applyCatalog();
    this.msPerMin = Math.max(100, (cfg.minutosReaisPorDiaNoJogo || 24) * 60000 / 1440);
    this.startedAt = Date.now();
    this.chatLog = [];         // últimas mensagens (para a moderação)
    this.noSave = false;       // true quando um backup vai substituir o mundo
    this.online = new Map();   // id do jogador -> conexão
    this.live = new Map();     // id do jogador -> estado da live
    this.shards = new Map();   // número do servidor -> { id, plots, members }
    this.dirtyMe = new Set();
    this.dirtyHouses = new Set();
    this.dirtyPlayers = false;
    this.dirtyCars = false;
    this.rpcs = { ...homeRpcs, ...shopRpcs, ...pcRpcs, ...bankRpcs, ...cryptoRpcs, ...streamRpcs, ...jobRpcs, ...carRpcs, ...x1Rpcs, ...tiroRpcs, ...salaRpcs, ...craqueRpcs, ...this.coreRpcs() };
    this.last = Date.now();
    this.secAcc = 0;
    this.saveAcc = 0;
    this.slowAcc = 0;
    this.lbJson = '';
    this.day = Math.floor(this.data.world.minute / 1440);
    this.timer = setInterval(() => this.tick(), 100);
  }

  fresh() {
    return {
      version: 1,
      world: { minute: 8 * 60, nextUid: 1, crypto: cryptoInit(), trends: { hot: ['tirocerto'], cold: [] }, paidGames: 1 },
      players: {},
      cars: [],
    };
  }

  normalize() {
    const d = this.data;
    d.world.crypto ||= cryptoInit();
    d.world.trends ||= { hot: [], cold: [] };
    d.world.nextUid ||= 1;
    d.cars ||= [];
    // as casas agora são de cada servidor, e os servidores só existem enquanto tem gente neles
    delete d.plots;
    this.migratePaidGames();
    const knownGame = id => GAME_BY_ID[id] && !GAME_BY_ID[id].noGame;
    d.world.trends.hot = (d.world.trends.hot || []).filter(knownGame);
    d.world.trends.cold = (d.world.trends.cold || []).filter(knownGame);
    const A = d.admin ||= {};
    A.overrides ||= {}; A.audit ||= []; A.bannedIps ||= []; A.badWords ||= [];
    A.maintenance ||= null; A.closedReg = !!A.closedReg; A.frozen = !!A.frozen;
    d.cars = d.cars.filter(c => d.players[c.owner]);
    for (const p of Object.values(d.players)) {
      p.seat = null;
      p.pcOn = null;
      p.sleeping = null;
      p.inv ||= []; p.placed ||= []; p.games ||= []; p.discs ||= []; p.cars ||= [];
      p.deliveries ||= []; p.boxes ||= []; p.ach ||= {}; p.stats ||= {};
      p.jobs ||= { offers: [], active: [], done: 0 };
      p.sponsor ||= { active: null, offers: [] };
      p.crypto ||= { coins: 0, pcMine: null, mined: 0 };
      p.ch.history ||= []; p.ch.fans ||= []; p.ch.subsBy ||= [];
      // nova regra de parceiro: quem ainda não tem os requisitos vira afiliado, sem perder nada
      if (!p.ch.rules2) {
        p.ch.rules2 = 1;
        if (p.ch.partner) p.ch.aff = true;
        else if (p.ch.followers >= RULES.affiliateFollowers) p.ch.aff = true;
        if (p.ch.partner && !partnerStatus(p.ch).ok) p.ch.partner = false;
      }
      p.bank.acc ||= { rent: 0, net: 0, power: 0 };
      // jogos que saíram do catálogo somem do save
      p.games = p.games.filter(knownGame);
      p.discs = p.discs.filter(knownGame);
      // PCs de antes dos programas instaláveis continuam com tudo o que já usavam
      for (const it of [...p.placed, ...p.inv]) {
        if (!it.d || !it.d.parts || !ITEMS[it.id] || ITEMS[it.id].cat !== 'case') continue;
        it.d.games ||= {};
        for (const id of Object.keys(it.d.games)) if (!knownGame(id)) delete it.d.games[id];
        if (it.d.installing && !knownGame(it.d.installing.g)) delete it.d.installing;
        it.d.apps ||= Object.fromEntries(PROGRAMS.map(a => [a.id, 1]));
      }
    }
  }

  // Uma vez só: os jogos passaram a ser pagos, então saem de todas as contas e computadores,
  // e as contas da casa passam a custar por período (o que estava em aberto foi calculado por dia).
  migratePaidGames() {
    const d = this.data;
    if (d.world.paidGames) return;
    d.world.paidGames = 1;
    const list = Object.values(d.players);
    if (list.length) { try { console.log('[save] Cópia antes dos jogos pagos:', this.store.snapshot(d, 'antes-dos-jogos-pagos')); } catch (e) { console.error(e); } }
    const clean = it => {
      if (!it || !it.d) return;
      if (it.d.parts) { it.d.games = {}; delete it.d.installing; }
      if (Array.isArray(it.d.items)) it.d.items.forEach(clean);
    };
    const day = Math.floor(d.world.minute / 1440);
    for (const p of list) {
      p.games = [];
      p.discs = [];
      delete p.gift3d;
      [...(p.placed || []), ...(p.inv || [])].forEach(clean);
      const B = p.bank;
      if (!B) continue;
      B.lastBill = d.world.lastBill ?? day;
      for (const k of ['rent', 'net', 'power']) if (B.acc && B.acc[k]) B.acc[k] /= 3;
      for (const b of B.bills || []) {
        if (b.paid) continue;
        for (const k of ['rent', 'net', 'power']) if (b.items[k]) b.items[k] = round2(b.items[k] / 3);
        b.total = round2(Object.values(b.items).reduce((a, v) => a + v, 0));
      }
    }
    delete d.world.lastBill;
  }

  uid() { return (this.data.world.nextUid++).toString(36); }

  // ------------------------------------------------------------ administração
  applyCatalog() {
    this.data.admin.overrides = applyOverrides(this.data.admin.overrides);
    resetBuildCache();
  }
  setCatalog(o) {
    this.data.admin.overrides = o;
    this.applyCatalog();
    this.broadcast({ t: 'catalog', o: this.data.admin.overrides });
    for (const L of this.live.values()) L.dirtyQ = true;
  }
  setDayMinutes(min) {
    this.cfg.minutosReaisPorDiaNoJogo = min;
    this.msPerMin = Math.max(100, min * 60000 / 1440);
  }
  checkMuted(p) {
    const t = p.mutedUntil;
    if (t && t > Date.now()) fail(`🔇 Você está silenciado por mais ${Math.ceil((t - Date.now()) / 60000)} min.`);
  }
  filterText(text) {
    const words = this.data.admin.badWords;
    if (!text || !words.length) return text;
    const key = words.join('|');
    if (this.badKey !== key) {
      this.badKey = key;
      const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      this.badRe = new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map(escRe).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'giu');
    }
    return text.replace(this.badRe, (m, pre, w) => pre + '*'.repeat(w.length));
  }
  logChat(p, text, live, srv = null) {
    this.chatLog.push({ at: Date.now(), id: p ? p.id : null, name: p ? p.name : '🛡️ ADMIN', text, live: live || null, srv });
    if (this.chatLog.length > 300) this.chatLog.shift();
  }
  isIpBanned(ip) { return this.data.admin.bannedIps.some(b => b.ip === ip); }
  kick(p, msg) {
    const c = this.online.get(p.id);
    if (!c) return false;
    this.send(c, { t: 'kick', e: msg });
    this.disconnect(c);
    try { c.ws.close(); } catch { /* já fechado */ }
    return true;
  }
  audit(ip, action, detail) {
    const A = this.data.admin.audit;
    A.unshift({ at: Date.now(), ip, action, detail: detail || '' });
    if (A.length > 400) A.length = 400;
  }

  newItem(id, q = 1) {
    const def = ITEMS[id];
    if (!def) throw new Error('Item desconhecido: ' + id);
    const it = { uid: 'i' + this.uid(), id };
    if (def.stack) it.q = (def.pack || 1) * q;
    const d = initData(def);
    if (d) it.d = d;
    return it;
  }

  // ------------------------------------------------------------ info pública
  info() {
    return {
      name: this.cfg.nomeDoServidor,
      boot: this.startedAt,
      needPass: !!this.cfg.senhaDoServidor,
      online: this.online.size,
      servers: this.shards.size,
      maint: this.data.admin.maintenance ? (this.data.admin.maintenance.msg || 'Servidor em manutenção.') : null,
      closedReg: this.data.admin.closedReg,
      minute: this.data.world.minute,
      msPerMin: this.msPerMin,
      // antes de entrar não dá para saber em qual servidor a pessoa vai cair: a cidade aparece vazia
      plots: PLOTS.map((_, i) => ({ i, owner: null })),
      cars: [],
    };
  }

  worldSnap(sh) {
    const w = this.data.world;
    return {
      name: this.cfg.nomeDoServidor,
      server: this.serverInfo(sh),
      minute: w.minute,
      msPerMin: this.msPerMin,
      plots: sh.plots.map((_, i) => this.plotPublic(sh, i)),
      players: this.playersPublic(sh),
      cars: this.carsOf(sh),
      crypto: { price: w.crypto.price, hist: w.crypto.hist },
      trends: w.trends,
      lives: this.livesList(),
      lb: this.leaderboard(),
      catalog: this.data.admin.overrides,
      frozen: this.data.admin.frozen,
    };
  }

  plotPublic(sh, i) {
    const pl = sh.plots[i];
    const p = pl.owner && this.data.players[pl.owner];
    if (!p) return { i, owner: null };
    return {
      i, owner: p.id, name: p.name, tier: p.house.tier, wall: p.house.wall, floor: p.house.floor,
      locked: p.house.locked, door: pl.door, garage: !!pl.garage,
      placed: p.placed.map(it => {
        const o = { uid: it.uid, id: it.id, x: it.x, y: it.y, z: it.z, r: it.r };
        if (it.on) o.on = it.on;
        if (it.wall) o.wall = true;
        if (it.tilt) o.tilt = it.tilt;
        if (it.d) {
          const d = {};
          if (it.d.parts) d.parts = it.d.parts;
          if (it.d.gpus) d.gpus = it.d.gpus;
          if ('on' in it.d) d.on = it.d.on;
          if ('v' in it.d) d.v = it.d.v;
          o.d = d;
        }
        return o;
      }),
      boxes: p.boxes.map(b => ({ uid: b.uid, id: b.item.id })),
    };
  }

  playerPublic(p) {
    const L = this.live.get(p.id);
    return {
      id: p.id, name: p.name, look: p.look, plot: p.plot, followers: Math.floor(p.ch.followers),
      live: L ? { game: L.gameId, v: L.viewers, title: L.title, pc: L.pcUid } : null,
      seat: p.seat || null, pc: p.pcOn || null, sleeping: !!p.sleeping,
    };
  }
  playersPublic(sh) { return [...sh.members.values()].map(c => this.playerPublic(c.p)); }
  carsOf(sh) { return this.data.cars.filter(c => sh.members.has(c.owner)); }

  livesList() {
    const out = [];
    for (const [id, L] of this.live) {
      const p = this.data.players[id];
      const c = this.online.get(id);
      out.push({ id, name: p.name, game: L.gameId, title: L.title, v: L.viewers, f: Math.floor(p.ch.followers), sec: L.sec, srv: c && c.shard ? c.shard.id : null });
    }
    return out.sort((a, b) => b.v - a.v);
  }

  leaderboard() {
    return Object.values(this.data.players)
      .map(p => ({ id: p.id, name: p.name, f: Math.floor(p.ch.followers), s: Math.floor(p.ch.subs), live: this.live.has(p.id), on: this.online.has(p.id) }))
      .sort((a, b) => b.f - a.f).slice(0, 10);
  }

  meState(p) {
    const { salt, hash, tokens, lastIp, banned, ...rest } = p;
    rest.liveOn = this.live.has(p.id);
    rest.now = Date.now();
    return rest;
  }

  // ------------------------------------------------------------ envio
  send(c, msg) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); }
  sendTo(p, msg) { const c = this.online.get(p.id); if (c) this.send(c, msg); }
  broadcast(msg, exceptId) {
    const s = JSON.stringify(msg);
    for (const c of this.online.values()) if (c.p.id !== exceptId && c.ws.readyState === 1) c.ws.send(s);
  }
  // manda só para quem está no mesmo servidor
  broadcastShard(sh, msg, exceptId) {
    const s = JSON.stringify(msg);
    for (const c of sh.members.values()) if (c.p.id !== exceptId && c.ws.readyState === 1) c.ws.send(s);
  }
  // aviso no chat do servidor em que a pessoa está
  chatLocal(p, text, exceptId) {
    const sh = this.shardOf(p);
    if (sh) this.broadcastShard(sh, { t: 'chat', sys: true, text }, exceptId);
  }
  note(p, text, kind = 'info') { this.sendTo(p, { t: 'note', text, kind }); }
  markMe(p) { this.dirtyMe.add(p.id); }
  // a casa de alguém mudou: quem está no mesmo servidor precisa redesenhar
  markHouse(p) { if (p) this.dirtyHouses.add(p.id); }

  // ------------------------------------------------------------ servidores
  shardOf(p) { const c = this.online.get(p.id); return c ? c.shard : null; }
  serverInfo(sh) { return { id: sh.id, n: sh.members.size, cap: SERVER_CAP, total: this.online.size, servers: this.shards.size }; }

  // o PC que a pessoa está usando, ou que deixou ligado com algo aberto
  activePc(p) {
    const uid = p.seat && !String(p.seat).startsWith('c:') ? p.seat : p.pcOn;
    return uid ? this.findPlaced(p, uid) : null;
  }

  newShard() {
    let id = 1;
    while (this.shards.has(id)) id++;
    const sh = { id, plots: PLOTS.map(() => ({ owner: null, door: false, garage: false })), members: new Map() };
    this.shards.set(id, sh);
    console.log(`[servidor ${id}] criado`);
    return sh;
  }

  // Volta para o servidor em que estava, se ainda existir e tiver vaga. Senão, o primeiro com vaga.
  // Um servidor novo só nasce quando não existe nenhum ou todos estão cheios.
  pickShard(p) {
    const last = this.shards.get(p.lastServer);
    if (last && last.members.size < SERVER_CAP) return last;
    for (const sh of [...this.shards.values()].sort((a, b) => a.id - b.id)) if (sh.members.size < SERVER_CAP) return sh;
    return this.newShard();
  }

  // target: servidor escolhido pela pessoa (já conferido); sem ele, o jogo escolhe
  joinShard(c, target = null) {
    const p = c.p;
    const sh = target || this.pickShard(p);
    const free = sh.plots[p.plot] && !sh.plots[p.plot].owner ? p.plot : sh.plots.findIndex(x => !x.owner);
    this.moveHome(p, free);
    sh.plots[free] = { owner: p.id, door: false, garage: false };
    sh.members.set(p.id, c);
    c.shard = sh;
    p.lastServer = sh.id;
    this.parkCars(p);
    this.markHouse(p);
    this.dirtyPlayers = true;
    this.dirtyCars = true;
    return sh;
  }

  // A casa acompanha a pessoa: em outro servidor ela pode morar em outro lote.
  // Quem saiu de dentro de casa volta para dentro de casa, e os carros estacionados nela vão junto.
  moveHome(p, plot) {
    const from = PLOTS[p.plot] || PLOTS[0], to = PLOTS[plot];
    const inside = (x, z) => { const [lx, lz] = worldToPlot(from, x, z); return lx >= 0 && lx <= PLOT_W && lz >= 0 && lz <= PLOT_D; };
    const carry = (x, z) => plotToWorld(to, ...worldToPlot(from, x, z));
    const turn = to.rot - from.rot;
    if (inside(p.pos.x, p.pos.z)) {
      const [x, z] = carry(p.pos.x, p.pos.z);
      p.pos = { ...p.pos, x, z, ry: (p.pos.ry || 0) + turn };
    } else if (plotAt(p.pos.x, p.pos.z)) {
      // parou na casa de outra pessoa: aqui esse lote pode nem existir mais, então aparece na porta de casa
      const L = houseLayout(p.house.tier);
      const [x, z] = plotToWorld(to, L.doorOutside.x, L.doorOutside.z);
      p.pos = { x, y: 0.15, z, ry: to.rot === 0 ? Math.PI : 0 };
    }
    for (const car of this.data.cars) {
      if (car.owner !== p.id) continue;
      if (inside(car.x, car.z)) {
        [car.x, car.z] = carry(car.x, car.z);
        car.r = (car.r || 0) + turn;
      } else if (plotAt(car.x, car.z)) car.tow = true;
    }
    p.plot = plot;
  }

  // carros que ficaram no lote de outra pessoa voltam para casa
  parkCars(p) {
    for (const car of this.data.cars) {
      if (car.owner !== p.id || !car.tow) continue;
      delete car.tow;
      const s = freeSpot(this, p, car.uid);
      Object.assign(car, { x: s.x, z: s.z, r: s.r });
    }
  }

  leaveShard(c) {
    const sh = c.shard;
    if (!sh) return;
    const p = c.p;
    sh.members.delete(p.id);
    c.shard = null;
    const pl = sh.plots[p.plot];
    if (pl && pl.owner === p.id) sh.plots[p.plot] = { owner: null, door: false, garage: false };
    if (!sh.members.size) {
      this.shards.delete(sh.id);
      console.log(`[servidor ${sh.id}] fechado: não tem mais ninguém`);
      return;
    }
    this.broadcastShard(sh, { t: 'plot', plot: this.plotPublic(sh, p.plot) });
    this.dirtyPlayers = true;
    this.dirtyCars = true;
  }

  flush() {
    for (const id of this.dirtyMe) {
      const c = this.online.get(id);
      if (c) this.send(c, { t: 'me', me: this.meState(c.p) });
    }
    this.dirtyMe.clear();
    for (const id of this.dirtyHouses) {
      const c = this.online.get(id);
      if (c && c.shard) this.broadcastShard(c.shard, { t: 'plot', plot: this.plotPublic(c.shard, c.p.plot) });
    }
    this.dirtyHouses.clear();
    if (this.dirtyPlayers) {
      this.dirtyPlayers = false;
      for (const sh of this.shards.values()) this.broadcastShard(sh, { t: 'players', list: this.playersPublic(sh), server: this.serverInfo(sh) });
    }
    if (this.dirtyCars) {
      this.dirtyCars = false;
      for (const sh of this.shards.values()) this.broadcastShard(sh, { t: 'cars', list: this.carsOf(sh) });
    }
  }

  // ------------------------------------------------------------ mochila e dinheiro
  addToBag(p, it) {
    const def = ITEMS[it.id];
    if (def.stack) {
      const ex = p.inv.find(x => x.id === it.id);
      if (ex) { ex.q = (ex.q || 1) + (it.q || 1); return true; }
    }
    if (p.inv.length >= RULES.bagSlots) return false;
    p.inv.push(it);
    return true;
  }
  bagFree(p) { return RULES.bagSlots - p.inv.length; }
  needBag(p, n = 1) { if (this.bagFree(p) < n) fail(`Mochila cheia (${RULES.bagSlots} espaços). Guarde ou coloque itens antes.`); }
  findBag(p, uid) { return p.inv.find(x => x.uid === uid); }
  // tira 1 unidade (ou o item inteiro) da mochila
  takeBag(p, uid, q = 1) {
    const i = p.inv.findIndex(x => x.uid === uid);
    if (i < 0) fail('Item não está na mochila.');
    const it = p.inv[i];
    if (ITEMS[it.id].stack && (it.q || 1) > q) {
      it.q -= q;
      return { uid: 'i' + this.uid(), id: it.id, q };
    }
    p.inv.splice(i, 1);
    return it;
  }
  findPlaced(p, uid) { return p.placed.find(x => x.uid === uid); }

  spend(p, amount, desc) {
    amount = round2(amount);
    if (amount <= 0) return;
    if (p.money + 1e-9 < amount) fail(`Dinheiro insuficiente: precisa de ${money(amount)}.`);
    p.money = round2(p.money - amount);
    this.tx(p, -amount, desc);
  }
  earn(p, amount, desc) {
    amount = round2(amount);
    if (amount <= 0) return;
    p.money = round2(p.money + amount);
    if (desc) this.tx(p, amount, desc);
  }
  tx(p, v, d) {
    p.bank.tx.unshift({ v: round2(v), d, m: Math.floor(this.data.world.minute) });
    if (p.bank.tx.length > 60) p.bank.tx.length = 60;
  }

  homeTeleport(p, c) {
    const L = houseLayout(p.house.tier);
    const pl = PLOTS[p.plot];
    const [x, z] = plotToWorld(pl, L.doorInside.x, L.doorInside.z);
    const ry = pl.rot === 0 ? Math.PI : 0;
    p.pos = { x, y: 0.15, z, ry };
    if (c) { c.pos = [x, 0.15, z]; this.send(c, { t: 'tp', x, y: 0.15, z, ry }); }
  }

  // ------------------------------------------------------------ conexões
  connect(ws, req) {
    const c = { ws, p: null, shard: null, pos: [0, 0, 0], ry: 0, mode: 0, car: 0, lastChat: 0, ip: realIp(req) };
    if (this.isIpBanned(c.ip)) {
      this.send(c, { t: 'kick', e: 'Seu acesso a este servidor foi bloqueado pelo administrador.' });
      ws.close();
      return;
    }
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      try { this.onMessage(c, m); } catch (e) { console.error('[erro]', e); }
    });
    ws.on('close', () => this.disconnect(c));
    ws.on('error', () => {});
  }

  onMessage(c, m) {
    if (!c.p) { if (m.t === 'auth') this.auth(c, m); return; }
    switch (m.t) {
      case 'mv': this.onMove(c, m); break;
      case 'chat': this.onChat(c, m); break;
      case 'rpc': this.onRpc(c, m); break;
      case 'gs': this.onGameSnap(c, m); break;
      case 'x1i': x1Input(this, c, m); break;
      case 'tc': tiroInput(this, c, m); break;
      case 'sl': salaInput(this, c, m); break;
      case 'fi': craqueInput(this, c, m); break;
    }
  }

  // Snapshot da gameplay da live: vai para quem assiste e para quem está perto (vê no monitor 3D)
  onGameSnap(c, m) {
    const L = this.live.get(c.p.id);
    if (!L || (c.p.seat !== L.pcUid && L.scene !== 'brb')) return;
    const now = Date.now();
    if (now - (L.gsAt || 0) < 120) return;
    L.gsAt = now;
    const s = typeof m.s === 'string' ? m.s : '';
    if (!s || s.length > 9000) return;
    if (m.a) L.activeAt = now;
    let msg = null;
    for (const o of this.online.values()) {
      if (o === c || o.ws.readyState !== 1) continue;
      // quem assiste pode estar em outro servidor; o monitor 3D só é visto por quem está perto, na mesma cidade
      const near = o.shard === c.shard && Math.hypot(o.pos[0] - c.pos[0], o.pos[2] - c.pos[2]) < 16;
      if (!near && !L.watchers.has(o.p.id)) continue;
      msg ||= JSON.stringify({ t: 'gs', id: c.p.id, g: L.gameId, s });
      o.ws.send(msg);
    }
  }

  onMove(c, m) {
    const pos = m.p;
    if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(Number.isFinite)) return;
    c.pos = pos;
    c.ry = Number.isFinite(m.r) ? m.r : 0;
    c.mode = m.m | 0;
    const prevCar = c.car;
    c.car = 0;
    if (m.c) {
      const car = this.data.cars.find(x => x.uid === m.c && x.owner === c.p.id);
      if (car) { c.car = car.uid; car.x = pos[0]; car.z = pos[2]; car.r = c.ry; }
    }
    if (prevCar && !c.car) this.dirtyCars = true;
    c.p.pos = { x: pos[0], y: pos[1], z: pos[2], ry: c.ry };
  }

  onChat(c, m) {
    const now = Date.now();
    if (now - c.lastChat < 600) return;
    c.lastChat = now;
    const mu = c.p.mutedUntil;
    if (mu && mu > now) { this.note(c.p, `🔇 Você está silenciado no chat por mais ${Math.ceil((mu - now) / 60000)} min.`, 'bad'); return; }
    const text = this.filterText(String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 200));
    if (!text) return;
    this.logChat(c.p, text, null, c.shard ? c.shard.id : null);
    if (c.shard) this.broadcastShard(c.shard, { t: 'chat', name: c.p.name, color: c.p.look.shirt, text });
  }

  onRpc(c, m) {
    const fn = this.rpcs[m.fn];
    const reply = (ok, r, e) => this.send(c, { t: 'rpc', id: m.id, ok, r, e });
    if (!fn) { reply(false, null, 'Ação desconhecida.'); return; }
    try {
      const r = fn.call(this, c.p, m.a && typeof m.a === 'object' ? m.a : {}, c);
      reply(true, r === undefined ? null : r);
    } catch (e) {
      if (e instanceof GameError) reply(false, null, e.message);
      else { console.error(`[rpc ${m.fn}]`, e); reply(false, null, 'Erro interno no servidor.'); }
    }
    this.flush();
  }

  auth(c, m) {
    const reply = (ok, extra) => this.send(c, { t: 'auth', ok, ...extra });
    try {
      if (this.isIpBanned(c.ip)) fail('Seu acesso a este servidor foi bloqueado pelo administrador.');
      const mt = this.data.admin.maintenance;
      if (mt) fail(`🛠️ Servidor em manutenção${mt.msg ? ': ' + mt.msg : '. Volte daqui a pouco!'}`);
      let p;
      if (m.mode === 'token') {
        p = Object.values(this.data.players).find(x => x.tokens && x.tokens.includes(String(m.token || '')));
        if (!p) { reply(false, { e: 'Sessão expirada. Entre com seu nome e senha.', badToken: true }); return; }
      } else {
        if (this.cfg.senhaDoServidor && String(m.serverPass || '') !== String(this.cfg.senhaDoServidor)) fail('Senha do servidor incorreta.');
        const name = String(m.name || '').trim();
        const pass = String(m.pass || '');
        p = m.mode === 'register' ? this.register(name, pass, m.look) : this.login(name, pass);
      }
      if (p.banned) fail(`🚫 Você foi banido deste servidor${p.banned.reason ? ': ' + p.banned.reason : '.'}`);
      const old = this.online.get(p.id);
      if (old) {
        this.send(old, { t: 'kick', e: 'Sua conta entrou em outra janela.' });
        this.disconnect(old);
        try { old.ws.close(); } catch { /* já fechado */ }
      }
      const token = crypto.randomBytes(18).toString('hex');
      p.tokens = [token, ...(p.tokens || [])].slice(0, 5);
      p.lastIp = c.ip;
      p.lastSeen = Date.now();
      this.save();
      c.p = p;
      this.online.set(p.id, c);
      const sh = this.joinShard(c);
      c.pos = [p.pos.x, p.pos.y, p.pos.z];
      c.ry = p.pos.ry;
      ensureOffers(this, p);
      reply(true, { token, me: this.meState(p), world: this.worldSnap(sh) });
      billIfDue(this, p, Math.floor(this.data.world.minute / 1440));
      this.broadcastShard(sh, { t: 'chat', sys: true, text: `${p.name} entrou na cidade.` }, p.id);
      console.log(`[+] ${p.name} entrou no servidor ${sh.id} (${sh.members.size}/${SERVER_CAP}, ${this.online.size} online no total)`);
    } catch (e) {
      if (e instanceof GameError) reply(false, { e: e.message });
      else { console.error(e); reply(false, { e: 'Erro no servidor.' }); }
    }
  }

  checkName(name, exceptId) {
    if (!/^[\p{L}\p{N}_ .-]{3,16}$/u.test(name)) fail('O nome deve ter de 3 a 16 caracteres (letras, números, espaço, _ . -).');
    const lower = name.toLowerCase();
    if (Object.values(this.data.players).some(p => p.id !== exceptId && p.name.toLowerCase() === lower)) fail('Esse nome já existe. Escolha outro ou use "Entrar".');
  }
  hashPass(pass) {
    if (pass.length < 3) fail('Senha muito curta (mínimo 3 caracteres).');
    const salt = crypto.randomBytes(12).toString('hex');
    return { salt, hash: crypto.scryptSync(pass, salt, 32).toString('hex') };
  }

  register(name, pass, look, byAdmin = false) {
    if (!byAdmin && this.data.admin.closedReg) fail('O cadastro de novos jogadores está fechado pelo administrador.');
    this.checkName(name);
    if (pass.length < 3) fail('Senha muito curta (mínimo 3 caracteres).');
    const { salt, hash } = this.hashPass(pass);
    const id = 'p' + crypto.randomBytes(5).toString('hex');
    const p = this.newPlayer(id, name, salt, hash, look, 0);
    this.data.players[id] = p;
    this.save();
    console.log(`[novo] ${name} criou um personagem`);
    return p;
  }

  login(name, pass) {
    const lower = name.toLowerCase();
    const p = Object.values(this.data.players).find(x => x.name.toLowerCase() === lower);
    if (!p) fail('Jogador não encontrado. Use "Criar personagem".');
    const hash = crypto.scryptSync(pass, p.salt, 32);
    if (!crypto.timingSafeEqual(hash, Buffer.from(p.hash, 'hex'))) fail('Senha incorreta.');
    return p;
  }

  newPlayer(id, name, salt, hash, look, plotIdx) {
    const p = {
      id, name, salt, hash, tokens: [], created: Date.now(), look: sanitizeLook(look),
      money: this.cfg.dinheiroInicial ?? 500,
      needs: { hunger: STARTER.hunger, thirst: STARTER.thirst, energy: STARTER.energy, hygiene: STARTER.hygiene },
      plot: plotIdx, house: { tier: 0, wall: WALL_COLORS[0].id, floor: FLOOR_STYLES[0].id, locked: false },
      inv: [], placed: [], games: [...STARTER.games], discs: [], net: 0,
      bank: { tx: [], autopay: true, bills: [], acc: { rent: 0, net: 0, power: 0 }, loan: null, cut: false, lastBill: Math.floor(this.data.world.minute / 1440) },
      crypto: { coins: 0, pcMine: null, mined: 0 },
      ch: { followers: 0, subs: 0, views: 0, donations: 0, minutes: 0, streams: 0, peak: 0, epic: 0, partner: false, aff: false, rules2: 1, earned: 0, fans: [], subsBy: [], history: [] },
      cars: [], jobs: { offers: [], active: [], done: 0 }, sponsor: { active: null, offers: [] }, ach: {},
      deliveries: [], boxes: [], pos: { x: 0, y: 0.15, z: 0, ry: 0 }, stats: {}, seat: null, pcOn: null, sleeping: null,
    };
    const keys = {};
    for (const s of starterPlacement()) {
      const it = this.newItem(s.id);
      if (s.key) keys[s.key] = it.uid;
      const o = { uid: it.uid, id: s.id, x: s.x, y: s.y, z: s.z, r: s.r, on: s.on ? keys[s.on] : null, wall: !!s.wall };
      if (it.d) o.d = it.d;
      p.placed.push(o);
    }
    const pc = p.placed.find(x => x.uid === keys.pc);
    const P = pc.d.parts;
    // o pior PC que ainda funciona: roda os jogos travando, e o disco mal guarda dois deles
    P.mobo = this.newItem('mobo_h310'); P.cpu = this.newItem('cpu_g5400'); P.cooler = this.newItem('cool_box');
    P.gpu = this.newItem('gpu_gt710'); P.psu = this.newItem('psu_200');
    P.ram[0] = this.newItem('ram_4_d4'); P.sto[0] = this.newItem('sto_hdd80');
    const fridge = p.placed.find(x => x.id === 'fridge_small');
    fridge.d.items = [this.newItem('sandwich', 2), this.newItem('water', 3), this.newItem('noodles', 2), this.newItem('soda', 1)];
    p.inv.push(this.newItem('chips', 1), this.newItem('water', 1));
    const pl = PLOTS[plotIdx];
    const L = houseLayout(0);
    const [x, z] = plotToWorld(pl, L.doorOutside.x, L.doorOutside.z);
    p.pos = { x, y: 0.15, z, ry: pl.rot === 0 ? Math.PI : 0 };
    return p;
  }

  disconnect(c) {
    if (!c.p || this.online.get(c.p.id) !== c) return;
    const p = c.p;
    if (this.live.has(p.id)) endLive(this, p, null);
    unwatchAll(this, p);
    x1Drop(this, p);
    tiroDrop(this, p);
    salaDrop(this, p);
    craqueDrop(this, p);
    p.seat = null;
    p.pcOn = null;
    p.sleeping = null;
    p.lastSeen = Date.now();
    const sh = c.shard;
    this.chatLocal(p, `${p.name} saiu.`, p.id);
    this.leaveShard(c);
    this.online.delete(p.id);
    if (c.car) this.dirtyCars = true;
    this.dirtyPlayers = true;
    console.log(`[-] ${p.name} saiu${sh ? ` do servidor ${sh.id}` : ''} (${this.online.size} online no total)`);
    this.save();
  }

  // ------------------------------------------------------------ loop
  tick() {
    const now = Date.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 1) dt = 1;
    const w = this.data.world;
    if (!this.data.admin.frozen) w.minute += dt * 1000 / this.msPerMin;
    const day = Math.floor(w.minute / 1440);
    if (day !== this.day) { this.day = day; this.newDay(day); }
    this.secAcc += dt;
    if (this.secAcc >= 1) {
      const real = this.secAcc;
      this.secAcc = 0;
      this.secondTick(real, real * 1000 / this.msPerMin);
    }
    this.broadcastPositions();
    this.flush();
    this.saveAcc += dt;
    if (this.saveAcc >= 30) { this.saveAcc = 0; this.save(); }
  }

  secondTick(real, gm) {
    cryptoTick(this, real);
    tiroSecond(this);
    salaSecond(this);
    for (const c of this.online.values()) {
      const p = c.p;
      tickNeeds(this, p, c, gm, real);
      accrueCosts(this, p, gm);
      mineTick(this, p, gm);
      tickDeliveries(this, p);
      tickInstalls(this, p);
      if (this.live.has(p.id)) streamTick(this, p, real);
      this.send(c, {
        t: 'st', m: this.data.world.minute,
        n: [p.needs.hunger, p.needs.thirst, p.needs.energy, p.needs.hygiene].map(v => Math.round(v * 10) / 10),
        $: p.money, c: p.crypto.coins, f: Math.floor(p.ch.followers), s: Math.floor(p.ch.subs), cp: this.data.world.crypto.price,
        mp: this.data.admin.frozen ? 0 : this.msPerMin,
      });
    }
    this.slowAcc += real;
    if (this.slowAcc >= 5) {
      this.slowAcc = 0;
      for (const c of this.online.values()) checkAchievements(this, c.p);
      const lb = this.leaderboard();
      const json = JSON.stringify(lb);
      if (json !== this.lbJson) { this.lbJson = json; this.broadcast({ t: 'lb', lb }); }
      this.broadcast({ t: 'lives', lives: this.livesList() });
    }
  }

  // um jogo em alta e outro em baixa a cada dia (mais, conforme entram jogos novos)
  rollTrends() {
    const ids = GAMES.map(g => g.id).sort(() => Math.random() - 0.5);
    const n = Math.max(1, Math.round(ids.length / 4));
    this.data.world.trends = { hot: ids.slice(0, n), cold: ids.slice(n, n * 2) };
    this.broadcast({ t: 'trends', trends: this.data.world.trends });
    return this.data.world.trends;
  }

  newDay(day) {
    const w = this.data.world;
    this.rollTrends();
    for (const c of this.online.values()) {
      billIfDue(this, c.p, day);
      jobsDay(this, c.p, day);
      this.markMe(c.p);
    }
    const names = w.trends.hot.map(id => GAME_BY_ID[id].name).join(', ');
    this.broadcast({ t: 'note', text: `☀️ Dia ${day + 1}! Em alta hoje: ${names}`, kind: 'info' });
  }

  broadcastPositions() {
    const r = v => Math.round(v * 100) / 100;
    // cada um só recebe a posição de quem está na mesma cidade
    for (const sh of this.shards.values()) {
      if (sh.members.size < 2) continue;
      const l = [];
      for (const c of sh.members.values()) l.push([c.p.id, r(c.pos[0]), r(c.pos[1]), r(c.pos[2]), r(c.ry), c.mode, c.car || 0]);
      this.broadcastShard(sh, { t: 'pos', l });
    }
  }

  save() {
    if (this.noSave) return;
    try { this.store.save(this.data); } catch (e) { console.error('[save] Falha ao salvar:', e.message); }
  }

  shutdown() {
    clearInterval(this.timer);
    for (const id of [...this.live.keys()]) endLive(this, this.data.players[id], null);
    this.save();
  }

  // ------------------------------------------------------------ RPCs gerais
  coreRpcs() {
    return {
      ping() { return 'pong'; },
      look(p, a) {
        p.look = sanitizeLook(a.look);
        this.dirtyPlayers = true;
        this.markMe(p);
        return true;
      },
      // lista de todo mundo que está online, em qualquer servidor
      // trocar de servidor: só para um que já existe e tem vaga (servidor novo só abre quando todos lotam)
      serverSwitch(p, a, c) {
        const sh = this.shards.get(Number(a.id));
        if (!sh) fail('Esse servidor não existe mais.');
        if (sh === c.shard) fail('Você já está nesse servidor.');
        if (sh.members.size >= SERVER_CAP) fail('Esse servidor lotou.');
        if (this.live.has(p.id)) fail('Encerre a live antes de trocar de servidor.');
        if (c.car) fail('Saia do veículo antes de trocar de servidor.');
        if (p.sleeping) fail('Você está dormindo.');
        if (p.seat) fail('Levante antes de trocar de servidor.');
        if (p.pcOn) fail('Desligue o PC antes: tem coisa aberta nele.');
        const now = Date.now();
        if (now - (c.switchAt || 0) < 5000) fail('Espere um pouquinho para trocar de novo.');
        c.switchAt = now;
        p.pos = { x: c.pos[0], y: c.pos[1], z: c.pos[2], ry: c.ry };
        this.chatLocal(p, `${p.name} foi para o Servidor ${sh.id}.`, p.id);
        this.leaveShard(c);
        this.joinShard(c, sh);
        c.pos = [p.pos.x, p.pos.y, p.pos.z];
        c.ry = p.pos.ry;
        this.broadcastShard(sh, { t: 'chat', sys: true, text: `${p.name} chegou de outro servidor.` }, p.id);
        console.log(`[servidor ${sh.id}] ${p.name} trocou de servidor (${sh.members.size}/${SERVER_CAP})`);
        return { me: this.meState(p), world: this.worldSnap(sh) };
      },
      serversInfo() {
        return {
          cap: SERVER_CAP, total: this.online.size,
          list: [...this.shards.values()].sort((a, b) => a.id - b.id).map(sh => ({ id: sh.id, n: sh.members.size, names: [...sh.members.values()].map(c => c.p.name) })),
        };
      },
      profile(p, a) {
        const t = this.data.players[a.id];
        if (!t) fail('Jogador não encontrado.');
        return {
          id: t.id, name: t.name, followers: Math.floor(t.ch.followers), subs: Math.floor(t.ch.subs), tier: t.house.tier,
          live: this.live.has(t.id), achievements: Object.keys(t.ach).length, cars: t.cars.length, online: this.online.has(t.id),
          plot: t.plot, following: t.ch.fans.includes(p.id), server: this.shardOf(t) ? this.shardOf(t).id : null,
        };
      },
    };
  }
}
