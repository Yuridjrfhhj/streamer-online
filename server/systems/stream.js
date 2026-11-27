// Simulação das lives: espectadores, seguidores, doações, chat, eventos e interação entre jogadores.
import { ITEMS } from '../../shared/items.js';
import { GAME_BY_ID, NO_GAME } from '../../shared/games.js';
import { RULES, NET_PLANS } from '../../shared/data.js';
import { pcStats, setupFor, setupMissing, decorScore, streamQuality, gamePerf, clock, money, deckMult, partnerStatus, channelShare } from '../../shared/logic.js';
import { fail, num, round2, rand, randi, pickOne, gauss } from '../util.js';
import { viewerName, viewerColor, pick, contextLine, donationAmount, gameLine } from '../chatgen.js';
import { applyUse } from './home.js';

// Ajustes finos da economia das lives
const K = {
  followConv: 0.007,
  donationRate: 0.00032,
  adPerViewerSec: 0.0006,
  subRate: 0.00007,
};

// Audiência por hora do dia (0..23)
const HOUR_F = [0.75, 0.6, 0.48, 0.4, 0.38, 0.4, 0.5, 0.62, 0.72, 0.8, 0.85, 0.9, 0.95, 0.95, 0.92, 0.95, 1.0, 1.05, 1.12, 1.2, 1.25, 1.25, 1.15, 0.95];

function line(L, u, m, k = 'msg', extra) {
  const o = { u, c: k === 'sys' ? '#bfa8ff' : viewerColor(), m, k, ...extra };
  L.chat.push(o);
  L.out.push(o);
  if (L.chat.length > 60) L.chat.shift();
}

function trendMult(g, gameId) {
  const t = g.data.world.trends;
  if (t.hot.includes(gameId)) return 1.5;
  if (t.cold.includes(gameId)) return 0.7;
  return 1;
}

function sameGameCount(g, gameId) {
  let n = 0;
  for (const L of g.live.values()) if (L.gameId === gameId) n++;
  return n;
}

function recomputeQuality(g, p, L) {
  const pc = g.findPlaced(p, L.pcUid);
  if (!pc) return;
  const stats = pcStats(pc);
  const game = GAME_BY_ID[L.gameId];
  const setup = setupFor(p.placed, pc);
  if (L.micOff) setup.mic = 0;
  if (L.camOff) setup.cam = 0;
  const res = streamQuality({ stats, game, setup, plan: p.net, needs: p.needs, decor: decorScore(p.placed) });
  L.q = res.q;
  L.qf = res.f;
  L.warns = res.warns;
  L.perf = res.perf.label;
  L.setup = setup;
  L.dirtyQ = false;
}

// arredonda para inteiro de forma justa quando há multiplicador (0,5 vira 0 ou 1 com 50% de chance)
function scaleInt(n, m) {
  if (m === 1) return Math.floor(n);
  n *= m;
  const f = Math.floor(n);
  return f + (Math.random() < n - f ? 1 : 0);
}

function gainFollowers(g, p, L, n, silent) {
  n = scaleInt(n, RULES.followersMult);
  if (n <= 0) return 0;
  p.ch.followers += n;
  L.gained.f += n;
  if (!silent) {
    if (n === 1) line(L, viewerName(), 'começou a seguir! 💜', 'fol');
    else line(L, '', `+${n} novos seguidores! 💜`, 'sys');
  }
  checkRank(g, p, L);
  return n;
}

// Afiliado: 50 seguidores liberam inscrições e anúncios, recebendo só uma parte.
// Parceiro: seguidores, inscritos e horas de live, tudo junto, e aí recebe tudo.
function checkRank(g, p, L) {
  if (!p.ch.aff && p.ch.followers >= RULES.affiliateFollowers) {
    p.ch.aff = true;
    g.note(p, '🎉 Você virou AFILIADO! Inscrições e anúncios liberados, pagando metade até você virar parceiro.', 'good');
    if (L) line(L, '', 'O canal virou AFILIADO! Inscrições liberadas 🎉', 'sys');
    g.markMe(p);
  }
  if (p.ch.partner) return;
  const liveMin = L ? L.sec * 1000 / g.msPerMin : 0;
  if (!partnerStatus(p.ch, liveMin).ok) return;
  p.ch.partner = true;
  p.ch.aff = true;
  g.note(p, '🏆 Você virou PARCEIRO! Agora anúncios e inscrições pagam inteiros.', 'good');
  if (L) line(L, '', 'O canal virou PARCEIRO oficial! 🏆', 'sys');
  g.chatLocal(p, `🏆 ${p.name} virou PARCEIRO do StreamHub!`, p.id);
  g.markMe(p);
}

function donate(g, p, L, amount, who, msg) {
  amount = Math.max(0.5, round2(amount * RULES.donationsMult));
  p.money = round2(p.money + amount);
  p.ch.donations += amount;
  L.gained.d += amount;
  L.lastDonationAt = L.sec;
  line(L, who, msg, 'don', { a: amount });
  p.ach.donation ||= 1;
  return amount;
}

// ---------------------------------------------------------------- gameplay (minijogos das lives)
// efeito de cada evento da gameplay no hype do chat, e o máximo contado por envio
const GE = { kill: 0.04, streak: 0.14, death: -0.06, win: 0.3, lose: -0.08, goal: 0.2, fail: -0.02, collect: 0.025, boss: 0.5, crash: -0.03, hit: 0.015, scare: 0.08, epic: 0.4 };
const GE_CAP = { kill: 6, collect: 6, hit: 10, fail: 5 };
// desafios do chat por gênero: [evento, texto, mínimo, máximo]
const CHAL = {
  fps: ['kill', 'faça {n} abates', 4, 7], br: ['kill', 'faça {n} abates', 4, 7], horror: ['collect', 'pegue {n} chaves', 3, 5],
  racing: ['kill', 'ultrapasse {n} carros', 6, 10], openworld: ['kill', 'ultrapasse {n} carros', 6, 10], sports: ['goal', 'marque {n} gols', 2, 3],
  moba: ['kill', 'abata {n} tropas', 5, 9], sandbox: ['collect', 'minere {n} minérios', 3, 6], platformer: ['collect', 'pegue {n} moedas', 8, 14],
  cards: ['collect', 'encontre {n} pares', 4, 6], fighting: ['hit', 'acerte {n} golpes', 10, 16], sim: ['collect', 'passe por {n} anéis', 3, 5],
  party: ['win', 'expulse {n} impostor', 1, 1], farm: ['collect', 'colha {n} plantas', 3, 5], rpg: ['hit', 'acerte o chefe {n} vezes', 10, 16],
  fishing: ['collect', 'pesque {n} peixes', 2, 3], obstacle: ['collect', 'passe por {n} pontos de controle', 3, 5], tanks: ['hit', 'acerte {n} tiros de canhão', 3, 5],
  extreme: ['collect', 'passe por {n} portões', 6, 10], space: ['hit', 'acerte {n} disparos', 8, 14],
};
const CHAL_SECS = 45;

function makeChallenge(game) {
  const [ev, txt, a, b] = game.id === 'golaco' ? ['hit', 'toque na bola {n} vezes', 5, 9] : game.id === 'craque' ? ['hit', 'acerte {n} passes ou chutes', 5, 9] : CHAL[game.genre] || CHAL.fps;
  const need = randi(a, b);
  return { ev, need, text: txt.replace('{n}', need) };
}

function endChallenge(g, p, L, ok) {
  const c = L.ch;
  L.ch = null;
  const V = L.viewers;
  if (ok) {
    L.hype = Math.min(2, L.hype + 0.5);
    const n = gainFollowers(g, p, L, Math.round(randi(3, 8) + V * rand(0.2, 0.8)), true);
    line(L, '', `🎯 Desafio cumprido: ${c.text}! +${n} seguidores`, 'sys');
    for (let i = 0; i < 3; i++) line(L, viewerName(), pick('epicHit'));
    g.note(p, `🎯 Desafio do chat cumprido! +${n} seguidores`, 'good');
    p.ch.epic = (p.ch.epic || 0) + 1;
  } else {
    L.hype = Math.max(0, L.hype - 0.12);
    line(L, '', `⌛ O tempo do desafio acabou (${c.got}/${c.need})`, 'sys');
    line(L, viewerName(), pick('epicMiss'));
  }
}

export function applyGameEvents(g, p, L, ev) {
  const V = L.viewers;
  const now = Date.now();
  let best = null, bestW = 0;
  for (const [type, raw] of Object.entries(ev)) {
    if (!(type in GE)) continue;
    const n = Math.max(0, Math.min(GE_CAP[type] || 3, Math.floor(Number(raw) || 0)));
    if (!n) continue;
    L.gs[type] = (L.gs[type] || 0) + n;
    L.hype = Math.max(0, Math.min(2, L.hype + GE[type] * n));
    if (Math.abs(GE[type]) * n > bestW) { bestW = Math.abs(GE[type]) * n; best = type; }
    if (L.ch && L.ch.ev === type) {
      L.ch.got = Math.min(L.ch.need, L.ch.got + n);
      if (L.ch.got >= L.ch.need) endChallenge(g, p, L, true);
    }
    if (type === 'win' || type === 'boss' || type === 'epic') p.ch.epic = (p.ch.epic || 0) + n;
    let fol = 0, viral = 0;
    if (type === 'win') { fol = randi(1, 3) + V * 0.04; viral = 0.08; }
    else if (type === 'boss') { fol = randi(3, 6) + V * 0.1; viral = 0.2; }
    else if (type === 'epic') { fol = randi(2, 5) + V * 0.08; viral = 0.2; }
    else if (type === 'goal' && Math.random() < 0.5) fol = 1 + V * 0.02;
    else if (type === 'streak') fol = V * 0.02 + (Math.random() < 0.5 ? 1 : 0);
    if (fol >= 1) gainFollowers(g, p, L, fol);
    if (viral && now - L.viralAt > 60000 && Math.random() < viral) {
      L.viralAt = now;
      const k = gainFollowers(g, p, L, Math.round(randi(5, 15) + V * rand(0.5, 2)), true);
      line(L, '', `🔥 O clipe dessa jogada viralizou! +${k} seguidores`, 'sys');
      g.note(p, `🔥 Seu clipe viralizou! +${k} seguidores`, 'good');
    }
  }
  if (best) {
    const lines = bestW >= 0.25 ? 3 : bestW >= 0.1 ? 2 : Math.random() < 0.6 ? 1 : 0;
    for (let i = 0; i < lines; i++) line(L, viewerName(), gameLine(best));
  }
}

// ---------------------------------------------------------------- início / fim
export function startLive(g, p, a) {
  if (g.live.has(p.id)) fail('Você já está ao vivo.');
  if (p.bank.cut) fail('Energia e internet cortadas!');
  if (p.sleeping) fail('Você está dormindo.');
  const pc = g.findPlaced(p, a.pc);
  if (!pc || ITEMS[pc.id].cat !== 'case') fail('Computador não encontrado.');
  if (p.seat !== pc.uid) fail('Sente no computador para começar a live.');
  const stats = pcStats(pc);
  if (!stats.complete) fail('O PC não está funcionando.');
  const setup = setupFor(p.placed, pc);
  if (setupMissing(setup).length) fail('Falta monitor, teclado ou mouse perto do PC.');
  // a live começa com o que está na tela: um jogo já aberto ou "Só conversando"
  const game = GAME_BY_ID[a.game] || GAME_BY_ID[NO_GAME];
  if (!pc.d.apps || !pc.d.apps.studio) fail('Baixe o Estúdio Live no site BaixaTudo para transmitir.');
  if (!game.noGame) {
    if (!pc.d.games || !pc.d.games[game.id]) fail('Esse jogo não está instalado neste PC.');
    if (gamePerf(stats, game).f <= 0) fail('Seu PC não roda esse jogo. Melhore as peças!');
  }
  const title = String(a.title || '').replace(/\s+/g, ' ').trim().slice(0, 60) || `Live de ${p.name}`;
  const L = {
    pcUid: pc.uid, gameId: game.id, title, sec: 0, startedAt: Date.now(),
    vf: 0, viewers: 0, peak: 0, hype: 0.55, raid: 0,
    q: 0.5, qf: {}, warns: [], perf: '', setup, dirtyQ: true,
    fAcc: 0, gained: { f: 0, s: 0, sm: 0, d: 0, ads: 0, sponsor: 0 },
    chat: [], out: [], watchers: new Set(),
    event: null, nextEvent: randi(game.noGame ? 15 : 25, game.noGame ? 28 : 45), ch: null, gs: {}, activeAt: Date.now(), viralAt: 0,
    scene: ['tela', 'camera', 'brb'].includes(a.scene) ? a.scene : 'tela', micOff: !!a.micOff, camOff: !!a.camOff,
    cds: {}, askUntil: 0, askCount: 0, lastDonationAt: -999, afk: 0, chatAcc: 0,
  };
  g.live.set(p.id, L);
  recomputeQuality(g, p, L);
  p.ch.streams++;
  p.ach.first_live ||= 1;
  line(L, '', game.noGame ? `Live iniciada: ${title}. Só conversando por enquanto 💬` : `Live iniciada: ${title}. Jogo detectado: ${game.name} 🎮`, 'sys');
  g.dirtyPlayers = true;
  g.markMe(p);
  g.chatLocal(p, game.noGame ? `🔴 ${p.name} está AO VIVO, só conversando!` : `🔴 ${p.name} está AO VIVO jogando ${game.name}!`, p.id);
  return { title };
}

export function endLive(g, p, raidTarget) {
  const L = g.live.get(p.id);
  if (!L) return null;
  g.live.delete(p.id);
  const minutes = Math.round(L.sec * 1000 / g.msPerMin);
  p.ch.minutes += minutes;
  p.ch.views += L.peak;
  p.ch.peak = Math.max(p.ch.peak, L.peak);
  p.ch.earned += L.gained.d + L.gained.ads + L.gained.sm;
  const income = round2(L.gained.d + L.gained.ads + L.gained.sm + L.gained.sponsor);
  if (income > 0) g.tx(p, income, `Live: ${GAME_BY_ID[L.gameId].name} (doações, inscrições e anúncios)`);
  const summary = { game: L.gameId, minutes, peak: L.peak, f: L.gained.f, s: L.gained.s, sm: round2(L.gained.sm), d: round2(L.gained.d), ads: round2(L.gained.ads), sponsor: round2(L.gained.sponsor), day: Math.floor(g.data.world.minute / 1440) + 1, gs: L.gs };
  p.ch.history.unshift(summary);
  if (p.ch.history.length > 15) p.ch.history.length = 15;
  if (raidTarget) {
    const T = g.live.get(raidTarget);
    const tp = g.data.players[raidTarget];
    if (T && tp && raidTarget !== p.id) {
      const n = Math.max(3, Math.round(L.viewers * 0.85));
      T.raid += n;
      T.hype = Math.min(2, T.hype + 0.5);
      line(T, '', `🚀 RAID de ${p.name} com ${n} espectadores!`, 'raid');
      for (let i = 0; i < 4; i++) line(T, viewerName(), pick('raid'));
      g.note(tp, `🚀 ${p.name} fez uma RAID na sua live com ${n} pessoas!`, 'good');
      p.ach.raid ||= 1;
      summary.raid = tp.name;
    }
  }
  for (const wid of L.watchers) {
    const c = g.online.get(wid);
    if (c) g.send(c, { t: 'watchEnd', id: p.id, raid: summary.raid ? raidTarget : null });
  }
  g.sendTo(p, { t: 'liveEnd', summary });
  g.dirtyPlayers = true;
  g.markMe(p);
  return summary;
}

// mensagem do administrador no chat de uma live
export function adminLiveLine(L, text) { line(L, '🛡️ ADMIN', text, 'msg', { c: '#ff5252' }); }

export function unwatchAll(g, p) {
  for (const L of g.live.values()) L.watchers.delete(p.id);
}

// ---------------------------------------------------------------- simulação (1x por segundo)
export function streamTick(g, p, real) {
  const L = g.live.get(p.id);
  const game = GAME_BY_ID[L.gameId];
  L.sec += real;
  if (L.dirtyQ || Math.floor(L.sec) % 5 === 0) recomputeQuality(g, p, L);
  const seated = p.seat === L.pcUid;
  L.afk = seated ? 0 : L.afk + real;
  const brb = L.scene === 'brb';
  // sem jogo, o que segura o público é a conversa: dá mais tempo antes de o chat reclamar
  const idle = seated && !brb && Date.now() - L.activeAt > (game.noGame ? 70000 : 25000);

  const F = p.ch.followers;
  const h = clock(g.data.world.minute).h;
  const pop = game.pop * trendMult(g, game.id) / (1 + 0.35 * (sameGameCount(g, game.id) - 1));
  const audience = 3 + Math.pow(F, 0.92) * 0.07;
  const discovery = (4 + 28 * pop * L.q) * (1 + Math.log10(1 + F) * 0.5);
  const ramp = Math.min(1, 0.3 + L.sec / 300);
  let target = (audience * (0.5 + 0.5 * pop) * (0.5 + 0.5 * L.q) + discovery) * HOUR_F[h] * ramp * (0.75 + 0.25 * L.hype);
  // "Volto já": perde um pouco de público, mas não despenca enquanto você resolve a vida
  if (brb) target *= 0.7;
  else if (L.afk > 20) target *= Math.max(0.08, 1 - (L.afk - 20) / 100);
  L.vf += (target - L.vf) * 0.045 * real + gauss() * Math.sqrt(Math.max(1, L.vf)) * 0.12;
  L.vf = Math.max(0, L.vf);
  L.raid *= Math.pow(0.992, real);
  L.viewers = Math.max(0, Math.round(L.vf + L.raid)) + L.watchers.size;
  L.peak = Math.max(L.peak, L.viewers);
  L.hype += (0.55 - L.hype) * 0.008 * real;
  if (idle) L.hype = Math.max(0, L.hype - 0.006 * real);
  const V = L.viewers;

  // seguidores
  const conv = K.followConv * (0.4 + 0.6 * Math.sqrt(L.q)) * (0.6 + 0.6 * L.hype) * (L.askUntil > L.sec ? 1.6 : 1) * (brb ? 0.3 : L.afk > 20 ? 0.2 : 1) * (idle ? 0.5 : 1);
  L.fAcc += (discovery * ramp + V * 0.3) * conv * real;
  if (L.fAcc >= 1) { const n = Math.floor(L.fAcc); L.fAcc -= n; gainFollowers(g, p, L, n, n > 3); }

  // doações
  if (L.afk < 30 && !brb) {
    const dRate = Math.min(0.25, (V >= 3 ? 0.0006 : 0) + K.donationRate * Math.pow(V, 0.8) * (0.5 + 0.7 * L.hype) * (0.6 + 0.4 * L.q));
    if (Math.random() < dRate * real) donate(g, p, L, donationAmount(V), viewerName(), pick('donation'));
  }

  // afiliado e parceiro: anúncios e inscrições (o afiliado recebe só uma parte)
  const share = channelShare(p.ch);
  if (share > 0) {
    const ads = K.adPerViewerSec * Math.pow(V, 0.95) * real * RULES.adsMult * share;
    p.money = round2(p.money + ads);
    L.gained.ads += ads;
    if (Math.random() < Math.min(0.5, K.subRate * V * Math.sqrt(L.q) * RULES.subsMult) * real) {
      const pay = round2(RULES.subPay * share);
      p.ch.subs += 1;
      L.gained.s += 1;
      L.gained.sm += pay;
      p.money = round2(p.money + pay);
      line(L, viewerName(), 'se inscreveu no canal! ⭐', 'sub');
      checkRank(g, p, L);
    }
  }
  if (Math.floor(L.sec) % 30 === 0) checkRank(g, p, L);

  // patrocínio
  const sp = p.sponsor.active;
  if (sp) {
    const gm = real * 1000 / g.msPerMin;
    const pay = sp.perMin * gm;
    p.money = round2(p.money + pay);
    L.gained.sponsor += pay;
    sp.left -= gm;
    sp.earned = round2((sp.earned || 0) + pay);
    if (sp.left <= 0) {
      const rest = round2(sp.bonusLeft || 0);
      if (rest > 0) { p.money = round2(p.money + rest); L.gained.sponsor += rest; }
      g.note(p, `🤝 Contrato com ${sp.name} concluído! Você ganhou ${money(sp.earned + sp.bonus)} no total.`, 'good');
      p.sponsor.active = null;
      g.markMe(p);
    }
  }

  // chat simulado
  const rate = Math.min(3.5, 0.18 + 0.13 * Math.sqrt(V)) * (L.afk > 20 ? 0.6 : 1);
  L.chatAcc += rate * real;
  const ctx = { sec: L.sec, genre: game.genre, lag: L.perf === 'Travando' || NET_PLANS[p.net].up < 10, mic: L.setup.mic, cam: L.setup.cam, needs: p.needs, hype: L.hype };
  while (L.chatAcc >= 1) {
    L.chatAcc -= 1;
    if (V < 1 && Math.random() < 0.7) continue;
    line(L, viewerName(), L.afk > 25 && !brb && Math.random() < 0.5 ? pick('afk') : idle && Math.random() < 0.3 ? (game.noGame ? pick('quiet') : gameLine('idle')) : contextLine(ctx));
  }

  // desafios e eventos interativos (só com o streamer no PC)
  if (L.ch && L.sec > L.ch.until) endChallenge(g, p, L, false);
  if (seated && !brb) {
    if (L.event && L.sec > L.event.until) applyEventResult(g, p, L, null);
    if (!L.event && L.sec >= L.nextEvent) spawnEvent(g, p, L);
  }

  // envia atualização para o streamer e para quem assiste
  const out = L.out;
  L.out = [];
  const ch = L.ch ? { text: L.ch.text, got: L.ch.got, need: L.ch.need, left: Math.max(0, Math.ceil(L.ch.until - L.sec)) } : null;
  const pub = { t: 'live', v: V, hype: round2(L.hype), q: round2(L.q), perf: L.perf, afk: L.afk > 20 && !brb, idle, ch, sec: Math.floor(L.sec), chat: out, scene: L.scene, cam: L.setup.cam };
  g.sendTo(p, { ...pub, f: Math.floor(p.ch.followers), s: Math.floor(p.ch.subs), g: { f: L.gained.f, s: L.gained.s, sm: round2(L.gained.sm), d: round2(L.gained.d), ads: round2(L.gained.ads), sp: round2(L.gained.sponsor) }, warns: L.warns, qf: L.qf, game: L.gameId, title: L.title });
  if (L.watchers.size) {
    const wmsg = { t: 'watch', id: p.id, v: V, game: L.gameId, title: L.title, chat: out, f: Math.floor(p.ch.followers), sec: Math.floor(L.sec) };
    for (const wid of L.watchers) { const c = g.online.get(wid); if (c) g.send(c, wmsg); else L.watchers.delete(wid); }
  }
}

// ---------------------------------------------------------------- eventos
function spawnEvent(g, p, L) {
  const game = GAME_BY_ID[L.gameId];
  const u = viewerName();
  const kinds = ['question', 'question', 'troll', 'shout'];
  if (game.noGame) kinds.push('question', 'question');
  else if (!L.ch) kinds.push('challenge', 'challenge');
  const other = p.games.filter(id => id !== L.gameId && GAME_BY_ID[id]);
  const pc = g.findPlaced(p, L.pcUid);
  const installed = other.filter(id => pc && pc.d.games && pc.d.games[id] && gamePerf(pcStats(pc), GAME_BY_ID[id]).f > 0);
  if (installed.length) kinds.push('request');
  const kind = pickOne(kinds);
  let ev;
  switch (kind) {
    case 'question': ev = { kind, text: `${u} perguntou: "${pick('question')}"`, opts: [['answer', 'Responder'], ['ignore', 'Ignorar']] }; break;
    case 'troll': ev = { kind, text: `${u} está xingando todo mundo no chat: "${pick('troll')}"`, opts: [['ban', 'Banir'], ['roast', 'Zoar de volta'], ['ignore', 'Ignorar']] }; break;
    case 'challenge': {
      const c = makeChallenge(game);
      ev = { kind, text: `O chat te desafiou: ${c.text} em ${CHAL_SECS} segundos!`, opts: [['accept', 'Aceitar desafio'], ['refuse', 'Recusar']], chal: c };
      break;
    }
    case 'shout': {
      const amount = donate(g, p, L, donationAmount(L.viewers), u, `manda um salve pra minha mãe! 🙏`);
      ev = { kind, text: `${u} doou ${money(amount)} e pediu um salve para a mãe!`, opts: [['shout', 'Mandar salve'], ['ignore', 'Ignorar']] };
      break;
    }
    case 'request': {
      const gid = pickOne(installed);
      ev = { kind, text: `O chat está pedindo: "joga ${GAME_BY_ID[gid].name}!!"`, opts: [['switch', 'Trocar de jogo'], ['later', 'Depois']], game: gid };
      break;
    }
  }
  ev.id = 'e' + g.uid();
  ev.until = L.sec + 15;
  ev.genre = game.genre;
  L.event = ev;
  g.sendTo(p, { t: 'liveEvent', ev: { id: ev.id, text: ev.text, opts: ev.opts, ttl: 15 } });
}

function applyEventResult(g, p, L, choice) {
  const ev = L.event;
  L.event = null;
  L.nextEvent = L.sec + (GAME_BY_ID[L.gameId].noGame ? randi(22, 42) : randi(35, 70));
  let launch = null;
  const deck = deckMult(L.setup);
  const bump = v => { L.hype = Math.max(0, Math.min(2, L.hype + (v > 0 ? v * deck : v))); };
  let msg = null;
  switch (choice) {
    case 'answer': bump(0.15); gainFollowers(g, p, L, randi(1, 2) + L.viewers * 0.02); msg = 'Você respondeu e o chat curtiu!'; line(L, viewerName(), 'respondeu mesmo kkkk 👏'); break;
    case 'ban': bump(0.1); line(L, '', 'Um usuário foi banido pelo streamer. 🔨', 'sys'); line(L, viewerName(), 'BANIDO kkkkk'); msg = 'Troll banido!'; break;
    case 'roast':
      if (Math.random() < 0.55) { bump(0.3); line(L, viewerName(), 'KKKKKKKKK amassou'); msg = 'Resposta épica! O chat foi à loucura.'; }
      else { bump(-0.15); line(L, viewerName(), 'eita, pegou pesado...'); msg = 'Não pegou bem...'; }
      break;
    case 'accept':
      if (ev.chal) {
        L.ch = { ...ev.chal, got: 0, until: L.sec + CHAL_SECS };
        bump(0.1);
        line(L, viewerName(), 'BORA! quero ver kkk');
        msg = `Desafio aceito: ${ev.chal.text} em ${CHAL_SECS}s. Jogue!`;
      }
      break;
    case 'refuse': bump(-0.05); line(L, viewerName(), 'arregou kkkk'); break;
    case 'shout': bump(0.2); line(L, viewerName(), 'que streamer gente boa ❤️'); msg = 'Salve mandado!'; break;
    case 'switch':
      // abre o jogo no PC: quem muda a categoria é a detecção do Estúdio
      if (ev.game) { bump(0.25); line(L, viewerName(), 'BORA!!! abre aí'); msg = `Abrindo ${GAME_BY_ID[ev.game].name}...`; launch = ev.game; }
      break;
    case 'later': bump(-0.02); break;
    default: // ignorado ou expirou
      if (ev.kind === 'troll') bump(-0.08); else bump(-0.04);
  }
  g.sendTo(p, { t: 'liveEventEnd', id: ev.id, msg, launch });
}

// ---------------------------------------------------------------- RPCs
export const streamRpcs = {
  liveStart(p, a) { return startLive(this, p, a); },

  liveStop(p, a) {
    if (!this.live.has(p.id)) fail('Você não está ao vivo.');
    return endLive(this, p, a.raid || null);
  },

  liveEvent(p, a) {
    const L = this.live.get(p.id);
    if (!L || !L.event || L.event.id !== a.id) fail('Esse evento já passou.');
    L.activeAt = Date.now();
    const valid = L.event.opts.some(o => o[0] === a.k);
    applyEventResult(this, p, L, valid ? a.k : null);
    return true;
  },

  // eventos da gameplay jogada no painel da live (enviados 1x por segundo)
  liveGame(p, a) {
    const L = this.live.get(p.id);
    if (!L || p.seat !== L.pcUid) return false;
    const now = Date.now();
    if (now - (L.geAt || 0) < 700) return false;
    L.geAt = now;
    if (GAME_BY_ID[L.gameId].noGame) return false;
    if (a.a) L.activeAt = now;
    if (a.ev && typeof a.ev === 'object') applyGameEvents(this, p, L, a.ev);
    return true;
  },

  liveAction(p, a) {
    const L = this.live.get(p.id);
    if (!L) fail('Você não está ao vivo.');
    if (p.seat !== L.pcUid) fail('Volte para o computador!');
    const talking = !!GAME_BY_ID[L.gameId].noGame;
    const CD = { chat: talking ? 14 : 25, joke: talking ? 28 : 40, follow: 60, giveaway: 300, thanks: 30, snack: 8 };
    L.activeAt = Date.now();
    const k = a.k;
    if (!(k in CD)) fail('Ação inválida.');
    if (L.cds[k] && L.sec < L.cds[k]) fail(`Espere ${Math.ceil(L.cds[k] - L.sec)}s para fazer isso de novo.`);
    const deck = deckMult(L.setup);
    let msg = '';
    switch (k) {
      case 'chat':
        L.hype = Math.min(2, L.hype + (talking ? 0.2 : 0.12) * deck);
        if (talking && Math.random() < 0.4) gainFollowers(this, p, L, 1 + L.viewers * 0.01);
        line(L, viewerName(), pick('hype'));
        msg = 'Você conversou com o chat.';
        break;
      case 'joke':
        if (Math.random() < 0.62) { L.hype = Math.min(2, L.hype + 0.22 * deck); line(L, viewerName(), pick('joke')); line(L, viewerName(), pick('joke')); msg = 'O chat riu muito!'; }
        else { L.hype = Math.max(0, L.hype - 0.06); line(L, viewerName(), pick('jokeBad')); msg = 'A piada não pegou...'; }
        break;
      case 'follow':
        L.askCount++;
        L.askUntil = L.sec + 30;
        if (L.askCount > 3) { L.hype = Math.max(0, L.hype - 0.1); line(L, viewerName(), 'para de pedir follow mano kkk'); msg = 'O chat ficou meio cansado de tanto pedido.'; }
        else { line(L, viewerName(), pick('ask')); msg = 'Pediu follow: mais gente vai seguir nos próximos segundos.'; }
        break;
      case 'giveaway': {
        const prize = Math.round(50 + L.viewers * 2);
        this.spend(p, prize, 'Sorteio na live');
        L.hype = Math.min(2, L.hype + 0.6 * deck);
        L.raid += L.viewers * 0.3 + 5;
        for (let i = 0; i < 5; i++) line(L, viewerName(), pick('giveaway'));
        gainFollowers(this, p, L, randi(2, 5) + L.viewers * 0.08);
        msg = `Sorteio de ${money(prize)} feito! O chat lotou.`;
        break;
      }
      case 'thanks':
        if (L.sec - L.lastDonationAt < 90) { L.hype = Math.min(2, L.hype + 0.15 * deck); line(L, viewerName(), 'tmj! ❤️'); msg = 'Agradecimento feito, o chat amou.'; }
        else { msg = 'Ninguém doou recentemente...'; }
        break;
      case 'snack': {
        const food = p.inv.find(x => ITEMS[x.id].use);
        if (!food) fail('Nenhuma comida ou bebida pronta na mochila.');
        const def = ITEMS[food.id];
        this.takeBag(p, food.uid, 1);
        applyUse(p, def.use);
        L.dirtyQ = true;
        line(L, viewerName(), 'bom apetite kkk');
        msg = `Você consumiu: ${def.name}.`;
        this.markMe(p);
        break;
      }
    }
    L.cds[k] = L.sec + CD[k];
    return { msg, cd: CD[k] };
  },

  // o Estúdio Live identificou o que está rodando no PC (ou que o jogo foi fechado)
  liveDetect(p, a) {
    const L = this.live.get(p.id);
    if (!L) fail('Você não está ao vivo.');
    const game = GAME_BY_ID[a.game] || GAME_BY_ID[NO_GAME];
    if (game.id === L.gameId) return game.id;
    if (!game.noGame) {
      const pc = this.findPlaced(p, L.pcUid);
      if (!pc || !pc.d.games || !pc.d.games[game.id]) fail('Esse jogo não está instalado neste PC.');
      if (gamePerf(pcStats(pc), game).f <= 0) fail('Seu PC não roda esse jogo.');
    }
    L.gameId = game.id;
    L.dirtyQ = true;
    L.ch = null;
    L.activeAt = Date.now();
    L.hype = Math.min(2, L.hype + 0.12);
    line(L, '', game.noGame ? 'Saiu do jogo: agora é só conversa 💬' : `🎮 Jogo detectado: ${game.name}`, 'sys');
    this.dirtyPlayers = true;
    return game.id;
  },

  // botões do Estúdio Live: cena, microfone, câmera e título
  liveSet(p, a) {
    const L = this.live.get(p.id);
    if (!L) fail('Você não está ao vivo.');
    if (a.scene !== undefined) {
      if (!['tela', 'camera', 'brb'].includes(a.scene)) fail('Cena inválida.');
      if (a.scene === 'camera') {
        const pc = this.findPlaced(p, L.pcUid);
        if (!pc || !setupFor(p.placed, pc).cam) fail('Você precisa de uma câmera perto do PC.');
      }
      L.scene = a.scene;
    }
    if (a.micOff !== undefined) { L.micOff = !!a.micOff; L.dirtyQ = true; }
    if (a.camOff !== undefined) { L.camOff = !!a.camOff; L.dirtyQ = true; }
    if (a.title !== undefined) {
      L.title = String(a.title).replace(/\s+/g, ' ').trim().slice(0, 60) || `Live de ${p.name}`;
      this.dirtyPlayers = true;
    }
    return true;
  },

  // ---- assistir lives de outros jogadores
  watch(p, a) {
    const L = this.live.get(a.id);
    if (!L) fail('Essa live acabou.');
    if (a.id === p.id) fail('Essa é a sua live.');
    unwatchAll(this, p);
    L.watchers.add(p.id);
    const s = this.data.players[a.id];
    return { id: a.id, name: s.name, look: s.look, game: L.gameId, title: L.title, v: L.viewers, chat: L.chat.slice(-30), following: s.ch.fans.includes(p.id), f: Math.floor(s.ch.followers), sec: Math.floor(L.sec) };
  },

  unwatch(p) { unwatchAll(this, p); return true; },

  liveChat(p, a) {
    const L = this.live.get(a.id);
    if (!L) fail('Essa live acabou.');
    this.checkMuted(p);
    const text = this.filterText(String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 140));
    if (!text) fail('Mensagem vazia.');
    line(L, p.name, text, 'real', { c: p.look.shirt });
    this.logChat(p, text, this.data.players[a.id] ? this.data.players[a.id].name : null);
    L.hype = Math.min(2, L.hype + 0.03);
    return true;
  },

  follow(p, a) {
    const s = this.data.players[a.id];
    if (!s || s.id === p.id) fail('Jogador inválido.');
    const i = s.ch.fans.indexOf(p.id);
    const L = this.live.get(s.id);
    if (i >= 0) { s.ch.fans.splice(i, 1); s.ch.followers = Math.max(0, s.ch.followers - 1); this.markMe(s); return false; }
    s.ch.fans.push(p.id);
    s.ch.followers += 1;
    if (L) { L.gained.f++; line(L, p.name, 'começou a seguir! 💜', 'fol', { c: p.look.shirt }); }
    this.note(s, `💜 ${p.name} começou a seguir seu canal!`, 'good');
    this.markMe(s);
    return true;
  },

  donate(p, a) {
    const s = this.data.players[a.id];
    if (!s || s.id === p.id) fail('Jogador inválido.');
    const amount = round2(num(a.amount, 1, 100000));
    const msg = String(a.msg || '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Toma aí! 💸';
    this.spend(p, amount, `Doação para ${s.name}`);
    s.money = round2(s.money + amount);
    s.ch.donations += amount;
    this.tx(s, amount, `Doação de ${p.name}`);
    const L = this.live.get(s.id);
    if (L) { line(L, p.name, msg, 'don', { a: amount, c: p.look.shirt }); L.hype = Math.min(2, L.hype + 0.2); L.lastDonationAt = L.sec; }
    this.note(s, `💸 ${p.name} doou ${money(amount)}: "${msg}"`, 'good');
    this.markMe(p);
    this.markMe(s);
    return true;
  },

  sub(p, a) {
    const s = this.data.players[a.id];
    if (!s || s.id === p.id) fail('Jogador inválido.');
    if (!s.ch.aff && !s.ch.partner) fail(`${s.name} ainda não é afiliado (precisa de ${RULES.affiliateFollowers} seguidores).`);
    const price = RULES.subPrice;
    const share = round2(price * 0.8);
    this.spend(p, price, `Inscrição no canal de ${s.name}`);
    s.money = round2(s.money + share);
    s.ch.subs += 1;
    if (!s.ch.subsBy.includes(p.id)) s.ch.subsBy.push(p.id);
    this.tx(s, share, `Inscrição de ${p.name}`);
    const L = this.live.get(s.id);
    if (L) { L.gained.s++; line(L, p.name, 'se inscreveu no canal! ⭐', 'sub', { c: p.look.shirt }); L.hype = Math.min(2, L.hype + 0.25); }
    this.note(s, `⭐ ${p.name} se inscreveu no seu canal!`, 'good');
    checkRank(this, s, L);
    this.markMe(p);
    this.markMe(s);
    return true;
  },
};
