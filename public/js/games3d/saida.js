// Última Saída no navegador: anda na hora, escuta a criatura e mostra o que pode usar por perto.
import { sfx, stepSfx } from '../audio.js';
import { SalaBase, r2, clamp } from './salabase.js';
import { hospital, moveGrid, CELL } from '/shared/saida.js';

const TAU = Math.PI * 2;

export class SaidaClient extends SalaBase {
  constructor(o) { super(o); this.reset(); this.menuSeed = 41; }

  reset() {
    this.me = { x: 0, z: 0 };
    this.yaw = 0; this.pitch = 0; this.stam = 100; this.tired = false; this.flash = true; this.crouchK = 0; this.bob = 0; this.stepAcc = 0;
    this.state = 0; this.hidden = false; this.prompt = ''; this.hold = false; this.heartT = 0; this.fear = 0; this.mapOpen = false; this.scareT = 0; this.seed = 0;
    this.map = null; this.names = []; this.prevDown = false; this.myI = 0; this.moving = false; this.run = false; this.crouch = false;
  }

  onBegin() {
    this.reset();
    const I = this.init;
    this.seed = I.seed;
    this.map = hospital(I.seed);
    this.me.x = I.x; this.me.z = I.z; this.yaw = I.yaw;
    this.myI = I.me; this.names = I.names;
    this.level = I.level;
  }

  onEnd() { this.map = null; }
  heavy() { return 0.2; }

  onSnap(s, y) {
    this.paused = !!s.pz;
    if (!y) return;
    const down = y.s === 'down';
    if (down && !this.prevDown) { this.scareT = 1.2; if (!this.muted) sfx('saScare'); this.onEvent('death'); }
    this.prevDown = down;
    this.state = { ok: 0, down: 1, out: 2 }[y.s] ?? 0;
    this.hidden = !!y.h;
  }

  update(dt, I) {
    if (!this.map) return;
    this.scareT = Math.max(0, this.scareT - dt);
    this.mapOpen = !!(I.keys && I.keys.has('Tab'));
    const w = this.w;
    this.yaw -= I.dx;
    this.pitch = clamp(this.pitch - I.dy, -1.4, 1.4);
    if (this.yaw > Math.PI) this.yaw -= TAU; else if (this.yaw < -Math.PI) this.yaw += TAU;
    const k = c => I.keys.has(c);
    if (I.pressed && I.pressed.has('KeyF') || I.swap) { this.flash = !this.flash; if (!this.muted) sfx('fvSwap'); }
    const playing = w && w.st === 1 && this.state === 0 && !this.paused;
    let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    if (I.joyY || I.joyX) { f -= I.joyY; r += I.joyX; }
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    this.crouch = k('KeyC') || k('ControlLeft');
    const wantRun = (k('ShiftLeft') || k('ShiftRight') || !!I.aim || !!I.sprint) && f > 0 && !this.tired && !this.crouch;
    this.moving = playing && !this.hidden && len > 0.1;
    this.run = wantRun && this.moving;
    if (this.run) { this.stam -= 20 * dt; if (this.stam <= 0) { this.stam = 0; this.tired = true; } } else { this.stam = Math.min(100, this.stam + 13 * dt); if (this.stam >= 35) this.tired = false; }
    this.crouchK += ((this.crouch ? 1 : 0) - this.crouchK) * Math.min(1, dt * 9);
    if (this.moving) {
      const sp = this.run ? 4.95 : this.crouch ? 1.35 : 2.6;
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const dx = (-sin * f + cos * r) * sp * dt, dz = (-cos * f - sin * r) * sp * dt;
      moveGrid(this.map, this.me, dx, dz);
      this.bob += dt * (this.run ? 12 : 7);
      this.stepAcc += sp * dt;
      if (this.stepAcc > (this.run ? 2.3 : 1.7)) { this.stepAcc = 0; if (!this.muted && !this.crouch) stepSfx(this.run ? 0.5 : 0.22); }
    }
    // o que dá para usar por perto
    this.prompt = '';
    this.hold = false;
    if (playing && w) {
      const near = (x, z, d) => Math.hypot(this.me.x - x, this.me.z - z) <= d;
      const used = w.ge.filter(g => g[2]).length;
      const gen = w.ge.find(g => !g[2] && near(g[0], g[1], 2.3));
      const fuse = w.it.find(i => i && near(i[0], i[1], 2));
      const down = w.ps.find(p => p[0] !== this.myI && p[6] === 1 && near(p[1], p[2], 2));
      const locker = this.map.lockers.find(([x, y]) => near((x + 0.5) * CELL, (y + 0.5) * CELL, 2));
      const useHeld = k('KeyE') || !!I.jump;
      const usePress = (I.pressed && I.pressed.has('KeyE')) || !!I.jump;
      if (this.hidden) { this.prompt = '[E] Sair do armário'; if (usePress) this.act(['use']); }
      else if (fuse) { this.prompt = '[E] Pegar o fusível'; if (usePress) { this.act(['use']); this.onEvent('collect'); if (!this.muted) sfx('pickup'); } }
      else if (down) { this.prompt = '[segure E] Reanimar'; this.hold = useHeld; }
      else if (gen) {
        if (w.fu > used) { this.prompt = `[segure E] Ligar o gerador (${Math.round(gen[3] * 100)}%)`; this.hold = useHeld; if (this.hold && !this.muted && Math.random() < dt * 3) sfx('saGen'); } else this.prompt = 'Precisa de mais um fusível';
      } else if (locker) { this.prompt = '[E] Entrar no armário'; if (usePress) this.act(['use']); }
      // medo: quanto mais perto, mais o coração dispara
      const d = Math.hypot(w.cr[0] - this.me.x, w.cr[1] - this.me.z);
      this.fear = clamp(1 - d / 16, 0, 1);
      this.heartT -= dt;
      if (this.fear > 0.15 && this.heartT <= 0) { this.heartT = 1.15 - this.fear * 0.7; if (!this.muted) sfx('saHeart'); }
      if (this.fear > 0.7 && w.cr[3] === 2 && Math.random() < dt) this.onEvent('scare');
    }
    const fl = (this.run ? 1 : 0) | (this.crouch ? 2 : 0) | (this.flash ? 4 : 0) | (this.hold ? 8 : 0) | (this.moving ? 16 : 0);
    this.send(dt, [r2(this.me.x), r2(this.me.z), r2(this.yaw), r2(this.pitch), fl]);
  }

  snap() {
    if (!this.online || !this.map || !this.w) {
      return { m: 1, menu: 1, sd: this.menuSeed, t: this.menuT, fq: this.q, g: 'sa' };
    }
    const w = this.w;
    return {
      ...w, me: this.myI, x: r2(this.me.x), z: r2(this.me.z), yaw: r2(this.yaw), pitch: r2(this.pitch), stam: Math.round(this.stam), fl: this.flash ? 1 : 0, ck: r2(this.crouchK), bob: r2(this.bob),
      you: this.state, hid: this.hidden ? 1 : 0, pr: this.prompt, fear: r2(this.fear), sc: r2(this.scareT), mp: this.mapOpen ? 1 : 0, tired: this.tired ? 1 : 0, nm: this.names.map(n => n[0]), lk: this.names.map(n => n[1]), fq: this.q, fc: this.qc,
    };
  }
}
