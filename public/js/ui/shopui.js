// Balcões das lojas físicas da cidade.
import { S } from '../core.js';
import { net } from '../net.js';
import { esc, panel, act } from './ui.js';
import { catalogHtml, buyHandler, sellHtml, sellHandler, appById, mountApp } from './apps.js';
import { catalogHandlers } from './store.js';
import { requestLock } from '../player/input.js';
import { sfx } from '../audio.js';
import { ITEMS } from '/shared/items.js';
import { SHOPS, RULES } from '/shared/data.js';
import { GAMES, GENRES } from '/shared/games.js';
import { money, reqLine } from '/shared/logic.js';

const states = {};

function appPanel(title, app, width = 960) {
  let mounted = null;
  const p = panel(title, '<div></div>', { name: 'shop', width, onClose: () => { if (mounted) mounted.destroy(); setTimeout(requestLock, 50); } });
  mounted = mountApp(p.body.firstChild, app, { where: 'shop', pc: null, state: (states[app.id] ||= {}) });
  return p;
}

const GREET = {
  tech: 'Bem-vindo à TechMania! Peças novas (chegou a linha Kore Ultra e os Mini-ITX!), periféricos, placas de captura, roteadores e equipamento de mineração. Também compramos seus usados.',
  decor: 'Olá! Na CasaDecor você encontra tudo para deixar sua casa (e seu cenário de live) lindos.',
  market: 'Supermercado BomPreço: tudo fresquinho e mais barato que o delivery!',
  snack: 'Fala, chefia! O que vai ser hoje? Pode comer aqui ou levar pra viagem.',
  games: 'Games & Cia! Discos de jogos com 10% de desconto e instalação super rápida.',
};

export function openShop(id) {
  const shop = SHOPS[id];
  if (!shop) return;
  if (id === 'cars') return appPanel('🚗 AutoShow Veículos', appById('cars'));
  if (id === 'bank') return appPanel('🏦 Banco Nacional', appById('bank'), 820);
  if (id === 'realty') {
    return appPanel('🏠 Imobiliária Lar Doce Lar', {
      id: 'realty', render(el, ctx) {
        ctx.state.t ||= 'house';
        el.innerHTML = `<div class="tabs"><div class="tab ${ctx.state.t === 'house' ? 'on' : ''}" data-act="t" data-v="house">🏠 Casa e reformas</div><div class="tab ${ctx.state.t === 'net' ? 'on' : ''}" data-act="t" data-v="net">📶 Internet</div></div><div id="sub"></div>`;
        const sub = el.querySelector('#sub');
        const h = appById(ctx.state.t).render(sub, ctx) || {};
        return { ...h, t: d => { ctx.state.t = d.v; ctx.rerender(); } };
      },
    });
  }
  const app = {
    id: 'shop_' + id,
    render(el, ctx) {
      let html = `<div class="hint" style="margin-bottom:12px">🧑‍💼 "${esc(GREET[id] || '')}"</div>`;
      const h = { ...catalogHandlers(ctx) };
      if (id === 'tech' || id === 'decor') {
        ctx.state.mode ||= 'buy';
        html += `<div class="tabs"><div class="tab ${ctx.state.mode === 'buy' ? 'on' : ''}" data-act="mode" data-v="buy">🛍️ Comprar</div><div class="tab ${ctx.state.mode === 'sell' ? 'on' : ''}" data-act="mode" data-v="sell">♻️ Vender usados (${Math.round(RULES.sellRate * 100)}%)</div></div>`;
        html += ctx.state.mode === 'buy' ? catalogHtml(ctx, shop.cats, id) : sellHtml(RULES.sellRate, id);
        h.mode = d => { ctx.state.mode = d.v; ctx.rerender(); };
        h.buy = buyHandler(id);
        h.sell = sellHandler;
      } else if (id === 'market') {
        html += catalogHtml(ctx, shop.cats, 'market');
        h.buy = buyHandler('market');
      } else if (id === 'snack') {
        const menu = Object.values(ITEMS).filter(d => d.shop === 'snack');
        html += `<div class="grid">${menu.map(d => `<div class="card"><div class="row"><span class="ic">${d.icon}</span><span class="pr" style="margin-left:auto">${money(d.price)}</span></div>
          <div class="nm">${esc(d.name)}</div><div class="ds">${Object.entries(d.use).map(([k, v]) => `${{ hunger: 'Fome', thirst: 'Sede', energy: 'Energia' }[k]} +${v}`).join(' • ')}</div>
          <div class="row wrap" style="margin-top:auto"><button class="btn small primary" data-act="eat" data-id="${d.id}">Consumir aqui</button><button class="btn small" data-act="buy" data-id="${d.id}" data-q="1">Pra viagem</button></div></div>`).join('')}</div>`;
        h.eat = d => act(net.call('buyEat', { id: d.id }), r => `😋 ${r}! Delícia.`).then(r => r && sfx('eat'));
        h.buy = buyHandler('snack');
      } else if (id === 'games') {
        const paid = GAMES.filter(g => g.price > 0);
        html += paid.length ? `<div class="grid">${paid.map(g => {
          const disc = S.me.discs.includes(g.id), owned = S.me.games.includes(g.id);
          return `<div class="card"><div class="ic">💿</div><div class="nm">${esc(g.name)}</div><div class="ds">${GENRES[g.genre]} • ${g.size} GB<br>${esc(reqLine(g))}</div>
            <div class="pr">${money(Math.round(g.price * 0.9))} <span class="small muted" style="text-decoration:line-through">${money(g.price)}</span></div>
            ${disc ? '<span class="chip ok">Você tem o disco</span>' : `<button class="btn small primary" data-act="disc" data-id="${g.id}">Comprar disco${owned ? ' (instala rápido)' : ''}</button>`}</div>`;
        }).join('')}</div>` : '<div class="empty">Sem discos no momento. 💿</div>';
        html += '<div class="small muted" style="margin-top:10px">Com o disco, o jogo instala rápido e sai 10% mais barato. Pelo Vapor, no PC, ele custa o preço cheio.</div>';
        h.disc = d => act(net.call('buyGame', { gameId: d.id, disc: true }), '💿 Disco comprado! Instale pelo app Vapor no PC.').then(r => r && sfx('cash'));
      }
      el.innerHTML = html;
      return h;
    },
  };
  return appPanel(`${{ tech: '💻', decor: '🛋️', market: '🛒', snack: '🍔', games: '🎮' }[id] || '🏪'} ${shop.name}`, app);
}
