// Pista Quente no navegador: dirige o próprio carro na hora, recebe os outros do servidor e mostra a corrida.
import { sfx, carEngine, carEngineStop } from '../audio.js';
import { SalaBase, r2, lerpAng } from './salabase.js';
import { trackOf, newCar, stepCar, bump, RACE_CARS, RACE_COLORS } from '/shared/pista.js';

export class PistaClient extends SalaBase {
  constructor(o) {
    super(o);
    this.reset();
    this.preview = { track: 'neon', car: 'hatch', color: RACE_COLORS[0] };
    try { Object.assign(this.preview, JSON.parse(localStorage.getItem('vds-sala-pistaquente') || '{}')); } catch { /* sem armazenamento */ }
  }

  reset() {
    this.car = null; this.tr = null; this.info = []; this.others = []; this.myI = 0; this.camMode = 0; this.myPos = 1; this.lastPos = 0; this.lap = 0;
    this.msg = ''; this.msgT = 0; this.hitCd = 0; this.input0 = { t: 0, s: 0, d: false, b: false };
  }

  setPreview(f) { Object.assign(this.preview, f); }

  onBegin() {
    this.reset();
    const I = this.init;
    this.tr = trackOf(I.track);
    this.car = newCar(this.tr, 0, I.def, this.name);
    Object.assign(this.car, { x: I.x, z: I.z, yaw: I.yaw, i: 0 });
    this.car.i = 0;
    this.myI = I.me;
    this.info = I.cars;
    this.others = I.cars.map(() => ({ x: 0, z: 0, yaw: 0, spd: 0, fl: 0, lap: 0, pos: 0, tx: 0, tz: 0, tyaw: 0, seen: false }));
    this.st = 0; this.ct = 4; this.tl = 0; this.laps = I.laps;
  }

  onEnd() { this.car = null; carEngineStop(); }
  silence() { carEngineStop(); }
  heavy() { return this.car && this.car.boost ? 0.5 : 0.15; }

  onSnap(s) {
    this.st = s.st; this.tl = s.tl; this.ct = s.ct; this.paused = !!s.pz;
    if (s.i) this.info = s.i;
    s.c.forEach((e, i) => {
      const o = this.others[i];
      if (!o) return;
      [o.tx, o.tz, o.tyaw, o.spd, o.fl, o.lap, o.pos] = e;
      if (!o.seen) { o.x = o.tx; o.z = o.tz; o.yaw = o.tyaw; o.seen = true; }
      o.at = performance.now();
    });
    const me = s.c[this.myI];
    if (me) {
      if (this.lastPos && me[6] < this.lastPos) this.onEvent('kill');
      this.lastPos = me[6];
      this.myPos = me[6];
      if (me[5] > this.lap) {
        this.lap = me[5];
        if (this.lap < this.laps) { this.msg = this.lap === this.laps - 1 ? 'ÚLTIMA VOLTA' : `VOLTA ${this.lap + 1}`; this.msgT = 2; }
        if (!this.muted) sfx('gtPad');
      }
      this.finished = !!(me[4] & 4);
    }
  }

  update(dt, I) {
    if (!this.car) return;
    this.msgT = Math.max(0, this.msgT - dt);
    this.hitCd = Math.max(0, this.hitCd - dt);
    this.board = !!(I.keys && I.keys.has('Tab'));
    if (this.st === 0) this.ct = Math.max(0, this.ct - dt);
    if (this.st === 1 && !this.paused) this.tl += dt;
    if (I.pressed && I.pressed.has('KeyC')) this.camMode = (this.camMode + 1) % 3;
    const k = c => I.keys.has(c);
    const c = this.car;
    if (this.st === 1 && !this.finished && !this.paused) {
      let t = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      let s = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0);
      if (I.joyY || I.joyX) { t = -I.joyY > 0.15 ? 1 : -I.joyY < -0.3 ? -1 : 0; s = -I.joyX; }
      if (I.fire) t = 1;
      const d = k('ShiftLeft') || k('ShiftRight') || !!I.aim;
      const b = k('Space') || !!I.jump;
      stepCar(this.tr, c, { t, s, d, b }, dt);
      if (c.hit > 7 && this.hitCd <= 0) { this.hitCd = 0.5; if (!this.muted) sfx('car'); this.onEvent('crash'); }
      // volta para o meio da pista
      if (k('KeyR') || I.reload) {
        const p = this.tr.S[c.i];
        c.x = p.x; c.z = p.z; c.yaw = p.yaw; c.vx = 0; c.vz = 0;
      }
      this.others.forEach((o, i) => { if (i !== this.myI && o.seen && !(o.fl & 8) && bump(c, o, false) && this.hitCd <= 0) { this.hitCd = 0.5; if (!this.muted) sfx('car'); } });
    } else if (this.finished) {
      c.vx *= Math.pow(0.4, dt); c.vz *= Math.pow(0.4, dt);
      c.x += c.vx * dt; c.z += c.vz * dt;
      c.spd = Math.hypot(c.vx, c.vz);
    }
    if (!this.muted) carEngine(c.spd, c.boost);
    // os outros: segue o último estado, adiantando pela velocidade para não andar aos pulos
    const now = performance.now();
    this.others.forEach((o, i) => {
      if (i === this.myI || !o.seen) return;
      const lag = Math.min(0.2, (now - (o.at || now)) / 1000);
      const fx = Math.sin(o.tyaw), fz = Math.cos(o.tyaw);
      const K = 1 - Math.exp(-dt * 10);
      o.x += (o.tx + fx * o.spd * lag - o.x) * K;
      o.z += (o.tz + fz * o.spd * lag - o.z) * K;
      o.yaw = lerpAng(o.yaw, o.tyaw, K);
    });
    this.send(dt, [r2(c.x), r2(c.z), r2(c.yaw), r2(c.vx), r2(c.vz), (c.drift ? 1 : 0) | (c.boost ? 2 : 0)]);
  }

  snap() {
    if (!this.online || !this.car) {
      return { m: 1, menu: 1, tk: this.preview.track, car: RACE_CARS[this.preview.car] ? this.preview.car : 'hatch', col: this.preview.color, t: this.menuT, fq: this.q };
    }
    const c = this.car;
    return {
      m: 1, tk: this.init.track, st: this.st, ct: r2(this.ct), tl: r2(this.tl), lp: this.laps, me: this.myI,
      x: r2(c.x), z: r2(c.z), yaw: r2(c.yaw), spd: r2(c.spd), nit: Math.round(c.nitro), dr: c.drift ? 1 : 0, bo: c.boost ? 1 : 0, cut: c.cut ? 1 : 0, cam: this.camMode,
      lap: this.lap, pos: this.myPos, msg: this.msgT > 0 ? this.msg : '', board: this.board ? 1 : 0, fin: this.finished ? 1 : 0, info: this.info,
      c: this.others.map(o => [r2(o.x), r2(o.z), r2(o.yaw), r2(o.spd), o.fl, o.lap, o.pos]),
      fq: this.q, fc: this.qc,
    };
  }
}
