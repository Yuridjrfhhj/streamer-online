// Golaço Turbo no navegador: som, controles e o estado que o desenho usa.
// GolacoSim é o X1 contra o bot. GolacoNetSim é o X1 online: o servidor é o juiz, e aqui só se prevê o que ele vai dizer,
// para o carro responder na hora mesmo com a internet atrasando um pouco.
import { sfx, ballHitSfx, carEngine, carEngineStop } from '../audio.js';
import { GolacoCore, BOT_NAMES, BOT_LEVELS, clamp } from '/shared/golaco.js';

export { W, L, H, GW, GH, GD, CH, BALL_R, PADS, TEAM_COLORS, TEAM_NAMES, MATCH_SECS, BOT_LEVELS } from '/shared/golaco.js';

const r2 = v => Math.round(v * 100) / 100;

function readControls(I) {
  const k = c => I.keys.has(c);
  let t = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  let s = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  if (I.joyX || I.joyY) { t = clamp(t - I.joyY * 1.25, -1, 1); s = clamp(s + I.joyX * 1.25, -1, 1); }
  return {
    t, s,
    b: k('ShiftLeft') || k('ShiftRight') || !!I.fire,
    j: I.pressed.has('Space') || !!I.jump || !!I.aimEdge,
    d: k('KeyC') || k('ControlLeft'),
  };
}

export class GolacoSim extends GolacoCore {
  constructor({ name = 'Você', onEvent = () => {}, muted = false, level = 'normal' } = {}) {
    const bot = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    super({ names: [name, bot], bots: [false, true], skill: (BOT_LEVELS[level] || BOT_LEVELS.normal).skill });
    this.level = level;
    this.onEvent = onEvent;
    this.muted = muted;
    this.layout = null;
    this.mi = 0;
    this.me = this.cars[0];
    this.ballCam = true;
    this.board = false;
    this.q = '';
    this.hitPulse = 0;
    this.ready = true;
  }

  fx(name, car, a) {
    if (!this.ready || this.muted) return;
    const me = this.me;
    switch (name) {
      case 'whistle': sfx('gtWhistle'); break;
      case 'tick': sfx('click'); break;
      case 'jump': if (car === me) sfx('gtJump'); break;
      case 'land': if (car === me) sfx('place'); break;
      case 'pad': if (car === me) sfx('gtPad'); break;
      case 'hit': { const b = this.ball; ballHitSfx(clamp(a / 30, 0.1, 1) * clamp(1 - Math.hypot(b.x - me.x, b.z - me.z) / 90, 0.08, 1)); break; }
      case 'bounce': ballHitSfx(clamp(a / 40, 0.05, 0.4) * 0.5); break;
      case 'goal': sfx(a === me.team ? 'gtGoal' : 'gtGoalBad'); break;
      case 'end': sfx(a === me.team ? 'ach' : 'miss'); break;
    }
  }

  emit(type, i) {
    if (!this.ready || i !== this.mi) return;
    if (type === 'hit') this.hitPulse = 0.18;
    this.onEvent(type);
  }

  silence() { carEngineStop(); }

  common(dt, I) {
    this.hitPulse = Math.max(0, this.hitPulse - dt);
    this.board = !!(I && I.keys && I.keys.has('Tab'));
    if (I && I.pressed && (I.pressed.has('KeyR') || I.swap)) this.ballCam = !this.ballCam;
  }

  engine() {
    if (this.muted) return;
    const m = this.me;
    if (this.state === 0 || this.state === 3) carEngine(0, false);
    else carEngine(Math.hypot(m.vx, m.vz), m.flame);
  }

  update(dt, I) {
    this.common(dt, I);
    const ctl = readControls(I);
    this.step(dt, this.mi === 0 ? [ctl, null] : [null, ctl]);
    this.engine();
  }

  // carga do momento, para o FPS cair nas horas pesadas (gol, explosão de partículas)
  heavy() { return this.state === 2 ? 1 : 0; }

  snap(forNet = false) {
    const m = this.me, b = this.ball;
    const s = {
      v: 5, mi: this.mi,
      ca: this.cars.map(c => [r2(c.x), r2(c.y), r2(c.z), r2(c.yaw), r2(c.pitch), r2(c.spin), c.flame ? 1 : 0, c.team, r2(c.steer), r2(Math.hypot(c.vx, c.vz))]),
      ba: [r2(b.x), r2(b.y), r2(b.z), r2(b.rx), r2(b.rz)],
      sc: this.score, tl: Math.ceil(this.timeLeft), ot: this.over ? 1 : 0, st: this.state, ct: r2(this.countT), gt: r2(this.goalT), gc: this.goalTeam,
      wn: this.winner, et: r2(this.endT), bo: Math.round(m.boost), sp: Math.round(Math.hypot(m.vx, m.vz) * 3.6), bc: this.ballCam ? 1 : 0, bd: this.board ? 1 : 0,
      hi: r2(this.hitPulse), pk: this.pads.map(p => (p.cd > 0 ? 0 : 1)).join(''),
      ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(this.msgT || 0),
      tb: this.cars.map(c => [c.name, c.team, c.goals, c.hits, c.saves, c.score, c === m ? 1 : 0]),
      on: this.online ? 1 : 0,
    };
    if (!forNet) { s.fq = this.q; s.fc = this.qc; } else s.fq = this.q;
    return s;
  }
}

// ---------------------------------------------------------------- X1 online
export class GolacoNetSim extends GolacoSim {
  constructor({ you, names, name, onEvent, send }) {
    super({ name, onEvent });
    this.ready = false;
    this.online = true;
    this.mi = you;
    this.me = this.cars[you];
    this.other = this.cars[1 - you];
    this.cars[0].name = names[0]; this.cars[1].name = names[1];
    this.cars[0].bot = false; this.cars[1].bot = false;
    this.send = send;
    this.seq = 0; this.sendT = 0; this.jumpHold = false;
    this.hist = [];
    this.sent = new Map();
    this.rtt = 0.08;
    this.gotSnap = false;
    this.oIn = { t: 0, s: 0, b: false, d: false };
    this.ready = true;
  }

  // só o servidor marca gol e manda mensagens: aqui é só previsão
  say() {}
  scoreGoal() {}
  endMatch() {}
  emit(type, i) { if (this.ready && type === 'hit' && i === this.mi) this.hitPulse = 0.18; }
  fx(name, car, a) { if (name === 'whistle' || name === 'tick' || name === 'goal' || name === 'end') return; super.fx(name, car, a); }

  update(dt, I) {
    this.common(dt, I);
    const ctl = readControls(I);
    this.jumpHold = this.jumpHold || ctl.j;
    // envia os comandos 30 vezes por segundo
    this.sendT += dt;
    if (this.sendT >= 1 / 30) {
      this.sendT = 0;
      this.seq++;
      this.sent.set(this.seq, performance.now());
      if (this.sent.size > 90) this.sent.delete(this.sent.keys().next().value);
      this.send({ t: 'x1i', q: this.seq, i: [ctl.t, ctl.s, ctl.b ? 1 : 0, this.jumpHold ? 1 : 0, ctl.d ? 1 : 0] });
      this.jumpHold = false;
    }
    // relógios andam entre uma mensagem e outra
    this.t += dt;
    this.msgT = Math.max(0, this.msgT - dt);
    if (this.state === 0) this.countT = Math.max(0, this.countT - dt);
    else if (this.state === 1) this.timeLeft = Math.max(0, this.timeLeft - dt);
    else if (this.state === 2) this.goalT = Math.max(0, this.goalT - dt);
    else if (this.state === 3) this.endT = Math.max(0, this.endT - dt);
    if (this.state === 1 || this.state === 2) {
      this.controlCar(this.me, dt, ctl.t, ctl.s, ctl.b, ctl.j, ctl.d);
      const o = this.oIn;
      this.controlCar(this.other, dt, o.t, o.s, o.b, false, o.d);
      this.carCar(this.cars[0], this.cars[1]);
      this.carBall(this.me);
      this.carBall(this.other);
      this.updateBall(dt);
    }
    const m = this.me;
    this.hist.push({ q: this.seq, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, yaw: m.yaw });
    if (this.hist.length > 150) this.hist.shift();
    this.engine();
  }

  setCar(c, a) {
    c.x = a[0]; c.y = a[1]; c.z = a[2]; c.vx = a[3]; c.vy = a[4]; c.vz = a[5]; c.yaw = a[6]; c.pitch = a[7]; c.spin = a[8];
    c.flame = !!a[9]; c.ground = !!a[12]; c.inGoal = Math.abs(c.z) > 48.1;
  }

  // chegou o estado oficial do servidor
  applySnap(m) {
    const prev = this.state;
    this.state = m.st; this.countT = m.ct; this.timeLeft = m.tl; this.over = !!m.ot; this.goalT = m.gt; this.goalTeam = m.gc;
    this.winner = m.wn; this.endT = m.et; this.score = m.sc;
    if (m.ms) { this.msg = m.ms; this.msgC = m.mc; this.msgT = m.mt; }
    m.pk.split('').forEach((v, i) => { this.pads[i].cd = v === '0' ? 1 : 0; });
    const hard = !this.gotSnap || m.st === 0 || m.st === 3 || (prev !== m.st && prev === 0);
    this.gotSnap = true;
    if (prev !== m.st && !this.muted) {
      if (m.st === 0 || m.st === 1) sfx('gtWhistle');
      else if (m.st === 2) sfx(m.gc === this.me.team ? 'gtGoal' : 'gtGoalBad');
      else if (m.st === 3) sfx(m.wn === this.me.team ? 'ach' : 'miss');
    }
    for (const type of m.e[this.mi] || []) this.onEvent(type);
    m.ca.forEach((a, i) => {
      const c = this.cars[i];
      c.boost = a[10]; if (i !== this.mi) c.steer = a[11];
      c.goals = a[18]; c.hits = a[19]; c.saves = a[20]; c.score = a[21];
    });
    const you = m.ca[this.mi], opp = m.ca[1 - this.mi];
    const ack = you[13];
    if (this.sent.has(ack) && ack !== this.lastAck) {
      const sample = (performance.now() - this.sent.get(ack)) / 1000;
      this.rtt += (Math.min(0.6, sample) - this.rtt) * 0.15;
      this.lastAck = ack;
    }
    const lag = clamp(this.rtt / 2 + 0.025, 0, 0.25);
    const b = this.ball, B = m.ba;
    if (hard) {
      this.setCar(this.me, you);
      this.setCar(this.other, opp);
      b.x = B[0]; b.y = B[1]; b.z = B[2]; b.vx = B[3]; b.vy = B[4]; b.vz = B[5];
      this.hist.length = 0;
      return;
    }
    // meu carro: compara com onde eu estava quando o servidor recebeu o comando e corrige só a diferença
    const h = this.hist.find(e => e.q === ack);
    const c = this.me;
    if (h) {
      const ex = you[0] - h.x, ey = you[1] - h.y, ez = you[2] - h.z;
      if (Math.hypot(ex, ey, ez) > 7) this.setCar(c, you);
      else {
        const k = 0.3;
        c.x += ex * k; c.y += ey * k; c.z += ez * k;
        c.vx += (you[3] - h.vx) * k; c.vy += (you[4] - h.vy) * k; c.vz += (you[5] - h.vz) * k;
        c.yaw += Math.atan2(Math.sin(you[6] - h.yaw), Math.cos(you[6] - h.yaw)) * k;
      }
    } else if (Math.hypot(you[0] - c.x, you[2] - c.z) > 7) this.setCar(c, you);
    // adversário: posição oficial, adiantada pelo atraso da rede
    const o = this.other;
    const tx = opp[0] + opp[3] * lag, ty = opp[1] + opp[4] * lag, tz = opp[2] + opp[5] * lag;
    if (Math.hypot(tx - o.x, tz - o.z) > 9) this.setCar(o, opp);
    else {
      const k = 0.4;
      o.x += (tx - o.x) * k; o.y += (ty - o.y) * k; o.z += (tz - o.z) * k;
      o.vx = opp[3]; o.vy = opp[4]; o.vz = opp[5];
      o.yaw += Math.atan2(Math.sin(opp[6] - o.yaw), Math.cos(opp[6] - o.yaw)) * k;
      o.pitch = opp[7]; o.spin = opp[8]; o.flame = !!opp[9]; o.ground = !!opp[12];
    }
    this.oIn = { t: opp[14], s: opp[15], b: !!opp[16], d: !!opp[17] };
    // bola: igual ao adversário; logo depois de um toque meu, confia mais na previsão local
    const fresh = this.t - this.touchT < 0.2 && this.lastTouch === c;
    const btx = B[0] + B[3] * lag, bty = B[1] + B[4] * lag, btz = B[2] + B[5] * lag;
    if (Math.hypot(btx - b.x, bty - b.y, btz - b.z) > 9) {
      b.x = btx; b.y = bty; b.z = btz; b.vx = B[3]; b.vy = B[4]; b.vz = B[5];
    } else {
      const k = fresh ? 0.08 : 0.32;
      b.x += (btx - b.x) * k; b.y += (bty - b.y) * k; b.z += (btz - b.z) * k;
      const kv = fresh ? 0.1 : 0.5;
      b.vx += (B[3] - b.vx) * kv; b.vy += (B[4] - b.vy) * kv; b.vz += (B[5] - b.vz) * kv;
    }
  }
}
