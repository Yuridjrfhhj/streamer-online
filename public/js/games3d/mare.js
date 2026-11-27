// Maré Mansa no navegador: mira, lança, fisga e briga com o peixe. O servidor diz quando o peixe morde e confere a pescaria.
import { sfx } from '../audio.js';
import { SalaBase, r2, clamp } from './salabase.js';
import { pierOf, SPECIES, CAST_MIN, CAST_MAX, LAKE_R } from '/shared/mare.js';

export const kgText = v => (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace('.', ',') + ' kg';

export class MareClient extends SalaBase {
  constructor(o) { super(o); this.reset(); }

  reset() {
    this.pier = null; this.aim = 0; this.yaw = 0; this.ch = 0; this.chDir = 1; this.charging = false; this.guard = 0; this.hold = 0;
    this.fst = 0; this.ten = 0.3; this.prog = 0; this.surge = false; this.surgeT = 2; this.slack = 0; this.over = 0; this.fi = null; this.sent = false;
    this.info = []; this.msg = ''; this.msgT = 0; this.fxSeen = 0; this.card = null; this.cardT = 0; this.feed = []; this.bt = 0; this.bt0 = 1;
    this.castT = 0; this.cx = 0; this.cz = 0; this.lid = -1; this.reelSfx = 0;
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.myI = I.me; this.info = I.info;
    this.pier = pierOf(I.slot);
    this.yaw = this.pier.yaw;
  }
  onEnd() { this.pier = null; }
  heavy() { return this.fst === 3 ? 0.3 : 0.05; }
  say(text, t) { this.msg = text; this.msgT = t; }

  onSnap(s, y) {
    this.paused = !!s.pz;
    if (s.i) this.info = s.i;
    if (y) {
      if (this.lid < 0) this.lid = y.lid;
      if (y.st !== this.fst && this.hold <= 0) {
        if (y.st === 2) { this.bt0 = Math.max(0.3, y.bt); if (!this.muted) sfx('mmBite'); }
        if (y.st === 3) {
          this.ten = 0.4; this.prog = 0; this.surge = false; this.surgeT = 1.2 + Math.random(); this.slack = 0; this.over = 0; this.sent = false;
          this.say('Fisgou! Segure para recolher e solte quando ele puxar', 3.5);
          this.onEvent('hit');
        }
        if (y.st === 1 && this.fst === 2) this.say('Ele levou a isca...', 2);
        this.fst = y.st;
      }
      this.bt = y.bt; this.fi = y.fi;
      if (y.lid !== this.lid && y.last) {
        this.lid = y.lid; this.card = y.last; this.cardT = 4.5;
        const rare = y.last[0] >= 5;
        this.onEvent(rare ? 'epic' : 'collect');
        if (!this.muted) sfx(rare ? 'ach' : 'good');
      }
    }
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      if (f.k === 'catch' && f.p !== this.myI) {
        this.feed.push({ t: 6, text: `${(this.info[f.p] || ['?'])[0]} pegou ${SPECIES[f.sp].name} de ${kgText(f.kg)}` });
        if (this.feed.length > 4) this.feed.shift();
      }
    }
  }

  cast() {
    const d = CAST_MIN + this.ch * (CAST_MAX - CAST_MIN);
    let x = this.pier.x + Math.sin(this.yaw) * d, z = this.pier.z + Math.cos(this.yaw) * d;
    const r = Math.hypot(x, z);
    if (r > LAKE_R - 2) { x *= (LAKE_R - 2) / r; z *= (LAKE_R - 2) / r; }
    this.act(['cast', r2(x), r2(z)]);
    this.fst = 1; this.hold = 0.5; this.guard = 0.9; this.castT = 0.7; this.cx = x; this.cz = z;
    if (!this.muted) sfx('mmCast');
  }

  lose(text) {
    this.sent = true;
    this.act(['lost']);
    this.say(text, 2.6);
    this.onEvent('fail');
    if (!this.muted) sfx('mmSnap');
    this.fst = 0; this.hold = 0.45; this.guard = 0.5;
  }

  // a briga: recolher estica a linha, e quando o peixe dá um puxão é hora de soltar
  fight(dt, reeling) {
    const f = this.fi[2];
    this.surgeT -= dt;
    if (this.surgeT <= 0) {
      this.surge = !this.surge;
      this.surgeT = this.surge ? 0.7 + f * 1.1 + Math.random() * 0.6 : 2.8 - f * 1.4 + Math.random() * 1.6;
      if (this.surge && !this.muted) sfx('mmSurge');
    }
    const pull = this.surge ? 0.15 + f * 0.95 : 0.1 + f * 0.25;
    const target = reeling ? 0.45 + pull : pull * 0.5;
    this.ten += (target - this.ten) * (target > this.ten ? 1.9 : 1.5) * dt;
    if (reeling) this.prog += dt * (this.surge ? 0.03 : 0.26 - f * 0.12); else this.prog -= dt * (this.surge ? 0.03 + f * 0.05 : 0.012);
    this.prog = clamp(this.prog, 0, 1);
    this.over = this.ten >= 1 ? this.over + dt : Math.max(0, this.over - dt * 2);
    this.slack = this.ten < 0.12 ? this.slack + dt : 0;
    if (reeling) { this.reelSfx -= dt; if (this.reelSfx <= 0) { this.reelSfx = 0.1; if (!this.muted) sfx('mmReel'); } }
    if (this.sent) return;
    if (this.over > 0.5) this.lose('A linha estourou!');
    else if (this.slack > 2.6) this.lose('Linha frouxa: o peixe escapou');
    else if (this.prog >= 1) { this.sent = true; this.act(['caught']); }
  }

  update(dt, I) {
    if (!this.pier) return;
    this.msgT -= dt; this.cardT -= dt; this.hold -= dt; this.guard -= dt;
    this.castT = Math.max(0, this.castT - dt);
    if (this.fst === 2) this.bt = Math.max(0, this.bt - dt);
    for (const f of this.feed) f.t -= dt;
    if (this.feed.length && this.feed[0].t <= 0) this.feed.shift();
    const w = this.w;
    const k = c => I.keys.has(c);
    const run = !!w && w.st === 1 && !this.paused;
    const turn = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0) - (I.joyX || 0);
    if (this.fst === 0 || this.fst === 4) this.aim = clamp(this.aim + turn * 1.2 * dt, -1.1, 1.1);
    this.yaw = this.pier.yaw + this.aim;
    const hold = !!I.fire || k('Space');
    const edge = !!I.fireEdge || (I.pressed && I.pressed.has('Space'));
    if (run) {
      if (this.fst === 0) {
        if (!this.charging && edge && this.guard <= 0) { this.charging = true; this.ch = 0; this.chDir = 1; }
        if (this.charging) {
          if (hold) {
            this.ch += this.chDir * dt * 0.85;
            if (this.ch >= 1) { this.ch = 1; this.chDir = -1; } else if (this.ch <= 0.05 && this.chDir < 0) this.chDir = 1;
          } else { this.charging = false; this.cast(); }
        }
      } else if (this.fst === 1) {
        if (edge && this.guard <= 0) { this.act(['reel']); this.fst = 0; this.hold = 0.45; this.guard = 0.35; }
      } else if (this.fst === 2) {
        if (edge) this.act(['hook']);
      } else if (this.fst === 3 && this.fi) this.fight(dt, hold);
    } else this.charging = false;
    this.send(dt, [r2(this.yaw), r2(this.prog), r2(this.ten), this.charging ? r2(this.ch) : 0]);
  }

  snap() {
    if (!this.online || !this.w) return { m: 1, menu: 1, t: r2(this.menuT), fq: this.q };
    const w = this.w;
    return {
      m: 1, g: 'mm', st: w.st, ct: w.ct, tl: w.tl, f: w.f, p: w.p, i: this.info, me: this.myI,
      yaw: r2(this.yaw), ch: this.charging ? r2(this.ch) : 0, my: this.fst, ten: r2(this.ten), prog: r2(this.prog), sg: this.surge ? 1 : 0,
      bt: this.fst === 2 ? r2(this.bt) : 0, bt0: r2(this.bt0), card: this.cardT > 0 ? this.card : null, msg: this.msgT > 0 ? this.msg : '', feed: this.feed.map(f => f.text),
      cst: r2(this.castT), cx: r2(this.cx), cz: r2(this.cz), fq: this.q, fc: this.qc,
    };
  }
}
