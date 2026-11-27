// Neve Solta: snowboard montanha abaixo. A pista (relevo, portões, rampas, árvores) sai da montanha escolhida,
// igual para todos. Cada jogador desce simulado no próprio navegador; o servidor confere portões e chegada e desce os bots.
import { clamp, r2, r1, TAU, seeded, botName, botLook } from './salakit.js';

export const W = 20, EDGE = 27, GATE_W = 3.4, PEN = 3, RAMP_L = 7, RAMP_H = 1.7, SPIN = 9, AIR_G = 14;
export const MOUNTS = {
  pico: { name: 'Pico Branco', sub: 'Dia limpo, pista larga e rápida', seed: 3, L: 820, trees: 170, rocks: 26, ramps: 6, amp: 4, sky: 'dia' },
  pinheiros: { name: 'Vale dos Pinheiros', sub: 'Fim de tarde, mata fechada dos dois lados', seed: 8, L: 880, trees: 340, rocks: 14, ramps: 5, amp: 2.6, sky: 'tarde' },
  noturna: { name: 'Descida Noturna', sub: 'De noite, só com os postes e a lanterna', seed: 13, L: 760, trees: 210, rocks: 22, ramps: 7, amp: 3.4, sky: 'noite' },
};
// os bots descem com a mesma física do jogador. cap: velocidade que eles aceitam; noise: tremida no traçado;
// trick: 0 não gira, 1 faz 360, 2 faz 720 quando o salto deixa; look: quantos metros olham à frente; crash: chance de cair num portão
export const NEVE_LEVELS = {
  facil: { name: 'Fácil', cap: 21, noise: 0.35, trick: 0, look: 10, crash: 0.03 },
  normal: { name: 'Normal', cap: 27, noise: 0.14, trick: 1, look: 12, crash: 0.012 },
  dificil: { name: 'Difícil', cap: 40, noise: 0.03, trick: 2, look: 14, crash: 0.004 },
};

const cache = {};
export function courseOf(mt) {
  if (cache[mt]) return cache[mt];
  const D = MOUNTS[mt] || MOUNTS.pico, r = seeded(D.seed * 977);
  const ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  const C = { id: mt, L: D.L, amp: D.amp, ph, gates: [], ramps: [], trees: [], rocks: [] };
  const G = C.gates;
  const every = Math.max(2, Math.floor((D.L - 90) / 34 / (D.ramps + 1)));
  for (let z = 50, i = 0, n = 0; z < D.L - 40; i++) {
    const prev = G[G.length - 1];
    if (prev && n < D.ramps && i % every === 0 && prev.z + 110 < D.L - 40) {
      // salto: a rampa fica num vão mais longo, alinhada com o portão de antes e o de depois, para pousar antes do próximo
      C.ramps.push({ x: prev.x, z: prev.z + 18 });
      G.push({ x: clamp(prev.x + (r() - 0.5) * 4, -14, 14), z: prev.z + 66, c: G.length % 2 });
      z = prev.z + 66 + 30 + r() * 8; n++;
      continue;
    }
    G.push({ x: clamp(Math.sin(z * 0.012 + ph[0]) * 10 + Math.sin(z * 0.037 + ph[1]) * 4, -14, 14), z, c: G.length % 2 });
    z += 29 + r() * 9;
  }
  C.line = z => {
    if (z <= G[0].z) return G[0].x * Math.max(0, z) / G[0].z;
    for (let i = 1; i < G.length; i++) if (z <= G[i].z) { const k = (z - G[i - 1].z) / (G[i].z - G[i - 1].z); return G[i - 1].x + (G[i].x - G[i - 1].x) * (k * k * (3 - 2 * k)); }
    const a = G[G.length - 1];
    return a.x * Math.max(0, 1 - (z - a.z) / 40);
  };
  const clear = (x, z, pad) => Math.abs(x - C.line(z)) > 6 + pad && G.every(g => Math.abs(g.z - z) > 4 || Math.abs(g.x - x) > GATE_W + 3) && C.ramps.every(p => Math.abs(p.z + RAMP_L / 2 - z) > 9 || Math.abs(p.x - x) > 6);
  for (let i = 0, n = 0; i < D.trees * 6 && n < D.trees; i++) {
    const out = r() < 0.55, x = out ? (r() < 0.5 ? -1 : 1) * (EDGE + 1 + r() * 26) : (r() - 0.5) * 2 * (W + 3), z = -20 + r() * (D.L + 70);
    if (!out && (z < 25 || !clear(x, z, 1))) continue;
    C.trees.push({ x, z, r: 0.55, h: 4 + r() * 5, s: 0.8 + r() * 0.6, out });
    n++;
  }
  for (let i = 0, n = 0; i < D.rocks * 8 && n < D.rocks; i++) {
    const x = (r() - 0.5) * 2 * W, z = 40 + r() * (D.L - 60), rad = 0.8 + r() * 0.9;
    if (!clear(x, z, rad)) continue;
    C.rocks.push({ x, z, r: rad });
    n++;
  }
  C.solid = [...C.trees.filter(t => !t.out), ...C.rocks].sort((a, b) => a.z - b.z);
  return (cache[mt] = C);
}

// altura do chão: desce sempre, com ondulações, e sobe nas laterais
export function heightAt(C, x, z) {
  const a = C.amp, p = C.ph, ax = Math.abs(x);
  return -z * 0.3 + Math.sin(z * 0.021 + p[2]) * a + Math.sin(z * 0.057 + p[3]) * a * 0.35 + Math.sin(x * 0.2 + z * 0.03) * 0.35
    + (x / W) * (x / W) * 1.6 + Math.max(0, ax - W) * Math.max(0, ax - W) * 0.16;
}
// rampa: altura extra em cima dela (0 fora)
export function rampAt(C, x, z) {
  for (const p of C.ramps) if (z >= p.z && z <= p.z + RAMP_L && Math.abs(x - p.x) <= 3) return (z - p.z) / RAMP_L * RAMP_H;
  return 0;
}

export function newRider(i = 0) {
  return { x: ((i % 3) - 1) * 4, y: 0, z: 3 + Math.floor(i / 3) * 3, yaw: 0, sp: 0, vy: 0, air: false, spin: 0, tumble: 0, lean: 0, next: 0, gates: 0, missed: 0, fin: false };
}

// um passo da prancha: inp = { steer (-1..1, positivo vira para +x), tuck, brake }
export function stepRider(C, p, inp, dt) {
  const ev = {};
  const h0 = heightAt(C, p.x, p.z);
  if (p.tumble > 0) { p.tumble -= dt; p.sp *= Math.pow(0.25, dt); }
  const free = p.tumble <= 0;
  if (!p.air) {
    const dx = heightAt(C, p.x + 0.5, p.z) - heightAt(C, p.x - 0.5, p.z), dz = heightAt(C, p.x, p.z + 0.5) - heightAt(C, p.x, p.z - 0.5);
    const down = -(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz);
    let acc = 9.8 * down * 1.05 - 0.55 - (inp.tuck ? 0.0027 : 0.0045) * p.sp * p.sp;
    if (free && inp.brake) acc -= 7;
    p.sp = Math.max(0, p.sp + acc * dt);
    if (free) {
      const rate = Math.max(0.85, 1.55 - p.sp * 0.022);
      p.yaw = clamp(p.yaw + inp.steer * rate * dt, -1.15, 1.15);
      // sem virar, a prancha volta aos poucos a apontar morro abaixo
      if (!inp.steer) p.yaw -= clamp(p.yaw, -0.55 * dt, 0.55 * dt);
      p.sp *= 1 - Math.abs(inp.steer) * 0.1 * dt;
      p.lean += (inp.steer - p.lean) * Math.min(1, dt * 8);
      if (Math.abs(inp.steer) > 0.5 || inp.brake) ev.spray = 1;
    }
  } else if (free) {
    // no ar, A e D giram o corpo
    p.spin += inp.steer * SPIN * dt;
  }
  p.sp = Math.min(p.sp, 36);
  const pz = p.z;
  p.x += Math.sin(p.yaw) * p.sp * dt;
  p.z += Math.cos(p.yaw) * p.sp * dt;
  if (Math.abs(p.x) > EDGE) { p.x = Math.sign(p.x) * EDGE; p.yaw *= -0.4; p.sp *= 0.55; ev.bump = 1; }
  const ground = heightAt(C, p.x, p.z), ramp = rampAt(C, p.x, p.z);
  if (p.air) {
    // o salto é medido em relação à encosta: dura o mesmo em qualquer velocidade e pousa antes do próximo portão
    p.vy -= AIR_G * dt;
    p.h += p.vy * dt;
    p.y = p.y0 - (p.z - p.z0) * 0.3 + p.h;
    if (p.y <= ground) {
      p.air = false; p.y = ground; ev.land = 1;
      const n = Math.round(p.spin / TAU), off = Math.abs(p.spin - n * TAU);
      if (off > 0.75) { p.tumble = 1.2; p.sp *= 0.35; ev.crash = 1; } else if (n) { p.sp = Math.min(36, p.sp + 3.2 * Math.abs(n)); ev.trick = Math.abs(n) * 360; }
      p.spin = 0;
    }
  } else {
    const was = rampAt(C, p.x, pz) > 0 || (pz < p.z && C.ramps.some(q => pz <= q.z + RAMP_L && p.z > q.z + RAMP_L && Math.abs(p.x - q.x) <= 3));
    if (was && ramp === 0 && C.ramps.some(q => pz <= q.z + RAMP_L && p.z > q.z + RAMP_L - 0.01 && Math.abs(p.x - q.x) <= 3.2)) {
      p.air = true; p.vy = 5.5 + p.sp * 0.1; p.h = RAMP_H; p.y0 = ground; p.z0 = p.z; p.y = ground + RAMP_H; p.spin = 0; ev.jump = 1;
    } else p.y = ground + ramp;
  }
  // árvores e pedras
  if (p.y - ground < 1.6) for (const o of C.solid) {
    if (o.z < p.z - 3) continue;
    if (o.z > p.z + 3) break;
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + 0.45;
    if (d >= min) continue;
    if (d > 0.01) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
    if (p.sp > 4) { p.tumble = 1.1; ev.crash = 1; }
    p.sp = Math.min(p.sp, 3);
  }
  // portões: passou entre as bandeiras ou não
  const g = C.gates[p.next];
  if (g && pz < g.z && p.z >= g.z) {
    if (Math.abs(p.x - g.x) <= GATE_W) { p.gates++; ev.gate = p.next; } else { p.missed++; ev.miss = p.next; }
    p.next++;
  }
  if (!p.fin && p.z >= C.L) { p.fin = true; ev.fin = 1; }
  void h0;
  return ev;
}

export class NeveWorld {
  static MAX = 6;
  static cleanCfg(c = {}) {
    return { mt: MOUNTS[c.mt] ? c.mt : 'pico', bots: clamp(Math.round(+c.bots) || 0, 0, 5), level: NEVE_LEVELS[c.level] ? c.level : 'normal' };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.C = courseOf(cfg.mt);
    this.Lv = NEVE_LEVELS[cfg.level];
    this.st = 0; this.ct = 4; this.t = 0; this.done = false; this.endT = 0; this.firstFin = 0; this.n = 0;
    const humans = members.map(m => ({ id: m.id, name: m.name, look: m.look, bot: false }));
    const nb = Math.max(0, Math.min(cfg.bots, NeveWorld.MAX - humans.length));
    const bots = Array.from({ length: nb }, (_, i) => ({ id: 'bot' + i, name: botName(i + 2), look: botLook(i + 5), bot: true }));
    this.rs = [...humans, ...bots].map((e, i) => { const r = { ...e, ...newRider(i), passed: new Set(), finT: 0, pen: 0, pos: i + 1, off: (Math.random() - 0.5) * 2.4, ph: Math.random() * 9, fl: 0 }; r.y = heightAt(this.C, r.x, r.z); return r; });
    this.by = new Map(this.rs.map(r => [r.id, r]));
  }

  info() { return this.rs.map(r => [r.name, r.bot ? 1 : 0, r.look]); }
  initFor(id) {
    const r = this.by.get(id);
    return { me: this.rs.indexOf(r), mt: this.cfg.mt, x: r.x, z: r.z, info: this.info() };
  }

  removePlayer(id) {
    const r = this.by.get(id);
    if (r) r.gone = true;
    if (!this.done && this.rs.every(x => x.bot || x.gone)) this.finish();
  }

  input(id, a) {
    const r = this.by.get(id);
    if (!r || r.finT || this.st !== 1) return;
    const [x, y, z, yaw, fl, sp, spin] = a;
    if (![x, y, z, yaw, sp].every(Number.isFinite)) return;
    r.x = clamp(x, -EDGE - 1, EDGE + 1); r.y = y; r.z = z; r.yaw = yaw; r.fl = fl & 3; r.sp = sp; r.spin = +spin || 0;
  }

  action(id, a) {
    const r = this.by.get(id);
    if (!r || this.st !== 1 || r.finT) return;
    if (a[0] === 'gate') {
      const g = this.C.gates[+a[1]];
      if (g && Math.abs(r.z - g.z) < 14) r.passed.add(+a[1]);
    } else if (a[0] === 'fin') {
      if (r.z >= this.C.L - 8 && this.t > this.C.L / 40) this.arrive(r, (this.C.gates.length - r.passed.size) * PEN);
    }
  }

  arrive(r, pen) {
    r.pen = pen;
    r.finT = this.t + pen;
    if (!this.firstFin) this.firstFin = this.t;
  }

  // bot: mesma física do jogador; mira dentro do próximo portão, freia se ele estiver muito de lado e gira nas rampas
  bot(b, dt) {
    const C = this.C, L = this.Lv;
    if (b.finT) { b.sp *= Math.pow(0.4, dt); b.z += b.sp * dt; b.y = heightAt(C, b.x, b.z); b.fl = 0; return; }
    for (let k = 0; k < 3; k++) {
      const h = dt / 3, g = C.gates[b.next];
      let tx, tz, steer = 0, tuck = true, brake = false;
      // portão perto demais e muito de lado: desiste dele e segue a descida (melhor 3 s de multa do que parar)
      const reach = g && Math.abs(Math.atan2(g.x - b.x, Math.max(0.1, g.z - b.z))) < 1.05;
      if (g && reach && g.z - b.z < L.look * 2.6) { tx = g.x + clamp(b.off, -1.4, 1.4); tz = g.z; } else { tz = b.z + L.look; tx = C.line(tz) + b.off; }
      if (b.air) {
        // manobra: gira até completar a volta e para antes de pousar
        steer = Math.abs(b.spin) < (b.tg || 0) * TAU - 0.15 ? 1 : 0;
      } else {
        const want = Math.atan2(tx - b.x, Math.max(3, tz - b.z));
        steer = clamp((want - b.yaw) * 3 + Math.sin(this.t * 1.7 + b.ph) * L.noise, -1, 1);
        // dá tempo de virar até o portão nesta velocidade? Se não, alivia ou freia
        for (const gg of [g, C.gates[b.next + 1]]) {
          if (!gg) continue;
          const dz = gg.z - b.z;
          if (dz <= 2 || dz > 60) continue;
          const turn = Math.abs(Math.atan2(gg.x - b.x, dz) - b.yaw), rate = Math.max(0.85, 1.55 - b.sp * 0.022), can = rate * dz / Math.max(1, b.sp);
          if (turn > can * 0.55) tuck = false;
          if (turn > can * 0.8 && b.sp > 12) brake = true;
        }
        if (b.sp > L.cap) { tuck = false; brake = b.sp > L.cap + 3; }
        // parado (bateu ou virou demais): aponta morro abaixo e sai de novo
        b.stuck = b.sp < 2.5 ? (b.stuck || 0) + h : 0;
        if (b.stuck > 1) { steer = clamp(-b.yaw * 3, -1, 1); brake = false; tuck = true; }
      }
      const ev = stepRider(C, b, { steer, tuck, brake }, h);
      // quantas voltas cabem neste salto (com folga para pousar reto)
      if (ev.jump) b.tg = Math.min(L.trick, Math.floor((2 * b.vy / AIR_G - 0.12) * SPIN / TAU));
      if (ev.gate !== undefined) { b.passed.add(ev.gate); if (Math.random() < L.crash) { b.tumble = 1.1; b.sp *= 0.4; } }
      if (ev.fin) { this.arrive(b, (C.gates.length - b.passed.size) * PEN); break; }
    }
    b.fl = (b.air ? 1 : 0) | (b.tumble > 0 ? 2 : 0);
  }

  order() { return [...this.rs].sort((a, b) => (a.finT || 1e9) - (b.finT || 1e9) || b.z - a.z); }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt;
    for (const r of this.rs) if (r.bot) this.bot(r, dt);
    this.order().forEach((r, i) => { r.pos = i + 1; });
    const humans = this.rs.filter(r => !r.bot && !r.gone);
    // quem chegou espera os bots (até 30 s) para o resultado sair certo
    // todos os jogadores chegaram: acabou, quem não chegou fica pela distância
    if (humans.length && humans.every(r => r.finT)) this.finish();
    else if (this.firstFin && this.t - this.firstFin > 60) this.finish();
    else if (this.t > 240) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true; this.st = 2; this.endT = 12;
    this.result = this.order().filter(r => !r.gone || r.finT).map(r => ({ id: r.id, name: r.name, bot: r.bot, t: r.finT ? r2(r.finT) : 0, pen: r.pen, gates: r.passed.size }));
  }

  resultFor(id) {
    const i = this.result.findIndex(x => x.id === id), me = this.result[i] || {};
    return { pos: i + 1, win: i === 0 && !!me.t, t: me.t || 0, pen: me.pen || 0, mt: this.cfg.mt, total: this.C.gates.length, record: !!me.record, rows: this.result.map(x => ({ name: x.name, bot: x.bot, t: x.t, pen: x.pen, gates: x.gates, me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.nevesolta ||= { runs: 0, wins: 0, best: {} });
    const i = this.result.findIndex(x => x.id === id), me = this.result[i];
    if (!me) return;
    st.runs++;
    if (i === 0 && me.t) st.wins++;
    if (me.t && (!st.best[this.cfg.mt] || me.t < st.best[this.cfg.mt])) { st.best[this.cfg.mt] = me.t; me.record = true; }
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'ns', mt: this.cfg.mt, st: this.st, ct: r1(this.ct), t: r2(this.t),
      p: this.rs.map(r => [r2(r.x), r2(r.y), r2(r.z), r2(r.yaw), (r.fl & 3) | (r.finT ? 4 : 0) | (r.gone ? 8 : 0), r1(r.sp), r.passed.size, r.pen, r.finT ? r2(r.finT) : 0, r.pos, r2(r.spin || 0)]),
    };
    if (this.n % 10 === 1) s.i = this.info();
    return s;
  }
}
