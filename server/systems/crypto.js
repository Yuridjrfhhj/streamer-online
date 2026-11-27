// StreamCoin: mercado compartilhado por todos os jogadores + mineração.
import { ITEMS } from '../../shared/items.js';
import { RULES } from '../../shared/data.js';
import { miningStats, pcStats, COIN_PER_MH_MINUTE } from '../../shared/logic.js';
import { fail, num, round2, gauss, rand } from '../util.js';

export function cryptoInit() {
  const hist = [];
  let p = 120;
  for (let i = 0; i < 144; i++) { p *= Math.exp(gauss() * 0.02 + 0.002 * Math.log(120 / p)); hist.push(round2(p)); }
  return { price: p, anchor: 120, hist, histAcc: 0, ev: null };
}

export function cryptoTick(g, real) {
  const c = g.data.world.crypto;
  c.anchor = Math.min(600, Math.max(50, c.anchor * Math.exp(gauss() * 0.0008 + 0.00002)));
  let drift = 0.0015 * Math.log(c.anchor / c.price);
  if (c.ev) {
    drift += c.ev.drift;
    c.ev.left -= real;
    if (c.ev.left <= 0) c.ev = null;
  } else if (Math.random() < real / 1500) {
    const up = Math.random() < 0.5;
    c.ev = { drift: (up ? 1 : -1) * rand(0.0015, 0.003), left: rand(30, 60) };
    g.broadcast({ t: 'note', text: up ? '🚀 A StreamCoin está disparando! Corra para a CriptoBolsa!' : '📉 A StreamCoin está despencando! Pânico no mercado!', kind: up ? 'good' : 'bad' });
  }
  c.price = Math.min(5000, Math.max(5, c.price * Math.exp(gauss() * 0.004 + drift)));
  c.histAcc = (c.histAcc || 0) + real * 1000 / g.msPerMin;
  if (c.histAcc >= 10) {
    c.histAcc = 0;
    c.hist.push(round2(c.price));
    if (c.hist.length > 144) c.hist.shift();
    g.broadcast({ t: 'crypto', price: c.price, hist: c.hist });
  }
}

export function pcMineHash(g, p) {
  if (!p.crypto.pcMine) return 0;
  const it = g.findPlaced(p, p.crypto.pcMine);
  if (!it) { p.crypto.pcMine = null; return 0; }
  const L = g.live.get(p.id);
  if (L && L.pcUid === it.uid) return 0;
  const st = pcStats(it);
  return st.complete ? st.hash : 0;
}

export function mineTick(g, p, gm) {
  if (p.bank.cut) return;
  const mh = miningStats(p.placed).mh + pcMineHash(g, p);
  if (mh <= 0) return;
  const coins = mh * COIN_PER_MH_MINUTE * gm * RULES.miningMult;
  p.crypto.coins += coins;
  p.crypto.mined = (p.crypto.mined || 0) + coins;
}

export const cryptoRpcs = {
  cryptoTrade(p, a) {
    const price = this.data.world.crypto.price;
    const amount = Math.floor(num(a.amount, 0.0001, 1e9) * 10000) / 10000;
    if (amount <= 0) fail('Quantidade inválida.');
    if (a.side === 'buy') {
      this.spend(p, price * amount * (1 + RULES.cryptoFee), `Compra de ${amount} STC`);
      p.crypto.coins += amount;
    } else {
      if (amount > p.crypto.coins + 1e-9) fail('Você não tem tudo isso de StreamCoin.');
      p.crypto.coins = Math.max(0, p.crypto.coins - amount);
      this.earn(p, price * amount * (1 - RULES.cryptoFee), `Venda de ${amount} STC`);
    }
    this.markMe(p);
    return true;
  },

  pcMine(p, a) {
    if (!a.pc) { p.crypto.pcMine = null; this.markMe(p); return null; }
    const it = this.findPlaced(p, a.pc);
    if (!it || ITEMS[it.id].cat !== 'case') fail('Computador não encontrado.');
    if (!pcStats(it).complete) fail('O PC precisa estar funcionando.');
    p.crypto.pcMine = it.uid;
    this.markMe(p);
    return it.uid;
  },
};
