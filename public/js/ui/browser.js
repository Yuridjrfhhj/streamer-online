// Navegador do PC do jogo: abas, barra de endereço, favoritos e os "sites" (lojas, banco, internet...).
import { S } from '../core.js';
import { esc } from './ui.js';
import { storeRender, storeTick, BRANDS } from './store.js';
import { sfx } from '../audio.js';
import { PROGRAMS } from '/shared/software.js';

export const SITES = {
  home: { url: 'inicio', title: 'Nova guia', fav: '🔍' },
  hub: { url: 'www.streamhub.tv', title: 'StreamHub', fav: '🎥', app: 'streamhub', brand: { name: 'StreamHub', tag: 'Assista às lives da cidade', c: '#6b2bd9' } },
  tech: { url: 'www.techmania.com.br', title: 'TechMania', fav: '🖥️', store: 'tech', light: true },
  decor: { url: 'www.casadecor.com.br', title: 'CasaDecor', fav: '🛋️', store: 'decor', light: true },
  market: { url: 'www.bompreco.com.br', title: 'BomPreço', fav: '🛒', store: 'market', light: true },
  desapega: { url: 'www.desapega.com.br', title: 'Desapega', fav: '♻️', app: 'desapega', brand: { name: 'Desapega', tag: 'Venda o que não usa mais', c: '#0e9f8e' } },
  bank: { url: 'www.banconacional.com.br/conta', title: 'Banco Nacional', fav: '🏦', app: 'bank', light: true, brand: { name: 'Banco Nacional', tag: 'Internet Banking', c: '#0f6b3c' } },
  net: { url: 'www.netvelox.com.br/planos', title: 'NetVelox', fav: '📶', app: 'net', light: true, brand: { name: 'NetVelox', tag: 'Internet fibra para quem faz live', c: '#006bd6' } },
  cars: { url: 'www.autoshow.com.br', title: 'AutoShow', fav: '🚗', app: 'cars', brand: { name: 'AutoShow', tag: 'Veículos novos com entrega em casa', c: '#b71c1c' } },
  house: { url: 'www.lardocelar.com.br', title: 'Lar Doce Lar', fav: '🏠', app: 'house', light: true, brand: { name: 'Lar Doce Lar', tag: 'Reformas e imóveis', c: '#00806f' } },
  food: { url: 'www.pedeja.com.br', title: 'PedeJá', fav: '🍔', app: 'food', brand: { name: 'PedeJá', tag: 'Comida na sua porta', c: '#d81f2a' } },
  baixa: { url: 'www.baixatudo.com.br', title: 'BaixaTudo', fav: '⬇️', app: 'downloads', light: true, brand: { name: 'BaixaTudo', tag: 'Programas grátis para o seu PC', c: '#0c7d68' } },
  sponsor: { url: 'www.marcasparalives.com.br', title: 'Patrocínios', fav: '🤝', app: 'sponsor', brand: { name: 'Marcas para Lives', tag: 'Contratos de patrocínio para streamers', c: '#c2185b' } },
  mapa: { url: 'www.mapadacidade.com.br', title: 'Mapa da Cidade', fav: '🗺️', app: 'map', brand: { name: 'Mapa da Cidade', tag: 'As ruas e as casas do seu servidor', c: '#1f7a37' } },
};
const MARKS = ['baixa', 'hub', 'tech', 'decor', 'market', 'bank', 'net', 'cars'];
const GROUPS = [
  ['Lives', ['hub', 'sponsor']],
  ['Compras', ['tech', 'decor', 'market', 'desapega', 'food', 'cars']],
  ['Casa e contas', ['bank', 'net', 'house']],
  ['Programas e cidade', ['baixa', 'mapa']],
];

function homeHtml(ctx) {
  const pc = S.me.placed.find(x => x.uid === ctx.pc);
  const apps = (pc && pc.d && pc.d.apps) || {};
  const missing = PROGRAMS.filter(a => (a.id === 'vapor' || a.id === 'studio') && !apps[a.id]);
  return `<div class="br-home"><div class="br-logo">Buscador</div>
    <form class="br-search" data-form="search"><span>🔍</span><input id="brSearch" placeholder="Pesquise ou digite um endereço" spellcheck="false"></form>
    ${missing.length ? `<button class="br-start" data-act="go" data-site="baixa"><b>⬇️ Comece por aqui</b><span>Baixe ${missing.map(a => esc(a.name)).join(' e ')} no site BaixaTudo.</span></button>` : ''}
    ${GROUPS.map(([name, keys]) => `<div class="br-group"><h4>${name}</h4><div class="br-tiles">${keys.map(k => { const s = SITES[k]; return `<button class="br-tile" data-act="go" data-site="${k}"><span>${s.fav}</span>${esc(s.title)}</button>`; }).join('')}</div></div>`).join('')}</div>`;
}

function notFound(url) {
  return `<div class="br-404"><div class="br-404i">🦖</div><h2>Não foi possível acessar este site</h2><p>Verifique se há um erro de digitação em <b>${esc(url)}</b>.</p><p class="muted small">ERR_NAME_NOT_RESOLVED</p></div>`;
}

export function makeBrowserApp(appById) {
  return {
    id: 'browser', name: 'Navegador', icon: '🌐', color: '#1a73e8', where: ['pc'], noPad: true, win: { w: 1180, h: 760 }, events: ['lives', 'lb', 'crypto'],
    // só redesenha com o evento que interessa ao site aberto
    eventFilter(ctx, ev) {
      const t = ctx.state.tabs && ctx.state.tabs[ctx.state.cur];
      const s = t && SITES[t.site];
      const app = s && s.app && appById(s.app);
      return !!(app && app.events && app.events.includes(ev));
    },
    render(el, ctx) {
      const st = ctx.state;
      st.tabs ||= [{ site: st.pending || 'home', back: [], fwd: [] }];
      st.cur ??= 0;
      st.sites ||= {};
      st.scroll ||= {};
      if (st.pending) {
        const tab = st.tabs[st.cur];
        if (tab && tab.site !== st.pending) {
          const i = st.tabs.findIndex(t => t.site === st.pending);
          if (i >= 0) st.cur = i;
          else if (tab.site === 'home') { tab.site = st.pending; tab.bad = null; }
          else { st.tabs.push({ site: st.pending, back: [], fwd: [] }); st.cur = st.tabs.length - 1; }
        }
        st.pending = null;
      }
      const tab = st.tabs[st.cur];
      const site = SITES[tab.site] || SITES.home;
      const sideTop = el.querySelector('.shop-side') ? el.querySelector('.shop-side').scrollTop : 0;
      const url = tab.bad || (tab.site === 'home' ? '' : `https://${site.url}`);
      el.innerHTML = `<div class="br">
        <div class="br-tabs">${st.tabs.map((t, i) => { const s = SITES[t.site] || SITES.home; return `<div class="br-tab ${i === st.cur ? 'on' : ''}" data-act="brtab" data-i="${i}"><span>${t.bad ? '⚠️' : s.fav}</span><em>${esc(t.bad ? t.bad : s.title)}</em><button class="br-x" data-act="brclose" data-i="${i}" title="Fechar aba">✕</button></div>`; }).join('')}<button class="br-new" data-act="brnew" title="Nova aba">+</button></div>
        <div class="br-bar">
          <button class="br-nav" data-act="brback" ${tab.back.length ? '' : 'disabled'} title="Voltar">←</button>
          <button class="br-nav" data-act="brfwd" ${tab.fwd.length ? '' : 'disabled'} title="Avançar">→</button>
          <button class="br-nav" data-act="brreload" title="Recarregar">⟳</button>
          <div class="br-url"><span class="br-lock">${tab.site === 'home' || tab.bad ? 'ⓘ' : '🔒'}</span><input id="brUrl" spellcheck="false" value="${esc(url)}" placeholder="Pesquise ou digite um endereço"></div>
          <button class="br-nav" data-act="go" data-site="home" title="Página inicial">⌂</button>
        </div>
        <div class="br-marks">${MARKS.map(k => `<button data-act="go" data-site="${k}"><span>${SITES[k].fav}</span>${esc(SITES[k].title)}</button>`).join('')}</div>
        <div class="br-page ${site.light && !tab.bad ? 'site-light' : ''}" id="brPage"></div></div>`;
      const page = el.querySelector('#brPage');
      let h = {};
      const sub = { where: 'pc', pc: ctx.pc, plot: ctx.plot, state: (st.sites[tab.site] ||= {}), rerender: ctx.rerender, open: ctx.open, launch: ctx.launch };
      if (tab.bad) page.innerHTML = notFound(tab.bad);
      else if (tab.site === 'home') page.innerHTML = homeHtml(ctx);
      else if (site.store) h = storeRender(page, sub, site.store) || {};
      else {
        const b = site.brand;
        page.innerHTML = `<header class="site-head" style="--c:${b.c}"><b>${esc(site.fav)} ${esc(b.name)}</b><small>${esc(b.tag)}</small><span class="grow"></span><span class="site-user">Olá, ${esc(S.me.name)}</span></header><div class="site-body" id="siteBody"></div>`;
        h = appById(site.app).render(page.querySelector('#siteBody'), sub) || {};
      }
      page.scrollTop = st.scroll[tab.site] || 0;
      const side = page.querySelector('.shop-side');
      if (side) side.scrollTop = sideTop;
      page.addEventListener('scroll', () => { st.scroll[tab.site] = page.scrollTop; }, { passive: true });

      const go = (key, bad = null) => {
        if (key === tab.site && !bad && !tab.bad) { page.scrollTop = 0; return; }
        tab.back.push({ site: tab.site, bad: tab.bad });
        tab.fwd = [];
        tab.site = key; tab.bad = bad;
        ctx.rerender();
      };
      const navigate = raw => {
        const v = raw.trim().toLowerCase().replace(/^https?:\/\//, '');
        if (!v) return;
        const found = Object.entries(SITES).find(([k, s]) => k !== 'home' && (v.startsWith(s.url.split('/')[0]) || s.url.split('/')[0].replace('www.', '').startsWith(v) || s.title.toLowerCase().includes(v)));
        if (found) go(found[0]); else go('home', raw.trim());
      };
      const urlI = el.querySelector('#brUrl');
      urlI.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') navigate(urlI.value); });
      urlI.addEventListener('focus', () => urlI.select());
      const search = el.querySelector('#brSearch');
      if (search) search.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); navigate(search.value); } });
      const fm = el.querySelector('[data-form="search"]');
      if (fm) fm.addEventListener('submit', e => e.preventDefault());
      return {
        ...h,
        go: d => go(d.site),
        brtab: (d, t, e) => { if (e.target.closest('.br-x')) return; st.cur = +d.i; ctx.rerender(); },
        brclose: d => {
          sfx('click');
          st.tabs.splice(+d.i, 1);
          if (!st.tabs.length) st.tabs.push({ site: 'home', back: [], fwd: [] });
          st.cur = Math.min(st.cur, st.tabs.length - 1);
          ctx.rerender();
        },
        brnew: () => { st.tabs.push({ site: 'home', back: [], fwd: [] }); st.cur = st.tabs.length - 1; ctx.rerender(); },
        brback: () => { const p = tab.back.pop(); if (p) { tab.fwd.push({ site: tab.site, bad: tab.bad }); tab.site = p.site; tab.bad = p.bad; ctx.rerender(); } },
        brfwd: () => { const p = tab.fwd.pop(); if (p) { tab.back.push({ site: tab.site, bad: tab.bad }); tab.site = p.site; tab.bad = p.bad; ctx.rerender(); } },
        brreload: () => ctx.rerender(),
      };
    },
    tick(ctx) {
      const t = ctx.state.tabs && ctx.state.tabs[ctx.state.cur];
      const s = t && SITES[t.site];
      if (!s) return false;
      if (s.store) return !!storeTick({ state: ctx.state.sites[t.site] || {} });
      const app = s.app && appById(s.app);
      return !!(app && app.tick && app.tick({ pc: ctx.pc, state: ctx.state.sites[t.site] || {} }));
    },
  };
}
void BRANDS;
