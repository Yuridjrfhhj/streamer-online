// Lojas (físicas e online), entregas, jogos e internet.
import { ITEMS } from '../../shared/items.js';
import { GAME_BY_ID } from '../../shared/games.js';
import { PROGRAM_BY_ID } from '../../shared/software.js';
import { RULES, SHOPS, NET_PLANS } from '../../shared/data.js';
import { pcStats, itemValue, setupFor, downloadSeconds } from '../../shared/logic.js';
import { fail, num } from '../util.js';
import { applyUse } from './home.js';

export function sellsItem(where, def) {
  if (!def || !def.shop) return false;
  if (where === 'online') return def.shop === 'tech' || def.shop === 'decor' || def.shop === 'market';
  const s = SHOPS[where];
  if (!s || !s.cats || !s.cats.includes(def.cat)) return false;
  return def.shop === (s.shopKey || where);
}

function scheduleDelivery(g, p, item) {
  p.deliveries.push({ uid: 'd' + g.uid(), item, at: Date.now() + RULES.deliverySeconds * 1000 });
}

export function tickDeliveries(g, p) {
  if (!p.deliveries.length) return;
  const now = Date.now();
  let n = 0;
  for (let i = p.deliveries.length - 1; i >= 0; i--) {
    const d = p.deliveries[i];
    if (d.at <= now) { p.deliveries.splice(i, 1); p.boxes.push({ uid: d.uid, item: d.item }); n++; }
  }
  if (n) {
    g.markMe(p);
    g.markHouse(p);
    g.note(p, n > 1 ? `📦 ${n} encomendas chegaram na porta da sua casa!` : '📦 Sua encomenda chegou! Está na porta da sua casa.', 'good');
  }
}

export function tickInstalls(g, p) {
  const now = Date.now();
  for (const it of p.placed) {
    const ins = it.d && it.d.installing;
    if (ins && now >= ins.t0 + ins.dur) {
      it.d.games[ins.g] = 1;
      delete it.d.installing;
      g.markMe(p);
      g.note(p, `✅ ${GAME_BY_ID[ins.g].name} instalado!`, 'good');
    }
    const app = it.d && it.d.appIns;
    if (app && now >= app.t0 + app.dur) {
      it.d.apps ||= {};
      it.d.apps[app.a] = 1;
      delete it.d.appIns;
      g.markMe(p);
      g.note(p, `✅ ${PROGRAM_BY_ID[app.a].name} instalado! O ícone já está na área de trabalho.`, 'good');
    }
  }
}

function pcOf(g, p, uid) {
  const it = g.findPlaced(p, uid);
  if (!it || ITEMS[it.id].cat !== 'case') fail('Computador não encontrado.');
  return it;
}

export const shopRpcs = {
  buy(p, a) {
    const def = ITEMS[a.id];
    const where = String(a.where || 'online');
    if (!sellsItem(where, def)) fail('Essa loja não vende esse produto.');
    const q = Math.floor(num(a.q ?? 1, 1, def.stack ? 50 : 5));
    const deliver = where === 'online' || !!a.deliver;
    if (!deliver) {
      const slots = def.stack ? (p.inv.some(x => x.id === def.id) ? 0 : 1) : q;
      this.needBag(p, slots);
    }
    const total = def.price * q + (deliver ? RULES.deliveryFee : 0);
    const shopName = where === 'online' ? 'Compra online' : SHOPS[where].name;
    this.spend(p, total, `${shopName}: ${def.name}${q > 1 ? ' x' + q : ''}`);
    const items = def.stack ? [this.newItem(def.id, q)] : Array.from({ length: q }, () => this.newItem(def.id));
    for (const it of items) {
      if (deliver) scheduleDelivery(this, p, it);
      else this.addToBag(p, it);
    }
    this.markMe(p);
    return deliver ? 'deliver' : 'bag';
  },

  // Carrinho dos sites: várias coisas num pedido só, com um frete
  checkout(p, a) {
    const list = Array.isArray(a.items) ? a.items.slice(0, 60) : [];
    if (!list.length) fail('Seu carrinho está vazio.');
    let total = RULES.deliveryFee;
    const order = [];
    for (const row of list) {
      const def = ITEMS[row && row.id];
      if (!sellsItem('online', def)) fail('Um dos produtos saiu de linha. Tire do carrinho.');
      const q = Math.floor(num(row.q ?? 1, 1, def.stack ? 50 : 5));
      total += def.price * q;
      order.push({ def, q });
    }
    const names = order.map(o => o.def.name + (o.q > 1 ? ' x' + o.q : '')).join(', ');
    this.spend(p, total, `Pedido online: ${names.length > 70 ? names.slice(0, 67) + '...' : names}`);
    for (const { def, q } of order) {
      const items = def.stack ? [this.newItem(def.id, q)] : Array.from({ length: q }, () => this.newItem(def.id));
      for (const it of items) scheduleDelivery(this, p, it);
    }
    this.markMe(p);
    return { total, n: order.length };
  },

  buyEat(p, a) {
    const def = ITEMS[a.id];
    if (!def || def.shop !== 'snack' || !def.use) fail('Item indisponível.');
    this.spend(p, def.price, `Lanchonete: ${def.name}`);
    applyUse(p, def.use);
    this.markMe(p);
    return def.name;
  },

  sell(p, a) {
    const where = String(a.where || 'online');
    if (!['tech', 'decor', 'online'].includes(where)) fail('Aqui não compram usados.');
    const it = this.findBag(p, a.uid);
    if (!it) fail('Item não está na mochila.');
    const def = ITEMS[it.id];
    if (def.cat === 'food' || def.cat === 'drink') fail('Comida não dá para revender.');
    if (p.jobs.active.some(j => j.caseUid === it.uid)) fail('Esse PC é de um cliente!');
    if (it.d && it.d.cl) fail('Essa peça é de um cliente, não dá para vender!');
    const rate = where === 'online' ? RULES.onlineSellRate : RULES.sellRate;
    const value = Math.floor(itemValue(it) * rate);
    p.inv.splice(p.inv.indexOf(it), 1);
    this.earn(p, value, `Venda: ${def.name}`);
    this.markMe(p);
    return value;
  },

  buyGame(p, a) {
    const gd = GAME_BY_ID[a.gameId];
    if (!gd) fail('Jogo não encontrado.');
    const disc = !!a.disc;
    if (disc) {
      if (gd.price === 0) fail('Jogos gratuitos não têm disco: baixe pelo Vapor no PC.');
      if (p.discs.includes(gd.id)) fail('Você já tem esse disco.');
    } else if (p.games.includes(gd.id)) fail('Você já tem esse jogo.');
    const price = disc ? Math.round(gd.price * 0.9) : gd.price;
    if (price > 0) this.spend(p, price, `Jogo: ${gd.name}${disc ? ' (disco)' : ''}`);
    if (!p.games.includes(gd.id)) p.games.push(gd.id);
    if (disc) p.discs.push(gd.id);
    this.markMe(p);
    return true;
  },

  gameInstall(p, a) {
    const it = pcOf(this, p, a.pc);
    const gd = GAME_BY_ID[a.gameId];
    if (!gd || !p.games.includes(gd.id)) fail('Você não tem esse jogo.');
    if (!it.d.apps || !it.d.apps.vapor) fail('Baixe o Vapor no site BaixaTudo para instalar jogos.');
    const st = pcStats(it);
    if (!st.complete) fail('O PC precisa estar funcionando.');
    it.d.games ||= {};
    if (it.d.games[gd.id]) fail('Esse jogo já está instalado.');
    if (it.d.installing) fail('Espere a instalação atual terminar.');
    if (st.storage - st.used < gd.size) fail(`Sem espaço no disco: precisa de ${gd.size} GB e só tem ${st.storage - st.used} GB livres. Desinstale algo ou compre outro disco.`);
    const disc = p.discs.includes(gd.id);
    if (!disc && p.bank.cut) fail('Internet cortada! Pague as contas.');
    let speed = 1;
    for (const s of it.d.parts.sto) if (s) speed = Math.max(speed, ITEMS[s.id].speed);
    let dur = disc ? 4 + gd.size * 0.15 : downloadSeconds(gd.size, NET_PLANS[p.net].down);
    if (!disc) dur /= 1 + 0.12 * setupFor(p.placed, it).router;   // roteador perto do PC baixa mais rápido
    dur /= 0.8 + speed * 0.2;
    it.d.installing = { g: gd.id, t0: Date.now(), dur: Math.round(dur * 1000) };
    this.markMe(p);
    return Math.round(dur);
  },

  gameUninstall(p, a) {
    const it = pcOf(this, p, a.pc);
    const L = this.live.get(p.id);
    if (L && L.pcUid === it.uid && L.gameId === a.gameId) fail('Você está fazendo live desse jogo!');
    if (!it.d.games || !it.d.games[a.gameId]) fail('Não está instalado.');
    delete it.d.games[a.gameId];
    this.markMe(p);
    return true;
  },

  // programas do PC: baixados no site BaixaTudo
  appInstall(p, a) {
    const it = pcOf(this, p, a.pc);
    const app = PROGRAM_BY_ID[a.app];
    if (!app) fail('Programa não encontrado.');
    const st = pcStats(it);
    if (!st.complete) fail('O PC precisa estar funcionando.');
    it.d.apps ||= {};
    if (it.d.apps[app.id]) fail('Esse programa já está instalado.');
    if (it.d.appIns) fail('Espere o download atual terminar.');
    if (p.bank.cut) fail('Internet cortada! Pague as contas.');
    if (st.storage - st.used < app.size) fail(`Sem espaço no disco: precisa de ${app.size} GB livres.`);
    const dur = 2 + app.size * 10 / Math.sqrt(NET_PLANS[p.net].down);
    it.d.appIns = { a: app.id, t0: Date.now(), dur: Math.round(dur * 1000) };
    this.markMe(p);
    return Math.round(dur);
  },

  appUninstall(p, a) {
    const it = pcOf(this, p, a.pc);
    const app = PROGRAM_BY_ID[a.app];
    if (!app || !it.d.apps || !it.d.apps[app.id]) fail('Esse programa não está instalado.');
    const L = this.live.get(p.id);
    if (app.id === 'studio' && L && L.pcUid === it.uid) fail('Encerre a live antes de desinstalar o Estúdio.');
    delete it.d.apps[app.id];
    this.markMe(p);
    return true;
  },

  setPlan(p, a) {
    const plan = NET_PLANS[a.plan | 0];
    if (!plan) fail('Plano inválido.');
    if (plan.id === p.net) fail('Você já usa esse plano.');
    // subir de plano tem taxa de instalação; descer é grátis
    if (plan.daily > NET_PLANS[p.net].daily) this.spend(p, RULES.netChangeFee, `Taxa de instalação (${plan.name})`);
    p.net = plan.id;
    this.markMe(p);
    if (this.live.has(p.id)) this.live.get(p.id).dirtyQ = true;
    return true;
  },
};
