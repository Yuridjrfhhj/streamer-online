// Menus dos jogos: a mesma estrutura, e cada jogo com a sua cara (o visual fica em gamemenus.css, por data-g).
// Gráficos e Controles são iguais em todos, porque dependem do PC e não do jogo.
import { S } from '../core.js';
import { esc } from './ui.js';
import { touch } from '../player/touchstate.js';
import { QUALITY, fpsFor, money, UP_MODES, TECH_NAME, techFor, FG_STEPS, FG_GAIN } from '/shared/logic.js';

// item do menu: [chave, título, dica, classe]
export function gmItems(items) {
  return items.filter(Boolean).map(([k, t, d, c]) => `<button class="gm-i ${c || ''}" data-gw="${k}"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</button>`).join('');
}

export function gmHtml(host, { items = [], main = '', tag, title, foot = '', cls = '' }) {
  const me = S.me;
  return `<div class="gm ${cls}">
    <header class="gm-top"><span class="gm-logo">${title || host.def.title}</span>${tag ?? host.def.tagline ? `<span class="gm-tag">${tag ?? host.def.tagline}</span>` : ''}
      <span class="gm-user">${me ? `${esc(me.name)}<i>${money(me.money)}</i>` : ''}</span></header>
    <nav class="gm-nav">${gmItems(items)}</nav>
    ${main ? `<section class="gm-main">${main}</section>` : ''}
    <footer class="gm-foot">${foot}</footer>
  </div>`;
}

// itens que todo menu tem no fim
export const gmCommon = (extra = []) => [...extra, ['gm:gfx', 'Gráficos', '', 'sec'], ['gm:keys', 'Controles', '', 'sec'], ['min', 'Área de trabalho', '', 'low'], ['quit', 'Sair do jogo', '', 'low']];

export function gmChips(list, cur, prefix) {
  return `<div class="gm-chips">${list.map(([k, n, off]) => `<button class="gm-chip ${String(k) === String(cur) ? 'on' : ''}" data-gw="${prefix}:${k}" ${off ? 'disabled' : ''}>${n}</button>`).join('')}</div>`;
}
export const gmRow = (label, html) => `<div class="gm-row"><label>${label}</label>${html}</div>`;

const fpsColor = v => (v >= 55 ? '#9ccc65' : v >= 30 ? '#ffee58' : v >= 20 ? '#ffab40' : '#ff5252');

const BY = { gpu: 'pela placa de vídeo', vram: 'pela memória de vídeo, que encheu', cpu: 'pelo processador', cores: 'pelo processador, com poucos núcleos para este jogo', monitor: 'pelo monitor' };
const ENC = { cpu: 'o processador', gpu: 'a placa de vídeo', cap: 'a placa de captura' };
const gb = v => String(Math.round(v * 10) / 10).replace('.', ',');

// Gráficos: o que o PC tira em cada opção e quem está segurando o FPS.
// Upscaling e geração de quadros dependem da geração que a placa e o jogo têm em comum.
function graphicsHtml(host) {
  const opts = host.fpsOpts();
  const calc = o => fpsFor(host.stats, host.game, { ...opts, ...o });
  const presets = Object.values(QUALITY).map(q => {
    const r = calc({ q: q.key }), v = Math.round(r.fps);
    return `<button class="gm-chip big ${q.key === host.qKey ? 'on' : ''}" data-gw="q:${q.key}">${q.name}<small style="color:${fpsColor(v)}">${v} FPS${r.vramShort ? ' ⚠' : ''}</small></button>`;
  }).join('');
  const G = host.game.tech || {};               // até onde o jogo vai
  const mine = host.stats.tech || {};           // o que a placa tem
  const T = techFor(host.stats, host.game);     // o que dá para usar aqui
  const top = techFor({ tech: { dlsz: 9, fsz: 9 } }, host.game);
  const up = host.up;
  const on = up.t !== 'off' && T[up.t] ? up.t : 'off';
  const upChips = [['off', 'Desligado']];
  if (G.dlsz) upChips.push(['dlsz', `DLSZ ${T.dlsz || G.dlsz}`, !T.dlsz]);
  if (G.fsz) upChips.push(['fsz', `FSZ ${T.fsz || G.fsz}`, !T.fsz]);
  const modes = Object.values(UP_MODES).map(m => {
    const v = Math.round(calc({ up: on, upMode: m.key }).fps);
    return `<button class="gm-chip big ${up.m === m.key ? 'on' : ''}" data-gw="upm:${m.key}">${m.name}<small style="color:${fpsColor(v)}">${v} FPS</small></button>`;
  }).join('');
  const steps = FG_STEPS.filter(m => m <= T.fg);
  const fgCur = steps.filter(m => m <= (+up.fg || 0)).pop() || 0;
  let fgRow = '';
  if (top.fg) {
    fgRow = gmRow(TECH_NAME.fg, steps.length
      ? gmChips([[0, 'Desligada'], ...steps.map(m => [m, `×${m} • ${Math.round(calc({ fg: m }).fps)} FPS`])], fgCur, 'fg')
      : '<span class="gm-note">Sua placa não cria quadros. Isso vem com o FSZ 3 (RTZ, Arko e RZ 6000 em diante) e com o DLSZ 3 (RTZ 4000 em diante).</span>');
  }
  const gen = [];
  if (G.dlsz && !mine.dlsz) gen.push('O DLSZ é só das NVIDEO RTZ.');
  else if (G.dlsz && T.dlsz < G.dlsz) gen.push(`Este jogo vai até o DLSZ ${G.dlsz}, e a sua placa roda o DLSZ ${T.dlsz}.`);
  if (G.fsz && T.fsz < G.fsz) gen.push(`Este jogo vai até o FSZ ${G.fsz}, e a sua placa roda o FSZ ${T.fsz}.`);
  if (top.fg > T.fg && T.fg) gen.push(`Com uma placa mais nova, a geração de quadros aqui chega a ×${top.fg}.`);
  if (gen.length) gen.push('Cada geração amplia a imagem com mais nitidez.');
  const upHtml = `${gmRow('Upscaling', gmChips(upChips, on, 'up'))}
      ${on !== 'off' ? gmRow('Modo', `<div class="gm-chips">${modes}</div>`) : ''}
      ${fgRow}
      ${gen.length ? `<div class="gm-note">${gen.join(' ')}</div>` : ''}`;
  const d = host.display, f = host.fpsInfo;
  const stat = (l, v, bad) => `<span class="${bad ? 'bad' : ''}"><small>${l}</small><b>${v}</b></span>`;
  const tail = [`Monitor ${d.res[0]}×${d.res[1]} a ${d.hz} Hz`];
  if (f.fgMult) tail.push(`${Math.round(f.fps / FG_GAIN[f.fgMult])} quadros são de verdade, o resto é criado`);
  if (f.coreShort) tail.push(`o jogo usa ${f.threads} núcleos e o seu processador tem ${f.cores}`);
  if (host.hitch) tail.push(`vai engasgar: ${host.hitch.why.join(', ')}`);
  if (f.enc) tail.push(`a live está sendo codificada por ${ENC[f.enc]}`);
  const pcNotes = [...(host.stats.warnings || []), ...(host.stats.notes || [])];
  return `<div class="gm-panel gm-gfx">
    <h3>Gráficos</h3>
    <div class="gm-fps"><b style="color:${fpsColor(f.fps)}">${Math.round(f.fps)}</b><span>FPS<small>limitado ${BY[f.by]}</small></span>
      <div class="gm-stats">${stat('Piores momentos', `${Math.round(f.low)} FPS`)}${stat('Placa de vídeo', `${Math.round(f.gpu)} FPS`, f.by === 'gpu' || f.by === 'vram')}${stat('Processador', `${Math.round(f.cpu)} FPS`, f.by === 'cpu' || f.by === 'cores')}${stat('Memória de vídeo', `${gb(f.vramNeed)} de ${gb(f.vram)} GB`, f.vramShort)}</div></div>
    ${gmRow('Predefinição', `<div class="gm-chips">${presets}</div>`)}
    ${upHtml}
    <div class="gm-note">${tail.join(' • ')}</div>
    ${pcNotes.length ? `<div class="gm-note">${pcNotes.map(esc).join(' • ')}</div>` : ''}
  </div>`;
}

function keysHtml(host) {
  return `<div class="gm-panel gm-keys"><h3>Controles</h3>
    ${touch.on ? `<div class="gm-note">No toque, os botões aparecem na tela durante a partida. ${esc(host.def.hint || '')}</div>` : `<div class="gm-keygrid">${host.def.keys.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`}
  </div>`;
}

export function gmSubpage(host) {
  const main = host.gmPage === 'gfx' ? graphicsHtml(host) : keysHtml(host);
  return gmHtml(host, { items: [['gm:back', 'Voltar', '', 'pri']], main, cls: 'gm-sub' });
}

// cliques comuns: true quando já resolveu
export function gmClick(host, k) {
  if (k === 'gm:gfx') { host.gmPage = 'gfx'; host.showMenu(host.first); return true; }
  if (k === 'gm:keys') { host.gmPage = 'keys'; host.showMenu(host.first); return true; }
  if (k === 'gm:back') { host.gmPage = null; host.showMenu(host.first); return true; }
  if (k.startsWith('up:')) { host.setUpscale({ t: k.slice(3) }); host.showMenu(host.first); return true; }
  if (k.startsWith('upm:')) { host.setUpscale({ m: k.slice(4) }); host.showMenu(host.first); return true; }
  if (k.startsWith('fg:')) { host.setUpscale({ fg: +k.slice(3) || 0 }); host.showMenu(host.first); return true; }
  return false;
}

// jogos sem menu próprio (Ferro-Velho)
export function defaultMenu(host, first) {
  const d = host.def;
  const items = first
    ? gmCommon([['play', 'Jogar', d.playHint || d.sub, 'pri']])
    : gmCommon([['play', 'Continuar', '', 'pri'], ['restart', 'Recomeçar', '']]);
  host.over.innerHTML = gmHtml(host, { items, tag: first ? d.tagline : 'Pausado' });
}

export function gmLoading(host, secs, disk) {
  return `<div class="gm gm-loading"><header class="gm-top"><span class="gm-logo">${host.def.title}</span></header>
    <footer class="gm-foot"><div class="gw-load"><i style="animation-duration:${secs}s"></i></div><span>${host.def.loading} Lendo do ${disk}.</span></footer></div>`;
}
