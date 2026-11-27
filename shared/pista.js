// Pista Quente: circuitos, física dos carros, bots e a corrida. Roda no servidor; o jogador usa a mesma física no próprio carro.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;

export const LAP_MAX = 5;
export const RACE_COLORS = ['#ff2f92', '#3df2ff', '#ffb02e', '#8cff4d', '#f5f5f5', '#7a5cff', '#ff4b2b', '#20242c'];
export const RACE_CARS = {
  hatch: { name: 'Hatch Turbo', short: 'Hatch', type: 'hatch', max: 46, accel: 13, turn: 1.62, grip: 5.2 },
  gt: { name: 'Esportivo GT', short: 'GT', type: 'gt', max: 52, accel: 12.5, turn: 1.46, grip: 4.5 },
  hyper: { name: 'Hiperesportivo V12', short: 'V12', type: 'hyper', max: 58, accel: 14.5, turn: 1.34, grip: 3.9 },
  suv: { name: 'SUV Urbano', short: 'SUV', type: 'suv', max: 43, accel: 11, turn: 1.5, grip: 5.4 },
};
// grip: quanto da curva o bot ousa fazer; brake: quanto ele confia na freada; line: quanto usa a linha por dentro;
// drift: derrapa nas curvas fechadas para carregar turbo; wob: erro de traçado (metros)
const LEVELS = {
  facil: { grip: 0.7, brake: 12, line: 0.45, drift: false, nitro: 0.3, wob: 2, top: 0.8 },
  normal: { grip: 0.9, brake: 19, line: 0.85, drift: true, nitro: 0.8, wob: 0.6, top: 0.94 },
  dificil: { grip: 1, brake: 24, line: 1, drift: true, nitro: 1, wob: 0, top: 1 },
};
const BOT_NAMES = ['Tonho Nitro', 'Zé Marcha', 'Dona Cida', 'Parafuso', 'Bigode', 'Tia Neide', 'Biela', 'Maricota'];

export const TRACKS = {
  neon: {
    name: 'Centro Neon', sub: 'Avenidas largas e um atalho de terra no meio do retorno.', theme: 'neon', width: 11,
    pts: [[-170, -100], [-60, -110], [60, -100], [170, -110], [205, -60], [170, -10], [70, -5], [40, 35], [75, 75], [170, 85], [195, 130], [150, 160], [-60, 150], [-150, 160], [-205, 110], [-170, 50], [-100, 30], [-110, -20], [-190, -40]],
    cuts: [{ w: 4, pts: [[112, -6], [100, 36], [112, 80]] }],
  },
  porto: {
    name: 'Porto Velho', sub: 'Curvas fechadas entre contêineres e um atalho pelo pátio, no fim de tarde.', theme: 'porto', width: 9.5,
    pts: [[-150, -120], [40, -130], [150, -100], [150, -30], [60, -20], [60, 40], [160, 50], [170, 130], [60, 150], [-30, 100], [-120, 140], [-190, 90], [-120, 30], [-190, -40]],
    cuts: [{ w: 3.8, pts: [[118, -26], [108, 12], [118, 47]] }],
  },
  serra: {
    name: 'Serra Alta', sub: 'Sobe e desce pela mata, com um atalho estreito.', theme: 'serra', width: 9.5,
    pts: [[0, -170], [110, -150], [190, -90], [120, -40], [190, 20], [130, 90], [40, 50], [-20, 110], [60, 170], [-60, 190], [-170, 120], [-100, 50], [-190, -10], [-130, -110]],
    cuts: [{ w: 3.5, pts: [[92, 72], [62, 112], [34, 142]] }],
  },
};
export const TRACK_IDS = Object.keys(TRACKS);

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

const cache = {};
export function trackOf(id) {
  const def = TRACKS[id] || TRACKS.neon;
  const key = TRACKS[id] ? id : 'neon';
  if (cache[key]) return cache[key];
  const P = def.pts, n = P.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const steps = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5));
    for (let j = 0; j < steps; j++) { const t = j / steps; raw.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]); }
  }
  // reamostra de 4 em 4 metros
  const S = [];
  let acc = 0;
  S.push({ x: raw[0][0], z: raw[0][1] });
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let sx = a[0], sz = a[1];
    while (acc + d >= 4) {
      const k = (4 - acc) / d;
      sx += (b[0] - sx) * k; sz += (b[1] - sz) * k;
      S.push({ x: sx, z: sz });
      d -= 4 - acc;
      acc = 0;
    }
    acc += d;
  }
  const N = S.length;
  for (let i = 0; i < N; i++) {
    const a = S[(i + N - 1) % N], b = S[(i + 1) % N];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    S[i].tx = tx / l; S[i].tz = tz / l;
    S[i].nx = tz / l; S[i].nz = -tx / l;   // normal apontando para um dos lados da pista
    S[i].yaw = Math.atan2(tx, tz);
  }
  // a largada fica na reta mais longa: o grid inteiro vem antes da linha e a primeira curva demora
  const turn = i => { let d = S[(i + 1) % N].yaw - S[i].yaw; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return Math.abs(d); };
  let start = 0, least = 1e9;
  for (let i = 0; i < N; i++) {
    let sum = 0;
    for (let k = -12; k < 22; k++) sum += turn((i + k + N) % N);
    if (sum < least) { least = sum; start = i; }
  }
  const R = [...S.slice(start), ...S.slice(0, start)];
  return (cache[key] = { id: key, ...def, S: R, N, length: N * 4 });
}

// amostra mais perto de um ponto; com dica, procura só em volta dela
export function nearest(tr, x, z, hint = -1) {
  const { S, N } = tr;
  let best = 0, bd = 1e18;
  const scan = i => { const s = S[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = i; } };
  if (hint >= 0) for (let k = -40; k <= 40; k++) scan((hint + k + N) % N);
  else for (let i = 0; i < N; i++) scan(i);
  return best;
}

function inCut(tr, x, z) {
  for (const c of tr.cuts) {
    for (let i = 0; i + 1 < c.pts.length; i++) {
      const [ax, az] = c.pts[i], [bx, bz] = c.pts[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) <= c.w) return true;
    }
  }
  return false;
}

// lado da pista onde o carro pode estar: na faixa principal ou no atalho
export function onTrack(tr, x, z, hint) {
  const i = nearest(tr, x, z, hint);
  const s = tr.S[i];
  const off = Math.hypot(x - s.x, z - s.z);
  if (off <= tr.width - 1) return { ok: true, i, cut: false };
  if (inCut(tr, x, z)) return { ok: true, i, cut: true };
  return { ok: false, i, cut: false };
}

export function newCar(tr, slot, def, name) {
  const back = (tr.N - 3 - Math.floor(slot / 2) * 3) % tr.N;
  const s = tr.S[back];
  const side = slot % 2 ? 3.2 : -3.2;
  return { x: s.x + s.nx * side, z: s.z + s.nz * side, yaw: s.yaw, vx: 0, vz: 0, nitro: 30, i: back, def, name, drift: false, boost: false, cut: false, spd: 0, hit: 0 };
}

// física de um carro: inp = { t: acelerar (-1 a 1), s: virar (1 = esquerda), d: derrapar, b: turbo }
export function stepCar(tr, c, inp, dt) {
  const D = RACE_CARS[c.def] || RACE_CARS.hatch;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let fwd = c.vx * fx + c.vz * fz;
  const boosting = inp.b && c.nitro > 0 && inp.t >= 0;
  const maxS = D.max * (boosting ? 1.28 : 1) * (c.cut ? 0.72 : 1);
  const rate = inp.s * D.turn * Math.min(1, Math.abs(fwd) / 11) * (1 - 0.32 * Math.min(1, Math.abs(fwd) / D.max)) * (inp.d ? 1.42 : 1) * (fwd < -0.5 ? -1 : 1);
  c.yaw += rate * dt;
  if (c.yaw > Math.PI) c.yaw -= TAU; else if (c.yaw < -Math.PI) c.yaw += TAU;
  const nx = Math.sin(c.yaw), nz = Math.cos(c.yaw), rx = nz, rz = -nx;
  fwd = c.vx * nx + c.vz * nz;
  let lat = c.vx * rx + c.vz * rz;
  if (inp.t > 0) fwd += D.accel * inp.t * (1 - 0.72 * Math.max(0, fwd) / maxS) * dt;
  else if (inp.t < 0) fwd += (fwd > 1 ? 32 : 11) * inp.t * dt;
  else fwd -= fwd * 0.28 * dt;
  fwd -= fwd * 0.05 * dt;
  if (boosting) { fwd += 22 * dt; c.nitro = Math.max(0, c.nitro - 30 * dt); }
  if (fwd > maxS) fwd += (maxS - fwd) * Math.min(1, 2.5 * dt);
  if (fwd < -15) fwd = -15;
  lat *= Math.exp(-(inp.d ? 1.15 : D.grip) * dt);
  c.drift = !!inp.d && Math.abs(lat) > 2.6 && Math.abs(fwd) > 9;
  if (c.drift) c.nitro = Math.min(100, c.nitro + 18 * dt);
  c.boost = boosting;
  c.vx = nx * fwd + rx * lat;
  c.vz = nz * fwd + rz * lat;
  const px = c.x, pz = c.z;
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  // barreira: desliza ao longo dela, perdendo velocidade
  let st = onTrack(tr, c.x, c.z, c.i);
  c.hit = 0;
  if (!st.ok) {
    if (c.cut) {
      // saindo do atalho pelo lado: volta para onde estava
      const onlyX = onTrack(tr, c.x, pz, c.i).ok, onlyZ = onTrack(tr, px, c.z, c.i).ok;
      c.hit = Math.hypot(c.vx, c.vz) * 0.5;
      if (onlyX) { c.z = pz; c.vz *= 0.35; } else if (onlyZ) { c.x = px; c.vx *= 0.35; } else { c.x = px; c.z = pz; c.vx *= 0.3; c.vz *= 0.3; }
    } else {
      // muro: encostou de lado, só raspa; bateu de frente, para
      const s = tr.S[st.i];
      let ox = c.x - s.x, oz = c.z - s.z;
      const off = Math.hypot(ox, oz) || 1;
      ox /= off; oz /= off;
      const into = c.vx * ox + c.vz * oz;
      c.x = s.x + ox * (tr.width - 1.02);
      c.z = s.z + oz * (tr.width - 1.02);
      if (into > 0) { c.vx -= ox * into * 1.2; c.vz -= oz * into * 1.2; c.hit = into; }
      const rub = Math.exp(-dt * (0.5 + Math.max(0, into) * 0.1));
      c.vx *= rub; c.vz *= rub;
    }
    st = onTrack(tr, c.x, c.z, c.i);
  }
  c.i = st.i;
  c.cut = st.cut;
  c.spd = Math.hypot(c.vx, c.vz);
}

// dois carros que se encostam se empurram
export function bump(a, b, moveB = true) {
  const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
  if (d > 2.5 || d < 0.01) return false;
  const nx = dx / d, nz = dz / d, push = (2.5 - d) * (moveB ? 0.5 : 1);
  a.x += nx * push; a.z += nz * push;
  if (moveB) { b.x -= nx * push; b.z -= nz * push; }
  const rel = (a.vx - (b.vx || 0)) * nx + (a.vz - (b.vz || 0)) * nz;
  if (rel < 0) { a.vx -= nx * rel * 0.55; a.vz -= nz * rel * 0.55; if (moveB) { b.vx += nx * rel * 0.55; b.vz += nz * rel * 0.55; } }
  return true;
}

export class PistaWorld {
  static MAX = 8;
  static cleanCfg(c = {}) {
    return {
      track: TRACKS[c.track] ? c.track : 'neon',
      laps: clamp(Math.round(+c.laps) || 3, 1, LAP_MAX),
      bots: clamp(Math.round(+c.bots), 0, 7) || 0,
      level: LEVELS[c.level] ? c.level : 'normal',
    };
  }
  static cleanPick(p = {}) {
    return { car: p && RACE_CARS[p.car] ? p.car : 'hatch', color: p && RACE_COLORS.includes(p.color) ? p.color : RACE_COLORS[0] };
  }

  constructor(cfg, members) {
    this.cfg = cfg;
    this.tr = trackOf(cfg.track);
    this.st = 0; this.ct = 4; this.t = 0; this.endT = 0; this.done = false; this.firstFin = 0; this.finN = 0;
    const humans = members.map(m => ({ id: m.id, name: m.name, bot: false, def: (m.pick || {}).car || 'hatch', color: (m.pick || {}).color || RACE_COLORS[0] }));
    const free = Math.max(0, Math.min(cfg.bots, PistaWorld.MAX - humans.length));
    const defs = Object.keys(RACE_CARS);
    const bots = Array.from({ length: free }, (_, i) => ({ id: 'bot' + i, name: BOT_NAMES[i % BOT_NAMES.length] + ' [BOT]', bot: true, def: defs[i % defs.length], color: RACE_COLORS[(i + 1) % RACE_COLORS.length] }));
    // os bots largam na frente: ir buscando é a graça
    this.cars = [...bots, ...humans].map((e, slot) => {
      const c = newCar(this.tr, slot, e.def, e.name);
      return { ...c, id: e.id, bot: e.bot, color: e.color, rp: -(this.tr.N - c.i) % this.tr.N, lap: 0, pos: slot + 1, fin: 0, lapStart: 0, best: 0, lane: (Math.random() - 0.5) * this.tr.width * 0.9, slip: 0.96 + Math.random() * 0.07, inp: { t: 0, s: 0, d: false, b: false } };
    });
    this.by = new Map(this.cars.map(c => [c.id, c]));
    this.n = 0;
  }

  initFor(id) {
    const c = this.by.get(id);
    return { track: this.cfg.track, laps: this.cfg.laps, me: this.cars.indexOf(c), x: c.x, z: c.z, yaw: c.yaw, def: c.def, color: c.color, cars: this.carInfo() };
  }
  carInfo() { return this.cars.map(c => [c.name, c.def, c.color, c.bot ? 1 : 0]); }

  removePlayer(id) {
    const c = this.by.get(id);
    if (c) { c.gone = true; c.vx = c.vz = 0; }
    if (!this.done && this.cars.every(x => x.bot || x.gone)) this.finish();
  }

  input(id, p) {
    const c = this.by.get(id);
    if (!c || c.fin || this.st !== 1) return;
    const [x, z, yaw, vx, vz, fl] = p;
    if (![x, z, yaw, vx, vz].every(Number.isFinite)) return;
    c.x = x; c.z = z; c.yaw = yaw; c.vx = vx; c.vz = vz;
    c.drift = !!(fl & 1); c.boost = !!(fl & 2); c.spd = Math.hypot(vx, vz);
    c.fresh = true;
  }
  action() {}

  // Piloto dos bots: faz a linha de corrida (por dentro das curvas), calcula a freada pela curva que vem,
  // derrapa nas curvas fechadas para carregar o turbo, solta o turbo nas retas e desvia de carro lento.
  botDrive(c, dt) {
    const L = LEVELS[this.cfg.level], tr = this.tr, D = RACE_CARS[c.def], S = tr.S, N = tr.N;
    const spd = Math.max(0, c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw));
    const bend = k => { let d = S[(c.i + k + 2 + N) % N].yaw - S[(c.i + k - 2 + N) % N].yaw; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d / 16; };
    // a velocidade que dá para fazer cada trecho à frente, e se ainda dá tempo de frear até lá
    let want = D.max * L.top * (c.boost ? 1.28 : 1), sharp = 0, ahead = 0;
    for (let k = 1; k <= 26; k++) {
      const kap = Math.abs(bend(k));
      if (k <= 12) sharp = Math.max(sharp, kap);
      if (k <= 18) ahead = Math.max(ahead, kap);
      const vCurve = L.grip * D.turn / (kap + 0.32 * D.turn / D.max);
      want = Math.min(want, Math.sqrt(vCurve * vCurve + 2 * L.brake * Math.max(0, k * 4 - 4)));
    }
    // quem está atrás do primeiro jogador acelera um pouco, quem está muito na frente segura (corrida disputada)
    want *= c.rub || 1;
    // linha de corrida: mira o lado de dentro da curva que vem
    const look = Math.max(3, Math.round((7 + spd * 0.42) / 4));
    let bsum = 0;
    for (let k = look; k <= look + 6; k++) bsum += bend(k);
    let off = clamp(bsum / 7 * 130 * L.line, -1, 1) * (tr.width - 2.8) + Math.sin(this.t * 0.6 + c.slip * 40) * L.wob;
    // carro mais lento logo à frente: passa pelo outro lado
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    let dodge = 0;
    for (const o of this.cars) {
      if (o === c || o.gone || o.fin) continue;
      const rx = o.x - c.x, rz = o.z - c.z, along = rx * fx + rz * fz, side = rx * fz - rz * fx;
      if (along > 0 && along < 10 && Math.abs(side) < 2.6 && (o.spd || 0) < spd - 1) dodge = side > 0 ? -3.2 : 3.2;
    }
    c.dodge = (c.dodge || 0) + (dodge - (c.dodge || 0)) * Math.min(1, dt * 3);
    off = clamp(off + c.dodge, -(tr.width - 2), tr.width - 2);
    const a = S[(c.i + look) % N];
    let diff = Math.atan2(a.x + a.nx * off - c.x, a.z + a.nz * off - c.z) - c.yaw;
    if (diff > Math.PI) diff -= TAU; else if (diff < -Math.PI) diff += TAU;
    c.inp.s = clamp(diff * 2.6, -1, 1);
    c.inp.t = spd < want - 1 ? 1 : spd > want + 2.5 ? -1 : 0.25;
    c.inp.d = L.drift && sharp > 0.032 && spd > 20 && spd < want + 6;
    c.inp.b = c.nitro > 12 && ahead < 0.01 && spd > 14 && (L.nitro >= 1 || Math.sin(this.t + c.slip * 20) < L.nitro * 2 - 1);
    c.stuck = spd < 3 ? (c.stuck || 0) + dt : 0;
    if (c.stuck > 5) {
      const p = S[(c.i + 2) % N];
      c.x = p.x; c.z = p.z; c.yaw = p.yaw; c.vx = c.vz = 0; c.stuck = 0; c.rev = 0;
    } else if (c.stuck > 1.1) c.rev = 1;
    if (c.rev > 0) {
      c.rev -= dt;
      c.inp.t = -1; c.inp.s = -c.inp.s; c.inp.d = false; c.inp.b = false;
    }
    stepCar(tr, c, c.inp, dt);
  }

  progress(c) {
    const { N } = this.tr;
    const st = nearest(this.tr, c.x, c.z, c.pi ?? c.i);
    const prev = c.pi ?? c.i;
    let d = st - prev;
    if (d > N / 2) d -= N; else if (d < -N / 2) d += N;
    if (Math.abs(d) < N / 4) c.rp += d;
    c.pi = st;
    c.wrong = d < 0;
    const lap = Math.floor(c.rp / N);
    if (lap > c.lap && lap >= 1) {
      const lt = this.t - c.lapStart;
      c.lapStart = this.t;
      c.best = c.best ? Math.min(c.best, lt) : lt;
      c.lap = lap;
      if (lap >= this.cfg.laps && !c.fin) {
        c.fin = this.t;
        this.finN++;
        if (!c.bot && !this.firstFin) this.firstFin = this.t;
      }
    }
  }

  tick(dt) {
    if (this.st === 0) {
      this.ct -= dt;
      if (this.ct <= 0) { this.st = 1; this.t = 0; }
      return;
    }
    if (this.st === 2) { this.endT -= dt; return; }
    this.t += dt;
    const lead = Math.max(...this.cars.filter(c => !c.bot && !c.gone).map(c => c.rp), -1e9);
    if (lead > -1e9) for (const c of this.cars) if (c.bot) c.rub = clamp(1 + (lead - c.rp) * 4 / 1500, 0.94, 1.05);
    for (let left = dt; left > 1e-4; left -= 1 / 40) {
      const h = Math.min(1 / 40, left);
      for (const c of this.cars) {
        if (!c.bot) continue;
        if (c.fin) { c.vx *= 0.97; c.vz *= 0.97; c.x += c.vx * h; c.z += c.vz * h; c.spd = Math.hypot(c.vx, c.vz); } else this.botDrive(c, h);
      }
    }
    // bots se empurram entre si e desviam de quem está dirigindo
    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      if (!a.bot) continue;
      for (let j = i + 1; j < this.cars.length; j++) { const b = this.cars[j]; if (b.bot) bump(a, b); else if (!b.gone) bump(a, b, false); }
    }
    for (const c of this.cars) if (!c.gone && !c.fin) this.progress(c);
    const order = [...this.cars].sort((a, b) => (b.fin ? 1e9 - b.fin : b.rp) - (a.fin ? 1e9 - a.fin : a.rp));
    order.forEach((c, i) => { c.pos = i + 1; });
    const humans = this.cars.filter(c => !c.bot && !c.gone);
    if (humans.length && humans.every(c => c.fin)) this.finish();
    else if (this.firstFin && this.t - this.firstFin > 30) this.finish();
    else if (this.t > 900) this.finish();
  }

  finish() {
    if (this.done) return;
    this.st = 2;
    this.done = true;
    this.endT = 14;
    const order = [...this.cars].sort((a, b) => (b.fin ? 1e9 - b.fin : b.rp) - (a.fin ? 1e9 - a.fin : a.rp));
    this.result = order.map(c => ({ id: c.id, name: c.name, bot: c.bot, t: c.fin ? r2(c.fin) : 0, best: c.best ? r2(c.best) : 0 }));
  }

  resultFor(id) {
    const i = this.result.findIndex(x => x.id === id);
    const me = this.result[i] || {};
    return { pos: i + 1, best: me.best || 0, record: !!me.record, rows: this.result.map(x => ({ name: x.name, bot: x.bot, t: x.t, me: x.id === id })) };
  }

  applyStats(S, id) {
    const st = (S.pistaquente ||= { races: 0, wins: 0, best: {} });
    const i = this.result.findIndex(x => x.id === id);
    st.races++;
    if (i === 0) st.wins++;
    const me = this.result[i];
    if (me && me.best && (!st.best[this.cfg.track] || me.best < st.best[this.cfg.track])) { st.best[this.cfg.track] = me.best; me.record = true; }
  }

  snap() {
    this.n++;
    const s = {
      m: 1, g: 'pq', tk: this.cfg.track, st: this.st, ct: r2(this.ct), tl: r2(this.t), lp: this.cfg.laps,
      c: this.cars.map(c => [r2(c.x), r2(c.z), r2(c.yaw), r2(c.spd), (c.drift ? 1 : 0) | (c.boost ? 2 : 0) | (c.fin ? 4 : 0) | (c.gone ? 8 : 0), c.lap, c.pos]),
    };
    if (this.n % 10 === 1) s.i = this.carInfo();
    return s;
  }
}
