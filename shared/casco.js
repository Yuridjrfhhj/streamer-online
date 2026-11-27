// Casco Duro: batalha de tanques, dois times, com um ponto para dominar no meio do mapa.
// Cada jogador dirige o próprio tanque no navegador; o servidor cuida dos tiros, do dano, do ponto, do placar e dos bots.
import { clamp, r2, r1, TAU, seeded, angDiff, botName } from './salakit.js';

export const ARENA = 90;          // metade do lado do mapa
export const POINT_R = 13;
export const GOAL = 250;
export const TANK_R = 2.1;
export const RELOAD = 2.6, SHELL_V = 78, SHELL_RANGE = 115, DMG = 34, DMG_REAR = 50, TURRET_SP = 2.3;
export const CASCO_MAPS = { duna: { name: 'Duna Seca', seed: 11, rocks: 15, walls: 4 }, ruinas: { name: 'Ruínas', seed: 29, rocks: 7, walls: 11 } };
export const CASCO_LEVELS = { facil: { name: 'Fácil', aim: 0.13, react: 1.3, armor: 0 }, normal: { name: 'Normal', aim: 0.06, react: 0.7, armor: 0.6 }, dificil: { name: 'Difícil', aim: 0.028, react: 0.35, armor: 1 } };
export const TEAM_NAME = ['Oliva', 'Ferrugem'];
export const TEAM_COLOR = ['#8fae3f', '#d9663a'];

const maps = {};
// o mapa é espelhado pelo centro, para os dois times terem a mesma cobertura
export function mapOf(id) {
  if (maps[id]) return maps[id];
  const D = CASCO_MAPS[id] || CASCO_MAPS.duna, r = seeded(D.seed);
  const rocks = [], walls = [];
  const free = (x, z, rad) => Math.hypot(x, z) > POINT_R + rad + 5 && Math.abs(Math.abs(z) - 72) > rad + 12 && rocks.every(o => Math.hypot(o.x - x, o.z - z) > o.r + rad + 7) && walls.every(o => Math.abs(o.x - x) > o.w / 2 + rad + 6 || Math.abs(o.z - z) > o.d / 2 + rad + 6);
  for (let i = 0, n = 0; i < 400 && n < D.rocks; i++) {
    const x = (r() - 0.5) * 150, z = r() * 62, rad = 2.6 + r() * 3.6;
    if (!free(x, z, rad)) continue;
    rocks.push({ x, z, r: rad }, { x: -x, z: -z, r: rad });
    n++;
  }
  for (let i = 0, n = 0; i < 400 && n < D.walls; i++) {
    const x = (r() - 0.5) * 140, z = r() * 58, long = 7 + r() * 8, flat = r() < 0.5;
    const w = flat ? long : 2, d = flat ? 2 : long;
    if (!free(x, z, long / 2)) continue;
    walls.push({ x, z, w, d }, { x: -x, z: -z, w, d });
    n++;
  }
  // cobertura na beira do ponto
  rocks.push({ x: 8, z: -6, r: 2.4 }, { x: -8, z: 6, r: 2.4 });
  return (maps[id] = { id, name: D.name, rocks, walls });
}

export const spawnOf = (team, slot) => ({ x: (slot - 1.5) * 9, z: team ? 72 : -72, hull: team ? Math.PI : 0 });

// tira o tanque de dentro de pedra, parede e da borda; devolve true se encostou
export function pushOut(M, t, rad = TANK_R) {
  let hit = false;
  for (const o of M.rocks) {
    const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), min = o.r + rad;
    if (d < min && d > 0.001) { t.x = o.x + dx / d * min; t.z = o.z + dz / d * min; hit = true; }
  }
  for (const o of M.walls) {
    const cx = clamp(t.x, o.x - o.w / 2, o.x + o.w / 2), cz = clamp(t.z, o.z - o.d / 2, o.z + o.d / 2);
    const dx = t.x - cx, dz = t.z - cz, d = Math.hypot(dx, dz);
    if (d < rad && d > 0.001) { t.x = cx + dx / d * rad; t.z = cz + dz / d * rad; hit = true; } else if (d <= 0.001) { t.z = o.z + (t.z >= o.z ? 1 : -1) * (o.d / 2 + rad); hit = true; }
  }
  const L = ARENA - 2.5;
  if (Math.abs(t.x) > L) { t.x = Math.sign(t.x) * L; hit = true; }
  if (Math.abs(t.z) > L) { t.z = Math.sign(t.z) * L; hit = true; }
  return hit;
}

// um ponto está dentro de algum obstáculo?
export function solidAt(M, x, z, pad = 0) {
  for (const o of M.rocks) if (Math.hypot(x - o.x, z - o.z) < o.r + pad) return true;
  for (const o of M.walls) if (Math.abs(x - o.x) < o.w / 2 + pad && Math.abs(z - o.z) < o.d / 2 + pad) return true;
  return Math.abs(x) > ARENA - 1 || Math.abs(z) > ARENA - 1;
}
// tem obstáculo entre dois pontos?
export function blocked(M, x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 2.5));
  for (let i = 1; i < n; i++) { const k = i / n; if (solidAt(M, x0 + (x1 - x0) * k, z0 + (z1 - z0) * k, 0.3)) return true; }
  return false;
}

// inp = { thr: -1..1, turn: -1..1 (positivo vira para a esquerda) }
export function stepTank(M, t, inp, dt) {
  const want = inp.thr * (inp.thr >= 0 ? 9.5 : 5.5);
  const ds = want - t.spd;
  t.spd += clamp(ds, -15 * dt, 8 * dt);
  t.hull += inp.turn * (1.55 - Math.min(0.6, Math.abs(t.spd) * 0.055)) * dt;
  if (t.hull > Math.PI) t.hull -= TAU; else if (t.hull < -Math.PI) t.hull += TAU;
  t.x += Math.sin(t.hull) * t.spd * dt;
  t.z += Math.cos(t.hull) * t.spd * dt;
  if (pushOut(M, t)) t.spd *= Math.pow(0.08, dt);
}
export function turnTurret(t, aim, dt) {
  const d = angDiff(aim, t.tur), step = TURRET_SP * dt;
  t.tur += clamp(d, -step, step);
  if (t.tur > Math.PI) t.tur -= TAU; else if (t.tur < -Math.PI) t.tur += TAU;
}

export class CascoWorld {
  static MAX = 8;
  static cleanCfg(c = {}) {
    return { map: CASCO_MAPS[c.map] ? c.map : 'duna', size: clamp(Math.round(+c.size) || 4, 1, 4), bots: c.bots === 0 || c.bots === false ? 0 : 1, level: CASCO_LEVELS[c.level] ? c.level : 'normal', mins: [4, 6, 10].includes(+c.mins) ? +c.mins : 6 };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.M = mapOf(cfg.map);
    this.L = CASCO_LEVELS[cfg.level];
    this.st = 0; this.ct = 5; this.tl = cfg.mins * 60; this.t = 0; this.done = false; this.endT = 0; this.n = 0;
    this.sc = [0, 0]; this.cap = 0; this.own = -1; this.shells = []; this.fx = []; this.fxId = 0;
    const list = members.map((m, i) => ({ id: m.id, name: m.name, bot: false, team: i % 2 }));
    const per = Math.max(cfg.size, Math.ceil(members.length / 2));
    if (cfg.bots) for (let team = 0, b = 0; team < 2; team++) while (list.filter(x => x.team === team).length < per) list.push({ id: 'bot' + b, name: botName(b++), bot: true, team });
    const slots = [0, 0];
    this.ts = list.map(e => {
      const slot = slots[e.team]++, S = spawnOf(e.team, slot);
      return { ...e, slot, x: S.x, z: S.z, hull: S.hull, tur: S.hull, spd: 0, hp: 100, dead: 0, rl: 1, k: 0, d: 0, dmg: 0, rs: 0, ai: { t: Math.random(), ang: Math.random() * TAU, see: 0, stuck: 0, rev: 0, lx: S.x, lz: S.z, thr: 0, turn: 0 } };
    });
    this.by = new Map(this.ts.map(t => [t.id, t]));
  }

  info() { return this.ts.map(t => [t.name, t.bot ? 1 : 0, t.team]); }
  initFor(id) {
    const t = this.by.get(id);
    return { me: this.ts.indexOf(t), map: this.cfg.map, team: t.team, x: t.x, z: t.z, hull: t.hull, mins: this.cfg.mins, info: this.info() };
  }
  emit(k, o) { this.fx.push({ id: ++this.fxId, k, ...o }); if (this.fx.length > 10) this.fx.shift(); }

  removePlayer(id) {
    const t = this.by.get(id);
    if (t) { t.gone = true; t.dead = 1e9; }
    if (!this.done && this.ts.every(x => x.bot || x.gone)) this.finish();
  }

  input(id, a) {
    const t = this.by.get(id);
    if (!t || t.dead > 0 || this.st !== 1) return;
    const [x, z, hull, tur, spd] = a;
    if (![x, z, hull, tur, spd].every(Number.isFinite)) return;
    t.x = clamp(x, -ARENA, ARENA); t.z = clamp(z, -ARENA, ARENA); t.hull = hull; t.tur = tur; t.spd = clamp(spd, -6, 10);
  }

  action(id, a) {
    const t = this.by.get(id);
    if (!t || this.st !== 1 || a[0] !== 'fire') return;
    const yaw = +a[1];
    if (Number.isFinite(yaw)) this.fire(t, yaw);
  }

  fire(t, yaw) {
    if (t.dead > 0 || t.rl > 0) return;
    t.rl = RELOAD;
    const x = t.x + Math.sin(yaw) * 3.4, z = t.z + Math.cos(yaw) * 3.4;
    this.shells.push({ x, z, yaw, by: this.ts.indexOf(t), left: SHELL_RANGE });
    this.emit('fire', { x: r1(x), z: r1(z), a: r2(yaw), by: this.ts.indexOf(t) });
  }

  hurt(t, s) {
    // por trás a blindagem é fina
    const rear = Math.sin(s.yaw) * Math.sin(t.hull) + Math.cos(s.yaw) * Math.cos(t.hull) > 0.6;
    const dmg = rear ? DMG_REAR : DMG, from = this.ts[s.by];
    t.hp -= dmg;
    if (from) from.dmg += dmg;
    this.emit('hit', { x: r1(s.x), z: r1(s.z), to: this.ts.indexOf(t), by: s.by, d: dmg });
    if (t.hp > 0) return;
    t.hp = 0; t.dead = 5; t.d++; t.spd = 0;
    if (from && from.team !== t.team) { from.k++; this.sc[from.team] += 4; }
    this.emit('boom', { x: r1(t.x), z: r1(t.z), to: this.ts.indexOf(t), by: s.by });
  }

  // bot: vai para o ponto desviando das pedras, mira no inimigo à vista e atira quando alinha
  bot(t, dt) {
    const A = t.ai, M = this.M;
    if (A.armor === undefined) A.armor = Math.random() < this.L.armor;
    A.t -= dt;
    let tgt = null, best = 88;
    for (const e of this.ts) {
      if (e.team === t.team || e.dead > 0) continue;
      const d = Math.hypot(e.x - t.x, e.z - t.z);
      if (d < best && !blocked(M, t.x, t.z, e.x, e.z)) { best = d; tgt = e; }
    }
    A.see = tgt ? A.see + dt : 0;
    // destino: um lugar dentro do ponto (cada bot no seu canto)
    const gx = Math.cos(A.ang) * 7, gz = Math.sin(A.ang) * 7;
    const dist = Math.hypot(gx - t.x, gz - t.z);
    let want = Math.atan2(gx - t.x, gz - t.z), thr = dist > 4 ? 1 : 0;
    if (dist <= 4 && A.t <= 0) { A.ang += 0.9; A.t = 4 + Math.random() * 4; }
    if (tgt && best < 30 && dist < 40) thr = Math.min(thr, 0.35);
    // sonda à frente: se tiver pedra, vira para o lado livre
    const probe = a => !solidAt(M, t.x + Math.sin(a) * 8, t.z + Math.cos(a) * 8, TANK_R + 0.6) && !solidAt(M, t.x + Math.sin(a) * 4, t.z + Math.cos(a) * 4, TANK_R + 0.4);
    if (thr > 0 && !probe(t.hull)) {
      const L = probe(t.hull + 0.8), R = probe(t.hull - 0.8);
      want = t.hull + (L && !R ? 1.2 : R && !L ? -1.2 : (A.side ||= Math.random() < 0.5 ? 1.2 : -1.2));
      thr = 0.55;
    } else A.side = 0;
    // preso: dá ré virando
    A.stuck += dt;
    if (A.stuck > 2.2) { if (thr > 0 && Math.hypot(t.x - A.lx, t.z - A.lz) < 1.2) A.rev = 1.3; A.stuck = 0; A.lx = t.x; A.lz = t.z; }
    // no ponto, com inimigo à vista: vira a frente (blindagem grossa) para ele em vez de mostrar a traseira
    if (tgt && dist <= 4 && best < 70 && A.rev <= 0 && A.armor) { want = Math.atan2(tgt.x - t.x, tgt.z - t.z); thr = 0; }
    let turn = clamp(angDiff(want, t.hull) * 2.2, -1, 1);
    if (A.rev > 0) { A.rev -= dt; thr = -1; turn = A.side >= 0 ? 1 : -1; }
    stepTank(M, t, { thr, turn }, dt);
    // torre
    let aim = t.hull;
    if (tgt) {
      const lead = best / SHELL_V;
      aim = Math.atan2(tgt.x + Math.sin(tgt.hull) * tgt.spd * lead - t.x, tgt.z + Math.cos(tgt.hull) * tgt.spd * lead - t.z);
    }
    turnTurret(t, aim, dt);
    if (tgt && t.rl <= 0 && A.see > this.L.react && Math.abs(angDiff(aim, t.tur)) < 0.05) this.fire(t, t.tur + (Math.random() - 0.5) * 2 * this.L.aim);
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt; this.tl -= dt;
    const inside = [0, 0];
    for (const t of this.ts) {
      if (t.gone) continue;
      t.rl = Math.max(0, t.rl - dt);
      if (t.dead > 0) {
        t.dead -= dt;
        if (t.dead <= 0) { const S = spawnOf(t.team, t.slot); Object.assign(t, { x: S.x, z: S.z, hull: S.hull, tur: S.hull, spd: 0, hp: 100, dead: 0, rl: 1 }); t.rs++; t.ai.lx = S.x; t.ai.lz = S.z; }
        continue;
      }
      if (t.bot) this.bot(t, dt);
      if (Math.hypot(t.x, t.z) < POINT_R) inside[t.team]++;
    }
    // bots não atravessam uns aos outros
    for (let i = 0; i < this.ts.length; i++) for (let j = i + 1; j < this.ts.length; j++) {
      const a = this.ts[i], b = this.ts[j];
      if (a.dead > 0 || b.dead > 0 || (!a.bot && !b.bot)) continue;
      const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), min = TANK_R * 2;
      if (d >= min || d < 0.01) continue;
      const push = (min - d) / (a.bot && b.bot ? 2 : 1);
      if (a.bot) { a.x += dx / d * push; a.z += dz / d * push; }
      if (b.bot) { b.x -= dx / d * push; b.z -= dz / d * push; }
    }
    // o ponto: quem está sozinho lá dentro vai puxando para o seu lado; os dois juntos, trava
    if (inside[0] && !inside[1]) this.cap = Math.max(-1, this.cap - 0.22 * inside[0] * dt);
    else if (inside[1] && !inside[0]) this.cap = Math.min(1, this.cap + 0.22 * inside[1] * dt);
    this.contest = inside[0] && inside[1] ? 1 : 0;
    if (this.cap <= -1) this.own = 0; else if (this.cap >= 1) this.own = 1; else if (this.own === 0 && this.cap > 0) this.own = -1; else if (this.own === 1 && this.cap < 0) this.own = -1;
    if (this.own >= 0) this.sc[this.own] += dt;
    // tiros
    for (const s of this.shells) {
      for (let left = SHELL_V * dt; left > 0 && !s.dead; left -= 1.5) {
        const step = Math.min(1.5, left);
        s.x += Math.sin(s.yaw) * step; s.z += Math.cos(s.yaw) * step; s.left -= step;
        if (s.left <= 0 || solidAt(this.M, s.x, s.z)) { s.dead = true; this.emit('miss', { x: r1(s.x), z: r1(s.z) }); break; }
        for (let i = 0; i < this.ts.length; i++) {
          const t = this.ts[i];
          if (i === s.by || t.dead > 0 || t.gone || Math.hypot(t.x - s.x, t.z - s.z) > TANK_R + 0.35) continue;
          s.dead = true;
          this.hurt(t, s);
          break;
        }
      }
    }
    this.shells = this.shells.filter(s => !s.dead);
    if (this.sc[0] >= GOAL || this.sc[1] >= GOAL || this.tl <= 0) this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true; this.st = 2; this.endT = 12;
    this.winner = this.sc[0] === this.sc[1] ? -1 : this.sc[0] > this.sc[1] ? 0 : 1;
    this.result = [...this.ts].filter(t => !t.gone).sort((a, b) => a.team - b.team || b.k - a.k || b.dmg - a.dmg).map(t => ({ id: t.id, name: t.name, bot: t.bot, team: t.team, k: t.k, d: t.d, dmg: t.dmg }));
  }

  resultFor(id) {
    const t = this.by.get(id), win = !!t && t.team === this.winner;
    return { win, pos: win ? 1 : 2, draw: this.winner < 0, team: t ? t.team : 0, sc: this.sc.map(Math.floor), rows: this.result.map(x => ({ name: x.name, bot: x.bot, team: x.team, k: x.k, d: x.d, dmg: x.dmg, me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.cascoduro ||= { games: 0, wins: 0, kills: 0 });
    const t = this.by.get(id);
    if (!t) return;
    st.games++; st.kills += t.k;
    if (t.team === this.winner) st.wins++;
  }

  mine(id) {
    const t = this.by.get(id);
    return t ? { hp: t.hp, rl: r2(t.rl), dead: r1(Math.min(9, t.dead)), rs: [t.rs, r1(t.x), r1(t.z), r2(t.hull)] } : null;
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'cd', mp: this.cfg.map, st: this.st, ct: r1(this.ct), tl: r1(this.tl), sc: this.sc.map(Math.floor), cap: r2(this.cap), own: this.own, ctd: this.contest || 0,
      t: this.ts.map(t => [r1(t.x), r1(t.z), r2(t.hull), r2(t.tur), t.hp, (t.dead > 0 ? 1 : 0) | (t.team << 1) | (t.gone ? 8 : 0), t.k, t.d, r1(t.spd)]),
      sh: this.shells.map(s2 => [r1(s2.x), r1(s2.z), r2(s2.yaw)]), fx: this.fx,
    };
    if (this.n % 10 === 1) s.i = this.info();
    return s;
  }
}
