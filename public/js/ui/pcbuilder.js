// Montagem do PC: encaixar e remover peças, ver compatibilidade e desempenho.
import { S, on, off } from '../core.js';
import { net } from '../net.js';
import { esc, panel, act, confirmBox, delegate } from './ui.js';
import { chooseFromBag, itemInfo } from './inventory.js';
import { ITEMS } from '/shared/items.js';
import { GAMES, GAME_BY_ID } from '/shared/games.js';
import { pcStats, gamePerf, getPart, canInstall, SLOT_LABEL, parseSlot, FORM_NAME, gpuMaxLen, cm, reqLine } from '/shared/logic.js';
import { sfx } from '../audio.js';

export function openBuilder(uid) {
  let p = panel('🔧 Montagem do PC', '', { name: 'builder', width: 1000, onClose: () => { off('me', render); p = null; } });
  const find = () => S.me.placed.find(x => x.uid === uid) || S.me.inv.find(x => x.uid === uid);
  function render() {
    if (!p) return;
    const cs = find();
    if (!cs) { p.close(); return; }
    const def = ITEMS[cs.id];
    const P = cs.d.parts;
    const st = pcStats(cs);
    const mobo = P.mobo && ITEMS[P.mobo.id];
    const nr = mobo ? mobo.ramSlots : 2, ns = mobo ? mobo.stoSlots : 2;
    const slot = (key, wide) => {
      const part = getPart(P, key);
      const pd = part && ITEMS[part.id];
      const k = parseSlot(key).kind;
      const locked = !part && k !== 'mobo' && k !== 'psu' && !mobo;
      const broken = part && part.d && part.d.broken;
      const label = SLOT_LABEL[k] + (parseSlot(key).idx >= 0 ? ` ${parseSlot(key).idx + 1}` : '');
      return `<div class="pslot ${part ? 'filled' : ''} ${broken ? 'broken' : ''} ${locked ? 'locked' : ''} ${wide ? 'wide' : ''}" data-act="${part ? 'rem' : locked ? 'locked' : 'add'}" data-slot="${key}">
        <span class="sl">${label}</span><span class="pn">${part ? (broken ? '⚠️ ' : '') + esc(pd.name) : '+ Instalar'}</span>
        ${pd ? `<span class="small muted">${broken ? 'COM DEFEITO — troque por uma peça nova' : esc(itemInfo(pd))}</span>` : ''}</div>`;
    };
    const job = S.me.jobs.active.find(j => j.caseUid === cs.uid);
    const builds = S.me.jobs.active.filter(j => j.type === 'build');
    const ok = b => (b ? '<span class="good">✔</span>' : '<span class="bad">✘</span>');
    const rows = [];
    if (st.missing.length) rows.push(`<div class="bad">Faltando: ${st.missing.join(', ')}</div>`);
    for (const x of st.problems) rows.push(`<div class="bad">⛔ ${esc(x)}</div>`);
    for (const x of st.warnings) rows.push(`<div class="warn">⚠️ ${esc(x)}</div>`);
    for (const x of st.notes || []) rows.push(`<div class="muted">ℹ️ ${esc(x)}</div>`);
    if (st.complete) rows.push('<div class="good">✅ PC funcionando! Pode ligar.</div>');
    const games = S.me.games.map(id => GAME_BY_ID[id]).filter(Boolean);
    p.body.innerHTML = `<div class="builder">
      <div>
        <div class="row" style="margin-bottom:8px"><b>${esc(def.name)}</b><span class="chip">${FORM_NAME[def.form] || def.form}</span><span class="chip" title="Comprimento máximo da placa de vídeo">GPU até ${cm(gpuMaxLen(def))} cm</span>${job ? `<span class="chip hot">Serviço de ${esc(job.client)}</span>` : ''}</div>
        ${job ? `<div class="hint" style="margin-bottom:10px">🛠️ Cliente: "${esc(job.text)}"<br><span class="muted">Troque a peça com defeito por uma nova e entregue pela mochila ou pelo app Serviços PC.</span></div>` : ''}
        <div class="mb ${mobo ? '' : 'nomobo'}">
          ${slot('mobo', true)}
          ${slot('cpu')}${slot('cooler')}
          ${Array.from({ length: nr }, (_, i) => slot('ram' + i)).join('')}
          ${slot('gpu', true)}
          ${Array.from({ length: ns }, (_, i) => slot('sto' + i)).join('')}
          ${slot('psu', true)}
        </div>
        <div class="small muted" style="margin-top:8px">Clique num slot vazio para instalar uma peça da mochila, ou num slot ocupado para remover.</div>
      </div>
      <div>
        <h3>Diagnóstico</h3><div class="checks">${rows.join('')}</div>
        <div class="sep"></div>
        <div class="stat-row">
          <div class="stat"><div class="l">Processador</div><div class="v">${st.cpu}</div>${st.cores ? `<div class="small muted">${st.cores} núcleos</div>` : ''}</div>
          <div class="stat"><div class="l">Placa de vídeo</div><div class="v">${st.gpu}</div><div class="small muted">${st.igpu ? 'vídeo integrado' : st.vram ? st.vram + ' GB de vídeo' : ''}</div></div>
          <div class="stat"><div class="l">Memória</div><div class="v">${st.ram} GB</div>${st.ramMhz ? `<div class="small muted">${st.ramMhz} MHz${st.dual ? ' dual' : ''}</div>` : ''}</div>
          <div class="stat"><div class="l">Disco</div><div class="v">${st.used}/${st.storage} GB</div></div>
          <div class="stat"><div class="l">Consumo</div><div class="v ${st.psu && st.watts > st.psu ? 'bad' : ''}">${st.watts}W</div><div class="small muted">fonte: ${st.psu || '—'}W</div></div>
          <div class="stat"><div class="l">Nota geral</div><div class="v gold">${st.score}</div></div>
        </div>
        ${builds.length ? `<h3>Pedidos de montagem</h3>${builds.map(b => `<div class="li"><div class="grow"><div class="t">${esc(b.client)}</div>
          <div class="small">${ok(st.cpu >= b.req.cpu)} CPU ${b.req.cpu}+ &nbsp; ${ok(st.gpu >= b.req.gpu)} GPU ${b.req.gpu}+ &nbsp; ${ok(st.ram >= b.req.ram)} RAM ${b.req.ram}GB+ &nbsp; ${ok(st.storage >= b.req.sto)} Disco ${b.req.sto}GB+</div></div></div>`).join('')}<div class="sep"></div>` : ''}
        <h3>Seus jogos neste PC</h3>
        <div class="list">${games.map(g => { const pf = gamePerf(st, g); return `<div class="li" style="padding:7px 10px"><div class="grow">${esc(g.name)} <span class="muted small">${esc(reqLine(g))}</span></div><span class="chip" style="color:${pf.color}">${st.complete ? pf.label : '—'}</span></div>`; }).join('') || '<div class="empty">Nenhum jogo comprado ainda.</div>'}</div>
      </div></div>`;
  }
  on('me', render);
  render();
  delegate(p.body, {
    locked: () => sfx('bad'),
    add: async d => {
      const cs = find();
      const kind = parseSlot(d.slot).kind;
      const it = await chooseFromBag(`Instalar: ${SLOT_LABEL[kind]}`, x => ITEMS[x.id].cat === kind, `Nenhuma peça desse tipo (${SLOT_LABEL[kind]}) na mochila.`);
      if (!it) return;
      const err = canInstall(ITEMS[cs.id], cs.d.parts, d.slot, it);
      if (err) { const { toast } = await import('./ui.js'); toast(err, 'bad'); return; }
      const r = await act(net.call('pcInstall', { pc: uid, slot: d.slot, uid: it.uid }));
      if (r) sfx('place');
    },
    rem: async d => {
      const kind = parseSlot(d.slot).kind;
      if (kind === 'mobo' && !(await confirmBox('Remover a placa-mãe tira também processador, cooler, memórias, discos e placa de vídeo. Continuar?', 'Remover tudo'))) return;
      const r = await act(net.call('pcRemove', { pc: uid, slot: d.slot }));
      if (r) sfx('pickup');
    },
  });
}
void GAMES;
