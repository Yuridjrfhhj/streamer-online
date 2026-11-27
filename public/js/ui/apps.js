// Aplicativos do computador e do celular (renderização + ações).
import { G, S, on, emit, settings, saveSettings, gameMinute } from '../core.js';
import { net } from '../net.js';
import { esc, act, toast, ui, confirmBox, promptBox, partnerBarsHtml } from './ui.js';
import { catalogHtml, buyHandler, catalogHandlers } from './store.js';
import { makeBrowserApp } from './browser.js';
import { studioApp } from './studio.js';
import { itemInfo, chooseFromBag } from './inventory.js';
import { sfx } from '../audio.js';
import { ITEMS, CATEGORIES } from '/shared/items.js';
import { GAMES, GAME_BY_ID, GENRES } from '/shared/games.js';
import { PROGRAMS, PROGRAM_BY_ID, OS_GB } from '/shared/software.js';
import { appIcon } from './icons.js';
import { HOUSES, WALL_COLORS, FLOOR_STYLES, NET_PLANS, CARS, CAR_COLORS, SPONSORS, ACHIEVEMENTS, RULES, SHOPS } from '/shared/data.js';
import { pcStats, setupFor, decorScore, gamePerf, miningStats, money, moneyShort, compact, clock, itemValue, COIN_PER_MH_MINUTE, loanLimitFor, channelRank, monitorSpecLine, netFactor, downloadSeconds, gameReq, gameTechText, techFor, techText, fpsFor, autoQuality, QUALITY as GFX_Q, monitorDef } from '/shared/logic.js';
import { PLOTS, ROADS, BUILDINGS, PARKS, plotToWorld } from '/shared/city.js';
import { liveDashboardHtml, liveHandlers, openWatch } from './live.js';

// ---------------------------------------------------------------- utilidades
const tabs = (ctx, list, key = 'tab') => {
  if (!ctx.state[key] || !list.some(t => t[0] === ctx.state[key])) ctx.state[key] = list[0][0];
  return `<div class="tabs">${list.map(([id, label]) => `<div class="tab ${ctx.state[key] === id ? 'on' : ''}" data-act="tab" data-k="${key}" data-v="${id}">${label}</div>`).join('')}</div>`;
};
const tabHandler = ctx => d => { ctx.state[d.k] = d.v; ctx.rerender(); };
const myPc = ctx => (ctx.pc ? S.me.placed.find(x => x.uid === ctx.pc) : null);
const billName = x => (x.from !== undefined && x.from !== x.day ? `Contas dos dias ${x.from + 1} a ${x.day + 1}` : `Contas do dia ${x.day + 1}`);
const trendChip = id => (S.trends.hot.includes(id) ? '<span class="chip hot">🔥 Em alta</span>' : S.trends.cold.includes(id) ? '<span class="chip cold">❄️ Em baixa</span>' : '');
export function qualityLabel(q) {
  const stars = Math.max(1, Math.min(5, Math.round(q * 4)));
  return `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} ${Math.round(q * 100)}%`;
}

// ---------------------------------------------------------------- catálogo das lojas (ver store.js)
export { catalogHtml, buyHandler };

export function sellHtml(rate, where) {
  const items = S.me.inv.filter(it => !['food', 'drink'].includes(ITEMS[it.id].cat));
  return `<div class="muted small" style="margin-bottom:10px">Pagamos ${Math.round(rate * 100)}% do valor de novo. Peças de clientes não podem ser vendidas.</div>
    <div class="list">${items.map(it => { const def = ITEMS[it.id]; const v = Math.floor(itemValue(it) * rate); return `<div class="li"><span class="ic">${def.icon}</span><div class="grow"><div class="t">${esc(def.name)}${it.d && it.d.broken ? ' <span class="bad">(defeito)</span>' : ''}</div><div class="small muted">${esc(itemInfo(def))}</div></div><b class="good">${money(v)}</b><button class="btn small" data-act="sell" data-uid="${it.uid}" data-where="${where}" ${it.d && it.d.cl ? 'disabled' : ''}>Vender</button></div>`; }).join('') || '<div class="empty">Nada para vender na mochila.</div>'}</div>`;
}
export const sellHandler = d => act(net.call('sell', { uid: d.uid, where: d.where }), r => `Vendido por ${money(r)}!`).then(r => r !== undefined && sfx('cash'));

// ---------------------------------------------------------------- apps
const APPS = [];
const def = a => { APPS.push(a); return a; };

def({
  id: 'streamhub', name: 'StreamHub', icon: '🎥', color: '#9146ff', where: ['pc', 'phone'], events: ['lives', 'lb'], 
  render(el, ctx) {
    const me = S.me;
    const showLive = ctx.where === 'phone' && me.liveOn;
    const t = tabs(ctx, [...(showLive ? [['live', '🔴 Minha live']] : []), ['lives', `📺 Ao vivo (${S.lives.filter(l => l.id !== S.myId).length})`], ['canal', '💜 Meu canal'], ['rank', '🏆 Ranking'], ['ach', '🎖️ Conquistas']]);
    let body = '';
    const tab = ctx.state.tab;
    const h = { tab: tabHandler(ctx) };
    if (tab === 'live') {
      body = liveDashboardHtml();
      Object.assign(h, liveHandlers());
    } else if (tab === 'lives') {
      const lives = S.lives.filter(l => l.id !== S.myId);
      body = lives.length ? `<div class="list">${lives.map(l => `<div class="li"><span class="ic">🔴</span><div class="grow"><div class="t">${esc(l.name)} — ${esc(l.title)}</div>
        <div class="small muted">${esc(GAME_BY_ID[l.game]?.name || '')} • ${compact(l.v)} espectadores • ${compact(l.f)} seguidores${l.srv ? ` • Servidor ${l.srv}` : ''}</div></div>
        <button class="btn small primary" data-act="watch" data-id="${l.id}">Assistir</button></div>`).join('')}</div>`
        : '<div class="empty">Ninguém ao vivo agora, em nenhum servidor. Para transmitir, abra o <b>Estúdio Live</b> no seu PC. 🎥</div>';
      h.watch = d => openWatch(d.id);
    } else if (tab === 'canal') {
      const c = me.ch;
      body = `<div class="stat-row">
        <div class="stat"><div class="l">Seguidores</div><div class="v">${compact(c.followers)}</div></div>
        <div class="stat"><div class="l">Inscritos</div><div class="v">${compact(c.subs)}</div></div>
        <div class="stat"><div class="l">Status</div><div class="v ${c.partner ? 'good' : ''}" style="font-size:16px">${c.partner ? '✔ Parceiro' : channelRank(c)}</div></div>
        <div class="stat"><div class="l">Recorde</div><div class="v">${compact(c.peak)} 👁</div></div>
        <div class="stat"><div class="l">Lives</div><div class="v">${c.streams}</div></div>
        <div class="stat"><div class="l">Horas ao vivo</div><div class="v">${(c.minutes / 60).toFixed(1)}h</div></div>
        <div class="stat"><div class="l">Doações</div><div class="v">${moneyShort(c.donations)}</div></div>
        <div class="stat"><div class="l">Ganhos</div><div class="v">${moneyShort(c.earned)}</div></div></div>
        ${c.partner ? '' : partnerBarsHtml(c, me.liveOn && S.live ? S.live.sec * 1000 / S.msPerMin : 0)}
        <div class="muted small" style="margin-bottom:8px">Afiliados (${RULES.affiliateFollowers} seguidores) liberam inscrições e anúncios recebendo ${Math.round(RULES.affiliateShare * 100)}%. Parceiros recebem tudo. Inscritos pagam uma renda diária, e alguns cancelam por dia.</div>
        <h3>Últimas lives</h3><div class="list">${(c.history || []).map(s => `<div class="li"><span class="ic">🎮</span><div class="grow"><div class="t">${esc(GAME_BY_ID[s.game]?.name || s.game)} <span class="muted small">dia ${s.day}</span></div>
          <div class="small muted">${Math.floor(s.minutes / 60)}h${String(s.minutes % 60).padStart(2, '0')} • pico ${s.peak} 👁 • +${s.f} seguidores • +${s.s} inscritos${s.raid ? ` • raid para ${esc(s.raid)}` : ''}</div></div>
          <b class="good">${money(s.d + s.ads + (s.sm ?? s.s * RULES.subPay) + (s.sponsor || 0))}</b></div>`).join('') || '<div class="empty">Você ainda não fez nenhuma live.</div>'}</div>`;
    } else if (tab === 'ach') body = achievementsHtml();
    else body = rankingHtml();
    el.innerHTML = t + body;
    return h;
  },
});

function achievementsHtml() {
  const got = ACHIEVEMENTS.filter(a => S.me.ach[a.id] === 2).length;
  return `<p class="muted">${got}/${ACHIEVEMENTS.length} conquistas desbloqueadas.</p><div class="grid">${ACHIEVEMENTS.map(a => { const ok = S.me.ach[a.id] === 2; return `<div class="card ${ok ? 'sel' : 'disabled'}"><div class="ic">${ok ? '🏆' : '🔒'}</div><div class="nm">${esc(a.name)}</div><div class="ds">${esc(a.desc)}</div><div class="pr">+${money(a.reward)}${a.plaque ? ' + placa' : ''}</div></div>`; }).join('')}</div>`;
}

export function rankingHtml() {
  return `<div class="list">${(S.lb || []).map((p, i) => `<div class="li"><b style="width:34px;font-size:18px;color:${['#ffd166', '#d9dde3', '#e0a46b'][i] || '#9a92c9'}">${i + 1}º</b>
    <div class="grow"><div class="t">${esc(p.name)} ${p.live ? '<span class="chip live">AO VIVO</span>' : ''} ${p.on ? '<span class="chip ok">online</span>' : ''}</div>
    <div class="small muted">${compact(p.s)} inscritos</div></div><b>${compact(p.f)} 💜</b></div>`).join('') || '<div class="empty">Ninguém no ranking ainda.</div>'}</div>`;
}

def({
  id: 'desapega', name: 'Desapega', icon: '♻️', color: '#0e9f8e', where: ['web'],
  render(el) {
    el.innerHTML = sellHtml(RULES.onlineSellRate, 'online');
    return { sell: sellHandler };
  },
});

const GENRE_ICON = { fps: '🎯', br: '🪂', horror: '👻', rpg: '⚔️', racing: '🏎️', sports: '⚽', moba: '🛡️', sandbox: '⛏️', platformer: '🍄', cards: '🃏', fighting: '🥊', sim: '✈️', party: '🎉', farm: '🌾', openworld: '🌆', fishing: '🎣', obstacle: '🤸', tanks: '🛡️', extreme: '🏂', space: '🚀' };
function gameArt(g, big = false) {
  return `<div class="vp-art ${big ? 'big' : ''}" style="--c:${g.color}"><span class="vp-gi">${GENRE_ICON[g.genre] || '🎮'}</span><b>${esc(g.name)}</b>${g.engine === '3d' ? '<em>3D</em>' : ''}</div>`;
}
const stars = p => '★'.repeat(Math.max(1, Math.round(p * 5)));

def({
  id: 'vapor', name: 'Vapor', icon: '🎮', color: '#1b2838', where: ['pc', 'phone'], noPad: true, win: { w: 1180, h: 760 },
  render(el, ctx) {
    const st = ctx.state;
    if (!['store', 'lib', 'prev'].includes(st.tab)) st.tab = 'store';
    const pc = myPc(ctx);
    const stats = pc ? pcStats(pc) : null;
    const ins = pc && pc.d.installing;
    const owned = GAMES.filter(g => S.me.games.includes(g.id));
    const head = `<header class="vp-head"><b class="vp-logo">VAPOR</b>
      <nav><button class="${st.tab === 'store' ? 'on' : ''}" data-act="vt" data-v="store">LOJA</button><button class="${st.tab === 'lib' ? 'on' : ''}" data-act="vt" data-v="lib">BIBLIOTECA <small>${owned.length}</small></button></nav>
      <span class="grow"></span><span class="vp-bal">${money(S.me.money)}</span><span class="vp-user">${esc(S.me.name)}</span></header>`;
    const installBar = ins ? `<div class="vp-dl">⬇️ Baixando <b>${esc(GAME_BY_ID[ins.g].name)}</b><div class="hype"><i style="width:${Math.min(99, (Date.now() + (S.skew || 0) - ins.t0) / ins.dur * 100)}%"></i></div></div>` : '';
    const detail = g => {
      const has = S.me.games.includes(g.id);
      const installed = pc && pc.d.games && pc.d.games[g.id];
      const pf = stats && stats.complete ? gamePerf(stats, g) : null;
      const R = gameReq(g);
      const freeGb = stats ? stats.storage - stats.used + (installed ? g.size : 0) : 0;
      // três degraus: abre, 30 FPS e 60 FPS. No seu PC: dourado chega nos 60, verde nos 30, amarelo só abre, vermelho não abre
      const rq = (lbl, txt, val, mine, mineTxt) => `<tr><td>${lbl}</td>${txt.map(t => `<td>${esc(String(t || '—'))}</td>`).join('')}${stats ? `<td class="${mine >= val[2] ? 'gold' : mine >= val[1] ? 'good' : mine >= val[0] ? 'warn' : 'bad'}">${esc(mineTxt || '—')}</td>` : ''}</tr>`;
      const gbTxt = v => String(Math.round(v * 10) / 10).replace('.', ',') + ' GB';
      const T = stats ? techFor(stats, g) : null;
      let mineChip = '';
      if (pf && pf.f <= 0) mineChip = `<span class="chip" style="color:${pf.color}">No seu PC: não roda</span>`;
      else if (pf) {
        // na resolução do monitor que está ligado neste PC, como dentro do jogo
        const res = monitorDef(setupFor(S.me.placed, pc).monId).res;
        const aq = autoQuality(stats, g, { res, hz: 999 }), fi = fpsFor(stats, g, { res, q: aq, hz: 999 }), v = Math.round(fi.raw);
        const who = { gpu: 'a placa de vídeo', vram: 'a memória de vídeo', cpu: 'o processador', cores: 'os núcleos do processador' }[fi.by];
        mineChip = `<span class="chip" style="color:${v >= 55 ? '#9ccc65' : v >= 30 ? '#ffee58' : v >= 20 ? '#ffab40' : '#ff5252'}">No seu PC: uns ${v} FPS no ${GFX_Q[aq].name} (${res[0]}×${res[1]})</span>${who ? `<span class="small muted">quem segura é ${who}</span>` : ''}`;
      }
      let btn;
      if (!has) btn = `<button class="btn vp-buy" data-act="buy" data-id="${g.id}">${g.price ? 'Comprar por ' + money(g.price) : 'Adicionar grátis'}</button>`;
      else if (!pc) btn = '<span class="chip ok">Na biblioteca. Instale pelo computador.</span>';
      else if (installed) btn = `${ctx.launch ? `<button class="btn vp-play" data-act="play" data-id="${g.id}" ${pf && pf.f <= 0 ? 'disabled' : ''}>▶ JOGAR</button>` : ''}<button class="btn small" data-act="uninstall" data-id="${g.id}">Desinstalar</button>`;
      else if (ins && ins.g === g.id) btn = '<span class="chip">Instalando...</span>';
      else btn = `<button class="btn vp-play" data-act="install" data-id="${g.id}">⬇ INSTALAR (${g.size} GB)</button>`;
      return `<div class="vp-detail">${gameArt(g, true)}
        <div class="vp-info"><h2>${esc(g.name)} ${trendChip(g.id)}</h2>
          <div class="muted small">${GENRES[g.genre]} • Popularidade ${stars(g.pop)}${g.engine === '3d' ? ' • <b class="gold">Jogo 3D de verdade</b>' : ''}</div>
          ${g.engine === '3d' ? `<p class="small">${esc(g.desc || '')} Os gráficos e o FPS dependem das peças do seu PC.</p>` : ''}
          <div class="row wrap vp-actions">${btn}${mineChip}</div>
          <table class="vp-req"><tr><th></th><th>Mínimo</th><th>30 FPS</th><th>60 FPS</th>${stats ? '<th>Seu PC</th>' : ''}</tr>
            ${rq('Processador', [R.min.cpuName, R.ok.cpuName, R.top.cpuName || 'nenhum sozinho'], [R.min.cpu, R.ok.cpu, R.top.cpu], stats && stats.cpu, pc && pc.d.parts.cpu && ITEMS[pc.d.parts.cpu.id].name)}
            ${rq('Núcleos', [Math.ceil(R.threads / 2), R.threads, R.threads], [Math.ceil(R.threads / 2), R.threads, R.threads], stats && stats.cores, stats && String(stats.cores))}
            ${rq('Placa de vídeo', [R.min.gpuName, R.ok.gpuName, R.top.gpuName || 'só com DLSZ ou FSZ'], [R.min.gpu, R.ok.gpu, R.top.gpu], stats && stats.gpu, stats && stats.igpu ? 'Vídeo integrado' : pc && pc.d.parts.gpu && ITEMS[pc.d.parts.gpu.id].name)}
            ${rq('Memória de vídeo', [gbTxt(R.vram * 0.6), gbTxt(R.vram), gbTxt(R.vram)], [R.vram * 0.6, R.vram, R.vram], stats && stats.vram, stats && stats.vram + ' GB')}
            ${rq('Memória', [R.min.ram + ' GB', R.ok.ram + ' GB', R.top.ram + ' GB'], [R.min.ram, R.ok.ram, R.top.ram], stats && stats.ram, stats && stats.ram + ' GB')}
            ${rq('Disco livre', [g.size + ' GB', g.size + ' GB', g.size >= 36 ? g.size + ' GB em SSD' : g.size + ' GB'], [g.size, g.size, g.size], stats && freeGb, stats && freeGb + ' GB')}</table>
          <div class="small muted" style="margin-top:6px">Mínimo: abre no gráfico Baixo, por volta de 20 FPS. 30 e 60 FPS: no Médio, em 1080p, sem upscaling.</div>
          ${gameTechText(g) ? `<div class="small muted" style="margin-top:6px">Tecnologias do jogo: <b>${gameTechText(g)}</b>${T ? ` <span class="${T.dlsz || T.fsz ? 'good' : 'warn'}">(no seu PC: ${techText(T) || 'nenhuma'})</span>` : ''}</div>` : ''}
          ${S.me.discs.includes(g.id) ? '<div class="small good">💿 Você tem o disco (instala rápido)</div>' : ''}</div></div>`;
    };
    let body;
    if (st.tab === 'prev' && GAME_BY_ID[st.sel]) {
      body = `<div class="vp-store"><button class="btn small" data-act="vt" data-v="store" style="margin-bottom:14px">‹ Voltar para a loja</button>${installBar}${detail(GAME_BY_ID[st.sel])}</div>`;
    } else if (st.tab === 'lib') {
      if (!st.sel || !owned.some(g => g.id === st.sel)) st.sel = (owned.find(g => g.engine === '3d' && pc && pc.d.games && pc.d.games[g.id]) || owned.find(g => pc && pc.d.games && pc.d.games[g.id]) || owned[0] || {}).id;
      const sel = GAME_BY_ID[st.sel];
      body = `<div class="vp-lib"><aside data-sc="lib">${owned.map(g => { const inst = pc && pc.d.games && pc.d.games[g.id]; return `<button class="vp-li ${g.id === st.sel ? 'on' : ''} ${inst ? '' : 'off'}" data-act="sel" data-id="${g.id}"><i style="background:${g.color}"></i>${esc(g.name)}${inst ? '' : ' <small>não instalado</small>'}</button>`; }).join('') || '<div class="empty">Nenhum jogo ainda.</div>'}</aside>
        <main data-sc="det">${installBar}${sel ? detail(sel) : '<div class="empty">Compre seu primeiro jogo na loja.</div>'}</main></div>`;
    } else {
      const heroes = GAMES.filter(g => g.engine === '3d');
      body = `<div class="vp-store">${installBar}
        <div class="vp-heroes">${heroes.map(g => `<button class="vp-hero" data-act="open" data-id="${g.id}" style="--c:${g.color}"><div><small>JOGO 3D</small><h2>${esc(g.name)}</h2><p>${esc(g.desc || '')}</p></div><span>${S.me.games.includes(g.id) ? 'NA BIBLIOTECA' : g.price ? money(g.price) : 'GRÁTIS'}</span></button>`).join('')}</div>
        <div class="vp-grid">${GAMES.map(g => { const has = S.me.games.includes(g.id); return `<button class="vp-card" data-act="open" data-id="${g.id}">${gameArt(g)}<div class="vp-c"><span class="small muted">${GENRES[g.genre]}</span><span class="vp-p">${has ? '✔ Na biblioteca' : g.price ? money(g.price) : 'Grátis'}</span></div><div class="vp-c vp-tr">${trendChip(g.id)}</div></button>`; }).join('')}</div></div>`;
    }
    el.innerHTML = `<div class="vp">${head}<div class="vp-body" data-sc="body">${body}</div></div>`;
    return {
      vt: d => { st.tab = d.v; ctx.rerender(); },
      sel: d => { st.sel = d.id; ctx.rerender(); },
      open: d => { st.sel = d.id; st.tab = S.me.games.includes(d.id) ? 'lib' : 'prev'; ctx.rerender(); },
      buy: d => act(net.call('buyGame', { gameId: d.id }), `🎮 ${GAME_BY_ID[d.id].name} adicionado à biblioteca!`).then(r => { if (r) { st.tab = 'lib'; st.sel = d.id; ctx.rerender(); } }),
      install: d => act(net.call('gameInstall', { pc: ctx.pc, gameId: d.id }), s => `⬇️ Instalando... (~${s}s)`, 'info'),
      uninstall: d => act(net.call('gameUninstall', { pc: ctx.pc, gameId: d.id }), 'Jogo desinstalado.', 'info'),
      play: d => ctx.launch && ctx.launch(d.id),
    };
  },
  tick(ctx) { const pc = myPc(ctx); return !!(pc && pc.d.installing); },
});

def({
  id: 'bank', name: 'Banco', icon: '🏦', color: '#1f8a4c', where: ['pc', 'phone'],
  render(el, ctx) {
    const b = S.me.bank;
    const pend = b.bills.filter(x => !x.paid);
    const day = Math.floor(gameMinute() / 1440);
    const t = tabs(ctx, [['conta', '💳 Conta'], ['contas', `🧾 Contas${pend.length ? ` (${pend.length})` : ''}`], ['emprestimo', '🤝 Empréstimo'], ['pix', '💸 PIX'], ['extrato', '📄 Extrato']]);
    let body = '';
    const tab = ctx.state.tab;
    if (tab === 'conta') {
      const acc = b.acc;
      body = `<div class="stat-row"><div class="stat"><div class="l">Saldo</div><div class="v good">${money(S.me.money)}</div></div>
        <div class="stat"><div class="l">Contas pendentes</div><div class="v ${pend.length ? 'warn' : ''}">${money(pend.reduce((a, x) => a + x.total, 0))}</div></div>
        <div class="stat"><div class="l">Próxima conta (até agora)</div><div class="v">${money(acc.rent + acc.net + acc.power)}</div><div class="small muted">aluguel ${money(acc.rent)} • internet ${money(acc.net)} • luz ${money(acc.power)}</div></div></div>
        ${b.cut ? '<div class="hint bad" style="margin-bottom:10px">⚡ Energia e internet CORTADAS! Pague as contas atrasadas.</div>' : ''}
        <div class="li"><div class="grow"><div class="t">Débito automático</div><div class="small muted">Paga as contas sozinho quando elas chegam (se tiver saldo).</div></div><button class="btn small ${b.autopay ? 'good' : ''}" data-act="autopay">${b.autopay ? 'Ligado' : 'Desligado'}</button></div>
        <div class="small muted" style="margin-top:10px">As contas chegam a cada ${RULES.billEveryDays} dias do jogo e só contam o tempo em que você está online. Vencem ${RULES.billDueDays} dias depois de chegar.</div>`;
    } else if (tab === 'contas') {
      body = `${pend.length > 1 ? '<button class="btn primary" data-act="payall" style="margin-bottom:10px">Pagar todas</button>' : ''}<div class="list">${b.bills.map(x => `<div class="li"><span class="ic">${x.paid ? '✅' : x.due < day ? '🔴' : '🧾'}</span>
        <div class="grow"><div class="t">${billName(x)} <span class="muted small">${x.paid ? 'paga' : x.due < day ? 'ATRASADA' : `vence no dia ${x.due + 1}`}</span></div>
        <div class="small muted">Aluguel ${money(x.items.rent)} • Internet ${money(x.items.net)} • Luz ${money(x.items.power)}${x.items.loan ? ` • Empréstimo ${money(x.items.loan)}` : ''}</div></div>
        <b>${money(x.total)}</b>${x.paid ? '' : `<button class="btn small primary" data-act="pay" data-id="${x.id}">Pagar</button>`}</div>`).join('') || '<div class="empty">Nenhuma conta ainda.</div>'}</div>`;
    } else if (tab === 'emprestimo') {
      const limit = loanLimitFor(S.me.ch.followers);
      body = b.loan ? `<div class="stat-row"><div class="stat"><div class="l">Falta pagar</div><div class="v warn">${money(b.loan.left)}</div></div><div class="stat"><div class="l">Parcela</div><div class="v">${money(b.loan.daily)}</div></div></div>
          <button class="btn primary" data-act="payloan">Adiantar pagamento</button><div class="small muted" style="margin-top:8px">A parcela entra em cada conta, a cada ${RULES.billEveryDays} dias.</div>`
        : `<p>Seu limite: <b class="good">${money(limit)}</b> (cresce com seus seguidores). Juros de ${Math.round(RULES.loanInterest * 100)}%, pago em 10 parcelas junto com as contas (a cada ${RULES.billEveryDays} dias).</p>
          <button class="btn primary" data-act="loan">Pegar empréstimo</button>`;
    } else if (tab === 'pix') {
      const others = [...new Set([...S.lb.map(p => p.name), ...[...S.players.values()].map(p => p.name)])].filter(n => n !== S.me.name);
      body = `<p class="muted">Transfira dinheiro na hora para qualquer jogador, de qualquer servidor.</p>
        <label class="muted small">Nome de quem vai receber</label><input class="input" id="pixTo" list="pixNames" maxlength="16" style="margin:6px 0 10px"><datalist id="pixNames">${others.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        <label class="muted small">Valor (R$)</label><input class="input" id="pixAmt" type="number" min="1" value="50" style="margin:6px 0 12px">
        <button class="btn primary" data-act="pix">Enviar PIX</button>`;
    } else {
      body = `<div class="list">${b.tx.map(x => `<div class="li" style="padding:7px 10px"><div class="grow">${esc(x.d)} <span class="muted small">dia ${clock(x.m).day} ${clock(x.m).str}</span></div><b class="${x.v >= 0 ? 'good' : 'bad'}">${x.v >= 0 ? '+' : ''}${money(x.v)}</b></div>`).join('') || '<div class="empty">Sem movimentações.</div>'}</div>`;
    }
    el.innerHTML = t + body;
    return {
      tab: tabHandler(ctx),
      autopay: () => act(net.call('autopay', { on: !b.autopay })),
      pay: d => act(net.call('payBill', { id: d.id }), 'Conta paga! ✅').then(r => r && sfx('cash')),
      payall: () => act(net.call('payAll'), n => `${n} conta(s) paga(s)!`),
      loan: async () => {
        const limit = loanLimitFor(S.me.ch.followers);
        const v = await promptBox('Empréstimo', [{ label: `Valor (até ${money(limit)})`, type: 'number', value: Math.min(1000, limit), min: 100, max: limit }], 'Pegar');
        if (v) act(net.call('loan', { amount: +v[0] }), r => `💰 ${money(r)} na conta!`);
      },
      payloan: async () => {
        const v = await promptBox('Adiantar pagamento', [{ label: `Valor (falta ${money(b.loan.left)})`, type: 'number', value: Math.min(S.me.money, b.loan.left).toFixed(2) }], 'Pagar');
        if (v) act(net.call('payLoan', { amount: +v[0] }), 'Pagamento feito!');
      },
      pix: () => act(net.call('pix', { to: document.getElementById('pixTo').value, amount: +document.getElementById('pixAmt').value }), '💸 PIX enviado!').then(r => r && sfx('cash')),
    };
  },
});

def({
  id: 'crypto', name: 'CriptoBolsa', icon: '📈', color: '#f7931a', where: ['pc', 'phone'], events: ['crypto'],
  render(el, ctx) {
    const c = S.me.crypto;
    const price = S.crypto.price;
    const hist = S.crypto.hist || [];
    const first = hist[0] || price;
    const ch = (price / first - 1) * 100;
    const ms = miningStats(S.me.placed);
    const pc = myPc(ctx);
    const pcHash = c.pcMine ? (() => { const p = S.me.placed.find(x => x.uid === c.pcMine); const s = p && pcStats(p); return s && s.complete ? s.hash : 0; })() : 0;
    const mh = ms.mh + pcHash;
    el.innerHTML = `<div class="stat-row">
        <div class="stat"><div class="l">StreamCoin (STC)</div><div class="v">${money(price)}</div><div class="small ${ch >= 0 ? 'good' : 'bad'}">${ch >= 0 ? '▲' : '▼'} ${ch.toFixed(1)}% em 24h</div></div>
        <div class="stat"><div class="l">Sua carteira</div><div class="v">${c.coins.toFixed(4)} STC</div><div class="small muted">≈ ${money(c.coins * price)}</div></div>
        <div class="stat"><div class="l">Mineração</div><div class="v">${mh} MH/s</div><div class="small muted">≈ ${(mh * COIN_PER_MH_MINUTE * RULES.miningMult * 1440).toFixed(3)} STC/dia</div></div></div>
      <canvas class="chart" id="cryptoChart" width="900" height="220"></canvas>
      <div class="row wrap" style="margin:12px 0">
        <input class="input" id="stcAmt" type="number" step="0.01" min="0.0001" value="${Math.max(0.01, Math.floor(c.coins * 100) / 100) || 0.1}" style="width:150px">
        <button class="btn good" data-act="buy">Comprar STC</button><button class="btn danger" data-act="sell">Vender STC</button><button class="btn" data-act="sellall" ${c.coins > 0 ? '' : 'disabled'}>Vender tudo</button>
        <span class="small muted">Taxa de ${Math.round(RULES.cryptoFee * 100)}% por operação. O preço é o mesmo para todos os jogadores!</span></div>
      <div class="sep"></div>
      <h3>⛏️ Equipamentos</h3>
      <div class="small muted">Rigs ligados: ${ms.devices} • Consumo: ${ms.watts}W ${ctx.where === 'pc' && pc ? '' : ''}</div>
      ${ctx.where === 'pc' && pc ? `<div class="li" style="margin-top:8px"><div class="grow"><div class="t">Minerar com este PC quando não estiver em live</div><div class="small muted">Usa a placa de vídeo do PC (${pcStats(pc).hash} MH/s). Gasta energia.</div></div>
        <button class="btn small ${c.pcMine === pc.uid ? 'good' : ''}" data-act="pcmine">${c.pcMine === pc.uid ? 'Minerando' : 'Desligado'}</button></div>` : ''}
      <div class="small muted" style="margin-top:8px">Compre um <b>Rig de Mineração</b> ou uma <b>ASIC</b> na TechMania para minerar enquanto estiver online. Confira a conta de luz: minerar gasta muita energia.</div>`;
    drawChart(el.querySelector('#cryptoChart'), hist);
    const amt = () => +el.querySelector('#stcAmt').value;
    return {
      buy: () => act(net.call('cryptoTrade', { side: 'buy', amount: amt() }), 'Compra feita! 📈'),
      sell: () => act(net.call('cryptoTrade', { side: 'sell', amount: amt() }), 'Venda feita! 💰').then(r => r && sfx('cash')),
      sellall: () => act(net.call('cryptoTrade', { side: 'sell', amount: c.coins }), 'Vendeu tudo! 💰').then(r => r && sfx('cash')),
      pcmine: () => act(net.call('pcMine', { pc: c.pcMine === pc.uid ? null : pc.uid })),
    };
  },
});

function drawChart(cv, hist) {
  if (!cv || hist.length < 2) return;
  const x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.clearRect(0, 0, w, h);
  const mn = Math.min(...hist), mx = Math.max(...hist), pad = 14;
  const X = i => pad + i / (hist.length - 1) * (w - pad * 2), Y = v => h - pad - (v - mn) / Math.max(1e-6, mx - mn) * (h - pad * 2);
  const up = hist[hist.length - 1] >= hist[0];
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, up ? 'rgba(61,220,132,0.35)' : 'rgba(255,90,106,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.beginPath(); x.moveTo(X(0), h - pad);
  hist.forEach((v, i) => x.lineTo(X(i), Y(v)));
  x.lineTo(X(hist.length - 1), h - pad); x.fillStyle = g; x.fill();
  x.beginPath(); hist.forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))));
  x.strokeStyle = up ? '#3ddc84' : '#ff5a6a'; x.lineWidth = 2.5; x.stroke();
  x.fillStyle = '#a9a3c7'; x.font = '12px Segoe UI';
  x.fillText(money(mx), 6, 14); x.fillText(money(mn), 6, h - 4); x.textAlign = 'right'; x.fillText('últimas 24h do jogo', w - 8, 14);
}

def({
  id: 'jobs', name: 'Serviços PC', icon: '🛠️', color: '#00a8e8', where: ['pc', 'phone'],
  render(el, ctx) {
    const J = S.me.jobs;
    const day = Math.floor(gameMinute() / 1440);
    el.innerHTML = `<p class="muted">Monte PCs sob encomenda e conserte computadores de clientes. Compre as peças, monte na mochila ou numa bancada e entregue aqui. Você pode ter até 3 serviços ao mesmo tempo e chegam ${RULES.jobOffersPerDay} pedidos novos por dia.</p>
      <h3>Em andamento (${J.active.length}/3)</h3>
      <div class="list">${J.active.map(j => `<div class="li"><span class="ic">${j.type === 'repair' ? '🔧' : '🖥️'}</span><div class="grow">
          <div class="t">${esc(j.client)} <span class="chip">${j.type === 'repair' ? 'Conserto' : 'Montagem'}</span> <span class="small ${j.due <= day ? 'bad' : 'muted'}">prazo: dia ${j.due + 1}</span></div>
          <div class="small">"${esc(j.text)}"</div>
          ${j.type === 'build' ? `<div class="small muted">Requisitos: CPU ${j.req.cpu}+ • GPU ${j.req.gpu}+ • RAM ${j.req.ram}GB+ • Disco ${j.req.sto}GB+ • custo estimado das peças ${money(j.est)}</div>` : '<div class="small muted">O PC do cliente está na sua mochila. Abra o gabinete, ache a peça com defeito e troque.</div>'}
        </div><b class="good">${money(j.pay)}</b><button class="btn small good" data-act="deliver" data-id="${j.id}">Entregar</button><button class="btn small danger" data-act="cancel" data-id="${j.id}">✕</button></div>`).join('') || '<div class="empty">Nenhum serviço aceito.</div>'}</div>
      <div class="sep"></div><h3>Pedidos disponíveis</h3>
      <div class="list">${J.offers.map(j => `<div class="li"><span class="ic">${j.type === 'repair' ? '🔧' : '🖥️'}</span><div class="grow">
          <div class="t">${esc(j.client)} <span class="chip">${j.type === 'repair' ? 'Conserto' : 'Montagem'}</span></div><div class="small">"${esc(j.text)}"</div>
          ${j.type === 'build' ? `<div class="small muted">CPU ${j.req.cpu}+ • GPU ${j.req.gpu}+ • RAM ${j.req.ram}GB+ • Disco ${j.req.sto}GB+ • peças ≈ ${money(j.est)}</div>` : `<div class="small muted">Prazo: ${j.due - day + 1} dia(s)</div>`}
        </div><b class="good">${money(j.pay)}</b><button class="btn small primary" data-act="accept" data-id="${j.id}">Aceitar</button></div>`).join('') || '<div class="empty">Nenhum pedido novo hoje. Volte amanhã!</div>'}</div>
      <div class="small muted" style="margin-top:8px">Novos pedidos chegam todo dia. Tendo uma <b>Bancada de Montagem</b> em casa você recebe +3%.</div>`;
    return {
      accept: d => act(net.call('jobAccept', { id: d.id }), r => r === 'repair' ? '🔧 O PC do cliente foi para a sua mochila!' : '🖥️ Pedido aceito! Monte um PC que atenda os requisitos.'),
      cancel: async d => { if (await confirmBox('Cancelar este serviço? O cliente leva o PC e as peças dele de volta.', 'Cancelar serviço', true)) act(net.call('jobCancel', { id: d.id }), 'Serviço cancelado.', 'info'); },
      deliver: async d => {
        const j = J.active.find(x => x.id === d.id);
        if (j.type === 'build') {
          const it = await chooseFromBag('Qual PC você vai entregar?', x => ITEMS[x.id].cat === 'case' && !J.active.some(k => k.caseUid === x.uid), 'Monte o PC num gabinete e deixe-o na mochila (guarde com G se estiver na casa).');
          if (!it) return;
          act(net.call('jobDeliver', { id: d.id, pc: it.uid }), r => `✅ PC entregue! +${money(r)}`).then(r => r && sfx('cash'));
        } else act(net.call('jobDeliver', { id: d.id }), r => `✅ Conserto entregue! +${money(r)}`).then(r => r && sfx('cash'));
      },
    };
  },
});

def({
  id: 'sponsor', name: 'Patrocínios', icon: '🤝', color: '#e91e63', where: ['pc', 'phone'],
  render(el) {
    const sp = S.me.sponsor.active;
    const F = S.me.ch.followers;
    el.innerHTML = (sp ? `<div class="hint" style="margin-bottom:14px"><b>Contrato ativo: ${esc(sp.name)}</b><br>Paga ${money(sp.perMin)} por minuto de live • faltam ${Math.ceil(sp.left / 60)}h de live • já ganhou ${money(sp.earned || 0)}
        <div class="hype" style="margin-top:8px"><i style="width:${(1 - sp.left / sp.total) * 100}%"></i></div><button class="btn small danger" data-act="cancel">Encerrar contrato</button></div>` : '<p class="muted">Marcas pagam 40% do bônus na assinatura, um valor por minuto de live e o resto do bônus quando o contrato termina. Só um contrato por vez, e a mesma marca só volta a fechar depois de ${RULES.sponsorCooldownDays} dias.</p>') +
      `<div class="grid">${SPONSORS.map(s => `<div class="card ${F < s.min ? 'disabled' : ''}"><div class="ic" style="color:${s.color}">●</div><div class="nm">${esc(s.name)}</div>
        <div class="ds">Bônus: <b class="good">${money(s.bonus)}</b><br>${money(s.perMin)}/min de live por ${s.minutes / 60}h<br>Exige ${compact(s.min)} seguidores</div>
        <button class="btn small ${F >= s.min ? 'primary' : ''}" data-act="accept" data-id="${s.id}" ${F < s.min || sp ? 'disabled' : ''}>${F < s.min ? '🔒 Bloqueado' : 'Assinar'}</button></div>`).join('')}</div>`;
    return {
      accept: d => act(net.call('sponsorAccept', { id: d.id }), '🤝 Contrato assinado! O sinal já está na conta.').then(r => r && sfx('ach')),
      cancel: async () => { if (await confirmBox('Encerrar o contrato agora? Você perde o resto do bônus.', 'Encerrar', true)) act(net.call('sponsorCancel'), 'Contrato encerrado.', 'info'); },
    };
  },
});

def({
  id: 'house', name: 'Lar Doce Lar', icon: '🏠', color: '#00a08a', where: ['pc', 'phone'],
  render(el) {
    const H = S.me.house;
    const cur = HOUSES[H.tier], next = HOUSES[H.tier + 1];
    el.innerHTML = `<div class="stat-row"><div class="stat"><div class="l">Sua casa</div><div class="v">${cur.name}</div><div class="small muted">Lote ${S.me.plot + 1} • ${money(cur.daily)} por conta, a cada ${RULES.billEveryDays} dias</div></div>
        <div class="stat"><div class="l">Porta</div><div class="v">${H.locked ? '🔒 Trancada' : '🔓 Aberta'}</div><button class="btn small" data-act="lock">${H.locked ? 'Destrancar' : 'Trancar'}</button></div></div>
      <h3>Reformas</h3>
      ${next ? `<div class="li"><span class="ic">🏗️</span><div class="grow"><div class="t">${next.name}</div><div class="small muted">${esc(next.desc)} • ${money(next.daily)} por conta</div></div><b class="good">${money(next.price)}</b><button class="btn small primary" data-act="upgrade" data-t="${next.tier}">Reformar</button></div>`
        : '<div class="empty">Você já tem a casa mais top da cidade! 🏰</div>'}
      <div class="small muted" style="margin:6px 0 14px">A reforma é instantânea e mantém todos os seus móveis no lugar.</div>
      <h3>Pintura interna <span class="muted small">(${money(RULES.paintPrice)})</span></h3>
      <div class="row wrap">${WALL_COLORS.map(c => `<button class="btn small ${H.wall === c.id ? 'primary' : ''}" data-act="paint" data-c="${c.id}"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${c.color};vertical-align:middle;margin-right:6px"></span>${c.name}</button>`).join('')}</div>
      <h3 style="margin-top:14px">Piso <span class="muted small">(${money(RULES.floorPrice)})</span></h3>
      <div class="row wrap">${FLOOR_STYLES.map(f => `<button class="btn small ${H.floor === f.id ? 'primary' : ''}" data-act="floor" data-f="${f.id}">${f.name}</button>`).join('')}</div>`;
    return {
      lock: () => act(net.call('lock', { locked: !H.locked })),
      upgrade: async d => { const n = HOUSES[+d.t]; if (await confirmBox(`Reformar para ${n.name} por ${money(n.price)}?`, 'Reformar')) act(net.call('upgradeHouse', { tier: +d.t }), `🏠 Reforma concluída! Bem-vindo à sua ${n.name}!`).then(r => r !== undefined && sfx('ach')); },
      paint: d => act(net.call('paint', { color: d.c }), '🎨 Paredes pintadas!'),
      floor: d => act(net.call('floor', { style: d.f }), '🪵 Piso trocado!'),
    };
  },
});

def({
  id: 'net', name: 'NetVelox', icon: '📶', color: '#00b0ff', where: ['pc', 'phone'],
  render(el) {
    const cur = NET_PLANS[S.me.net] || NET_PLANS[0];
    const biggest = Math.max(...GAMES.map(g => g.size));
    el.innerHTML = `<p class="muted">O <b>upload</b> define a qualidade da sua live e o <b>download</b>, o tempo para baixar jogos. Você paga só pelo tempo online. Subir de plano tem taxa de instalação de ${money(RULES.netChangeFee)}; descer é grátis.</p>
      <div class="grid">${NET_PLANS.map(p => {
        const mine = S.me.net === p.id;
        const fee = p.daily > cur.daily ? RULES.netChangeFee : 0;
        const delta = Math.round((netFactor(p.up) / netFactor(cur.up) - 1) * 100);
        return `<div class="card ${mine ? 'sel' : ''}"><div class="ic">📶</div><div class="nm">${esc(p.name)}</div>
        <div class="ds">⬇️ ${p.down} Mbps • ⬆️ ${p.up} Mbps<br><b>${money(p.daily)}</b> por conta, a cada ${RULES.billEveryDays} dias<br>Jogo de ${biggest} GB baixa em ~${Math.round(downloadSeconds(biggest, p.down))} s${mine ? '' : `<br>Qualidade da live: ${delta > 0 ? '+' : ''}${delta}%`}</div>
        ${mine ? '<span class="chip ok">Seu plano</span>' : `<button class="btn small ${fee ? 'primary' : ''}" data-act="set" data-id="${p.id}">${fee ? `Assinar (taxa ${money(fee)})` : 'Mudar para este (grátis)'}</button>`}</div>`;
      }).join('')}</div>`;
    return { set: d => act(net.call('setPlan', { plan: +d.id }), '📶 Plano trocado! Já está funcionando.') };
  },
});

def({
  id: 'cars', name: 'AutoShow', icon: '🚗', color: '#d32f2f', where: ['pc', 'phone'],
  render(el, ctx) {
    ctx.state.color ||= CAR_COLORS[0];
    const mine = S.cars.filter(c => c.owner === S.myId);
    el.innerHTML = `<h3>Cor</h3><div class="swatches">${CAR_COLORS.map(c => `<div class="sw ${ctx.state.color === c ? 'on' : ''}" style="background:${c}" data-act="color" data-c="${c}"></div>`).join('')}</div>
      <div class="grid" style="margin-top:10px">${CARS.map(c => `<div class="card"><div class="ic">${c.type === 'moto' ? '🏍️' : '🚗'}</div><div class="nm">${esc(c.name)}</div>
        <div class="ds">Vel. máx ${Math.round(c.max * 3.6)} km/h • Aceleração ${'★'.repeat(Math.min(5, Math.round(c.accel / 3)))}</div><div class="pr">${money(c.price)}</div>
        <button class="btn small primary" data-act="buy" data-id="${c.id}">Comprar</button></div>`).join('')}</div>
      <div class="sep"></div><h3>Seus veículos</h3>
      <div class="list">${mine.map(c => { const d = CARS.find(x => x.id === c.id); return `<div class="li"><span class="ic" style="color:${c.color}">●</span><div class="grow"><div class="t">${esc(d.name)}</div></div>
        <button class="btn small" data-act="tow" data-uid="${c.uid}">Guinchar p/ casa (${money(RULES.towPrice)})</button><button class="btn small danger" data-act="sell" data-uid="${c.uid}">Vender (${money(Math.round(d.price * RULES.carSellRate))})</button></div>`; }).join('') || '<div class="empty">Nenhum veículo ainda.</div>'}</div>`;
    return {
      color: d => { ctx.state.color = d.c; ctx.rerender(); },
      buy: async d => { const c = CARS.find(x => x.id === d.id); if (await confirmBox(`Comprar ${c.name} por ${money(c.price)}? Ele vai estar te esperando em casa.`, 'Comprar')) act(net.call('buyCar', { id: d.id, color: ctx.state.color }), '🚗 Veículo comprado! Está na sua casa.').then(r => r && sfx('ach')); },
      tow: d => act(net.call('towCar', { uid: d.uid }), '🛻 O guincho levou seu veículo para casa.'),
      sell: async d => { if (await confirmBox('Vender esse veículo?', 'Vender', true)) act(net.call('sellCar', { uid: d.uid }), r => `Vendido por ${money(r)}`); },
    };
  },
});

def({
  id: 'food', name: 'PedeJá', icon: '🍔', color: '#ea1d2c', where: ['phone', 'pc'],
  render(el, ctx) {
    el.innerHTML = `<p class="muted">Peça comida do mercado sem sair de casa. Chega na porta em ~${RULES.deliverySeconds}s.</p>` + catalogHtml(ctx, ['food', 'drink'], 'online');
    return { ...catalogHandlers(ctx), buy: buyHandler('online') };
  },
});

def({
  id: 'ach', name: 'Conquistas', icon: '🏆', color: '#d4a017', where: ['pc', 'phone'],
  render(el) {
    const got = ACHIEVEMENTS.filter(a => S.me.ach[a.id] === 2).length;
    el.innerHTML = `<p class="muted">${got}/${ACHIEVEMENTS.length} conquistas desbloqueadas.</p><div class="grid">${ACHIEVEMENTS.map(a => { const ok = S.me.ach[a.id] === 2; return `<div class="card ${ok ? 'sel' : 'disabled'}"><div class="ic">${ok ? '🏆' : '🔒'}</div><div class="nm">${esc(a.name)}</div><div class="ds">${esc(a.desc)}</div><div class="pr">+${money(a.reward)}${a.plaque ? ' + placa' : ''}</div></div>`; }).join('')}</div>`;
    return {};
  },
});

def({
  id: 'rank', name: 'Ranking', icon: '📊', color: '#5a4bd1', where: ['pc', 'phone'], events: ['lb'], win: { w: 620, h: 560 },
  render(el) { el.innerHTML = rankingHtml(); return {}; },
});

def({
  id: 'map', name: 'Mapa', icon: '🗺️', color: '#2e7d32', where: ['phone', 'pc'], events: ['tick1'], win: { w: 960, h: 720 },
  render(el) {
    el.innerHTML = `<canvas class="map-cv" id="mapCv" width="900" height="680"></canvas><div class="small muted" style="margin-top:6px">⭐ você • 🔵 quem está no Servidor ${S.server ? S.server.id : ''} • 🏠 casas • lojas com nome</div>`;
    drawMap(el.querySelector('#mapCv'));
    return {};
  },
});

export function drawMap(cv) {
  if (!cv) return;
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  const X0 = -135, X1 = 135, Z0 = -55, Z1 = 190;
  const sx = W / (X1 - X0), sz = H / (Z1 - Z0);
  const P = (wx, wz) => [(wx - X0) * sx, (wz - Z0) * sz];
  x.fillStyle = '#3f6b35'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#4a4e57';
  for (const r of ROADS) { const [a, b] = P(r.x0, r.z0), [c, d] = P(r.x1, r.z1); x.fillRect(a, b, c - a, d - b); }
  for (const p of PARKS) { const [a, b] = P(p.x0, p.z0), [c, d] = P(p.x1, p.z1); x.fillStyle = p.id === 'praca' ? '#a89f8c' : '#4f8a3f'; x.fillRect(a, b, c - a, d - b); }
  x.font = 'bold 13px Segoe UI'; x.textAlign = 'center';
  for (const b of BUILDINGS) {
    const [a, bb] = P(b.x0, b.z0), [c, d] = P(b.x1, b.z1);
    x.fillStyle = b.color; x.fillRect(a, bb, c - a, d - bb);
    x.fillStyle = '#fff'; x.fillText(b.name, (a + c) / 2, (bb + d) / 2 + 4);
  }
  for (const pl of PLOTS) {
    const [ax, az] = plotToWorld(pl, 0, 0), [bx, bz] = plotToWorld(pl, 26, 26);
    const [a, b] = P(Math.min(ax, bx), Math.min(az, bz)), [c, d] = P(Math.max(ax, bx), Math.max(az, bz));
    const owner = S.plots && S.plots[pl.id];
    const mine = S.me && pl.id === S.me.plot;
    x.fillStyle = mine ? '#9146ff' : owner && owner.owner ? '#8d6e63' : '#6d8b5e';
    x.fillRect(a + 2, b + 2, c - a - 4, d - b - 4);
    x.fillStyle = '#fff'; x.font = '11px Segoe UI';
    x.fillText(owner && owner.owner ? `🏠 ${owner.name}` : `Lote ${pl.id + 1}`, (a + c) / 2, (b + d) / 2 + 4);
  }
  if (G.lastPos) for (const [id, v] of G.lastPos) { if (!S.players.has(id)) continue; const [a, b] = P(v[0], v[2]); x.fillStyle = '#4dabf7'; x.beginPath(); x.arc(a, b, 6, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.fillText(S.players.get(id).name, a, b - 9); }
  if (G.player) {
    const p = G.player.mode === 'drive' ? G.player.car : G.player.pos;
    const [a, b] = P(p.x, p.z);
    x.fillStyle = '#ffd166'; x.font = '20px Segoe UI'; x.fillText('⭐', a, b + 7);
  }
}

function partName(it) { return it && ITEMS[it.id] ? ITEMS[it.id].name : '—'; }
def({
  id: 'sys', name: 'Este Computador', icon: '💻', color: '#455a64', where: ['pc'], noPad: true, win: { w: 980, h: 640 },
  render(el, ctx) {
    const pc = myPc(ctx);
    if (!pc) { el.innerHTML = '<div class="empty">PC não encontrado.</div>'; return {}; }
    const st = pcStats(pc);
    const s = setupFor(S.me.placed, pc);
    const P = pc.d.parts;
    const tab = ctx.state.v || 'pc';
    const nav = [['pc', '🖥️', 'Este Computador'], ['perf', '📈', 'Desempenho'], ['periph', '🔌', 'Periféricos']];
    let main;
    if (tab === 'pc') {
      const drives = P.sto.filter(Boolean);
      const letters = 'CDEF';
      let usedLeft = st.used;
      const games = Object.keys(pc.d.games || {}).map(id => GAME_BY_ID[id]).filter(Boolean);
      const progs = Object.keys(pc.d.apps || {}).map(id => PROGRAM_BY_ID[id]).filter(Boolean);
      main = `<h3>Dispositivos e unidades</h3><div class="ex-drives">${drives.map((d, i) => {
        const def = ITEMS[d.id], u = Math.min(def.gb, usedLeft);
        usedLeft -= u;
        const p = u / def.gb * 100;
        return `<div class="ex-drive"><span class="ex-di">💽</span><div class="grow"><div class="t">${i ? 'Dados' : 'Disco Local'} (${letters[i] || 'G'}:)</div><div class="ex-bar ${p > 88 ? 'full' : ''}"><i style="width:${p}%"></i></div><div class="small muted">${def.gb - u} GB livres de ${def.gb} GB</div></div></div>`;
      }).join('') || '<div class="empty">Sem disco instalado.</div>'}</div>
      <div class="small muted" style="margin-top:8px">No disco: StreamOS ${OS_GB} GB • programas ${progs.reduce((a, x) => a + x.size, 0)} GB • jogos ${games.reduce((a, x) => a + x.size, 0)} GB. Se faltar espaço, desinstale algo ou coloque outro disco (até ${(P.mobo && ITEMS[P.mobo.id].stoSlots) || 2} nesta placa-mãe).</div>
      <h3 style="margin-top:16px">Programas instalados (${progs.length})</h3>
      <div class="ex-files">${progs.map(a => `<button class="ex-file" data-act="openprog" data-id="${a.id}" title="Abrir ${esc(a.name)}">${appIcon(a.icon, 36)}<span>${esc(a.name)}</span><small>${a.size} GB</small></button>`).join('') || '<div class="muted small">Nenhum programa ainda. Baixe no site BaixaTudo, pelo Navegador.</div>'}</div>
      <h3 style="margin-top:16px">Jogos instalados (${games.length})</h3>
      <div class="ex-files">${games.map(g => `<button class="ex-file" data-act="play" data-id="${g.id}" title="Abrir ${esc(g.name)}"><span class="ex-fi" style="background:${g.color}">${GENRE_ICON[g.genre] || '🎮'}</span><span>${esc(g.name)}</span><small>${g.size} GB</small></button>`).join('') || '<div class="muted small">Nenhum jogo. Instale pelo Vapor.</div>'}</div>
      ${st.warnings.map(w => `<div class="warn small" style="margin-top:8px">⚠️ ${esc(w)}</div>`).join('')}`;
    } else if (tab === 'perf') {
      const live = S.me.liveOn;
      const load = (base, spread) => Math.min(100, Math.round(base + Math.random() * spread));
      const gauge = (name, sub, v, c) => `<div class="ex-g"><div class="row"><b>${name}</b><span class="grow"></span><b>${v}%</b></div><div class="small muted">${esc(sub)}</div><div class="ex-gb"><i style="width:${v}%;background:${c}"></i></div></div>`;
      main = `<h3>Gerenciador de desempenho</h3>
        ${gauge('Processador', `${partName(P.cpu)} • nota ${st.cpu} • ${st.cores} núcleos`, load(live ? 62 : 8, 14), '#60a5fa')}
        ${gauge('Placa de vídeo', `${st.igpu ? 'Vídeo integrado' : partName(P.gpu)} • nota ${st.gpu} • ${st.vram} GB de memória de vídeo`, load(live ? 78 : 3, 12), '#a78bfa')}
        ${gauge('Memória', `${st.ram} GB ${st.ramType} a ${st.ramMhz} MHz • ${st.dual ? 'dual channel' : 'um pente só'}`, load(live ? 58 : 26, 8), '#34d399')}
        ${gauge('Rede', (NET_PLANS[S.me.net] || NET_PLANS[0]).name, load(live ? 54 : 2, 16), '#fbbf24')}
        <div class="kv" style="margin-top:14px"><span class="k">Placa-mãe</span><span>${esc(partName(P.mobo))}</span><span class="k">Cooler</span><span>${esc(partName(P.cooler))}</span><span class="k">Fonte</span><span>${esc(partName(P.psu))} (as peças pedem ${st.watts} W de ${st.psu} W, e a conta de luz vê ${st.wall} W)</span><span class="k">Gabinete</span><span>${esc(ITEMS[pc.id].name)} (ventilação ${ITEMS[pc.id].air || 0})</span>
          <span class="k">Upscaling</span><span>${techText(st.tech) || 'nenhum'}</span><span class="k">Live</span><span>${['o processador codifica o vídeo sozinho', 'a placa de vídeo ajuda a codificar', 'a placa de vídeo codifica, e o processador fica livre'][st.tech.enc || 0]}</span>
          <span class="k">Decoração da casa</span><span>${decorScore(S.me.placed)}/100</span></div>
        ${st.warnings.map(w => `<div class="warn small" style="margin-top:8px">⚠️ ${esc(w)}</div>`).join('')}${st.notes.map(w => `<div class="muted small" style="margin-top:8px">ℹ️ ${esc(w)}</div>`).join('')}`;
    } else {
      const T = n => (n ? '★'.repeat(n) : '<span class="bad">nenhum</span>');
      main = `<h3>Periféricos perto do PC</h3><div class="kv"><span class="k">Monitor</span><span>${T(s.monitor)}${s.monitors > 1 ? ` (${s.monitors} telas)` : ''}</span><span class="k">Teclado</span><span>${T(s.keyboard)}</span><span class="k">Mouse</span><span>${T(s.mouse)}</span>
        <span class="k">Microfone</span><span>${T(s.mic)}</span><span class="k">Câmera</span><span>${T(s.cam)}</span><span class="k">Iluminação</span><span>${T(s.light)}</span>
        <span class="k">Tela verde</span><span>${s.green ? '✔' : '—'}</span><span class="k">Painel de atalhos</span><span>${s.deck ? (s.deck >= 2 ? '✔ XL' : '✔') : '—'}</span>
        <span class="k">Placa de captura</span><span>${s.capture ? '★'.repeat(s.capture) : '—'}</span><span class="k">Roteador</span><span>${s.router ? '★'.repeat(s.router) : '—'}</span><span class="k">Cadeira</span><span>${s.chair === null ? '<span class="warn">sem cadeira (cansa mais)</span>' : `conforto ${Math.round((1 - s.chair) * 100)}%`}</span></div>
        <div class="small muted" style="margin-top:10px">Periféricos contam se estiverem a até ${RULES.peripheralRange} m do gabinete.</div>`;
    }
    el.innerHTML = `<div class="ex"><div class="ex-path"><span>🖥️</span> Este Computador${tab === 'pc' ? '' : ` › ${nav.find(n => n[0] === tab)[2]}`}</div><div class="ex-main"><aside>${nav.map(([k, i, n]) => `<button class="${tab === k ? 'on' : ''}" data-act="v" data-v="${k}"><span>${i}</span>${n}</button>`).join('')}</aside><section class="scroll" data-sc="ex">${main}</section></div></div>`;
    return {
      v: d => { ctx.state.v = d.v; ctx.rerender(); },
      play: d => ctx.launch && ctx.launch(d.id),
      openprog: d => ctx.open && ctx.open(d.id),
    };
  },
});

// Site BaixaTudo: é daqui que os programas vão para o PC
def({
  id: 'downloads', name: 'BaixaTudo', icon: '⬇️', color: '#0c7d68', where: ['web'],
  render(el, ctx) {
    const pc = myPc(ctx);
    if (!pc) { el.innerHTML = '<div class="empty">Abra este site no computador.</div>'; return {}; }
    const st = pcStats(pc);
    const apps = pc.d.apps || {}, ins = pc.d.appIns;
    const free = st.storage - st.used;
    const pct = Math.min(100, st.used / Math.max(1, st.storage) * 100);
    const card = a => {
      const here = apps[a.id], busy = ins && ins.a === a.id;
      let btn;
      if (here) btn = `<span class="chip ok">✔ Instalado</span><button class="btn small primary" data-act="dlopen" data-id="${a.id}">Abrir</button><button class="btn small" data-act="dldel" data-id="${a.id}">Desinstalar</button>`;
      else if (busy) btn = `<div class="dl-bar"><i style="width:${Math.min(99, (Date.now() + (S.skew || 0) - ins.t0) / ins.dur * 100)}%"></i></div><span class="small muted">Baixando...</span>`;
      else btn = `<button class="btn small primary" data-act="dlget" data-id="${a.id}" ${ins ? 'disabled' : ''}>⬇ Baixar (${a.size} GB)</button>`;
      return `<div class="dl-card">${appIcon(a.icon, 56)}<div class="dl-info"><b>${esc(a.name)}</b><small>${esc(a.cat)} • ${a.size} GB • grátis</small><p>${esc(a.desc)}</p><div class="row wrap">${btn}</div></div></div>`;
    };
    el.innerHTML = `<div class="dl-top"><div><h2>Programas para o seu PC</h2><p>Tudo grátis. Depois de baixar, o ícone aparece na área de trabalho. Os jogos ficam no Vapor.</p></div>
        <div class="dl-disk"><b>💽 Disco: ${free} GB livres</b><div class="dl-bar ${pct > 88 ? 'full' : ''}"><i style="width:${pct}%"></i></div><small>${st.used} GB usados de ${st.storage} GB</small></div></div>
      <div class="dl-grid">${PROGRAMS.map(card).join('')}</div>`;
    return {
      dlget: d => act(net.call('appInstall', { pc: ctx.pc, app: d.id }), s => `⬇️ Baixando... (~${s} s)`, 'info'),
      dlopen: d => ctx.open && ctx.open(d.id),
      dldel: async d => { if (await confirmBox(`Desinstalar ${PROGRAM_BY_ID[d.id].name}?`, 'Desinstalar', true)) act(net.call('appUninstall', { pc: ctx.pc, app: d.id }), 'Programa desinstalado.', 'info'); },
    };
  },
  tick(ctx) { const pc = myPc(ctx); return !!(pc && pc.d.appIns); },
});

def({
  id: 'trash', name: 'Lixeira', icon: '🗑️', color: '#667', where: ['pc'], win: { w: 520, h: 340 },
  render(el) { el.innerHTML = '<div class="empty" style="padding-top:70px">🗑️<br><br>A Lixeira está vazia.</div>'; return {}; },
});

// lista dos servidores, para encontrar um amigo e trocar
def({
  id: 'servers', name: 'Servidores', icon: '🌐', color: '#3b6fd4', where: ['phone'],
  render(el, ctx) {
    const st = ctx.state;
    if (!st.at || Date.now() - st.at > 2500) {
      st.at = Date.now();
      net.call('serversInfo').then(r => { st.info = r; if (el.isConnected) ctx.rerender(); }).catch(() => {});
    }
    const I = st.info;
    if (!I) { el.innerHTML = '<div class="empty">Procurando servidores...</div>'; return {}; }
    const mine = S.server ? S.server.id : 0;
    el.innerHTML = `<p class="muted small">Cada servidor é uma cidade com até ${I.cap} pessoas. X1, Tiro Certo e lives funcionam entre todos; o chat e quem você vê na rua são só do seu.</p>
      <div class="list">${I.list.map(s => {
        const here = s.id === mine, full = s.n >= I.cap;
        return `<div class="li"><div class="grow"><div class="t">Servidor ${s.id} ${here ? '<span class="chip ok">você está aqui</span>' : full ? '<span class="chip">cheio</span>' : ''}</div>
          <div class="small muted">${s.n}/${I.cap} pessoas: ${s.names.map(esc).join(', ')}</div></div>
          ${here ? '' : `<button class="btn small primary" data-act="go" data-id="${s.id}" ${full ? 'disabled' : ''}>Entrar</button>`}</div>`;
      }).join('')}</div>
      ${I.list.length < 2 ? '<div class="small muted" style="margin-top:10px">Por enquanto só existe este. Um servidor novo abre quando este lotar.</div>' : ''}`;
    return {
      go: async d => {
        const r = await act(net.call('serverSwitch', { id: +d.id }));
        if (!r) return;
        st.at = 0;
        ui.closeName('phone');
        emit('server:moved', r);
      },
    };
  },
  tick() { return true; },
});

const SKINS = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e'];
const HAIRC = ['#111111', '#3b2a1e', '#6b4423', '#b5651d', '#e6c27a', '#d9d9d9', '#c2185b', '#1e88e5', '#7b1fa2', '#2e7d32'];
const CLOTH = ['#5b6ee1', '#e63946', '#2a9d8f', '#f4a261', '#8338ec', '#ffbe0b', '#111111', '#f1f1f1', '#ff6d00', '#3a86ff', '#ff4fd8', '#00b894'];
const HAIRS = ['Curto', 'Longo', 'Moicano', 'Careca', 'Cacheado', 'Boné'];
export function lookEditorHtml(L) {
  const sw = (k, list) => `<div class="sw-label">${{ skin: 'Pele', hair: 'Cabelo', shirt: 'Camiseta', pants: 'Calça', shoes: 'Tênis' }[k]}</div><div class="swatches">${list.map(c => `<div class="sw ${L[k] === c ? 'on' : ''}" style="background:${c}" data-act="lk" data-k="${k}" data-v="${c}"></div>`).join('')}</div>`;
  return sw('skin', SKINS) + sw('hair', HAIRC) + `<div class="sw-label">Estilo do cabelo</div><div class="row wrap" style="margin-bottom:8px">${HAIRS.map((n, i) => `<button class="btn small ${L.hairStyle === i ? 'primary' : ''}" data-act="lk" data-k="hairStyle" data-v="${i}">${n}</button>`).join('')}</div>` + sw('shirt', CLOTH) + sw('pants', CLOTH) + sw('shoes', CLOTH);
}

def({
  id: 'look', name: 'Visual', icon: '👕', color: '#ff4fd8', where: ['phone'],
  render(el, ctx) {
    ctx.state.L ||= { ...S.me.look };
    el.innerHTML = lookEditorHtml(ctx.state.L) + '<button class="btn primary block" data-act="save" style="margin-top:10px">Salvar visual</button>';
    return {
      lk: d => { ctx.state.L[d.k] = d.k === 'hairStyle' ? +d.v : d.v; ctx.rerender(); },
      save: () => act(net.call('look', { look: ctx.state.L }), '👕 Visual atualizado!'),
    };
  },
});

def({
  id: 'settings', name: 'Ajustes', icon: '⚙️', color: '#607d8b', where: ['phone', 'pc'], win: { w: 620, h: 460 },
  render(el) {
    el.innerHTML = settingsHtml();
    return settingsHandlers();
  },
});

export function settingsHtml() {
  return `<label class="muted small">Sensibilidade do mouse: <b id="vSens">${settings.sens.toFixed(2)}</b></label><input class="range" type="range" min="0.2" max="3" step="0.05" value="${settings.sens}" data-change="sens">
    <label class="muted small">Volume: <b>${Math.round(settings.vol * 100)}%</b></label><input class="range" type="range" min="0" max="1" step="0.05" value="${settings.vol}" data-change="vol">
    <label class="muted small">Campo de visão: <b>${settings.fov}°</b></label><input class="range" type="range" min="60" max="100" step="1" value="${settings.fov}" data-change="fov">
    <div class="row wrap" style="margin:12px 0"><button class="btn small ${settings.quality === 'alta' ? 'primary' : ''}" data-act="q" data-v="alta">Cidade: Completa</button><button class="btn small ${settings.quality === 'media' ? 'primary' : ''}" data-act="q" data-v="media">Cidade: Leve</button>
    <button class="btn small ${settings.shadows ? 'primary' : ''}" data-act="shadows">Sombras: ${settings.shadows ? 'ligadas' : 'desligadas'}</button><button class="btn small ${settings.invertY ? 'primary' : ''}" data-act="invert">Inverter mouse: ${settings.invertY ? 'sim' : 'não'}</button></div>
    <div class="row wrap" style="margin:0 0 12px"><span class="muted small" style="align-self:center">Limite de FPS:</span>${[[30, '30'], [45, '45'], [60, '60'], [0, 'Sem limite']].map(([v, n]) => `<button class="btn small ${settings.fpsMax === v ? 'primary' : ''}" data-act="fps" data-v="${v}">${n}</button>`).join('')}
    <button class="btn small ${settings.autoRes ? 'primary' : ''}" data-act="autores">Resolução automática: ${settings.autoRes ? 'ligada' : 'desligada'}</button></div>
    <div class="small muted">Vale para a cidade: os jogos do PC têm gráficos próprios, escolhidos no menu de cada um. Trocar entre Leve e Completa vale ao recarregar a página. Um limite de FPS menor deixa a placa mais fria e o ventilador mais quieto.</div>`;
}
export function settingsHandlers() {
  const apply = async () => { saveSettings(); const { applyQuality } = await import('../engine/env.js'); applyQuality(); };
  return {
    sens: v => { settings.sens = +v; saveSettings(); },
    vol: v => { settings.vol = +v; saveSettings(); sfx('click'); },
    fov: v => { settings.fov = +v; apply(); },
    q: d => { settings.quality = d.v; apply(); toast('Recarregue a página para aplicar o gráfico da cidade.', 'info'); },
    shadows: () => { settings.shadows = !settings.shadows; apply(); },
    invert: () => { settings.invertY = !settings.invertY; saveSettings(); },
    fps: d => { settings.fpsMax = +d.v; saveSettings(); },
    autores: () => { settings.autoRes = !settings.autoRes; saveSettings(); },
  };
}

APPS.push(makeBrowserApp(id => APPS.find(a => a.id === id)));
APPS.push(studioApp);

export function appsFor(where) { return APPS.filter(a => a.where.includes(where)); }
export function appById(id) { return APPS.find(a => a.id === id); }

// Monta um app dentro de um elemento, com re-renderização automática
export function mountApp(el, app, ctx) {
  let handlers = {};
  ctx.state ||= {};
  const draw = () => {
    const sc = el.scrollTop;
    const inner = [...el.querySelectorAll('[data-sc]')].map(n => [n.dataset.sc, n.scrollTop]);
    handlers = app.render(el, ctx) || {};
    el.scrollTop = sc;
    for (const [k, v] of inner) { const n = el.querySelector(`[data-sc="${k}"]`); if (n) n.scrollTop = v; }
  };
  ctx.rerender = draw;
  const soft = () => {
    const a = document.activeElement;
    if (a && el.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
    draw();
  };
  const onClick = e => {
    const t = e.target.closest('[data-act]');
    if (!t || !el.contains(t) || t.disabled) return;
    const fn = handlers[t.dataset.act];
    if (fn) { e.preventDefault(); sfx('click'); fn(t.dataset, t, e); }
  };
  const onChange = e => {
    const t = e.target.closest('[data-change]');
    if (!t) return;
    const fn = handlers[t.dataset.change];
    if (fn) fn(t.value, t, e);
  };
  el.addEventListener('click', onClick);
  el.addEventListener('input', onChange);
  const offs = [on('me', soft), ...(app.events || []).map(ev => on(ev, () => { if (!app.eventFilter || app.eventFilter(ctx, ev)) soft(); }))];
  let timer = null;
  if (app.tick) timer = setInterval(() => { if (app.tick(ctx)) soft(); }, 1000);
  draw();
  return {
    destroy() {
      offs.forEach(f => f());
      if (timer) clearInterval(timer);
      el.removeEventListener('click', onClick);
      el.removeEventListener('input', onChange);
      if (app.destroy) app.destroy(ctx);
    },
  };
}
void promptBox; void CATEGORIES;
