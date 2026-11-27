// Maré Mansa: regras da pescaria. O servidor cuida dos peixes, das fisgadas e do placar;
// a briga com o peixe (tensão da linha) é jogada no navegador de quem fisgou.
import { clamp, r2, r1, TAU, angDiff, botName, botLook } from './salakit.js';

export const LAKE_R = 58;          // raio do lago
export const PIER_R = 46;          // distância do centro até a ponta dos píeres
export const CAST_MIN = 7, CAST_MAX = 34;
export const DECK_Y = 0.6;

// nome, peso mínimo e máximo (kg), chance, força na briga (0..1), cor
export const SPECIES = [
  { name: 'Lambari', a: 0.05, b: 0.25, w: 30, f: 0.1, c: '#c9d2d8' },
  { name: 'Tilápia', a: 0.4, b: 1.8, w: 26, f: 0.24, c: '#8fa3a0' },
  { name: 'Traíra', a: 0.8, b: 3.2, w: 18, f: 0.4, c: '#6b5a3c' },
  { name: 'Tucunaré', a: 1.5, b: 5.5, w: 12, f: 0.55, c: '#d4b22e' },
  { name: 'Dourado', a: 3, b: 11, w: 8, f: 0.7, c: '#f0a020' },
  { name: 'Pintado', a: 6, b: 24, w: 4, f: 0.84, c: '#8d8f96' },
  { name: 'Pirarucu', a: 30, b: 85, w: 1.3, f: 1, c: '#b5483a' },
];
export const MARE_LEVELS = {
  cheio: { name: 'Lago cheio', fish: 30, bite: 1.5 },
  normal: { name: 'Normal', fish: 22, bite: 1.15 },
  dificil: { name: 'Peixe arisco', fish: 15, bite: 0.85 },
};
const SLOTS = [2, 3, 1, 4, 0, 5];

// onde fica cada píer: a ponta, e para onde o pescador olha (o meio do lago)
export function pierOf(slot) {
  const a = Math.PI / 2 + (slot - 2.5) * 0.36;
  const x = Math.cos(a) * PIER_R, z = Math.sin(a) * PIER_R;
  return { x, z, yaw: Math.atan2(-x, -z), a };
}
// quanto tempo, no mínimo, dura a briga com um peixe dessa força
export const minFight = f => 1.2 + f * 3.5;

export class MareWorld {
  static MAX = 6;
  static cleanCfg(c = {}) {
    return { mins: [3, 5, 8].includes(+c.mins) ? +c.mins : 5, bots: clamp(Math.round(+c.bots) || 0, 0, 5), level: MARE_LEVELS[c.level] ? c.level : 'normal' };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.L = MARE_LEVELS[cfg.level];
    this.st = 0; this.ct = 3; this.tl = cfg.mins * 60; this.t = 0; this.done = false; this.endT = 0; this.n = 0;
    this.fx = []; this.fxId = 0;
    const humans = members.map(m => ({ id: m.id, name: m.name, look: m.look, bot: false }));
    const nb = Math.max(0, Math.min(cfg.bots, MareWorld.MAX - humans.length));
    const bots = Array.from({ length: nb }, (_, i) => ({ id: 'bot' + i, name: botName(i), look: botLook(i + 3), bot: true }));
    this.ps = [...humans, ...bots].map((e, i) => {
      const slot = SLOTS[i], P = pierOf(slot);
      return { ...e, slot, px: P.x, pz: P.z, yaw: P.yaw, st: 0, bx: 0, bz: 0, prog: 0, ten: 0, ch: 0, kg: 0, n: 0, big: 0, bigSp: -1, fish: null, t: 0, wait: 1 + Math.random() * 2, last: null, lastId: 0 };
    });
    this.by = new Map(this.ps.map(p => [p.id, p]));
    this.fish = [];
    for (let i = 0; i < this.L.fish; i++) this.fish.push(this.newFish());
  }

  newFish(f = {}) {
    let roll = Math.random() * SPECIES.reduce((a, s) => a + s.w, 0), sp = 0;
    for (let i = 0; i < SPECIES.length; i++) { roll -= SPECIES[i].w; if (roll <= 0) { sp = i; break; } }
    const S = SPECIES[sp];
    // os grandes ficam no fundo: mais perto do meio do lago
    const maxR = sp >= 5 ? 26 : sp >= 3 ? 40 : 50;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * maxR;
    return Object.assign(f, { x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: Math.random() * TAU, sp, kg: r2(S.a + (S.b - S.a) * Math.pow(Math.random(), 1.6)), v: 0.5 + Math.random() * 0.9, turn: 0, turnT: 0, mode: 0, tgt: -1, t: 0, ph: Math.random() * 9, maxR });
  }

  emit(k, o) { this.fx.push({ id: ++this.fxId, k, ...o }); if (this.fx.length > 8) this.fx.shift(); }

  initFor(id) {
    const p = this.by.get(id);
    return { me: this.ps.indexOf(p), slot: p.slot, mins: this.cfg.mins, info: this.info() };
  }
  info() { return this.ps.map(p => [p.name, p.slot, p.bot ? 1 : 0, p.look]); }

  removePlayer(id) {
    const p = this.by.get(id);
    if (!p) return;
    p.gone = true;
    this.drop(p, false);
    p.st = 0;
    if (!this.done && this.ps.every(x => x.bot || x.gone)) this.finish();
  }

  // solta o peixe que estava com este jogador
  drop(p, scared) {
    const f = p.fish || this.fish.find(x => x.tgt === this.ps.indexOf(p) && x.mode === 1);
    if (f) { f.mode = scared ? 3 : 0; f.t = 2.5; f.tgt = -1; f.fx = p.bx; f.fz = p.bz; }
    p.fish = null;
  }

  input(id, a) {
    const p = this.by.get(id);
    if (!p) return;
    const [yaw, prog, ten, ch] = a;
    if (![yaw, prog, ten, ch].every(Number.isFinite)) return;
    p.yaw = yaw;
    if (p.st === 3) p.prog = clamp(prog, 0, 1);
    p.ten = clamp(ten, 0, 1.1);
    p.ch = clamp(ch, 0, 1);
  }

  action(id, a) {
    const p = this.by.get(id);
    if (!p || this.st !== 1 || p.gone) return;
    const i = this.ps.indexOf(p);
    switch (a[0]) {
      case 'cast': {
        if (p.st !== 0) return;
        const x = +a[1], z = +a[2];
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        const d = Math.hypot(x - p.px, z - p.pz);
        if (d < CAST_MIN - 1.5 || d > CAST_MAX + 1.5 || Math.hypot(x, z) > LAKE_R - 1) return;
        p.st = 1; p.bx = x; p.bz = z; p.wait = 1.4 + Math.random() * 3.2; p.prog = 0;
        this.emit('cast', { p: i });
        break;
      }
      case 'reel':
        if (p.st === 1 || p.st === 2) { this.drop(p, p.st === 2); p.st = 0; }
        break;
      case 'hook':
        if (p.st === 2) this.hook(p, i);
        else if (p.st === 1) { this.drop(p, true); p.wait += 2; }
        break;
      case 'caught':
        if (p.st === 3 && p.fish && p.t >= minFight(SPECIES[p.fish.sp].f)) this.land(p, i);
        break;
      case 'lost':
        if (p.st === 3) { this.emit('lost', { p: i }); this.drop(p, true); p.st = 0; }
        break;
    }
  }

  hook(p, i) {
    const f = this.fish.find(x => x.tgt === i && x.mode === 1);
    p.botHook = 0;
    if (!f) { p.st = 1; return; }
    f.mode = 2;
    p.fish = f; p.st = 3; p.t = 0; p.prog = 0;
    this.emit('hook', { p: i });
  }

  land(p, i) {
    const f = p.fish;
    p.kg = r2(p.kg + f.kg); p.n++;
    if (f.kg > p.big) { p.big = f.kg; p.bigSp = f.sp; }
    p.last = [f.sp, f.kg]; p.lastId++;
    this.emit('catch', { p: i, sp: f.sp, kg: f.kg });
    p.fish = null; p.st = 4; p.t = 2.4;
    this.newFish(f);
  }

  bot(p, i, dt) {
    p.bt = (p.bt || 0) - dt;
    if (p.st === 0 && p.bt <= 0) {
      // lança perto de algum peixe, sem muita pontaria
      const near = this.fish.filter(f => f.mode === 0 && Math.hypot(f.x - p.px, f.z - p.pz) < CAST_MAX);
      // de vez em quando vai atrás da maior sombra que alcança, em vez de qualquer uma
      const big = near.length && Math.random() < 0.55 ? near.reduce((a, x) => (x.sp > a.sp ? x : a)) : null;
      const f = big || near[Math.floor(Math.random() * near.length)];
      const d0 = CAST_MIN + Math.random() * (CAST_MAX - CAST_MIN), P = pierOf(p.slot), a0 = P.yaw + (Math.random() - 0.5) * 1.6;
      let x = f ? f.x + (Math.random() - 0.5) * 10 : p.px + Math.sin(a0) * d0, z = f ? f.z + (Math.random() - 0.5) * 10 : p.pz + Math.cos(a0) * d0;
      const d = Math.hypot(x - p.px, z - p.pz);
      if (d < CAST_MIN || d > CAST_MAX || Math.hypot(x, z) > LAKE_R - 3) { x = p.px + Math.sin(P.yaw) * 16; z = p.pz + Math.cos(P.yaw) * 16; }
      p.yaw = Math.atan2(x - p.px, z - p.pz);
      p.st = 1; p.bx = x; p.bz = z; p.wait = 2 + Math.random() * 4; p.prog = 0;
    } else if (p.st === 2 && !p.botHook) {
      // nem sempre o bot fisga a tempo
      p.botHook = Math.random() < 0.72 ? 0.25 + Math.random() * 0.5 : 99;
    } else if (p.st === 2) {
      p.botHook -= dt;
      if (p.botHook <= 0) {
        this.hook(p, i);
        if (p.fish) { const S = SPECIES[p.fish.sp]; p.botDur = minFight(S.f) * (1.4 + Math.random()); p.botFail = Math.random() < S.f * 0.42; }
      }
    } else if (p.st === 3 && p.fish) {
      p.prog = clamp(p.t / p.botDur, 0, 1);
      p.ten = 0.45 + Math.sin(p.t * 2.1) * 0.25;
      if (p.botFail && p.prog > 0.55) { this.emit('lost', { p: i }); this.drop(p, true); p.st = 0; p.bt = 1.5 + Math.random() * 2; } else if (p.prog >= 1) { this.land(p, i); p.bt = 3 + Math.random() * 3; }
    }
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt;
    this.tl -= dt;
    this.ps.forEach((p, i) => {
      if (p.gone) return;
      if (p.bot) this.bot(p, i, dt);
      if (p.st === 1) {
        p.wait -= dt;
        if (p.wait <= 0 && !this.fish.some(f => f.tgt === i && f.mode === 1)) {
          // o peixe livre mais perto da boia vem ver a isca
          let best = null, bd = 22;
          for (const f of this.fish) { if (f.mode !== 0) continue; const d = Math.hypot(f.x - p.bx, f.z - p.bz); if (d < bd) { bd = d; best = f; } }
          if (best) { best.mode = 1; best.tgt = i; } else p.wait = 1.5;
        }
      } else if (p.st === 2) {
        p.t -= dt;
        if (p.t <= 0) { this.emit('gone', { p: i }); this.drop(p, true); p.st = 1; p.wait = 2 + Math.random() * 2.5; p.botHook = 0; }
      } else if (p.st === 3) {
        p.t += dt;
        if (p.t > 100) { this.drop(p, true); p.st = 0; }
      } else if (p.st === 4) {
        p.t -= dt;
        if (p.t <= 0) p.st = 0;
      }
    });
    for (const f of this.fish) this.swim(f, dt);
    if (this.tl <= 0) this.finish();
  }

  swim(f, dt) {
    if (f.mode === 2) {
      // fisgado: zigue-zague na ponta da linha, vindo para o píer conforme a linha é recolhida
      const p = this.ps[f.tgt];
      if (!p || p.fish !== f) { f.mode = 0; f.tgt = -1; return; }
      const k = p.prog * 0.86, cx = p.bx + (p.px - p.bx) * k, cz = p.bz + (p.pz - p.bz) * k;
      const dx = p.px - p.bx, dz = p.pz - p.bz, l = Math.hypot(dx, dz) || 1;
      const side = Math.sin(this.t * 2.6 + f.ph) * 2.4 * (1 - p.prog * 0.6);
      const nx = cx - dz / l * side, nz = cz + dx / l * side;
      f.yaw = Math.atan2(nx - f.x, nz - f.z);
      f.x = nx; f.z = nz;
      return;
    }
    let v = f.v;
    if (f.mode === 1) {
      const p = this.ps[f.tgt];
      if (!p || (p.st !== 1 && p.st !== 2) || p.gone) { f.mode = 0; f.tgt = -1; return; }
      if (p.st === 2) return;   // está mordendo a isca
      const dx = p.bx - f.x, dz = p.bz - f.z, d = Math.hypot(dx, dz);
      f.yaw += clamp(angDiff(Math.atan2(dx, dz), f.yaw), -1, 1) * 3 * dt;
      v = 1.7;
      if (d < 0.7) {
        // mordeu: o pescador tem um instante para fisgar (peixe forte dá menos tempo)
        p.st = 2;
        p.t = Math.max(0.55, this.L.bite * (1.2 - SPECIES[f.sp].f * 0.5));
        this.emit('bite', { p: f.tgt });
        v = 0;
      }
    } else if (f.mode === 3) {
      f.t -= dt;
      f.yaw += clamp(angDiff(Math.atan2(f.x - (f.fx || 0), f.z - (f.fz || 0)), f.yaw), -1, 1) * 5 * dt;
      v = 4.5;
      if (f.t <= 0) f.mode = 0;
    } else {
      f.turnT -= dt;
      if (f.turnT <= 0) { f.turn = (Math.random() - 0.5) * 1.3; f.turnT = 1 + Math.random() * 3; }
      f.yaw += f.turn * dt;
    }
    const r = Math.hypot(f.x, f.z);
    if (r > f.maxR) f.yaw += clamp(angDiff(Math.atan2(-f.x, -f.z), f.yaw), -1, 1) * 2.4 * dt;
    f.x += Math.sin(f.yaw) * v * dt;
    f.z += Math.cos(f.yaw) * v * dt;
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.st = 2;
    this.endT = 12;
    for (const p of this.ps) { this.drop(p, false); if (p.st !== 4) p.st = 0; }
    this.result = [...this.ps].filter(p => !p.gone || p.n).sort((a, b) => b.kg - a.kg || b.big - a.big).map(p => ({ id: p.id, name: p.name, bot: p.bot, kg: p.kg, n: p.n, big: p.big, bigSp: p.bigSp }));
  }

  resultFor(id) {
    const i = this.result.findIndex(x => x.id === id);
    const me = this.result[i] || { kg: 0, n: 0 };
    return { pos: i + 1, win: i === 0 && me.n > 0, kg: me.kg, n: me.n, rows: this.result.map(x => ({ name: x.name, bot: x.bot, kg: x.kg, n: x.n, big: x.big, bigName: x.bigSp >= 0 ? SPECIES[x.bigSp].name : '', me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.maremansa ||= { games: 0, wins: 0, fish: 0, big: 0, bigName: '' });
    const i = this.result.findIndex(x => x.id === id), me = this.result[i];
    if (!me) return;
    st.games++; st.fish += me.n;
    if (i === 0 && me.n > 0) st.wins++;
    if (me.big > st.big) { st.big = me.big; st.bigName = SPECIES[me.bigSp].name; }
  }

  mine(id) {
    const p = this.by.get(id);
    if (!p) return null;
    return { st: p.st, bt: p.st === 2 ? r2(p.t) : 0, fi: p.st === 3 && p.fish ? [p.fish.sp, p.fish.kg, SPECIES[p.fish.sp].f] : null, last: p.last, lid: p.lastId };
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'mm', st: this.st, ct: r1(this.ct), tl: r1(this.tl),
      f: this.fish.map(f => [r1(f.x), r1(f.z), r2(f.yaw), f.sp, f.mode]),
      p: this.ps.map(p => [p.st, r1(p.bx), r1(p.bz), r2(p.yaw), r2(p.prog), p.kg, p.n, p.gone ? 1 : 0, p.st === 3 && p.fish ? p.fish.sp : p.st === 4 && p.last ? p.last[0] : -1, r2(p.ten), r2(p.ch)]),
      fx: this.fx,
    };
    if (this.n % 10 === 1) s.i = this.info();
    return s;
  }
}
