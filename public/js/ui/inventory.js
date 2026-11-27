// Mochila, armários/geladeira, escolher item e rig de mineração.
import { S, on, off } from '../core.js';
import { net } from '../net.js';
import { h, esc, panel, ui, act, toast, confirmBox, delegate } from './ui.js';
import { ITEMS, CATEGORIES } from '/shared/items.js';
import { RULES } from '/shared/data.js';
import { money, itemValue, pcStats, miningStats, COIN_PER_MH_MINUTE, FORM_NAME, formsAccepted, gpuMaxLen, cm, monitorSpecLine, diskFit, techLine, moboLimits } from '/shared/logic.js';
import { sfx } from '../audio.js';

export function itemInfo(def) {
  if (!def) return '';
  const u = def.use;
  if (u) return Object.entries(u).map(([k, v]) => `${{ hunger: 'Fome', thirst: 'Sede', energy: 'Energia', hygiene: 'Higiene' }[k]} +${v}`).join(' • ');
  switch (def.cat) {
    case 'cpu': return `Soquete ${def.socket} • ${def.cores} núcleos • Desempenho ${def.score} • ${def.w}W • Cooler nível ${def.coolReq}+${def.igpu ? ` • Vídeo integrado (gráfico ${def.igpu})` : ''}`;
    case 'gpu': return `Desempenho ${def.score} • ${def.vram} GB • ${def.w}W • ${techLine(def)} • Mineração ${def.mh} MH/s • ${cm(def.len)} cm`;
    case 'mobo': {
      const lim = moboLimits(def);
      return `${def.socket} • ${FORM_NAME[def.form] || def.form} • ${def.ramType} (${def.ramSlots} slots${lim.ram < 90000 ? `, até ${lim.ram} MHz` : ''}) • ${def.stoSlots} discos • ${['', 'de entrada: sofre com processador acima de 95W', 'intermediária', 'topo de linha: +2% no processador'][def.chip || 2]}`;
    }
    case 'ram': return `${def.gb}GB ${def.ramType} a ${def.mhz} MHz${def.rgb ? ' • RGB' : ''} • dois pentes iguais rendem mais`;
    case 'psu': return `${def.watts}W de potência • ${def.eff < 1 ? `gasta ${Math.round((1 - def.eff) * 100)}% menos luz que uma genérica` : 'sem selo de eficiência: gasta mais luz'}`;
    case 'sto': {
      const fit = diskFit(def.gb);
      const room = fit.games < fit.total ? `cabem ${fit.games} de ${fit.total} jogos` : `cabem os ${fit.total} jogos e sobram ${fit.free >= 1000 ? (fit.free / 1000).toFixed(1).replace('.', ',') + ' TB' : fit.free + ' GB'}`;
      return `${def.gb >= 1000 ? def.gb / 1000 + 'TB' : def.gb + 'GB'} • velocidade ${['', 'normal', 'rápida', 'ultra', 'extrema'][def.speed]} • ${room}`;
    }
    case 'cooler': return `Refrigeração nível ${def.tier} • ${{ box: 'cooler box', tower: 'air cooler', tower2: 'air cooler duplo', aio: 'water cooler', loop: 'water cooling custom' }[def.kind || (def.tier >= 3 ? 'aio' : def.tier === 2 ? 'tower2' : 'box')]}${def.rgb ? ' • RGB' : ''}`;
    case 'case': return `Aceita ${formsAccepted(def.form).join(', ')} • Placa de vídeo até ${cm(gpuMaxLen(def))} cm • Ventilação ${def.air}${def.look && def.look.rgb ? ' • RGB' : ''}`;
    case 'monitor': return `${monitorSpecLine(def)} • Qualidade ${'★'.repeat(def.tier)}`;
    case 'keyboard': case 'mouse': case 'headset': case 'webcam': return `Qualidade ${'★'.repeat(def.tier)}${def.micTier ? ' • tem microfone' : ''}`;
    case 'mic': return `Áudio ${'★'.repeat(def.tier)}`;
    case 'light': return `Iluminação ${'★'.repeat(def.tier)} para a câmera`;
    case 'green': return 'Melhora o visual da câmera na live';
    case 'deck': return `+${(def.tier || 1) >= 2 ? 30 : 20}% no efeito das interações da live`;
    case 'capture': return `Codifica a live por hardware: alivia o processador ${'★'.repeat(def.tier)}`;
    case 'router': return `Internet da live mais estável e downloads mais rápidos ${'★'.repeat(def.tier)}`;
    case 'rig': return `Suporta ${def.slots} placas de vídeo para minerar`;
    case 'asic': return `${def.mh} MH/s • ${def.w}W`;
    case 'chair': return `Gasta ${Math.round((1 - def.comfort) * 100)}% menos energia na live`;
    case 'bed': return `Recupera ${Math.round(def.sleep * 100)}% de energia dormindo`;
    case 'work': return 'Bancada profissional: +3% nos serviços de PC';
  }
  const bits = [];
  if (def.slots) bits.push(`${def.slots} espaços${def.accept === 'food' ? ' (comida)' : ''}`);
  if (def.decor) bits.push(`Decoração +${def.decor}`);
  if (def.desc) bits.push(def.desc);
  return bits.join(' • ');
}

export function itemName(it) {
  const def = ITEMS[it.id];
  return def ? def.name : it.id;
}

function slotHtml(it, extra = '') {
  const def = ITEMS[it.id];
  const q = def && def.stack ? `<span class="q">x${it.q || 1}</span>` : '';
  const tag = it.d && it.d.broken ? '<span class="tagc" title="Com defeito">⚠️</span>' : it.d && it.d.cl ? '<span class="tagc" title="Peça de cliente">🏷️</span>' : '';
  return `<div class="slot" data-act="pick" data-uid="${it.uid}" title="${esc(def ? def.name + ' — ' + itemInfo(def) : '')}" ${extra}>${q}${tag}<div class="ic">${def ? def.icon : '❔'}</div><div class="nm">${esc(def ? def.name : it.id)}</div></div>`;
}

// ---------------------------------------------------------------- mochila
let bagPanel = null;
export function openBag() {
  if (ui.isOpen('bag')) { ui.closeName('bag'); return; }
  bagPanel = panel('🎒 Mochila', '', { name: 'bag', width: 820, onClose: () => { off('me', render); bagPanel = null; closeCtx(); } });
  const render = () => {
    if (!bagPanel) return;
    const me = S.me;
    const slots = me.inv.map(it => slotHtml(it)).join('') + Array.from({ length: Math.max(0, RULES.bagSlots - me.inv.length) }, () => '<div class="slot empty"></div>').join('');
    const del = me.deliveries.length ? `<div class="hint" style="margin-top:12px">🚚 ${me.deliveries.length} entrega(s) a caminho: ${me.deliveries.map(d => `${esc(ITEMS[d.item.id].name)} (${Math.max(0, Math.ceil((d.at - Date.now()) / 1000))}s)`).join(', ')}</div>` : '';
    const boxes = me.boxes.length ? `<div class="hint" style="margin-top:8px">📦 ${me.boxes.length} encomenda(s) esperando na porta da sua casa.</div>` : '';
    bagPanel.body.innerHTML = `<div class="row" style="margin-bottom:10px"><span class="muted">${me.inv.length}/${RULES.bagSlots} espaços • clique num item para ver as opções</span></div>
      <div class="inv-grid">${slots}</div>${del}${boxes}`;
  };
  on('me', render);
  render();
  bagPanel.body.addEventListener('click', e => {
    const t = e.target.closest('[data-act="pick"]');
    if (!t) return;
    const it = S.me.inv.find(x => x.uid === t.dataset.uid);
    if (it) itemMenu(it, e.clientX, e.clientY);
  });
}

let ctxEl = null;
function closeCtx() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
document.addEventListener('mousedown', e => { if (ctxEl && !ctxEl.contains(e.target)) closeCtx(); });

function itemMenu(it, x, y) {
  closeCtx();
  const def = ITEMS[it.id];
  const acts = [];
  if (def.use) acts.push([def.cat === 'drink' ? '🥤 Beber' : '🍽️ Comer', () => act(net.call('use', { uid: it.uid })).then(r => r && sfx('eat'))]);
  if (def.cook) acts.push(['🔥 Esquentar no micro-ondas', () => act(net.call('cook', { uid: it.uid }), r => `${r} pronto!`)]);
  if (def.pl) acts.push(['🏠 Colocar na casa', async () => { ui.closeName('bag'); const { startPlace } = await import('../player/placement.js'); startPlace(it); }]);
  if (def.cat === 'case') acts.push(['🔧 Abrir gabinete (montar)', async () => { const { openBuilder } = await import('./pcbuilder.js'); openBuilder(it.uid); }]);
  const job = S.me.jobs.active.find(j => j.caseUid === it.uid);
  if (job) acts.push([`✅ Entregar para ${job.client}`, () => act(net.call('jobDeliver', { id: job.id }), r => `Serviço entregue! +${money(r)}`)]);
  acts.push(['🗑️ Descartar', async () => { if (await confirmBox(`Jogar fora "${def.name}"? Não dá para desfazer.`, 'Descartar', true)) act(net.call('discard', { uid: it.uid }), 'Item descartado.', 'info'); }]);
  ctxEl = h(`<div class="ctx"><div class="ttl">${def.icon} ${esc(def.name)}${def.stack ? ' x' + (it.q || 1) : ''}<small>${esc(itemInfo(def))}</small>${itemValue(it) ? `<small>Valor: ${money(itemValue(it))}</small>` : ''}</div></div>`);
  acts.forEach(([label, fn]) => { const b = h(`<button>${label}</button>`); b.onclick = () => { closeCtx(); fn(); }; ctxEl.appendChild(b); });
  document.body.appendChild(ctxEl);
  const r = ctxEl.getBoundingClientRect();
  ctxEl.style.left = Math.min(x, innerWidth - r.width - 10) + 'px';
  ctxEl.style.top = Math.min(y, innerHeight - r.height - 10) + 'px';
}

// ---------------------------------------------------------------- escolher item da mochila
export function chooseFromBag(title, filter, emptyMsg = 'Nenhum item compatível na mochila.') {
  return new Promise(res => {
    const list = S.me.inv.filter(filter);
    let done = false;
    const p = panel(title, list.length ? `<div class="inv-grid">${list.map(it => slotHtml(it)).join('')}</div>` : `<div class="empty">${esc(emptyMsg)}</div>`,
      { name: 'choose', keep: true, width: 640, onClose: () => { if (!done) res(null); } });
    p.body.addEventListener('click', e => {
      const t = e.target.closest('[data-act="pick"]');
      if (!t) return;
      done = true;
      const it = S.me.inv.find(x => x.uid === t.dataset.uid);
      p.close();
      res(it || null);
    });
  });
}

// ---------------------------------------------------------------- geladeira / armário
export function openContainer(P, pi) {
  const def = ITEMS[pi.id];
  let p = panel(`${def.icon} ${def.name}`, '', { name: 'container', width: 900, onClose: () => { off('me', render); p = null; } });
  const render = () => {
    if (!p) return;
    const it = S.me.placed.find(x => x.uid === pi.uid);
    if (!it) { p.close(); return; }
    const items = (it.d && it.d.items) || [];
    const bag = S.me.inv.filter(x => def.accept !== 'food' || ['food', 'drink'].includes(ITEMS[x.id].cat));
    p.body.innerHTML = `<div class="builder">
      <div><h3>${esc(def.name)} <span class="muted small">${items.length}/${def.slots}</span></h3>
        <div class="muted small" style="margin-bottom:8px">Clique para pegar${def.accept === 'food' ? ' (ou use o botão Comer)' : ''}.</div>
        <div class="inv-grid">${items.map(x => slotHtml(x).replace('data-act="pick"', 'data-act="take"')).join('') || '<div class="empty">Vazio</div>'}</div>
        ${def.accept === 'food' && items.some(x => ITEMS[x.id].use) ? `<div class="sep"></div><div class="row wrap">${items.filter(x => ITEMS[x.id].use).map(x => `<button class="btn small" data-act="eat" data-uid="${x.uid}">${ITEMS[x.id].icon} ${ITEMS[x.id].cat === 'drink' ? 'Beber' : 'Comer'} ${esc(ITEMS[x.id].name)}</button>`).join('')}</div>` : ''}
      </div>
      <div><h3>Mochila <span class="muted small">${S.me.inv.length}/${RULES.bagSlots}</span></h3>
        <div class="muted small" style="margin-bottom:8px">Clique para guardar.</div>
        <div class="inv-grid">${bag.map(x => slotHtml(x).replace('data-act="pick"', 'data-act="store"')).join('') || '<div class="empty">Nada para guardar aqui</div>'}</div>
      </div></div>`;
  };
  on('me', render);
  render();
  delegate(p.body, {
    take: d => act(net.call('take', { cont: pi.uid, uid: d.uid })),
    store: d => act(net.call('store', { cont: pi.uid, uid: d.uid })),
    eat: d => act(net.call('use', { cont: pi.uid, uid: d.uid })).then(r => r && sfx('eat')),
  });
}

// ---------------------------------------------------------------- rig de mineração
export function openRig(uid) {
  let p = panel('⛏️ Rig de Mineração', '', { name: 'rig', width: 760, onClose: () => { off('me', render); p = null; } });
  const render = () => {
    if (!p) return;
    const rig = S.me.placed.find(x => x.uid === uid);
    if (!rig) { p.close(); return; }
    const def = ITEMS[rig.id];
    const gpus = rig.d.gpus || [];
    const ms = miningStats([rig]);
    const perDay = ms.mh * COIN_PER_MH_MINUTE * 1440;
    p.body.innerHTML = `<div class="stat-row">
        <div class="stat"><div class="l">Status</div><div class="v ${rig.d.on ? 'good' : 'bad'}">${rig.d.on ? 'Ligado' : 'Desligado'}</div></div>
        <div class="stat"><div class="l">Hashrate</div><div class="v">${ms.mh} MH/s</div></div>
        <div class="stat"><div class="l">Consumo</div><div class="v">${ms.watts} W</div></div>
        <div class="stat"><div class="l">Rende por dia</div><div class="v">${perDay.toFixed(3)} STC</div><div class="small muted">≈ ${money(perDay * S.crypto.price)}</div></div></div>
      <div class="grid">${Array.from({ length: def.slots }, (_, i) => {
        const g = gpus[i];
        const gd = g && ITEMS[g.id];
        return g ? `<div class="card"><div class="ic">🎮</div><div class="nm">${esc(gd.name)}</div><div class="ds">${gd.mh} MH/s • ${gd.w}W</div><button class="btn small" data-act="rem" data-slot="${i}">Remover</button></div>`
          : `<div class="card" style="opacity:.75"><div class="ic">➕</div><div class="nm">Slot ${i + 1} vazio</div><button class="btn small primary" data-act="add" data-slot="${i}">Instalar placa</button></div>`;
      }).join('')}</div>
      <div class="row" style="margin-top:14px"><button class="btn ${rig.d.on ? 'danger' : 'good'}" data-act="toggle">${rig.d.on ? 'Desligar rig' : 'Ligar rig'}</button>
      <span class="muted small">A mineração só acontece enquanto você está online. A energia gasta entra na conta de luz.</span></div>`;
  };
  on('me', render);
  render();
  delegate(p.body, {
    rem: d => act(net.call('rigRemove', { rig: uid, slot: +d.slot })),
    add: async d => {
      const g = await chooseFromBag('Escolha uma placa de vídeo', x => ITEMS[x.id].cat === 'gpu', 'Nenhuma placa de vídeo na mochila. Compre na TechMania.');
      if (g) act(net.call('rigInsert', { rig: uid, slot: +d.slot, uid: g.uid }), 'Placa instalada no rig!');
    },
    toggle: () => act(net.call('toggle', { uid })),
  });
}

export function catName(cat) { return CATEGORIES[cat] ? CATEGORIES[cat].name : cat; }
void pcStats; void toast;
