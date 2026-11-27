// Craque 26: futebol 11 contra 11. Física, regras e inteligência dos jogadores.
// Roda igual no navegador (contra o bot) e no servidor (X1 online, onde o servidor é o juiz).
// Eixos: o campo vai de x = -HL a x = +HL e de z = -HW a z = +HW. O time 0 ataca para +x e o time 1 para -x.

export const HL = 52.5, HW = 34, GHW = 3.66, GH = 2.44, GD = 2.3, BOX_L = 16.5, BOX_HW = 20.16, SIX_L = 5.5, SIX_HW = 9.16, PEN_D = 11, CIRCLE_R = 9.15, BALL_R = 0.17;
export const ST = { SET: 0, PLAY: 1, GOAL: 2, END: 3, HALF: 4 };
export const ANIM = { NORMAL: 0, SLIDE: 1, FALL: 2, KICK: 3, DIVE_L: 4, CELEB: 5, THROW: 6, HOLD: 7, DIVE_R: 8 };
export const GOAL_TIME = 7.2;
export const MATCH_MINS = [4, 6, 10];

// times e seleções são todos inventados: [camisa, calção, meião]
export const TEAMS = [
  { id: 'ipes', name: 'Ipês FC', abbr: 'IPE', home: ['#f2c230', '#1d7a3e', '#f2c230'], away: ['#ffffff', '#1d7a3e', '#ffffff'] },
  { id: 'tubaroes', name: 'Tubarões do Sul', abbr: 'TUB', home: ['#1565c0', '#f4f6fa', '#1565c0'], away: ['#f4f6fa', '#1565c0', '#f4f6fa'] },
  { id: 'leoes', name: 'Leões da Serra', abbr: 'LEO', home: ['#d32f2f', '#17181c', '#d32f2f'], away: ['#17181c', '#d32f2f', '#17181c'] },
  { id: 'estrela', name: 'Estrela do Norte', abbr: 'EST', home: ['#f4f6fa', '#6a2bd1', '#f4f6fa'], away: ['#6a2bd1', '#f4f6fa', '#6a2bd1'] },
  { id: 'cometa', name: 'Cometa AC', abbr: 'COM', home: ['#00b8d4', '#101820', '#00b8d4'], away: ['#101820', '#00b8d4', '#101820'] },
  { id: 'trovao', name: 'Trovão EC', abbr: 'TRO', home: ['#7b2ff0', '#f2c230', '#7b2ff0'], away: ['#f2c230', '#7b2ff0', '#f2c230'] },
  { id: 'araras', name: 'Araras United', abbr: 'ARA', home: ['#2e9e4f', '#d32f2f', '#2e9e4f'], away: ['#d32f2f', '#2e9e4f', '#d32f2f'] },
  { id: 'fornalha', name: 'Fornalha SC', abbr: 'FOR', home: ['#ff6d00', '#22252b', '#ff6d00'], away: ['#22252b', '#ff6d00', '#22252b'] },
];
const GK_KITS = [['#e6e337', '#22252b', '#e6e337'], ['#2ad1a4', '#22252b', '#2ad1a4']];
const SURNAMES = ['Silva', 'Souza', 'Rocha', 'Lima', 'Neves', 'Barros', 'Prado', 'Moura', 'Dias', 'Teles', 'Freitas', 'Ramos', 'Pires', 'Vidal', 'Campos', 'Xavier', 'Nunes', 'Galvão', 'Sales', 'Coelho', 'Duarte', 'Paiva', 'Brito', 'Falcão', 'Aragão', 'Peixoto', 'Bastos', 'Queiroz', 'Valente', 'Serra', 'Macedo', 'Tavares', 'Lacerda', 'Assis', 'Guedes', 'Rangel', 'Cunha'];

const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const colorGap = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

// uniformes da partida: se as camisas forem parecidas, o visitante usa a reserva
export function kitsFor(a, b) {
  const A = TEAMS[a] || TEAMS[0], B = TEAMS[b] || TEAMS[1];
  const clash = a === b || colorGap(A.home[0], B.home[0]) < 150;
  return [{ line: A.home, gk: GK_KITS[0] }, { line: clash ? B.away : B.home, gk: GK_KITS[1] }];
}

// u: -1 no próprio gol até +1 no gol adversário. v: -1 a +1 no lado do campo.
const FORM = [
  [-0.97, 0, 'GOL', 1], [-0.56, -0.74, 'LE', 2], [-0.66, -0.27, 'ZAG', 2], [-0.66, 0.27, 'ZAG', 2], [-0.56, 0.74, 'LD', 2],
  [-0.3, -0.44, 'MC', 3], [-0.38, 0, 'VOL', 3], [-0.3, 0.44, 'MC', 3],
  [0.0, -0.74, 'PE', 4], [0.06, 0, 'ATA', 4], [0.0, 0.74, 'PD', 4],
];
const LIMITS = { 1: [-1, -0.7], 2: [-0.9, 0.42], 3: [-0.72, 0.72], 4: [-0.38, 0.93] };

export const LEVELS = {
  time: { name: 'Companheiros', think: 0.24, acc: 0.03, press: 1, steal: 0.95, slide: 0.012, shotErr: 0.035, shotRange: 24, gkReact: 0.18, gkSave: 0.88, speed: 1.03 },
  facil: { name: 'Amador', think: 0.42, acc: 0.09, press: 1, steal: 0.28, slide: 0.006, shotErr: 0.095, shotRange: 19, gkReact: 0.36, gkSave: 0.62, speed: 0.92 },
  normal: { name: 'Profissional', think: 0.28, acc: 0.045, press: 1, steal: 0.48, slide: 0.01, shotErr: 0.06, shotRange: 23, gkReact: 0.26, gkSave: 0.76, speed: 0.98 },
  dificil: { name: 'Lenda', think: 0.18, acc: 0.022, press: 2, steal: 0.8, slide: 0.016, shotErr: 0.036, shotRange: 27, gkReact: 0.18, gkSave: 0.87, speed: 1.02 },
};

const JOG = 5.5, SPRINT = 8.3, BALL_K = 0.93, GRAV = 9.81, ROLL = 3.7, ROLL_DRAG = 0.05, AIR_DRAG = 0.09;
const J_FULL = 0.6, K_FULL = 0.8;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a = 1, b = 0) => (a > b ? b + Math.random() * (a - b) : a + Math.random() * (b - a));

export function speedFor(p, sprint, hasBall) {
  const low = clamp(p.stamina / 26, 0.55, 1);
  const top = sprint && p.stamina > 1 ? JOG + (SPRINT - JOG) * low : JOG;
  return top * (hasBall ? BALL_K : 1) * (p.speedK || 1);
}

export function movePlayer(p, wx, wz, dt, accel = 17) {
  const dx = wx - p.vx, dz = wz - p.vz, dv = Math.hypot(dx, dz), mx = accel * dt;
  if (dv > mx) { p.vx += dx / dv * mx; p.vz += dz / dv * mx; } else { p.vx = wx; p.vz = wz; }
  p.x = clamp(p.x + p.vx * dt, -HL - 5, HL + 5);
  p.z = clamp(p.z + p.vz * dt, -HW - 5, HW + 5);
  const s = Math.hypot(p.vx, p.vz);
  if (s > 0.25) {
    let d = Math.atan2(p.vx, p.vz) - p.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    p.yaw += clamp(d, -11 * dt, 11 * dt);
  }
  return s;
}

// movimento do jogador controlado: o mesmo aqui e na previsão do X1 online
export function moveControlled(p, mx, mz, sprint, hasBall, dt) {
  const l = Math.hypot(mx, mz);
  if (l > 1) { mx /= l; mz /= l; }
  const running = sprint && l > 0.15;
  const sp = speedFor(p, running, hasBall);
  movePlayer(p, mx * sp, mz * sp, dt, hasBall ? 14 : 18);
  p.stamina = clamp(p.stamina + (running ? -10 : 6.5) * dt, 0, 100);
}

// para onde a bola vai com o jogador que está com ela
export function dribblePos(p) {
  const s = Math.hypot(p.vx, p.vz);
  const touch = 0.5 + (s / SPRINT) * 0.42 * (0.5 + 0.5 * Math.sin(p.x * 1.15 + p.z * 1.15));
  return [p.x + Math.sin(p.yaw) * touch, p.z + Math.cos(p.yaw) * touch];
}

export class CraqueCore {
  constructor({ names = ['Você', 'Bot'], teams = [0, 1], bots = [false, true], level = 'normal', mins = 6 } = {}) {
    this.names = names;
    this.teamIdx = teams;
    this.botFlags = bots;
    this.levelKey = LEVELS[level] ? level : 'normal';
    this.mins = MATCH_MINS.includes(mins) ? mins : 6;
    this.autoRestart = true;
    this.t = 0;
    this.resetMatch();
  }

  // pontos fracos que o navegador e o servidor trocam
  fx() {}
  emit() {}

  resetMatch() {
    this.kits = kitsFor(this.teamIdx[0], this.teamIdx[1]);
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: -1, lastKick: -1, kind: '', shot: false, pen: false };
    this.players = [];
    this.T = [0, 1].map(t => {
      const lvl = LEVELS[this.botFlags[t] ? this.levelKey : 'time'];
      return {
        t, dir: t === 0 ? 1 : -1, lvl, human: !this.botFlags[t], ctrl: 9 + t * 11, name: this.names[t],
        pj: false, pk: false, jT: 0, kT: 0, buffer: '', bufT: 0, passTo: -1, passT: 0, switchCd: 0, aimX: t === 0 ? 1 : -1, aimZ: 0,
        chasers: [], lineU: 1, shots: 0, target: 0, passes: 0, passOk: 0, fouls: 0, tackles: 0, poss: 0, saves: 0, mx: 0, mz: 0, sprint: false,
      };
    });
    for (let t = 0; t < 2; t++) {
      const seedA = this.teamIdx[t] * 7 + 3;
      for (let n = 0; n < 11; n++) {
        const F = FORM[n];
        const p = {
          i: t * 11 + n, team: t, n, role: F[3], pos: F[2], u: F[0], v: F[1], num: [1, 6, 4, 3, 2, 5, 8, 10, 11, 9, 7][n],
          name: SURNAMES[(seedA + n * 11) % SURNAMES.length], speedK: this.T[t].lvl.speed,
          x: 0, z: 0, vx: 0, vz: 0, yaw: t === 0 ? Math.PI / 2 : -Math.PI / 2, stamina: 100, stun: 0, slide: 0, sdx: 0, sdz: 0, noTouch: 0, holdT: 0, gkHold: 0,
          aiT: rand(0.3), tx: 0, tz: 0, run: false, kickT: 0, anim: 0, off: false, recvT: 0, celeb: false, dive: 0, diveS: 0, reactT: 0, saveCd: 0, blockCd: 0, headCd: 0, sx: 0, sz: 0,
        };
        this.players.push(p);
      }
    }
    this.score = [0, 0];
    this.clock = 0;
    this.half = 1;
    this.goals = [];
    this.state = ST.SET;
    this.set = null;
    this.goalT = 0; this.goalTeam = -1; this.goalAt = 0; this.goalBy = '';
    this.endT = 0; this.halfT = 0; this.winner = -1;
    this.msg = ''; this.msgC = '#fff'; this.msgT = 0;
    this.poss = 0;
    this.thinkT = 0;
    this.pred = [];
    for (const p of this.players) { const a = this.kickoffPos(p, 0); p.x = a[0]; p.z = a[1]; p.tx = p.x; p.tz = p.z; }
    this.startSet('kickoff', Math.random() < 0.5 ? 0 : 1, 0, 0);
    this.firstKick = this.set ? this.set.team : 0;
    if (this.set) for (const p of this.players) { p.x = p.sx; p.z = p.sz; }
  }

  say(text, color = '#fff', secs = 2.4) { this.msg = text; this.msgC = color; this.msgT = secs; }
  hasBall(p) { return this.ball.owner === p.i; }
  isCtrl(p) { const T = this.T[p.team]; return T.human && T.ctrl === p.i; }
  gk(t) { return this.players[t * 11]; }
  teamPlayers(t) { return this.players.slice(t * 11, t * 11 + 11); }

  kickoffPos(p, kickTeam) {
    const T = this.T[p.team];
    const kicking = p.team === kickTeam;
    let u = p.role === 1 ? -0.97 : Math.min(p.u * 0.9 - 0.02, -0.04), v = p.v;
    if (p.role === 4 && p.v !== 0) { u = -0.03; v = p.v * 0.82; }
    if (p.pos === 'ATA') { u = kicking ? -0.008 : -0.13; v = 0; }
    if (kicking && p.pos === 'VOL') { u = -0.1; v = -0.08; }
    if (!kicking && p.role === 3) u = Math.min(u, -0.2);
    return [u * HL * T.dir, v * HW * T.dir];
  }

  // ------------------------------------------------------------ bola parada
  startSet(type, team, x, z) {
    const b = this.ball;
    b.owner = -1; b.x = x; b.z = z; b.y = BALL_R; b.vx = 0; b.vy = 0; b.vz = 0; b.shot = false; b.pen = false; b.kind = '';
    this.state = ST.SET;
    for (const p of this.players) { p.stun = 0; p.slide = 0; p.dive = 0; p.gkHold = 0; p.off = false; p.recvT = 0; p.celeb = false; p.kickT = 0; p.reactT = 0; p.noTouch = 0; p.anim = ANIM.NORMAL; }
    for (const T of this.T) { T.jT = 0; T.kT = 0; T.buffer = ''; T.passTo = -1; }
    const T = this.T[team];
    let taker = null;
    const others = this.teamPlayers(team);
    if (type === 'goalkick') taker = this.gk(team);
    else if (type === 'kickoff') taker = others.find(p => p.pos === 'ATA');
    else if (type === 'penalty') taker = others.find(p => p.pos === 'ATA');
    else {
      let bd = 1e9;
      for (const p of others) {
        if (p.role === 1) continue;
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < bd) { bd = d; taker = p; }
      }
    }
    this.set = { type, team, x, z, taker: taker.i, t: 0, ready: false, wall: [] };
    const goalU = T.dir * HL;
    T.aimX = goalU - x; T.aimZ = -z;
    if (type === 'throw') { T.aimX = T.dir * 0.6; T.aimZ = -Math.sign(z); }
    const al = Math.hypot(T.aimX, T.aimZ) || 1;
    T.aimX /= al; T.aimZ /= al;
    if (T.human) T.ctrl = taker.i;
    this.computeSetTargets();
    this.fx('whistle');
    const SAY = { throw: 'LATERAL', corner: 'ESCANTEIO', goalkick: 'TIRO DE META', freekick: 'FALTA', penalty: 'PÊNALTI!', kickoff: '' };
    if (SAY[type]) this.say(SAY[type], type === 'penalty' ? '#ffd166' : '#fff', 2);
  }

  computeSetTargets() {
    const S = this.set;
    const atk = this.T[S.team];
    const keepOut = (p, r) => {
      const dx = p.sx - S.x, dz = p.sz - S.z, d = Math.hypot(dx, dz) || 1;
      if (d < r) { p.sx = S.x + dx / d * r; p.sz = S.z + dz / d * r; }
    };
    for (const p of this.players) { const a = this.shapeTarget(p, S.x, S.z, p.team === S.team); p.sx = a[0]; p.sz = a[1]; }
    if (S.type === 'kickoff') {
      for (const p of this.players) { const a = this.kickoffPos(p, S.team); p.sx = a[0]; p.sz = a[1]; }
    } else if (S.type === 'corner') {
      const slots = [[0.86, 0.02], [0.9, 0.2], [0.9, -0.2], [0.8, 0.12], [0.8, -0.12], [0.7, 0]];
      const pick = this.teamPlayers(S.team).filter(p => p.role >= 3 && p.i !== S.taker).slice(0, slots.length);
      pick.forEach((p, k) => { p.sx = slots[k][0] * HL * atk.dir; p.sz = slots[k][1] * HW; });
      const mark = this.teamPlayers(1 - S.team).filter(p => p.role > 1);
      mark.forEach((p, k) => {
        const q = pick[k];
        if (q) { p.sx = q.sx + atk.dir * 0.9; p.sz = q.sz + (k % 2 ? 0.9 : -0.9); } else { p.sx = atk.dir * 0.68 * HL; p.sz = (k - 8) * 6; }
      });
    } else if (S.type === 'goalkick') {
      for (const p of this.teamPlayers(1 - S.team)) if (Math.abs(p.sx) > HL - BOX_L - 1 && Math.abs(p.sz) < BOX_HW + 1) p.sx = Math.sign(p.sx) * (HL - BOX_L - 2);
    } else if (S.type === 'freekick') {
      const toGoalX = atk.dir * HL - S.x, toGoalZ = -S.z, dg = Math.hypot(toGoalX, toGoalZ);
      for (const p of this.teamPlayers(1 - S.team)) keepOut(p, CIRCLE_R);
      if (dg < 34) {
        // barreira entre a bola e o gol
        const nx = toGoalX / dg, nz = toGoalZ / dg;
        const wall = this.teamPlayers(1 - S.team).filter(p => p.role > 1).sort((a, b) => Math.hypot(a.sx - S.x, a.sz - S.z) - Math.hypot(b.sx - S.x, b.sz - S.z)).slice(0, dg < 22 ? 4 : 3);
        wall.forEach((p, k) => { const o = k - (wall.length - 1) / 2; p.sx = S.x + nx * CIRCLE_R - nz * o * 0.8; p.sz = S.z + nz * CIRCLE_R + nx * o * 0.8; S.wall.push(p.i); });
      }
    } else if (S.type === 'penalty') {
      const line = atk.dir * (HL - BOX_L - 1.5);
      for (const p of this.players) {
        if (p.i === S.taker) continue;
        if (p.role === 1 && p.team !== S.team) { p.sx = atk.dir * (HL - 0.1); p.sz = 0; continue; }
        if (p.role === 1) continue;
        p.sx = line - atk.dir * rand(0, 12);
        p.sz = clamp(p.sz, -26, 26);
      }
    } else if (S.type === 'throw') {
      for (const p of this.teamPlayers(1 - S.team)) keepOut(p, 4);
      const near = this.teamPlayers(S.team).filter(p => p.role > 1 && p.i !== S.taker).sort((a, b) => Math.hypot(a.sx - S.x, a.sz - S.z) - Math.hypot(b.sx - S.x, b.sz - S.z)).slice(0, 2);
      near.forEach((p, k) => { p.sx = clamp(S.x + atk.dir * (k ? -9 : 8), -HL + 3, HL - 3); p.sz = S.z - Math.sign(S.z) * (7 + k * 3); });
    }
    if (S.type === 'kickoff' || S.type === 'corner') for (const p of this.teamPlayers(1 - S.team)) keepOut(p, CIRCLE_R + 0.3);
    // quem cobra: atrás da bola, olhando para o alvo
    const tk = this.players[S.taker];
    if (S.type === 'throw') { tk.sx = S.x; tk.sz = Math.sign(S.z) * (HW + 0.35); } else { tk.sx = S.x - atk.aimX * 0.85; tk.sz = S.z - atk.aimZ * 0.85; }
  }

  // alguém bateu a bola parada: o jogo volta a correr
  endSet() {
    this.state = ST.PLAY;
    this.set = null;
    for (const p of this.players) p.noTouch = Math.max(p.noTouch, 0);
  }

  takerStep(dt) {
    const S = this.set;
    S.t += dt;
    const tk = this.players[S.taker];
    const T = this.T[S.team];
    const tdist = Math.hypot(tk.x - tk.sx, tk.z - tk.sz);
    if (!S.ready && (S.t > 1.7 || (tdist < 0.6 && S.t > 0.5))) {
      S.ready = true;
      S.readyAt = S.t;
      tk.x = tk.sx; tk.z = tk.sz; tk.vx = 0; tk.vz = 0;
      this.ball.owner = tk.i;
      this.fx('whistleShort');
    }
    if (!S.ready) return;
    // bot, ou jogador parado por tempo demais: bate sozinho
    const wait = T.human ? (S.type === 'penalty' ? 20 : 12) : (S.type === 'kickoff' ? 0.5 : 1.05 / (T.lvl.think < 0.2 ? 1.2 : 1));
    if (S.t - S.readyAt > wait) this.aiSetKick(tk);
  }

  // ------------------------------------------------------------ chutes e passes
  kickBall(p, vx, vy, vz, kind) {
    const b = this.ball;
    const T = this.T[p.team];
    b.owner = -1;
    b.vx = vx; b.vy = vy; b.vz = vz;
    if (kind !== 'head') b.y = BALL_R;
    b.lastTouch = p.team;
    b.lastKick = p.i;
    b.kind = kind;
    b.shot = kind === 'shot' || kind === 'head';
    b.pen = false;
    p.noTouch = 0.32;
    p.kickT = 0.32;
    p.anim = ANIM.KICK;
    p.yaw = Math.atan2(vx, vz);
    if (kind === 'pass' || kind === 'long') { T.passes++; this.markOffside(p); }
    this.fx('kick', Math.hypot(vx, vy, vz));
  }

  markOffside(p) {
    const T = this.T[p.team];
    for (const q of this.players) q.off = false;
    const us = this.players.filter(q => q.team !== p.team).map(q => q.x * T.dir).sort((a, b) => b - a);
    const line = us[1];
    const bu = this.ball.x * T.dir;
    for (const q of this.teamPlayers(p.team)) {
      if (q === p) continue;
      const u = q.x * T.dir;
      if (u > 0.5 && u > line + 0.4 && u > bu + 0.4) q.off = true;
    }
  }

  // nota de uma opção de passe na direção pedida
  bestTarget(p, dx, dz, lofted, strict) {
    const T = this.T[p.team];
    let best = null, bs = -1e9;
    const opp = this.teamPlayers(1 - p.team);
    for (const q of this.teamPlayers(p.team)) {
      if (q === p || q.stun > 0 || q.slide > 0) continue;
      const rx = q.x - p.x, rz = q.z - p.z, d = Math.hypot(rx, rz);
      if (d < (lofted ? 12 : 2.5) || d > (lofted ? 62 : 44)) continue;
      const dot = (rx * dx + rz * dz) / d;
      if (strict && dot < 0.42) continue;
      let lane = 6;
      for (const o of opp) {
        const ox = o.x - p.x, oz = o.z - p.z;
        const k = clamp((ox * rx + oz * rz) / (d * d), 0, 1);
        lane = Math.min(lane, Math.hypot(ox - rx * k, oz - rz * k));
      }
      const fwd = (rx * T.dir) / 30;
      let s = dot * 2.4 - d / (lofted ? 60 : 26) + (lofted ? 0 : Math.min(lane, 5) * 0.62 - (lane < 1.4 ? 2.4 : 0)) + fwd * 0.9;
      if (this.pressureOn(q) < 2) s -= 1;
      if (q.role === 1) s -= 1.6;
      const u = q.x * T.dir;
      if (u > T.lineU + 0.2 && u > p.x * T.dir) s -= 3.5;
      if (s > bs) { bs = s; best = q; best.laneNow = lane; }
    }
    return best;
  }

  groundPass(p, q, err) {
    const T = this.T[p.team];
    const d0 = Math.hypot(q.x - p.x, q.z - p.z);
    const lead = clamp(d0 / 16, 0.1, 1.1);
    const tx = clamp(q.x + q.vx * lead, -HL + 0.8, HL - 0.8), tz = clamp(q.z + q.vz * lead, -HW + 0.8, HW - 0.8);
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const v = Math.min(29, Math.sqrt(9 * 9 + 2 * (ROLL + 0.55) * d));
    const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * err * 2;
    this.kickBall(p, Math.sin(a) * v, 0, Math.cos(a) * v, 'pass');
    this.aimPassAt(T, q);
  }

  longPass(p, q, err) {
    const T = this.T[p.team];
    const d0 = Math.hypot(q.x - p.x, q.z - p.z);
    const air = clamp(d0 / 17, 0.85, 2.5);
    const tx = clamp(q.x + q.vx * air * 0.8, -HL + 1.5, HL - 1.5), tz = clamp(q.z + q.vz * air * 0.8, -HW + 1.5, HW - 1.5);
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const k = 1 / Math.exp(-AIR_DRAG * air * 0.5);
    const v = (d / air) * k * (0.97 + (Math.random() - 0.5) * err * 3);
    const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * err * 1.6;
    this.kickBall(p, Math.sin(a) * v, GRAV * air / 2, Math.cos(a) * v, 'long');
    this.aimPassAt(T, q);
  }

  aimPassAt(T, q) {
    T.passTo = q.i;
    T.passT = 3.2;
    q.recvT = 3.2;
    if (T.human) { T.ctrl = q.i; T.switchCd = 0.5; }
  }

  // passe do jogador: J rápido é rasteiro, J segurado é lançamento
  doPass(p, power, dx, dz) {
    const T = this.T[p.team];
    const lofted = power >= 0.28;
    let l = Math.hypot(dx, dz);
    const typed = l > 0.2;
    if (!typed) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); l = 1; }
    dx /= l; dz /= l;
    const q = this.bestTarget(p, dx, dz, lofted, typed) || this.bestTarget(p, dx, dz, false, typed) || this.bestTarget(p, dx, dz, false, false);
    const press = this.pressureOn(p);
    const err = (T.human ? 0.012 : T.lvl.acc) + (press < 2.5 ? 0.025 : 0) + (Math.hypot(p.vx, p.vz) > JOG + 1 ? 0.012 : 0);
    if (!q) {
      // sem companheiro nessa direção: bola no espaço
      const v = lofted ? 13 + power * 12 : 13;
      this.kickBall(p, dx * v, lofted ? 6 + power * 4 : 0, dz * v, 'pass');
      return;
    }
    if (lofted) this.longPass(p, q, err); else this.groundPass(p, q, err);
  }

  // chute: K segurado dá força. Sobe demais se passar do ponto
  doShot(p, power, aimLat) {
    const T = this.T[p.team];
    const gx = T.dir * HL;
    power = clamp(power, 0.12, 1);
    const gk = this.gk(1 - p.team);
    const dist = Math.hypot(gx - p.x, p.z);
    let zT;
    if (Math.abs(aimLat) > 0.25) zT = Math.sign(aimLat) * GHW * (0.62 + Math.min(0.26, Math.abs(aimLat) * 0.26));
    else zT = (gk.z >= 0 ? -1 : 1) * GHW * 0.5 * (T.human ? 0.8 : 1);
    const faceX = Math.sin(p.yaw), faceZ = Math.cos(p.yaw);
    const dx0 = gx - p.x, dz0 = zT - p.z, d0 = Math.hypot(dx0, dz0) || 1;
    const off = 1 - clamp((faceX * dx0 + faceZ * dz0) / d0, -1, 1);
    const press = this.pressureOn(p);
    const base = T.human ? 0.016 : T.lvl.shotErr;
    const err = base + 0.05 * power * power * power + dist * 0.0009 + off * 0.03 + (press < 1.8 ? 0.028 : 0) + (Math.hypot(p.vx, p.vz) > JOG + 1 ? 0.012 : 0);
    const speed = 15 + 17.5 * power;
    const a = Math.atan2(dx0, dz0) + (Math.random() - 0.5) * err * 2;
    const air = d0 / (speed * 0.95);
    let h = 0.3 + 2.15 * Math.pow(power, 2.6) + Math.random() * 0.5 * power;
    if (power > 0.93) h += (power - 0.93) * 18 * Math.random();
    const vy = power < 0.3 ? 0.4 : clamp((h - BALL_R + 0.5 * GRAV * air * air) / air, 0, 14);
    this.kickBall(p, Math.sin(a) * speed, vy, Math.cos(a) * speed, 'shot');
    T.shots++;
    this.fx('shoot', speed);
    this.emit('hit', p.team);
    for (const o of this.players) o.off = false;
  }

  pressureOn(p) {
    let m = 99;
    for (const o of this.teamPlayers(1 - p.team)) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < m) m = d; }
    return m;
  }

  startSlide(p, dx, dz) {
    const l = Math.hypot(dx, dz);
    if (l < 0.1) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); } else { dx /= l; dz /= l; }
    p.slide = 0.6;
    p.sdx = dx; p.sdz = dz;
    p.yaw = Math.atan2(dx, dz);
    p.anim = ANIM.SLIDE;
    p.stamina = Math.max(0, p.stamina - 4);
    this.fx('slide');
  }

  // ------------------------------------------------------------ passo do jogo
  step(dt, inputs) {
    this.t += dt;
    if (this.msgT > 0) this.msgT -= dt;
    const st = this.state;
    for (const p of this.players) {
      p.noTouch = Math.max(0, p.noTouch - dt); p.kickT = Math.max(0, p.kickT - dt); p.recvT = Math.max(0, p.recvT - dt);
      p.saveCd = Math.max(0, p.saveCd - dt); p.blockCd = Math.max(0, p.blockCd - dt); p.headCd = Math.max(0, p.headCd - dt);
    }
    if (st === ST.END) {
      this.endT -= dt;
      this.relax(dt);
      this.stepBall(dt);
      if (this.endT <= 0 && this.autoRestart) this.resetMatch();
      return;
    }
    if (st === ST.HALF) {
      this.halfT -= dt;
      this.relax(dt);
      if (this.halfT <= 0) { this.half = 2; this.clock = 45 * 60; for (const p of this.players) p.stamina = Math.min(100, p.stamina + 40); this.startSet('kickoff', 1 - this.firstKick, 0, 0); for (const p of this.players) { p.x = p.sx; p.z = p.sz; } }
      return;
    }
    if (st === ST.GOAL) {
      this.goalT -= dt;
      this.relax(dt);
      this.stepBall(dt);
      if (this.goalT <= 0) { this.startSet('kickoff', 1 - this.goalTeam, 0, 0); for (const p of this.players) { p.x = p.sx; p.z = p.sz; } }
      return;
    }
    if (st === ST.PLAY) {
      const prevClock = this.clock;
      this.clock += dt * (90 * 60) / (this.mins * 60);
      const endHalf = this.half === 1 ? 45 * 60 : 90 * 60;
      if (prevClock < endHalf && this.clock >= endHalf) {
        this.clock = endHalf;
        if (this.half === 1) { this.state = ST.HALF; this.halfT = 4; this.ball.owner = -1; this.fx('whistleEnd'); this.say('INTERVALO', '#fff', 3.6); return; }
        this.finish();
        return;
      }
      const owner = this.ball.owner >= 0 ? this.players[this.ball.owner].team : this.ball.lastTouch;
      if (owner >= 0) { this.poss = owner; this.T[owner].poss += dt; }
    }
    this.teamTick(dt);
    for (const T of this.T) if (T.human) this.humanInput(T, inputs ? inputs[T.t] : null, dt);
    if (this.state !== st && (this.state === ST.END || this.state === ST.GOAL)) return;
    if (this.state === ST.SET) this.takerStep(dt);
    for (const p of this.players) this.movePlayerStep(p, dt);
    this.separate(dt);
    if (this.state === ST.PLAY) this.contestBall(dt);
    this.stepBall(dt);
    if (this.state === ST.PLAY) this.checkTouches(dt);
    // apito de segurança se a bola parada travar
    if (this.state === ST.SET && this.set && this.set.t > 24) this.aiSetKick(this.players[this.set.taker]);
  }

  // parados ou comemorando (gol, intervalo, fim de jogo)
  relax(dt) {
    for (const p of this.players) {
      if (p.stun > 0) { p.stun -= dt; }
      p.slide = 0; p.dive = 0;
      if (p.anim !== ANIM.KICK || p.kickT <= 0) p.anim = ANIM.NORMAL;
      if (p.celeb) {
        p.anim = ANIM.CELEB;
        const T = this.T[p.team];
        const fx = T.dir * (HL - 3), fz = (p.z >= 0 ? 1 : -1) * (HW - 3);
        const d = Math.hypot(fx - p.x, fz - p.z);
        if (d > 1) movePlayer(p, (fx - p.x) / d * 7, (fz - p.z) / d * 7, dt); else movePlayer(p, 0, 0, dt);
        continue;
      }
      if (this.state === ST.GOAL && p.team === this.goalTeam && p.role >= 2) {
        const c = this.players.find(o => o.celeb);
        if (c) {
          const d = Math.hypot(c.x - p.x, c.z - p.z);
          if (d > 2.4) { movePlayer(p, (c.x - p.x) / d * 6, (c.z - p.z) / d * 6, dt); continue; }
        }
      }
      movePlayer(p, 0, 0, dt, 8);
    }
    this.separate(dt);
  }

  teamTick(dt) {
    for (const T of this.T) {
      T.switchCd = Math.max(0, T.switchCd - dt);
      if (T.passT > 0) { T.passT -= dt; if (T.passT <= 0) T.passTo = -1; }
    }
    this.thinkT -= dt;
    if (this.thinkT > 0) return;
    this.thinkT = 0.12;
    // linha de impedimento: o penúltimo adversário
    for (const T of this.T) {
      const us = this.players.filter(q => q.team !== T.t).map(q => q.x * T.dir).sort((a, b) => b - a);
      T.lineU = Math.max(0, us[1]);
    }
    const b = this.ball;
    // caminho previsto da bola solta
    this.pred.length = 0;
    if (b.owner < 0) {
      let x = b.x, y = b.y, z = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
      for (let i = 0; i < 16; i++) {
        const h = 0.16;
        if (y > BALL_R + 0.01 || vy > 0.01) { vy -= GRAV * h; y += vy * h; if (y < BALL_R) { y = BALL_R; vy = vy < -1.2 ? -vy * 0.55 : 0; vx *= 0.84; vz *= 0.84; } } else { const s = Math.hypot(vx, vz); const ns = Math.max(0, s - (ROLL + ROLL_DRAG * s) * h); if (s > 0) { vx *= ns / s; vz *= ns / s; } }
        x += vx * h; z += vz * h;
        this.pred.push([x, y, z, (i + 1) * h]);
      }
    }
    for (const T of this.T) {
      T.chasers = [];
      if (this.state !== ST.PLAY) continue;
      const list = this.teamPlayers(T.t).filter(p => p.role !== 1 && p.stun <= 0 && p.slide <= 0);
      if (b.owner >= 0 && this.players[b.owner].team === T.t) continue;
      if (b.owner >= 0) {
        const c = this.players[b.owner];
        if (c.gkHold > 0) continue;
        list.sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z));
        T.chasers = list.slice(0, T.lvl.press).map(p => ({ i: p.i, x: c.x + c.vx * 0.25, z: c.z + c.vz * 0.25 }));
      } else {
        const R = [];
        for (const p of list) {
          let tBest = 3.2, ix = b.x, iz = b.z;
          for (const a of this.pred) {
            if (a[1] > 2.1) continue;
            const reach = Math.hypot(a[0] - p.x, a[2] - p.z) / 7.2;
            if (reach <= a[3]) { tBest = a[3]; ix = a[0]; iz = a[2]; break; }
          }
          if (tBest === 3.2 && this.pred.length) { const l = this.pred[this.pred.length - 1]; ix = l[0]; iz = l[2]; tBest = 3.2 + Math.hypot(ix - p.x, iz - p.z) / 7.2; }
          R.push({ i: p.i, x: clamp(ix, -HL - 1, HL + 1), z: clamp(iz, -HW - 1, HW + 1), t: tBest });
        }
        R.sort((a, c) => a.t - c.t);
        T.chasers = R.slice(0, 2);
      }
    }
  }

  // ------------------------------------------------------------ comandos do jogador
  humanInput(T, inp, dt) {
    const b = this.ball;
    inp = inp || { mx: 0, mz: 0, sprint: false, j: false, k: false };
    T.mx = inp.mx; T.mz = inp.mz; T.sprint = !!inp.sprint;
    const jUp = inp.j && !T.pj, jDown = !inp.j && T.pj, kUp = inp.k && !T.pk, kDown = !inp.k && T.pk;
    T.pj = !!inp.j; T.pk = !!inp.k;
    if (T.bufT > 0) { T.bufT -= dt; if (T.bufT <= 0) T.buffer = ''; }
    const inSet = this.state === ST.SET;
    if (inSet) {
      const S = this.set;
      if (S.team !== T.t) return;
      T.ctrl = S.taker;
      const tk = this.players[S.taker];
      if (!S.ready) return;
      const l = Math.hypot(inp.mx, inp.mz);
      // mirar: o cobrador gira em volta da bola
      if (l > 0.2) {
        const allowed = S.type !== 'penalty';
        if (allowed) {
          T.aimX += (inp.mx / l - T.aimX) * Math.min(1, dt * 5);
          T.aimZ += (inp.mz / l - T.aimZ) * Math.min(1, dt * 5);
          const al = Math.hypot(T.aimX, T.aimZ) || 1;
          T.aimX /= al; T.aimZ /= al;
          if (S.type !== 'throw') { tk.sx = S.x - T.aimX * 0.85; tk.sz = S.z - T.aimZ * 0.85; tk.x = tk.sx; tk.z = tk.sz; }
          tk.yaw = Math.atan2(T.aimX, T.aimZ);
        }
      }
      if (jUp) { T.jT = 0.0001; T.kT = 0; }
      if (kUp) { T.kT = 0.0001; T.jT = 0; }
      if (T.jT > 0) { T.jT += dt; if (jDown) { const pw = clamp(T.jT / J_FULL, 0, 1); T.jT = 0; this.setKick(tk, 'J', pw, inp); } }
      if (T.kT > 0) { T.kT += dt; if (kDown) { const pw = clamp(T.kT / K_FULL, 0, 1); T.kT = 0; this.setKick(tk, 'K', pw, inp); } }
      return;
    }
    if (this.state !== ST.PLAY) return;
    // com a bola no time (menos com o goleiro nas mãos), quem está com ela é o seu jogador
    const owner = b.owner >= 0 ? this.players[b.owner] : null;
    if (owner && owner.team === T.t && owner.gkHold <= 0) T.ctrl = owner.i;
    const me = this.players[T.ctrl];
    if (me.role === 1 && !(owner === me)) this.switchTo(T, true);
    const mine = this.players[T.ctrl];
    if (owner === mine && mine.gkHold <= 0) {
      if (jUp) { T.jT = 0.0001; T.kT = 0; }
      if (kUp) { T.kT = 0.0001; T.jT = 0; }
      if (T.jT > 0) { T.jT += dt; if (jDown) { const pw = clamp(T.jT / J_FULL, 0, 1); T.jT = 0; this.doPass(mine, pw, inp.mx, inp.mz); } }
      if (T.kT > 0) { T.kT += dt; if (kDown) { const pw = clamp(T.kT / K_FULL, 0, 1); T.kT = 0; this.doShot(mine, pw, this.lateralAim(T, inp)); } }
      return;
    }
    T.jT = 0; T.kT = 0;
    if (mine.role === 1) return; // o goleiro repõe a bola sozinho
    const incoming = b.owner < 0 && (T.passTo === mine.i || Math.hypot(b.x - mine.x, b.z - mine.z) < 3.5) && Math.hypot(b.x - mine.x, b.z - mine.z) < 16;
    if (jUp) {
      if (incoming && !(owner && owner.team !== T.t)) { T.buffer = 'J'; T.bufT = 0.75; } else { this.switchTo(T, false); }
    }
    if (kUp) {
      if (incoming) { T.buffer = 'K'; T.bufT = 0.75; } else if (mine.slide <= 0 && mine.stun <= 0) this.startSlide(mine, inp.mx, inp.mz);
    }
    // troca automática quando outro jogador fica bem mais perto da bola
    if (T.switchCd <= 0 && (!owner || owner.team !== T.t) && T.passTo < 0) {
      const dm = Math.hypot(b.x - mine.x, b.z - mine.z);
      let best = null, bd = dm - 6;
      for (const q of this.teamPlayers(T.t)) {
        if (q.role === 1 || q === mine) continue;
        const d = Math.hypot(b.x - q.x, b.z - q.z);
        if (d < bd) { bd = d; best = q; }
      }
      if (best) { T.ctrl = best.i; T.switchCd = 1; }
    }
  }

  // W e S na tela viram mira para um lado ou outro do gol
  lateralAim(T, inp) { return inp.mz; }

  switchTo(T, silent) {
    const b = this.ball;
    let best = null, bd = 1e9;
    const cur = this.players[T.ctrl];
    for (const q of this.teamPlayers(T.t)) {
      if (q.role === 1 || (q === cur && !silent)) continue;
      const d = Math.hypot(b.x - q.x, b.z - q.z);
      if (d < bd) { bd = d; best = q; }
    }
    if (best) { T.ctrl = best.i; T.switchCd = 1.4; if (!silent) this.fx('switch'); }
  }

  setKick(p, which, power, inp) {
    const S = this.set;
    const T = this.T[p.team];
    const type = S.type;
    const dirX = T.aimX, dirZ = T.aimZ;
    this.ball.owner = -1;
    this.state = ST.PLAY;
    const wasType = type;
    this.set = { type: wasType, team: S.team };
    if (type === 'penalty') {
      this.doShot(p, which === 'K' ? power : 0.45, inp.mz);
      this.ball.pen = true;
    } else if (type === 'freekick' && which === 'K') {
      this.doShot(p, power, inp.mz);
    } else if (which === 'K' && (type === 'corner' || type === 'goalkick' || type === 'kickoff' || type === 'freekick' || type === 'throw')) {
      this.setLong(p, dirX, dirZ, type);
    } else if (type === 'throw') {
      this.doPass(p, 0, dirX, dirZ);
    } else this.doPass(p, power, dirX, dirZ);
    if (type === 'throw') this.throwFix(S.z);
    this.set = null;
    for (const q of this.players) if (q.i !== p.i && (type === 'throw' || type === 'corner' || type === 'goalkick' || type === 'kickoff')) q.off = false;
  }

  // o lateral sai das mãos, de dentro do campo e para dentro
  throwFix(sz) {
    const b = this.ball, s = Math.sign(sz) || 1;
    b.y = 1.8;
    b.z = s * (HW - 0.4);
    if (b.vz * s > -1.5) b.vz = -s * Math.max(1.5, Math.abs(b.vz));
  }

  setLong(p, dirX, dirZ, type) {
    const T = this.T[p.team];
    const q = type === 'corner' ? this.bestBoxTarget(p) : this.bestTarget(p, dirX, dirZ, true, false);
    if (q) this.longPass(p, q, 0.015);
    else this.kickBall(p, dirX * 22, 9, dirZ * 22, 'long');
    void T;
  }

  bestBoxTarget(p) {
    const T = this.T[p.team];
    let best = null, bs = -1e9;
    for (const q of this.teamPlayers(p.team)) {
      if (q === p || q.role < 2) continue;
      const u = q.x * T.dir;
      if (u < HL - BOX_L - 2) continue;
      const s = -Math.abs(q.z) * 0.1 + Math.random() * 2 + this.pressureOn(q) * 0.4;
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }

  aiSetKick(p) {
    const S = this.set;
    const T = this.T[S.team];
    const type = S.type;
    this.ball.owner = -1;
    this.state = ST.PLAY;
    this.set = { type, team: S.team };
    const fwdX = T.dir;
    if (type === 'penalty') {
      this.doShot(p, 0.55 + Math.random() * 0.25, Math.random() < 0.5 ? -1 : 1);
      this.ball.pen = true;
    } else if (type === 'corner') {
      const q = this.bestBoxTarget(p);
      if (q) this.longPass(p, q, T.lvl.acc); else this.kickBall(p, T.dir * 18, 8, -Math.sign(p.z) * 12, 'long');
    } else if (type === 'freekick' && Math.hypot(T.dir * HL - p.x, p.z) < 27) {
      this.doShot(p, 0.6 + Math.random() * 0.2, Math.random() < 0.5 ? -1 : 1);
    } else if (type === 'goalkick' && Math.random() < 0.45) {
      const q = this.bestTarget(p, fwdX, 0, true, false);
      if (q) this.longPass(p, q, T.lvl.acc); else this.kickBall(p, T.dir * 24, 9, 0, 'long');
    } else if (type === 'throw') {
      const q = this.bestTarget(p, fwdX * 0.5, -Math.sign(p.z), false, false);
      if (q) this.groundPass(p, q, T.lvl.acc); else this.kickBall(p, fwdX * 8, 2, -Math.sign(p.z) * 8, 'pass');
    } else {
      const q = this.bestTarget(p, fwdX, -p.z / HW * 0.5, false, false);
      if (q) this.groundPass(p, q, T.lvl.acc); else this.kickBall(p, fwdX * 14, 0, 0, 'pass');
    }
    if (type === 'throw') this.throwFix(S.z);
    this.set = null;
    if (['throw', 'corner', 'goalkick', 'kickoff'].includes(type)) for (const q of this.players) q.off = false;
  }

  // ------------------------------------------------------------ movimento de cada jogador
  movePlayerStep(p, dt) {
    const T = this.T[p.team];
    if (p.anim !== ANIM.SLIDE && p.anim !== ANIM.FALL && p.anim !== ANIM.DIVE_L && p.anim !== ANIM.DIVE_R) p.anim = p.kickT > 0 ? ANIM.KICK : ANIM.NORMAL;
    if (this.state === ST.SET) { this.setMove(p, T, dt); return; }
    if (p.stun > 0) {
      p.stun -= dt;
      movePlayer(p, 0, 0, dt, 9);
      if (p.stun <= 0) p.anim = ANIM.NORMAL;
      return;
    }
    if (p.slide > 0) {
      p.slide -= dt;
      const v = 4 + 8 * clamp(p.slide / 0.6, 0, 1);
      p.vx = p.sdx * v; p.vz = p.sdz * v;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, -HL - 5, HL + 5); p.z = clamp(p.z, -HW - 5, HW + 5);
      p.anim = ANIM.SLIDE;
      this.slideContact(p);
      if (p.slide <= 0) { p.stun = 0.42; p.anim = ANIM.FALL; }
      return;
    }
    if (p.dive > 0) {
      p.dive -= dt;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.vx *= Math.exp(-2.4 * dt); p.vz *= Math.exp(-2.4 * dt);
      if (p.dive <= 0) { p.stun = 0.5; p.anim = ANIM.FALL; }
      return;
    }
    const b = this.ball;
    if (p.role === 1) { this.gkBrain(p, T, dt); return; }
    if (this.isCtrl(p)) {
      const has = this.hasBall(p);
      if (!has && p.recvT > 0 && T.passTo === p.i && b.owner < 0 && Math.hypot(T.mx, T.mz) < 0.15) {
        this.runToBall(p, T, dt, true);
        return;
      }
      moveControlled(p, T.mx, T.mz, T.sprint, has, dt);
      if (has) p.holdT += dt;
      return;
    }
    if (this.hasBall(p)) { p.holdT += dt; this.aiCarrier(p, T, dt); return; }
    this.aiOffBall(p, T, dt);
  }

  setMove(p, T, dt) {
    const S = this.set;
    if (S.ready && p.i === S.taker) {
      movePlayer(p, 0, 0, dt);
      p.x = p.sx; p.z = p.sz; p.vx = 0; p.vz = 0;
      p.yaw = Math.atan2(T.aimX, T.aimZ);
      if (S.type === 'throw') p.anim = ANIM.THROW;
      return;
    }
    const dx = p.sx - p.x, dz = p.sz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.35) {
      movePlayer(p, 0, 0, dt);
      const bx = this.ball.x - p.x, bz = this.ball.z - p.z, a = Math.atan2(bx, bz);
      let df = a - p.yaw; df = Math.atan2(Math.sin(df), Math.cos(df));
      p.yaw += clamp(df, -5 * dt, 5 * dt);
      return;
    }
    const sp = Math.min(d * 2.2, p.i === S.taker ? 11 : 9.5);
    movePlayer(p, dx / d * sp, dz / d * sp, dt, 24);
  }

  runToBall(p, T, dt, sprint) {
    const b = this.ball;
    let tx = b.x, tz = b.z;
    if (b.owner < 0) {
      for (const a of this.pred) {
        if (a[1] > 2.1) continue;
        if (Math.hypot(a[0] - p.x, a[2] - p.z) / 7.2 <= a[3]) { tx = a[0]; tz = a[2]; break; }
      }
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.1) { movePlayer(p, 0, 0, dt); return; }
    const sp = speedFor(p, sprint && d > 3, false);
    movePlayer(p, dx / d * sp, dz / d * sp, dt);
  }

  // posição no esquema tático, conforme a bola
  shapeTarget(p, bx, bz, has) {
    const T = this.T[p.team];
    const bu = (bx * T.dir) / HL, bv = (bz * T.dir) / HW;
    if (p.role === 1) return [-T.dir * (HL - 1.5), clamp(bz * 0.08, -2, 2)];
    let u = p.u + bu * 0.62 + (has ? (p.role === 4 ? 0.3 : p.role === 3 ? 0.2 : 0.12) : -0.08);
    const lim = LIMITS[p.role];
    u = clamp(u, lim[0], lim[1]);
    if (has) { const lineU = (T.lineU - 0.7) / HL; if (u > lineU && u > 0.02) u = Math.max(0.02, lineU); }
    const wob = Math.sin(this.t * 0.35 + p.i * 2.1) * 0.02;
    const v = clamp(p.v * (has ? 1 : 0.74) + bv * (has ? 0.16 : 0.3) + wob, -0.94, 0.94);
    return [u * HL * T.dir, v * HW * T.dir];
  }

  aiOffBall(p, T, dt) {
    const b = this.ball;
    p.aiT -= dt;
    const c = T.chasers.find(a => a.i === p.i);
    // o companheiro que recebe o passe corre até a bola
    if (T.passTo === p.i && p.recvT > 0 && b.owner < 0) { this.runToBall(p, T, dt, true); return; }
    if (c) {
      // com um humano no time, os companheiros ajudam, mas sem disparar em cima da bola
      const ctrlNear = T.human && (() => { const me = this.players[T.ctrl]; return Math.hypot(me.x - b.x, me.z - b.z) < 12; })();
      const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
      const contain = ctrlNear && b.owner >= 0 ? 1.5 : 0;
      if (d > contain + 0.2) {
        const sp = speedFor(p, d > 3.5, false);
        const run = sp >= JOG + 0.5;
        movePlayer(p, dx / d * sp, dz / d * sp, dt);
        p.stamina = clamp(p.stamina + (run ? -8 : 7) * dt, 0, 100);
      } else movePlayer(p, 0, 0, dt);
      // carrinho de vez em quando, para quem está na cola
      if (b.owner >= 0 && d < 2.6 && d > 1.1 && !T.human && p.aiT <= 0) {
        p.aiT = T.lvl.think;
        if (Math.random() < T.lvl.slide) this.startSlide(p, dx, dz);
      } else if (p.aiT <= 0) p.aiT = T.lvl.think;
      return;
    }
    if (p.aiT <= 0) {
      p.aiT = T.lvl.think * (1 + Math.random());
      const has = this.poss === T.t;
      const a = this.shapeTarget(p, b.x, b.z, has);
      p.tx = a[0]; p.tz = a[1];
      if (!has && p.role <= 3) {
        // marca o atacante mais próximo, entre ele e o gol
        let best = null, bd = 13;
        for (const o of this.teamPlayers(1 - p.team)) {
          if (o.role < 3) continue;
          const d = Math.hypot(o.x - p.x, o.z - p.z);
          if (d < bd) { bd = d; best = o; }
        }
        if (best) { p.tx = p.tx * 0.5 + (best.x - T.dir * 2.2) * 0.5; p.tz = p.tz * 0.5 + best.z * 0.5; }
      }
    }
    const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.5) { movePlayer(p, 0, 0, dt, 10); p.stamina = clamp(p.stamina + 8 * dt, 0, 100); return; }
    const run = d > 9 && p.stamina > 25;
    const sp = run ? speedFor(p, true, false) : Math.min(speedFor(p, false, false), d * 1.3 + 0.5);
    movePlayer(p, dx / d * sp, dz / d * sp, dt);
    p.stamina = clamp(p.stamina + (run ? -6 : 7) * dt, 0, 100);
  }

  aiCarrier(p, T, dt) {
    const gx = T.dir * HL;
    p.aiT -= dt;
    const toX = gx - p.x, toZ = -p.z, dGoal = Math.hypot(toX, toZ);
    if (p.aiT <= 0) {
      p.aiT = T.lvl.think * (0.8 + Math.random() * 0.5);
      const near = this.pressureOn(p);
      const u = p.x * T.dir;
      // chutar
      if (p.holdT > 0.2 && dGoal < T.lvl.shotRange) {
        let block = 0;
        for (const o of this.teamPlayers(1 - p.team)) {
          if (o.role === 1) continue;
          const ox = o.x - p.x, oz = o.z - p.z;
          const k = clamp((ox * toX + oz * toZ) / (dGoal * dGoal), 0, 1);
          if (k > 0 && Math.hypot(ox - toX * k, oz - toZ * k) < 1.3) block++;
        }
        const angle = Math.abs(p.z) / Math.max(1, Math.abs(toX));
        const ch = (dGoal < 11 ? 0.85 : dGoal < 17 ? 0.55 : 0.22) * (block ? 0.28 : 1) * (angle > 1.6 ? 0.25 : 1);
        if (Math.random() < ch) {
          const pw = clamp(0.5 + dGoal / 45 + Math.random() * 0.14, 0.45, 0.9);
          this.doShot(p, pw, Math.random() < 0.5 ? -1 : 1);
          return;
        }
      }
      // cruzar da linha de fundo
      if (p.holdT > 0.25 && u > HL - 18 && Math.abs(p.z) > BOX_HW - 3 && Math.random() < 0.6) {
        const q = this.bestBoxTarget(p);
        if (q) { this.longPass(p, q, T.lvl.acc * 1.5); return; }
      }
      // passar
      if (p.holdT > 0.45) {
        const q = this.bestTarget(p, T.dir, 0, false, false);
        const under = near < 3.4;
        let want = under ? 0.5 : 0.09;
        if (q) {
          const gain = (q.x - p.x) * T.dir;
          if (q.laneNow < 1.5) want *= 0.25;
          if (gain > 10 && q.laneNow > 2) want += 0.18;
          if (gain < -4 && !under) want *= 0.4;
          if (Math.random() < want) { this.groundPass(p, q, T.lvl.acc + (under ? 0.02 : 0)); return; }
        }
        if (u < -HL * 0.4 && under && Math.random() < 0.3) {
          const l = this.bestTarget(p, T.dir, 0, true, false);
          if (l) { this.longPass(p, l, T.lvl.acc * 1.3); return; }
        }
      }
      // driblar: para o gol, desviando de quem está perto e das linhas laterais
      let dx = toX / dGoal, dz = toZ / dGoal;
      for (const o of this.teamPlayers(1 - p.team)) {
        const ox = p.x - o.x, oz = p.z - o.z, d = Math.hypot(ox, oz);
        if (d < 7 && d > 0.01) { const w = (7 - d) / 7 * 1.4; dx += ox / d * w; dz += oz / d * w; }
      }
      if (Math.abs(p.z) > HW - 6) dz -= Math.sign(p.z) * 1.5;
      const l = Math.hypot(dx, dz) || 1;
      p.tx = dx / l; p.tz = dz / l;
    }
    const sprint = p.stamina > 20 && this.pressureOn(p) > 2 && this.pressureOn(p) < 9;
    const sp = speedFor(p, sprint, true);
    movePlayer(p, p.tx * sp, p.tz * sp, dt, 13);
    p.stamina = clamp(p.stamina + (sprint ? -8 : 6) * dt, 0, 100);
  }

  // ------------------------------------------------------------ goleiro
  gkBrain(p, T, dt) {
    const b = this.ball;
    const lineX = -T.dir * HL;
    if (this.hasBall(p)) {
      movePlayer(p, 0, 0, dt);
      p.anim = ANIM.HOLD;
      p.gkHold -= dt;
      if (p.gkHold <= 0) this.gkDistribute(p, T);
      return;
    }
    // bola vindo para o gol?
    let threat = false, zc = 0, t = 0;
    if (b.owner < 0 && b.vx * T.dir < -5) {
      t = (lineX - b.x) / b.vx;
      if (t > 0 && t < 1.9) {
        zc = b.z + b.vz * t;
        const yc = b.y + b.vy * t - 0.5 * GRAV * t * t;
        if (Math.abs(zc) < GHW + 1.3 && yc < GH + 1.2) threat = true;
      }
    }
    if (threat && b.pen && !p.guess) p.guess = (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 3);
    if (!threat) { p.guess = 0; p.reactT = 0; }
    if (threat) {
      p.reactT += dt;
      if (b.pen && p.guess) zc = p.guess;
      if (p.reactT >= (b.pen ? 0.02 : T.lvl.gkReact)) {
        const dz = zc - p.z;
        const lineOff = p.x - lineX;
        if (Math.abs(dz) > 1.1 && t < 0.75) {
          // salto
          const sgn = Math.sign(dz);
          p.dive = 0.62;
          p.vz = sgn * clamp(Math.abs(dz) / Math.max(t, 0.25), 3, 9);
          p.vx = -T.dir * Math.min(lineOff, 1) * 0.5;
          p.yaw = T.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          // lado do salto em relação a quem olha para frente
          p.anim = sgn * T.dir > 0 ? ANIM.DIVE_L : ANIM.DIVE_R;
          return;
        }
        const sp = Math.min(8, Math.abs(dz) / Math.max(t, 0.05));
        movePlayer(p, -T.dir * 0.5, Math.sign(dz) * sp, dt, 40);
        return;
      }
    }
    // saída do gol e posição: na linha entre a bola e o centro do gol
    const bd = Math.hypot(b.x - lineX, b.z);
    const inBox = Math.abs(b.x - lineX) < BOX_L && Math.abs(b.z) < BOX_HW;
    if (inBox && b.owner < 0 && Math.hypot(b.vx, b.vz) < 14 && b.y < 2) {
      // bola solta na área: vai pegar se chegar antes dos outros
      const me = Math.hypot(b.x - p.x, b.z - p.z);
      let other = 99;
      for (const o of this.teamPlayers(1 - p.team)) other = Math.min(other, Math.hypot(b.x - o.x, b.z - o.z));
      if (me < other * 0.9 || me < 5) {
        const sp = speedFor(p, true, false);
        const d = me || 1;
        movePlayer(p, (b.x - p.x) / d * sp, (b.z - p.z) / d * sp, dt);
        return;
      }
    }
    if (b.owner >= 0 && this.players[b.owner].team !== p.team && inBox && bd < 8.5) {
      const c = this.players[b.owner];
      const d = Math.hypot(c.x - p.x, c.z - p.z) || 1;
      if (d < 3.2 && Math.random() < dt * 0.9) { this.startSlide(p, c.x - p.x, c.z - p.z); return; }
    }
    const out = clamp(1 + (45 - bd) * 0.08, 0.8, 5);
    const k = out / Math.max(bd, 1);
    const tx = lineX + (b.x - lineX) * k, tz = clamp(b.z * k * 1.25, -GHW * 0.82, GHW * 0.82);
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.15) {
      movePlayer(p, 0, 0, dt, 12);
      const a = Math.atan2(b.x - p.x, b.z - p.z);
      let df = a - p.yaw; df = Math.atan2(Math.sin(df), Math.cos(df));
      p.yaw += clamp(df, -6 * dt, 6 * dt);
      return;
    }
    const sp = Math.min(speedFor(p, d > 3, false), d * 4);
    movePlayer(p, dx / d * sp, dz / d * sp, dt, 22);
  }

  gkDistribute(p, T) {
    const near = this.pressureOn(p);
    const long = Math.random() < (near < 12 ? 0.5 : 0.22);
    const q = long ? this.bestTarget(p, T.dir, 0, true, false) : (this.bestTarget(p, T.dir, 0, false, false) || this.bestTarget(p, T.dir, 0, true, false));
    p.gkHold = 0;
    p.yaw = T.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (q) { if (long) this.longPass(p, q, 0.02); else this.groundPass(p, q, 0.02); } else this.kickBall(p, T.dir * 24, 9, 0, 'long');
    p.noTouch = 0.9;
  }

  // ------------------------------------------------------------ disputa da bola
  slideContact(p) {
    const b = this.ball;
    const T = this.T[p.team];
    if (b.owner === p.i) return;
    const c = b.owner >= 0 ? this.players[b.owner] : null;
    if (c && c.team === p.team) return;
    if (c && c.gkHold > 0) return;
    const db = Math.hypot(b.x - p.x, b.z - p.z);
    const hitBall = db < 1.25 && b.y < 0.9;
    const hitMan = c && Math.hypot(c.x - p.x, c.z - p.z) < 0.95;
    // de frente ou de lado o carrinho leva a bola; só por trás é que o juiz marca
    const behind = c ? Math.sin(c.yaw) * p.sdx + Math.cos(c.yaw) * p.sdz : 0;
    if (hitBall || (hitMan && behind <= 0.35)) {
      if (c) {
        if (hitMan && behind > 0.55 && Math.random() < 0.2) { this.foul(p, c); return; }
        c.stun = 0.55; c.anim = ANIM.FALL; c.noTouch = 0.6;
      }
      T.tackles++;
      b.owner = -1;
      const v = 7 + Math.random() * 5;
      b.vx = p.sdx * v + (Math.random() - 0.5) * 3; b.vz = p.sdz * v + (Math.random() - 0.5) * 3; b.vy = 0.5;
      b.lastTouch = p.team; b.lastKick = p.i; b.kind = 'tackle'; b.shot = false;
      p.noTouch = 0.28;
      for (const o of this.players) o.off = false;
      this.fx('kick', v);
    } else if (hitMan) this.foul(p, c);
  }

  foul(p, c) {
    if (this.state !== ST.PLAY) return;
    const T = this.T[p.team];
    T.fouls++;
    c.stun = 0.7; c.anim = ANIM.FALL;
    const at = this.T[c.team];
    const inBox = c.x * at.dir > HL - BOX_L && Math.abs(c.z) < BOX_HW;
    if (inBox) this.startSet('penalty', c.team, at.dir * (HL - PEN_D), 0);
    else this.startSet('freekick', c.team, clamp(c.x, -HL + 1, HL - 1), clamp(c.z, -HW + 1, HW - 1));
  }

  // quem está colado no dono da bola pode roubar
  contestBall(dt) {
    const b = this.ball;
    if (b.owner < 0) return;
    const c = this.players[b.owner];
    if (c.gkHold > 0 || c.holdT < 0.5) return;
    for (const q of this.teamPlayers(1 - c.team)) {
      if (q.stun > 0 || q.slide > 0 || q.role === 1) continue;
      const d = Math.hypot(b.x - q.x, b.z - q.z);
      if (d > 1.05) continue;
      const T = this.T[q.team];
      const vs = T.human && T.ctrl === q.i ? 1.5 : T.lvl.steal * (T.human ? 0.8 : 1);
      const fast = Math.hypot(c.vx, c.vz) > JOG + 1 ? 1.25 : 1;
      if (Math.random() < vs * fast * dt) {
        T.tackles++;
        b.owner = -1;
        b.lastTouch = q.team; b.lastKick = q.i; b.kind = 'tackle'; b.shot = false;
        const dx = q.x - c.x, dz = q.z - c.z, l = Math.hypot(dx, dz) || 1;
        b.vx = dx / l * 3 + q.vx * 0.5; b.vz = dz / l * 3 + q.vz * 0.5; b.vy = 0;
        c.noTouch = 0.55; c.stun = 0.18;
        q.noTouch = 0;
        this.fx('kick', 6);
        for (const o of this.players) o.off = false;
        return;
      }
    }
  }

  separate() {
    const P = this.players;
    for (let i = 0; i < P.length; i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const c = P[j];
        const dx = c.x - a.x;
        if (dx > 0.8 || dx < -0.8) continue;
        const dz = c.z - a.z;
        if (dz > 0.8 || dz < -0.8) continue;
        const d = Math.hypot(dx, dz);
        if (d >= 0.72 || d < 1e-4) continue;
        const f = (0.72 - d) / d * 0.5;
        const lockA = this.state === ST.SET && this.set && this.set.ready && a.i === this.set.taker;
        const lockC = this.state === ST.SET && this.set && this.set.ready && c.i === this.set.taker;
        if (!lockA) { a.x -= dx * f; a.z -= dz * f; }
        if (!lockC) { c.x += dx * f; c.z += dz * f; }
      }
    }
  }

  // ------------------------------------------------------------ bola
  stepBall(dt) {
    const b = this.ball;
    if (b.owner >= 0) {
      const p = this.players[b.owner];
      if (this.state === ST.SET && this.set && this.set.type === 'throw') { b.x = p.x; b.z = p.z; b.y = 2.25; b.vx = b.vy = b.vz = 0; return; }
      if (this.state === ST.SET && this.set) { b.x = this.set.x; b.z = this.set.z; b.y = BALL_R; b.vx = b.vy = b.vz = 0; return; }
      if (p.gkHold > 0) { b.x = p.x + Math.sin(p.yaw) * 0.32; b.z = p.z + Math.cos(p.yaw) * 0.32; b.y = 1.15; b.vx = b.vy = b.vz = 0; return; }
      const [x, z] = dribblePos(p);
      b.x = x; b.z = z; b.y = BALL_R; b.vx = p.vx; b.vz = p.vz; b.vy = 0;
      if (this.state === ST.PLAY) this.checkOut();
      return;
    }
    if (this.state === ST.SET) return;
    const speed = Math.hypot(b.vx, b.vy, b.vz);
    const n = Math.max(1, Math.ceil(speed * dt / 0.3));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      if (b.y > BALL_R + 0.005 || b.vy > 0.01) {
        b.vy -= GRAV * h;
        const k = Math.exp(-AIR_DRAG * h);
        b.vx *= k; b.vz *= k;
        b.y += b.vy * h;
        if (b.y <= BALL_R) {
          b.y = BALL_R;
          if (b.vy < -1.3) { b.vy = -b.vy * 0.56; b.vx *= 0.84; b.vz *= 0.84; if (Math.abs(b.vy) > 2) this.fx('bounce', Math.abs(b.vy)); } else b.vy = 0;
        }
      } else {
        const s = Math.hypot(b.vx, b.vz);
        const ns = Math.max(0, s - (ROLL + ROLL_DRAG * s) * h);
        if (s > 0) { b.vx *= ns / s; b.vz *= ns / s; }
      }
      const px = b.x;
      b.x += b.vx * h; b.z += b.vz * h;
      this.goalFrame(px);
      if (this.state === ST.PLAY && this.checkOut(px)) return;
    }
  }

  // traves, travessão e rede
  goalFrame() {
    const b = this.ball;
    for (const sx of [-HL, HL]) {
      for (const zp of [-GHW, GHW]) {
        const dx = b.x - sx, dz = b.z - zp, d = Math.hypot(dx, dz), r = 0.09 + BALL_R;
        if (d < r && b.y < GH + 0.08 && d > 1e-3) {
          const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz; b.x = sx + nx * r; b.z = zp + nz * r; this.fx('post', Math.abs(vn)); b.shot = false; }
        }
      }
      if (Math.abs(b.z) < GHW && Math.abs(b.x - sx) < 0.09 + BALL_R) {
        const dy = b.y - GH, dx = b.x - sx, d = Math.hypot(dx, dy), r = 0.09 + BALL_R;
        if (d < r && d > 1e-3) {
          const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; b.x = sx + nx * r; b.y = GH + ny * r; this.fx('post', Math.abs(vn)); b.shot = false; }
        }
      }
    }
    // dentro do gol, a rede segura
    if (this.state === ST.GOAL) {
      if (Math.abs(b.x) > HL) {
        const sx = Math.sign(b.x);
        if (Math.abs(b.x) > HL + GD - BALL_R) { b.x = sx * (HL + GD - BALL_R); b.vx *= -0.12; b.vz *= 0.3; b.vy *= 0.4; }
        if (Math.abs(b.z) > GHW - BALL_R) { b.z = Math.sign(b.z) * (GHW - BALL_R); b.vz *= -0.2; b.vx *= 0.4; }
        if (b.y > GH - BALL_R) { b.y = GH - BALL_R; b.vy *= -0.15; b.vx *= 0.5; }
      }
    }
  }

  // bola fora ou gol. Devolve true se o jogo parou
  checkOut() {
    const b = this.ball;
    if (Math.abs(b.x) > HL) {
      const side = Math.sign(b.x);        // +1: gol do time 1 (atacado pelo time 0)
      const atk = side > 0 ? 0 : 1;
      if (Math.abs(b.z) < GHW - 0.05 && b.y < GH - 0.05) {
        this.goal(atk);
        return true;
      }
      if (b.lastTouch === atk) {
        const def = 1 - atk;
        this.startSet('goalkick', def, side * (HL - 5.5), Math.sign(b.z || 1) * Math.min(Math.abs(b.z) * 0.3 + 2, SIX_HW - 1));
      } else {
        this.startSet('corner', atk, side * (HL - 0.4), Math.sign(b.z || 1) * (HW - 0.4));
      }
      return true;
    }
    if (Math.abs(b.z) > HW) {
      const team = b.lastTouch >= 0 ? 1 - b.lastTouch : 0;
      this.startSet('throw', team, clamp(b.x, -HL + 1, HL - 1), Math.sign(b.z) * HW);
      return true;
    }
    return false;
  }

  goal(team) {
    const b = this.ball;
    this.score[team]++;
    this.state = ST.GOAL;
    this.goalT = GOAL_TIME;
    this.goalTeam = team;
    this.goalAt = this.t;
    const by = b.lastKick >= 0 ? this.players[b.lastKick] : this.players[team * 11 + 9];
    const own = by.team !== team;
    const min = Math.min(90, Math.floor(this.clock / 60) + 1);
    this.goalBy = own ? `${by.name} (contra)` : by.name;
    this.goals.push([team, this.goalBy, min]);
    const c = own ? this.players[team * 11 + 9] : by;
    for (const p of this.players) { p.off = false; p.celeb = p === c; p.recvT = 0; p.slide = 0; p.dive = 0; }
    this.say('GOOOL!', '#ffe066', 3.2);
    this.fx('goal', team);
    this.emit('goal', team);
    b.owner = -1;
  }

  finish() {
    this.state = ST.END;
    this.endT = 12;
    this.ball.owner = -1;
    this.winner = this.score[0] > this.score[1] ? 0 : this.score[1] > this.score[0] ? 1 : -1;
    this.say('FIM DE JOGO', '#fff', 3.5);
    this.fx('whistleEnd');
    this.fx('end', this.winner);
    if (this.winner >= 0) { this.emit('win', this.winner); this.emit('lose', 1 - this.winner); }
  }

  // quem encostou na bola solta
  checkTouches(dt) {
    const b = this.ball;
    if (b.owner >= 0) return;
    const speed = Math.hypot(b.vx, b.vz);
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.stun > 0 || p.noTouch > 0 || p.slide > 0) continue;
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      if (d > 2.2) continue;
      // goleiro alcança com as mãos, dentro da própria área
      if (p.role === 1) {
        const T = this.T[p.team];
        const inBox = p.x * T.dir < -(HL - BOX_L) && Math.abs(p.z) < BOX_HW;
        const reach = (p.dive > 0 ? 1.75 : 1.2);
        const ballIn = b.x * T.dir < -(HL - BOX_L - 0.5) && Math.abs(b.z) < BOX_HW + 0.5;
        if (inBox && ballIn && d < reach && b.y < 2.75 && p.saveCd <= 0) { this.gkSave(p, T, d / reach, speed); if (b.owner >= 0 || this.state !== ST.PLAY || b.lastKick === p.i) return; }
        if (!inBox && d < 0.85 && b.y < 1.2 && d < bd) { bd = d; best = p; }
        continue;
      }
      if (b.y > 1.95) {
        if (b.y < 2.65 && d < 0.8 && p.headCd <= 0 && speed < 22) { this.header(p); return; }
        continue;
      }
      const reach = speed > 20 ? 0.62 : 0.9;
      if (d < reach && d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (speed > 22 && Math.random() > 0.35) {
      // bola forte demais: desvia em quem estava no caminho
      if (best.blockCd <= 0) {
        best.blockCd = 0.5;
        const k = 0.28 + Math.random() * 0.22;
        const a = Math.random() * 1.2 - 0.6;
        const vx = -b.vx * k, vz = -b.vz * k;
        b.vx = vx * Math.cos(a) - vz * Math.sin(a); b.vz = vx * Math.sin(a) + vz * Math.cos(a);
        b.vy = Math.abs(b.vy) * 0.4 + 1;
        b.lastTouch = best.team; b.lastKick = best.i; b.kind = 'block'; b.shot = false;
        for (const o of this.players) o.off = false;
        this.fx('kick', 10);
      }
      return;
    }
    this.takeBall(best);
    void dt;
  }

  takeBall(p) {
    const b = this.ball;
    const T = this.T[p.team];
    // impedimento: quem estava à frente da linha na hora do passe
    if (p.off && b.lastKick >= 0 && this.players[b.lastKick].team === p.team && b.kind !== 'tackle' && b.kind !== 'block') {
      for (const o of this.players) o.off = false;
      const op = 1 - p.team;
      this.T[p.team].offsides = (this.T[p.team].offsides || 0) + 1;
      this.startSet('freekick', op, clamp(p.x, -HL + 1, HL - 1), clamp(p.z, -HW + 1, HW - 1));
      this.say('IMPEDIMENTO', '#ffd166', 2.2);
      return;
    }
    for (const o of this.players) o.off = false;
    if (b.lastKick >= 0 && b.lastKick !== p.i && this.players[b.lastKick].team === p.team && (b.kind === 'pass' || b.kind === 'long')) {
      T.passOk++;
      this.emit('hit', p.team);
    }
    b.owner = p.i;
    b.lastTouch = p.team;
    b.lastKick = p.i;
    b.kind = 'hold';
    b.shot = false;
    b.y = BALL_R;
    p.holdT = 0;
    p.aiT = Math.min(p.aiT, T.lvl.think * 0.5);
    T.passTo = -1;
    p.recvT = 0;
    // um toque: o jogador apertou antes da bola chegar
    if (T.human && T.buffer && T.ctrl === p.i) {
      const k = T.buffer;
      T.buffer = '';
      T.bufT = 0;
      p.holdT = 1;
      if (k === 'J') this.doPass(p, 0, T.mx, T.mz);
      else this.doShot(p, 0.62, T.mz);
    }
  }

  gkSave(p, T, stretch, speed) {
    const b = this.ball;
    const shotLike = b.shot || speed > 11;
    const ourTouch = b.lastTouch === p.team && !shotLike;
    if (ourTouch) { this.gkCatch(p); return; }
    const ch = shotLike ? clamp(T.lvl.gkSave - stretch * 0.28 - Math.max(0, speed - 22) * 0.012, 0.15, 0.97) : 1;
    if (Math.random() > ch) { p.saveCd = 0.55; return; }
    T.saves++;
    this.emit('save', p.team);
    if (speed < 20 && (b.y < 2 || speed < 12)) { this.gkCatch(p); this.fx('catch'); return; }
    // espalma para o lado
    const out = T.dir;
    const s = b.z >= p.z ? 1 : -1;
    b.vx = out * (3 + Math.random() * 5);
    b.vz = s * (5 + Math.random() * 6);
    b.vy = 1.5 + Math.random() * 3.5;
    b.lastTouch = p.team; b.lastKick = p.i; b.kind = 'save'; b.shot = false;
    b.pen = false;
    p.saveCd = 0.45;
    for (const o of this.players) o.off = false;
    this.fx('save');
  }

  gkCatch(p) {
    const b = this.ball;
    const T = this.T[p.team];
    for (const o of this.players) o.off = false;
    b.owner = p.i; b.lastTouch = p.team; b.lastKick = p.i; b.kind = 'hold'; b.shot = false; b.pen = false;
    p.gkHold = 1.1 + Math.random() * 0.9;
    p.holdT = 0;
    p.dive = 0;
    p.vx = 0; p.vz = 0;
    T.passTo = -1;
  }

  header(p) {
    const b = this.ball;
    const T = this.T[p.team];
    p.headCd = 0.7;
    const u = p.x * T.dir;
    b.y = Math.max(b.y, 2);
    if (u > HL - BOX_L) {
      const gx = T.dir * HL, zT = (Math.random() - 0.5) * GHW * 1.5;
      const dx = gx - p.x, dz = zT - p.z, d = Math.hypot(dx, dz) || 1, v = 13 + Math.random() * 6;
      p.yaw = Math.atan2(dx, dz);
      this.kickBall(p, dx / d * v, -0.6 + Math.random() * 2.4, dz / d * v, 'head');
      T.shots++;
    } else {
      const v = 9 + Math.random() * 3;
      const dx = T.dir * 0.8, dz = (Math.random() - 0.5) * 1.1;
      p.yaw = Math.atan2(dx, dz);
      this.kickBall(p, dx * v, 3 + Math.random() * 2, dz * v, 'block');
    }
    b.y = 2.1;
    this.fx('kick', 8);
    for (const o of this.players) o.off = false;
  }
}
