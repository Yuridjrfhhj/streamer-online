// Tropeço no navegador: o boneco do jogador é simulado aqui (corre, pula, leva pancada, cai), e o servidor
// guarda os pontos de controle, a chegada e os outros corredores.
import { sfx, stepSfx } from '../audio.js';
import { SalaBase, r2, clamp, lerpAng } from './salabase.js';
import { courseOf, newRunner, stepRunner, floorAt } from '/shared/tropeco.js';

export class TropecoClient extends SalaBase {
  constructor(o) { super(o); this.reset(); }

  reset() {
    this.C = null; this.me = null; this.cy = 0; this.cp = 0.32; this.info = []; this.others = []; this.myI = 0;
    this.down = new Map(); this.tileT = new Map(); this.srvDown = []; this.msg = ''; this.msgT = 0; this.t = 0; this.st = 0; this.ct = 4;
    this.pos = 1; this.lastPos = 0; this.finT = 0; this.stepAcc = 0; this.falls = 0; this.gy = 0;
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.C = courseOf(I.seed);
    this.myI = I.me; this.info = I.info;
    this.me = newRunner(I.me);
    this.me.x = I.x; this.me.z = I.z;
    this.others = I.info.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, fl: 0, cp: 0, pos: 0, fin: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, seen: false }));
  }
  onEnd() { this.me = null; this.C = null; }
  heavy() { return 0.2; }
  say(text, t = 2) { this.msg = text; this.msgT = t; }

  onSnap(s) {
    this.paused = !!s.pz;
    this.st = s.st; this.ct = s.ct; this.t = s.t; this.srvDown = s.tf || [];
    if (s.i) this.info = s.i;
    s.p.forEach((e, i) => {
      const o = this.others[i];
      if (!o) return;
      [o.tx, o.ty, o.tz, o.tyaw, o.fl, o.cp, o.pos, o.fin] = e;
      if (!o.seen || Math.abs(o.tz - o.z) > 12 || Math.abs(o.ty - o.y) > 8) { o.x = o.tx; o.y = o.ty; o.z = o.tz; o.yaw = o.tyaw; o.seen = true; }
    });
    const mine = s.p[this.myI];
    if (mine) {
      if (this.lastPos && mine[6] < this.lastPos && this.st === 1) this.onEvent('kill');
      this.lastPos = mine[6]; this.pos = mine[6];
      if (mine[7] && !this.finT) this.finT = mine[7];
    }
  }

  update(dt, I) {
    const p = this.me;
    if (!p) return;
    this.msgT -= dt;
    this.cy -= I.dx;
    this.cp = clamp(this.cp + I.dy, -0.15, 1.1);
    this.board = !!(I.keys && I.keys.has('Tab'));
    if (this.st === 0) this.ct = Math.max(0, this.ct - dt);
    const run = this.st === 1 && !this.paused;
    if (run) this.t += dt;
    const k = c => I.keys.has(c);
    let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    if (I.joyY || I.joyX) { f -= I.joyY; r += I.joyX; }
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const sin = Math.sin(this.cy), cos = Math.cos(this.cy);
    const inp = { mx: 0, mz: 0, jump: false };
    if (run && !p.fin) {
      inp.mx = sin * f - cos * r; inp.mz = cos * f + sin * r;
      inp.jump = k('Space') || !!I.jump || (I.pressed && I.pressed.has('Space'));
    }
    // pisos falsos caídos: os meus e os que o servidor avisou
    for (const [id, until] of this.down) if (until < this.t) this.down.delete(id);
    const down = new Set(this.down.keys());
    for (const id of this.srvDown) down.add(id);
    this.downNow = down;
    if (this.st >= 1) {
      const ev = stepRunner(this.C, this.t, p, inp, dt, down);
      if (ev.jump && !this.muted) sfx('tpJump');
      if (ev.hit) { if (!this.muted) sfx('tpBonk'); this.onEvent('fail'); }
      if (ev.fell) { this.falls++; this.say('Caiu! De volta ao último ponto', 1.8); if (!this.muted) sfx('tpFall'); this.onEvent('fail'); }
      if (ev.cp) { this.act(['cp', ev.cp]); this.say(`Ponto de controle ${ev.cp} de ${this.C.cps.length - 1}`, 1.8); if (!this.muted) sfx('tpCheck'); this.onEvent('collect'); }
      if (ev.fin) { this.act(['fin']); this.say('Chegou!', 3); if (!this.muted) sfx('ach'); }
      // piso falso: aguenta um instante e despenca
      if (ev.tile !== undefined) {
        const t0 = this.tileT.get(ev.tile);
        if (t0 === undefined) this.tileT.set(ev.tile, this.t);
        else if (this.t - t0 > 0.24) { this.tileT.delete(ev.tile); this.down.set(ev.tile, this.t + 3.5); this.act(['tile', ev.tile]); if (!this.muted) sfx('ftBreak'); }
      }
      // os outros corredores empurram de leve
      for (let i = 0; i < this.others.length; i++) {
        const o = this.others[i];
        if (i === this.myI || !o.seen || (o.fl & 8) || Math.abs(o.y - p.y) > 1.2) continue;
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
        if (d < 0.75 && d > 0.01) { p.x += dx / d * (0.75 - d) * 0.5; p.z += dz / d * (0.75 - d) * 0.5; }
      }
      const sp = Math.hypot(p.vx, p.vz);
      if (p.ground && sp > 2) { this.stepAcc += sp * dt; if (this.stepAcc > 2.2) { this.stepAcc = 0; if (!this.muted) stepSfx(0.16); } }
    }
    this.gy = p.y > 0 && floorAt(this.C, this.t, p.x, p.z, down) ? 0 : p.y > 0 ? -99 : 0;
    const K = 1 - Math.exp(-dt * 12);
    this.others.forEach((o, i) => {
      if (i === this.myI || !o.seen) return;
      o.x += (o.tx - o.x) * K; o.y += (o.ty - o.y) * K; o.z += (o.tz - o.z) * K;
      o.yaw = lerpAng(o.yaw, o.tyaw, K);
    });
    const fl = (p.ground ? 0 : 1) | (p.tumble > 0 ? 2 : 0);
    this.fl = fl;
    this.send(dt, [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), fl]);
  }

  snap() {
    if (!this.online || !this.me) return { m: 1, menu: 1, sd: 7, t: r2(this.menuT), fq: this.q };
    const p = this.me;
    return {
      m: 1, g: 'tp', sd: this.C.seed, st: this.st, ct: r2(this.ct), t: r2(this.t), me: this.myI, i: this.info,
      x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), cy: r2(this.cy), cpi: r2(this.cp), fl: this.fl || 0, sp: r2(Math.hypot(p.vx, p.vz)), gy: this.gy,
      cp: p.cp, pos: this.pos, fin: p.fin ? 1 : 0, ft: this.finT, falls: this.falls, msg: this.msgT > 0 ? this.msg : '', board: this.board ? 1 : 0,
      p: this.others.map(o => [r2(o.x), r2(o.y), r2(o.z), r2(o.yaw), o.fl, o.cp, o.pos, o.fin]),
      tf: this.downNow ? [...this.downNow] : [], fq: this.q, fc: this.qc,
    };
  }
}
