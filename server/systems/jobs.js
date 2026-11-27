// Serviços de PC (montagem e conserto), patrocínios, conquistas e rotina diária.
import { ITEMS } from '../../shared/items.js';
import { GAMES } from '../../shared/games.js';
import { SPONSORS, ACHIEVEMENTS, RULES } from '../../shared/data.js';
import { pcStats, miningStats, money, formFits, gpuFits, channelShare } from '../../shared/logic.js';
import { fail, rand, pickOne, round2 } from '../util.js';
import { pcMineHash } from './crypto.js';
import { descendants } from './home.js';

const FIRST = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Karina', 'Lucas', 'Mariana',
  'Nicolas', 'Olívia', 'Paulo', 'Rafaela', 'Samuel', 'Tatiane', 'Vitor', 'Yasmin', 'Zeca', 'Dona Cida', 'Seu Jorge', 'Tia Neide', 'Professor Tadeu'];
const LAST = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Lima', 'Araújo', 'Ferreira', 'Barbosa', 'Rocha'];
const SYMPTOMS = {
  gpu: 'Liga, mas não aparece imagem nenhuma.',
  psu: 'Não liga de jeito nenhum e saiu um cheiro de queimado.',
  ram: 'Apita três vezes e não inicia.',
  sto: 'Fica travado na tela de carregamento.',
  cpu: 'Liga e desliga sozinho depois de 2 segundos.',
  mobo: 'Nenhuma luz acende na placa-mãe.',
};

let catSorted = {};
function byCat(cat) {
  return catSorted[cat] ||= Object.values(ITEMS).filter(d => d.cat === cat && d.shop).sort((a, b) => a.price - b.price);
}
// chamado quando o administrador muda preços ou tira itens da loja
export function resetBuildCache() { catSorted = {}; }

// Monta o PC mais barato que atende aos requisitos
export function cheapestBuild(req) {
  let best = null;
  for (const cpu of byCat('cpu')) {
    if (cpu.score < req.cpu) continue;
    const mobo = byCat('mobo').find(m => m.socket === cpu.socket);
    if (!mobo) continue;
    const cooler = byCat('cooler').find(c => c.tier >= cpu.coolReq);
    let ram = null;
    for (const r of byCat('ram')) {
      if (r.ramType !== mobo.ramType) continue;
      const n = Math.ceil(req.ram / r.gb);
      if (n <= mobo.ramSlots && (!ram || n * r.price < ram.cost)) ram = { id: r.id, n, cost: n * r.price };
    }
    if (!ram) continue;
    const gpu = byCat('gpu').find(x => x.score >= req.gpu);
    if (!gpu) continue;
    const watts = cpu.w + gpu.w + 50 + ram.n * 5 + 6 + (cooler.tier >= 3 ? 12 : 0);
    const psu = byCat('psu').find(s => s.watts >= watts);
    const sto = byCat('sto').find(s => s.gb >= req.sto);
    // gabinete que comporta a placa-mãe e a placa de vídeo (e com ventilação se a placa esquenta)
    const cs = byCat('case').find(c => formFits(c.form, mobo.form) && gpuFits(c, gpu) && (gpu.w < 200 || (c.air || 0) > 0));
    if (!psu || !sto || !cs) continue;
    const cost = cpu.price + mobo.price + cooler.price + ram.cost + gpu.price + psu.price + sto.price + cs.price;
    if (!best || cost < best.cost) best = { cost, ids: { cpu: cpu.id, mobo: mobo.id, cooler: cooler.id, ram: ram.id, ramN: ram.n, gpu: gpu.id, psu: psu.id, sto: sto.id, case: cs.id } };
  }
  return best;
}

// O que os clientes pedem: de um PC para estudar até uma máquina para edição de vídeo
const REQUESTS = [
  { text: 'Quer um PC simples para os filhos estudarem.', cpu: 4, gpu: 2, ram: 8, sto: 480 },
  { text: 'Quer um PC para o escritório.', cpu: 8, gpu: 4, ram: 8, sto: 480 },
  { text: 'Quer um PC barato para jogar com os amigos.', cpu: 10, gpu: 6, ram: 8, sto: 480 },
  { text: 'Quer um PC de entrada para fazer lives.', cpu: 20, gpu: 10, ram: 8, sto: 480 },
  { text: 'Quer um PC gamer intermediário.', cpu: 26, gpu: 16, ram: 8, sto: 480 },
  { text: 'Quer um PC para jogos competitivos.', cpu: 28, gpu: 18, ram: 8, sto: 480 },
  { text: 'Quer um PC gamer forte.', cpu: 32, gpu: 28, ram: 8, sto: 480 },
  { text: 'Quer um PC para jogar no máximo.', cpu: 40, gpu: 40, ram: 12, sto: 480 },
  { text: 'Quer uma máquina para edição de vídeo.', cpu: 55, gpu: 60, ram: 16, sto: 1000 },
  { text: 'Quer um PC topo de linha para streaming.', cpu: 65, gpu: 70, ram: 32, sto: 1000 },
];

function genJob(g) {
  const client = pickOne(FIRST) + ' ' + pickOne(LAST);
  const day = Math.floor(g.data.world.minute / 1440);
  const id = 'j' + g.uid();
  const wants = [...REQUESTS, ...GAMES.map(x => ({ text: `Quer um PC para jogar ${x.name}.`, cpu: x.cpu, gpu: x.gpu, ram: Math.max(8, x.ram), sto: 480 }))];
  if (Math.random() < 0.5) {
    const w = pickOne(wants);
    const req = { cpu: w.cpu, gpu: w.gpu, ram: w.ram, sto: w.sto };
    const b = cheapestBuild(req);
    if (!b) return null;
    const pay = Math.round((b.cost * rand(1.03, 1.12) + rand(60, 160)) * RULES.jobsMult / 10) * 10;
    return { id, type: 'build', client, text: w.text, req, pay, est: b.cost, due: day + 3 };
  }
  const w = pickOne(wants.filter(x => x.cpu <= 45));
  const b = cheapestBuild({ cpu: w.cpu, gpu: w.gpu, ram: w.ram, sto: 480 });
  if (!b) return null;
  const broken = pickOne(['gpu', 'psu', 'ram', 'sto', 'cpu', 'mobo']);
  const bdef = ITEMS[b.ids[broken]];
  const pay = Math.round((bdef.price * rand(1.02, 1.15) + rand(50, 140)) * RULES.jobsMult / 10) * 10;
  return { id, type: 'repair', client, text: SYMPTOMS[broken], build: b.ids, broken, brokenName: bdef.name, pay, due: day + 2 };
}

// Os pedidos só renovam uma vez por dia: aceitar um não faz aparecer outro na hora.
export function ensureOffers(g, p) {
  const day = Math.floor(g.data.world.minute / 1440);
  if (p.jobs.offerDay === day) return;
  p.jobs.offerDay = day;
  p.jobs.offers = [];
  let guard = 0;
  while (p.jobs.offers.length < RULES.jobOffersPerDay && guard++ < 20) {
    const j = genJob(g);
    if (j) p.jobs.offers.push(j);
  }
}

function findAnywhere(p, uid) {
  return p.inv.find(x => x.uid === uid) || p.placed.find(x => x.uid === uid) || null;
}
function removeAnywhere(g, p, uid) {
  let i = p.inv.findIndex(x => x.uid === uid);
  if (i >= 0) { p.inv.splice(i, 1); return true; }
  i = p.placed.findIndex(x => x.uid === uid);
  if (i >= 0) {
    for (const k of descendants(p.placed, uid)) k.on = null;
    p.placed.splice(i, 1);
    if (p.crypto.pcMine === uid) p.crypto.pcMine = null;
    g.markHouse(p);
    return true;
  }
  for (const it of p.placed) {
    const items = it.d && it.d.items;
    if (items) { const j = items.findIndex(x => x.uid === uid); if (j >= 0) { items.splice(j, 1); return true; } }
  }
  return false;
}

// Peças de cliente ficam marcadas (d.cl) e voltam para o dono quando o serviço termina
function purgeClientParts(g, p, jobId) {
  const isCl = it => it && it.d && it.d.cl === jobId;
  p.inv = p.inv.filter(it => !isCl(it));
  const scrub = it => {
    const d = it.d;
    if (!d) return;
    if (d.parts) {
      for (const k of ['mobo', 'cpu', 'cooler', 'gpu', 'psu']) if (isCl(d.parts[k])) d.parts[k] = null;
      for (const k of ['ram', 'sto']) d.parts[k] = d.parts[k].map(x => (isCl(x) ? null : x));
    }
    if (d.gpus) d.gpus = d.gpus.map(x => (isCl(x) ? null : x));
    if (d.items) { d.items = d.items.filter(x => !isCl(x)); d.items.forEach(scrub); }
  };
  p.inv.forEach(scrub);
  p.placed.forEach(scrub);
  g.markHouse(p);
}

export function jobsDay(g, p, day) {
  for (const j of [...p.jobs.active]) {
    if (j.due < day) {
      p.jobs.active.splice(p.jobs.active.indexOf(j), 1);
      if (j.caseUid) removeAnywhere(g, p, j.caseUid);
      purgeClientParts(g, p, j.id);
      g.note(p, `⌛ ${j.client} cancelou o serviço: o prazo acabou.`, 'warn');
    }
  }
  ensureOffers(g, p);
  if (p.ch.subs >= 1) {
    const income = round2(p.ch.subs * RULES.subDaily * channelShare(p.ch));
    if (income > 0) g.earn(p, income, 'Renda diária de inscritos');
    p.ch.subs = Math.max(0, p.ch.subs - Math.floor(p.ch.subs * 0.02));
  }
}

export function checkAchievements(g, p) {
  const F = p.ch.followers;
  const L = g.live.get(p.id);
  const peak = Math.max(p.ch.peak, L ? L.viewers : 0);
  const conds = {
    f10: F >= 10, aff: p.ch.aff, partner: p.ch.partner, f1k: F >= 1000, f10k: F >= 10000, f100k: F >= 100000, f1m: F >= 1000000,
    v100: peak >= 100, v1000: peak >= 1000,
    car: p.cars.length > 0, house1: p.house.tier >= 1, mansion: p.house.tier >= 3,
    job: p.jobs.done >= 1, epic10: (p.ch.epic || 0) >= 10,
  };
  if (!p.ach.gpu60) conds.gpu60 = p.placed.some(it => ITEMS[it.id].cat === 'case' && it.d && it.d.parts && pcStats(it).complete && pcStats(it).gpu >= 60);
  if (!p.ach.miner) conds.miner = miningStats(p.placed).mh + pcMineHash(g, p) >= 100;
  for (const a of ACHIEVEMENTS) {
    const v = p.ach[a.id];
    if (v === 2 || !(v === 1 || conds[a.id])) continue;
    p.ach[a.id] = 2;
    g.earn(p, a.reward, `Conquista: ${a.name}`);
    if (a.plaque) {
      const it = g.newItem(a.plaque);
      if (!g.addToBag(p, it)) p.deliveries.push({ uid: 'd' + g.uid(), item: it, at: Date.now() });
    }
    g.note(p, `🏆 Conquista: ${a.name}! +${money(a.reward)}${a.plaque ? ' e uma placa para a parede!' : ''}`, 'ach');
    g.markMe(p);
  }
}

export const jobRpcs = {
  jobAccept(p, a) {
    const i = p.jobs.offers.findIndex(j => j.id === a.id);
    if (i < 0) fail('Esse pedido não está mais disponível.');
    if (p.jobs.active.length >= 3) fail('Você já tem 3 serviços em andamento.');
    const job = p.jobs.offers[i];
    if (job.type === 'repair') {
      this.needBag(p, 1);
      const cs = this.newItem('case_client');
      const P = cs.d.parts;
      const b = job.build;
      P.mobo = this.newItem(b.mobo); P.cpu = this.newItem(b.cpu); P.cooler = this.newItem(b.cooler);
      P.gpu = this.newItem(b.gpu); P.psu = this.newItem(b.psu); P.sto[0] = this.newItem(b.sto);
      for (let k = 0; k < b.ramN; k++) P.ram[k] = this.newItem(b.ram);
      job.minScore = Math.floor(pcStats(cs).score * 0.95);
      for (const part of [P.mobo, P.cpu, P.cooler, P.gpu, P.psu, ...P.ram, ...P.sto]) if (part) part.d = { cl: job.id };
      const target = job.broken === 'ram' ? P.ram[0] : job.broken === 'sto' ? P.sto[0] : P[job.broken];
      target.d.broken = true;
      job.caseUid = cs.uid;
      p.inv.push(cs);
    }
    p.jobs.offers.splice(i, 1);
    p.jobs.active.push(job);
    this.markMe(p);
    return job.type;
  },

  jobDeliver(p, a) {
    const job = p.jobs.active.find(j => j.id === a.id);
    if (!job) fail('Serviço não encontrado.');
    const uid = job.type === 'repair' ? job.caseUid : a.pc;
    const cs = findAnywhere(p, uid);
    if (!cs || ITEMS[cs.id].cat !== 'case') fail(job.type === 'repair' ? 'Não encontrei o PC do cliente (está na mochila ou na casa?).' : 'Escolha o PC que vai entregar.');
    if (job.type === 'build' && p.jobs.active.some(j => j.caseUid === cs.uid)) fail('Esse é o PC de outro cliente.');
    const L = this.live.get(p.id);
    if (L && L.pcUid === cs.uid) fail('Você está fazendo live nesse PC!');
    const st = pcStats(cs);
    if (st.missing.length) fail('Faltam peças: ' + st.missing.join(', ') + '.');
    if (st.problems.length) fail('O PC não liga: ' + st.problems[0] + '.');
    if (st.warnings.length) fail('O cliente reclamou: ' + st.warnings[0] + '.');
    if (job.type === 'build') {
      const r = job.req;
      if (st.cpu < r.cpu || st.gpu < r.gpu || st.ram < r.ram || st.storage < r.sto) fail('O PC não atende aos requisitos que o cliente pediu.');
    } else if (st.score < job.minScore) fail('O cliente percebeu que trocaram peças boas por piores!');
    removeAnywhere(this, p, cs.uid);
    purgeClientParts(this, p, job.id);
    const bonus = p.placed.some(x => x.id === 'workbench') ? Math.round(job.pay * 0.03) : 0;
    this.earn(p, job.pay + bonus, `Serviço de PC para ${job.client}${bonus ? ' (+3% bancada)' : ''}`);
    p.jobs.active.splice(p.jobs.active.indexOf(job), 1);
    p.jobs.done++;
    this.markMe(p);
    return job.pay + bonus;
  },

  jobCancel(p, a) {
    const job = p.jobs.active.find(j => j.id === a.id);
    if (!job) fail('Serviço não encontrado.');
    if (job.caseUid) removeAnywhere(this, p, job.caseUid);
    purgeClientParts(this, p, job.id);
    p.jobs.active.splice(p.jobs.active.indexOf(job), 1);
    this.markMe(p);
    return true;
  },

  sponsorAccept(p, a) {
    if (p.sponsor.active) fail('Você já tem um contrato ativo.');
    const s = SPONSORS.find(x => x.id === a.id);
    if (!s) fail('Patrocinador não encontrado.');
    if (p.ch.followers < s.min) fail(`${s.name} só fecha com canais de ${s.min.toLocaleString('pt-BR')}+ seguidores.`);
    const day = Math.floor(this.data.world.minute / 1440);
    const cds = (p.sponsor.cds ||= {});
    if (cds[s.id] && cds[s.id] > day) fail(`${s.name} só volta a fechar com você no dia ${cds[s.id] + 1}.`);
    cds[s.id] = day + RULES.sponsorCooldownDays;
    // 40% do bônus na assinatura, o resto só quando o contrato termina
    const upfront = round2(s.bonus * 0.4);
    p.sponsor.active = { id: s.id, name: s.name, perMin: s.perMin, left: s.minutes, total: s.minutes, bonus: s.bonus, bonusLeft: round2(s.bonus - upfront), earned: 0 };
    this.earn(p, upfront, `Sinal do contrato: ${s.name}`);
    p.ach.sponsor ||= 1;
    this.markMe(p);
    return true;
  },

  sponsorCancel(p) {
    if (!p.sponsor.active) fail('Nenhum contrato ativo.');
    p.sponsor.active = null;
    this.markMe(p);
    return true;
  },
};
