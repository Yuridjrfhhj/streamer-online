// Tropeço: corrida de obstáculos nas nuvens. O percurso sai de uma semente (igual para todo mundo) e os obstáculos
// se mexem só em função do tempo da partida, então cada jogador simula o próprio boneco e todos veem a mesma coisa.
import { clamp, r2, TAU, seeded, botName, botLook } from './salakit.js';

export const RUN = 6.4, JUMP = 8.6, GRAV = 25;
export const SEG = 30, REST = 6;
export const KIND_NAME = { bars: 'Varredoras', isles: 'Ilhas', hammers: 'Marretas', tiles: 'Piso falso', belts: 'Esteiras', balls: 'Avalanche', discs: 'Discos' };
// sp: velocidade (o jogador corre a 6,4); risk: chance de errar; smart: chance de esperar a hora certa no obstáculo; hop: pausa antes de pular
export const TROPECO_LEVELS = {
  facil: { name: 'Fácil', sp: 5.0, risk: 1.1, smart: 0.35, hop: 0.35 },
  normal: { name: 'Normal', sp: 5.7, risk: 0.5, smart: 0.8, hop: 0.18 },
  dificil: { name: 'Difícil', sp: 6.1, risk: 0.2, smart: 1, hop: 0.07 },
};
const KINDS = Object.keys(KIND_NAME);

const cache = new Map();
export function courseOf(seed) {
  if (cache.has(seed)) return cache.get(seed);
  const r = seeded(seed * 7919 + 13);
  const C = { seed, plats: [], movers: [], discs: [], bars: [], hammers: [], tiles: [], belts: [], balls: [], cps: [], segs: [], nodes: [] };
  const order = [...KINDS].sort(() => r() - 0.5).slice(0, 6);
  C.plats.push({ x: 0, z: -1, w: 16, d: 14, c: 0 });
  C.cps.push({ x: 0, z: -1 });
  C.nodes.push({ x: 0, z: 2, s: -1 });
  order.forEach((kind, i) => {
    const z0 = 6 + i * (SEG + REST);
    const seg = { kind, z0, i };
    C.segs.push(seg);
    const node = (x, z, o = {}) => C.nodes.push({ x, z, s: i, ...o });
    if (kind === 'bars') {
      C.plats.push({ x: 0, z: z0 + SEG / 2, w: 14, d: SEG, c: 1 });
      [6, 15, 24].forEach((dz, k) => C.bars.push({ x: 0, z: z0 + dz, len: 6.4, w: (k % 2 ? -1 : 1) * (1.3 + r() * 0.6), ph: r() * TAU }));
      [1.5, 10.5, 19.5, 28.5].forEach((dz, k) => node((r() - 0.5) * 8, z0 + dz, k ? { risk: 0.13, jump: 1 } : { risk: 0.13 }));
    } else if (kind === 'isles') {
      for (let k = 0; k < 6; k++) {
        const x = (k % 2 ? 1 : -1) * (1.2 + r() * 2.4), z = z0 + 3 + k * 4.9;
        if (k % 2) { C.movers.push({ x, z, w: 3.4, d: 3.4, ax: 2.2, sp: 1 + r() * 0.6, ph: r() * TAU }); node(x, z, { mv: C.movers.length - 1, hop: 1, risk: 0.1 }); } else { C.plats.push({ x, z, w: 3.4, d: 3.4, c: 2 }); node(x, z, { hop: 1, risk: 0.07 }); }
      }
    } else if (kind === 'hammers') {
      C.plats.push({ x: 0, z: z0 + SEG / 2, w: 3.6, d: SEG, c: 3 });
      [5.5, 12, 18.5, 25].forEach(dz => C.hammers.push({ z: z0 + dz, y0: 8, L: 6.9, amp: 1.05, sp: 1.6 + r() * 0.5, ph: r() * TAU }));
      [2, 8.7, 15.2, 21.7, 28.5].forEach((dz, k) => node(0, z0 + dz, { risk: k ? 0.12 : 0, fall: 1 }));
    } else if (kind === 'tiles') {
      const S = 2.6, rows = 11;
      // uma beirada firme antes e depois da grade
      C.plats.push({ x: 0, z: z0 + 0.35, w: 13, d: 0.7, c: 0 }, { x: 0, z: z0 + SEG - 0.35, w: 13, d: 0.7, c: 0 });
      let c = Math.floor(r() * 5);
      for (let row = 0; row < rows; row++) {
        const prev = c;
        if (row) c = clamp(c + Math.floor(r() * 3) - 1, 0, 4);
        for (let col = 0; col < 5; col++) {
          const safe = col === c || (row && col === prev);
          const t = { x: (col - 2) * S, z: z0 + 0.7 + S / 2 + row * S, s: S, fake: !safe && r() < 0.62, id: i * 100 + row * 5 + col };
          C.tiles.push(t);
          if (col === c) node(t.x, t.z, { risk: 0.09, fall: 1 });
        }
      }
    } else if (kind === 'belts') {
      C.plats.push({ x: 0, z: z0 + SEG / 2, w: 11, d: SEG, c: 4 });
      node(0, z0 + 1, {});
      [4.25, 11.25, 18.25, 25.25].forEach((dz, k) => {
        const vx = (k % 2 ? -1 : 1) * (4.4 + r() * 1.2);
        C.belts.push({ x: 0, z: z0 + dz, w: 11, d: 5.5, vx });
        node(-Math.sign(vx) * 2, z0 + dz, { risk: 0.07, fall: 1 });
      });
    } else if (kind === 'balls') {
      C.plats.push({ x: 0, z: z0 + SEG / 2, w: 12, d: SEG, c: 5 });
      [-4.5, -1.5, 1.5, 4.5].forEach(x => { const v = 6.5 + r() * 3, off = r() * SEG; C.balls.push({ x, z0, v, off, r: 1.15 }, { x, z0, v, off: off + SEG / 2, r: 1.15 }); });
      [1, 7, 13, 19, 25, 29].forEach((dz, k) => node([-3, 0, 3][k % 3], z0 + dz, { risk: 0.1, back: 1 }));
    } else {
      for (let k = 0; k < 4; k++) {
        const x = (k % 2 ? 1 : -1) * 1.5, z = z0 + 3.9 + k * 7.4;
        C.discs.push({ x, z, r: 3.5, w: (k % 2 ? -1 : 1) * (1.2 + r() * 0.8) });
        node(x, z, { hop: 1, risk: 0.08, fall: 1 });
      }
    }
    // descanso depois do trecho: é o ponto de controle (o último é a chegada, mais comprido)
    const last = i === 5;
    C.plats.push({ x: 0, z: z0 + SEG + (last ? 7 : REST / 2), w: 14, d: last ? 14 : REST, c: 0, rest: 1 });
    if (!last) { C.cps.push({ x: 0, z: z0 + SEG + REST / 2 }); node((r() - 0.5) * 6, z0 + SEG + REST / 2, { cp: i + 1 }); }
  });
  C.finishZ = 6 + 5 * (SEG + REST) + SEG + 3.5;
  C.endZ = C.finishZ + 9;
  C.nodes.push({ x: 0, z: C.finishZ + 1.5, s: 6, fin: 1 }, { x: 0, z: C.finishZ + 6, s: 6 });
  cache.set(seed, C);
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  return C;
}

export const moverX = (m, t) => m.x + m.ax * Math.sin(t * m.sp + m.ph);
export const hammerAng = (h, t) => h.amp * Math.sin(t * h.sp + h.ph);
export const ballZ = (b, t) => b.z0 + SEG - ((t * b.v + b.off) % SEG);

// tem chão em (x, z)? devolve o que está sustentando o boneco
export function floorAt(C, t, x, z, down) {
  for (const p of C.plats) if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2) return { k: 'p', o: p };
  for (const m of C.movers) if (Math.abs(z - m.z) <= m.d / 2 && Math.abs(x - moverX(m, t)) <= m.w / 2) return { k: 'm', o: m };
  for (const d of C.discs) if (Math.hypot(x - d.x, z - d.z) <= d.r) return { k: 'd', o: d };
  for (const s of C.tiles) if (Math.abs(x - s.x) <= s.s / 2 && Math.abs(z - s.z) <= s.s / 2) return down && down.has(s.id) ? null : { k: 't', o: s };
  return null;
}

export function newRunner(i = 0) {
  return { x: ((i % 5) - 2) * 2.6, y: 0, z: -4 + Math.floor(i / 5) * 2.4, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, tumble: 0, cp: 0, fin: false };
}

// um passo do boneco: inp = { mx, mz (direção desejada), jump }
export function stepRunner(C, t, p, inp, dt, down) {
  const ev = {};
  if (p.tumble > 0) p.tumble -= dt;
  const free = p.tumble <= 0;
  const k = Math.min(1, (p.ground ? 46 : 13) * dt / RUN) * (free ? 1 : 0.2);
  if (p.ground || inp.mx || inp.mz || !free) {
    p.vx += ((free ? inp.mx * RUN : 0) - p.vx) * k;
    p.vz += ((free ? inp.mz * RUN : 0) - p.vz) * k;
  }
  if (free && (inp.mx || inp.mz)) p.yaw = Math.atan2(inp.mx, inp.mz);
  if (inp.jump && p.ground && free) { p.vy = JUMP; p.ground = false; ev.jump = true; }
  p.vy -= GRAV * dt;
  const py = p.y;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  const f = p.vy <= 0 && py >= -0.03 && p.y <= 0 ? floorAt(C, t, p.x, p.z, down) : null;
  if (f) {
    if (!p.ground) ev.land = true;
    p.y = 0; p.vy = 0; p.ground = true;
    if (f.k === 'm') p.x += f.o.ax * f.o.sp * Math.cos(t * f.o.sp + f.o.ph) * dt;
    else if (f.k === 'd') {
      const a = f.o.w * dt, dx = p.x - f.o.x, dz = p.z - f.o.z, c = Math.cos(a), s = Math.sin(a);
      p.x = f.o.x + dx * c - dz * s; p.z = f.o.z + dx * s + dz * c;
    } else if (f.k === 't' && f.o.fake) ev.tile = f.o.id;
    for (const b of C.belts) if (Math.abs(p.z - b.z) <= b.d / 2 && Math.abs(p.x - b.x) <= b.w / 2) p.x += b.vx * dt;
  } else p.ground = false;

  // varredoras: uma barra baixa girando, dá para pular
  if (p.y < 0.95 && p.y > -1) for (const b of C.bars) {
    if (Math.abs(p.z - b.z) > b.len + 1 || Math.abs(p.x - b.x) > b.len + 1) continue;
    const a = b.ph + b.w * t, dx = Math.cos(a), dz = Math.sin(a), qx = p.x - b.x, qz = p.z - b.z;
    const along = qx * dx + qz * dz, perp = qz * dx - qx * dz;
    if (Math.abs(along) > b.len + 0.3 || Math.abs(perp) > 0.72) continue;
    // a barra empurra no sentido em que ela vem
    let sp = b.w * along;
    if (Math.abs(sp) < 3) sp = sp < 0 ? -3 : 3;   // perto do eixo a barra quase não anda: empurra assim mesmo
    p.vx = -dz * sp * 1.25; p.vz = dx * sp * 1.25; p.vy = 6; p.ground = false; p.tumble = 0.8;
    p.x += -dz * Math.sign(sp) * 0.5; p.z += dx * Math.sign(sp) * 0.5;
    ev.hit = true;
  }
  // marretas: pêndulos que cruzam a ponte
  for (const h of C.hammers) {
    if (Math.abs(p.z - h.z) > 1.35) continue;
    const a = hammerAng(h, t), hx = Math.sin(a) * h.L, hy = h.y0 - Math.cos(a) * h.L;
    if (Math.hypot(p.x - hx, p.y + 0.9 - hy) > 1.6) continue;
    const dir = Math.sign(Math.cos(t * h.sp + h.ph)) || 1;
    p.vx = dir * 13; p.vy = 5.5; p.ground = false; p.tumble = 1;
    ev.hit = true;
  }
  // avalanche: bolas rolando contra a corrida
  if (p.y < 2.2) for (const b of C.balls) {
    const bz = ballZ(b, t);
    if (Math.abs(p.z - bz) > 2 || Math.hypot(p.x - b.x, p.z - bz) > b.r + 0.45) continue;
    p.vz = -b.v * 1.15; p.vx = (p.x >= b.x ? 1 : -1) * 3.5; p.vy = 5.5; p.ground = false; p.tumble = 0.9;
    p.z = bz - b.r - 0.5;
    ev.hit = true;
  }
  if (p.y < -16) {
    const c = C.cps[p.cp];
    p.x = c.x + (Math.random() - 0.5) * 5; p.z = c.z + (p.cp ? 0 : -2); p.y = 1.2; p.vx = p.vy = p.vz = 0; p.tumble = 0; p.ground = false;
    ev.fell = true;
  }
  if (p.ground && p.cp + 1 < C.cps.length && p.z >= C.cps[p.cp + 1].z - 2.6) { p.cp++; ev.cp = p.cp; }
  if (p.ground && !p.fin && p.z >= C.finishZ) { p.fin = true; ev.fin = true; }
  return ev;
}

// algum obstáculo acertaria quem estivesse em (x, y, z) no instante t? Os bots usam para esperar a hora certa.
export function danger(C, t, x, y, z) {
  if (y < 0.95) for (const b of C.bars) {
    if (Math.abs(z - b.z) > b.len + 1) continue;
    const a = b.ph + b.w * t, dx = Math.cos(a), dz = Math.sin(a), qx = x - b.x, qz = z - b.z;
    if (Math.abs(qx * dx + qz * dz) <= b.len + 0.3 && Math.abs(qz * dx - qx * dz) <= 0.85) return true;
  }
  for (const h of C.hammers) {
    if (Math.abs(z - h.z) > 1.7) continue;
    const a = hammerAng(h, t), hx = Math.sin(a) * h.L, hy = h.y0 - Math.cos(a) * h.L;
    if (Math.hypot(x - hx, y + 0.9 - hy) < 1.75) return true;
  }
  if (y < 2.2) for (const b of C.balls) { const bz = ballZ(b, t); if (Math.hypot(x - b.x, z - bz) < b.r + 0.6) return true; }
  return false;
}

// onde está um ponto do caminho dos bots neste instante
function nodeAt(C, n, t) {
  if (n.mv !== undefined) return [moverX(C.movers[n.mv], t), n.z];
  return [n.x, n.z];
}

export class TropecoWorld {
  static MAX = 10;
  static cleanCfg(c = {}) {
    return { bots: clamp(Math.round(+c.bots) || 0, 0, 9), level: TROPECO_LEVELS[c.level] ? c.level : 'normal', seed: clamp(Math.round(+c.seed) || 0, 0, 999999) };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.L = TROPECO_LEVELS[cfg.level];
    this.seed = cfg.seed || 1 + Math.floor(Math.random() * 99998);
    this.C = courseOf(this.seed);
    this.st = 0; this.ct = 4; this.t = 0; this.done = false; this.endT = 0; this.firstFin = 0; this.n = 0;
    this.down = new Map();
    const humans = members.map(m => ({ id: m.id, name: m.name, look: m.look, bot: false }));
    const nb = Math.max(0, Math.min(cfg.bots, TropecoWorld.MAX - humans.length));
    const bots = Array.from({ length: nb }, (_, i) => ({ id: 'bot' + i, name: botName(i), look: botLook(i), bot: true }));
    this.rs = [...humans, ...bots].map((e, i) => ({ ...e, ...newRunner(i), fl: 0, finT: 0, pos: i + 1, ni: 0, u: -Math.random() * 0.4, wait: 0, off: (Math.random() - 0.5) * 3, sp: this.L.sp + Math.random() * 0.4, cpNode: 0, fx: 0, fz: 0 }));
    for (const b of this.rs) if (b.bot) { b.fx = b.x; b.fz = b.z; }
    this.by = new Map(this.rs.map(r => [r.id, r]));
  }

  info() { return this.rs.map(r => [r.name, r.bot ? 1 : 0, r.look]); }
  initFor(id) {
    const r = this.by.get(id);
    return { me: this.rs.indexOf(r), seed: this.seed, x: r.x, z: r.z, info: this.info() };
  }

  removePlayer(id) {
    const r = this.by.get(id);
    if (r) r.gone = true;
    if (!this.done && this.rs.every(x => x.bot || x.gone)) this.finish();
  }

  input(id, a) {
    const r = this.by.get(id);
    if (!r || r.finT || this.st !== 1) return;
    const [x, y, z, yaw, fl] = a;
    if (![x, y, z, yaw].every(Number.isFinite)) return;
    r.x = x; r.y = y; r.z = z; r.yaw = yaw; r.fl = fl & 3;
  }

  action(id, a) {
    const r = this.by.get(id);
    if (!r || this.st !== 1) return;
    if (a[0] === 'cp') {
      const k = +a[1];
      if (k === r.cp + 1 && this.C.cps[k] && Math.abs(r.z - this.C.cps[k].z) < 14) r.cp = k;
    } else if (a[0] === 'fin') {
      if (!r.finT && r.cp >= this.C.cps.length - 1 && r.z >= this.C.finishZ - 4 && this.t > 20) this.arrive(r);
    } else if (a[0] === 'tile') {
      const id2 = +a[1];
      if (this.C.tiles.some(t => t.id === id2 && t.fake)) this.down.set(id2, this.t + 3.5);
    }
  }

  arrive(r) {
    r.finT = this.t;
    if (!this.firstFin) this.firstFin = this.t;
  }

  // bots andam de ponto em ponto do caminho seguro, e de vez em quando tropeçam ou caem
  bot(b, dt) {
    const N = this.C.nodes;
    if (b.finT && b.ni >= N.length - 1) { b.fl = 0; return; }
    if (b.wait > 0) {
      b.wait -= dt;
      if (b.falling) { b.y -= 14 * dt; b.fl = 1; if (b.wait <= 0) { b.falling = false; b.ni = b.cpNode; b.u = 0; const [x, z] = nodeAt(this.C, N[b.ni], this.t); b.x = b.fx = x; b.z = b.fz = z; b.y = 0; b.wait = 0.5; } return; }
      b.fl = b.trip ? 2 : 0;
      const [x, z] = nodeAt(this.C, N[b.ni], this.t);
      if (!b.trip) { b.x = x; b.z = z; b.fx = x; b.fz = z; }
      if (b.wait <= 0) b.trip = false;
      return;
    }
    const to = N[b.ni + 1];
    if (!to) return;
    let [tx, tz] = nodeAt(this.C, to, this.t);
    // cada bot corre um pouco para um lado, para não ficarem um dentro do outro
    if (!to.hop) tx += b.off * (to.fall ? 0.45 : 1);
    const dist = Math.max(0.5, Math.hypot(tx - b.fx, tz - b.fz));
    // antes de atravessar: o bot esperto confere se uma marreta, barra ou bola vai passar ali e espera a hora
    if (b.u <= 0) {
      if (b.look !== b.ni) { b.look = b.ni; b.smart = Math.random() < this.L.smart; b.waited = 0; }
      if (b.smart && to.risk && b.waited < 4) {
        const steps = Math.max(2, Math.ceil(dist / (b.sp * 0.05)));
        let bad = false;
        for (let k = 0; k <= steps && !bad; k++) { const u = k / steps; bad = danger(this.C, this.t + k * 0.05 + 0.05, b.fx + (tx - b.fx) * u, to.hop || to.jump ? Math.sin(u * Math.PI) * 1.4 : 0, b.fz + (tz - b.fz) * u); }
        if (bad) { b.waited += dt; b.fl = 0; return; }
      }
    }
    b.u += b.sp * dt / dist;
    const u = Math.max(0, Math.min(1, b.u));
    b.x = b.fx + (tx - b.fx) * u; b.z = b.fz + (tz - b.fz) * u;
    b.y = to.hop || to.jump ? Math.sin(u * Math.PI) * 1.4 : 0;
    b.yaw = Math.atan2(tx - b.fx, tz - b.fz);
    b.fl = (to.hop || to.jump) && u < 1 ? 1 : 0;
    if (b.u < 1) return;
    b.ni++; b.u = 0; b.fx = tx; b.fz = tz; b.y = 0;
    if (to.cp) { b.cp = to.cp; b.cpNode = b.ni; }
    if (to.fin && !b.finT) this.arrive(b);
    if (to.risk && Math.random() < to.risk * this.L.risk * (b.smart ? 0.3 : 1)) {
      if (to.fall || to.hop) { b.falling = true; b.wait = 1.3; } else if (to.back) { b.trip = true; b.wait = 0.9; b.ni = Math.max(b.cpNode, b.ni - 1); const [x, z] = nodeAt(this.C, N[b.ni], this.t); b.fx = x; b.fz = z; } else { b.trip = true; b.wait = 0.9; }
    } else if (to.hop || to.mv !== undefined) b.wait = this.L.hop * (0.5 + Math.random());
  }

  order() {
    return [...this.rs].sort((a, b) => (a.finT || 1e9) - (b.finT || 1e9) || b.z - a.z);
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt;
    for (const [id, until] of this.down) if (until < this.t) this.down.delete(id);
    for (const r of this.rs) if (r.bot) this.bot(r, dt);
    this.order().forEach((r, i) => { r.pos = i + 1; });
    const humans = this.rs.filter(r => !r.bot && !r.gone);
    // todos os jogadores chegaram: acabou, quem não chegou fica pela distância (jogador nenhum espera bot)
    if (humans.length && humans.every(r => r.finT)) this.finish();
    else if (this.firstFin && this.t - this.firstFin > 60) this.finish();
    else if (this.t > 300) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true; this.st = 2; this.endT = 12;
    this.result = this.order().filter(r => !r.gone || r.finT).map(r => ({ id: r.id, name: r.name, bot: r.bot, t: r.finT ? r2(r.finT) : 0, cp: r.cp }));
  }

  resultFor(id) {
    const i = this.result.findIndex(x => x.id === id), me = this.result[i] || {};
    return { pos: i + 1, win: i === 0 && !!me.t, t: me.t || 0, record: !!me.record, rows: this.result.map(x => ({ name: x.name, bot: x.bot, t: x.t, cp: x.cp, me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.tropeco ||= { races: 0, wins: 0, fin: 0, best: 0 });
    const i = this.result.findIndex(x => x.id === id), me = this.result[i];
    if (!me) return;
    st.races++;
    if (me.t) { st.fin++; if (i === 0) st.wins++; if (!st.best || me.t < st.best) { st.best = me.t; me.record = true; } }
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'tp', sd: this.seed, st: this.st, ct: r2(this.ct), t: r2(this.t),
      p: this.rs.map(r => [r2(r.x), r2(r.y), r2(r.z), r2(r.yaw), (r.fl & 3) | (r.finT ? 4 : 0) | (r.gone ? 8 : 0), r.cp, r.pos, r.finT ? r2(r.finT) : 0]),
      tf: [...this.down.keys()],
    };
    if (this.n % 10 === 1) s.i = this.info();
    return s;
  }
}
