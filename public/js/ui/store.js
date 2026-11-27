// Lojas: vitrine com categorias na lateral, fotos dos produtos, avaliações, carrinho e "Meus pedidos".
import { S } from '../core.js';
import { net } from '../net.js';
import { esc, act, toast } from './ui.js';
import { itemInfo } from './inventory.js';
import { thumbUrl } from './thumbs.js';
import { sfx } from '../audio.js';
import { ITEMS, CATEGORIES } from '/shared/items.js';
import { RULES, SHOPS } from '/shared/data.js';
import { money, gpuFits, clock } from '/shared/logic.js';

// ---------------------------------------------------------------- avaliações (sempre iguais para o mesmo produto)
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
function ratingOf(id) {
  const r = hash(id);
  return { stars: Math.round((3.4 + r * 1.6) * 2) / 2, n: 8 + Math.floor(hash(id + 'n') * hash(id + 'm') * 3800) };
}
function starsHtml(id) {
  const { stars, n } = ratingOf(id);
  const full = Math.floor(stars), half = stars % 1 ? 1 : 0;
  return `<div class="pstars" title="${stars.toLocaleString('pt-BR')} de 5"><span class="on">${'★'.repeat(full)}${half ? '<span class="half">★</span>' : ''}</span><span class="off">${'★'.repeat(5 - full - half)}</span><small>(${n.toLocaleString('pt-BR')})</small></div>`;
}

export function productImg(def) {
  const url = thumbUrl(def.id);
  return `<div class="pimg" data-th="${def.id}">${url ? `<img src="${url}" alt="" draggable="false">` : `<span class="pimg-e">${def.icon}</span>`}</div>`;
}

function compatTag(def, pc) {
  if (!pc || !pc.d || !pc.d.parts) return '';
  const mobo = pc.d.parts.mobo && ITEMS[pc.d.parts.mobo.id];
  const ok = t => `<span class="ptag ok">✔ ${t}</span>`, no = t => `<span class="ptag no">⚠ ${t}</span>`;
  if (def.cat === 'cpu' && mobo) return def.socket === mobo.socket ? ok('Serve no seu PC') : no(`Sua placa é ${mobo.socket}`);
  if (def.cat === 'ram' && mobo) return def.ramType === mobo.ramType ? ok('Serve no seu PC') : no(`Sua placa usa ${mobo.ramType}`);
  if (def.cat === 'gpu') return gpuFits(ITEMS[pc.id], def) ? ok('Cabe no seu gabinete') : no('Não cabe no seu gabinete');
  return '';
}

const parcelas = p => (p >= 300 ? `<small>ou 10x de ${money(p / 10)}</small>` : '');

// ---------------------------------------------------------------- vitrine (lojas da cidade, celular e sites)
// opts.cart = true: os botões colocam no carrinho (sites)
export function catalogHtml(ctx, cats, where, opts = {}) {
  const groups = {};
  for (const def of Object.values(ITEMS)) {
    if (!cats.includes(def.cat) || !def.shop) continue;
    if (where === 'online' && def.shop === 'snack') continue;
    if (where !== 'online' && SHOPS[where] && SHOPS[where].shopKey && def.shop !== SHOPS[where].shopKey) continue;
    (groups[def.cat] ||= []).push(def);
  }
  const keys = Object.keys(groups);
  if (!keys.length) return '<div class="empty">Nada à venda.</div>';
  const ck = 'cat_' + where;
  if (!ctx.state[ck] || !groups[ctx.state[ck]]) ctx.state[ck] = keys[0];
  const q = (ctx.state.q || '').trim().toLowerCase();
  const sort = ctx.state.sort || 'price';
  let list = q ? keys.flatMap(k => groups[k]).filter(d => d.name.toLowerCase().includes(q)) : [...groups[ctx.state[ck]]];
  list.sort(sort === 'priceD' ? (a, b) => b.price - a.price : sort === 'rate' ? (a, b) => ratingOf(b.id).stars - ratingOf(a.id).stars : (a, b) => a.price - b.price);
  const online = where === 'online';
  const pc = ctx.pc ? S.me.placed.find(x => x.uid === ctx.pc) : null;
  const title = q ? `Resultado para "${esc(ctx.state.q)}"` : CATEGORIES[ctx.state[ck]].name;
  const btns = def => {
    if (opts.cart) return `<button class="btn small buy" data-act="add" data-id="${def.id}">🛒 Adicionar</button>`;
    const x5 = def.stack ? `<button class="btn small" data-act="buy" data-id="${def.id}" data-q="5">x5</button>` : '';
    if (online) return `<button class="btn small buy" data-act="buy" data-id="${def.id}" data-q="1">Comprar</button>${x5}`;
    return `<button class="btn small buy" data-act="buy" data-id="${def.id}" data-q="1">Levar</button>${x5}<button class="btn small" data-act="buy" data-id="${def.id}" data-q="1" data-deliver="1" title="Entrega em casa">🚚</button>`;
  };
  return `<div class="shop">
    <aside class="shop-side" data-sc="side">${keys.map(k => {
      const first = [...groups[k]].sort((a, b) => b.price - a.price)[Math.floor(groups[k].length / 2)];
      return `<button class="scat ${!q && ctx.state[ck] === k ? 'on' : ''}" data-act="tab" data-k="${ck}" data-v="${k}"><span class="scat-img">${productImg(first)}</span><span class="scat-n">${CATEGORIES[k].name}</span></button>`;
    }).join('')}</aside>
    <section class="shop-main">
      <div class="shop-bar"><h3>${title}</h3><span class="muted small">${list.length} produto(s)</span><span class="grow"></span>
        <input class="input shop-q" data-change="q" placeholder="🔍 Buscar nesta loja" value="${esc(ctx.state.q || '')}">
        <select class="input shop-sort" data-change="sort"><option value="price" ${sort === 'price' ? 'selected' : ''}>Menor preço</option><option value="priceD" ${sort === 'priceD' ? 'selected' : ''}>Maior preço</option><option value="rate" ${sort === 'rate' ? 'selected' : ''}>Melhor avaliados</option></select></div>
      <div class="pgrid">${list.map(def => `<article class="pcard">
        ${productImg(def)}
        <div class="pcard-b">
          ${starsHtml(def.id)}
          <div class="pname">${esc(def.name)}</div>
          <div class="pspec">${esc(itemInfo(def))}</div>
          ${compatTag(def, pc)}
          <div class="pprice">${money(def.price)}${def.pack ? ` <small>(${def.pack} doses)</small>` : ''}${parcelas(def.price)}</div>
          <div class="pacts">${btns(def)}</div>
        </div></article>`).join('') || '<div class="empty">Nenhum produto encontrado.</div>'}</div>
      <div class="small muted shop-foot">${online || opts.cart ? `🚚 Entrega na porta da sua casa em ~${RULES.deliverySeconds}s. Frete de ${money(RULES.deliveryFee)} por pedido.` : `Levar = vai direto para a mochila. 🚚 = entrega em casa (frete de ${money(RULES.deliveryFee)}).`}</div>
    </section></div>`;
}

function catalogHandlers(ctx) {
  return {
    q: v => {
      ctx.state.q = v;
      ctx.rerender();
      const i = document.querySelector('.shop-q');
      if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    },
    sort: v => { ctx.state.sort = v; ctx.rerender(); },
    tab: d => { ctx.state[d.k] = d.v; ctx.state.q = ''; ctx.rerender(); },
  };
}

export function buyHandler(where) {
  return d => {
    const def = ITEMS[d.id];
    act(net.call('buy', { id: d.id, q: +d.q || 1, where, deliver: !!d.deliver }), r => (r === 'deliver' ? `🚚 ${def.name} a caminho! Chega em ~${RULES.deliverySeconds}s na porta de casa.` : `🛍️ ${def.name} na mochila!`)).then(r => r && sfx('cash'));
  };
}

// ---------------------------------------------------------------- sites das lojas: carrinho e pedidos
export const BRANDS = {
  tech: { name: 'TechMania', tag: 'Peças, periféricos e mineração', cats: SHOPS.tech.cats, c1: '#0d5bd1', c2: '#ff8a00', logo: '🖥️' },
  decor: { name: 'CasaDecor', tag: 'Móveis e decoração para o seu cantinho', cats: SHOPS.decor.cats, c1: '#8a4b1f', c2: '#2e8b64', logo: '🛋️' },
  market: { name: 'BomPreço', tag: 'Supermercado com entrega rápida', cats: SHOPS.market.cats, c1: '#c81e1e', c2: '#f5b700', logo: '🛒' },
};
const carts = {};
const cartOf = k => (carts[k] ||= new Map());
const cartCount = k => [...cartOf(k).values()].reduce((a, b) => a + b, 0);
const cartTotal = k => [...cartOf(k)].reduce((a, [id, q]) => a + ITEMS[id].price * q, 0);

function storeHeader(key, view) {
  const b = BRANDS[key];
  const orders = S.me.deliveries.length + S.me.boxes.length;
  return `<header class="st-head" style="--c1:${b.c1};--c2:${b.c2}">
    <button class="st-logo" data-act="view" data-v="list"><span>${b.logo}</span><b>${b.name}</b><small>${b.tag}</small></button>
    <span class="grow"></span>
    <button class="st-btn ${view === 'cart' ? 'on' : ''}" data-act="view" data-v="cart">🛒 Carrinho${cartCount(key) ? ` <i>${cartCount(key)}</i>` : ''}</button>
    <button class="st-btn ${view === 'orders' ? 'on' : ''}" data-act="view" data-v="orders">📦 Meus pedidos${orders ? ` <i>${orders}</i>` : ''}</button>
    <span class="st-bal">💳 ${money(S.me.money)}</span></header>`;
}

function cartHtml(key) {
  const c = cartOf(key);
  if (!c.size) return '<div class="st-empty"><div>🛒</div><h3>Seu carrinho está vazio</h3><button class="btn primary" data-act="view" data-v="list">Ver produtos</button></div>';
  const sub = cartTotal(key), total = sub + RULES.deliveryFee;
  const short = S.me.money < total;
  return `<div class="st-cart"><div class="list">${[...c].map(([id, q]) => {
    const d = ITEMS[id];
    return `<div class="li st-line">${productImg(d)}<div class="grow"><div class="t">${esc(d.name)}</div><div class="small muted">${money(d.price)} cada</div></div>
      <div class="qty"><button class="btn small" data-act="qty" data-id="${id}" data-d="-1">−</button><b>${q}</b><button class="btn small" data-act="qty" data-id="${id}" data-d="1">+</button></div>
      <b class="st-sub">${money(d.price * q)}</b><button class="btn small danger" data-act="qty" data-id="${id}" data-d="-999" title="Tirar do carrinho">✕</button></div>`;
  }).join('')}</div>
    <aside class="st-sum"><h3>Resumo do pedido</h3>
      <div class="kv2"><span>Produtos</span><b>${money(sub)}</b></div>
      <div class="kv2"><span>Frete</span><b>${money(RULES.deliveryFee)}</b></div>
      <div class="kv2 tot"><span>Total</span><b>${money(total)}</b></div>
      <div class="kv2"><span>Seu saldo</span><b class="${short ? 'bad' : 'good'}">${money(S.me.money)}</b></div>
      <button class="btn good block" data-act="checkout" ${short ? 'disabled' : ''}>${short ? 'Saldo insuficiente' : 'Finalizar compra'}</button>
      <div class="small muted" style="margin-top:8px">Entrega em ~${RULES.deliverySeconds}s na porta da sua casa.</div></aside></div>`;
}

function ordersHtml() {
  const me = S.me;
  const now = Date.now() + (S.skew || 0);
  const transit = me.deliveries.map(o => {
    const d = ITEMS[o.item.id];
    const left = Math.max(0, (o.at - now) / 1000);
    const p = Math.max(4, Math.min(100, (1 - left / Math.max(1, RULES.deliverySeconds)) * 100));
    return `<div class="li st-line">${productImg(d)}<div class="grow"><div class="t">${esc(d.name)}</div><div class="small muted">🚚 A caminho • chega em ${Math.ceil(left)}s</div><div class="hype"><i style="width:${p}%"></i></div></div></div>`;
  }).join('');
  const door = me.boxes.map(o => {
    const d = ITEMS[o.item.id];
    return `<div class="li st-line">${productImg(d)}<div class="grow"><div class="t">${esc(d.name)}</div><div class="small good">📦 Entregue na porta da sua casa. Vá lá pegar!</div></div></div>`;
  }).join('');
  const past = me.bank.tx.filter(t => /^Compra online|^Pedido online/.test(t.d)).slice(0, 8).map(t => {
    const c = clock(t.m);
    return `<div class="li" style="padding:7px 12px"><div class="grow small">${esc(t.d)} <span class="muted">dia ${c.day} às ${c.str}</span></div><b class="bad">${money(t.v)}</b></div>`;
  }).join('');
  if (!transit && !door && !past) return '<div class="st-empty"><div>📦</div><h3>Nenhum pedido ainda</h3><button class="btn primary" data-act="view" data-v="list">Ver produtos</button></div>';
  return `${transit ? `<h3>A caminho</h3><div class="list">${transit}</div>` : ''}
    ${door ? `<h3 style="margin-top:14px">Esperando na sua porta</h3><div class="list">${door}</div>` : ''}
    ${past ? `<h3 style="margin-top:14px">Compras anteriores</h3><div class="list">${past}</div>` : ''}`;
}

export function storeRender(el, ctx, key) {
  const b = BRANDS[key];
  const view = ctx.state.view || 'list';
  el.innerHTML = storeHeader(key, view) + `<div class="st-body">${view === 'cart' ? cartHtml(key) : view === 'orders' ? ordersHtml() : catalogHtml(ctx, b.cats, 'online', { cart: true })}</div>`;
  return {
    ...catalogHandlers(ctx),
    view: d => { ctx.state.view = d.v; ctx.rerender(); },
    add: d => {
      const c = cartOf(key), def = ITEMS[d.id];
      c.set(d.id, (c.get(d.id) || 0) + 1);
      sfx('pickup');
      toast(`🛒 ${def.name} no carrinho`, 'info', 1600);
      ctx.rerender();
    },
    qty: d => {
      const c = cartOf(key);
      const n = (c.get(d.id) || 0) + (+d.d);
      if (n <= 0) c.delete(d.id); else c.set(d.id, Math.min(ITEMS[d.id].stack ? 50 : 5, n));
      ctx.rerender();
    },
    checkout: async () => {
      const items = [...cartOf(key)].map(([id, q]) => ({ id, q }));
      const r = await act(net.call('checkout', { items }));
      if (!r) return;
      sfx('cash');
      toast(`🚚 Pedido feito: ${money(r.total)}. Chega em ~${RULES.deliverySeconds}s na porta da sua casa!`, 'good', 5000);
      cartOf(key).clear();
      ctx.state.view = 'orders';
      ctx.rerender();
    },
  };
}
export const storeTick = ctx => ctx.state.view === 'orders' && S.me.deliveries.length > 0;
export { catalogHandlers };
