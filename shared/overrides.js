// Preços e regras alterados pelo administrador.
// O servidor guarda só as diferenças em relação ao original e aplica o mesmo objeto
// no servidor e no navegador, então todo mundo vê os mesmos valores.
import { ITEMS } from './items.js';
import { GAMES } from './games.js';
import { RULES, HOUSES, NET_PLANS, CARS, SPONSORS, ACHIEVEMENTS } from './data.js';

// limites de cada campo: [mínimo, máximo, inteiro?]
const FIELD_BOUNDS = {
  price: [0, 1e9], pop: [0.01, 3], max: [5, 150], accel: [1, 40], daily: [0, 1e7], kwh: [0, 1000],
  down: [1, 100000], up: [1, 100000], bonus: [0, 1e9], perMin: [0, 1e6], minutes: [1, 1e6, 1], min: [0, 1e10, 1], reward: [0, 1e9],
};

export const RULE_BOUNDS = {
  bagSlots: [5, 200, 1], deliveryFee: [0, 1e6], deliverySeconds: [0, 3600], kwhPrice: [0, 1000], sleepPerSecond: [0.1, 100],
  affiliateFollowers: [0, 1e9, 1], affiliateShare: [0, 1], partnerSubs: [0, 1e9, 1], partnerHours: [0, 1e6, 1],
  partnerFollowers: [0, 1e9, 1], sellRate: [0, 5], onlineSellRate: [0, 5], peripheralRange: [0.5, 30], billDueDays: [0, 365, 1], billEveryDays: [1, 60, 1],
  paintPrice: [0, 1e9], floorPrice: [0, 1e9], netChangeFee: [0, 1e9], towPrice: [0, 1e9], carSellRate: [0, 5], hospitalFee: [0, 1e9],
  loanMax: [0, 1e10], loanInterest: [0, 10], subPrice: [0, 1e6], maxCars: [0, 50, 1],
  subPay: [0, 1e6], subDaily: [0, 1e4], cryptoFee: [0, 0.5], jobOffersPerDay: [0, 50, 1], sponsorCooldownDays: [0, 365, 1],
  followersMult: [0, 1000], donationsMult: [0, 1000], adsMult: [0, 1000], subsMult: [0, 1000],
  needsMult: [0, 100], billsMult: [0, 100], miningMult: [0, 1000], jobsMult: [0, 1000],
};

const SHOP_ITEMS = Object.values(ITEMS).filter(d => d.shop);

// catálogos editáveis: lista de objetos, chave de cada um e campos que podem mudar
export const KINDS = {
  item: { list: SHOP_ITEMS, key: d => d.id, fields: ['price', 'off'] },
  game: { list: GAMES, key: g => g.id, fields: ['price', 'pop'] },
  car: { list: CARS, key: c => c.id, fields: ['price', 'max', 'accel'] },
  house: { list: HOUSES, key: h => String(h.tier), fields: ['price', 'daily', 'kwh'] },
  net: { list: NET_PLANS, key: n => String(n.id), fields: ['daily', 'down', 'up'] },
  sponsor: { list: SPONSORS, key: s => s.id, fields: ['bonus', 'perMin', 'minutes', 'min'] },
  ach: { list: ACHIEVEMENTS, key: a => a.id, fields: ['reward'] },
};

// valores originais (antes de qualquer alteração)
export const BASE = { rules: {} };
for (const [k, K] of Object.entries(KINDS)) {
  BASE[k] = {};
  for (const o of K.list) {
    const b = {};
    for (const f of K.fields) b[f] = f === 'off' ? false : o[f];
    BASE[k][K.key(o)] = b;
  }
}
export const BASE_SHOP = Object.fromEntries(SHOP_ITEMS.map(d => [d.id, d.shop]));
for (const r of Object.keys(RULE_BOUNDS)) BASE.rules[r] = RULES[r];

function clampTo(v, bd) {
  let n = Number(v);
  if (!Number.isFinite(n)) return null;
  n = Math.max(bd[0], Math.min(bd[1], n));
  return bd[2] ? Math.round(n) : Math.round(n * 10000) / 10000;
}

// limpa um objeto de alterações: só chaves/campos válidos, valores dentro dos limites
// e nada que seja igual ao original
export function sanitizeOverrides(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const [k, K] of Object.entries(KINDS)) {
    const src = o[k];
    if (!src || typeof src !== 'object') continue;
    for (const obj of K.list) {
      const key = K.key(obj);
      const e = src[key];
      if (!e || typeof e !== 'object') continue;
      const clean = {};
      for (const f of K.fields) {
        if (!(f in e) || e[f] === null || e[f] === undefined) continue;
        if (f === 'off') { if (e.off) clean.off = true; continue; }
        const v = clampTo(e[f], FIELD_BOUNDS[f]);
        if (v !== null && v !== BASE[k][key][f]) clean[f] = v;
      }
      if (Object.keys(clean).length) (out[k] ||= {})[key] = clean;
    }
  }
  if (o.rules && typeof o.rules === 'object') {
    for (const [r, bd] of Object.entries(RULE_BOUNDS)) {
      if (!(r in o.rules) || o.rules[r] === null) continue;
      const v = clampTo(o.rules[r], bd);
      if (v !== null && v !== BASE.rules[r]) (out.rules ||= {})[r] = v;
    }
  }
  return out;
}

// volta tudo ao original e aplica as alterações
export function applyOverrides(o) {
  o = sanitizeOverrides(o);
  for (const [k, K] of Object.entries(KINDS)) {
    for (const obj of K.list) {
      const key = K.key(obj);
      const b = BASE[k][key];
      const e = (o[k] && o[k][key]) || {};
      for (const f of K.fields) {
        if (f === 'off') { if (k === 'item') obj.shop = e.off ? null : BASE_SHOP[key]; continue; }
        obj[f] = f in e ? e[f] : b[f];
      }
    }
  }
  for (const r of Object.keys(RULE_BOUNDS)) RULES[r] = o.rules && r in o.rules ? o.rules[r] : BASE.rules[r];
  return o;
}
