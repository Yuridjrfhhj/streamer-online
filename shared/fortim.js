// Fortim: o terreno, os blocos, as hordas e o ciclo de dia e noite. O mundo roda no servidor; cada jogador move o próprio corpo.
export const CELL = 2;
export const GRID = 40;
export const CORE = [20, 20];
export const FORT_LEVELS = { facil: { name: 'Tranquilo', hp: 0.75, n: 0.8 }, normal: { name: 'Normal', hp: 1, n: 1 }, dificil: { name: 'Difícil', hp: 1.3, n: 1.3 } };
const CORE_HP = 500;
const DAY_SECS = 80, FIRST_DAY = 110, NIGHT_MAX = 75;
const r2 = v => Math.round(v * 100) / 100;

// ferramentas da barra: 0 machado, 1 besta, 2 a 5 peças de construção
export const BLOCKS = {
  1: { name: 'Muro de madeira', wood: 2, stone: 0, hp: 70, solid: true },
  2: { name: 'Muro de pedra', wood: 0, stone: 2, hp: 180, solid: true },
  3: { name: 'Portão', wood: 3, stone: 0, hp: 90, solid: false },
  4: { name: 'Torre', wood: 4, stone: 3, hp: 130, solid: true },
};
export const TOOLS = [
  { key: 'axe', name: 'Machado', short: 'Machado' }, { key: 'bow', name: 'Besta', short: 'Besta' },
  { key: 'b1', name: 'Muro de madeira', short: 'Madeira', block: 1 }, { key: 'b2', name: 'Muro de pedra', short: 'Pedra', block: 2 }, { key: 'b3', name: 'Portão', short: 'Portão', block: 3 }, { key: 'b4', name: 'Torre', short: 'Torre', block: 4 },
];
const MONSTERS = {
  0: { name: 'Rastejante', hp: 40, sp: 3.1, dmg: 9, rate: 0.8, size: 1 },
  1: { name: 'Bruto', hp: 130, sp: 1.8, dmg: 26, rate: 1.2, size: 1.45 },
  2: { name: 'Chefe', hp: 620, sp: 1.55, dmg: 55, rate: 1.1, size: 2.1 },
};

export const worldOf = c => (c + 0.5) * CELL;
export const cellOf = v => Math.floor(v / CELL);
export const keyOf = (x, z) => z * GRID + x;
const inGrid = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID;
const isCore = (x, z) => Math.abs(x - CORE[0]) <= 1 && Math.abs(z - CORE[1]) <= 1;

function rng(seed) { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// árvores e pedras, sempre nos mesmos lugares para o mesmo número
export function nodesOf(seed) {
  const R = rng(seed);
  const out = [];
  const used = new Set();
  let tries = 0;
  while (out.length < 58 && tries++ < 900) {
    const x = 1 + Math.floor(R() * (GRID - 2)), z = 1 + Math.floor(R() * (GRID - 2));
    const d = Math.hypot(x - CORE[0], z - CORE[1]);
    if (d < 5 || used.has(keyOf(x, z))) continue;
    used.add(keyOf(x, z));
    out.push({ x, z, kind: R() < 0.66 ? 'tree' : 'rock', v: R() });
  }
  return out;
}

// colisão do jogador: blocos sólidos, nós de recurso e a fogueira
export function solidCell(blocks, nodesLeft, x, z) {
  if (!inGrid(x, z)) return true;
  if (isCore(x, z)) return true;
  const b = blocks.get(keyOf(x, z));
  if (b && BLOCKS[b.t].solid) return true;
  return nodesLeft.has(keyOf(x, z));
}
export function movePlayer(blocks, nodesLeft, p, dx, dz, r = 0.38) {
  const hit = (x, z) => [[-r, -r], [r, -r], [-r, r], [r, r]].some(([a, b]) => solidCell(blocks, nodesLeft, cellOf(x + a), cellOf(z + b)));
  if (!hit(p.x + dx, p.z)) p.x += dx;
  if (!hit(p.x, p.z + dz)) p.z += dz;
}

export class FortimWorld {
  static MAX = 4;
  static cleanCfg(c = {}) { return { level: FORT_LEVELS[c.level] ? c.level : 'normal', cont: !!c.cont }; }

  constructor(cfg, members, saved) {
    this.cfg = cfg;
    this.lv = FORT_LEVELS[cfg.level];
    this.seed = saved ? saved.seed : Math.floor(Math.random() * 1e6) + 1;
    this.nodes = nodesOf(this.seed);
    this.nodeHp = new Map(this.nodes.map(n => [keyOf(n.x, n.z), 4]));
    this.blocks = new Map();
    this.night = saved ? saved.night : 1;
    this.wood = saved ? saved.wood : 8;
    this.stone = saved ? saved.stone : 2;
    this.coreHp = saved ? saved.core : CORE_HP;
    this.kills = saved ? saved.kills || 0 : 0;
    this.built = saved ? saved.built || 0 : 0;
    if (saved && Array.isArray(saved.blocks)) for (const [k, t, hp] of saved.blocks) if (BLOCKS[t]) this.blocks.set(k, { t, hp });
    this.phase = 'day';
    this.phaseT = saved ? DAY_SECS : FIRST_DAY;
    this.mons = [];
    this.monId = 0;
    this.toSpawn = 0;
    this.spawnT = 0;
    this.st = 0; this.ct = 3;
    this.done = false; this.endT = 0;
    this.bv = 1; this.nv = 1; this.fx = []; this.fxId = 0;
    this.field = null;
    this.fieldDirty = true;
    this.players = new Map();
    members.forEach((m, i) => this.players.set(m.id, { id: m.id, name: m.name, look: m.look, i, x: worldOf(CORE[0]) + (i - 1.5) * 1.4, z: worldOf(CORE[1]) + 4.6, yaw: Math.PI, pitch: 0, tool: 0, hp: 100, dead: 0, cd: 0, hurtT: 0 }));
    this.saving = true;
  }

  initFor(id) {
    const p = this.players.get(id);
    return { seed: this.seed, x: p.x, z: p.z, yaw: p.yaw, me: p.i, names: [...this.players.values()].map(o => [o.name, o.look]) };
  }

  saveState() {
    return { seed: this.seed, night: this.night, wood: this.wood, stone: this.stone, core: Math.round(this.coreHp), kills: this.kills, built: this.built, blocks: [...this.blocks.entries()].map(([k, b]) => [k, b.t, Math.round(b.hp)]) };
  }

  removePlayer(id) {
    this.players.delete(id);
    if (!this.players.size && !this.done) { this.quit = true; this.done = true; this.st = 2; this.endT = 0; }
  }

  input(id, a) {
    const p = this.players.get(id);
    if (!p || p.dead > 0) return;
    const [x, z, yaw, pitch, tool] = a;
    if (![x, z, yaw, pitch].every(Number.isFinite)) return;
    p.x = x; p.z = z; p.yaw = yaw; p.pitch = pitch;
    if (Number.isInteger(tool) && tool >= 0 && tool < TOOLS.length) p.tool = tool;
  }

  action(id, a) {
    const p = this.players.get(id);
    if (!p || p.dead > 0 || this.done) return;
    const [kind] = a;
    if (kind === 'hit') this.swing(p);
    else if (kind === 'shoot') this.shoot(p);
    else if (kind === 'build') this.place(p, a[1] | 0, a[2] | 0, a[3] | 0);
    else if (kind === 'break') this.demolish(p, a[1] | 0, a[2] | 0);
  }

  emit(e) { e.id = ++this.fxId; this.fx.push(e); if (this.fx.length > 14) this.fx.shift(); }

  // machado: corta recursos e bate em quem estiver na frente
  swing(p) {
    if (p.cd > 0) return;
    p.cd = 0.42;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let hit = false;
    for (const m of this.mons) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
      if (d < 3.1 && (dx * fx + dz * fz) / (d || 1) > 0.35) { this.hurtMon(m, 24, p); hit = true; }
    }
    if (hit) return;
    let best = null, bd = 3.6;
    for (const n of this.nodes) {
      const k = keyOf(n.x, n.z);
      if (!this.nodeHp.get(k)) continue;
      const wx = worldOf(n.x), wz = worldOf(n.z), dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.25) { best = n; bd = d; }
    }
    if (!best) return;
    const k = keyOf(best.x, best.z);
    const left = this.nodeHp.get(k) - 1;
    this.nodeHp.set(k, left);
    if (best.kind === 'tree') this.wood += 2; else this.stone += 1;
    this.emit({ k: 'chop', x: r2(worldOf(best.x)), z: r2(worldOf(best.z)), n: best.kind === 'tree' ? 0 : 1 });
    if (left <= 0) { this.nv++; this.fieldDirty = true; }
  }

  shoot(p) {
    if (p.cd > 0) return;
    p.cd = 0.72;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best = null, bd = 36;
    for (const m of this.mons) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
      if (d >= bd) continue;
      const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      if (along > 0 && side < 0.65 * MONSTERS[m.t].size) { best = m; bd = d; }
    }
    const end = best ? [best.x, best.z] : [p.x + fx * 30, p.z + fz * 30];
    this.emit({ k: 'bolt', a: [r2(p.x), r2(p.z)], b: [r2(end[0]), r2(end[1])], y: 1.4 });
    if (best) this.hurtMon(best, 34, p);
  }

  place(p, x, z, t) {
    const B = BLOCKS[t];
    if (!B || !inGrid(x, z) || isCore(x, z)) return;
    if (Math.hypot(worldOf(x) - p.x, worldOf(z) - p.z) > 11) return;
    const k = keyOf(x, z);
    if (this.blocks.has(k) || this.nodeHp.get(k)) return;
    // não prende ninguém dentro do bloco
    for (const o of this.players.values()) if (B.solid && cellOf(o.x) === x && cellOf(o.z) === z) return;
    for (const m of this.mons) if (cellOf(m.x) === x && cellOf(m.z) === z) return;
    if (this.wood < B.wood || this.stone < B.stone) return;
    this.wood -= B.wood;
    this.stone -= B.stone;
    this.blocks.set(k, { t, hp: B.hp, cd: 0 });
    this.built++;
    this.bv++;
    this.fieldDirty = true;
    this.emit({ k: 'put', x: r2(worldOf(x)), z: r2(worldOf(z)) });
  }

  // desmonta e devolve metade
  demolish(p, x, z) {
    const k = keyOf(x, z);
    const b = this.blocks.get(k);
    if (!b || Math.hypot(worldOf(x) - p.x, worldOf(z) - p.z) > 8) return;
    const B = BLOCKS[b.t];
    this.wood += Math.floor(B.wood / 2);
    this.stone += Math.floor(B.stone / 2);
    this.blocks.delete(k);
    this.bv++;
    this.fieldDirty = true;
  }

  hurtMon(m, dmg, by) {
    m.hp -= dmg;
    m.hurt = 0.18;
    if (m.hp <= 0 && !m.dead) {
      m.dead = true;
      this.kills++;
      if (by) by.killsNow = (by.killsNow || 0) + 1;
    }
  }

  // caminho até a fogueira: bloco custa caro, então eles preferem dar a volta, mas abrem caminho se precisar
  buildField() {
    const N = GRID * GRID;
    const dist = new Float32Array(N).fill(1e9);
    const heap = [];
    const push = (k, d) => { heap.push([d, k]); let i = heap.length - 1; while (i > 0) { const up = (i - 1) >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = i * 2 + 1, r = i * 2 + 2; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const k = keyOf(CORE[0] + dx, CORE[1] + dz); dist[k] = 0; push(k, 0); }
    while (heap.length) {
      const [d, k] = pop();
      if (d > dist[k]) continue;
      const x = k % GRID, z = (k - x) / GRID;
      for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, nz = z + az;
        if (!inGrid(nx, nz)) continue;
        const nk = keyOf(nx, nz);
        if (this.nodeHp.get(nk)) continue;
        const b = this.blocks.get(nk);
        const nd = d + 1 + (b ? 8 + b.hp / 25 : 0);
        if (nd < dist[nk]) { dist[nk] = nd; push(nk, nd); }
      }
    }
    this.field = dist;
    this.fieldDirty = false;
  }

  nextCell(x, z) {
    let best = null, bd = this.field[keyOf(x, z)];
    for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ax, nz = z + az;
      if (!inGrid(nx, nz)) continue;
      const v = this.field[keyOf(nx, nz)];
      if (v < bd) { bd = v; best = [nx, nz]; }
    }
    return best;
  }

  spawn() {
    const side = Math.floor(Math.random() * 4), v = Math.random() * GRID * CELL, e = GRID * CELL - 0.6;
    const [x, z] = side === 0 ? [0.6, v] : side === 1 ? [e, v] : side === 2 ? [v, 0.6] : [v, e];
    const boss = this.night % 5 === 0 && this.bossLeft > 0;
    if (boss) this.bossLeft--;
    const t = boss ? 2 : Math.random() < Math.min(0.5, 0.05 + this.night * 0.06) ? 1 : 0;
    const M = MONSTERS[t];
    const hp = M.hp * this.lv.hp * (1 + (this.night - 1) * 0.16);
    this.mons.push({ id: ++this.monId, t, x, z, yaw: 0, hp, max: hp, cd: 0, hurt: 0, dead: false });
  }

  startNight() {
    this.phase = 'night';
    this.phaseT = NIGHT_MAX;
    const humans = Math.max(1, this.players.size);
    this.toSpawn = Math.round((3 + this.night * 3) * this.lv.n * (1 + (humans - 1) * 0.5));
    this.bossLeft = this.night % 5 === 0 ? 1 : 0;
    this.spawnT = 1;
  }

  startDay() {
    this.phase = 'day';
    this.phaseT = DAY_SECS;
    this.night++;
    // manhã: blocos se recuperam um pouco, as árvores voltam a crescer e o jogo salva
    for (const b of this.blocks.values()) b.hp = Math.min(BLOCKS[b.t].hp, b.hp + BLOCKS[b.t].hp * 0.3);
    for (const n of this.nodes) { const k = keyOf(n.x, n.z); if (!this.nodeHp.get(k) && !this.blocks.has(k)) { this.nodeHp.set(k, 4); this.nv++; } }
    this.fieldDirty = true;
    this.coreHp = Math.min(CORE_HP, this.coreHp + CORE_HP * 0.2);
    for (const p of this.players.values()) { p.hp = 100; p.nightWin = (p.nightWin || 0) + 1; }
    this.wantSave = true;
  }

  gameOver() {
    if (this.done) return;
    this.done = true;
    this.st = 2;
    this.endT = 10;
    this.final = { night: this.night, kills: this.kills, built: this.built };
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.phaseT -= dt;
    for (const p of this.players.values()) {
      p.cd = Math.max(0, p.cd - dt);
      p.hurtT = Math.max(0, p.hurtT - dt);
      if (p.dead > 0) {
        p.dead -= dt;
        if (p.dead <= 0) { p.hp = 100; p.x = worldOf(CORE[0]); p.z = worldOf(CORE[1]) + 4.6; p.respawn = (p.respawn || 0) + 1; }
      }
    }
    if (this.phase === 'day' && this.phaseT <= 0) this.startNight();
    if (this.phase === 'night') {
      if (this.toSpawn > 0) {
        this.spawnT -= dt;
        if (this.spawnT <= 0 && this.mons.length < 40) { this.spawn(); this.toSpawn--; this.spawnT = 0.45 + Math.random() * 0.8; }
      } else if (!this.mons.length || this.phaseT <= -30) this.startDay();
    }
    if (this.fieldDirty || !this.field) this.buildField();
    this.stepMons(dt);
    this.stepTowers(dt);
    if (this.coreHp <= 0) this.gameOver();
  }

  stepMons(dt) {
    const alive = [...this.players.values()].filter(p => p.dead <= 0);
    for (const m of this.mons) {
      const M = MONSTERS[m.t];
      m.cd = Math.max(0, m.cd - dt);
      m.hurt = Math.max(0, m.hurt - dt);
      // jogador perto vira alvo
      // só vai no jogador se não tiver muro no meio; com muro, segue para a fogueira e abre caminho
      let tgt = null, td = 7;
      for (const p of alive) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < td && this.clearLine(m.x, m.z, p.x, p.z)) { td = d; tgt = p; } }
      const cx = cellOf(m.x), cz = cellOf(m.z);
      let goal = null, blockAhead = null;
      if (tgt) goal = [tgt.x, tgt.z];
      else {
        const nc = inGrid(cx, cz) ? this.nextCell(cx, cz) : null;
        if (nc) { goal = [worldOf(nc[0]), worldOf(nc[1])]; const b = this.blocks.get(keyOf(nc[0], nc[1])); if (b && BLOCKS[b.t]) blockAhead = keyOf(nc[0], nc[1]); }
      }
      const atCore = Math.hypot(worldOf(CORE[0]) - m.x, worldOf(CORE[1]) - m.z) < 4.4 + M.size * 0.4;
      if (tgt && td < 1.5 + M.size * 0.3) {
        if (m.cd <= 0) { m.cd = M.rate; tgt.hp -= M.dmg; tgt.hurtT = 0.4; if (tgt.hp <= 0) { tgt.dead = 5; tgt.deaths = (tgt.deaths || 0) + 1; } }
      } else if (atCore) {
        if (m.cd <= 0) { m.cd = M.rate; this.coreHp -= M.dmg * 0.45; this.coreHit = 0.3; }
      } else if (blockAhead !== null && Math.hypot(goal[0] - m.x, goal[1] - m.z) < 1.5 + M.size * 0.35) {
        // parede no caminho: bate até abrir
        if (m.cd <= 0) {
          m.cd = M.rate;
          const b = this.blocks.get(blockAhead);
          if (b) { b.hp -= M.dmg; if (b.hp <= 0) { this.blocks.delete(blockAhead); this.bv++; this.fieldDirty = true; this.emit({ k: 'brk', x: r2(goal[0]), z: r2(goal[1]) }); } }
        }
      } else if (goal) {
        const dx = goal[0] - m.x, dz = goal[1] - m.z, d = Math.hypot(dx, dz) || 1;
        const st = M.sp * dt;
        let nx = m.x + dx / d * st, nz = m.z + dz / d * st;
        // corpo não atravessa bloco sólido
        const stop = (x, z) => tgt && this.blocks.has(keyOf(cellOf(x), cellOf(z)));
        if (stop(nx, m.z)) nx = m.x;
        if (stop(m.x, nz)) nz = m.z;
        m.x = nx; m.z = nz;
        m.yaw = Math.atan2(dx, dz);
      }
    }
    // separa quem está em cima um do outro
    for (let i = 0; i < this.mons.length; i++) for (let j = i + 1; j < this.mons.length; j++) {
      const a = this.mons[i], b = this.mons[j], dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 1) { const k = (1 - d) * 0.5; a.x += dx / d * k; a.z += dz / d * k; b.x -= dx / d * k; b.z -= dz / d * k; }
    }
    this.mons = this.mons.filter(m => !m.dead);
  }

  clearLine(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d);
    for (let i = 1; i < n; i++) { const t = i / n; if (this.blocks.has(keyOf(cellOf(ax + (bx - ax) * t), cellOf(az + (bz - az) * t)))) return false; }
    return true;
  }

  stepTowers(dt) {
    for (const [k, b] of this.blocks) {
      if (b.t !== 4) continue;
      b.cd = Math.max(0, (b.cd || 0) - dt);
      if (b.cd > 0) continue;
      const x = k % GRID, z = (k - x) / GRID, wx = worldOf(x), wz = worldOf(z);
      let best = null, bd = 15;
      for (const m of this.mons) { const d = Math.hypot(m.x - wx, m.z - wz); if (d < bd) { bd = d; best = m; } }
      if (best) {
        b.cd = 0.9;
        this.hurtMon(best, 18, null);
        this.emit({ k: 'bolt', a: [r2(wx), r2(wz)], b: [r2(best.x), r2(best.z)], y: 3.4 });
      }
    }
  }

  resultFor() { return { night: this.final ? this.final.night : this.night, kills: this.kills, built: this.built }; }
  applyStats(S) { const st = (S.fortim ||= { runs: 0, best: 0 }); st.runs++; st.best = Math.max(st.best, this.night); }

  mine(id) {
    const p = this.players.get(id);
    return p ? { hp: Math.max(0, Math.round(p.hp)), d: r2(Math.max(0, p.dead)), ht: r2(p.hurtT), rs: p.respawn || 0, x: r2(p.x), z: r2(p.z) } : null;
  }

  snap() {
    const s = {
      m: 1, g: 'ft', sd: this.seed, st: this.st, ct: r2(this.ct), ph: this.phase === 'day' ? 0 : 1, pt: r2(this.phaseT), ni: this.night, w: this.wood, s: this.stone, co: Math.round(this.coreHp), cm: CORE_HP,
      left: this.mons.length + this.toSpawn, bv: this.bv, nv: this.nv,
      mo: this.mons.map(m => [m.id, r2(m.x), r2(m.z), r2(m.yaw), m.t, r2(m.hp / m.max), m.hurt > 0 ? 1 : 0]),
      ps: [...this.players.values()].map(p => [p.i, r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), p.tool, p.dead > 0 ? 1 : 0]),
      fx: this.fx.slice(-8),
    };
    // blocos e árvores só vão quando mudam, a cada meio segundo no máximo
    this.sn = (this.sn || 0) + 1;
    if (this.bvSent !== this.bv || this.sn % 30 === 0) { s.bl = [...this.blocks.entries()].map(([k, b]) => [k, b.t]); this.bvSent = this.bv; }
    if (this.nvSent !== this.nv || this.sn % 30 === 1) { s.nl = [...this.nodeHp.entries()].filter(([, v]) => v > 0).map(([k]) => k); this.nvSent = this.nv; }
    return s;
  }
}
