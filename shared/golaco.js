// Golaço Turbo: regras e física do X1 (dois carros, uma bola gigante). Não depende de navegador: roda no jogador
// (contra o bot e na previsão do X1 online) e no servidor (o juiz do X1 online).

export const W = 34, L = 50, H = 22;            // meia largura (x), meio comprimento (z), teto
export const GW = 8, GH = 7, GD = 7;        // gol: meia largura, altura, profundidade
export const CH = 10;                           // corte dos cantos
export const BALL_R = 2.7;
export const MATCH_SECS = 180;
export const CAR_Y = 0.62;
const HW = 1.15, HH = 0.5, HL = 1.95, CAR_R = 1.9;
const SQ = Math.SQRT1_2;

const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const BOT_NAMES = ['Tonho', 'Zé Bala', 'Dona Cida', 'Marreta', 'Ferrugem', 'Parafuso', 'Bigode', 'Graxa', 'Seu Jorge', 'Tia Neide', 'Pneu', 'Biela'];
export const TEAM_NAMES = ['VERDE', 'ROXO'];
export const TEAM_COLORS = ['#35d07f', '#b26bff'];
export const BOT_LEVELS = { facil: { name: 'Fácil', skill: 0.42 }, normal: { name: 'Normal', skill: 0.66 }, dificil: { name: 'Difícil', skill: 0.92 } };

// turbos no chão: [x, z, grande?]
export const PADS = [
  [-W + 6, 0, 1], [W - 6, 0, 1], [-W + 8, -L + 9, 1], [W - 8, -L + 9, 1], [-W + 8, L - 9, 1], [W - 8, L - 9, 1],
  [0, -24, 0], [0, 24, 0], [-13, -13, 0], [13, -13, 0], [-13, 13, 0], [13, 13, 0], [-23, -24, 0], [23, -24, 0], [-23, 24, 0], [23, 24, 0], [-13, 0, 0], [13, 0, 0], [0, -38, 0], [0, 38, 0],
];

function makeCar(i, team, name, bot, skill) {
  return {
    i, team, name, bot, x: 0, y: CAR_Y, z: 0, yaw: 0, pitch: 0, spin: 0, spinT: 0, spinDir: 1, vx: 0, vy: 0, vz: 0, boost: 34, ground: true, canDodge: false, airT: 0, flame: false, drift: false,
    goals: 0, hits: 0, saves: 0, score: 0, hitCd: 0, tx: 0, tz: 0, urgent: false, aiT: Math.random() * 0.2, skill, jumpCd: 0, steer: 0, stuckT: 0, revT: 0,
  };
}

export class GolacoCore {
  // bots[i] = true faz o carro i ser controlado pelo computador
  constructor({ names = ['Azul', 'Roxo'], bots = [false, true], skill = 0.66 } = {}) {
    this.cars = [makeCar(0, 0, names[0], !!bots[0], skill), makeCar(1, 1, names[1], !!bots[1], skill)];
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 };
    this.pads = PADS.map(p => ({ x: p[0], z: p[1], big: !!p[2], cd: 0 }));
    this.score = [0, 0];
    this.t = 0;
    this.kickT = 0;
    this.msg = ''; this.msgC = '#fff'; this.msgT = 0;
    this.resetMatch(true);
  }

  // ganchos: quem usa a simulação decide o que fazer com som e eventos
  fx() {}
  emit() {}

  // ------------------------------------------------------------ partida
  resetMatch() {
    this.score = [0, 0];
    this.timeLeft = MATCH_SECS;
    this.over = false;
    this.endT = 0;
    this.winner = -1;
    for (const c of this.cars) { c.goals = 0; c.hits = 0; c.saves = 0; c.score = 0; }
    this.kickoff();
  }

  kickoff() {
    this.state = 0;    // 0 contagem, 1 jogando, 2 gol, 3 fim de partida
    this.countT = 3.2;
    this.goalT = 0;
    this.goalTeam = -1;
    this.goalBy = '';
    const b = this.ball;
    b.x = 0; b.y = BALL_R + 0.02; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    this.lastTouch = null;
    this.touchT = -99;
    this.teamTouch = [-99, -99];
    // os dois saem de lugares espelhados, para ninguém ter vantagem
    const SPOTS = [[-14, -34], [14, -34], [0, -40]];
    const s = SPOTS[Math.floor(Math.random() * SPOTS.length)];
    for (const c of this.cars) {
      c.x = c.team === 0 ? s[0] : -s[0];
      c.z = c.team === 0 ? s[1] : -s[1];
      c.y = CAR_Y; c.vx = c.vy = c.vz = 0; c.pitch = 0; c.spin = 0; c.spinT = 0; c.steer = 0;
      c.yaw = Math.atan2(-c.x, -c.z);
      c.boost = 34; c.ground = true; c.canDodge = false; c.airT = 0; c.flame = false; c.drift = false; c.inGoal = false;
    }
    for (const p of this.pads) p.cd = 0;
    this.fx('whistle');
  }

  say(t, c = '#fff', d = 2) { this.msg = t; this.msgC = c; this.msgT = d; }

  // ------------------------------------------------------------ carros
  controlCar(c, dt, t, s, boost, jump, drift) {
    const sa = Math.sin(c.yaw), ca = Math.cos(c.yaw);
    c.hitCd = Math.max(0, c.hitCd - dt);
    c.jumpCd = Math.max(0, c.jumpCd - dt);
    c.steer += (s - c.steer) * Math.min(1, dt * 10);
    c.flame = false;
    c.drift = false;
    if (c.spinT > 0) {
      c.spinT -= dt;
      c.spin += dt * Math.PI * 2 / 0.55 * (c.spinDir || 1);
      if (c.spinT <= 0) c.spin = 0;
    }
    if (c.ground) {
      c.airT = 0;
      let vf = c.vx * sa + c.vz * ca;
      let vs = c.vx * -ca + c.vz * sa;
      const maxF = boost && c.boost > 0 ? 36 : 24;
      if (t > 0.05) {
        if (vf < 0) vf += 58 * dt;
        else if (vf < maxF) vf += 22 * t * dt;
      } else if (t < -0.05) {
        if (vf > 0) vf -= 52 * dt;
        else if (vf > -15) vf -= 18 * -t * dt;
      } else vf *= Math.exp(-dt * 0.55);
      if (boost && c.boost > 0) {
        vf += 30 * dt;
        c.boost = Math.max(0, c.boost - 30 * dt);
        c.flame = true;
      }
      if (vf > maxF) vf -= (vf - maxF) * Math.min(1, dt * 2.5);
      const turn = (2.65 - Math.min(1, Math.abs(vf) / 30) * 1.15) * Math.min(1, Math.abs(vf) / 4) * Math.sign(vf || 1);
      c.drift = drift && Math.abs(vf) > 7;
      c.yaw -= c.steer * turn * (c.drift ? 1.55 : 1) * dt;
      vs *= Math.exp(-dt * (c.drift ? 1.4 : 11));
      const na = Math.sin(c.yaw), nb = Math.cos(c.yaw);
      c.vx = na * vf + -nb * vs;
      c.vz = nb * vf + na * vs;
      c.pitch += (0 - c.pitch) * Math.min(1, dt * 12);
      if (jump && c.jumpCd <= 0) {
        c.vy = 11;
        c.ground = false;
        c.canDodge = true;
        c.jumpCd = 0.18;
        c.y += 0.05;
        this.fx('jump', c);
      }
    } else {
      c.airT += dt;
      c.yaw -= c.steer * 2.3 * dt;
      // no ar: frente/trás inclina o nariz e o turbo empurra para onde ele aponta
      c.pitch = clamp(c.pitch + (-t) * 2.5 * dt, -1.35, 1.35);
      if (boost && c.boost > 0) {
        const cp = Math.cos(c.pitch);
        const a = 27 * dt;
        c.vx += Math.sin(c.yaw) * cp * a;
        c.vz += Math.cos(c.yaw) * cp * a;
        c.vy += Math.sin(c.pitch) * a;
        c.boost = Math.max(0, c.boost - 30 * dt);
        c.flame = true;
      }
      // segundo pulo: cambalhota que arremessa o carro
      if (jump && c.canDodge && c.airT < 1.3 && c.jumpCd <= 0) {
        c.canDodge = false;
        c.jumpCd = 0.25;
        const na = Math.sin(c.yaw), nb = Math.cos(c.yaw);
        const back = t < -0.3 ? -1 : 1;
        c.vx += na * 14 * back + (-nb) * c.steer * 7;
        c.vz += nb * 14 * back + na * c.steer * 7;
        c.vy = Math.max(c.vy, 3);
        c.spinT = 0.55;
        c.spin = 0;
        c.spinDir = back;
        this.fx('jump', c);
      }
    }
    c.vy -= 24 * dt;
    const sp = Math.hypot(c.vx, c.vz, c.vy);
    if (sp > 44) { c.vx *= 44 / sp; c.vz *= 44 / sp; c.vy *= 44 / sp; }
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;

    // chão e teto
    if (c.y <= CAR_Y) {
      if (!c.ground && c.vy < -8) this.fx('land', c);
      c.y = CAR_Y; c.vy = 0; c.ground = true;
    } else if (c.y > CAR_Y + 0.08) c.ground = false;
    if (c.y > H - 1) { c.y = H - 1; c.vy = Math.min(0, c.vy); }
    this.carWalls(c);

    // pegar turbo
    for (const p of this.pads) {
      if (p.cd > 0 || c.y > 3.5) continue;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < (p.big ? 3 : 2.1) && c.boost < 100) {
        c.boost = p.big ? 100 : Math.min(100, c.boost + 18);
        p.cd = p.big ? 10 : 4.5;
        this.fx('pad', c);
      }
    }
  }

  // Paredes do carro. Entrar no gol só pela boca: quem já está lá dentro bate na trave e na rede, nunca é teleportado.
  carWalls(c) {
    const R = CAR_R, roof = GH - 1;
    if (Math.abs(c.z) > L - R) {
      const sz = Math.sign(c.z);
      if (!c.inGoal) {
        if (Math.abs(c.x) <= GW - R && c.y < roof) c.inGoal = true;
        else { c.z = sz * (L - R); c.vz *= -0.3; }
      }
      if (c.inGoal) {
        if (Math.abs(c.x) > GW - R) { c.x = Math.sign(c.x) * (GW - R); c.vx *= -0.3; }
        if (c.y > roof) { c.y = roof; c.vy = Math.min(0, c.vy); }
        if (Math.abs(c.z) > L + GD - R) { c.z = sz * (L + GD - R); c.vz *= -0.3; }
      }
    } else c.inGoal = false;
    if (Math.abs(c.z) <= L - R && Math.abs(c.x) > W - R) { c.x = Math.sign(c.x) * (W - R); c.vx *= -0.3; }
    this.chamfer(c, R, 0.3);
  }

  // corte de 45 graus nos cantos do campo
  chamfer(o, R, bounce) {
    if (Math.abs(o.z) > L - 0.01) return;
    const sx = Math.sign(o.x) || 1, sz = Math.sign(o.z) || 1;
    const d = (Math.abs(o.x) + Math.abs(o.z) - (W + L - CH)) * SQ + R;
    if (d <= 0) return;
    o.x -= sx * SQ * d;
    o.z -= sz * SQ * d;
    const vn = o.vx * sx * SQ + o.vz * sz * SQ;
    if (vn > 0) {
      o.vx -= sx * SQ * vn * (1 + bounce);
      o.vz -= sz * SQ * vn * (1 + bounce);
    }
  }

  carBall(c) {
    const b = this.ball;
    const sa = Math.sin(c.yaw), ca = Math.cos(c.yaw);
    const dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z;
    const lf = dx * sa + dz * ca, lr = dx * -ca + dz * sa;
    const cf = clamp(lf, -HL, HL), cr = clamp(lr, -HW, HW), cy = clamp(dy, -HH, HH);
    const nf = lf - cf, nr = lr - cr, ny = dy - cy;
    const dist = Math.hypot(nf, nr, ny);
    if (dist >= BALL_R || dist < 1e-4) return;
    const wx = (nf * sa + nr * -ca) / dist, wz = (nf * ca + nr * sa) / dist, wy = ny / dist;
    b.x += wx * (BALL_R - dist); b.y += wy * (BALL_R - dist); b.z += wz * (BALL_R - dist);
    const vn = (b.vx - c.vx) * wx + (b.vy - c.vy) * wy + (b.vz - c.vz) * wz;
    if (vn >= 0) return;
    const dodge = c.spinT > 0 ? 1.4 : 1;
    const j = -vn * 1.2 * dodge + 2.5;
    b.vx += wx * j; b.vy += wy * j; b.vz += wz * j;
    // a bola levanta um pouco ao ser batida no chão: fica mais gostoso de ver
    if (b.y < BALL_R + 1.2 && j > 8) b.vy += Math.min(9, j * 0.2);
    c.vx -= wx * j * 0.08; c.vz -= wz * j * 0.08;
    const ball = Math.hypot(b.vx, b.vy, b.vz);
    if (ball > 50) { b.vx *= 50 / ball; b.vy *= 50 / ball; b.vz *= 50 / ball; }
    if (c.hitCd > 0) return;
    c.hitCd = 0.22;
    c.hits++;
    c.score += 2;
    this.lastTouch = c;
    this.touchT = this.t;
    this.teamTouch[c.team] = this.t;
    this.fx('hit', c, j);
    this.emit('hit', c.i);
    // defesa: a bola ia para o próprio gol e foi desviada
    const own = c.team === 0 ? -L : L;
    if (Math.abs(b.z - own) < 24 && Math.abs(b.x) < GW + 7 && this.ballToGoal === c.team) {
      c.saves++; c.score += 50;
      this.say(`DEFESA de ${c.name}!`, '#7fe0ff', 1.3);
      this.emit('streak', c.i);
    }
  }

  carCar(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= 3.1 || d < 1e-4) return;
    const nx = dx / d, nz = dz / d, push = (3.1 - d) / 2;
    a.x -= nx * push; a.z -= nz * push;
    b.x += nx * push; b.z += nz * push;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (vn < 0) {
      const j = -vn * 0.65;
      a.vx -= nx * j; a.vz -= nz * j;
      b.vx += nx * j; b.vz += nz * j;
    }
    this.carWalls(a);
    this.carWalls(b);
  }

  // ------------------------------------------------------------ bola
  updateBall(dt) {
    const b = this.ball, r = BALL_R;
    b.vy -= 17 * dt;
    const drag = Math.exp(-dt * 0.14);
    b.vx *= drag; b.vz *= drag;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.y < r) {
      b.y = r;
      if (b.vy < -1.2) { if (b.vy < -6) this.fx('bounce', null, -b.vy); b.vy *= -0.66; } else b.vy = 0;
      const fr = Math.exp(-dt * 0.3);
      b.vx *= fr; b.vz *= fr;
    }
    if (b.y > H - r) { b.y = H - r; b.vy = -Math.abs(b.vy) * 0.75; }
    const sz = Math.sign(b.z) || 1, az = Math.abs(b.z);
    if (az > L) {
      // dentro do gol: rede nos lados, no teto e no fundo
      if (az > L + GD - r) { b.z = sz * (L + GD - r); b.vz = -b.vz * 0.35; }
      if (Math.abs(b.x) > GW - r) { b.x = Math.sign(b.x) * (GW - r); b.vx = -b.vx * 0.5; }
      if (b.y > GH - r) { b.y = GH - r; b.vy = -Math.abs(b.vy) * 0.5; }
    } else if (az > L - r) {
      if (Math.abs(b.x) < GW && b.y < GH) {
        // na boca do gol: bate na trave e no travessão como um objeto sólido
        if (Math.abs(b.x) > GW - r) { b.x = Math.sign(b.x) * (GW - r); b.vx = -b.vx * 0.7; }
        if (b.y > GH - r) { b.y = GH - r; b.vy = -Math.abs(b.vy) * 0.7; }
      } else {
        b.z = sz * (L - r);
        b.vz = -b.vz * 0.78;
      }
    }
    if (Math.abs(b.z) <= L && Math.abs(b.x) > W - r) { b.x = Math.sign(b.x) * (W - r); b.vx = -b.vx * 0.78; }
    this.chamfer(b, r, 0.78);
    // rotação visual: rola conforme anda
    b.rx += b.vz * dt / r;
    b.rz -= b.vx * dt / r;

    // a bola está indo para o gol de quem? (usado para contar defesas)
    this.ballToGoal = -1;
    if (b.vz !== 0) {
      const target = b.vz > 0 ? L : -L;
      const t = (target - b.z) / b.vz;
      if (t > 0 && t < 2.2 && Math.abs(b.x + b.vx * t) < GW) this.ballToGoal = b.vz > 0 ? 1 : 0;
    }
    if (this.state === 1 && Math.abs(b.z) > L + r * 0.9) this.scoreGoal(b.z > 0 ? 0 : 1);
  }

  scoreGoal(team) {
    this.state = 2;
    this.goalT = 3.4;
    this.goalTeam = team;
    this.score[team]++;
    const c = this.cars[team], other = this.cars[1 - team];
    // o gol é de quem chutou, mesmo que o outro tenha desviado no caminho: contra é só sem chute nenhum antes
    const own = this.lastTouch === other && this.t - this.teamTouch[team] > 8;
    if (own) {
      this.goalBy = `${other.name} (contra)`;
    } else {
      this.goalBy = c.name;
      c.goals++; c.score += 100;
    }
    this.say(`GOOOOL de ${this.goalBy}!`, TEAM_COLORS[team], 3.2);
    this.fx('goal', null, team);
    if (!own) {
      this.emit('goal', c.i);
      if (this.ball.y > 5 || !c.ground) { this.emit('epic', c.i); this.say(`GOLAÇO de ${c.name}!`, '#ffd166', 3.2); }
    }
    this.emit('fail', other.i);
  }

  endMatch() {
    this.state = 3;
    this.endT = 9.5;
    this.winner = this.score[0] > this.score[1] ? 0 : 1;
    this.fx('end', null, this.winner);
    this.emit('win', this.winner);
    this.emit('lose', 1 - this.winner);
  }

  // ------------------------------------------------------------ inteligência do bot
  thinkBot(c) {
    const b = this.ball;
    const dir = c.team === 0 ? 1 : -1;
    const own = -dir * L, opp = dir * L;
    const dist = Math.hypot(b.x - c.x, b.z - c.z);
    const look = 0.2 + dist / 55;
    const px = clamp(b.x + b.vx * look, -W + 3, W - 3), pz = clamp(b.z + b.vz * look, -L + 3, L - 3);
    // direção da bola até o gol adversário
    let ax = -px, az = opp - pz;
    const al = Math.hypot(ax, az) || 1;
    ax /= al; az /= al;
    const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz);
    const behind = (dx * ax + dz * az) / Math.max(1, d);
    const near = (pz - own) * dir < 20;
    const tg = b.vz ? (own - b.z) / b.vz : 99;
    const toGoal = Math.abs(b.vz) > 5 && tg > 0 && tg < 2.6;
    let tx, tz, urgent = false;
    if (behind > 0.12) {
      // está do lado certo: mira atrás da bola de longe e atravessa quando chega perto
      const k = d > 9 ? -BALL_R : 1.5;
      tx = px + ax * k; tz = pz + az * k;
      urgent = true;
    } else if (near || toGoal) {
      // do lado errado com a bola perigosa: passa por fora dela e só então fecha o gol, sem empurrar para dentro
      const side = Math.abs(c.x - px) > 1 ? Math.sign(c.x - px) : (px >= 0 ? -1 : 1);
      if ((c.z - pz) * dir > -3) {
        tx = px + side * (BALL_R + 6);
        tz = pz - dir * 6;
      } else {
        tx = clamp(px * 0.5, -GW, GW);
        tz = own + dir * 5;
      }
      urgent = true;
    } else {
      // do lado errado com calma: contorna a bola
      const side = (c.x - px) * az - (c.z - pz) * ax >= 0 ? 1 : -1;
      tx = px - ax * 10 + az * side * 9;
      tz = pz - az * 10 - ax * side * 9;
      urgent = false;
    }
    if (!near && c.boost < 20 && dist > 24) {
      let best = null, bd = 1e9;
      for (const p of this.pads) { if (p.cd > 0 || !p.big) continue; const dd = Math.hypot(p.x - c.x, p.z - c.z); if (dd < bd) { bd = dd; best = p; } }
      if (best && bd < 34) { tx = best.x; tz = best.z; urgent = false; }
    }
    // quanto mais fácil, pior a pontaria
    const noise = (1 - c.skill) * (1 - c.skill) * 26;
    c.tx = clamp(tx + rnd(-noise, noise), -W + 2.5, W - 2.5);
    c.tz = clamp(tz + rnd(-noise, noise), -L + 2.5, L - 2.5);
    c.urgent = urgent;
  }

  driveBot(c, dt) {
    const sinceKick = this.t - this.kickT;
    if (sinceKick < (1 - c.skill) * 1.1) { this.controlCar(c, dt, 0, 0, false, false, false); return; }
    c.aiT -= dt;
    if (c.aiT <= 0) { c.aiT = 0.08 + (1 - c.skill) * 0.7; this.thinkBot(c); }
    const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
    const ang = wrap(Math.atan2(dx, dz) - c.yaw);
    let s = clamp(-ang * 2.4, -1, 1), t = 1;
    if (Math.abs(ang) > 1.4) t = 0.55;
    const speed = Math.hypot(c.vx, c.vz);
    const drift = Math.abs(ang) > 1 && speed > 11;
    if (Math.abs(ang) > 2.5 && d < 12 && speed < 10) { t = -1; s = -s; }
    // preso na parede: dá ré um pouco
    if (speed < 2.5 && c.ground) c.stuckT += dt; else c.stuckT = 0;
    if (c.stuckT > 0.9) { c.stuckT = 0; c.revT = 0.75; }
    if (c.revT > 0) { c.revT -= dt; t = -1; s = -s; }
    // quanto mais fácil, mais devagar ele anda
    t *= Math.min(1, 0.44 + c.skill * 0.68);
    const calm = sinceKick < 3.5 && c.skill < 0.85;
    const boost = !calm && c.revT <= 0 && !drift && Math.abs(ang) < 0.3 && c.boost > 6 && d > 11 && c.urgent && c.skill > Math.random() * 0.8;
    // pular na bola quando ela está alta e perto
    const b = this.ball;
    const db = Math.hypot(b.x - c.x, b.z - c.z);
    let jump = false;
    if (c.ground && c.urgent && db < 8 + speed * 0.12 && b.y > 3.6 && b.y < 8.5 && Math.abs(wrap(Math.atan2(b.x - c.x, b.z - c.z) - c.yaw)) < 0.7 && Math.random() < c.skill) jump = true;
    if (!c.ground && c.canDodge && c.airT > 0.16 && db < 6 && Math.random() < c.skill * 0.6) jump = true;
    if (c.ground && c.urgent && db < 5.5 && b.y < 4 && speed > 12 && Math.random() < 0.02) jump = true;
    this.controlCar(c, dt, t, s, boost, jump, drift);
  }

  // ------------------------------------------------------------ passo da simulação
  // inputs[i] = { t, s, b, j, d } do carro i (bots ignoram)
  step(dt, inputs) {
    this.t += dt;
    this.msgT = Math.max(0, this.msgT - dt);
    for (const p of this.pads) if (p.cd > 0) p.cd -= dt;
    const frozen = this.state === 0 || this.state === 3;
    if (this.state === 0) {
      const before = Math.ceil(this.countT);
      this.countT -= dt;
      if (Math.ceil(this.countT) !== before && this.countT > 0) this.fx('tick');
      if (this.countT <= 0) {
        this.state = 1;
        this.kickT = this.t;
        this.say('VAI!', '#ffd166', 0.8);
        this.fx('whistle');
      }
    } else if (this.state === 1) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        if (this.score[0] !== this.score[1]) this.endMatch();
        else if (!this.over) { this.over = true; this.say('PRORROGAÇÃO: GOL DE OURO!', '#ffd166', 2.4); }
      }
    } else if (this.state === 2) {
      this.goalT -= dt;
      if (this.goalT <= 0) {
        if (this.over || (this.timeLeft <= 0 && this.score[0] !== this.score[1])) this.endMatch();
        else this.kickoff();
      }
    } else if (this.state === 3) {
      this.endT -= dt;
      if (this.endT <= 0 && this.autoRestart !== false) this.resetMatch();
    }
    if (!frozen) {
      for (const c of this.cars) {
        if (c.bot) { this.driveBot(c, dt); continue; }
        const n = (inputs && inputs[c.i]) || NO_INPUT;
        this.controlCar(c, dt, n.t, n.s, n.b, n.j, n.d);
      }
      this.carCar(this.cars[0], this.cars[1]);
      if (this.state !== 3) for (const c of this.cars) this.carBall(c);
    }
    if (this.state !== 0 && this.state !== 3) this.updateBall(dt);
  }
}

export const NO_INPUT = { t: 0, s: 0, b: false, j: false, d: false };
