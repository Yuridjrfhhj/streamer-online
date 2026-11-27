// Neve Solta no navegador: a prancha do jogador desce simulada aqui; o servidor confere portões, chegada e desce os bots.
import { sfx } from '../audio.js';
import { SalaBase, r2, clamp, lerpAng } from './salabase.js';
import { courseOf, newRider, stepRider, heightAt, MOUNTS } from '/shared/neve.js';

export class NeveClient extends SalaBase {
  constructor(o) { super(o); this.reset(); this.preview = { mt: 'pico' }; }
  setPreview(f) { this.preview.mt = f.mt; }

  reset() {
    this.C = null; this.me = null; this.info = []; this.others = []; this.myI = 0; this.st = 0; this.ct = 4; this.t = 0;
    this.msg = ''; this.msgT = 0; this.pos = 1; this.lastPos = 0; this.finT = 0; this.gs = []; this.carveT = 0; this.trick = ''; this.trickT = 0; this.crashes = 0;
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.C = courseOf(I.mt);
    this.myI = I.me; this.info = I.info;
    this.me = newRider(I.me);
    this.me.x = I.x; this.me.z = I.z; this.me.y = heightAt(this.C, I.x, I.z);
    this.gs = this.C.gates.map(() => 0);
    this.others = I.info.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, fl: 0, sp: 0, gp: 0, pen: 0, fin: 0, pos: 0, spin: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, seen: false }));
  }
  onEnd() { this.me = null; this.C = null; }
  heavy() { return this.me && this.me.sp > 20 ? 0.3 : 0.15; }
  say(text, t = 2) { this.msg = text; this.msgT = t; }

  onSnap(s) {
    this.paused = !!s.pz;
    this.st = s.st; this.ct = s.ct; this.t = s.t;
    if (s.i) this.info = s.i;
    s.p.forEach((e, i) => {
      const o = this.others[i];
      if (!o) return;
      [o.tx, o.ty, o.tz, o.tyaw, o.fl, o.sp, o.gp, o.pen, o.fin, o.pos, o.spin] = e;
      if (!o.seen || Math.abs(o.tz - o.z) > 25) { o.x = o.tx; o.y = o.ty; o.z = o.tz; o.yaw = o.tyaw; o.seen = true; }
    });
    const mine = s.p[this.myI];
    if (mine) {
      if (this.lastPos && mine[9] < this.lastPos && this.st === 1) this.onEvent('kill');
      this.lastPos = mine[9]; this.pos = mine[9];
      if (mine[8] && !this.finT) this.finT = mine[8];
    }
  }

  update(dt, I) {
    const p = this.me;
    if (!p) return;
    this.msgT -= dt; this.trickT -= dt;
    this.board = !!(I.keys && I.keys.has('Tab'));
    if (this.st === 0) this.ct = Math.max(0, this.ct - dt);
    const run = this.st === 1 && !this.paused && !p.fin;
    if (this.st === 1 && !this.paused) this.t += dt;
    const k = c => I.keys.has(c);
    let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    if (I.joyX) steer = clamp(I.joyX * 1.4, -1, 1);
    // a câmera olha morro abaixo: direita na tela é -x no mundo
    const inp = run ? { steer: -steer, tuck: k('KeyW') || k('ArrowUp') || (I.joyY || 0) < -0.4 || !!I.fire, brake: k('KeyS') || k('ArrowDown') || k('Space') || (I.joyY || 0) > 0.5 || !!I.aim } : { steer: 0, tuck: false, brake: this.st === 1 };
    if (this.st >= 1 && !this.paused) {
      const ev = stepRider(this.C, p, inp, dt);
      if (ev.gate !== undefined) { this.gs[ev.gate] = 1; this.act(['gate', ev.gate]); this.onEvent('collect'); if (!this.muted) sfx('nsGate'); }
      if (ev.miss !== undefined) { this.gs[ev.miss] = 2; this.say('Perdeu o portão: +3 s', 1.6); this.onEvent('fail'); if (!this.muted) sfx('nsMiss'); }
      if (ev.jump && !this.muted) sfx('nsJump');
      if (ev.trick) { this.trick = `${ev.trick}°!`; this.trickT = 1.8; this.onEvent(ev.trick >= 720 ? 'epic' : 'streak'); if (!this.muted) sfx('nsTrick'); } else if (ev.land && !ev.crash && !this.muted) sfx('nsLand');
      if (ev.crash) { this.crashes++; this.say('Tombo!', 1.4); this.onEvent('crash'); if (!this.muted) sfx('nsCrash'); }
      if (ev.bump && !this.muted) sfx('tpBonk');
      if (ev.fin) { this.act(['fin']); this.say('Chegou!', 3); if (!this.muted) sfx('ach'); }
      this.spray = !!ev.spray;
      if (ev.spray && p.sp > 6) { this.carveT -= dt; if (this.carveT <= 0) { this.carveT = 0.22; if (!this.muted) sfx('nsCarve'); } }
    }
    const K = 1 - Math.exp(-dt * 10);
    this.others.forEach((o, i) => {
      if (i === this.myI || !o.seen) return;
      const lag = 0.06;
      o.x += (o.tx + Math.sin(o.tyaw) * o.sp * lag - o.x) * K; o.z += (o.tz + Math.cos(o.tyaw) * o.sp * lag - o.z) * K; o.y += (o.ty - o.y) * K;
      o.yaw = lerpAng(o.yaw, o.tyaw, K);
    });
    this.fl = (p.air ? 1 : 0) | (p.tumble > 0 ? 2 : 0);
    this.send(dt, [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), this.fl, r2(p.sp), r2(p.spin)]);
  }

  snap() {
    if (!this.online || !this.me) return { m: 1, menu: 1, mt: this.preview.mt in MOUNTS ? this.preview.mt : 'pico', t: r2(this.menuT), fq: this.q };
    const p = this.me;
    return {
      m: 1, g: 'ns', mt: this.C.id, st: this.st, ct: r2(this.ct), t: r2(this.t), me: this.myI, i: this.info,
      x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), sp: r2(p.sp), spin: r2(p.spin), lean: r2(p.lean), fl: this.fl || 0, spr: this.spray ? 1 : 0,
      gp: p.gates, gm: p.missed, nx: p.next, gs: this.gs.join(''), pos: this.pos, fin: p.fin ? 1 : 0, ft: this.finT, cr: this.crashes,
      msg: this.msgT > 0 ? this.msg : '', tr: this.trickT > 0 ? this.trick : '', board: this.board ? 1 : 0,
      p: this.others.map(o => [r2(o.x), r2(o.y), r2(o.z), r2(o.yaw), o.fl, o.sp, o.gp, o.pen, o.fin, o.pos, o.spin]), fq: this.q, fc: this.qc,
    };
  }
}
