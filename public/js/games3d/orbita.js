// Órbita Zero no navegador: a nave do jogador voa aqui (mouse guia, W/S potência, Shift impulso, clique atira),
// os lasers dele são conferidos aqui e o acerto vai para o servidor, que aplica o dano e devolve os outros pilotos.
import { sfx, carEngine, carEngineStop } from '../audio.js';
import { SalaBase, r2, clamp } from './salabase.js';
import { v3, qmul, qaxis, qnorm, fwdOf, upOf, qnlerp, fieldOf, bumpAt, rayBlocked, ARENA_R, BOLT_V, BOLT_LIFE, FIRE_CD, SHIP_R, SHIELD, HULL } from '/shared/orbita.js';

const R1 = v => Math.round(v * 10) / 10;

export class OrbitaClient extends SalaBase {
  constructor(o) { super(o); this.reset(); }

  reset() {
    this.F = fieldOf(); this.me = null; this.others = []; this.info = []; this.myI = 0;
    this.sx = 0; this.sy = 0; this.thr = 32; this.energy = 1; this.heat = 0; this.over = false; this.cd = 0; this.gun = 0;
    this.hp = HULL; this.sh = SHIELD; this.dead = 0; this.lastRs = -1; this.out = 0;
    this.bolts = []; this.fxSeen = 0; this.fxLocal = []; this.fxN = 1e6; this.feed = []; this.hitT = 0; this.hurtT = 0; this.shake = 0; this.msg = ''; this.msgT = 0; this.kl = 12;
    this.cam = null; this.camUp = [0, 1, 0]; this.bumpCd = 0;
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.myI = I.me; this.info = I.info; this.kl = I.kills;
    this.me = { p: [...I.p], q: [...I.q], spd: 30 };
    this.others = I.info.map(() => ({ p: [0, 0, 0], q: [0, 0, 0, 1], tp: [0, 0, 0], tq: [0, 0, 0, 1], hp: HULL, sh: SHIELD, fl: 0, k: 0, d: 0, spd: 0, seen: false }));
  }
  onEnd() { this.me = null; carEngineStop(); }
  silence() { carEngineStop(); }
  heavy() { return this.bolts.length > 10 ? 0.5 : 0.25; }

  onSnap(s, y) {
    this.paused = !!s.pz;
    if (s.i) this.info = s.i;
    this.kl = s.kl || this.kl;
    s.s.forEach((e, i) => {
      const o = this.others[i];
      if (!o) return;
      o.tp = [e[0], e[1], e[2]]; o.tq = [e[3], e[4], e[5], e[6]];
      [o.hp, o.sh, o.fl, o.k, o.d, o.spd] = [e[7], e[8], e[9], e[10], e[11], e[12]];
      if (!o.seen || v3.len(v3.sub(o.tp, o.p)) > 60) { o.p = [...o.tp]; o.q = [...o.tq]; o.seen = true; }
      o.at = performance.now();
    });
    if (y) {
      if (y.hp < this.hp || y.sh < this.sh - 0.5) { this.hurtT = 0.4; this.shake = Math.max(this.shake, 0.6); }
      this.hp = y.hp; this.sh = y.sh; this.dead = y.dead; this.out = y.out;
      if (y.rs !== this.lastRs) {
        if (this.lastRs >= 0 && this.me) { this.me.p = [...y.p]; this.me.q = [...y.q]; this.me.spd = 30; this.thr = 32; this.sx = this.sy = 0; this.cam = null; }
        this.lastRs = y.rs;
      }
    }
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      if (f.k === 'shot' && f.by !== this.myI) {
        this.bolts.push({ p: [...f.p], d: f.f, life: BOLT_LIFE, mine: false, c: f.by });
        if (!this.muted && this.me && v3.len(v3.sub(f.p, this.me.p)) < 120) sfx('ozLaserFar');
      } else if (f.k === 'hit' && f.to === this.myI && f.by >= 0) { if (!this.muted) sfx(f.s ? 'ozShield' : 'fvHurt'); } else if (f.k === 'boom') {
        const a = (this.info[f.by] || ['espaço'])[0], b = (this.info[f.to] || ['?'])[0];
        this.feed.push({ t: 6, a: f.by >= 0 ? a : 'colisão', b, ca: (this.info[f.by] || [0, 0, '#fff'])[2], cb: (this.info[f.to] || [0, 0, '#fff'])[2], me: f.by === this.myI || f.to === this.myI });
        if (this.feed.length > 5) this.feed.shift();
        if (f.by === this.myI) { this.onEvent('kill'); if (f.st >= 2) { this.onEvent(f.st >= 3 ? 'epic' : 'streak'); this.say(f.st >= 3 ? `${f.st} SEGUIDOS!` : 'DOIS SEGUIDOS!', 2); } }
        if (f.to === this.myI) { this.onEvent('death'); this.say('Nave destruída', 3); }
        if (!this.muted && this.me && v3.len(v3.sub(f.p, this.me.p)) < 260) sfx('ozBoom');
      }
    }
  }

  say(text, t) { this.msg = text; this.msgT = t; }

  update(dt, I) {
    const m = this.me;
    if (!m) return;
    this.msgT -= dt; this.hitT -= dt; this.hurtT -= dt; this.shake = Math.max(0, this.shake - dt * 2); this.bumpCd -= dt;
    for (const f of this.feed) f.t -= dt;
    if (this.feed.length && this.feed[0].t <= 0) this.feed.shift();
    this.board = !!(I.keys && I.keys.has('Tab'));
    const w = this.w, k = c => I.keys.has(c);
    const run = !!w && w.st === 1 && !this.paused && this.dead <= 0;
    // o mouse mexe uma "alavanca": quanto mais longe do centro, mais rápido a nave vira (e ela volta sozinha aos poucos)
    if (run) {
      this.sx = clamp(this.sx + I.dx * 3.6 + (I.joyX || 0) * dt * 3, -1, 1);
      this.sy = clamp(this.sy + I.dy * 3.6 + (I.joyY || 0) * dt * 3, -1, 1);
    }
    const back = Math.exp(-dt * 1.1);
    this.sx *= back; this.sy *= back;
    if (run) {
      const roll = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0);
      if (k('KeyW') || k('ArrowUp')) this.thr = Math.min(56, this.thr + 26 * dt);
      if (k('KeyS') || k('ArrowDown')) this.thr = Math.max(12, this.thr - 26 * dt);
      const boost = (k('ShiftLeft') || k('ShiftRight') || !!I.sprint || !!I.aim) && this.energy > 0.02;
      this.boosting = boost;
      if (boost) { this.energy = Math.max(0, this.energy - 0.32 * dt); if (!this.boostWas && !this.muted) sfx('ozBoost'); } else this.energy = Math.min(1, this.energy + 0.13 * dt);
      this.boostWas = boost;
      const want = boost ? 88 : this.thr;
      m.spd += clamp(want - m.spd, -40 * dt, (boost ? 60 : 24) * dt);
      // gira no próprio eixo: guinada (mouse x), arfagem (mouse y) e rolagem (A/D)
      const turn = 1 - Math.min(0.35, (m.spd - 30) / 160);
      m.q = qnorm(qmul(m.q, qmul(qaxis([0, 1, 0], -this.sx * 1.85 * turn * dt), qmul(qaxis([1, 0, 0], this.sy * 1.65 * turn * dt), qaxis([0, 0, 1], roll * 2.4 * dt)))));
      // tiro: aquece; esquentou demais, trava até esfriar
      this.cd -= dt;
      if (this.over && this.heat < 0.35) this.over = false;
      if ((I.fire || (I.keys && I.keys.has('Space'))) && this.cd <= 0 && !this.over) {
        this.cd = FIRE_CD; this.gun ^= 1;
        this.heat += 0.062;
        if (this.heat >= 1) { this.heat = 1; this.over = true; this.say('Laser superaqueceu!', 1.4); if (!this.muted) sfx('ozHeat'); }
        const f = fwdOf(m.q), u = upOf(m.q), r = v3.cross(f, u), side = this.gun ? 1.6 : -1.6;
        const start = v3.add(v3.add(m.p, v3.mul(r, side)), v3.mul(u, -0.3));
        this.bolts.push({ p: start, d: f, life: BOLT_LIFE, mine: true, c: this.myI, sp: m.spd });
        this.act(['fire', this.gun]);
        if (!this.muted) sfx('ozLaser');
      }
    } else this.boosting = false;
    this.heat = Math.max(0, this.heat - (this.over ? 0.42 : 0.36) * dt);
    if (this.dead <= 0 && w && w.st >= 1) {
      m.p = v3.add(m.p, v3.mul(fwdOf(m.q), m.spd * dt));
      const hit = bumpAt(this.F, m.p);
      if (hit) {
        m.p = v3.add(m.p, v3.mul(hit.n, hit.push + 0.5));
        m.spd *= 0.3; this.shake = 1;
        if (this.bumpCd <= 0) { this.bumpCd = 0.9; this.act(['bump']); this.onEvent('crash'); if (!this.muted) sfx('cdHit'); }
      }
    }
    if (!this.muted) carEngine(this.dead > 0 ? 0 : m.spd * 0.6 + 4, this.boosting);
    // os outros: seguem o último estado, adiantando pela velocidade
    const now = performance.now(), K = 1 - Math.exp(-dt * 9);
    this.others.forEach((o, i) => {
      if (i === this.myI || !o.seen) return;
      const lag = Math.min(0.2, (now - (o.at || now)) / 1000);
      const want = v3.add(o.tp, v3.mul(fwdOf(o.tq), o.spd * lag));
      o.p = v3.add(o.p, v3.mul(v3.sub(want, o.p), K));
      o.q = qnlerp(o.q, o.tq, K);
    });
    this.stepBolts(dt);
    this.stepCam(dt);
    this.send(dt, [R1(m.p[0]), R1(m.p[1]), R1(m.p[2]), r2(m.q[0]), r2(m.q[1]), r2(m.q[2]), r2(m.q[3]), R1(m.spd), this.boosting ? 1 : 0]);
  }

  stepBolts(dt) {
    const keep = [];
    for (const b of this.bolts) {
      const v = BOLT_V + (b.sp || 0), a = b.p, nb = v3.add(a, v3.mul(b.d, v * dt));
      b.life -= dt;
      const stop = rayBlocked(this.F, a, nb);
      let done = b.life <= 0;
      if (stop >= 0) { this.local('spark', v3.add(a, v3.mul(b.d, stop))); done = true; }
      if (!done && b.mine) {
        // confere se o meu laser passou por alguma nave
        for (let i = 0; i < this.others.length; i++) {
          const o = this.others[i];
          if (i === this.myI || !o.seen || (o.fl & 9)) continue;
          const t = clamp(v3.dot(v3.sub(o.p, a), b.d), 0, v * dt), c = v3.add(a, v3.mul(b.d, t));
          if (v3.len(v3.sub(o.p, c)) < SHIP_R + 1) {
            this.act(['hit', i]); this.hitT = 0.25; done = true;
            this.local(o.sh > 0 ? 'shield' : 'spark', c);
            this.onEvent('hit');
            if (!this.muted) sfx('ozHit');
            break;
          }
        }
      }
      if (!done) { b.p = nb; keep.push(b); }
    }
    this.bolts = keep.slice(-60);
  }

  local(k, p) { this.fxLocal.push({ id: ++this.fxN, k, p: p.map(R1) }); if (this.fxLocal.length > 10) this.fxLocal.shift(); }

  // câmera de perseguição: fica atrás e um pouco acima, acompanhando a rolagem com atraso
  stepCam(dt) {
    const m = this.me, f = fwdOf(m.q), u = upOf(m.q);
    let want;
    if (this.dead > 0) {
      const a = performance.now() / 1500;
      want = v3.add(m.p, [Math.cos(a) * 26, 10, Math.sin(a) * 26]);
      this.look = m.p;
    } else {
      want = v3.add(v3.sub(m.p, v3.mul(f, 12 + (this.boosting ? 3 : 0))), v3.mul(u, 3.4));
      this.look = v3.add(v3.add(m.p, v3.mul(f, 40)), v3.mul(u, 1.6));
    }
    if (!this.cam) { this.cam = want; this.camUp = u; }
    const k = 1 - Math.exp(-dt * 7);
    this.cam = v3.add(this.cam, v3.mul(v3.sub(want, this.cam), k));
    this.camUp = v3.norm(v3.add(this.camUp, v3.mul(v3.sub(this.dead > 0 ? [0, 1, 0] : u, this.camUp), 1 - Math.exp(-dt * 4))));
    if (this.shake > 0) this.cam = v3.add(this.cam, [(Math.random() - 0.5) * this.shake * 0.5, (Math.random() - 0.5) * this.shake * 0.5, (Math.random() - 0.5) * this.shake * 0.5]);
    this.fov = 68 + (this.boosting ? 12 : 0) + Math.max(0, (m.spd - 30) * 0.08);
  }

  snap() {
    if (!this.online || !this.me || !this.w) return { m: 1, menu: 1, t: r2(this.menuT), fq: this.q };
    const m = this.me, w = this.w;
    const ships = this.others.map((o, i) => (i === this.myI
      ? [R1(m.p[0]), R1(m.p[1]), R1(m.p[2]), r2(m.q[0]), r2(m.q[1]), r2(m.q[2]), r2(m.q[3]), this.hp, this.sh, (this.dead > 0 ? 1 : 0) | (this.boosting ? 2 : 0), o.k, o.d, Math.round(m.spd)]
      : [R1(o.p[0]), R1(o.p[1]), R1(o.p[2]), r2(o.q[0]), r2(o.q[1]), r2(o.q[2]), r2(o.q[3]), o.hp, o.sh, o.fl, o.k, o.d, o.spd]));
    return {
      m: 1, g: 'oz', st: w.st, ct: w.ct, tl: w.tl, kl: this.kl, me: this.myI, i: this.info, s: ships,
      b: this.bolts.slice(-40).map(b => [R1(b.p[0]), R1(b.p[1]), R1(b.p[2]), r2(b.d[0]), r2(b.d[1]), r2(b.d[2]), b.mine ? 1 : 0]),
      fx: [...(w.fx || []).filter(f => f.k !== 'shot').slice(-10), ...this.fxLocal],
      cm: [...this.cam.map(R1), ...this.look.map(R1), ...this.camUp.map(r2)], fov: R1(this.fov),
      sx: r2(this.sx), sy: r2(this.sy), hp: this.hp, sh: this.sh, en: r2(this.energy), ht: r2(this.heat), ov: this.over ? 1 : 0, dead: this.dead, spd: Math.round(m.spd), thr: Math.round(this.thr),
      out: this.out || (v3.len(m.p) > ARENA_R ? 1 : 0), hit: this.hitT > 0 ? 1 : 0, hurt: this.hurtT > 0 ? 1 : 0, bo: this.boosting ? 1 : 0,
      feed: this.feed.map(f => [f.a, f.b, f.ca, f.cb, f.me ? 1 : 0]), msg: this.msgT > 0 ? this.msg : '', board: this.board ? 1 : 0, fq: this.q, fc: this.qc,
    };
  }
}
