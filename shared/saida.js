// Última Saída: o hospital, o movimento em grade, a criatura e o objetivo. O mundo roda no servidor; cada jogador move o próprio corpo.
export const CELL = 2.2;
export const WALL_H = 2.9;
export const SAIDA_LEVELS = { normal: { name: 'Normal', sp: 1 }, pesadelo: { name: 'Pesadelo', sp: 1.14 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;

function rng(seed) { let s = (seed % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// 0 parede, 1 chão, 2 móvel, 3 armário
const W = 46, H = 31;
const CORRIDORS = [[2, 14, 43, 16], [10, 2, 12, 28], [32, 2, 34, 28], [10, 6, 34, 8], [10, 22, 34, 24]];
const ROOMS = [
  [2, 2, 8, 7, [[9, 5]]], [14, 2, 20, 4, [[17, 5]]], [23, 2, 30, 4, [[26, 5]]], [36, 2, 43, 7, [[35, 5]]],
  [2, 9, 8, 12, [[9, 11]]], [14, 10, 20, 12, [[17, 9], [17, 13]]], [23, 10, 30, 12, [[26, 9], [26, 13]]], [36, 9, 43, 12, [[35, 11]]],
  [2, 18, 8, 21, [[9, 19]]], [14, 18, 20, 20, [[17, 17], [17, 21]]], [23, 18, 30, 20, [[26, 17], [26, 21]]], [36, 18, 43, 21, [[35, 19]]],
  [2, 23, 8, 28, [[9, 25]]], [14, 26, 20, 28, [[17, 25]]], [23, 26, 30, 28, [[26, 25]]], [36, 23, 43, 28, [[35, 25]]],
];

const mapCache = new Map();
export function hospital(seed) {
  if (mapCache.has(seed)) return mapCache.get(seed);
  const cells = new Uint8Array(W * H);
  const set = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells[y * W + x] = v; };
  for (const c of CORRIDORS) set(c[0], c[1], c[2], c[3], 1);
  for (const r of ROOMS) { set(r[0], r[1], r[2], r[3], 1); for (const [x, y] of r[4]) cells[y * W + x] = 1; }
  // a saída fica no fim do corredor principal, do lado oeste
  set(1, 15, 1, 15, 1);
  const R = rng(seed);
  const props = [], lockers = [];
  const doorNear = (x, y) => ROOMS.some(r => r[4].some(([dx, dy]) => Math.abs(dx - x) + Math.abs(dy - y) <= 1));
  ROOMS.forEach(r => {
    // móveis encostados nas paredes de cada quarto
    const n = 2 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const x = r[0] + Math.floor(R() * (r[2] - r[0] + 1)), y = R() < 0.5 ? r[1] : r[3];
      if (doorNear(x, y) || cells[y * W + x] !== 1) continue;
      cells[y * W + x] = 2;
      props.push([x, y, R() < 0.6 ? 'cama' : 'mesa']);
    }
    if (R() < 0.75) {
      const y = r[1] + Math.floor(R() * (r[3] - r[1] + 1)), x = R() < 0.5 ? r[0] : r[2];
      if (!doorNear(x, y) && cells[y * W + x] === 1) { cells[y * W + x] = 3; lockers.push([x, y]); }
    }
  });
  // armários nos corredores largos
  for (const [x, y] of [[20, 14], [26, 16], [13, 22], [29, 24], [10, 10], [34, 20], [18, 6], [24, 8]]) { cells[y * W + x] = 3; lockers.push([x, y]); }
  const center = (x, y) => [(x + 0.5) * CELL, (y + 0.5) * CELL];
  const lights = [];
  for (let x = 4; x < 43; x += 7) lights.push(center(x, 15));
  for (let y = 3; y < 28; y += 6) { if (Math.abs(y - 15) > 3) { lights.push(center(11, y)); lights.push(center(33, y)); } }
  for (const r of ROOMS) lights.push(center(Math.floor((r[0] + r[2]) / 2), Math.floor((r[1] + r[3]) / 2)));
  // só vale o que dá para alcançar a partir do início
  const reach = new Uint8Array(W * H);
  const fila = [15 * W + 41];
  reach[fila[0]] = 1;
  for (let h = 0; h < fila.length; h++) {
    const k = fila[h], x = k % W, y = (k - x) / W;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + a, ny = y + b;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = ny * W + nx;
      if (!reach[nk] && cells[nk] === 1) { reach[nk] = 1; fila.push(nk); }
    }
  }
  const roomSpots = ROOMS.map(r => { for (let t = 0; t < 40; t++) { const x = r[0] + Math.floor(R() * (r[2] - r[0] + 1)), y = r[1] + Math.floor(R() * (r[3] - r[1] + 1)); if (reach[y * W + x] && !doorNear(x, y)) return [x, y]; } return null; }).filter(Boolean);
  const m = { W, H, cells, props, lockers, lights, rooms: ROOMS, spawn: center(41, 15), exit: center(1, 15), roomSpots };
  mapCache.set(seed, m);
  return m;
}

export const cellAt = (m, x, z) => { const cx = Math.floor(x / CELL), cy = Math.floor(z / CELL); return cx < 0 || cy < 0 || cx >= m.W || cy >= m.H ? 0 : m.cells[cy * m.W + cx]; };
// parede ocupa a célula toda; móvel e armário só o miolo dela, para a colisão bater com o que se vê
const isSolid = (m, x, z) => {
  const c = cellAt(m, x, z);
  if (c === 1) return false;
  if (c === 0) return true;
  const fx = x / CELL % 1, fz = z / CELL % 1;
  return fx > 0.16 && fx < 0.84 && fz > 0.16 && fz < 0.84;
};

// anda deslizando nas paredes
export function moveGrid(m, p, dx, dz, r = 0.32) {
  const hit = (x, z) => isSolid(m, x - r, z - r) || isSolid(m, x + r, z - r) || isSolid(m, x - r, z + r) || isSolid(m, x + r, z + r);
  if (!hit(p.x + dx, p.z)) p.x += dx;
  if (!hit(p.x, p.z + dz)) p.z += dz;
}

// paredes bloqueiam a visão; móveis baixos não
export function lineOfSight(m, ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
  for (let i = 1; i < n; i++) { const t = i / n; if (cellAt(m, ax + (bx - ax) * t, az + (bz - az) * t) === 0) return false; }
  return true;
}

function nextStep(m, fx, fz, tx, tz) {
  const c = v => Math.floor(v / CELL);
  const sx = c(fx), sy = c(fz), gx = c(tx), gy = c(tz);
  if (sx === gx && sy === gy) return [tx, tz];
  const dist = new Int16Array(m.W * m.H).fill(-1);
  const q = [gy * m.W + gx];
  dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % m.W, y = (k - x) / m.W;
    if (x === sx && y === sy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
      const nk = ny * m.W + nx;
      if (dist[nk] >= 0 || m.cells[nk] !== 1) continue;
      dist[nk] = dist[k] + 1;
      q.push(nk);
    }
  }
  const here = sy * m.W + sx;
  let best = null, bd = dist[here] >= 0 ? dist[here] : 32000;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = sx + dx, ny = sy + dy;
    if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H) continue;
    const v = dist[ny * m.W + nx];
    if (v >= 0 && v < bd) { bd = v; best = [(nx + 0.5) * CELL, (ny + 0.5) * CELL]; }
  }
  return best;
}

export class SaidaWorld {
  static MAX = 4;
  static cleanCfg(c = {}) { return { level: SAIDA_LEVELS[c.level] ? c.level : 'normal' }; }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.seed = Math.floor(Math.random() * 1e6) + 1;
    this.map = hospital(this.seed);
    this.lv = SAIDA_LEVELS[cfg.level];
    this.t = 0; this.st = 0; this.ct = 5; this.done = false; this.endT = 0; this.fuseN = 0; this.open = false;
    const spots = [...this.map.roomSpots];
    const R = rng(this.seed + 7);
    const take = () => spots.splice(Math.floor(R() * spots.length), 1)[0];
    const c = ([x, y]) => [(x + 0.5) * CELL, (y + 0.5) * CELL];
    this.fuses = [take(), take(), take()].map(s => ({ pos: c(s), got: false }));
    this.gens = [take(), take()].map(s => ({ pos: c(s), p: 0, on: false }));
    this.players = new Map();
    members.forEach((m, i) => {
      const [sx, sz] = this.map.spawn;
      this.players.set(m.id, { id: m.id, name: m.name, look: m.look, i, x: sx - i * 0.9, z: sz + (i % 2 ? 1 : -1) * 0.7, yaw: Math.PI / 2, pitch: 0, fl: 0, state: 'ok', hidden: false, revive: 0, seen: 0 });
    });
    // começa longe de todo mundo, no corredor do outro lado
    this.cr = { x: 11.5 * CELL, z: 4.5 * CELL, yaw: 0, mode: 'wander', dest: null, repath: 0, target: null, speed: 2.1, cool: 0, last: null, lastT: 0, wp: null, roam: 0 };
    this.scareOut = new Map();
  }

  initFor(id) {
    const p = this.players.get(id);
    return { seed: this.seed, x: p.x, z: p.z, yaw: p.yaw, me: p.i, level: this.cfg.level, names: [...this.players.values()].map(o => [o.name, o.look]) };
  }

  removePlayer(id) {
    this.players.delete(id);
    if (!this.done && !this.players.size) this.finish(false);
    else this.checkEnd();
  }

  input(id, a) {
    const p = this.players.get(id);
    if (!p || p.state !== 'ok' || this.st === 0) return;
    const [x, z, yaw, pitch, fl] = a;
    if (![x, z, yaw, pitch].every(Number.isFinite)) return;
    if (!p.hidden) { p.x = x; p.z = z; }
    p.yaw = yaw; p.pitch = pitch; p.fl = fl | 0;
  }

  near(p, x, z, d) { return Math.hypot(p.x - x, p.z - z) <= d; }

  action(id, a) {
    const p = this.players.get(id);
    if (!p || a[0] !== 'use' || p.state !== 'ok') return;
    if (p.hidden) { p.hidden = false; return; }
    // fusível perto: pega
    const f = this.fuses.find(o => !o.got && this.near(p, o.pos[0], o.pos[1], 2));
    if (f) {
      f.got = true;
      this.fuseN++;
      this.noise(p.x, p.z, 6);
      this.checkOpen();
      return;
    }
    // armário perto: entra (quem está sendo visto de perto não consegue)
    const { lockers } = this.map;
    for (const [lx, ly] of lockers) {
      const x = (lx + 0.5) * CELL, y = (ly + 0.5) * CELL;
      if (this.near(p, x, y, 2)) {
        const cr = this.cr;
        if (cr.mode === 'chase' && Math.hypot(cr.x - p.x, cr.z - p.z) < 2.4) return;
        p.hidden = true;
        return;
      }
    }
  }

  noise(x, z, r) {
    const cr = this.cr;
    if (cr.mode === 'chase' || cr.cool > 0) return;
    if (Math.hypot(cr.x - x, cr.z - z) <= r) { cr.mode = 'hunt'; cr.dest = [x, z]; cr.repath = 0; }
  }

  checkOpen() {
    if (!this.open && this.fuseN >= 3 && this.gens.every(g => g.on)) this.open = true;
  }

  checkEnd() {
    if (this.done) return;
    const L = [...this.players.values()];
    if (!L.length) return;
    if (L.some(p => p.state === 'ok')) return;
    this.finish(L.some(p => p.state === 'out'));
  }

  finish(win) {
    if (this.done) return;
    this.done = true;
    this.st = 2;
    this.win = win;
    this.endT = 9;
    this.rows = [...this.players.values()].map(p => ({ id: p.id, name: p.name, out: p.state === 'out' }));
  }

  tick(dt) {
    if (this.st === 0) { this.ct -= dt; if (this.ct <= 0) this.st = 1; return; }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt;
    const L = [...this.players.values()];
    for (const p of L) {
      if (p.state !== 'ok') continue;
      const running = !!(p.fl & 1), crouch = !!(p.fl & 2), moving = !!(p.fl & 16), hold = !!(p.fl & 8);
      if (!p.hidden && moving) this.noise(p.x, p.z, running ? 15 : crouch ? 1.6 : 5);
      // segurar E: gerador e reanimar
      if (hold && !p.hidden) {
        const g = this.gens.find(o => !o.on && this.near(p, o.pos[0], o.pos[1], 2.3));
        const used = this.gens.filter(o => o.on).length;
        if (g && this.fuseN > used) {
          g.p = Math.min(1, g.p + dt / 5);
          this.noise(p.x, p.z, 16);
          if (g.p >= 1) { g.on = true; this.noise(p.x, p.z, 40); this.checkOpen(); }
        }
        const down = L.find(o => o.state === 'down' && this.near(p, o.x, o.z, 2));
        if (down) {
          down.revive += dt / 3;
          if (down.revive >= 1) { down.state = 'ok'; down.revive = 0; }
        }
      }
      // saiu pela porta
      if (this.open && this.near(p, this.map.exit[0], this.map.exit[1], 2.2)) { p.state = 'out'; this.checkEnd(); }
    }
    this.stepCreature(dt, L);
    this.checkEnd();
  }

  stepCreature(dt, L) {
    const cr = this.cr, m = this.map;
    cr.cool = Math.max(0, cr.cool - dt);
    const rage = this.gens.filter(g => g.on).length * 0.06;
    const K = this.lv.sp * (L.length <= 1 ? 0.94 : 1) * (1 + rage);
    // quem ela enxerga
    let seen = null, sd = 1e9;
    if (cr.cool <= 0) {
      for (const p of L) {
        if (p.state !== 'ok') continue;
        const d = Math.hypot(p.x - cr.x, p.z - cr.z);
        if (p.hidden) continue;
        const range = (p.fl & 4 ? 19 : 11) * (p.fl & 2 ? 0.7 : 1);
        if (d < range && d < sd && lineOfSight(m, cr.x, cr.z, p.x, p.z)) { seen = p; sd = d; }
      }
    }
    if (seen) { cr.mode = 'chase'; cr.target = seen.id; cr.last = [seen.x, seen.z]; cr.lastT = this.t; cr.repath = 0; }
    else if (cr.mode === 'chase' && this.t - cr.lastT > 3.5) { cr.mode = 'hunt'; cr.dest = cr.last; cr.repath = 0; }
    let dest = null, speed = 2.1;
    if (cr.mode === 'chase') { dest = cr.last; speed = 4.55; }
    else if (cr.mode === 'hunt') {
      dest = cr.dest; speed = 3.2;
      if (dest && Math.hypot(cr.x - dest[0], cr.z - dest[1]) < 1.4) { cr.mode = 'wander'; cr.dest = null; }
    }
    if (cr.mode === 'wander') {
      cr.roam -= dt;
      if (!cr.dest || cr.roam <= 0 || Math.hypot(cr.x - cr.dest[0], cr.z - cr.dest[1]) < 1.6) {
        // de vez em quando ela vagueia para perto de alguém: ficar parado num canto não é seguro para sempre
        const vivos = L.filter(p => p.state === 'ok');
        const s = m.roomSpots[Math.floor(Math.random() * m.roomSpots.length)];
        if (vivos.length && Math.random() < 0.3) {
          const a = vivos[Math.floor(Math.random() * vivos.length)];
          cr.dest = [a.x, a.z];
        } else cr.dest = [(s[0] + 0.5) * CELL, (s[1] + 0.5) * CELL];
        cr.roam = 25;
        cr.repath = 0;
      }
      dest = cr.dest;
    }
    speed *= K;
    cr.speed = speed;
    cr.repath -= dt;
    if (cr.repath <= 0 && dest) { cr.wp = nextStep(m, cr.x, cr.z, dest[0], dest[1]); cr.repath = 0.35; }
    if (cr.wp) {
      const dx = cr.wp[0] - cr.x, dz = cr.wp[1] - cr.z, d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const st = Math.min(d, speed * dt);
        moveGrid(m, cr, dx / d * st, dz / d * st, 0.3);
        const want = Math.atan2(dx, dz);
        let a = want - cr.yaw;
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        cr.yaw += clamp(a, -7 * dt, 7 * dt);
      }
      if (d < 0.3) cr.repath = 0;
    }
    // ataque
    if (cr.cool <= 0) {
      for (const p of L) {
        if (p.state !== 'ok' || p.hidden) continue;
        if (Math.hypot(p.x - cr.x, p.z - cr.z) < 1.15) {
          p.state = 'down';
          p.revive = 0;
          cr.cool = 6;
          cr.mode = 'wander';
          cr.dest = null;
          cr.repath = 0;
          break;
        }
      }
    }
  }

  resultFor(id) {
    return { win: !!(this.players.get(id) && this.players.get(id).state === 'out'), t: r2(this.t), rows: (this.rows || []).map(r => ({ name: r.name, out: r.out, me: r.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.ultimasaida ||= { tries: 0, esc: 0 });
    st.tries++;
    if (this.players.get(id) && this.players.get(id).state === 'out') st.esc++;
  }

  mine(id) {
    const p = this.players.get(id);
    return p ? { s: p.state, h: p.hidden ? 1 : 0 } : null;
  }

  snap() {
    const cr = this.cr;
    return {
      m: 1, g: 'sa', sd: this.seed, st: this.st, ct: r2(this.ct), tl: r2(this.t), fu: this.fuseN, op: this.open ? 1 : 0,
      it: this.fuses.map(f => (f.got ? 0 : [r2(f.pos[0]), r2(f.pos[1])])),
      ge: this.gens.map(g => [r2(g.pos[0]), r2(g.pos[1]), g.on ? 1 : 0, r2(g.p)]),
      cr: [r2(cr.x), r2(cr.z), r2(cr.yaw), { wander: 0, hunt: 1, chase: 2 }[cr.mode], r2(cr.speed)],
      ps: [...this.players.values()].map(p => [p.i, r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), p.fl, { ok: 0, down: 1, out: 2 }[p.state], p.hidden ? 1 : 0, r2(p.revive)]),
    };
  }
}
