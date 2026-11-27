// Ferro-Velho: FPS em 3D num pátio de sucata. Mata-mata para 8 jogadores (você + 7 bots), primeiro a 15 abates.
// A simulação gera um estado; o desenho (view3d.js e hud3d.js) e quem assiste à live usam só esse estado.
import { buildLayout, rayWorld, pushOut, groundAt, makeNav, HALF } from './arena.js';
import { shotSfx, stepSfx, sfx } from '../audio.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = v => Math.round(v * 100) / 100;

export const KILL_GOAL = 15;
export const MATCH_SECS = 300;
const BOT_NAMES = ['Tonho', 'Zé Bala', 'Dona Cida', 'Marreta', 'Ferrugem', 'Parafuso', 'Sucata', 'Bigode', 'Graxa', 'Chave-Inglesa', 'Seu Jorge', 'Tia Neide'];

export const WEAPONS = [
  { id: 'rifle', name: 'FV-47', mag: 30, reserve: 120, rate: 10.5, dmg: 23, auto: true, spread: 0.011, add: 0.0055, max: 0.055, recoil: 0.012, reload: 2.0, range: 95, snd: 'rifle' },
  { id: 'pistol', name: 'P-9', mag: 12, reserve: 48, rate: 5.5, dmg: 31, auto: false, spread: 0.006, add: 0.012, max: 0.045, recoil: 0.02, reload: 1.3, range: 65, snd: 'pistol' },
];

const EYE = 1.62, EYE_CROUCH = 1.12, RADIUS = 0.34;

function makeEnt(id, name, isBot) {
  return {
    id, name, isBot, x: 0, y: 0, z: 0, yaw: 0, hp: 100, alive: true, kills: 0, deaths: 0, streak: 0, respawn: 0, prot: 0,
    speed: 0, shotT: 0, flashT: 0, hurtT: 0, killer: '',
  };
}

export class FerroSim {
  constructor({ name = 'Você', onEvent = () => {}, muted = false } = {}) {
    this.layout = buildLayout();
    this.nav = makeNav(this.layout.boxes);
    this.onEvent = onEvent;
    this.muted = muted;
    this.shotId = 0;
    this.fx = [];
    this.feed = [];
    this.round = 0;
    this.me = makeEnt(0, name, false);
    this.ents = [this.me];
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5).slice(0, 7);
    names.forEach((n, i) => this.ents.push(Object.assign(makeEnt(i + 1, n, true), {
      skill: rnd(0.22, 0.62), path: null, pi: 0, target: null, seen: false, think: Math.random() * 0.3, react: 0, burst: 0, burstT: 0,
      goalT: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, invest: null, stuckT: 0, lx: 0, lz: 0, cool: 0,
    })));
    this.pick = this.layout.pickups.map(p => ({ x: p[0], z: p[1], k: p[2], y: p[3] || 0, cd: 0 }));
    this.board = false;
    this.pathBudget = 1;
    this.fps = 0;
    this.q = '';
    this.resetMatch(true);
  }

  // ------------------------------------------------------------ partida
  resetMatch(first) {
    this.state = 0;
    this.timeLeft = MATCH_SECS;
    this.endT = 0;
    this.winner = -1;
    this.feed.length = 0;
    this.msgT = 0;
    this.round += first ? 0 : 1;
    for (const e of this.ents) {
      e.kills = 0; e.deaths = 0; e.streak = 0;
      this.respawn(e);
      if (e.isBot) e.skill = clamp(e.skill + (first ? 0 : 0.02), 0.2, 0.85);
    }
    for (const p of this.pick) p.cd = 0;
    const m = this.me;
    this.w = 0;
    this.pitch = 0;
    this.ammo = WEAPONS.map(w => w.mag);
    this.reserve = WEAPONS.map(w => w.reserve);
    this.reloadT = 0; this.fireT = 0; this.swapT = 0; this.bloom = 0; this.adsT = 0;
    this.vel = { x: 0, y: 0, z: 0 };
    this.camY = m.y;
    this.crouch = 0; this.ground = true;
    this.hitT = 0; this.hitKill = false; this.hitHead = false;
    this.dmgT = 0; this.dmgDir = null; this.fl = false;
    this.lastKillT = -9; this.lastHurt = -9;
    this.t = this.t || 0;
    this.stepAcc = 0;
    m.yaw = Math.atan2(-m.x, -m.z);
    this.say(first ? 'MATA-MATA: 15 ABATES VENCEM' : 'NOVA PARTIDA!', '#ffd166');
  }

  say(t, c = '#fff', dur = 2) { this.msg = t; this.msgC = c; this.msgT = dur; }

  respawn(e) {
    const others = this.ents.filter(o => o !== e && o.alive);
    let best = this.layout.spawns[0], bs = -1;
    for (const sp of this.layout.spawns) {
      let d = 80;
      for (const o of others) d = Math.min(d, Math.hypot(o.x - sp[0], o.z - sp[1]));
      d += Math.random() * 8;
      if (d > bs) { bs = d; best = sp; }
    }
    e.x = best[0]; e.z = best[1]; e.y = 0;
    e.hp = 100; e.alive = true; e.prot = e.isBot ? 0.6 : 1.8; e.speed = 0; e.streak = 0;
    if (e.isBot) { e.path = null; e.target = null; e.seen = false; e.invest = null; e.goalT = 0; }
    else if (this.ammo) {
      this.ammo = WEAPONS.map(w => w.mag);
      this.reserve = WEAPONS.map(w => w.reserve);
      this.reloadT = 0; this.bloom = 0;
      this.vel = { x: 0, y: 0, z: 0 };
      this.camY = e.y;
      e.yaw = Math.atan2(-e.x, -e.z);
      this.pitch = 0;
    }
  }

  // ------------------------------------------------------------ tiros
  shoot(shooter, ox, oy, oz, dx, dy, dz, dmg, range, tracerFrom) {
    const B = this.layout.boxes;
    const w = rayWorld(B, ox, oy, oz, dx, dy, dz, range);
    let t = w ? w.t : range, victim = null, part = 0;
    for (const e of this.ents) {
      if (e === shooter || !e.alive) continue;
      const eye = e === this.me ? this.eyeH() : 1.58;
      // cabeça (esfera)
      const hx = e.x - ox, hy = e.y + eye - oy, hz = e.z - oz;
      const tc = hx * dx + hy * dy + hz * dz;
      if (tc > 0 && tc < t) {
        const d2 = hx * hx + hy * hy + hz * hz - tc * tc;
        if (d2 < 0.17 * 0.17) { t = tc; victim = e; part = 2; continue; }
      }
      // corpo (caixa)
      const R = 0.3, top = e.y + eye - 0.2;
      const x0 = (e.x - R - ox) / (dx || 1e-9), x1 = (e.x + R - ox) / (dx || 1e-9);
      const y0 = (e.y - oy) / (dy || 1e-9), y1 = (top - oy) / (dy || 1e-9);
      const z0 = (e.z - R - oz) / (dz || 1e-9), z1 = (e.z + R - oz) / (dz || 1e-9);
      const tn = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1));
      const tf = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
      if (tn <= tf && tn > 0 && tn < t) { t = tn; victim = e; part = oy + dy * tn < e.y + 0.75 ? 0 : 1; }
    }
    const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
    const o = tracerFrom || [ox, oy, oz];
    const id = ++this.shotId;
    this.fx.push({ a: [id, r2(o[0]), r2(o[1]), r2(o[2]), r2(hx), r2(hy), r2(hz), victim ? 1 : w ? 0 : 2, w && !victim ? w.nx : 0, w && !victim ? w.ny : 0, w && !victim ? w.nz : 0], l: 0.22 });
    if (victim) this.damage(victim, dmg * (part === 2 ? 2.2 : part === 0 ? 0.75 : 1), shooter, part === 2);
  }

  damage(v, amount, by, head) {
    if (!v.alive || v.prot > 0) return;
    v.hp -= amount;
    v.hurtT = 0.1;
    if (by === this.me) {
      this.hitT = 0.14; this.hitKill = false; this.hitHead = head;
      this.onEvent('hit');
      if (!this.muted) sfx(head ? 'fvHead' : 'fvHit');
    }
    if (v === this.me) {
      this.dmgT = Math.min(0.9, this.dmgT + amount / 45);
      this.lastHurt = this.t;
      const a = Math.atan2(by.x - v.x, by.z - v.z);
      this.dmgDir = v.yaw - a; // ângulo na tela (0 = na frente, positivo = à direita)
      if (!this.muted) sfx('fvHurt');
    } else if (v.isBot && !v.target && by !== v) {
      v.invest = [by.x, by.z]; v.path = null;
    }
    if (v.hp <= 0) this.kill(v, by, head);
  }

  kill(v, by, head) {
    v.hp = 0; v.alive = false; v.respawn = v === this.me ? 3.2 : 3.6; v.deaths++; v.streak = 0; v.killer = by.name;
    if (by !== v) { by.kills++; by.streak++; }
    this.feed.unshift([by.name, v.name, head ? 1 : 0, by === this.me || v === this.me ? 1 : 0, 6]);
    if (this.feed.length > 5) this.feed.pop();
    if (by === this.me) {
      this.hitKill = true; this.hitT = 0.3;
      this.onEvent('kill');
      if (!this.muted) sfx('fvKill');
      const multi = this.t - this.lastKillT < 3;
      this.lastKillT = this.t;
      if (multi) { this.say('ABATE DUPLO!', '#ff9f1c'); this.onEvent('epic'); }
      else if (head) this.say('NA CABEÇA!', '#ffd166', 1.1);
      else this.say(`+1 abate (${by.kills}/${KILL_GOAL})`, '#fff', 1);
      if (by.streak > 0 && by.streak % 3 === 0) { this.say(`${by.streak} SEGUIDOS!`, '#ff7a3c'); this.onEvent('streak'); }
    }
    if (v === this.me) { this.onEvent('death'); this.dmgT = 0.8; this.adsT = 0; }
    if (by.kills >= KILL_GOAL && this.state === 0) this.endMatch();
  }

  endMatch() {
    this.state = 1;
    this.endT = 9;
    const sorted = [...this.ents].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.winner = sorted[0].id;
    if (this.winner === 0) { this.onEvent('win'); if (!this.muted) sfx('ach'); }
    else this.onEvent('lose');
  }

  // ------------------------------------------------------------ jogador
  eyeH() { return EYE + (EYE_CROUCH - EYE) * this.crouch; }

  updatePlayer(dt, I) {
    const m = this.me;
    const W = WEAPONS[this.w];
    this.fl = false;
    if (!m.alive || this.state === 1) {
      this.adsT = Math.max(0, this.adsT - dt * 6);
      if (!m.alive && this.state === 0) {
        m.respawn -= dt;
        if (m.respawn <= 0) this.respawn(m);
      }
      return;
    }
    m.prot = Math.max(0, m.prot - dt);
    // olhar
    m.yaw -= I.dx; this.pitch = clamp(this.pitch - I.dy, -1.48, 1.48);
    if (m.yaw > Math.PI) m.yaw -= TAU; else if (m.yaw < -Math.PI) m.yaw += TAU;

    // andar
    const k = c => I.keys.has(c);
    let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    if (I.joyY || I.joyX) { f -= I.joyY; r += I.joyX; }
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const crouching = k('KeyC') || k('ControlLeft');
    this.crouch += ((crouching ? 1 : 0) - this.crouch) * Math.min(1, dt * 11);
    const sprint = (k('ShiftLeft') || k('ShiftRight') || I.sprint) && f > 0.1 && !crouching && !I.aim;
    const sp = (sprint ? 6.3 : 4.4) * (crouching ? 0.52 : 1) * (this.adsT > 0.3 ? 0.68 : 1);
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    const wx = (s * f - c * r) * sp, wz = (c * f + s * r) * sp;
    const acc = this.ground ? 13 : 2.6;
    this.vel.x += (wx - this.vel.x) * Math.min(1, dt * acc);
    this.vel.z += (wz - this.vel.z) * Math.min(1, dt * acc);
    this.vel.y -= 19 * dt;
    if ((k('Space') || I.jump) && this.ground && !crouching) { this.vel.y = 6.6; this.ground = false; }
    const prevY = m.y;
    m.x += this.vel.x * dt;
    m.z += this.vel.z * dt;
    m.y += this.vel.y * dt;
    pushOut(this.layout.boxes, m, RADIUS, m.y, m.y + this.eyeH() + 0.12);
    const L = HALF - RADIUS;
    m.x = clamp(m.x, -L, L); m.z = clamp(m.z, -L, L);
    const g = groundAt(this.layout.boxes, m.x, m.z, RADIUS * 0.72, Math.max(m.y, prevY));
    if (m.y <= g) {
      if (this.vel.y < -7 && !this.muted) stepSfx(1);
      m.y = g; this.vel.y = 0; this.ground = true;
    } else this.ground = m.y - g < 0.03;
    // a câmera sobe suave nos degraus (e não treme ao cair)
    this.camY = m.y > this.camY ? this.camY + (m.y - this.camY) * Math.min(1, dt * 15) : m.y;
    m.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.ground && m.speed > 1.5 && !this.muted) {
      this.stepAcc += dt * (sprint ? 3.1 : 2.2);
      if (this.stepAcc >= 1) { this.stepAcc = 0; stepSfx(crouching ? 0.25 : sprint ? 0.8 : 0.55); }
    }

    // mira, recarga, troca e tiro
    const aiming = I.aim && this.reloadT <= 0 && !sprint;
    this.adsT = clamp(this.adsT + (aiming ? dt * 7 : -dt * 8), 0, 1);
    this.fireT -= dt; this.swapT -= dt;
    this.bloom = Math.max(0, this.bloom - dt * 0.09);
    this.fireHold = I.fire;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const need = W.mag - this.ammo[this.w], take = Math.min(need, this.reserve[this.w]);
        this.ammo[this.w] += take; this.reserve[this.w] -= take;
      }
    }
    const swap = I.pressed.has('KeyQ') || I.wheel !== 0 || I.swap;
    if (swap && this.swapT <= 0 && this.reloadT <= 0) { this.w = 1 - this.w; this.swapT = 0.32; if (!this.muted) sfx('fvSwap'); return; }
    const NW = WEAPONS[this.w];
    if ((I.pressed.has('KeyR') || I.reload) && this.reloadT <= 0 && this.ammo[this.w] < NW.mag && this.reserve[this.w] > 0) {
      this.reloadT = NW.reload;
      if (!this.muted) sfx('fvReload');
    }
    const want = NW.auto ? I.fire : I.fireEdge;
    if (want && this.fireT <= 0 && this.reloadT <= 0 && this.swapT <= 0 && !sprint) {
      if (this.ammo[this.w] <= 0) {
        this.fireT = 0.3;
        if (!this.muted) sfx('fvDry');
        if (this.reserve[this.w] > 0) { this.reloadT = NW.reload; if (!this.muted) sfx('fvReload'); }
      } else this.firePlayer(NW);
    }

    // regeneração lenta
    if (this.t - this.lastHurt > 6 && m.hp < 100) m.hp = Math.min(100, m.hp + dt * 5);

    // pegar caixas
    for (const p of this.pick) {
      if (p.cd > 0) continue;
      if (Math.hypot(p.x - m.x, p.z - m.z) < 1.15 && Math.abs(p.y - m.y) < 1.2) {
        if (p.k === 'm' && m.hp < 100) {
          m.hp = Math.min(100, m.hp + 45); p.cd = 25;
          this.say('+45 de vida', '#ff9d9d', 1); if (!this.muted) sfx('pickup');
        } else if (p.k === 'a' && this.reserve.some((v, i) => v < WEAPONS[i].reserve)) {
          this.reserve = this.reserve.map((v, i) => Math.min(WEAPONS[i].reserve + WEAPONS[i].mag, v + WEAPONS[i].mag * 2));
          p.cd = 25;
          this.say('+munição', '#ffe08a', 1); if (!this.muted) sfx('pickup');
        }
      }
    }
  }

  firePlayer(W) {
    const m = this.me;
    this.ammo[this.w]--;
    this.fireT = 1 / W.rate;
    this.fl = true;
    m.shotT = 2;
    m.flashT = 0.05;
    const moving = Math.min(1, m.speed / 4.4) * 0.018 + (this.ground ? 0 : 0.05);
    const ads = 1 - this.adsT * 0.68;
    const spread = (W.spread + this.bloom + moving) * ads * (1 - this.crouch * 0.3);
    const a = Math.random() * TAU, rr = Math.random() * spread;
    const yaw = m.yaw + Math.cos(a) * rr, pitch = this.pitch + Math.sin(a) * rr;
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
    const ox = m.x, oy = m.y + this.eyeH(), oz = m.z;
    // o rastro do tiro sai do cano, não do olho
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw);
    const from = [ox + s * 0.7 - c * 0.14 * (1 - this.adsT), oy - 0.13 + Math.sin(this.pitch) * 0.7, oz + c * 0.7 + s * 0.14 * (1 - this.adsT)];
    this.shoot(m, ox, oy, oz, dx, dy, dz, W.dmg, W.range, from);
    this.bloom = Math.min(W.max, this.bloom + W.add);
    this.pitch = clamp(this.pitch + W.recoil * (0.45 + Math.random() * 0.3) * (1 - this.adsT * 0.4), -1.48, 1.48);
    m.yaw += (Math.random() - 0.5) * W.recoil * 0.35;
    if (!this.muted) shotSfx(W.snd, 1);
    // bots perto escutam o tiro
    for (const b of this.ents) {
      if (!b.isBot || !b.alive || b.target) continue;
      if (Math.hypot(b.x - m.x, b.z - m.z) < 34 && Math.random() < 0.4) { b.invest = [m.x, m.z]; b.path = null; }
    }
  }

  // ------------------------------------------------------------ bots
  canSee(b, e) {
    const eyeE = e === this.me ? this.eyeH() - 0.3 : 1.2;
    const ox = b.x, oy = b.y + 1.5, oz = b.z;
    const dx = e.x - ox, dy = e.y + eyeE - oy, dz = e.z - oz;
    const d = Math.hypot(dx, dy, dz);
    if (d > 60 || d < 0.01) return false;
    const w = rayWorld(this.layout.boxes, ox, oy, oz, dx / d, dy / d, dz / d, d);
    return !w;
  }

  findTarget(b) {
    let best = null, bd = 1e9;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (const e of this.ents) {
      if (e === b || !e.alive || e.prot > 0) continue;
      const dx = e.x - b.x, dz = e.z - b.z;
      let d = Math.hypot(dx, dz);
      if (d > 55) continue;
      const dot = (dx * fx + dz * fz) / Math.max(0.1, d);
      if (dot < -0.25 && d > 7) continue;       // atrás e longe: não vê
      if (e === this.me) d *= 0.85 + this.crouch * 0.3;
      if (d < bd && this.canSee(b, e)) { bd = d; best = e; }
    }
    return best;
  }

  updateBot(b, dt) {
    if (!b.alive) {
      b.respawn -= dt;
      b.speed = 0;
      if (b.respawn <= 0 && this.state === 0) this.respawn(b);
      return;
    }
    b.prot = Math.max(0, b.prot - dt);
    b.shotT = Math.max(0, b.shotT - dt);
    b.flashT = Math.max(0, b.flashT - dt);
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.18 + Math.random() * 0.12;
      const t = this.findTarget(b);
      if (t !== b.target) { b.react = rnd(0.28, 0.6) * (1.35 - b.skill); b.target = t; }
      b.seen = !!t;
      if (t) { b.invest = [t.x, t.z]; b.goalT = 0; b.path = null; }
    }
    let mx = 0, mz = 0, sp = 0;
    const t = b.target;
    if (t && (!t.alive || t.prot > 0)) { b.target = null; b.seen = false; }
    if (b.target && b.seen) {
      const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      let dy = want - b.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += clamp(dy, -dt * (2.6 + b.skill * 4), dt * (2.6 + b.skill * 4));
      // desvia de lado, chega perto ou recua conforme a distância
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = rnd(0.5, 1.5); b.strafe = Math.random() < 0.5 ? 1 : -1; }
      const ux = dx / Math.max(0.1, d), uz = dz / Math.max(0.1, d);
      mx = -uz * b.strafe; mz = ux * b.strafe; sp = 2.1;
      if (d > 26) { mx += ux; mz += uz; sp = 3.2; } else if (d < 7) { mx -= ux * 0.7; mz -= uz * 0.7; }
      if (b.hp < 28 && d > 8) { mx -= ux * 0.8; mz -= uz * 0.8; sp = 3.4; }
      // atirar em rajadas
      b.react -= dt;
      b.burstT -= dt;
      if (b.react <= 0 && Math.abs(dy) < 0.16 && b.burstT <= 0) {
        if (b.burst <= 0) b.burst = Math.floor(rnd(3, 7));
        this.botFire(b, t, d);
        b.burst--;
        b.burstT = b.burst > 0 ? 0.105 : rnd(0.45, 1.15) * (1.3 - b.skill * 0.5);
      }
    } else {
      // passear, investigar um barulho ou buscar kit médico
      b.goalT -= dt;
      if (!b.path && b.goalT <= 0 && this.pathBudget > 0) {
        this.pathBudget--;
        let goal = b.invest;
        if (b.hp < 55) {
          let bd = 1e9;
          for (const p of this.pick) {
            if (p.k !== 'm' || p.cd > 0) continue;
            const d = Math.hypot(p.x - b.x, p.z - b.z);
            if (d < bd) { bd = d; goal = [p.x, p.z]; }
          }
        }
        if (!goal) goal = Math.random() < 0.5 ? this.nav.randomFree() : [this.me.x + rnd(-12, 12), this.me.z + rnd(-12, 12)];
        b.invest = null;
        b.path = this.nav.findPath(b.x, b.z, goal[0], goal[1]);
        b.pi = 0;
        b.goalT = b.path ? 0 : 0.5;
        b.stuckT = 0; b.lx = b.x; b.lz = b.z;
      }
      if (b.path) {
        const wp = b.path[b.pi];
        if (!wp) { b.path = null; b.goalT = rnd(0.3, 1.8); } else {
          const dx = wp[0] - b.x, dz = wp[1] - b.z, d = Math.hypot(dx, dz);
          if (d < 0.5) b.pi++;
          else {
            mx = dx / d; mz = dz / d; sp = 3.7;
            let dy = Math.atan2(dx, dz) - b.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            b.yaw += clamp(dy, -dt * 5, dt * 5);
          }
          b.stuckT += dt;
          if (b.stuckT > 1.1) {
            if (Math.hypot(b.x - b.lx, b.z - b.lz) < 0.35) { b.path = null; b.goalT = 0.2; }
            b.stuckT = 0; b.lx = b.x; b.lz = b.z;
          }
        }
      }
    }
    // mover e ficar em cima do chão
    if (sp > 0 && this.state === 0) {
      const l = Math.hypot(mx, mz) || 1;
      b.x += mx / l * sp * dt;
      b.z += mz / l * sp * dt;
      pushOut(this.layout.boxes, b, 0.32, b.y, b.y + 1.7);
      const L = HALF - 0.4;
      b.x = clamp(b.x, -L, L); b.z = clamp(b.z, -L, L);
      b.speed += (sp - b.speed) * Math.min(1, dt * 8);
    } else b.speed = Math.max(0, b.speed - dt * 10);
    const g = groundAt(this.layout.boxes, b.x, b.z, 0.22, b.y);
    b.y += (g - b.y) * Math.min(1, dt * (g > b.y ? 16 : 9));
    if (b.hp < 100 && !b.seen) b.hp = Math.min(100, b.hp + dt * 2);
    for (const p of this.pick) {
      if (p.k === 'm' && p.cd <= 0 && b.hp < 70 && Math.hypot(p.x - b.x, p.z - b.z) < 1.1) { b.hp = Math.min(100, b.hp + 45); p.cd = 25; }
    }
  }

  botFire(b, t, d) {
    const eye = t === this.me ? this.eyeH() : 1.58;
    const ox = b.x, oy = b.y + 1.38, oz = b.z;
    // mira no peito; o erro cresce com a distância e com a velocidade do alvo
    const err = d * (0.03 + (1 - b.skill) * 0.055) + t.speed * 0.13 + (t === this.me ? this.crouch * -0.04 : 0);
    const tx = t.x + rnd(-err, err), ty = t.y + eye - 0.45 + rnd(-err, err) * 0.8 + (Math.random() < b.skill * 0.18 ? 0.42 : 0), tz = t.z + rnd(-err, err);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz, l = Math.hypot(dx, dy, dz) || 1;
    const dmg = t === this.me ? rnd(7.5, 11) : rnd(14, 22);
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    this.shoot(b, ox, oy, oz, dx / l, dy / l, dz / l, dmg, 80, [ox + s * 0.7 + c * 0.1, oy - 0.05, oz + c * 0.7 - s * 0.1]);
    b.shotT = 2;
    b.flashT = 0.05;
    if (!this.muted) {
      const m = this.me;
      const v = clamp(1 - Math.hypot(b.x - m.x, b.z - m.z) / 60, 0.02, 0.8);
      shotSfx('bot', v * v);
    }
  }

  // ------------------------------------------------------------ passo da simulação
  update(dt, I) {
    this.t += dt;
    this.pathBudget = 1;
    this.hitT = Math.max(0, this.hitT - dt);
    this.dmgT = Math.max(0, this.dmgT - dt * 1.3);
    this.msgT = Math.max(0, this.msgT - dt);
    this.board = !!(I && I.keys && I.keys.has('Tab'));
    for (const f of this.feed) f[4] -= dt;
    while (this.feed.length && this.feed[this.feed.length - 1][4] <= 0) this.feed.pop();
    for (const f of this.fx) f.l -= dt;
    this.fx = this.fx.filter(f => f.l > 0).slice(-14);
    for (const p of this.pick) if (p.cd > 0) p.cd -= dt;
    if (this.state === 0) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.endMatch(); }
    } else {
      this.endT -= dt;
      if (this.endT <= 0) this.resetMatch(false);
    }
    this.me.shotT = Math.max(0, this.me.shotT - dt);
    this.updatePlayer(dt, I);
    for (const e of this.ents) if (e.isBot) { if (e.hurtT > 0) e.hurtT -= dt; if (this.state === 0 || !e.alive) this.updateBot(e, dt); }
  }

  // estado para desenhar (também vai para quem assiste)
  snap(forNet = false) {
    const m = this.me;
    const W = WEAPONS[this.w];
    const sc = [...this.ents].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(e => [e.name, e.kills, e.deaths, e === m ? 1 : 0, e.id]);
    const s = {
      v: 3,
      m: [r2(m.x), r2((m.alive ? this.camY : m.y) + this.eyeH()), r2(m.z), r2(m.yaw), r2(this.pitch)],
      hp: Math.ceil(m.hp), am: this.ammo[this.w], re: this.reserve[this.w], w: this.w, wn2: W.name, al: m.alive ? 1 : 0, rs: r2(m.respawn), ki: m.killer,
      sp: r2((W.spread + this.bloom + Math.min(1, m.speed / 4.4) * 0.018 + (this.ground ? 0 : 0.05))),
      sp2: r2(this.ground ? m.speed : 0),
      ad: r2(this.adsT), rl: this.reloadT > 0 ? r2(this.reloadT / W.reload) : 0, fl: this.fl ? 1 : 0,
      hi: r2(this.hitT), hk: this.hitKill ? 1 : 0, hh: this.hitHead ? 1 : 0,
      dm: r2(this.dmgT), dd: this.dmgDir === null ? null : r2(this.dmgDir),
      tl: Math.ceil(this.timeLeft), st: this.state, et: r2(this.endT), wn: this.winner, me: 0, tg: KILL_GOAL, bd: this.board ? 1 : 0,
      sc: sc.map(r => [r[0], r[1], r[2], r[3]]),
      fd: this.feed.map(f => [f[0], f[1], f[2], f[3]]),
      b: this.ents.filter(e => e.isBot).map(e => [r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), r2(e.speed), e.alive ? 1 : 0, e.flashT > 0 ? 2 : e.shotT > 0 ? 1 : 0, e.id, e.hurtT > 0 ? 1 : 0]),
      tr: this.fx.map(f => f.a),
      pk: this.pick.map(p => (p.cd > 0 ? 0 : 1)).join(''),
      ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(this.msgT),
    };
    if (!forNet) { s.fq = this.q; s.fc = this.qc; }
    else s.fq = this.q;
    return s;
  }
}
