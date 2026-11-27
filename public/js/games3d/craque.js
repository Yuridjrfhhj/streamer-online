// Craque 26 no navegador: som, controles, replay do gol e o estado que o desenho usa.
// CraqueSim é a partida contra o bot. CraqueNetSim é o X1 online: o servidor é o juiz, e aqui só se prevê
// o seu jogador, para ele responder na hora mesmo com a internet atrasando um pouco.
import { sfx, ballHitSfx, crowdLoop, crowdStop } from '../audio.js';
import { touch } from '../player/touchstate.js';
import { CraqueCore, ST, GOAL_TIME, TEAMS, LEVELS, MATCH_MINS, moveControlled, dribblePos, clamp, BALL_R } from '/shared/craque.js';

export { TEAMS, LEVELS, MATCH_MINS, ST };

const CFG_KEY = 'vds-craque';
const r2 = v => Math.round(v * 100) / 100;

export function craqueCfg() {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { /* sem armazenamento */ }
  return { team: TEAMS[c.team] ? c.team : 0, level: LEVELS[c.level] && c.level !== 'time' ? c.level : 'normal', mins: MATCH_MINS.includes(c.mins) ? c.mins : 6 };
}
export function saveCraqueCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch { /* sem armazenamento */ } }

function readControls(I, flip) {
  const k = c => I.keys.has(c), pr = c => I.pressed.has(c);
  let sx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  let sy = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
  if (I.joyX || I.joyY) { sx += I.joyX * 1.25; sy += I.joyY * 1.25; }
  return {
    mx: sx * flip, mz: sy * flip,
    sprint: k('ShiftLeft') || k('ShiftRight') || !!I.sprint || (touch.on && !!I.aim),
    j: k('KeyJ') || pr('KeyJ') || !!I.jump,
    k: k('KeyK') || pr('KeyK') || (touch.on && (!!I.fire || !!I.fireEdge)),
  };
}

export class CraqueSim extends CraqueCore {
  constructor({ name = 'Você', onEvent = () => {}, muted = false, team, mins } = {}) {
    const c = craqueCfg();
    const mine = team ?? c.team;
    let other = Math.floor(Math.random() * TEAMS.length);
    if (other === mine) other = (other + 1) % TEAMS.length;
    super({ names: [name, TEAMS[other].name], teams: [mine, other], bots: [false, true], level: c.level, mins: mins ?? c.mins });
    this.onEvent = onEvent;
    this.muted = muted;
    this.layout = null;
    this.mi = 0;
    this.q = '';
    this.board = false;
    this.rec = [];
    this.recT = 0;
    this.goalSeen = 0;
    this.ready = true;
    this.prevAct = false;
  }

  get flip() { return this.mi === 1 ? -1 : 1; }

  fx(name, a) {
    if (!this.ready || this.muted) return;
    switch (name) {
      case 'whistle': sfx('gtWhistle'); break;
      case 'whistleShort': break;
      case 'whistleEnd': sfx('fcWhistleEnd'); break;
      case 'kick': ballHitSfx(clamp((a || 8) / 28, 0.12, 0.9)); break;
      case 'shoot': sfx('fcCrowdUp'); break;
      case 'slide': sfx('fcSlide'); break;
      case 'post': sfx('fcPost'); break;
      case 'save': case 'catch': sfx('fcCrowdUp'); break;
      case 'switch': sfx('click'); break;
      case 'goal': sfx(a === this.mi ? 'gtGoal' : 'gtGoalBad'); sfx('fcRoar'); break;
      case 'end': sfx(a === this.mi ? 'ach' : a === -1 ? 'note' : 'miss'); break;
    }
  }

  emit(type, team) {
    if (!this.ready || team !== this.mi) return;
    this.onEvent(type);
  }

  silence() { crowdStop(); }
  common(dt, I) {
    this.board = !!(I && I.keys && I.keys.has('Tab'));
    if (!this.muted) crowdLoop(this.crowdLevel());
    this.record(dt);
  }

  crowdLevel() {
    const b = this.ball;
    const near = 1 - Math.min(1, Math.abs(Math.abs(b.x) - 52.5) / 40);
    return this.state === ST.GOAL ? 1 : 0.22 + near * 0.3;
  }

  // guarda os últimos segundos para o replay do gol
  record(dt) {
    this.recT += dt;
    if (this.recT < 1 / 30) return;
    this.recT = 0;
    if (this.state === ST.GOAL && this.goalT < GOAL_TIME - 0.6) return;
    this.rec.push({ t: this.t, ca: this.caNow(), ba: this.baNow(), o: this.ball.owner });
    while (this.rec.length && this.t - this.rec[0].t > 7) this.rec.shift();
  }

  replayFrame() {
    if (this.state !== ST.GOAL) return null;
    const e = GOAL_TIME - this.goalT;
    if (e < 1.9 || e > 6.6 || !this.rec.length) return null;
    const when = this.goalAt - 4.1 + (e - 1.9) * 0.95;
    let f = this.rec[0];
    for (const r of this.rec) { if (r.t > when) break; f = r; }
    return f;
  }

  caNow() { return this.players.map(p => [r2(p.x), r2(p.z), r2(p.yaw), r2(Math.hypot(p.vx, p.vz)), p.anim]); }
  baNow() { const b = this.ball; return [r2(b.x), r2(b.y), r2(b.z)]; }

  update(dt, I) {
    this.common(dt, I);
    const ctl = readControls(I, 1);
    // gol: J ou K pula o replay
    if (this.state === ST.GOAL) {
      const act = ctl.j || ctl.k;
      if (act && !this.prevAct && this.goalT < GOAL_TIME - 1.2) this.goalT = Math.min(this.goalT, 0.3);
      this.prevAct = act;
    } else this.prevAct = ctl.j || ctl.k;
    this.step(dt, [ctl, null]);
  }

  heavy() { return this.state === ST.GOAL ? 1 : 0.2; }

  snap(forNet = false) {
    const T = this.T[this.mi];
    const me = this.players[T.ctrl];
    const f = this.replayFrame();
    const s = {
      v: 1, m: 1, mi: this.mi, ca: f ? f.ca : this.caNow(), ba: f ? f.ba : this.baNow(), o: f ? f.o : this.ball.owner,
      rp: f ? 1 : 0, ct: [this.T[0].ctrl, this.T[1].ctrl], sc: this.score, ck: Math.floor(this.clock), hf: this.half, st: this.state,
      gt: r2(this.goalT), gc: this.goalTeam, gb: this.goalBy, wn: this.winner, et: r2(this.endT), tm: this.teamIdx, nm: this.names,
      ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(Math.max(0, this.msgT)), sp: this.set && this.state === ST.SET ? this.set.type : '', tk: this.set ? this.set.team : -1,
      pw: r2(T.kT > 0 ? clamp(T.kT / 0.8, 0, 1) : T.jT > 0 ? clamp(T.jT / 0.6, 0, 1) : 0), pk: T.kT > 0 ? 'K' : T.jT > 0 ? 'J' : '',
      sa: Math.round(me.stamina), cn: me.name, cu: me.num, cp: me.pos, hb: this.ball.owner === me.i ? 1 : 0, of: this.state === ST.SET && this.set && this.set.team === this.mi ? 1 : 0,
      gl: this.goals, bd: this.board ? 1 : 0, on: this.online ? 1 : 0,
      tb: this.statsNow(),
    };
    if (!forNet) { s.fq = this.q; s.fc = this.qc; } else s.fq = this.q;
    return s;
  }

  statsNow() {
    return this.T.map(T => [T.shots, T.passes, T.passOk, T.fouls, T.saves, T.poss, T.tackles]);
  }
}

// ---------------------------------------------------------------- X1 online
export class CraqueNetSim extends CraqueSim {
  constructor({ you, names, teams, mins, name, onEvent, send }) {
    super({ name, onEvent, muted: true });
    this.muted = false;
    this.ready = false;
    this.online = true;
    this.names = names;
    this.teamIdx = teams;
    this.botFlags = [false, false];
    this.levelKey = 'normal';
    this.mins = mins;
    this.autoRestart = false;
    this.resetMatch();
    this.mi = you;
    this.send = send;
    this.seq = 0;
    this.sendT = 0;
    this.jLatch = false; this.kLatch = false;
    this.hist = [];
    this.buf = [];
    this.rt = null;
    this.latest = 0;
    this.predIdx = -1;
    this.gotSnap = false;
    this.power = [0, 0];
    this.tbNet = null;
    this.ready = true;
  }

  // só o servidor decide: aqui nada de apito, gol ou passe
  step() {}
  startSet() {}

  applySnap(m) {
    const prev = this.state;
    this.state = m.st;
    this.clock = m.ck;
    this.half = m.hf;
    this.score = m.sc;
    this.goalT = m.gt;
    this.goalTeam = m.gc;
    this.goalBy = m.gb;
    this.winner = m.wn;
    this.endT = m.et;
    this.T[0].ctrl = m.ct[0]; this.T[1].ctrl = m.ct[1];
    if (m.ms) { this.msg = m.ms; this.msgC = m.mc; this.msgT = m.mt; }
    this.set = m.set ? { type: m.set[0], team: m.set[1], x: m.set[2], z: m.set[3], taker: m.set[4], ready: !!m.set[5] } : null;
    this.T[this.mi].jT = m.pw[0];
    this.T[this.mi].kT = m.pw[1];
    if (m.gl) this.goals = m.gl;
    if (m.tb) this.tbNet = m.tb;
    this.ball.owner = m.o;
    if (prev !== ST.GOAL && m.st === ST.GOAL) this.goalAt = this.t - (GOAL_TIME - m.gt);
    for (const [n, a] of m.fx || []) this.fx(n, a);
    for (const type of (m.e && m.e[this.mi]) || []) this.onEvent(type);
    this.buf.push({ T: m.tk, pl: m.pl, ba: m.ba });
    if (this.buf.length > 30) this.buf.shift();
    this.latest = m.tk;
    if (this.rt === null) this.rt = m.tk - 0.11;
    const ci = m.ct[this.mi];
    const me = this.players[ci];
    const a = m.pl[ci];
    me.stamina = a[6];
    me.anim = a[5];
    this.lockMe = m.st !== ST.PLAY || a[5] === 1 || a[5] === 2;
    if (ci !== this.predIdx || !this.gotSnap || this.lockMe) {
      this.predIdx = ci;
      this.hist.length = 0;
      this.gotSnap = true;
      if (this.lockMe) return;
      me.x = a[0]; me.z = a[1]; me.yaw = a[2]; me.vx = a[3]; me.vz = a[4];
      return;
    }
    const ack = m.ak[this.mi];
    const h = this.hist.find(e => e.q === ack);
    if (h) {
      const ex = a[0] - h.x, ez = a[1] - h.z;
      if (Math.hypot(ex, ez) > 3.5) { me.x = a[0]; me.z = a[1]; me.vx = a[3]; me.vz = a[4]; this.hist.length = 0; } else { me.x += ex * 0.25; me.z += ez * 0.25; }
    } else if (Math.hypot(a[0] - me.x, a[1] - me.z) > 3.5) { me.x = a[0]; me.z = a[1]; }
  }

  update(dt, I) {
    this.t += dt;
    this.msgT = Math.max(0, this.msgT - dt);
    if (this.state === ST.GOAL) this.goalT = Math.max(0, this.goalT - dt);
    if (this.state === ST.END) this.endT = Math.max(0, this.endT - dt);
    const ctl = readControls(I, this.flip);
    this.jLatch = this.jLatch || ctl.j; this.kLatch = this.kLatch || ctl.k;
    this.sendT += dt;
    if (this.sendT >= 1 / 30) {
      this.sendT = 0;
      this.seq++;
      this.send({ t: 'fi', q: this.seq, i: [r2(ctl.mx), r2(ctl.mz), ctl.sprint ? 1 : 0, this.jLatch ? 1 : 0, this.kLatch ? 1 : 0] });
      this.jLatch = false; this.kLatch = false;
    }
    this.interpolate(dt);
    // o seu jogador responde na hora
    const me = this.players[this.T[this.mi].ctrl];
    if (!this.lockMe && this.gotSnap && this.state === ST.PLAY) {
      const has = this.ball.owner === me.i;
      moveControlled(me, ctl.mx, ctl.mz, ctl.sprint, has, dt);
      this.hist.push({ q: this.seq, x: me.x, z: me.z });
      if (this.hist.length > 120) this.hist.shift();
      if (has) { const [x, z] = dribblePos(me); this.ball.x = x; this.ball.z = z; this.ball.y = BALL_R; }
    }
    this.common(dt, I);
  }

  interpolate(dt) {
    if (this.rt === null || !this.buf.length) return;
    this.rt += dt;
    const target = this.latest - 0.11;
    if (Math.abs(target - this.rt) > 0.6) this.rt = target; else this.rt += (target - this.rt) * Math.min(1, dt * 2);
    let a = this.buf[0], b = a;
    for (let i = 0; i < this.buf.length; i++) {
      if (this.buf[i].T <= this.rt) a = this.buf[i];
      if (this.buf[i].T >= this.rt) { b = this.buf[i]; break; }
      b = this.buf[i];
    }
    const k = b.T > a.T ? clamp((this.rt - a.T) / (b.T - a.T), 0, 1) : 1;
    const ci = this.T[this.mi].ctrl;
    const canPred = !this.lockMe && this.gotSnap && this.state === ST.PLAY;
    for (let i = 0; i < 22; i++) {
      if (i === ci && canPred) continue;
      const p = this.players[i], A = a.pl[i], B = b.pl[i];
      p.x = A[0] + (B[0] - A[0]) * k;
      p.z = A[1] + (B[1] - A[1]) * k;
      let d = B[2] - A[2];
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw = A[2] + d * k;
      p.vx = B[3]; p.vz = B[4];
      p.anim = B[5];
    }
    const BA = a.ba, BB = b.ba, ball = this.ball;
    ball.x = BA[0] + (BB[0] - BA[0]) * k;
    ball.y = BA[1] + (BB[1] - BA[1]) * k;
    ball.z = BA[2] + (BB[2] - BA[2]) * k;
  }

  statsNow() { return this.tbNet || super.statsNow(); }
}
