// Casco Duro no navegador: dirige o próprio tanque e gira a torre na hora; os tiros, o dano e o placar vêm do servidor.
import { sfx, carEngine, carEngineStop } from '../audio.js';
import { SalaBase, r2, clamp, lerpAng } from './salabase.js';
import { mapOf, stepTank, turnTurret, pushOut, RELOAD, TANK_R } from '/shared/casco.js';

export class CascoClient extends SalaBase {
  constructor(o) { super(o); this.reset(); this.preview = { map: 'duna' }; }

  reset() {
    this.M = null; this.me = null; this.aim = 0; this.zoom = false; this.info = []; this.others = []; this.myI = 0; this.team = 0;
    this.hp = 100; this.rl = 0; this.dead = 0; this.lastRs = -1; this.fxSeen = 0; this.hitT = 0; this.hitD = 0; this.hurtT = 0; this.rec = 0; this.feed = []; this.wasReady = true;
  }
  setPreview(f) { this.preview.map = f.map; }

  onBegin() {
    this.reset();
    const I = this.init;
    this.M = mapOf(I.map);
    this.myI = I.me; this.team = I.team; this.info = I.info;
    this.me = { x: I.x, z: I.z, hull: I.hull, tur: I.hull, spd: 0 };
    this.aim = I.hull;
    this.others = I.info.map(() => ({ x: 0, z: 0, hull: 0, tur: 0, hp: 100, fl: 0, k: 0, d: 0, spd: 0, tx: 0, tz: 0, th: 0, tt: 0, seen: false }));
  }
  onEnd() { this.me = null; carEngineStop(); }
  silence() { carEngineStop(); }
  heavy() { return this.rec > 0 ? 0.6 : 0.2; }

  onSnap(s, y) {
    this.paused = !!s.pz;
    if (s.i) this.info = s.i;
    s.t.forEach((e, i) => {
      const o = this.others[i];
      if (!o) return;
      [o.tx, o.tz, o.th, o.tt, o.hp, o.fl, o.k, o.d, o.spd] = e;
      if (!o.seen || Math.hypot(o.tx - o.x, o.tz - o.z) > 15) { o.x = o.tx; o.z = o.tz; o.hull = o.th; o.tur = o.tt; o.seen = true; }
    });
    if (y) {
      this.hp = y.hp; this.dead = y.dead;
      if (y.rl < this.rl - 0.4 || y.rl > this.rl + 0.4) this.rl = y.rl;
      if (y.rs[0] !== this.lastRs) {
        if (this.lastRs >= 0) { this.me.x = y.rs[1]; this.me.z = y.rs[2]; this.me.hull = this.me.tur = this.aim = y.rs[3]; this.me.spd = 0; }
        this.lastRs = y.rs[0];
      }
    }
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      const d = this.me ? Math.hypot(f.x - this.me.x, f.z - this.me.z) : 99;
      if (f.k === 'fire' && f.by !== this.myI && !this.muted) sfx(d < 45 ? 'cdFire' : 'cdFar');
      else if (f.k === 'hit') {
        if (f.by === this.myI) { this.hitT = 0.9; this.hitD = f.d; this.onEvent('hit'); if (!this.muted) sfx('cdHit'); }
        if (f.to === this.myI) { this.hurtT = 0.7; if (!this.muted) sfx('fvHurt'); } else if (f.by !== this.myI && d < 40 && !this.muted) sfx('cdHit');
      } else if (f.k === 'boom') {
        const a = (this.info[f.by] || ['?'])[0], b = (this.info[f.to] || ['?'])[0];
        this.feed.push({ t: 6, a, b, ta: (this.info[f.by] || [0, 0, 0])[2], tb: (this.info[f.to] || [0, 0, 0])[2], me: f.by === this.myI || f.to === this.myI });
        if (this.feed.length > 5) this.feed.shift();
        if (f.by === this.myI) this.onEvent('kill');
        if (f.to === this.myI) this.onEvent('death');
        if (!this.muted && d < 90) sfx('cdBoom');
      }
    }
  }

  update(dt, I) {
    const t = this.me;
    if (!t) return;
    this.hitT -= dt; this.hurtT -= dt; this.rec = Math.max(0, this.rec - dt * 3);
    for (const f of this.feed) f.t -= dt;
    if (this.feed.length && this.feed[0].t <= 0) this.feed.shift();
    this.aim -= I.dx * (this.zoom ? 0.45 : 1);
    this.board = !!(I.keys && I.keys.has('Tab'));
    const w = this.w;
    const run = !!w && w.st === 1 && !this.paused && this.dead <= 0;
    const k = c => I.keys.has(c);
    this.zoom = run && !!I.aim;
    if (run) {
      let thr = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      let turn = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0);
      if (I.joyY || I.joyX) { thr = clamp(-I.joyY * 1.3, -1, 1); turn = clamp(-I.joyX * 1.3, -1, 1); }
      stepTank(this.M, t, { thr, turn }, dt);
      // os outros tanques são sólidos
      this.others.forEach((o, i) => {
        if (i === this.myI || !o.seen || (o.fl & 9)) return;
        const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz);
        if (d < TANK_R * 2 && d > 0.01) { t.x += dx / d * (TANK_R * 2 - d); t.z += dz / d * (TANK_R * 2 - d); t.spd *= 0.9; pushOut(this.M, t); }
      });
      turnTurret(t, this.aim, dt);
      this.rl = Math.max(0, this.rl - dt);
      if (this.rl <= 0 && !this.wasReady && !this.muted) sfx('cdReady');
      this.wasReady = this.rl <= 0;
      if ((I.fireEdge || I.fire) && this.rl <= 0) {
        this.act(['fire', r2(t.tur)]);
        this.rl = RELOAD; this.rec = 1; this.wasReady = false;
        if (!this.muted) sfx('cdFire');
      }
    } else if (this.dead > 0) { t.spd = 0; this.dead = Math.max(0, this.dead - dt); }
    if (!this.muted) carEngine(Math.abs(t.spd) * 2.2 + 3, false);
    const K = 1 - Math.exp(-dt * 10);
    this.others.forEach((o, i) => {
      if (i === this.myI || !o.seen) return;
      const lag = 0.08;
      o.x += (o.tx + Math.sin(o.th) * o.spd * lag - o.x) * K; o.z += (o.tz + Math.cos(o.th) * o.spd * lag - o.z) * K;
      o.hull = lerpAng(o.hull, o.th, K); o.tur = lerpAng(o.tur, o.tt, K);
    });
    this.send(dt, [r2(t.x), r2(t.z), r2(t.hull), r2(t.tur), r2(t.spd)]);
  }

  snap() {
    if (!this.online || !this.me || !this.w) return { m: 1, menu: 1, mp: this.preview.map, t: r2(this.menuT), fq: this.q };
    const w = this.w, t = this.me;
    return {
      m: 1, g: 'cd', mp: this.M.id, st: w.st, ct: w.ct, tl: w.tl, sc: w.sc, cap: w.cap, own: w.own, ctd: w.ctd, i: this.info, me: this.myI, team: this.team,
      x: r2(t.x), z: r2(t.z), hull: r2(t.hull), tur: r2(t.tur), spd: r2(t.spd), aim: r2(this.aim), zoom: this.zoom ? 1 : 0, hp: this.hp, rl: r2(this.rl), dead: this.dead, rec: r2(this.rec),
      hit: this.hitT > 0 ? this.hitD : 0, hurt: this.hurtT > 0 ? 1 : 0, board: this.board ? 1 : 0, feed: this.feed.map(f => [f.a, f.b, f.ta, f.tb, f.me ? 1 : 0]),
      t: this.others.map(o => [r2(o.x), r2(o.z), r2(o.hull), r2(o.tur), o.hp, o.fl, o.k, o.d, o.spd]), sh: w.sh, fx: w.fx, fq: this.q, fc: this.qc,
    };
  }
}
