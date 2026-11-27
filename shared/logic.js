// Regras puras do jogo (sem estado) — usadas pelo servidor e pelo navegador.
import { ITEMS } from './items.js';
import { GAME_BY_ID, GAMES } from './games.js';
import { NET_PLANS, RULES } from './data.js';
import { OS_GB, PROGRAMS, PROGRAM_BY_ID } from './software.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- PC
export const PART_SLOTS = ['mobo', 'cpu', 'cooler', 'gpu', 'psu', 'ram0', 'ram1', 'ram2', 'ram3', 'sto0', 'sto1', 'sto2', 'sto3'];
export const SLOT_CAT = { mobo: 'mobo', cpu: 'cpu', cooler: 'cooler', gpu: 'gpu', psu: 'psu', ram: 'ram', sto: 'sto' };
export const SLOT_LABEL = { mobo: 'Placa-mãe', cpu: 'Processador', cooler: 'Cooler', gpu: 'Placa de vídeo', psu: 'Fonte', ram: 'Memória', sto: 'Armazenamento' };

export function emptyParts() {
  return { mobo: null, cpu: null, cooler: null, gpu: null, psu: null, ram: [null, null, null, null], sto: [null, null, null, null] };
}

// 'ram2' -> { kind: 'ram', idx: 2 }
export function parseSlot(slot) {
  const m = /^(ram|sto)(\d)$/.exec(slot);
  if (m) return { kind: m[1], idx: +m[2] };
  return { kind: slot, idx: -1 };
}

export function getPart(parts, slot) {
  const s = parseSlot(slot);
  if (s.idx >= 0) return (parts[s.kind] || [])[s.idx] || null;
  return parts[s.kind] || null;
}

// Tamanhos de placa-mãe: um gabinete aceita placas do tamanho dele ou menores.
export const FORMS = ['itx', 'matx', 'atx'];
export const FORM_NAME = { itx: 'Mini-ITX', matx: 'Micro-ATX', atx: 'ATX' };
export const formFits = (caseForm, moboForm) => FORMS.indexOf(moboForm) <= FORMS.indexOf(caseForm || 'atx');
export const formsAccepted = caseForm => FORMS.filter(f => formFits(caseForm, f)).map(f => FORM_NAME[f]);
// comprimento máximo da placa de vídeo (m)
export const gpuMaxLen = caseDef => caseDef.gpuMax ?? Math.round(((caseDef.pl ? caseDef.pl.d : 0.46) - 0.06) * 100) / 100;
export const gpuFits = (caseDef, gpuDef) => !gpuDef.len || gpuDef.len <= gpuMaxLen(caseDef) + 1e-9;
export const cm = m => Math.round(m * 100);

// Retorna mensagem de erro, ou null se a peça pode ser instalada no slot.
export function canInstall(caseDef, parts, slot, partItem) {
  const def = ITEMS[partItem.id];
  if (!def) return 'Peça desconhecida.';
  const s = parseSlot(slot);
  if (def.cat !== s.kind) return `Esse slot é para ${SLOT_LABEL[s.kind].toLowerCase()}.`;
  if (getPart(parts, slot)) return 'Já existe uma peça nesse slot.';
  const mobo = parts.mobo ? ITEMS[parts.mobo.id] : null;
  if (s.kind === 'mobo') {
    if (!formFits(caseDef.form, def.form)) return `Placa-mãe ${FORM_NAME[def.form]} não cabe nesse gabinete (aceita só ${formsAccepted(caseDef.form).join(' e ')}).`;
    return null;
  }
  if (s.kind === 'psu') return null;
  if (!mobo) return 'Instale a placa-mãe primeiro.';
  if (s.kind === 'gpu' && !gpuFits(caseDef, def)) return `Placa de vídeo comprida demais para esse gabinete (${cm(def.len)} cm; cabe até ${cm(gpuMaxLen(caseDef))} cm).`;
  if (s.kind === 'cpu' && def.socket !== mobo.socket) return `Soquete incompatível: a placa é ${mobo.socket} e o processador ${def.socket}.`;
  if (s.kind === 'cooler' && !parts.cpu) return 'Instale o processador antes do cooler.';
  if (s.kind === 'ram') {
    if (s.idx >= mobo.ramSlots) return `Essa placa-mãe só tem ${mobo.ramSlots} slots de memória.`;
    if (def.ramType !== mobo.ramType) return `Memória ${def.ramType} não encaixa (a placa usa ${mobo.ramType}).`;
  }
  if (s.kind === 'sto' && s.idx >= mobo.stoSlots) return `Essa placa-mãe só tem ${mobo.stoSlots} conexões de armazenamento.`;
  return null;
}

export function pcStats(pc) {
  const cdef = ITEMS[pc.id] || {};
  const P = (pc.d && pc.d.parts) || emptyParts();
  const D = it => (it ? ITEMS[it.id] : null);
  const mobo = D(P.mobo), cpu = D(P.cpu), cooler = D(P.cooler), gpu = D(P.gpu), psu = D(P.psu);
  const ramItems = (P.ram || []).filter(Boolean), stoItems = (P.sto || []).filter(Boolean);
  const rams = ramItems.map(D), stos = stoItems.map(D);
  const missing = [], problems = [], warnings = [];
  if (!mobo) missing.push('placa-mãe');
  if (!cpu) missing.push('processador');
  if (!cooler) missing.push('cooler');
  if (!rams.length) missing.push('memória RAM');
  // sem placa de vídeo, o PC usa o vídeo integrado do processador (se tiver)
  const igpu = !gpu && cpu && cpu.igpu ? cpu.igpu : 0;
  if (!gpu && !igpu) missing.push(cpu && !cpu.igpu ? 'placa de vídeo (esse processador não tem vídeo integrado)' : 'placa de vídeo');
  if (!psu) missing.push('fonte');
  if (!stos.length) missing.push('armazenamento');
  const all = [P.mobo, P.cpu, P.cooler, P.gpu, P.psu, ...ramItems, ...stoItems].filter(Boolean);
  for (const it of all) if (it.d && it.d.broken) problems.push(`${ITEMS[it.id].name} com defeito`);
  if (mobo && !formFits(cdef.form, mobo.form)) problems.push(`Placa-mãe ${FORM_NAME[mobo.form]} não cabe no gabinete`);
  if (gpu && cdef.pl && !gpuFits(cdef, gpu)) problems.push('Placa de vídeo comprida demais para o gabinete');
  if (mobo && cpu && mobo.socket !== cpu.socket) problems.push('Processador incompatível com a placa-mãe');
  if (mobo) for (const r of rams) if (r.ramType !== mobo.ramType) { problems.push('Memória incompatível com a placa-mãe'); break; }
  const watts = (cpu ? cpu.w : 0) + (gpu ? gpu.w : 0) + 50 + rams.length * 5 + stos.length * 6 + (cooler && cooler.tier >= 3 ? 12 : 0);
  if (psu && watts > psu.watts) problems.push(`Fonte fraca: o PC precisa de ${watts}W`);
  const notes = [];
  let cpuScore = cpu ? cpu.score : 0;
  let gpuScore = gpu ? gpu.score : igpu;
  if (cpu && cooler) {
    const eff = cooler.tier + ((cdef.air || 0) >= 2 ? 1 : 0);
    if (eff < cpu.coolReq) { cpuScore *= 0.7; warnings.push('Processador superaquecendo (cooler fraco)'); }
  }
  // gabinete: quanto mais o conjunto gasta, mais ventilação ele pede
  const air = cdef.air || 0, needAir = watts > 650 ? 3 : watts > 450 ? 2 : watts > 280 ? 1 : 0;
  if (gpu && air < needAir) {
    gpuScore *= 1 - 0.06 * (needAir - air);
    cpuScore *= 1 - 0.03 * (needAir - air);
    warnings.push(`Gabinete abafado para esse conjunto (ventilação ${air}, o ideal é ${needAir} ou mais)`);
  }
  // memória: pentes diferentes rodam na velocidade do mais lento, e a placa-mãe de entrada não passa de um certo ponto
  const lim = mobo ? moboLimits(mobo) : { ram: 99999, w: 99999 };
  const fastest = rams.reduce((a, r) => Math.max(a, r.mhz || 0), 0), slowest = rams.reduce((a, r) => Math.min(a, r.mhz || 99999), 99999);
  const ramMhz = rams.length ? Math.min(slowest, lim.ram) : 0;
  const ramType = rams.length ? rams[0].ramType : mobo ? mobo.ramType : '';
  if (rams.length) {
    cpuScore *= ramSpeedFactor(ramType, ramMhz);
    if (slowest < fastest) notes.push(`Pentes de velocidades diferentes: todos rodam a ${ramMhz} MHz`);
    else if (ramMhz < fastest) notes.push(`Esta placa-mãe limita a memória a ${ramMhz} MHz`);
    if (rams.length === 1) notes.push('Um pente só: dois pentes rendem mais (dual channel)');
  }
  if (rams.length >= 2) cpuScore *= 1.05;
  if (cpu && mobo && cpu.w > lim.w) { cpuScore *= 0.92; warnings.push('Placa-mãe de entrada segurando o processador: ele gasta mais do que ela entrega bem'); }
  if (cpu && mobo && mobo.chip >= 3) cpuScore *= 1.02;
  // vídeo integrado usa a memória do PC: dois pentes e memória rápida fazem muita diferença
  if (igpu) gpuScore *= (rams.length >= 2 ? 1.25 : 1) * (0.9 + 0.1 * ramMhz / (ramType === 'DDR5' ? 4800 : 2666));
  const load = psu ? watts / psu.watts : 0;
  if (psu && load > 0.92 && load <= 1) { cpuScore *= 0.97; gpuScore *= 0.97; warnings.push('Fonte trabalhando no limite: o PC perde um pouco de fôlego'); }
  const ram = rams.reduce((a, r) => a + r.gb, 0);
  const storage = stos.reduce((a, s) => a + s.gb, 0);
  // o disco guarda o sistema, os programas e os jogos
  let used = stos.length ? OS_GB : 0;
  const games = (pc.d && pc.d.games) || {};
  for (const gid of Object.keys(games)) if (GAME_BY_ID[gid]) used += GAME_BY_ID[gid].size;
  for (const aid of Object.keys((pc.d && pc.d.apps) || {})) if (PROGRAM_BY_ID[aid]) used += PROGRAM_BY_ID[aid].size;
  let rgb = cdef.look && cdef.look.rgb ? 1 : 0;
  for (const d of [mobo, cooler, gpu, ...rams]) if (d && d.rgb) rgb += d.rgb === true ? 1 : +d.rgb || 1;
  const complete = missing.length === 0 && problems.length === 0;
  const tech = gpu ? gpuTech(gpu) : { dlsz: 0, fsz: igpu ? (igpu >= 6 ? 2 : 1) : 0, fg: 0, enc: 0 };
  return {
    complete, missing, problems, warnings, notes,
    cpu: Math.round(cpuScore), gpu: Math.round(gpuScore), ram, storage, used, watts, stoSpeed: stos.reduce((a, s) => Math.max(a, s.speed || 1), 1),
    cores: cpu ? cpu.cores || 4 : 0, vram: gpu ? gpu.vram || 2 : igpu ? Math.min(4, Math.max(1, Math.floor(ram / 4))) : 0, ramMhz, ramType, dual: rams.length >= 2,
    // o que sai da tomada: fonte eficiente desperdiça menos
    wall: Math.round(watts * (psu ? psu.eff || 1 : 1)), load,
    psu: psu ? psu.watts : 0, hash: gpu ? gpu.mh : 0, rgb, igpu: !!igpu, tech,
    score: Math.round(cpuScore * 0.35 + gpuScore * 0.5 + Math.min(ram, 64) * 0.6),
  };
}

// Placa-mãe: a de entrada limita a velocidade da memória e sofre com processador que gasta muito
export function moboLimits(m) {
  const c = m.chip || 2;
  if (c >= 3) return { ram: 99999, w: 99999 };
  if (c === 2) return { ram: m.ramType === 'DDR5' ? 6400 : 3600, w: 160 };
  return { ram: m.ramType === 'DDR5' ? 5200 : (/1151|1200/.test(m.socket) ? 2666 : 3200), w: 95 };
}
// Memória mais rápida ajuda o processador (a referência é DDR4 2666)
export function ramSpeedFactor(type, mhz) {
  if (!mhz) return 1;
  return type === 'DDR5' ? 1.05 + (mhz - 5600) / 800 * 0.03 : 1 + (mhz - 2666) / 800 * 0.045;
}

// o que cabe num disco novo, além do sistema e dos programas
export function diskFit(gb) {
  let free = gb - OS_GB - PROGRAMS.reduce((a, x) => a + x.size, 0);
  let games = 0;
  for (const g of [...GAMES].sort((a, b) => a.size - b.size)) if (free >= g.size) { free -= g.size; games++; }
  return { games, total: GAMES.length, free };
}

const MIN_RATE = 0.6;   // abaixo disto o jogo não abre

// a peça mais barata à venda que alcança uma nota
function partFor(cat, score) {
  let best = null;
  for (const d of Object.values(ITEMS)) if (d.cat === cat && d.shop && d.score >= score && (!best || d.price < best.price)) best = d;
  return best ? best.name : '';
}
// quanto de memória de vídeo o jogo ocupa no Médio em 1080p, e quantos núcleos ele aproveita
export const gameVram = g => g.vram ?? (g.gpu < 10 ? 1.5 : g.gpu < 20 ? 3 : g.gpu < 30 ? 4 : g.gpu < 50 ? 6 : 8);
export const gameThreads = g => g.threads ?? (g.cpu < 20 ? 2 : g.cpu < 40 ? 4 : g.cpu < 56 ? 6 : 8);
// Três degraus, sempre em 1080p: mínimo (abre, por volta de 20 FPS no Baixo), 30 FPS no Médio e 60 FPS no Médio.
export function gameReq(g) {
  const mk = (kc, kg, ram) => {
    const r = { cpu: Math.ceil(g.cpu * kc), gpu: Math.ceil(g.gpu * kg), ram };
    r.cpuName = partFor('cpu', r.cpu); r.gpuName = partFor('gpu', r.gpu);
    return r;
  };
  const ramUp = v => [4, 8, 12, 16, 24, 32, 48, 64].find(x => x >= v) || 64;
  const min = mk(MIN_RATE, MIN_RATE, g.ram), ok = mk(1, 1.5, ramUp(g.ram * 1.5)), top = mk(2, 3, g.ram * 2);
  return { min, ok, top, rec: ok, size: g.size, vram: gameVram(g), threads: gameThreads(g) };
}
export function reqLine(g) { const m = gameReq(g).min; return `Mínimo: ${m.cpuName}, ${m.gpuName}, ${m.ram} GB`; }

// ---------------------------------------------------------------- upscaling e geração de quadros, por geração
// DLSZ é só das NVIDEO RTZ; FSZ roda em qualquer placa. Cada geração amplia melhor a imagem
// (k = quanto do ganho ela entrega, extra = nitidez a mais) e as mais novas criam quadros (fg = até quantas vezes).
export const UPSCALERS = {
  dlsz: { key: 'dlsz', name: 'DLSZ', v: { 2: { k: 1, extra: 0.06, fg: 0 }, 3: { k: 1, extra: 0.07, fg: 2 }, 4: { k: 1.08, extra: 0.1, fg: 4 }, 5: { k: 1.16, extra: 0.14, fg: 6 } } },
  fsz: { key: 'fsz', name: 'FSZ', v: { 1: { k: 0.8, extra: -0.04, fg: 0 }, 2: { k: 0.9, extra: 0, fg: 0 }, 3: { k: 0.92, extra: 0.02, fg: 2 }, 4: { k: 1.05, extra: 0.09, fg: 3 } } },
};
export const UP_MODES = { q: { key: 'q', name: 'Qualidade', scale: 0.77, gain: 1.3 }, b: { key: 'b', name: 'Equilibrado', scale: 0.67, gain: 1.5 }, p: { key: 'p', name: 'Desempenho', scale: 0.5, gain: 1.85 } };
export const FG_STEPS = [2, 3, 4, 6];
export const FG_GAIN = { 2: 1.7, 3: 2.3, 4: 2.85, 6: 3.8 };
export const TECH_NAME = { dlsz: 'DLSZ', fsz: 'FSZ', fg: 'Geração de quadros' };
const fgOf = (dlsz, fsz) => Math.max(dlsz >= 2 ? UPSCALERS.dlsz.v[dlsz].fg : 0, fsz >= 1 ? UPSCALERS.fsz.v[fsz].fg : 0);

// O que cada família de placa traz. enc = codificador de vídeo da placa (alivia o processador na live).
// DLSZ 2: RTZ 2000 e 3000 • DLSZ 3: RTZ 4000 • DLSZ 4: RTZ 5000 • DLSZ 5: RTZ 6000 e Titã
// FSZ 1: placas antigas e vídeo integrado • FSZ 2: GTZ 1000 e RZ 500 em diante • FSZ 3: RTZ, Arko e RZ 6000/7000 • FSZ 4: RZ 9000
export function gpuTech(def) {
  if (!def) return { dlsz: 0, fsz: 0, fg: 0, enc: 0 };
  const n = def.name;
  const rtz = /RTZ\s*(\d{4})?/.exec(n), rz = /\bRZ\s*(\d{3,4})/.exec(n), gtz = /\bGTZ?\s*(\d{3,4})/.exec(n);
  let dlsz = 0, fsz = 1, enc = 0;
  if (rtz) { const g = rtz[1] ? +rtz[1] : 9999; dlsz = g >= 6000 ? 5 : g >= 5000 ? 4 : g >= 4000 ? 3 : 2; fsz = 3; enc = 2; }
  else if (rz) { const g = +rz[1]; fsz = g >= 9000 ? 4 : g >= 6000 ? 3 : g >= 500 ? 2 : 1; enc = g >= 7000 ? 2 : g >= 6000 ? 1 : 0; }
  else if (/Arko/.test(n)) { fsz = 3; enc = 2; }
  else if (gtz) { const g = +gtz[1]; fsz = g >= 1000 ? 2 : 1; enc = g >= 1600 ? 1 : 0; }
  return { dlsz, fsz, fg: fgOf(dlsz, fsz), enc };
}
// o que este PC consegue usar neste jogo: a versão mais nova que a placa e o jogo têm em comum
export function techFor(stats, game) {
  const t = (stats && stats.tech) || {}, g = game.tech || {};
  const dlsz = Math.min(t.dlsz || 0, g.dlsz || 0), fsz = Math.min(t.fsz || 0, g.fsz || 0);
  return { dlsz: dlsz >= 2 ? dlsz : 0, fsz, fg: fgOf(dlsz, fsz) };
}
export const techText = t => [t.dlsz ? `DLSZ ${t.dlsz}` : '', t.fsz ? `FSZ ${t.fsz}` : '', t.fg ? `quadros até ×${t.fg}` : ''].filter(Boolean).join(' • ');
export const techLine = def => techText(gpuTech(def));
export const gameTechText = g => { const t = g.tech || {}; return techText({ dlsz: t.dlsz || 0, fsz: t.fsz || 0, fg: fgOf(t.dlsz || 0, t.fsz || 0) }); };

export function gamePerf(stats, game) {
  if (game.noGame) return { r: 9, label: 'Área de trabalho', f: 1, color: '#9aa4b2' };
  // sem a memória mínima o jogo nem abre
  if (stats.ram < game.ram) return { r: 0, label: 'Não roda', f: 0, color: '#ff5252' };
  const r = Math.min(stats.cpu / game.cpu, stats.gpu / game.gpu, stats.ram / game.ram);
  if (r < MIN_RATE) return { r, label: 'Não roda', f: 0, color: '#ff5252' };
  if (r < 1) return { r, label: 'Travando', f: 0.35 + 0.65 * (r - 0.6) / 0.4, color: '#ffab40' };
  if (r < 1.5) return { r, label: 'Médio', f: 1, color: '#ffee58' };
  if (r < 2.2) return { r, label: 'Alto', f: 1.07, color: '#9ccc65' };
  return { r, label: 'Ultra', f: 1.15, color: '#40c4ff' };
}

// ---------------------------------------------------------------- desempenho real nos jogos
// Predefinições de gráficos: gpu/cpu dizem quanto cada uma rende (quanto menor, mais pesado); vram = quanto de memória de vídeo ocupa.
export const QUALITY = {
  low: { key: 'low', name: 'Baixo', gpu: 1.7, cpu: 1.1, vram: 0.6, scale: 0.62, shadows: false, shadow: 0, aa: false, far: 80, props: false, color: '#ffab40' },
  med: { key: 'med', name: 'Médio', gpu: 1, cpu: 1, vram: 1, scale: 0.8, shadows: false, shadow: 0, aa: false, far: 120, props: true, color: '#ffee58' },
  high: { key: 'high', name: 'Alto', gpu: 0.68, cpu: 0.93, vram: 1.35, scale: 1, shadows: true, shadow: 1024, aa: true, far: 170, props: true, color: '#9ccc65' },
  ultra: { key: 'ultra', name: 'Ultra', gpu: 0.45, cpu: 0.85, vram: 1.75, scale: 1, shadows: true, shadow: 2048, aa: true, far: 230, props: true, color: '#40c4ff' },
};

// FPS que este PC tira neste jogo: o mais fraco entre a placa de vídeo e o processador.
// Placa de vídeo: sofre com resolução e gráficos altos, ganha com upscaling e despenca se faltar memória de vídeo.
// Processador: perde se tiver menos núcleos do que o jogo usa, e a live pesa nele (menos com núcleos sobrando,
// quase nada se a placa de vídeo ou uma placa de captura codificam o vídeo).
export function fpsFor(stats, game, { res = [1920, 1080], q = 'med', hz = 60, live = false, capture = 0, up = null, upMode = 'q', fg = 0 } = {}) {
  const Q = QUALITY[q] || QUALITY.med;
  const px = (res[0] * res[1]) / (1920 * 1080);
  const T = techFor(stats, game);
  const ver = up && UPSCALERS[up] && T[up] ? UPSCALERS[up].v[T[up]] : null;
  const upGain = ver ? 1 + ((UP_MODES[upMode] || UP_MODES.q).gain - 1) * ver.k : 1;
  const fgWant = fg === true ? 2 : +fg || 0;
  const fgMult = T.fg ? FG_STEPS.filter(m => m <= Math.min(fgWant, T.fg)).pop() || 0 : 0;
  const fgGain = fgMult ? FG_GAIN[fgMult] : 1;
  // memória de vídeo
  const vramNeed = gameVram(game) * Q.vram * Math.sqrt(px) * (ver ? 0.88 : 1) + (fgMult ? 0.4 : 0);
  const vram = stats.vram || 0;
  const vramK = vram && vramNeed > vram ? Math.pow(vram / vramNeed, 1.4) : 1;
  let gpu = 20 * (stats.gpu / Math.max(1, game.gpu)) * Q.gpu * upGain / Math.pow(px, 0.6) * vramK;
  // núcleos
  const threads = gameThreads(game), cores = stats.cores || 4;
  const coreK = cores >= threads ? 1 : 0.7 + 0.3 * cores / threads;
  let cpu = 30 * (stats.cpu / Math.max(1, game.cpu)) * Q.cpu * coreK;
  // live: quem codifica o vídeo? Vale a opção que deixar mais FPS.
  let enc = '';
  if (live) {
    const spare = cores - Math.min(threads, cores);
    const ways = [['cpu', spare >= 4 ? 0.95 : spare >= 2 ? 0.88 : spare >= 1 ? 0.84 : 0.8, 1]];
    const e = (stats.tech && stats.tech.enc) || 0;
    if (e) ways.push(['gpu', 0.97, e >= 2 ? 0.97 : 0.93]);
    if (capture) ways.push(['cap', capture >= 2 ? 0.99 : 0.94, 1]);
    const best = ways.sort((a, b) => Math.min(gpu * b[2], cpu * b[1]) - Math.min(gpu * a[2], cpu * a[1]))[0];
    enc = best[0]; cpu *= best[1]; gpu *= best[2];
  }
  // a geração de quadros cria quadros entre os de verdade, e vale até com o processador no limite
  const base = Math.min(gpu, cpu);
  const raw = base * fgGain;
  const fps = Math.min(raw, hz);
  // 1% low: os piores momentos. Pouca memória, memória de vídeo cheia, poucos núcleos e HD lento derrubam
  const ramR = stats.ram / Math.max(1, game.ram);
  let lowK = 0.8;
  if (ramR < 2) lowK *= ramR < 1.5 ? 0.82 : 0.92;
  if (vramK < 1) lowK *= 0.75;
  if (coreK < 1) lowK *= 0.9;
  if (game.size >= 36 && (stats.stoSpeed || 1) < 2) lowK *= 0.9;
  if (fgMult) lowK *= 0.95;
  const drawn = Math.min(base, hz / fgGain);
  return {
    fps, raw, gpu, cpu, low: fps * lowK, by: raw >= hz ? 'monitor' : gpu < cpu ? (vramK < 1 ? 'vram' : 'gpu') : (coreK < 1 ? 'cores' : 'cpu'),
    vramNeed, vram, vramShort: vramK < 1, threads, cores, coreShort: coreK < 1, enc, fgMult, up: ver ? up : '', upVer: ver ? T[up] : 0,
    useGpu: Math.min(1, drawn / Math.max(1e-6, gpu)), useCpu: Math.min(1, drawn / Math.max(1e-6, cpu)),
  };
}

// a melhor qualidade que ainda roda com pelo menos 30 FPS
export function autoQuality(stats, game, opts) {
  for (const k of ['ultra', 'high', 'med']) if (fpsFor(stats, game, { ...opts, q: k }).raw >= (k === 'med' ? 30 : 45)) return k;
  return 'low';
}

// Engasgos: de quantos em quantos segundos e por quantos milissegundos, e por quê.
export function hitchesFor(stats, game, opts = null) {
  const why = [];
  let every = 0, ms = 0;
  const add = (e, m, w) => { every = every ? Math.min(every, e) : e; ms = Math.max(ms, m); why.push(w); };
  const r = stats.ram / Math.max(1, game.ram);
  if (r < 1) add(2, 380, 'falta memória');
  else if (r < 2) add(7, 130, 'pouca memória');
  if (opts && fpsFor(stats, game, opts).vramShort) add(4, 170, 'memória de vídeo cheia');
  if (game.size >= 36 && (stats.stoSpeed || 1) < 2) add(14, 160, 'HD lento carregando o cenário');
  return every ? { every, ms, why } : null;
}

// HD demora para carregar o jogo; NVMe abre quase na hora.
export const loadSecondsFor = stats => [5, 5, 2.4, 1.2, 0.7][stats.stoSpeed || 1] || 2.4;

// ---------------------------------------------------------------- monitor
const FALLBACK_MONITOR = { inch: 19, res: [1366, 768], hz: 60, panel: 'tn' };
export const monitorDef = id => (id && ITEMS[id] && ITEMS[id].res ? ITEMS[id] : FALLBACK_MONITOR);
export const PANEL_NAME = { tn: 'TN', va: 'VA', ips: 'IPS', oled: 'OLED' };
export const monitorSpecLine = d => (d.res ? `${d.inch}" • ${d.res[0]}×${d.res[1]} • ${d.hz} Hz • ${PANEL_NAME[d.panel] || ''}` : '');

// ---------------------------------------------------------------- canal: afiliado e parceiro
export function partnerStatus(ch, liveMinutes = 0) {
  const f = Math.floor(ch.followers), s = Math.floor(ch.subs), h = (ch.minutes + liveMinutes) / 60;
  return {
    f, s, h,
    needF: RULES.partnerFollowers, needS: RULES.partnerSubs, needH: RULES.partnerHours,
    ok: f >= RULES.partnerFollowers && s >= RULES.partnerSubs && h >= RULES.partnerHours,
  };
}
export const channelRank = ch => (ch.partner ? 'Parceiro' : ch.aff ? 'Afiliado' : 'Canal novo');
export const channelShare = ch => (ch.partner ? 1 : ch.aff ? RULES.affiliateShare : 0);

// quanto o upload do plano pesa na qualidade da live, e quanto tempo leva para baixar um jogo
export const netFactor = up => clamp(0.45 + 0.11 * Math.log(1 + up), 0.5, 1.12);
export const downloadSeconds = (gb, down) => 3 + gb * 6 / Math.sqrt(down);

// bônus do roteador na qualidade da internet da live e do painel de atalhos nas interações
export const ROUTER_NET = [1, 1.02, 1.04, 1.06];
export const deckMult = setup => (setup && setup.deck ? (setup.deck >= 2 ? 1.3 : 1.2) : 1);

// Periféricos e acessórios perto do PC
export function setupFor(placed, pc) {
  const s = { monitor: 0, monitors: 0, monId: null, keyboard: 0, mouse: 0, headset: 0, mic: 0, cam: 0, light: 0, green: false, deck: 0, capture: 0, router: 0, chair: null };
  const R = RULES.peripheralRange;
  const monPx = d => (d && d.res ? d.res[0] * d.res[1] * 10 + d.inch : 0);
  for (const it of placed) {
    if (it.uid === pc.uid) continue;
    const def = ITEMS[it.id];
    if (!def) continue;
    const dist = Math.hypot(it.x - pc.x, it.z - pc.z);
    if (dist > R || Math.abs((it.y || 0) - (pc.y || 0)) > 1.6) continue;
    switch (def.cat) {
      case 'monitor':
        s.monitor = Math.max(s.monitor, def.tier);
        s.monitors++;
        // com mais de um, a tela principal é a de maior resolução
        if (monPx(def) > monPx(ITEMS[s.monId])) s.monId = def.id;
        break;
      case 'keyboard': s.keyboard = Math.max(s.keyboard, def.tier); break;
      case 'mouse': s.mouse = Math.max(s.mouse, def.tier); break;
      case 'headset': s.headset = Math.max(s.headset, def.tier); s.mic = Math.max(s.mic, def.micTier || 0); break;
      case 'mic': s.mic = Math.max(s.mic, def.tier); break;
      case 'webcam': s.cam = Math.max(s.cam, def.tier); break;
      case 'light': s.light = Math.min(3, s.light + def.tier); break;
      case 'green': s.green = true; break;
      case 'deck': s.deck = Math.max(s.deck, def.tier || 1); break;
      case 'capture': s.capture = Math.max(s.capture, def.tier || 1); break;
      case 'router': s.router = Math.max(s.router, def.tier || 1); break;
      case 'chair': if (dist <= 1.8) s.chair = s.chair === null ? def.comfort : Math.min(s.chair, def.comfort); break;
    }
  }
  return s;
}

export function setupMissing(setup) {
  const m = [];
  if (!setup.monitor) m.push('monitor');
  if (!setup.keyboard) m.push('teclado');
  if (!setup.mouse) m.push('mouse');
  return m;
}

export function decorScore(placed) {
  let sum = 0;
  for (const it of placed) {
    const def = ITEMS[it.id];
    if (!def) continue;
    sum += def.decor || 0;
    if (def.cat === 'case' && it.d && it.d.parts) sum += pcStats(it).rgb;
  }
  return Math.round(100 * (1 - Math.exp(-sum / 40)));
}

export function needsFactor(n) {
  const avg = (n.hunger + n.thirst + n.energy + n.hygiene) / 4;
  let f = avg >= 60 ? 1 : 0.7 + 0.3 * avg / 60;
  if (Math.min(n.hunger, n.thirst, n.energy) < 15) f *= 0.85;
  return f;
}

// Qualidade da transmissão (0 .. ~1.4)
export function streamQuality({ stats, game, setup, plan, needs, decor }) {
  const f = {};
  const warns = [];
  const perf = gamePerf(stats, game);
  f.perf = perf.f;
  if (perf.label === 'Travando') warns.push('O jogo está travando no seu PC');
  const up = (NET_PLANS[plan] || NET_PLANS[0]).up;
  f.net = netFactor(up) * (ROUTER_NET[setup.router] || 1);
  if (up < 10) warns.push('Internet lenta: a live fica pixelada');
  f.enc = clamp(stats.cpu / (game.cpu * 1.3 + 8), 0.65, 1);
  // placa de vídeo com codificador próprio tira esse peso do processador
  const encGpu = (stats.tech && stats.tech.enc) || 0;
  if (encGpu) f.enc = Math.max(f.enc, encGpu >= 2 ? 0.97 : 0.9);
  // placa de captura: codificação por hardware
  if (setup.capture) f.enc = Math.max(f.enc, setup.capture >= 2 ? 1 : 0.92) * (setup.capture >= 2 ? 1.04 : 1.015);
  if (f.enc < 0.85) warns.push('Processador sofrendo para codificar a live');
  f.audio = [0.55, 0.8, 0.95, 1.06, 1.12][setup.mic] || 0.55;
  if (!setup.mic) warns.push('Sem microfone: ninguém te ouve!');
  if (setup.cam) {
    f.video = ([0.85, 0.95, 1.0, 1.07, 1.12][setup.cam] || 0.85) + Math.min(setup.light, 3) * 0.025 + (setup.green ? 0.03 : 0);
    f.scene = 0.94 + 0.12 * (decor / 100);
    if (needs && needs.hygiene < 30) { f.video *= 0.93; warns.push('O chat percebeu que você precisa de um banho'); }
  } else {
    f.video = 0.85; f.scene = 1;
    warns.push('Sem câmera: o chat quer ver seu rosto');
  }
  f.periph = 1 + (setup.monitor - 1) * 0.012 + (setup.keyboard - 1) * 0.01 + (setup.mouse - 1) * 0.01 + (setup.monitors >= 2 ? 0.02 : 0);
  f.needs = needs ? needsFactor(needs) : 1;
  if (f.needs < 0.9) warns.push('Você está cansado/com fome — a energia da live cai');
  let q = 1;
  for (const k in f) q *= f[k];
  return { q: clamp(q, 0, 1.45), f, warns, perf };
}

// Mineração: hashrate e consumo dos equipamentos ligados
export function miningStats(placed) {
  let mh = 0, watts = 0, devices = 0;
  for (const it of placed) {
    const def = ITEMS[it.id];
    if (!def) continue;
    if (def.cat === 'rig' && it.d && it.d.on) {
      const gpus = (it.d.gpus || []).filter(Boolean);
      if (!gpus.length) continue;
      devices++;
      watts += def.w;
      for (const g of gpus) { const gd = ITEMS[g.id]; if (gd && !(g.d && g.d.broken)) { mh += gd.mh; watts += gd.w; } }
    } else if (def.cat === 'asic' && it.d && it.d.on) {
      devices++; mh += def.mh; watts += def.w;
    }
  }
  return { mh, watts, devices };
}

export const COIN_PER_MH_MINUTE = 0.000005;

// limite de empréstimo do banco (cresce com os seguidores)
export function loanLimitFor(followers) { return Math.min(RULES.loanMax, Math.round(1000 + followers * 0.1)); }

// ---------------------------------------------------------------- formatação
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function money(n) { return BRL.format(Math.round((n || 0) * 100) / 100); }
export function moneyShort(n) {
  const a = Math.abs(n);
  if (a >= 1e6) return 'R$ ' + (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (a >= 1e4) return 'R$ ' + (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return money(n);
}
export function compact(n) {
  n = Math.floor(n || 0);
  if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
  if (n >= 1e4) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return n.toLocaleString('pt-BR');
}
export function clock(minute) {
  const day = Math.floor(minute / 1440) + 1;
  const m = Math.floor(minute % 1440);
  const h = Math.floor(m / 60), mi = m % 60;
  return { day, h, mi, str: String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') };
}
export function itemValue(it) {
  const def = ITEMS[it.id];
  let v = def ? def.price : 0;
  if (def && def.cat === 'case' && it.d && it.d.parts) {
    const P = it.d.parts;
    for (const p of [P.mobo, P.cpu, P.cooler, P.gpu, P.psu, ...(P.ram || []), ...(P.sto || [])]) if (p) v += p.d && p.d.broken ? 0 : (ITEMS[p.id] ? ITEMS[p.id].price : 0);
  }
  if (def && def.cat === 'rig' && it.d && it.d.gpus) for (const g of it.d.gpus) if (g && ITEMS[g.id]) v += ITEMS[g.id].price;
  if (it.d && it.d.broken) v = Math.min(v, 10);
  return v * (it.q || 1);
}
