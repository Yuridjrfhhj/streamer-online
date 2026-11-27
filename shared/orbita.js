// Órbita Zero: combate de naves, todos contra todos, num campo de asteroides em volta de uma estação destruída.
// Cada piloto voa a própria nave no navegador e avisa quando o laser acerta; o servidor confere, aplica o dano,
// conta os abates e pilota os bots.
import { clamp, r2, r1, seeded, botName } from './salakit.js';

export const ARENA_R = 330, RING_R = 48, CORE_R = 20;
export const BOLT_V = 260, BOLT_LIFE = 1.1, FIRE_CD = 0.11, DMG = 9, SHIELD = 45, HULL = 80, SHIP_R = 3.2;
export const ORBITA_LEVELS = { facil: { name: 'Recruta', acc: 0.3, turn: 1.5 }, normal: { name: 'Piloto', acc: 0.42, turn: 1.9 }, dificil: { name: 'Ás', acc: 0.55, turn: 2.3 } };
export const SHIP_COLORS = ['#38d9ff', '#ff5d73', '#ffd166', '#8ce99a', '#c77dff', '#ff9f43'];

// ---------------------------------------------------------------- vetores e quatérnios (sem depender do three)
export const v3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
v3.norm = a => { const l = v3.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function qmul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
export function qaxis(ax, ang) { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; }
export function qnorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
export function qrot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
export const fwdOf = q => qrot(q, [0, 0, 1]);
export const upOf = q => qrot(q, [0, 1, 0]);
export function qlook(dir) {
  // quatérnio que aponta +Z para dir (mantendo o +Y para cima o quanto der)
  const f = v3.norm(dir), d = clamp(f[2], -1, 1);
  if (d > 0.9999) return [0, 0, 0, 1];
  if (d < -0.9999) return [0, 1, 0, 0];
  return qnorm(qaxis(v3.norm(v3.cross([0, 0, 1], f)), Math.acos(d)));
}
// gira a nave na direção de dir, no máximo maxAng
export function turnToward(q, dir, maxAng) {
  const f = fwdOf(q), d = v3.norm(dir), c = clamp(v3.dot(f, d), -1, 1), ang = Math.acos(c);
  if (ang < 1e-4) return q;
  let ax = v3.cross(f, d);
  if (v3.len(ax) < 1e-6) ax = upOf(q);
  return qnorm(qmul(qaxis(v3.norm(ax), Math.min(ang, maxAng)), q));
}
export function qnlerp(a, b, k) {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  return qnorm([a[0] + (b[0] * s - a[0]) * k, a[1] + (b[1] * s - a[1]) * k, a[2] + (b[2] * s - a[2]) * k, a[3] + (b[3] * s - a[3]) * k]);
}

// ---------------------------------------------------------------- o cenário
let FIELD = null;
export function fieldOf() {
  if (FIELD) return FIELD;
  const r = seeded(2077), rocks = [];
  for (let i = 0; rocks.length < 64 && i < 2000; i++) {
    const R = 70 + Math.pow(r(), 0.8) * 230, th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1) * 0.75 + Math.PI * 0.125;
    const p = [Math.sin(ph) * Math.cos(th) * R, Math.cos(ph) * R * 0.55, Math.sin(ph) * Math.sin(th) * R], rad = 4 + Math.pow(r(), 2) * 15;
    if (rocks.every(o => v3.len(v3.sub(o.p, p)) > o.r + rad + 14)) rocks.push({ p, r: rad, s: r() * 9 });
  }
  const spawns = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [Math.cos(a) * 250, (i % 2 ? 1 : -1) * 30, Math.sin(a) * 250]; });
  return (FIELD = { rocks, spawns });
}
// distância até a estação (núcleo e anel)
export function stationHit(p, pad) {
  if (v3.len(p) < CORE_R + pad) return true;
  const ring = Math.hypot(Math.hypot(p[0], p[2]) - RING_R, p[1]);
  return ring < 4 + pad;
}
// bateu em algo? devolve a normal para empurrar a nave para fora
export function bumpAt(F, p, pad = SHIP_R) {
  for (const o of F.rocks) { const d = v3.sub(p, o.p), l = v3.len(d); if (l < o.r + pad) return { n: v3.norm(d), push: o.r + pad - l }; }
  if (stationHit(p, pad)) { const l = v3.len(p); return { n: v3.norm(p), push: l < CORE_R + pad ? CORE_R + pad - l : 2 }; }
  return null;
}
// um raio de laser acertou alguma pedra? (para o tiro parar nela)
export function rayBlocked(F, a, b) {
  const d = v3.sub(b, a), L = v3.len(d) || 1, u = v3.mul(d, 1 / L);
  for (const o of F.rocks) {
    const t = clamp(v3.dot(v3.sub(o.p, a), u), 0, L), c = v3.add(a, v3.mul(u, t));
    if (v3.len(v3.sub(o.p, c)) < o.r) return t;
  }
  return -1;
}

export class OrbitaWorld {
  static MAX = 6;
  static cleanCfg(c = {}) {
    return { bots: clamp(Math.round(+c.bots) || 0, 0, 5), level: ORBITA_LEVELS[c.level] ? c.level : 'normal', kills: [8, 12, 20].includes(+c.kills) ? +c.kills : 12, mins: [3, 5, 8].includes(+c.mins) ? +c.mins : 5 };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.F = fieldOf();
    this.Lv = ORBITA_LEVELS[cfg.level];
    this.st = 0; this.ct = 4; this.tl = cfg.mins * 60; this.t = 0; this.done = false; this.endT = 0; this.n = 0;
    this.fx = []; this.fxId = 0;
    const humans = members.map(m => ({ id: m.id, name: m.name, bot: false }));
    const nb = Math.max(0, Math.min(cfg.bots, OrbitaWorld.MAX - humans.length));
    const bots = Array.from({ length: nb }, (_, i) => ({ id: 'bot' + i, name: botName(i + 4), bot: true }));
    this.ss = [...humans, ...bots].map((e, i) => {
      const s = { ...e, i, k: 0, d: 0, streak: 0, hp: HULL, sh: SHIELD, dead: 0, spd: 30, boost: 0, rs: 0, hurtAt: -9, ammo: 0, fireAt: -9, cd: 0, tgt: -1, think: 0, out: 0 };
      this.spawn(s, i);
      return s;
    });
    this.by = new Map(this.ss.map(s => [s.id, s]));
  }

  spawn(s, k) {
    const P = this.F.spawns[(k + Math.floor(Math.random() * 3)) % this.F.spawns.length];
    s.p = [...P]; s.q = qlook(v3.mul(P, -1)); s.hp = HULL; s.sh = SHIELD; s.dead = 0; s.spd = 30; s.rs++; s.hurtAt = -9;
  }

  info() { return this.ss.map(s => [s.name, s.bot ? 1 : 0, SHIP_COLORS[s.i % SHIP_COLORS.length]]); }
  initFor(id) {
    const s = this.by.get(id);
    return { me: s.i, p: s.p, q: s.q, kills: this.cfg.kills, info: this.info() };
  }
  emit(k, o) { this.fx.push({ id: ++this.fxId, k, ...o }); if (this.fx.length > 24) this.fx.shift(); }

  removePlayer(id) {
    const s = this.by.get(id);
    if (s) { s.gone = true; s.dead = 1e9; }
    if (!this.done && this.ss.every(x => x.bot || x.gone)) this.finish();
  }

  input(id, a) {
    const s = this.by.get(id);
    if (!s || s.dead > 0 || this.st !== 1) return;
    const [x, y, z, qx, qy, qz, qw, spd, fl] = a;
    if (![x, y, z, qx, qy, qz, qw, spd].every(Number.isFinite)) return;
    s.p = [clamp(x, -420, 420), clamp(y, -420, 420), clamp(z, -420, 420)];
    s.q = qnorm([qx, qy, qz, qw]); s.spd = clamp(spd, 0, 120); s.boost = fl & 1;
  }

  action(id, a) {
    const s = this.by.get(id);
    if (!s || this.st !== 1 || s.dead > 0) return;
    if (a[0] === 'fire') {
      if (this.t - s.fireAt < FIRE_CD * 0.8) return;
      s.fireAt = this.t; s.ammo = Math.min(4, s.ammo + 1);
      const f = fwdOf(s.q);
      this.emit('shot', { by: s.i, p: s.p.map(r1), f: f.map(v => r2(v)), g: +a[1] ? 1 : 0 });
    } else if (a[0] === 'hit') {
      const t = this.ss[+a[1]];
      if (!t || t === s || t.dead > 0 || s.ammo <= 0 || this.t - s.fireAt > 1.6) return;
      const d = v3.sub(t.p, s.p), dist = v3.len(d);
      if (dist > BOLT_V * BOLT_LIFE + 40 || v3.dot(v3.norm(d), fwdOf(s.q)) < Math.cos(0.45)) return;
      s.ammo--;
      this.damage(t, s, DMG);
    } else if (a[0] === 'bump') {
      // trombou numa pedra ou na estação: confere se tem mesmo algo perto
      if (this.t - (s.bumpAt || -9) < 0.8) return;
      if (bumpAt(this.F, s.p, SHIP_R + 10)) { s.bumpAt = this.t; this.damage(s, null, 18); }
    }
  }

  damage(t, by, dmg) {
    t.hurtAt = this.t;
    const onShield = Math.min(t.sh, dmg);
    t.sh -= onShield; t.hp -= dmg - onShield;
    this.emit('hit', { to: t.i, by: by ? by.i : -1, s: onShield > 0 ? 1 : 0 });
    if (t.hp > 0) return;
    t.hp = 0; t.dead = 4; t.d++; t.streak = 0;
    if (by && by !== t) { by.k++; by.streak++; }
    this.emit('boom', { to: t.i, by: by ? by.i : -1, p: t.p.map(r1), st: by ? by.streak : 0 });
    if (by && by.k >= this.cfg.kills) this.finish();
  }

  bot(b, dt) {
    const F = this.F, L = this.Lv, f = fwdOf(b.q);
    b.think -= dt;
    if (b.think <= 0 || !this.ss[b.tgt] || this.ss[b.tgt].dead > 0) {
      b.think = 2 + Math.random() * 2;
      let best = -1, bd = 1e9;
      for (const o of this.ss) { if (o === b || o.dead > 0 || o.gone) continue; const dd = v3.len(v3.sub(o.p, b.p)) * (o.bot ? 1.25 : 1); if (dd < bd) { bd = dd; best = o.i; } }
      b.tgt = best;
    }
    const T = this.ss[b.tgt];
    let want = f, dist = 999, ang = 9;
    if (T) {
      const d = v3.sub(T.p, b.p);
      dist = v3.len(d);
      const lead = v3.add(T.p, v3.mul(fwdOf(T.q), T.spd * dist / BOLT_V));
      want = v3.norm(v3.sub(lead, b.p));
      ang = Math.acos(clamp(v3.dot(f, want), -1, 1));
      // colado e sem conseguir mirar: em vez de ficar rodando em volta, se afasta e volta de frente
      b.ext = (b.ext || 0) - dt;
      if (b.ext <= 0 && dist < 55 && ang > 1.1) b.ext = 2.2 + Math.random() * 1.5;
      if (b.ext > 0) { want = v3.norm(v3.add(f, v3.mul(v3.norm(d), -0.35))); ang = 9; }
    }
    if (v3.len(b.p) > ARENA_R - 30) want = v3.norm(v3.mul(b.p, -1));
    // desvia de pedra e da estação à frente
    for (const o of F.rocks) {
      const to = v3.sub(o.p, b.p), along = v3.dot(to, f);
      if (along < 0 || along > 55) continue;
      const side = v3.sub(to, v3.mul(f, along)), miss = v3.len(side);
      if (miss < o.r + 12) want = v3.norm(v3.add(want, v3.mul(v3.norm(side), -2)));
    }
    if (stationHit(v3.add(b.p, v3.mul(f, 30)), 10)) want = v3.norm(v3.add(want, v3.mul(v3.norm(b.p), 2)));
    // escudo zerado e levando tiro: sai da linha de fogo com impulso antes de voltar
    if (b.sh < 8 && this.t - b.hurtAt < 0.5 && !(b.ext > 0) && Math.random() < L.acc) b.ext = 1.6;
    b.q = turnToward(b.q, want, L.turn * dt);
    // longe, acelera; colado na cauda, segura a velocidade do alvo para continuar atrás dele
    const wantSp = b.ext > 0 || dist > 120 ? 50 : T && ang < 0.6 && dist < 90 ? clamp(T.spd - 4, 18, 40) : 32;
    b.spd += clamp(wantSp - b.spd, -20 * dt, 15 * dt);
    b.boost = b.ext > 0 || dist > 120 ? 1 : 0;
    const nf = fwdOf(b.q);
    b.p = v3.add(b.p, v3.mul(nf, b.spd * dt));
    const hit = bumpAt(F, b.p);
    if (hit) { b.p = v3.add(b.p, v3.mul(hit.n, hit.push + 1)); b.q = turnToward(b.q, hit.n, 1.2); this.damage(b, null, 15); }
    b.cd -= dt;
    if (T && b.cd <= 0 && ang < 0.22 && dist < 200 && rayBlocked(F, b.p, T.p) < 0) {
      b.cd = 0.16 + Math.random() * 0.08;
      this.emit('shot', { by: b.i, p: b.p.map(r1), f: nf.map(v => r2(v)), g: Math.random() < 0.5 ? 1 : 0 });
      const chance = L.acc * clamp(1.15 - dist / 210, 0.15, 1) * clamp(1 - ang / 0.26, 0.15, 1) * (1 - Math.min(0.45, T.spd / 140));
      if (Math.random() < chance) this.damage(T, b, DMG);
    }
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt; this.tl -= dt;
    for (const s of this.ss) {
      if (s.gone) continue;
      if (s.dead > 0) { s.dead -= dt; if (s.dead <= 0) this.spawn(s, s.i + s.d); continue; }
      if (s.bot) this.bot(s, dt);
      if (this.done) return;
      // escudo volta depois de 3 s sem levar tiro
      if (this.t - s.hurtAt > 3) s.sh = Math.min(SHIELD, s.sh + 14 * dt);
      // fora da área: o casco vai cedendo
      if (v3.len(s.p) > ARENA_R) { s.out += dt; if (s.out > 1) { s.out = 0; this.damage(s, null, 12); } } else s.out = 0;
    }
    if (this.tl <= 0) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true; this.st = 2; this.endT = 12;
    this.result = [...this.ss].filter(s => !s.gone).sort((a, b) => b.k - a.k || a.d - b.d).map(s => ({ id: s.id, name: s.name, bot: s.bot, k: s.k, d: s.d, c: SHIP_COLORS[s.i % SHIP_COLORS.length] }));
  }

  resultFor(id) {
    const i = this.result.findIndex(x => x.id === id);
    return { pos: i + 1, win: i === 0, rows: this.result.map(x => ({ name: x.name, bot: x.bot, k: x.k, d: x.d, c: x.c, me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.orbitazero ||= { games: 0, wins: 0, kills: 0 });
    const i = this.result.findIndex(x => x.id === id), me = this.result[i];
    if (!me) return;
    st.games++; st.kills += me.k;
    if (i === 0) st.wins++;
  }

  mine(id) {
    const s = this.by.get(id);
    return s ? { hp: Math.round(s.hp), sh: Math.round(s.sh), dead: r1(Math.min(9, s.dead)), rs: s.rs, p: s.p.map(r1), q: s.q.map(v => r2(v)), out: v3.len(s.p) > ARENA_R ? 1 : 0 } : null;
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'oz', st: this.st, ct: r1(this.ct), tl: r1(this.tl), kl: this.cfg.kills,
      s: this.ss.map(x => [r1(x.p[0]), r1(x.p[1]), r1(x.p[2]), r2(x.q[0]), r2(x.q[1]), r2(x.q[2]), r2(x.q[3]), Math.round(x.hp), Math.round(x.sh), (x.dead > 0 ? 1 : 0) | (x.boost ? 2 : 0) | (x.gone ? 8 : 0), x.k, x.d, Math.round(x.spd)]),
      fx: this.fx,
    };
    if (this.n % 10 === 1) s.i = this.info();
    return s;
  }
}
