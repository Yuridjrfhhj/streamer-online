// Casa, móveis, necessidades do personagem (fome, sede, energia, higiene).
import { ITEMS, isFood } from '../../shared/items.js';
import { RULES, HOUSES, WALL_COLORS, FLOOR_STYLES } from '../../shared/data.js';
import { PLOT_W, PLOT_D, houseLayout } from '../../shared/houses.js';
import { pcStats, setupFor, setupMissing, money } from '../../shared/logic.js';
import { fail, num, normAngle } from '../util.js';
import { endLive } from './stream.js';

const clamp100 = v => Math.max(0, Math.min(100, v));

export function applyUse(p, use) {
  for (const k of Object.keys(use)) if (k in p.needs) p.needs[k] = clamp100(p.needs[k] + use[k]);
}

function wake(g, p, text) {
  p.sleeping = null;
  g.dirtyPlayers = true;
  g.markMe(p);
  if (text) g.note(p, text, 'good');
}

export function tickNeeds(g, p, c, gm, real) {
  const N = p.needs, R = RULES.needsPerMinute;
  gm *= RULES.needsMult;
  if (p.sleeping) {
    N.energy = clamp100(N.energy + RULES.sleepPerSecond * p.sleeping.mult * real);
    N.hunger = clamp100(N.hunger - R.hunger * gm * 0.4);
    N.thirst = clamp100(N.thirst - R.thirst * gm * 0.4);
    N.hygiene = clamp100(N.hygiene - R.hygiene * gm * 0.3);
    if (N.energy >= 100) wake(g, p, '😴 Você acordou descansado!');
    else if (p.sleeping.forced && N.energy >= 40) wake(g, p, 'Você acordou meio zonzo... vá dormir numa cama!');
    return;
  }
  const live = g.live.has(p.id);
  const work = live ? 1.25 : 1;
  N.hunger = clamp100(N.hunger - R.hunger * gm * work);
  N.thirst = clamp100(N.thirst - R.thirst * gm * work);
  N.hygiene = clamp100(N.hygiene - R.hygiene * gm);
  let e = R.energy * gm;
  if (live) e *= 1.3 * (p.seatComfort || 1.1);
  if (c.mode === 2) e *= 1.6;
  N.energy = clamp100(N.energy - e);

  if (N.energy <= 0) {
    if (live) endLive(g, p, null);
    p.seat = null;
    p.sleeping = { mult: 0.7, forced: true };
    p.stats.faint = (p.stats.faint || 0) + 1;
    g.dirtyPlayers = true;
    g.markMe(p);
    g.note(p, '💤 Você desmaiou de cansaço!', 'bad');
  } else if (N.hunger <= 0 || N.thirst <= 0) {
    if (live) endLive(g, p, null);
    const fee = Math.min(Math.max(0, p.money), RULES.hospitalFee);
    if (fee > 0) { p.money -= fee; g.tx(p, -fee, 'Hospital'); }
    N.hunger = Math.max(N.hunger, 45);
    N.thirst = Math.max(N.thirst, 45);
    N.energy = Math.max(N.energy, 30);
    p.seat = null;
    g.homeTeleport(p, c);
    g.markMe(p);
    g.note(p, `🚑 Você desmaiou de ${N.hunger <= 45 ? 'fome' : 'sede'} e foi levado ao hospital. Conta: ${money(fee)}`, 'bad');
  }
}

function readPos(a) {
  return {
    x: num(a.x, 0.05, PLOT_W - 0.05),
    y: num(a.y, -0.5, 4),
    z: num(a.z, 0.05, PLOT_D - 0.05),
    r: normAngle(a.r),
  };
}

// inclinação de itens de parede (giro no plano da parede); prateleiras ficam sempre retas
function readTilt(def, a) {
  if (!def || !def.pl || def.pl.on !== 'wall' || def.pl.surf) return 0;
  const t = normAngle(a.tilt);
  return t < 1e-6 || t > Math.PI * 2 - 1e-6 ? 0 : t;
}

export function descendants(placed, uid) {
  const out = [];
  const queue = [uid];
  while (queue.length) {
    const u = queue.shift();
    for (const it of placed) if (it.on === u && !out.includes(it)) { out.push(it); queue.push(it.uid); }
  }
  return out;
}

function isLivePc(g, p, uid) {
  const L = g.live.get(p.id);
  return !!(L && L.pcUid === uid);
}

// dono de um lote do servidor em que a pessoa está
function plotOwner(g, p, plot) {
  const sh = g.shardOf(p);
  const pl = sh && sh.plots[plot];
  if (!pl || !pl.owner) fail('Essa casa não tem dono.');
  return g.data.players[pl.owner];
}

function ownPlaced(g, p, uid, msg = 'Móvel não encontrado.') {
  const it = g.findPlaced(p, uid);
  if (!it) fail(msg);
  return it;
}

function hasPlaced(p, id) { return p.placed.some(x => x.id === id); }

const COOLDOWNS = new WeakMap();
const cooldown = (p, key, ms) => {
  let cd = COOLDOWNS.get(p);
  if (!cd) COOLDOWNS.set(p, cd = {});
  const now = Date.now();
  if (cd[key] && now - cd[key] < ms) fail('Calma, espere um pouquinho.');
  cd[key] = now;
};

export const homeRpcs = {
  // Comer/beber (da mochila ou direto da geladeira)
  use(p, a) {
    let def;
    if (a.cont) {
      const cont = ownPlaced(this, p, a.cont);
      const items = (cont.d && cont.d.items) || [];
      const i = items.findIndex(x => x.uid === a.uid);
      if (i < 0) fail('Item não encontrado.');
      def = ITEMS[items[i].id];
      if (!def.use) fail(def.cook ? 'Precisa esquentar no micro-ondas primeiro.' : 'Isso não dá para consumir.');
      if ((items[i].q || 1) > 1) items[i].q--; else items.splice(i, 1);
    } else {
      const it = this.findBag(p, a.uid);
      if (!it) fail('Item não está na mochila.');
      def = ITEMS[it.id];
      if (!def.use) fail(def.cook ? 'Precisa esquentar no micro-ondas primeiro.' : 'Isso não dá para consumir.');
      this.takeBag(p, a.uid, 1);
    }
    applyUse(p, def.use);
    this.markMe(p);
    return { name: def.name, use: def.use };
  },

  place(p, a) {
    const it = this.findBag(p, a.uid);
    if (!it) fail('Item não está na mochila.');
    const def = ITEMS[it.id];
    if (!def.pl) fail('Esse item não pode ser colocado.');
    const pos = readPos(a);
    let on = null;
    if (a.on) {
      const par = this.findPlaced(p, a.on);
      if (par && (ITEMS[par.id].pl.surf || a.on)) on = par.uid;
    }
    this.takeBag(p, a.uid);
    const o = { uid: it.uid, id: it.id, x: pos.x, y: pos.y, z: pos.z, r: pos.r, on, wall: def.pl.on === 'wall' };
    const tilt = readTilt(def, a);
    if (tilt) o.tilt = tilt;
    if (it.d) o.d = it.d;
    p.placed.push(o);
    this.markMe(p);
    this.markHouse(p);
    return true;
  },

  move(p, a) {
    const it = ownPlaced(this, p, a.uid);
    if (isLivePc(this, p, it.uid)) fail('Encerre a live antes de mexer no PC.');
    const pos = readPos(a);
    const kids = descendants(p.placed, it.uid);
    const dr = pos.r - it.r;
    const c = Math.cos(dr), s = Math.sin(dr);
    for (const k of kids) {
      const rx = k.x - it.x, rz = k.z - it.z;
      k.x = pos.x + rx * c + rz * s;
      k.z = pos.z - rx * s + rz * c;
      k.y += pos.y - it.y;
      k.r = normAngle(k.r + dr);
    }
    Object.assign(it, pos);
    const tilt = readTilt(ITEMS[it.id], a);
    if (tilt) it.tilt = tilt; else delete it.tilt;
    let on = null;
    if (a.on && a.on !== it.uid && !kids.some(k => k.uid === a.on) && this.findPlaced(p, a.on)) on = a.on;
    it.on = on;
    this.markMe(p);
    this.markHouse(p);
    return true;
  },

  pickupPlaced(p, a) {
    const it = ownPlaced(this, p, a.uid);
    if (isLivePc(this, p, it.uid)) fail('Encerre a live antes de guardar o PC.');
    const group = [it, ...descendants(p.placed, it.uid)];
    this.needBag(p, group.length);
    for (const g2 of group) {
      p.placed.splice(p.placed.indexOf(g2), 1);
      const b = { uid: g2.uid, id: g2.id };
      if (g2.d) b.d = g2.d;
      p.inv.push(b);
      if (p.crypto.pcMine === g2.uid) p.crypto.pcMine = null;
      if (p.seat === g2.uid) p.seat = null;
      if (p.pcOn === g2.uid) p.pcOn = null;
    }
    this.markMe(p);
    this.markHouse(p);
    return group.length;
  },

  discard(p, a) {
    const it = this.findBag(p, a.uid);
    if (!it) fail('Item não está na mochila.');
    if (p.jobs.active.some(j => j.caseUid === it.uid)) fail('Esse PC é de um cliente! Entregue ou cancele o serviço.');
    p.inv.splice(p.inv.indexOf(it), 1);
    this.markMe(p);
    return true;
  },

  toggle(p, a) {
    const it = ownPlaced(this, p, a.uid);
    if (!it.d || !('on' in it.d)) fail('Isso não liga nem desliga.');
    it.d.on = !it.d.on;
    this.markMe(p);
    this.markHouse(p);
    return it.d.on;
  },

  store(p, a) {
    const cont = ownPlaced(this, p, a.cont);
    const cdef = ITEMS[cont.id];
    if (!cdef.slots) fail('Isso não guarda itens.');
    const it = this.findBag(p, a.uid);
    if (!it) fail('Item não está na mochila.');
    const def = ITEMS[it.id];
    if (cdef.accept === 'food' && !isFood(def)) fail('Na geladeira só cabe comida e bebida.');
    if (def.slots) fail('Não dá para guardar um armário dentro de outro.');
    if (p.jobs.active.some(j => j.caseUid === it.uid)) fail('Esse PC é de um cliente.');
    cont.d.items ||= [];
    const items = cont.d.items;
    const ex = def.stack ? items.find(x => x.id === it.id) : null;
    if (!ex && items.length >= cdef.slots) fail(`Está cheio (${cdef.slots} espaços).`);
    const taken = this.takeBag(p, a.uid, it.q || 1);
    if (ex) ex.q = (ex.q || 1) + (taken.q || 1); else items.push(taken);
    this.markMe(p);
    return true;
  },

  take(p, a) {
    const cont = ownPlaced(this, p, a.cont);
    const items = (cont.d && cont.d.items) || [];
    const i = items.findIndex(x => x.uid === a.uid);
    if (i < 0) fail('Item não encontrado.');
    const it = items[i];
    const def = ITEMS[it.id];
    const ex = def.stack ? p.inv.find(x => x.id === it.id) : null;
    if (!ex) this.needBag(p, 1);
    items.splice(i, 1);
    this.addToBag(p, it);
    this.markMe(p);
    return true;
  },

  cook(p, a) {
    if (!hasPlaced(p, 'microwave')) fail('Você precisa de um micro-ondas em casa.');
    const it = this.findBag(p, a.uid);
    if (!it) fail('Item não está na mochila.');
    const def = ITEMS[it.id];
    if (!def.cook) fail('Isso não vai ao micro-ondas.');
    const hasStack = p.inv.some(x => x.id === def.cook);
    if (!hasStack && (it.q || 1) > 1) this.needBag(p, 1);
    this.takeBag(p, a.uid, 1);
    this.addToBag(p, this.newItem(def.cook));
    this.markMe(p);
    return ITEMS[def.cook].name;
  },

  coffee(p) {
    if (!hasPlaced(p, 'coffee_maker')) fail('Você precisa de uma cafeteira.');
    const pow = p.inv.find(x => x.id === 'coffee_powder');
    if (!pow) fail('Sem café em pó na mochila. Compre no supermercado.');
    this.takeBag(p, pow.uid, 1);
    applyUse(p, { energy: 20, thirst: 5 });
    this.markMe(p);
    return true;
  },

  fixture(p, a) {
    switch (a.type) {
      case 'shower': cooldown(p, 'shower', 4000); p.needs.hygiene = 100; break;
      case 'sink': cooldown(p, 'sink', 1500); applyUse(p, { hygiene: 10 }); break;
      case 'counter': cooldown(p, 'tap', 1500); applyUse(p, { thirst: 15 }); break;
      case 'toilet': cooldown(p, 'toilet', 4000); applyUse(p, { hygiene: 2 }); break;
      default: fail('Nada para fazer aqui.');
    }
    this.markMe(p);
    return true;
  },

  sleep(p, a) {
    if (this.live.has(p.id)) fail('Encerre a live antes de dormir.');
    const owner = plotOwner(this, p, a.plot);
    const bed = owner.placed.find(x => x.uid === a.uid);
    if (!bed) fail('Cama não encontrada.');
    const def = ITEMS[bed.id];
    if (def.cat !== 'bed' && def.cat !== 'sofa') fail('Isso não é uma cama.');
    if (p.needs.energy >= 98) fail('Você não está com sono.');
    p.sleeping = { mult: def.cat === 'bed' ? def.sleep : 0.55, plot: a.plot, uid: bed.uid };
    p.seat = null;
    this.dirtyPlayers = true;
    this.markMe(p);
    return true;
  },

  wake(p) {
    if (p.sleeping && p.sleeping.forced) fail('Você está desmaiado... espere recuperar um pouco.');
    p.sleeping = null;
    this.dirtyPlayers = true;
    this.markMe(p);
    return true;
  },

  seat(p, a) {
    const owner = plotOwner(this, p, a.plot);
    const it = owner.placed.find(x => x.uid === a.uid);
    if (!it) fail('Não encontrado.');
    const def = ITEMS[it.id];
    if (def.cat === 'case') {
      if (owner.id !== p.id) fail('Esse computador não é seu.');
      if (p.bank.cut) fail('Energia e internet cortadas! Pague as contas no app do Banco (celular).');
      const st = pcStats(it);
      if (st.missing.length) fail('Faltam peças no PC: ' + st.missing.join(', ') + '.');
      if (st.problems.length) fail('O PC não liga: ' + st.problems[0] + '.');
      const setup = setupFor(p.placed, it);
      const miss = setupMissing(setup);
      if (miss.length) fail('Coloque perto do PC: ' + miss.join(', ') + '.');
      p.seat = it.uid;
      p.seatComfort = setup.chair === null ? 1.15 : setup.chair;
      this.dirtyPlayers = true;
      return { stats: st, setup };
    }
    if (def.cat === 'chair' || def.cat === 'sofa') {
      p.seat = 'c:' + it.uid;
      p.seatComfort = def.comfort || 0.9;
      this.dirtyPlayers = true;
      return { chair: true };
    }
    fail('Não dá para sentar aí.');
  },

  // keep: levantou e deixou o PC ligado, com programas e jogos abertos
  stand(p, a) {
    if (a && a.keep) {
      // o servidor pode já ter tirado a pessoa da cadeira (desmaio, hospital): o PC continua ligado do mesmo jeito
      const uid = a.pc || p.seat;
      if (uid && this.findPlaced(p, String(uid))) p.pcOn = String(uid);
    }
    if (p.seat) { p.seat = null; p.seatComfort = 1; }
    this.dirtyPlayers = true;
    return true;
  },

  // desligou o PC: fechou tudo o que estava aberto
  pcOff(p) {
    p.pcOn = null;
    this.dirtyPlayers = true;
    return true;
  },

  door(p, a) {
    const owner = plotOwner(this, p, a.plot);
    if (owner.house.locked && owner.id !== p.id) fail(`A porta está trancada. Toque a campainha!`);
    const pl = this.shardOf(p).plots[a.plot];
    pl.door = !!a.open;
    this.markHouse(owner);
    return pl.door;
  },

  // portão da garagem: trancar a casa também tranca o portão
  garage(p, a) {
    const owner = plotOwner(this, p, a.plot);
    if (!houseLayout(owner.house.tier).garageDoor) fail('Essa casa não tem garagem.');
    if (owner.house.locked && owner.id !== p.id) fail('O portão está trancado.');
    const pl = this.shardOf(p).plots[a.plot];
    pl.garage = !!a.open;
    this.markHouse(owner);
    return pl.garage;
  },

  lock(p, a) {
    p.house.locked = !!a.locked;
    const sh = this.shardOf(p);
    if (p.house.locked && sh) { sh.plots[p.plot].door = false; sh.plots[p.plot].garage = false; }
    this.markMe(p);
    this.markHouse(p);
    return p.house.locked;
  },

  ring(p, a) {
    const owner = plotOwner(this, p, a.plot);
    cooldown(p, 'ring', 4000);
    if (owner.id === p.id) return true;
    if (!this.online.has(owner.id)) fail(`${owner.name} não está online agora.`);
    this.note(owner, `🔔 ${p.name} está tocando a campainha da sua casa!`, 'info');
    return true;
  },

  paint(p, a) {
    if (!WALL_COLORS.some(c => c.id === a.color)) fail('Cor inválida.');
    if (p.house.wall === a.color) fail('A parede já é dessa cor.');
    this.spend(p, RULES.paintPrice, 'Pintura da casa');
    p.house.wall = a.color;
    this.markMe(p);
    this.markHouse(p);
    return true;
  },

  floor(p, a) {
    if (!FLOOR_STYLES.some(f => f.id === a.style)) fail('Piso inválido.');
    if (p.house.floor === a.style) fail('O piso já é esse.');
    this.spend(p, RULES.floorPrice, 'Troca de piso');
    p.house.floor = a.style;
    this.markMe(p);
    this.markHouse(p);
    return true;
  },

  upgradeHouse(p, a) {
    const tier = a.tier | 0;
    if (tier !== p.house.tier + 1 || !HOUSES[tier]) fail('Escolha a próxima reforma da lista.');
    this.spend(p, HOUSES[tier].price, `Reforma: ${HOUSES[tier].name}`);
    p.house.tier = tier;
    this.markMe(p);
    this.markHouse(p);
    this.chatLocal(p, `🏠 ${p.name} reformou a casa: agora é uma ${HOUSES[tier].name}!`);
    return tier;
  },

  pickupBox(p, a) {
    const i = p.boxes.findIndex(b => b.uid === a.uid);
    if (i < 0) fail('Essa encomenda não é sua.');
    const box = p.boxes[i];
    if (!this.addToBag(p, box.item)) fail('Mochila cheia! Guarde ou coloque itens antes.');
    p.boxes.splice(i, 1);
    this.markMe(p);
    this.markHouse(p);
    return ITEMS[box.item.id].name;
  },
};
