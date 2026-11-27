// Contas da casa (aluguel, internet, energia), banco, empréstimo e PIX.
import { HOUSES, NET_PLANS, RULES } from '../../shared/data.js';
import { miningStats, pcStats, money, loanLimitFor } from '../../shared/logic.js';
import { fail, num, round2 } from '../util.js';
import { endLive } from './stream.js';

// PCs ligados agora (live, uso ou mineração)
export function poweredPcs(g, p) {
  const set = new Set();
  const L = g.live.get(p.id);
  if (L) set.add(L.pcUid);
  if (p.seat && !String(p.seat).startsWith('c:')) set.add(p.seat);
  if (p.pcOn) set.add(p.pcOn);
  if (p.crypto.pcMine) set.add(p.crypto.pcMine);
  return set;
}

export function accrueCosts(g, p, gm) {
  const acc = p.bank.acc;
  const H = HOUSES[p.house.tier];
  // os preços da casa, da internet e da luz valem por conta, não por dia
  gm *= RULES.billsMult / Math.max(1, RULES.billEveryDays);
  acc.rent += H.daily / 1440 * gm;
  acc.net += NET_PLANS[p.net].daily / 1440 * gm;
  let kwh = H.kwh / 1440 * gm;
  if (!p.bank.cut) {
    kwh += miningStats(p.placed).watts / 1000 * gm / 60;
    for (const uid of poweredPcs(g, p)) {
      const it = g.findPlaced(p, uid);
      if (it) kwh += pcStats(it).wall / 1000 * gm / 60;   // o que sai da tomada: fonte eficiente gasta menos
    }
  }
  acc.power += kwh * RULES.kwhPrice;
}

function payBillObj(g, p, bill) {
  g.spend(p, bill.total, bill.from !== undefined && bill.from !== bill.day ? `Contas da casa (dias ${bill.from + 1} a ${bill.day + 1})` : `Contas da casa (dia ${bill.day + 1})`);
  bill.paid = true;
}

function currentDay(g) { return Math.floor(g.data.world.minute / 1440); }

export function loanLimit(p) { return loanLimitFor(p.ch.followers); }

export function updateCut(g, p) {
  const day = currentDay(g);
  const overdue = p.bank.bills.some(b => !b.paid && b.due < day);
  if (overdue && !p.bank.cut) {
    p.bank.cut = true;
    if (g.live.has(p.id)) endLive(g, p, null);
    if (p.seat && !String(p.seat).startsWith('c:')) { p.seat = null; g.dirtyPlayers = true; }
    if (p.pcOn) { p.pcOn = null; g.dirtyPlayers = true; }
    g.note(p, '⚡ Cortaram sua energia e internet por falta de pagamento! Pague no app do Banco.', 'bad');
  } else if (!overdue && p.bank.cut) {
    p.bank.cut = false;
    g.note(p, '💡 Energia e internet religadas!', 'good');
  }
  g.markMe(p);
}

// Cada pessoa tem o próprio ciclo: quem estava offline na hora recebe a conta quando volta,
// e assim nenhuma conta passa do preço de um período.
export function billIfDue(g, p, day) {
  const last = p.bank.lastBill ??= day;
  if (day >= last && day - last < RULES.billEveryDays) return;
  billDay(g, p, day, Math.min(last, day - 1));
  p.bank.lastBill = day;
}

// from: primeiro dia que esta conta cobre (ela soma tudo desde a conta anterior)
export function billDay(g, p, day, from = day - 1) {
  const acc = p.bank.acc;
  const items = { rent: round2(acc.rent), net: round2(acc.net), power: round2(acc.power) };
  if (p.bank.loan) {
    const inst = round2(Math.min(p.bank.loan.left, p.bank.loan.daily));
    items.loan = inst;
    p.bank.loan.left = round2(p.bank.loan.left - inst);
    if (p.bank.loan.left <= 0.01) p.bank.loan = null;
  }
  const total = round2(Object.values(items).reduce((a, b) => a + b, 0));
  p.bank.acc = { rent: 0, net: 0, power: 0 };
  if (total >= 0.01) {
    const bill = { id: 'b' + g.uid(), from, day: day - 1, items, total, due: day + RULES.billDueDays, paid: false };
    p.bank.bills.unshift(bill);
    if (p.bank.autopay && p.money >= total) {
      payBillObj(g, p, bill);
      g.note(p, `🧾 Contas dos últimos dias pagas no débito automático: ${money(total)}`, 'info');
    } else {
      g.note(p, `🧾 Nova conta da casa: ${money(total)} (vence em ${RULES.billDueDays} dias).`, 'warn');
    }
  }
  p.bank.bills = p.bank.bills.filter((b, i) => !b.paid || i < 10).slice(0, 30);
  updateCut(g, p);
}

export const bankRpcs = {
  payBill(p, a) {
    const bill = p.bank.bills.find(b => b.id === a.id);
    if (!bill) fail('Conta não encontrada.');
    if (bill.paid) fail('Essa conta já foi paga.');
    payBillObj(this, p, bill);
    updateCut(this, p);
    return true;
  },

  payAll(p) {
    let n = 0;
    for (const b of [...p.bank.bills].reverse()) {
      if (b.paid) continue;
      if (p.money < b.total) break;
      payBillObj(this, p, b);
      n++;
    }
    if (!n) fail('Nenhuma conta paga (sem contas pendentes ou sem dinheiro).');
    updateCut(this, p);
    return n;
  },

  autopay(p, a) {
    p.bank.autopay = !!a.on;
    this.markMe(p);
    return p.bank.autopay;
  },

  loan(p, a) {
    if (p.bank.loan) fail('Você já tem um empréstimo ativo. Quite antes de pegar outro.');
    const limit = loanLimit(p);
    if (limit < 100) fail('O banco não está liberando empréstimos agora.');
    const amount = Math.round(num(a.amount, 100, limit));
    const total = round2(amount * (1 + RULES.loanInterest));
    p.bank.loan = { left: total, daily: round2(total / 10), total };
    this.earn(p, amount, `Empréstimo (juros de ${Math.round(RULES.loanInterest * 100)}%)`);
    this.markMe(p);
    return amount;
  },

  payLoan(p, a) {
    if (!p.bank.loan) fail('Você não tem empréstimo.');
    const amount = round2(num(a.amount, 1, p.bank.loan.left));
    this.spend(p, amount, 'Pagamento de empréstimo');
    p.bank.loan.left = round2(p.bank.loan.left - amount);
    if (p.bank.loan.left <= 0.01) { p.bank.loan = null; this.note(p, '🎉 Empréstimo quitado!', 'good'); }
    this.markMe(p);
    return true;
  },

  pix(p, a) {
    const name = String(a.to || '').trim().toLowerCase();
    const t = Object.values(this.data.players).find(x => x.name.toLowerCase() === name);
    if (!t) fail('Jogador não encontrado.');
    if (t.id === p.id) fail('Não dá para fazer PIX para você mesmo.');
    const amount = round2(num(a.amount, 1, 10000000));
    this.spend(p, amount, `PIX para ${t.name}`);
    t.money = round2(t.money + amount);
    this.tx(t, amount, `PIX de ${p.name}`);
    this.note(t, `💸 Você recebeu um PIX de ${money(amount)} de ${p.name}!`, 'good');
    this.markMe(p);
    this.markMe(t);
    return true;
  },
};
