// Painel do administrador: API protegida por senha com todas as ferramentas do servidor.
// Rotas: POST /api/admin/login  {senha}         -> {ok, token}
//        POST /api/admin/logout                  (cabeçalho Authorization: Bearer <token>)
//        POST /api/admin/run    {fn, a}          -> {ok, r} | {ok:false, e}
import crypto from 'node:crypto';
import os from 'node:os';
import { ITEMS, CATEGORIES } from '../shared/items.js';
import { GAMES, GAME_BY_ID, GENRES } from '../shared/games.js';
import { RULES, HOUSES, NET_PLANS, CARS, CAR_COLORS, ACHIEVEMENTS, WALL_COLORS, FLOOR_STYLES, SHOPS, SPONSORS } from '../shared/data.js';
import { KINDS, BASE, BASE_SHOP, RULE_BOUNDS, sanitizeOverrides } from '../shared/overrides.js';
import { PLOTS, BUILDINGS, PARKS, BOUNDS } from '../shared/city.js';
import { SERVER_CAP } from './game.js';
import { roomAt } from '../shared/houses.js';
import { money, clock, itemValue } from '../shared/logic.js';
import { endLive, adminLiveLine } from './systems/stream.js';
import { updateCut } from './systems/bank.js';
import { cryptoInit } from './systems/crypto.js';
import { checkAchievements } from './systems/jobs.js';
import { descendants } from './systems/home.js';
import { tiroAdmin } from './systems/tiro.js';
import { freeSpot } from './systems/cars.js';
import { GameError, fail, round2, num, realIp, isLocalReq } from './util.js';

const SESSION_MS = 12 * 3600 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const str = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v, a, b) => Math.round(num(v, a, b));
const isLoopIp = ip => ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
const fmtSecs = s => (s >= 60 ? `${Math.round(s / 60)} minuto${Math.round(s / 60) > 1 ? 's' : ''}` : `${s} segundo${s > 1 ? 's' : ''}`);

// lugares da cidade para o teletransporte
const DESTS = [
  ...BUILDINGS.map(b => ({ id: 'b:' + b.id, name: b.name, x: (b.x0 + b.x1) / 2, z: b.front === 's' ? b.z1 + 3 : b.z0 - 3, ry: b.front === 's' ? Math.PI : 0 })),
  ...PARKS.map(k => ({ id: 'k:' + k.id, name: k.id === 'praca' ? 'Praça' : 'Parque', x: (k.x0 + k.x1) / 2, z: k.id === 'praca' ? k.z1 - 3 : k.z0 + 3, ry: 0 })),
];

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, over = false;
    req.on('data', ch => {
      if (over) return;
      size += ch.length;
      if (size > limit) { over = true; chunks.length = 0; return; }
      chunks.push(ch);
    });
    req.on('end', () => {
      if (over) { reject(new Error('Os dados enviados são grandes demais.')); return; }
      try { const s = Buffer.concat(chunks).toString('utf8'); resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('Dados inválidos (JSON).')); }
    });
    req.on('error', reject);
  });
}

function lanAddresses(port) {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${port}`);
  return out;
}

function countOverrides(o) {
  let n = 0;
  for (const [k, v] of Object.entries(o || {})) n += k === 'rules' ? Object.keys(v).length : Object.values(v).reduce((a, e) => a + Object.keys(e).length, 0);
  return n;
}

export function createAdmin({ game, cfg, saveConfig, logs, restart, stop, supervised }) {
  const sessions = new Map();   // token -> { ip, at, last }
  const fails = new Map();      // ip -> { n, until }
  let globalFails = [];         // horários das senhas erradas (de qualquer IP)
  let globalLockUntil = 0;      // trava geral contra quem troca de IP para chutar senhas
  let pending = null;           // reinício/desligamento agendado

  const D = () => game.data;
  const P = id => { const p = D().players[String(id ?? '')]; if (!p) fail('Jogador não encontrado.'); return p; };
  const conn = p => game.online.get(p.id);
  const A = (ctx, action, detail) => {
    game.audit(ctx.ip, action, detail);
    console.log(`[admin] ${action}${detail ? ': ' + detail : ''}`);
  };

  function checkPass(pass) {
    const real = String(cfg.senhaAdmin || '');
    if (!real) return false;
    const a = crypto.createHash('sha256').update(String(pass)).digest();
    const b = crypto.createHash('sha256').update(real).digest();
    return crypto.timingSafeEqual(a, b);
  }

  // ---------------------------------------------------------------- utilidades
  function summary(p) {
    const c = game.online.get(p.id);
    const now = Date.now();
    return {
      id: p.id, name: p.name, online: !!c, server: c && c.shard ? c.shard.id : null, live: game.live.has(p.id), money: p.money,
      followers: Math.floor(p.ch.followers), subs: Math.floor(p.ch.subs), partner: !!p.ch.partner,
      tier: p.house.tier, house: HOUSES[p.house.tier] ? HOUSES[p.house.tier].name : '?', plot: p.plot,
      created: p.created || null, lastSeen: c ? now : (p.lastSeen || null), ip: c ? c.ip : (p.lastIp || null),
      banned: p.banned || null, mutedUntil: p.mutedUntil && p.mutedUntil > now ? p.mutedUntil : null,
      cars: p.cars.length, coins: p.crypto.coins, look: p.look, sleeping: !!p.sleeping,
    };
  }

  function announceAll(text, big = false) {
    game.broadcast({ t: 'announce', text, big });
    game.broadcast({ t: 'chat', sys: true, admin: true, text: `📢 ${text}` });
    game.logChat(null, text);
  }

  function giveItems(p, def, qty) {
    const list = def.stack ? [game.newItem(def.id, qty)] : Array.from({ length: qty }, () => game.newItem(def.id));
    let door = 0;
    for (const it of list) if (!game.addToBag(p, it)) { p.boxes.push({ uid: 'd' + game.uid(), item: it }); door++; }
    game.markMe(p);
    if (door) game.markHouse(p);
    return door;
  }

  function ejectFromCar(car) {
    for (const c of game.online.values()) {
      if (c.car !== car.uid) continue;
      c.car = 0;
      game.send(c, { t: 'tp', x: c.pos[0], y: c.pos[1] + 0.4, z: c.pos[2], ry: c.ry });
    }
  }

  function towCarObj(car) {
    const o = D().players[car.owner];
    if (!o) return false;
    ejectFromCar(car);
    const s = freeSpot(game, o, car.uid);
    Object.assign(car, { x: s.x, z: s.z, r: s.r });
    game.dirtyCars = true;
    return true;
  }

  function removePlayerCars(id) {
    const d = D();
    for (const car of d.cars.filter(c => c.owner === id)) ejectFromCar(car);
    d.cars = d.cars.filter(c => c.owner !== id);
    game.dirtyCars = true;
  }

  function deletePlayerObj(p, msg) {
    game.kick(p, msg || 'Sua conta foi excluída pelo administrador.');
    const d = D();
    for (const L of game.live.values()) L.watchers.delete(p.id);
    delete d.players[p.id];
    removePlayerCars(p.id);
    for (const o of Object.values(d.players)) {
      o.ch.fans = (o.ch.fans || []).filter(x => x !== p.id);
      o.ch.subsBy = (o.ch.subsBy || []).filter(x => x !== p.id);
    }
    game.dirtyPlayers = true;
    game.lbJson = '';
  }

  function resetPlayerObj(p) {
    game.kick(p, 'Seu progresso foi reiniciado pelo administrador. Entre de novo para começar do zero.');
    removePlayerCars(p.id);
    const fresh = game.newPlayer(p.id, p.name, p.salt, p.hash, p.look, p.plot);
    for (const k of ['created', 'tokens', 'lastIp', 'lastSeen', 'banned', 'mutedUntil']) if (p[k] !== undefined) fresh[k] = p[k];
    D().players[p.id] = fresh;
    game.lbJson = '';
    return fresh;
  }

  function sendTp(p, x, y, z, ry = 0) {
    const c = conn(p);
    if (!c) fail(`${p.name} não está online.`);
    if (game.live.has(p.id)) endLive(game, p, null);
    p.seat = null;
    p.sleeping = null;
    p.pos = { x, y, z, ry };
    c.pos = [x, y, z];
    c.ry = ry;
    game.send(c, { t: 'tp', x, y, z, ry });
    game.dirtyPlayers = true;
    game.markMe(p);
  }

  function goHome(p) {
    const c = conn(p);
    if (c) { if (game.live.has(p.id)) endLive(game, p, null); p.seat = null; p.sleeping = null; game.dirtyPlayers = true; game.markMe(p); }
    game.homeTeleport(p, c || null);
  }

  // muda o nível da casa; numa casa menor, os móveis que ficariam de fora vão para a mochila (ou para a porta)
  function setTier(p, tier) {
    const old = p.house.tier;
    if (tier === old) return 0;
    if (game.live.has(p.id)) endLive(game, p, null);
    p.house.tier = tier;
    let moved = 0;
    if (tier < old) {
      const inside = it => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([dx, dz]) => roomAt(tier, it.x + dx, it.z + dz));
      const out = new Set();
      for (const it of p.placed) if (!it.on && !inside(it)) { out.add(it); for (const k of descendants(p.placed, it.uid)) out.add(k); }
      for (const it of out) {
        p.placed.splice(p.placed.indexOf(it), 1);
        const b = { uid: it.uid, id: it.id };
        if (it.d) b.d = it.d;
        if (p.crypto.pcMine === it.uid) p.crypto.pcMine = null;
        if (!game.addToBag(p, b)) p.boxes.push({ uid: 'd' + game.uid(), item: b });
        moved++;
      }
    }
    p.seat = null;
    game.markMe(p);
    game.markHouse(p);
    if (conn(p)) goHome(p);
    return moved;
  }

  function backup(label) { return game.store.snapshot(game.data, label); }

  function validateWorld(d) {
    const bad = () => fail('Arquivo inválido: isso não parece um mundo do Vida de Streamer Online.');
    if (!d || typeof d !== 'object' || !d.world || typeof d.world !== 'object' || !Number.isFinite(d.world.minute)) bad();
    if (!d.players || typeof d.players !== 'object' || Array.isArray(d.players)) bad();
    for (const p of Object.values(d.players)) {
      if (!p || typeof p !== 'object' || !p.id || !p.name || !p.ch || !p.bank || !p.house || !p.needs) fail('Arquivo inválido: tem jogador com dados quebrados.');
    }
  }

  function replaceWorld(data, why) {
    const audit = D().admin.audit;
    for (const c of [...game.online.values()]) game.kick(c.p, why);
    game.live.clear();
    game.data = data;
    game.normalize();
    game.data.admin.audit = audit;
    game.applyCatalog();
    game.broadcast({ t: 'catalog', o: game.data.admin.overrides });
    game.day = Math.floor(game.data.world.minute / 1440);
    game.lbJson = '';
    game.dirtyMe.clear();
    game.dirtyHouses.clear();
    game.save();
  }

  function cancelPending(silent) {
    if (!pending) return false;
    clearInterval(pending.timer);
    const kind = pending.kind;
    pending = null;
    if (!silent) announceAll(kind === 'restart' ? '✅ O reinício do servidor foi cancelado.' : '✅ O desligamento do servidor foi cancelado.');
    return true;
  }

  function schedule(kind, secs) {
    if (kind === 'restart' && !supervised) fail('Para reiniciar pelo painel, ligue o servidor pelo INICIAR-SERVIDOR.bat (ou "npm start"): assim ele volta sozinho.');
    cancelPending(true);
    const verb = kind === 'restart' ? 'vai reiniciar' : 'vai desligar';
    const run = () => {
      pending = null;
      if (kind === 'restart') restart(); else stop();
    };
    if (secs <= 0) { setTimeout(run, 400); return { at: Date.now() }; }
    const at = Date.now() + secs * 1000;
    const marks = new Set([600, 300, 120, 60, 30, 15, 10, 5, 3, 2, 1].filter(s => s < secs));
    announceAll(`⚠️ O servidor ${verb} em ${fmtSecs(secs)}. Termine o que está fazendo!`, true);
    const timer = setInterval(() => {
      const left = Math.round((at - Date.now()) / 1000);
      if (left <= 0) { clearInterval(timer); run(); return; }
      if (marks.has(left)) { marks.delete(left); announceAll(`⚠️ O servidor ${verb} em ${fmtSecs(left)}!`, left <= 10); }
    }, 250);
    pending = { kind, at, timer };
    return { at };
  }

  // ---------------------------------------------------------------- catálogo (preços)
  function catalogView() {
    const out = {};
    for (const [k, K] of Object.entries(KINDS)) {
      out[k] = K.list.map(obj => {
        const key = K.key(obj);
        const row = { key, name: obj.name, cur: {}, base: BASE[k][key] };
        for (const f of K.fields) row.cur[f] = f === 'off' ? !obj.shop : obj[f];
        if (k === 'item') { row.icon = obj.icon; row.cat = obj.cat; row.catName = CATEGORIES[obj.cat] ? CATEGORIES[obj.cat].name : obj.cat; const s = BASE_SHOP[key]; row.shop = (SHOPS[s] && SHOPS[s].name) || s; }
        if (k === 'game') row.genre = GENRES[obj.genre];
        if (k === 'ach') row.desc = obj.desc;
        return row;
      });
    }
    out.rules = Object.entries(RULE_BOUNDS).map(([key, bd]) => ({ key, cur: RULES[key], base: BASE.rules[key], min: bd[0], max: bd[1], int: !!bd[2] }));
    out.count = countOverrides(D().admin.overrides);
    return out;
  }

  function editOverrides(fn) {
    const o = JSON.parse(JSON.stringify(D().admin.overrides || {}));
    fn(o);
    game.setCatalog(sanitizeOverrides(o));
    game.save();
    return countOverrides(D().admin.overrides);
  }

  const SCALE_FIELDS = { item: ['price'], game: ['price'], car: ['price'], house: ['price', 'daily'], net: ['daily'], sponsor: ['bonus', 'perMin'], ach: ['reward'] };
  const KIND_NAME = { item: 'itens', game: 'jogos', car: 'veículos', house: 'casas', net: 'internet', sponsor: 'patrocínios', ach: 'conquistas', rules: 'regras' };

  // ---------------------------------------------------------------- ações
  const X = {
    // ---------- sessão e visão geral
    hello() { return { name: cfg.nomeDoServidor, supervised }; },

    overview() {
      const d = D(), w = d.world;
      const players = Object.values(d.players);
      const ck = clock(w.minute);
      return {
        name: cfg.nomeDoServidor, port: cfg.porta, uptime: Date.now() - game.startedAt, node: process.version,
        mem: process.memoryUsage().rss, os: `${os.type()} ${os.release()}`, host: os.hostname(),
        online: game.online.size, accounts: players.length, lives: game.live.size,
        servers: [...game.shards.values()].sort((a, b) => a.id - b.id).map(sh => ({ id: sh.id, n: sh.members.size, cap: SERVER_CAP, plots: sh.plots.map(pl => (pl.owner && d.players[pl.owner] ? d.players[pl.owner].name : null)) })),
        totalMoney: round2(players.reduce((a, p) => a + p.money, 0)),
        totalFollowers: players.reduce((a, p) => a + Math.floor(p.ch.followers), 0),
        richest: players.slice().sort((a, b) => b.money - a.money).slice(0, 5).map(p => ({ id: p.id, name: p.name, money: p.money })),
        day: ck.day, time: ck.str, minute: w.minute, frozen: d.admin.frozen, dayMinutes: cfg.minutosReaisPorDiaNoJogo,
        crypto: round2(w.crypto.price), trends: w.trends,
        saveSize: game.store.size(), lastSave: game.store.lastSave, backups: game.store.listBackups().length,
        maintenance: d.admin.maintenance, closedReg: d.admin.closedReg, supervised,
        pending: pending ? { kind: pending.kind, at: pending.at } : null,
        addresses: lanAddresses(cfg.porta), cars: d.cars.length, overrides: countOverrides(d.admin.overrides),
        bannedPlayers: players.filter(p => p.banned).length, bannedIps: d.admin.bannedIps.length,
        onlineList: [...game.online.values()].map(c => ({ id: c.p.id, name: c.p.name, ip: c.ip, srv: c.shard ? c.shard.id : null, live: game.live.has(c.p.id), x: round2(c.pos[0]), z: round2(c.pos[2]), car: !!c.car, color: c.p.look.shirt })),
      };
    },

    lists() {
      return {
        items: Object.values(ITEMS).filter(d => d.id !== 'case_client').map(d => ({ id: d.id, name: d.name, icon: d.icon, cat: d.cat, price: d.price, stack: !!d.stack }))
          .sort((a, b) => a.cat.localeCompare(b.cat) || a.price - b.price),
        categories: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, v.name])),
        games: GAMES.map(g => ({ id: g.id, name: g.name, genre: GENRES[g.genre] })),
        cars: CARS.map(c => ({ id: c.id, name: c.name })), carColors: CAR_COLORS,
        houses: HOUSES.map(h => ({ tier: h.tier, name: h.name })), walls: WALL_COLORS, floors: FLOOR_STYLES,
        nets: NET_PLANS.map(n => ({ id: n.id, name: n.name })),
        dests: [{ id: 'home', name: '🏠 Casa do jogador' }, ...DESTS.map(x => ({ id: x.id, name: x.name }))],
        plots: PLOTS.length, achievements: ACHIEVEMENTS.map(a => ({ id: a.id, name: a.name })),
        sponsors: SPONSORS.map(s => ({ id: s.id, name: s.name })),
      };
    },

    // ---------- jogadores
    players() {
      return Object.values(D().players).map(summary).sort((a, b) => (b.online - a.online) || (b.followers - a.followers) || a.name.localeCompare(b.name));
    },

    player({ id }) {
      const p = P(id);
      const c = conn(p);
      const L = game.live.get(p.id);
      const unpaid = p.bank.bills.filter(b => !b.paid);
      return {
        ...summary(p),
        needs: p.needs, net: p.net, netName: NET_PLANS[p.net] ? NET_PLANS[p.net].name : '?', houseState: p.house,
        bank: { autopay: p.bank.autopay, cut: p.bank.cut, loan: p.bank.loan, unpaid: unpaid.length, unpaidTotal: round2(unpaid.reduce((a, b) => a + b.total, 0)), tx: p.bank.tx.slice(0, 25) },
        ch: { followers: Math.floor(p.ch.followers), subs: Math.floor(p.ch.subs), partner: !!p.ch.partner, streams: p.ch.streams, minutes: p.ch.minutes, peak: p.ch.peak, donations: round2(p.ch.donations), earned: round2(p.ch.earned) },
        inv: p.inv.map(it => { const def = ITEMS[it.id]; return { uid: it.uid, id: it.id, name: def ? def.name : it.id, icon: def ? def.icon : '❔', q: it.q || 1, value: round2(itemValue(it)) }; }),
        placed: p.placed.length, boxes: p.boxes.length, deliveries: p.deliveries.length,
        games: p.games.map(g => ({ id: g, name: GAME_BY_ID[g] ? GAME_BY_ID[g].name : g })),
        carList: D().cars.filter(x => x.owner === p.id).map(x => ({ uid: x.uid, id: x.id, name: (CARS.find(k => k.id === x.id) || {}).name || x.id, color: x.color })),
        ach: ACHIEVEMENTS.filter(a => p.ach[a.id] === 2).length, achTotal: ACHIEVEMENTS.length,
        jobs: { done: p.jobs.done, active: p.jobs.active.length }, sponsor: p.sponsor.active ? p.sponsor.active.name : null,
        crypto: { coins: p.crypto.coins, mined: p.crypto.mined || 0 },
        pos: c ? { x: c.pos[0], y: c.pos[1], z: c.pos[2] } : p.pos,
        liveInfo: L ? { game: GAME_BY_ID[L.gameId] ? GAME_BY_ID[L.gameId].name : L.gameId, viewers: L.viewers, title: L.title, sec: Math.floor(L.sec) } : null,
        stats: p.stats || {},
      };
    },

    createPlayer({ name, pass }, ctx) {
      const p = game.register(str(name, 16), String(pass || ''), null, true);
      game.save();
      A(ctx, 'criar-jogador', p.name);
      return p.id;
    },

    giveMoney({ id, amount }, ctx) {
      const p = P(id);
      const v = round2(num(amount, -1e12, 1e12));
      if (!v) fail('Digite um valor diferente de zero.');
      p.money = round2(p.money + v);
      game.tx(p, v, v > 0 ? 'Presente do administrador' : 'Ajuste do administrador');
      game.markMe(p);
      game.note(p, v > 0 ? `🎁 O administrador te deu ${money(v)}!` : `O administrador tirou ${money(-v)} da sua conta.`, v > 0 ? 'good' : 'bad');
      A(ctx, 'dinheiro', `${p.name}: ${v > 0 ? '+' : ''}${money(v)}`);
      return p.money;
    },

    setMoney({ id, value }, ctx) {
      const p = P(id);
      const v = round2(num(value, -1e12, 1e12));
      const diff = round2(v - p.money);
      p.money = v;
      if (diff) game.tx(p, diff, 'Saldo ajustado pelo administrador');
      game.markMe(p);
      A(ctx, 'definir-dinheiro', `${p.name}: ${money(v)}`);
      return v;
    },

    setChannel({ id, followers, subs, partner }, ctx) {
      const p = P(id);
      if (followers !== undefined && followers !== '' && followers !== null) p.ch.followers = Math.floor(num(followers, 0, 1e12));
      if (subs !== undefined && subs !== '' && subs !== null) p.ch.subs = Math.floor(num(subs, 0, 1e12));
      if (partner !== undefined && partner !== null) { p.ch.partner = !!partner; if (p.ch.partner) p.ch.aff = true; }
      game.markMe(p);
      game.lbJson = '';
      A(ctx, 'canal', `${p.name}: ${Math.floor(p.ch.followers)} seguidores, ${Math.floor(p.ch.subs)} inscritos${p.ch.partner ? ', parceiro' : ''}`);
      return true;
    },

    setNeeds({ id, hunger, thirst, energy, hygiene }, ctx) {
      const p = P(id);
      const N = p.needs;
      const vals = { hunger, thirst, energy, hygiene };
      for (const [k, v] of Object.entries(vals)) if (v !== undefined && v !== null && v !== '') N[k] = num(v, 0, 100);
      if (p.sleeping && p.sleeping.forced && N.energy >= 40) { p.sleeping = null; game.dirtyPlayers = true; }
      game.markMe(p);
      A(ctx, 'necessidades', p.name);
      return true;
    },

    fillNeeds({ id }, ctx) {
      const p = P(id);
      Object.assign(p.needs, { hunger: 100, thirst: 100, energy: 100, hygiene: 100 });
      if (p.sleeping) { p.sleeping = null; game.dirtyPlayers = true; }
      game.markMe(p);
      game.note(p, '✨ O administrador encheu sua fome, sede, energia e higiene!', 'good');
      A(ctx, 'encher-necessidades', p.name);
      return true;
    },

    setHouse({ id, tier, wall, floor, locked }, ctx) {
      const p = P(id);
      let moved = 0;
      if (tier !== undefined && tier !== null && tier !== '') moved = setTier(p, int(tier, 0, HOUSES.length - 1));
      if (wall !== undefined && wall !== null) { if (!WALL_COLORS.some(c => c.id === wall)) fail('Cor inválida.'); p.house.wall = wall; }
      if (floor !== undefined && floor !== null) { if (!FLOOR_STYLES.some(f => f.id === floor)) fail('Piso inválido.'); p.house.floor = floor; }
      if (locked !== undefined && locked !== null) {
        p.house.locked = !!locked;
        const sh = game.shardOf(p);
        if (p.house.locked && sh) { sh.plots[p.plot].door = false; sh.plots[p.plot].garage = false; }
      }
      game.markMe(p);
      game.markHouse(p);
      A(ctx, 'casa', `${p.name}: ${HOUSES[p.house.tier].name}`);
      return { moved };
    },

    setNet({ id, plan }, ctx) {
      const p = P(id);
      const n = int(plan, 0, NET_PLANS.length - 1);
      p.net = n;
      if (game.live.has(p.id)) game.live.get(p.id).dirtyQ = true;
      game.markMe(p);
      A(ctx, 'internet', `${p.name}: ${NET_PLANS[n].name}`);
      return true;
    },

    giveItem({ id, item, q }, ctx) {
      const p = P(id);
      const def = ITEMS[item];
      if (!def || def.id === 'case_client') fail('Item não encontrado.');
      const qty = int(q ?? 1, 1, def.stack ? 999 : 50);
      const door = giveItems(p, def, qty);
      game.note(p, `🎁 O administrador te deu: ${def.name}${qty > 1 ? ' x' + qty : ''}${door ? ' (o que não coube na mochila está na porta de casa)' : ''}`, 'good');
      A(ctx, 'dar-item', `${p.name}: ${def.name} x${qty}`);
      return { door };
    },

    removeInvItem({ id, uid }, ctx) {
      const p = P(id);
      const i = p.inv.findIndex(x => x.uid === uid);
      if (i < 0) fail('Item não está na mochila.');
      const [it] = p.inv.splice(i, 1);
      p.jobs.active = p.jobs.active.filter(j => j.caseUid !== it.uid);
      game.markMe(p);
      A(ctx, 'tirar-item', `${p.name}: ${ITEMS[it.id] ? ITEMS[it.id].name : it.id}`);
      return true;
    },

    clearInv({ id }, ctx) {
      const p = P(id);
      const n = p.inv.length;
      const uids = new Set(p.inv.map(x => x.uid));
      p.inv = [];
      p.jobs.active = p.jobs.active.filter(j => !j.caseUid || !uids.has(j.caseUid));
      game.markMe(p);
      A(ctx, 'esvaziar-mochila', `${p.name} (${n} itens)`);
      return n;
    },

    giveGame({ id, game: gid }, ctx) {
      const p = P(id);
      const ids = gid === '*' ? GAMES.map(g => g.id) : [gid];
      if (!ids.every(g => GAME_BY_ID[g])) fail('Jogo não encontrado.');
      let n = 0;
      for (const g of ids) if (!p.games.includes(g)) { p.games.push(g); n++; }
      game.markMe(p);
      if (n) game.note(p, gid === '*' ? '🎮 O administrador te deu TODOS os jogos!' : `🎮 O administrador te deu o jogo ${GAME_BY_ID[gid].name}!`, 'good');
      A(ctx, 'dar-jogo', `${p.name}: ${gid === '*' ? 'todos' : GAME_BY_ID[gid].name}`);
      return n;
    },

    removeGame({ id, game: gid }, ctx) {
      const p = P(id);
      if (!GAME_BY_ID[gid]) fail('Jogo não encontrado.');
      const L = game.live.get(p.id);
      if (L && L.gameId === gid) endLive(game, p, null);
      p.games = p.games.filter(g => g !== gid);
      p.discs = p.discs.filter(g => g !== gid);
      for (const it of p.placed) if (it.d && it.d.games) { delete it.d.games[gid]; if (it.d.installing && it.d.installing.g === gid) delete it.d.installing; }
      game.markMe(p);
      A(ctx, 'tirar-jogo', `${p.name}: ${GAME_BY_ID[gid].name}`);
      return true;
    },

    giveCar({ id, car, color }, ctx) {
      const p = P(id);
      const def = CARS.find(c => c.id === car);
      if (!def) fail('Veículo não encontrado.');
      const col = CAR_COLORS.includes(color) ? color : CAR_COLORS[0];
      const s = freeSpot(game, p);
      const o = { uid: 'c' + game.uid(), owner: p.id, id: def.id, color: col, x: s.x, z: s.z, r: s.r };
      D().cars.push(o);
      p.cars.push(o.uid);
      game.dirtyCars = true;
      game.markMe(p);
      game.note(p, `🎁 O administrador te deu um ${def.name}! Ele está na frente da sua casa.`, 'good');
      A(ctx, 'dar-veiculo', `${p.name}: ${def.name}`);
      return o.uid;
    },

    removeCar({ uid }, ctx) {
      const d = D();
      const car = d.cars.find(c => c.uid === uid);
      if (!car) fail('Veículo não encontrado.');
      ejectFromCar(car);
      d.cars.splice(d.cars.indexOf(car), 1);
      const o = d.players[car.owner];
      if (o) { o.cars = o.cars.filter(u => u !== car.uid); game.markMe(o); }
      game.dirtyCars = true;
      A(ctx, 'remover-veiculo', `${o ? o.name : '?'}: ${(CARS.find(k => k.id === car.id) || {}).name || car.id}`);
      return true;
    },

    towCar({ uid }, ctx) {
      const car = D().cars.find(c => c.uid === uid);
      if (!car) fail('Veículo não encontrado.');
      towCarObj(car);
      A(ctx, 'guinchar', uid);
      return true;
    },

    towAllCars(a, ctx) {
      let n = 0;
      for (const car of D().cars) if (towCarObj(car)) n++;
      A(ctx, 'guinchar-todos', `${n} veículos`);
      return n;
    },

    cars() {
      const d = D();
      return d.cars.map(c => {
        const o = d.players[c.owner];
        let driver = null;
        for (const k of game.online.values()) if (k.car === c.uid) driver = k.p.name;
        return { uid: c.uid, owner: c.owner, ownerName: o ? o.name : '?', id: c.id, name: (CARS.find(k => k.id === c.id) || {}).name || c.id, color: c.color, x: round2(c.x), z: round2(c.z), driver };
      });
    },

    setCoins({ id, value }, ctx) {
      const p = P(id);
      p.crypto.coins = num(value, 0, 1e9);
      game.markMe(p);
      A(ctx, 'streamcoin', `${p.name}: ${p.crypto.coins} STC`);
      return true;
    },

    clearBills({ id }, ctx) {
      const p = P(id);
      let n = 0;
      for (const b of p.bank.bills) if (!b.paid) { b.paid = true; n++; }
      p.bank.acc = { rent: 0, net: 0, power: 0 };
      updateCut(game, p);
      game.markMe(p);
      A(ctx, 'perdoar-contas', `${p.name} (${n})`);
      return n;
    },

    clearLoan({ id }, ctx) {
      const p = P(id);
      p.bank.loan = null;
      game.markMe(p);
      A(ctx, 'quitar-emprestimo', p.name);
      return true;
    },

    unlockAch({ id }, ctx) {
      const p = P(id);
      for (const a of ACHIEVEMENTS) if (p.ach[a.id] !== 2) p.ach[a.id] = 1;
      checkAchievements(game, p);
      game.markMe(p);
      A(ctx, 'liberar-conquistas', p.name);
      return true;
    },

    resetAch({ id }, ctx) {
      const p = P(id);
      p.ach = {};
      game.markMe(p);
      A(ctx, 'zerar-conquistas', p.name);
      return true;
    },

    teleport({ id, to, x, z }, ctx) {
      const p = P(id);
      if (!conn(p)) fail(`${p.name} não está online.`);
      let label;
      if (to === 'home') { goHome(p); label = 'casa'; }
      else if (typeof to === 'string' && to.startsWith('player:')) {
        const t = P(to.slice(7));
        const tc = conn(t);
        if (!tc) fail(`${t.name} não está online.`);
        if (t.id === p.id) fail('Escolha outro jogador.');
        if (tc.shard !== conn(p).shard) fail(`${p.name} e ${t.name} estão em servidores diferentes.`);
        sendTp(p, tc.pos[0] + 1.2, tc.pos[1] + 0.3, tc.pos[2], tc.ry);
        label = 'até ' + t.name;
      } else if (to === 'xy') {
        const X1 = num(x, BOUNDS.x0, BOUNDS.x1), Z1 = num(z, BOUNDS.z0, BOUNDS.z1);
        sendTp(p, X1, 0.6, Z1, 0);
        label = `${Math.round(X1)}, ${Math.round(Z1)}`;
      } else {
        const d = DESTS.find(k => k.id === to);
        if (!d) fail('Destino inválido.');
        sendTp(p, d.x, 0.6, d.z, d.ry);
        label = d.name;
      }
      game.note(p, '✨ Você foi teletransportado pelo administrador.', 'info');
      A(ctx, 'teletransporte', `${p.name} -> ${label}`);
      return true;
    },

    endLive({ id }, ctx) {
      const p = P(id);
      if (!game.live.has(p.id)) fail(`${p.name} não está ao vivo.`);
      endLive(game, p, null);
      game.note(p, '🛑 O administrador encerrou sua live.', 'warn');
      A(ctx, 'encerrar-live', p.name);
      return true;
    },

    wake({ id }, ctx) {
      const p = P(id);
      p.sleeping = null;
      game.dirtyPlayers = true;
      game.markMe(p);
      A(ctx, 'acordar', p.name);
      return true;
    },

    kick({ id, reason }, ctx) {
      const p = P(id);
      const r = str(reason, 150);
      if (!game.kick(p, `Você foi expulso pelo administrador${r ? ': ' + r : '.'}`)) fail(`${p.name} não está online.`);
      A(ctx, 'expulsar', `${p.name}${r ? ' (' + r + ')' : ''}`);
      return true;
    },

    ban({ id, reason, ip }, ctx) {
      const p = P(id);
      const r = str(reason, 150);
      p.banned = { reason: r, at: Date.now() };
      let ipBanned = null;
      if (ip) {
        const c = conn(p);
        const addr = c ? c.ip : p.lastIp;
        if (addr && !isLoopIp(addr) && !game.isIpBanned(addr)) { D().admin.bannedIps.push({ ip: addr, reason: r, at: Date.now(), name: p.name }); ipBanned = addr; }
      }
      game.kick(p, `🚫 Você foi banido deste servidor${r ? ': ' + r : '.'}`);
      game.save();
      A(ctx, 'banir', `${p.name}${ipBanned ? ' + IP ' + ipBanned : ''}${r ? ' (' + r + ')' : ''}`);
      return { ip: ipBanned };
    },

    unban({ id }, ctx) {
      const p = P(id);
      delete p.banned;
      if (p.lastIp) D().admin.bannedIps = D().admin.bannedIps.filter(b => b.ip !== p.lastIp);
      game.save();
      A(ctx, 'desbanir', p.name);
      return true;
    },

    banIp({ ip, reason }, ctx) {
      const addr = str(ip, 64);
      if (!addr) fail('Digite um IP.');
      if (isLoopIp(addr)) fail('Esse é o IP do próprio servidor: banir ele bloquearia você (e quem entra pelo túnel).');
      if (game.isIpBanned(addr)) fail('Esse IP já está bloqueado.');
      const r = str(reason, 150);
      D().admin.bannedIps.push({ ip: addr, reason: r, at: Date.now() });
      for (const c of [...game.online.values()]) if (c.ip === addr) game.kick(c.p, '🚫 Seu acesso a este servidor foi bloqueado.');
      game.save();
      A(ctx, 'banir-ip', addr);
      return true;
    },

    unbanIp({ ip }, ctx) {
      const before = D().admin.bannedIps.length;
      D().admin.bannedIps = D().admin.bannedIps.filter(b => b.ip !== ip);
      if (before === D().admin.bannedIps.length) fail('Esse IP não está bloqueado.');
      game.save();
      A(ctx, 'desbanir-ip', ip);
      return true;
    },

    bans() {
      return {
        players: Object.values(D().players).filter(p => p.banned).map(p => ({ id: p.id, name: p.name, reason: p.banned.reason, at: p.banned.at, ip: p.lastIp || null })),
        ips: D().admin.bannedIps,
      };
    },

    mute({ id, minutes }, ctx) {
      const p = P(id);
      const m = int(minutes, 1, 60 * 24 * 365);
      p.mutedUntil = Date.now() + m * 60000;
      game.markMe(p);
      game.note(p, `🔇 Você foi silenciado no chat por ${m >= 60 ? Math.round(m / 60) + 'h' : m + ' min'} pelo administrador.`, 'bad');
      A(ctx, 'silenciar', `${p.name} (${m} min)`);
      return p.mutedUntil;
    },

    unmute({ id }, ctx) {
      const p = P(id);
      delete p.mutedUntil;
      game.markMe(p);
      game.note(p, '🔊 Você pode falar no chat de novo.', 'good');
      A(ctx, 'tirar-silencio', p.name);
      return true;
    },

    rename({ id, name }, ctx) {
      const p = P(id);
      const n = str(name, 16);
      game.checkName(n, p.id);
      const old = p.name;
      p.name = n;
      game.markMe(p);
      game.markHouse(p);
      game.dirtyPlayers = true;
      game.lbJson = '';
      game.note(p, `✏️ O administrador mudou seu nome para ${n}.`, 'info');
      game.save();
      A(ctx, 'renomear', `${old} -> ${n}`);
      return true;
    },

    setPassword({ id, pass }, ctx) {
      const p = P(id);
      const { salt, hash } = game.hashPass(String(pass || ''));
      p.salt = salt;
      p.hash = hash;
      p.tokens = [];
      game.save();
      A(ctx, 'nova-senha', p.name);
      return true;
    },

    logoutAll({ id }, ctx) {
      const p = P(id);
      p.tokens = [];
      game.kick(p, 'Sua sessão foi encerrada pelo administrador. Entre de novo com seu nome e senha.');
      game.save();
      A(ctx, 'encerrar-sessoes', p.name);
      return true;
    },

    message({ id, text }) {
      const p = P(id);
      const t = str(text, 300);
      if (!t) fail('Escreva a mensagem.');
      if (!conn(p)) fail(`${p.name} não está online.`);
      game.sendTo(p, { t: 'announce', text: t, big: false, private: true });
      return true;
    },

    resetPlayer({ id }, ctx) {
      const p = P(id);
      backup('antes-de-resetar-' + p.name);
      resetPlayerObj(p);
      game.save();
      A(ctx, 'resetar-jogador', p.name);
      return true;
    },

    deletePlayer({ id }, ctx) {
      const p = P(id);
      backup('antes-de-excluir-' + p.name);
      deletePlayerObj(p);
      game.save();
      A(ctx, 'excluir-jogador', p.name);
      return true;
    },

    deleteAllPlayers({ confirm }, ctx) {
      if (confirm !== 'EXCLUIR TODOS') fail('Para confirmar, digite exatamente: EXCLUIR TODOS');
      const list = Object.values(D().players);
      const file = backup('antes-de-excluir-todos');
      for (const p of list) deletePlayerObj(p, 'O administrador excluiu todas as contas do servidor. Crie um personagem novo.');
      D().cars = [];
      game.dirtyCars = true;
      game.save();
      A(ctx, 'EXCLUIR-TODOS', `${list.length} contas (backup: ${file})`);
      return { n: list.length, backup: file };
    },

    resetAllPlayers({ confirm }, ctx) {
      if (confirm !== 'RESETAR TODOS') fail('Para confirmar, digite exatamente: RESETAR TODOS');
      const list = Object.values(D().players);
      const file = backup('antes-de-resetar-todos');
      for (const p of list) resetPlayerObj(p);
      game.save();
      A(ctx, 'RESETAR-TODOS', `${list.length} contas (backup: ${file})`);
      return { n: list.length, backup: file };
    },

    resetWorld({ confirm }, ctx) {
      if (confirm !== 'RESETAR MUNDO') fail('Para confirmar, digite exatamente: RESETAR MUNDO');
      const file = backup('antes-de-resetar-o-mundo');
      const list = Object.values(D().players);
      for (const p of list) deletePlayerObj(p, 'O administrador reiniciou a cidade do zero. Crie um personagem novo!');
      const f = game.fresh();
      const d = D();
      d.world = f.world;
      d.cars = [];
      game.day = Math.floor(d.world.minute / 1440);
      game.dirtyCars = true;
      game.save();
      A(ctx, 'RESETAR-MUNDO', `backup: ${file}`);
      return { backup: file };
    },

    clearHouse({ id }, ctx) {
      const p = P(id);
      if (game.live.has(p.id)) endLive(game, p, null);
      const uids = new Set(p.placed.map(x => x.uid));
      const n = p.placed.length;
      p.placed = [];
      p.seat = null;
      p.pcOn = null;
      p.crypto.pcMine = null;
      p.jobs.active = p.jobs.active.filter(j => !j.caseUid || !uids.has(j.caseUid));
      game.dirtyPlayers = true;
      game.markMe(p);
      game.markHouse(p);
      A(ctx, 'esvaziar-casa', `${p.name} (${n} móveis)`);
      return n;
    },

    restoreStarter({ id }, ctx) {
      const p = P(id);
      const tmp = game.newPlayer(p.id, p.name, '', '', p.look, p.plot);
      p.placed.push(...tmp.placed);
      game.markMe(p);
      game.markHouse(p);
      A(ctx, 'moveis-iniciais', p.name);
      return tmp.placed.length;
    },

    clearBoxes({ id }, ctx) {
      const p = P(id);
      const n = p.boxes.length + p.deliveries.length;
      p.boxes = [];
      p.deliveries = [];
      game.markMe(p);
      game.markHouse(p);
      A(ctx, 'limpar-encomendas', `${p.name} (${n})`);
      return n;
    },

    // ---------- ações para todos
    giveMoneyAll({ amount, onlineOnly }, ctx) {
      const v = round2(num(amount, -1e12, 1e12));
      if (!v) fail('Digite um valor diferente de zero.');
      let n = 0;
      for (const p of Object.values(D().players)) {
        if (onlineOnly && !conn(p)) continue;
        p.money = round2(p.money + v);
        game.tx(p, v, v > 0 ? 'Presente do administrador' : 'Ajuste do administrador');
        game.markMe(p);
        game.note(p, v > 0 ? `🎁 O administrador deu ${money(v)} para todo mundo!` : `O administrador tirou ${money(-v)} de todo mundo.`, v > 0 ? 'good' : 'bad');
        n++;
      }
      A(ctx, 'dinheiro-para-todos', `${money(v)} x ${n}`);
      return n;
    },

    giveItemAll({ item, q, onlineOnly }, ctx) {
      const def = ITEMS[item];
      if (!def || def.id === 'case_client') fail('Item não encontrado.');
      const qty = int(q ?? 1, 1, def.stack ? 999 : 20);
      let n = 0;
      for (const p of Object.values(D().players)) {
        if (onlineOnly && !conn(p)) continue;
        giveItems(p, def, qty);
        game.note(p, `🎁 Presente do administrador para todos: ${def.name}${qty > 1 ? ' x' + qty : ''}!`, 'good');
        n++;
      }
      A(ctx, 'item-para-todos', `${def.name} x${qty} para ${n}`);
      return n;
    },

    fillNeedsAll(a, ctx) {
      let n = 0;
      for (const c of game.online.values()) {
        Object.assign(c.p.needs, { hunger: 100, thirst: 100, energy: 100, hygiene: 100 });
        if (c.p.sleeping) c.p.sleeping = null;
        game.markMe(c.p);
        n++;
      }
      game.dirtyPlayers = true;
      A(ctx, 'encher-todos', `${n} jogadores`);
      return n;
    },

    kickAll({ reason }, ctx) {
      const r = str(reason, 150);
      const list = [...game.online.values()].map(c => c.p);
      for (const p of list) game.kick(p, `O administrador desconectou todos os jogadores${r ? ': ' + r : '.'}`);
      A(ctx, 'expulsar-todos', `${list.length}`);
      return list.length;
    },

    // ---------- servidores e casas
    plots() {
      const d = D();
      return { cap: SERVER_CAP, lots: PLOTS.length, servers: [...game.shards.values()].sort((a, b) => a.id - b.id).map(sh => ({
        id: sh.id, n: sh.members.size,
        plots: sh.plots.map((pl, i) => {
          const p = pl.owner ? d.players[pl.owner] : null;
          return {
            i, owner: p ? p.id : null, name: p ? p.name : null, live: p ? game.live.has(p.id) : false,
            tier: p ? p.house.tier : null, house: p ? HOUSES[p.house.tier].name : null, locked: p ? p.house.locked : false, door: pl.door, garage: !!pl.garage,
            placed: p ? p.placed.length : 0, boxes: p ? p.boxes.length : 0,
          };
        }),
      })) };
    },

    setDoor({ srv, plot, open }, ctx) {
      const sh = game.shards.get(Number(srv));
      if (!sh) fail('Esse servidor não existe mais.');
      const i = int(plot, 0, PLOTS.length - 1);
      const pl = sh.plots[i];
      pl.door = !!open;
      if (pl.owner) game.markHouse(D().players[pl.owner]);
      A(ctx, 'porta', `servidor ${sh.id}, lote ${i + 1}: ${open ? 'aberta' : 'fechada'}`);
      return true;
    },

    // ---------- lives
    lives() {
      const out = [];
      for (const [id, L] of game.live) {
        const p = D().players[id];
        out.push({
          id, name: p.name, game: GAME_BY_ID[L.gameId] ? GAME_BY_ID[L.gameId].name : L.gameId, title: L.title, viewers: L.viewers, peak: L.peak,
          hype: round2(L.hype), q: round2(L.q), sec: Math.floor(L.sec), watchers: L.watchers.size,
          gained: { f: L.gained.f, s: L.gained.s, d: round2(L.gained.d), ads: round2(L.gained.ads) },
          chat: L.chat.slice(-12).map(l => ({ u: l.u, m: l.m, k: l.k })),
        });
      }
      return out.sort((a, b) => b.viewers - a.viewers);
    },

    liveBoost({ id, viewers, hype }, ctx) {
      const p = P(id);
      const L = game.live.get(p.id);
      if (!L) fail(`${p.name} não está ao vivo.`);
      const v = int(viewers ?? 0, 0, 1000000);
      const h = num(hype ?? 0, -2, 2);
      L.raid += v;
      L.hype = Math.max(0, Math.min(2, L.hype + h));
      if (v) adminLiveLine(L, `🚀 Chegaram ${v} espectadores mandados pelo administrador!`);
      A(ctx, 'impulsionar-live', `${p.name}: +${v} espectadores`);
      return true;
    },

    liveSay({ id, text }, ctx) {
      const p = P(id);
      const L = game.live.get(p.id);
      if (!L) fail(`${p.name} não está ao vivo.`);
      const t = str(text, 140);
      if (!t) fail('Escreva a mensagem.');
      adminLiveLine(L, t);
      A(ctx, 'mensagem-na-live', `${p.name}: ${t}`);
      return true;
    },

    endAllLives(a, ctx) {
      const ids = [...game.live.keys()];
      for (const id of ids) { const p = D().players[id]; endLive(game, p, null); game.note(p, '🛑 O administrador encerrou todas as lives.', 'warn'); }
      A(ctx, 'encerrar-todas-lives', `${ids.length}`);
      return ids.length;
    },

    // ---------- mundo
    setTime({ hour, minute }, ctx) {
      const w = D().world;
      const day = Math.floor(w.minute / 1440);
      const h = int(hour, 0, 23), mi = int(minute ?? 0, 0, 59);
      w.minute = day * 1440 + h * 60 + mi;
      A(ctx, 'horario', `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`);
      return w.minute;
    },

    setDay({ day }, ctx) {
      const w = D().world;
      const d = int(day, 1, 100000);
      w.minute = (d - 1) * 1440 + (w.minute % 1440);
      game.day = d - 1;
      A(ctx, 'dia', String(d));
      return w.minute;
    },

    skipDay(a, ctx) {
      const w = D().world;
      w.minute = (Math.floor(w.minute / 1440) + 1) * 1440 + 7 * 60;
      A(ctx, 'pular-dia', `dia ${Math.floor(w.minute / 1440) + 1}`);
      return w.minute;
    },

    freeze({ on }, ctx) {
      D().admin.frozen = !!on;
      game.broadcast({ t: 'note', text: on ? '⏸️ O administrador congelou o tempo da cidade.' : '▶️ O tempo da cidade voltou a passar.', kind: 'info' });
      game.save();
      A(ctx, 'congelar-tempo', on ? 'sim' : 'não');
      return !!on;
    },

    setDayLength({ minutes }, ctx) {
      const m = num(minutes, 1, 1440);
      game.setDayMinutes(m);
      saveConfig();
      A(ctx, 'duracao-do-dia', `${m} min`);
      return m;
    },

    setTrends({ hot, cold }, ctx) {
      const clean = l => [...new Set((Array.isArray(l) ? l : []).filter(id => GAME_BY_ID[id]))].slice(0, 6);
      const h = clean(hot), c = clean(cold).filter(id => !h.includes(id));
      D().world.trends = { hot: h, cold: c };
      game.broadcast({ t: 'trends', trends: D().world.trends });
      A(ctx, 'tendencias', `alta: ${h.join(', ') || '-'} | baixa: ${c.join(', ') || '-'}`);
      return D().world.trends;
    },

    randomTrends(a, ctx) {
      const t = game.rollTrends();
      A(ctx, 'sortear-tendencias', '');
      return t;
    },

    setCrypto({ price }, ctx) {
      const c = D().world.crypto;
      const v = num(price, 5, 5000);
      c.price = v;
      c.anchor = Math.min(600, Math.max(50, v));
      c.ev = null;
      c.hist.push(round2(v));
      if (c.hist.length > 144) c.hist.shift();
      game.broadcast({ t: 'crypto', price: c.price, hist: c.hist });
      A(ctx, 'preco-streamcoin', money(v));
      return v;
    },

    cryptoEvent({ dir }, ctx) {
      const c = D().world.crypto;
      const up = dir !== 'down';
      c.ev = { drift: (up ? 1 : -1) * 0.012, left: 75 };
      game.broadcast({ t: 'note', text: up ? '🚀 A StreamCoin está disparando! Corra para a CriptoBolsa!' : '📉 A StreamCoin está despencando! Pânico no mercado!', kind: up ? 'good' : 'bad' });
      A(ctx, 'evento-streamcoin', up ? 'alta' : 'queda');
      return true;
    },

    cryptoReset(a, ctx) {
      D().world.crypto = cryptoInit();
      const c = D().world.crypto;
      game.broadcast({ t: 'crypto', price: c.price, hist: c.hist });
      A(ctx, 'resetar-streamcoin', '');
      return true;
    },

    // ---------- economia
    catalog() { return catalogView(); },

    setPrices({ kind, changes }, ctx) {
      if (!changes || typeof changes !== 'object') fail('Nada para salvar.');
      let n = 0;
      if (kind === 'rules') {
        editOverrides(o => {
          o.rules ||= {};
          for (const [r, v] of Object.entries(changes)) {
            if (!(r in RULE_BOUNDS)) continue;
            if (v === null || v === '') delete o.rules[r]; else o.rules[r] = Number(v);
            n++;
          }
        });
      } else {
        const K = KINDS[kind];
        if (!K) fail('Tabela inválida.');
        editOverrides(o => {
          o[kind] ||= {};
          for (const [key, fields] of Object.entries(changes)) {
            if (!fields || typeof fields !== 'object') continue;
            const e = o[kind][key] ||= {};
            for (const [f, v] of Object.entries(fields)) {
              if (!K.fields.includes(f)) continue;
              if (v === null || v === '') delete e[f]; else e[f] = f === 'off' ? !!v : Number(v);
              n++;
            }
          }
        });
      }
      A(ctx, 'precos', `${KIND_NAME[kind] || kind}: ${n} alteração(ões)`);
      return catalogView();
    },

    scalePrices({ kind, percent, cat }, ctx) {
      const K = KINDS[kind];
      const fields = SCALE_FIELDS[kind];
      if (!K || !fields) fail('Tabela inválida.');
      const pct = num(percent, -95, 1000);
      if (!pct) fail('Digite uma porcentagem diferente de zero.');
      let n = 0;
      editOverrides(o => {
        o[kind] ||= {};
        for (const obj of K.list) {
          if (kind === 'item' && cat && obj.cat !== cat) continue;
          const key = K.key(obj);
          const e = o[kind][key] ||= {};
          for (const f of fields) {
            const v = obj[f] * (1 + pct / 100);
            e[f] = v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
          }
          n++;
        }
      });
      A(ctx, 'reajuste', `${KIND_NAME[kind]}${cat ? ' (' + (CATEGORIES[cat] ? CATEGORIES[cat].name : cat) + ')' : ''}: ${pct > 0 ? '+' : ''}${pct}% em ${n}`);
      return catalogView();
    },

    resetPrices({ kind }, ctx) {
      editOverrides(o => { if (!kind || kind === 'all') { for (const k of Object.keys(o)) delete o[k]; } else delete o[kind]; });
      A(ctx, 'restaurar-precos', !kind || kind === 'all' ? 'tudo' : KIND_NAME[kind] || kind);
      return catalogView();
    },

    // ---------- chat e moderação
    announce({ text, big }, ctx) {
      const t = str(text, 300);
      if (!t) fail('Escreva o aviso.');
      announceAll(t, !!big);
      A(ctx, 'aviso', t);
      return true;
    },

    // srv: fala só no chat de um servidor; sem srv, fala em todos
    sayChat({ text, srv }, ctx) {
      const t = str(text, 200);
      if (!t) fail('Escreva a mensagem.');
      const msg = { t: 'chat', name: '🛡️ ADMIN', color: '#ff5252', text: t, admin: true };
      if (srv) {
        const sh = game.shards.get(Number(srv));
        if (!sh) fail('Esse servidor não existe mais.');
        game.broadcastShard(sh, msg);
        game.logChat(null, t, null, sh.id);
      } else {
        game.broadcast(msg);
        game.logChat(null, t);
      }
      A(ctx, 'chat', t);
      return true;
    },

    chatLog() { return game.chatLog.slice(-300); },

    clearChat({ log }, ctx) {
      game.broadcast({ t: 'chatClear' });
      if (log) game.chatLog = [];
      A(ctx, 'limpar-chat', log ? 'telas + histórico' : 'telas');
      return true;
    },

    badWords() { return D().admin.badWords; },

    setBadWords({ words }, ctx) {
      const list = (Array.isArray(words) ? words : String(words || '').split(/[\n,;]+/))
        .map(w => String(w).trim().toLowerCase()).filter(w => w.length >= 2 && w.length <= 40);
      D().admin.badWords = [...new Set(list)].slice(0, 500);
      game.save();
      A(ctx, 'palavras-bloqueadas', `${D().admin.badWords.length} palavras`);
      return D().admin.badWords;
    },

    // ---------- servidor
    getConfig() {
      return {
        nomeDoServidor: cfg.nomeDoServidor, senhaDoServidor: cfg.senhaDoServidor || '', minutosReaisPorDiaNoJogo: cfg.minutosReaisPorDiaNoJogo,
        dinheiroInicial: cfg.dinheiroInicial, porta: cfg.porta, adminSomenteLocal: !!cfg.adminSomenteLocal,
      };
    },

    setConfig(a, ctx) {
      const changed = [];
      let needRestart = false;
      if (a.nomeDoServidor !== undefined) {
        const n = str(a.nomeDoServidor, 40);
        if (!n) fail('Dê um nome ao servidor.');
        if (n !== cfg.nomeDoServidor) { cfg.nomeDoServidor = n; changed.push('nome'); }
      }
      if (a.senhaDoServidor !== undefined) {
        const s = String(a.senhaDoServidor || '').slice(0, 64);
        if (s !== (cfg.senhaDoServidor || '')) { cfg.senhaDoServidor = s; changed.push('senha do servidor'); }
      }
      if (a.minutosReaisPorDiaNoJogo !== undefined) {
        const m = num(a.minutosReaisPorDiaNoJogo, 1, 1440);
        if (m !== cfg.minutosReaisPorDiaNoJogo) { game.setDayMinutes(m); changed.push('duração do dia'); }
      }
      if (a.dinheiroInicial !== undefined) {
        const v = round2(num(a.dinheiroInicial, 0, 1e9));
        if (v !== cfg.dinheiroInicial) { cfg.dinheiroInicial = v; changed.push('dinheiro inicial'); }
      }
      if (a.porta !== undefined) {
        const pt = int(a.porta, 1, 65535);
        if (pt !== cfg.porta) { cfg.porta = pt; changed.push('porta'); needRestart = true; }
      }
      if (a.adminSomenteLocal !== undefined && !!a.adminSomenteLocal !== !!cfg.adminSomenteLocal) {
        cfg.adminSomenteLocal = !!a.adminSomenteLocal;
        changed.push('painel só no PC do servidor');
      }
      if (changed.length) { saveConfig(); A(ctx, 'configuracoes', changed.join(', ')); }
      return { changed, needRestart };
    },

    setAdminPassword({ pass }, ctx) {
      const s = String(pass || '');
      if (s.length < 6) fail('A senha do painel precisa ter pelo menos 6 caracteres.');
      cfg.senhaAdmin = s;
      saveConfig();
      for (const t of [...sessions.keys()]) if (t !== ctx.token) sessions.delete(t);
      A(ctx, 'senha-do-painel', 'alterada');
      return true;
    },

    maintenance({ on, msg, kick }, ctx) {
      const m = str(msg, 200);
      D().admin.maintenance = on ? { msg: m, at: Date.now() } : null;
      let kicked = 0;
      if (on && kick) for (const c of [...game.online.values()]) { game.kick(c.p, `🛠️ O servidor entrou em manutenção${m ? ': ' + m : '. Volte daqui a pouco!'}`); kicked++; }
      game.save();
      A(ctx, 'manutencao', on ? `ligada${kicked ? `, ${kicked} desconectados` : ''}` : 'desligada');
      return { kicked };
    },

    closedReg({ on }, ctx) {
      D().admin.closedReg = !!on;
      game.save();
      A(ctx, 'cadastro', on ? 'fechado' : 'aberto');
      return !!on;
    },

    tourney() { return tiroAdmin.view(game); },
    tourneyCreate(a, ctx) {
      const r = tiroAdmin.create(game, a);
      A(ctx, 'campeonato', `marcado: ${a.name}, ${a.teamSize} × ${a.teamSize}, ${new Date(Number(a.at)).toLocaleString('pt-BR')}`);
      return r;
    },
    tourneyStart(a, ctx) { const r = tiroAdmin.start(game); A(ctx, 'campeonato', 'começou agora'); return r; },
    tourneyCancel(a, ctx) { const r = tiroAdmin.cancel(game); A(ctx, 'campeonato', 'cancelado'); return r; },
    tiroEndMatches(a, ctx) { const n = tiroAdmin.endMatches(game); A(ctx, 'tiro-certo', `${n} partidas encerradas`); return n; },

    saveNow(a, ctx) {
      game.save();
      A(ctx, 'salvar', '');
      return game.store.lastSave;
    },

    backups() { return game.store.listBackups(); },

    backupNow({ label }, ctx) {
      game.save();
      const f = backup(str(label, 40) || 'manual');
      A(ctx, 'backup', f);
      return f;
    },

    restoreBackup({ file }, ctx) {
      let data;
      try { data = game.store.readBackup(file); } catch (e) { fail('Não consegui ler esse backup: ' + e.message); }
      validateWorld(data);
      game.save();
      const safety = backup('antes-de-restaurar');
      replaceWorld(data, 'O administrador restaurou uma cópia de segurança do mundo. Recarregue a página para entrar de novo.');
      A(ctx, 'RESTAURAR-BACKUP', `${file} (cópia do estado anterior: ${safety})`);
      return { safety };
    },

    deleteBackup({ file }, ctx) {
      if (!game.store.deleteBackup(file)) fail('Backup não encontrado.');
      A(ctx, 'apagar-backup', file);
      return true;
    },

    downloadBackup({ file }) {
      try { return game.store.readBackup(file); } catch (e) { fail('Não consegui ler esse backup: ' + e.message); }
    },

    exportSave(a, ctx) {
      game.save();
      A(ctx, 'baixar-mundo', '');
      return game.data;
    },

    importSave({ data }, ctx) {
      validateWorld(data);
      game.save();
      const safety = backup('antes-de-importar');
      replaceWorld(data, 'O administrador carregou outro mundo. Recarregue a página para entrar de novo.');
      A(ctx, 'IMPORTAR-MUNDO', `${Object.keys(data.players).length} contas (cópia do estado anterior: ${safety})`);
      return { safety, players: Object.keys(data.players).length };
    },

    restart({ secs }, ctx) {
      const s = int(secs ?? 0, 0, 3600);
      const r = schedule('restart', s);
      A(ctx, 'REINICIAR', s ? `em ${fmtSecs(s)}` : 'agora');
      return r;
    },

    shutdown({ secs }, ctx) {
      const s = int(secs ?? 0, 0, 3600);
      const r = schedule('stop', s);
      A(ctx, 'DESLIGAR', s ? `em ${fmtSecs(s)}` : 'agora');
      return r;
    },

    cancelPending(a, ctx) {
      if (!cancelPending(false)) fail('Não há reinício nem desligamento agendado.');
      A(ctx, 'cancelar-agendamento', '');
      return true;
    },

    // ---------- registros
    logs({ after }) {
      const a = Number(after) || 0;
      return logs.filter(l => l.id > a).slice(-500);
    },

    audit() { return D().admin.audit.slice(0, 300); },

    clearAudit(a, ctx) {
      D().admin.audit = [];
      A(ctx, 'limpar-auditoria', '');
      return true;
    },
  };

  // ---------------------------------------------------------------- HTTP
  async function handle(req, res, pathname) {
    const ip = realIp(req);
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(obj));
    };
    if (req.method !== 'POST') return send(405, { ok: false, e: 'Use POST.' });
    if (cfg.adminSomenteLocal && !isLocalReq(req)) return send(403, { ok: false, e: 'O painel do administrador está liberado só no computador do servidor (opção "adminSomenteLocal" no config.json).' });
    let body;
    try { body = await readJson(req, pathname === '/api/admin/run' ? 96 * 1024 * 1024 : 16 * 1024); } catch (e) { return send(413, { ok: false, e: e.message }); }

    if (pathname === '/api/admin/login') {
      const now = Date.now();
      const local = isLocalReq(req);
      if (!local && globalLockUntil > now) return send(429, { ok: false, e: `Muitas tentativas erradas de vários lugares. O painel está travado por ${Math.ceil((globalLockUntil - now) / 60000)} minuto(s) (no computador do servidor ele continua funcionando).` });
      const f = fails.get(ip);
      if (f && f.until > now) return send(429, { ok: false, e: `Muitas tentativas erradas. Espere ${Math.ceil((f.until - now) / 60000)} minuto(s).` });
      if (!checkPass(body.senha || '')) {
        const n = (f && f.until && f.until <= now ? 0 : (f ? f.n : 0)) + 1;
        fails.set(ip, { n, until: n >= 5 ? now + 5 * 60000 : 0 });
        if (fails.size > 5000) fails.clear();
        globalFails = globalFails.filter(t => now - t < 10 * 60000);
        globalFails.push(now);
        if (globalFails.length >= 30) {
          globalLockUntil = now + 10 * 60000;
          globalFails = [];
          console.warn('[admin] Muitas senhas erradas no painel: login travado por 10 minutos (menos no computador do servidor).');
        }
        game.audit(ip, 'login-errado', '');
        console.warn(`[admin] Senha errada no painel (IP ${ip})`);
        await sleep(700);
        return send(401, { ok: false, e: n >= 5 ? 'Senha incorreta. Painel bloqueado para este IP por 5 minutos.' : 'Senha incorreta.' });
      }
      fails.delete(ip);
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, { ip, at: now, last: now });
      for (const [t, s] of sessions) if (now - s.last > SESSION_MS) sessions.delete(t);
      game.audit(ip, 'login', 'Entrou no painel');
      console.log(`[admin] Painel aberto (IP ${ip})`);
      return send(200, { ok: true, token, name: cfg.nomeDoServidor });
    }

    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const sess = sessions.get(token);
    if (!sess || Date.now() - sess.last > SESSION_MS) {
      if (token) sessions.delete(token);
      return send(401, { ok: false, e: 'A sessão do painel expirou. Entre de novo.', relogin: true });
    }
    sess.last = Date.now();

    if (pathname === '/api/admin/logout') { sessions.delete(token); return send(200, { ok: true }); }
    if (pathname !== '/api/admin/run') return send(404, { ok: false, e: 'Rota desconhecida.' });

    const fn = Object.prototype.hasOwnProperty.call(X, body.fn) ? X[body.fn] : null;
    if (!fn) return send(400, { ok: false, e: 'Ação desconhecida.' });
    try {
      const r = await fn(body.a && typeof body.a === 'object' ? body.a : {}, { ip, token });
      game.flush();
      return send(200, { ok: true, r: r === undefined ? null : r });
    } catch (e) {
      if (e instanceof GameError) return send(200, { ok: false, e: e.message });
      console.error(`[admin ${body.fn}]`, e);
      return send(500, { ok: false, e: 'Erro interno: ' + e.message });
    }
  }

  return { handle, actions: X };
}
