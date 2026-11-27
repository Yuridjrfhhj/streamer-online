// Fortim no navegador: anda e mira na hora, escolhe a ferramenta e pede ao servidor para bater, atirar e construir.
import { sfx, stepSfx, shotSfx } from '../audio.js';
import { SalaBase, r2, clamp } from './salabase.js';
import { TOOLS, BLOCKS, CELL, GRID, cellOf, keyOf, worldOf, movePlayer, nodesOf, CORE } from '/shared/fortim.js';

const TAU = Math.PI * 2;

export class FortimClient extends SalaBase {
  constructor(o) { super(o); this.reset(); }

  reset() {
    this.me = { x: 0, z: 0 };
    this.yaw = 0; this.pitch = 0; this.tool = 0; this.bob = 0; this.stepAcc = 0; this.swingT = 0; this.seed = 0; this.names = [];
    this.blocks = new Map(); this.nodesLeft = new Set(); this.nodes = []; this.bl = []; this.nl = []; this.ghost = null; this.fxSeen = 0;
    this.hp = 100; this.dead = 0; this.lastRs = 0; this.fireCd = 0; this.demCd = 0; this.lastKills = 0; this.lastNight = 0; this.lastRes = null; this.hint = '';
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.seed = I.seed;
    this.nodes = nodesOf(I.seed);
    this.nodesLeft = new Set(this.nodes.map(n => keyOf(n.x, n.z)));
    this.me.x = I.x; this.me.z = I.z; this.yaw = I.yaw;
    this.myI = I.me; this.names = I.names;
  }

  onSnap(s, y) {
    this.paused = !!s.pz;
    if (s.bl) { this.bl = s.bl; this.blocks = new Map(s.bl.map(([k, t]) => [k, { t }])); }
    if (s.nl) { this.nl = s.nl; this.nodesLeft = new Set(s.nl); }
    if (y) {
      this.hp = y.hp; this.dead = y.d; this.hurt = y.ht;
      if (y.rs !== this.lastRs) { this.lastRs = y.rs; this.me.x = y.x; this.me.z = y.z; }
    }
    // o que aconteceu desde a última mensagem
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      if (this.muted) continue;
      if (f.k === 'chop') sfx(f.n ? 'ftRock' : 'ftWood');
      else if (f.k === 'put') sfx('place');
      else if (f.k === 'brk') sfx('ftBreak');
      else if (f.k === 'bolt' && Math.hypot(f.a[0] - this.me.x, f.a[1] - this.me.z) < 25) shotSfx('pistol', 0.25);
    }
    if (this.lastRes !== null && (s.w > this.lastRes)) this.onEvent('collect');
    this.lastRes = s.w;
    if (this.lastNight && s.ni > this.lastNight) { this.onEvent('boss'); if (!this.muted) sfx('ach'); }
    this.lastNight = s.ni;
  }

  // ponto do chão na mira, encaixado na grade
  aimCell() {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tp = Math.tan(clamp(-this.pitch, 0.08, 1.45));
    const dist = clamp(1.62 / tp, 1.6, 10);
    const x = this.me.x - sin * dist, z = this.me.z - cos * dist;
    const cx = cellOf(x), cz = cellOf(z);
    return cx >= 0 && cz >= 0 && cx < GRID && cz < GRID ? { cx, cz } : null;
  }

  update(dt, I) {
    if (!this.nodes.length) return;
    this.swingT = Math.max(0, this.swingT - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.demCd = Math.max(0, this.demCd - dt);
    const w = this.w;
    this.yaw -= I.dx;
    this.pitch = clamp(this.pitch - I.dy, -1.45, 1.45);
    if (this.yaw > Math.PI) this.yaw -= TAU; else if (this.yaw < -Math.PI) this.yaw += TAU;
    const k = c => I.keys.has(c);
    for (let i = 0; i < TOOLS.length; i++) if (I.pressed && I.pressed.has('Digit' + (i + 1))) this.pickTool(i);
    if (I.wheel || I.swap) this.pickTool((this.tool + 1) % TOOLS.length);
    const can = w && w.st === 1 && this.dead <= 0 && !this.paused;
    if (can) {
      let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
      let r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
      if (I.joyY || I.joyX) { f -= I.joyY; r += I.joyX; }
      const len = Math.hypot(f, r);
      if (len > 1) { f /= len; r /= len; }
      const sp = k('ShiftLeft') || k('ShiftRight') || I.sprint ? 7 : 4.4;
      if (len > 0.1) {
        const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
        movePlayer(this.blocks, this.nodesLeft, this.me, (-sin * f + cos * r) * sp * dt, (-cos * f - sin * r) * sp * dt);
        this.bob += dt * sp * 1.9;
        this.stepAcc += sp * dt;
        if (this.stepAcc > 2.3) { this.stepAcc = 0; if (!this.muted) stepSfx(0.2); }
      }
      const T = TOOLS[this.tool];
      this.ghost = null;
      if (T.block) {
        const c = this.aimCell();
        if (c) {
          const B = BLOCKS[T.block];
          const key = keyOf(c.cx, c.cz);
          const taken = this.blocks.has(key) || this.nodesLeft.has(key) || (Math.abs(c.cx - CORE[0]) <= 1 && Math.abs(c.cz - CORE[1]) <= 1);
          const ok = !taken && w.w >= B.wood && w.s >= B.stone;
          this.ghost = { ...c, ok, t: T.block };
          if (I.fireEdge && ok) { this.act(['build', c.cx, c.cz, T.block]); this.swingT = 0.2; }
          else if (I.fireEdge && !ok && !this.muted) sfx('fvDry');
        }
      } else if (T.key === 'axe') {
        if ((I.fire || I.fireEdge) && this.fireCd <= 0) { this.fireCd = 0.44; this.swingT = 0.32; this.act(['hit']); if (!this.muted) sfx('ftSwing'); }
      } else if (T.key === 'bow') {
        if ((I.fire || I.fireEdge) && this.fireCd <= 0) { this.fireCd = 0.74; this.swingT = 0.2; this.act(['shoot']); this.onEvent('hit'); if (!this.muted) shotSfx('pistol', 0.7); }
      }
      if ((I.aim || I.aimEdge) && this.demCd <= 0) {
        const c = this.aimCell();
        if (c && this.blocks.has(keyOf(c.cx, c.cz))) { this.demCd = 0.4; this.act(['break', c.cx, c.cz]); if (!this.muted) sfx('pickup'); }
      }
    }
    this.send(dt, [r2(this.me.x), r2(this.me.z), r2(this.yaw), r2(this.pitch), this.tool]);
  }

  pickTool(i) { if (i !== this.tool) { this.tool = i; if (!this.muted) sfx('fvSwap'); } }

  snap() {
    if (!this.online || !this.w) return { m: 1, menu: 1, sd: 77, t: this.menuT, fq: this.q };
    return {
      ...this.w, bl: this.bl, nl: this.nl, me: this.myI, x: r2(this.me.x), z: r2(this.me.z), yaw: r2(this.yaw), pitch: r2(this.pitch), tool: this.tool, hp: this.hp, dead: this.dead, hurt: this.hurt || 0, sw: r2(this.swingT), bob: r2(this.bob),
      gh: this.ghost, nm: this.names.map(n => n[0]), lk: this.names.map(n => n[1]), fq: this.q, fc: this.qc,
    };
  }
}
void CELL; void worldOf;
