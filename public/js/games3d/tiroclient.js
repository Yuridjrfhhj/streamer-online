// Tiro Certo no jogador: lê os comandos, prevê o próprio movimento para responder na hora, manda tudo ao servidor
// e desenha o que ele diz. O servidor é o juiz: dano, abates, placar e vida vêm sempre dele.
import { sfx, shotSfx, stepSfx } from '../audio.js';
import { net } from '../net.js';
import { tiroMap, rayWorld } from '/shared/tiromaps.js';
import { stepMove, newMover, eyeOf, WEAPONS, MATCH_SECS } from '/shared/tirosim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r3 = v => Math.round(v * 1000) / 1000;
const r2 = v => Math.round(v * 100) / 100;
const TAU = Math.PI * 2;
const INTERP_MS = 110;

export class TiroClient {
  constructor({ name = 'Você', onEvent = () => {}, muted = false } = {}) {
    this.name = name;
    this.onEvent = onEvent;
    this.muted = muted;
    this.mapId = 'cruzamento';
    this.layout = tiroMap(this.mapId);
    this.online = false;
    this.q = '';
    this.qc = '';
    this.reset();
  }

  reset() {
    this.me = newMover();
    this.yaw = 0; this.pitch = 0; this.alive = false; this.hp = 100; this.w = 1; this.pw = 1;
    this.ammo = WEAPONS.map(x => x.mag); this.reserve = WEAPONS.map(x => x.reserve);
    this.reloadT = 0; this.fireT = 0; this.swapT = 0; this.bloom = 0; this.adsT = 0; this.fl = false;
    this.pending = []; this.seq = 0; this.sendT = 0; this.batch = []; this.shots = []; this.outW = null; this.outPw = null; this.outRl = false;
    this.rtt = 0.08; this.lastShotT = -9; this.t = 0;
    this.st = 0; this.ct = 6; this.tl = MATCH_SECS; this.ot = 0; this.et = 0; this.wn = -1; this.sc = [0, 0];
    this.table = []; this.feed = []; this.buf = []; this.fx = []; this.trId = 0;
    this.hitT = 0; this.hitKill = false; this.hitHead = false; this.dmgT = 0; this.dmgDir = null;
    this.banner = ''; this.bannerT = 0; this.bannerC = '#fff'; this.msg = ''; this.msgT = 0;
    this.result = null; this.rank = null; this.board = false; this.camY = 0; this.off = { x: 0, y: 0, z: 0 };
    this.stepAcc = 0; this.sq = -1; this.respawn = 0; this.killer = ''; this.killerW = 0; this.prot = false; this.gotSnap = false; this.myI = -1; this.team = 0;
    this.hold = false;
  }

  begin(m) {
    this.reset();
    this.online = true;
    this.mapId = m.map;
    this.layout = tiroMap(m.map);
    this.kind = m.kind;
    this.myI = m.i;
    this.team = m.team;
    this.roomName = m.name || '';
    if (!this.muted) sfx('gtWhistle');
  }

  end() {
    this.online = false;
    this.silence();
  }

  silence() {}
  heavy() { return this.hold ? 0.3 : 0; }

  say(t, c = '#fff', d = 1.4) { this.msg = t; this.msgC = c; this.msgT = d; }

  // ------------------------------------------------------------ comandos
  update(dt, I) {
    this.t += dt;
    this.hitT = Math.max(0, this.hitT - dt);
    this.dmgT = Math.max(0, this.dmgT - dt * 1.3);
    this.bannerT = Math.max(0, this.bannerT - dt);
    this.msgT = Math.max(0, this.msgT - dt);
    this.board = !!(I.keys && I.keys.has('Tab'));
    this.fl = false;
    for (const f of this.fx) f.l -= dt;
    this.fx = this.fx.filter(f => f.l > 0).slice(-16);
    // relógios andam entre uma mensagem e outra
    if (this.st === 0) this.ct = Math.max(0, this.ct - dt);
    else if (this.st === 1) this.tl = Math.max(0, this.tl - dt);
    else this.et = Math.max(0, this.et - dt);
    if (!this.alive) this.respawn = Math.max(0, this.respawn - dt);

    this.yaw -= I.dx;
    this.pitch = clamp(this.pitch - I.dy, -1.48, 1.48);
    if (this.yaw > Math.PI) this.yaw -= TAU; else if (this.yaw < -Math.PI) this.yaw += TAU;

    const k = c => I.keys.has(c);
    let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
    let r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    if (I.joyY || I.joyX) { f -= I.joyY; r += I.joyX; }
    const len = Math.hypot(f, r);
    if (len > 1) { f /= len; r /= len; }
    const crouch = k('KeyC') || k('ControlLeft');
    const sprint = k('ShiftLeft') || k('ShiftRight') || !!I.sprint;
    const aim = !!I.aim && this.reloadT <= 0 && this.alive;
    const jump = k('Space') || !!I.jump;
    const flags = (jump ? 1 : 0) | (crouch ? 2 : 0) | (sprint ? 4 : 0) | (aim ? 8 : 0);

    // morto: 1, 2 e 3 escolhem a arma da próxima vida
    for (const [code, i] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2]]) {
      if (!I.pressed.has(code)) continue;
      if (!this.alive || this.prot) {
        this.pw = i; this.outPw = i;
        if (this.alive) { this.w = i; this.swapT = 0.2; this.reloadT = 0; }
        this.say(`Arma: ${WEAPONS[i].name}`, '#ffd166', 1);
        if (!this.muted) sfx('fvSwap');
      }
    }

    this.seq++;
    this.batch.push([this.seq, r3(dt), r2(f), r2(r), r3(this.yaw), r3(this.pitch), flags]);
    if (this.batch.length > 16) this.batch.shift();
    const m = this.me;
    if (this.alive && this.st === 1) {
      const wasGround = m.ground;
      const cmd = { f, r, yaw: this.yaw, jump, crouch, sprint, aim };
      stepMove(this.layout, m, cmd, dt, this.w);
      this.pending.push({ q: this.seq, dt, cmd, w: this.w });
      if (this.pending.length > 90) this.pending.shift();
      const sp = Math.hypot(m.vx, m.vz);
      if (m.ground && sp > 1.5 && !this.muted) {
        this.stepAcc += dt * (m.sprinting ? 3.2 : 2.2);
        if (this.stepAcc >= 1) { this.stepAcc = 0; stepSfx(crouch ? 0.2 : m.sprinting ? 0.8 : 0.5); }
      }
      if (!wasGround && m.ground && !this.muted) stepSfx(0.9);
    }
    // a câmera sobe suave nos degraus e as correções da rede somem aos poucos
    this.camY = m.y > this.camY ? this.camY + (m.y - this.camY) * Math.min(1, dt * 15) : m.y;
    const decay = Math.exp(-dt * 12);
    this.off.x *= decay; this.off.y *= decay; this.off.z *= decay;

    this.weapon(dt, I, aim, m);
    // envia 30 vezes por segundo, e na hora se houver tiro
    this.sendT += dt;
    if (this.sendT >= 1 / 30 || this.shots.length) this.flush();
  }

  flush() {
    this.sendT = 0;
    const msg = { t: 'tc', c: this.batch, ts: Math.round(performance.now()), rt: Math.round(this.rtt * 1000) };
    if (this.shots.length) msg.f = this.shots;
    if (this.outW !== null) msg.w = this.outW;
    if (this.outPw !== null) msg.pw = this.outPw;
    if (this.outRl) msg.rl = 1;
    net.send(msg);
    this.batch = []; this.shots = []; this.outW = null; this.outPw = null; this.outRl = false;
  }

  weapon(dt, I, aiming, m) {
    this.adsT = clamp(this.adsT + (aiming && !m.sprinting ? dt * 7 : -dt * 8), 0, 1);
    this.fireT -= dt; this.swapT -= dt;
    this.bloom = Math.max(0, this.bloom - dt * 0.09);
    this.hold = !!I.fire;
    if (!this.alive || this.st !== 1) return;
    let W = WEAPONS[this.w];
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const take = Math.min(W.mag - this.ammo[this.w], this.reserve[this.w]);
        this.ammo[this.w] += take;
        this.reserve[this.w] -= take;
      }
    }
    const pick = I.pressed.has('Digit1') ? this.pw : I.pressed.has('Digit2') ? 3 : null;
    const swap = I.pressed.has('KeyQ') || I.wheel || I.swap;
    if (!this.prot && (swap || (pick !== null && pick !== this.w)) && this.swapT <= 0) {
      this.w = pick ?? (this.w === 3 ? this.pw : 3);
      this.outW = this.w;
      this.swapT = 0.3;
      this.reloadT = 0;
      if (!this.muted) sfx('fvSwap');
      return;
    }
    W = WEAPONS[this.w];
    if ((I.pressed.has('KeyR') || I.reload) && this.reloadT <= 0 && this.ammo[this.w] < W.mag && this.reserve[this.w] > 0) {
      this.reloadT = W.reload;
      this.outRl = true;
      if (!this.muted) sfx('fvReload');
    }
    const want = W.auto ? I.fire : I.fireEdge;
    if (want && this.fireT <= 0 && this.reloadT <= 0 && this.swapT <= 0 && !m.sprinting) {
      if (this.ammo[this.w] <= 0) {
        this.fireT = 0.3;
        if (!this.muted) sfx('fvDry');
        if (this.reserve[this.w] > 0) { this.reloadT = W.reload; this.outRl = true; if (!this.muted) sfx('fvReload'); }
      } else this.fire(W);
    }
  }

  spreadNow(W) {
    const m = this.me;
    const base = W.adsSpread !== undefined ? W.spread + (W.adsSpread - W.spread) * this.adsT : W.spread * (1 - this.adsT * 0.68);
    const moving = Math.min(1, Math.hypot(m.vx, m.vz) / 4.6) * 0.018 + (m.ground ? 0 : 0.05);
    // sem fôlego, a mira treme mais
    const tired = m.exhausted ? 0.012 : 0;
    return (base + (this.bloom + moving + tired) * (1 - this.adsT * 0.68)) * (1 - m.crouchK * 0.3);
  }

  fire(W) {
    const m = this.me;
    this.ammo[this.w]--;
    this.fireT = 1 / W.rate;
    this.fl = true;
    this.lastShotT = this.t;
    const spread = this.spreadNow(W);
    const a = Math.random() * TAU, rr = Math.random() * spread;
    const yaw = this.yaw + Math.cos(a) * rr, pitch = this.pitch + Math.sin(a) * rr;
    this.shots.push([this.w, r3(yaw), r3(pitch)]);
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
    const ox = m.x, oy = m.y + eyeOf(m.crouchK), oz = m.z;
    // rastro e marca de bala aparecem na hora; o dano quem confirma é o servidor
    const hit = rayWorld(this.layout.boxes, ox, oy, oz, dx, dy, dz, W.range);
    const t = hit ? hit.t : W.range;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const from = [ox + s * 0.7 - c * 0.14 * (1 - this.adsT), oy - 0.13 + Math.sin(this.pitch) * 0.7, oz + c * 0.7 + s * 0.14 * (1 - this.adsT)];
    this.fx.push({ a: [++this.trId, r2(from[0]), r2(from[1]), r2(from[2]), r2(ox + dx * t), r2(oy + dy * t), r2(oz + dz * t), hit ? 0 : 2, hit ? hit.nx : 0, hit ? hit.ny : 0, hit ? hit.nz : 0], l: 0.25 });
    this.bloom = Math.min(W.max, this.bloom + W.add);
    this.pitch = clamp(this.pitch + W.recoil * (0.45 + Math.random() * 0.3) * (1 - this.adsT * 0.4), -1.48, 1.48);
    this.yaw += (Math.random() - 0.5) * W.recoil * 0.35;
    if (!this.muted) shotSfx(W.snd, 1);
  }

  // ------------------------------------------------------------ o que o servidor mandou
  applySnap(msg) {
    const s = msg.s, y = msg.y;
    this.gotSnap = true;
    this.st = s.st; this.ct = s.ct; this.tl = s.tl; this.ot = s.ot; this.et = s.et; this.wn = s.wn; this.sc = s.sc;
    if (s.tb) this.table = s.tb;
    this.feed = s.fd || [];
    if (s.rs) this.result = s.rs;
    const now = performance.now();
    this.buf.push({ t: now, p: s.p });
    if (this.buf.length > 24) this.buf.shift();
    // tiros dos outros: rastro e som conforme a distância
    const m = this.me;
    for (const a of s.tr || []) {
      if (a[11] === y.i) continue;
      const W = WEAPONS[a[12]] || WEAPONS[1];
      this.fx.push({ a: [++this.trId, a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10]], l: 0.25 });
      if (!this.muted) {
        const d = Math.hypot(a[1] - m.x, a[3] - m.z);
        const v = clamp(1 - d / 65, 0.02, 0.85);
        shotSfx(W.snd, v * v);
      }
    }
    if (y.ts) { const sample = (now - y.ts) / 1000; if (sample > 0 && sample < 2) this.rtt += (sample - this.rtt) * 0.1; }
    this.myI = y.i;
    this.hp = y.hp; this.respawn = y.al ? 0 : y.rs; this.prot = !!y.pr; this.killer = y.ki; this.killerW = y.kw;
    const wasAlive = this.alive;
    this.alive = !!y.al;
    // renasceu: posição e olhar vêm do servidor
    if (y.sq !== this.sq) {
      this.sq = y.sq;
      m.x = y.x; m.y = y.y; m.z = y.z; m.vx = 0; m.vy = 0; m.vz = 0; m.ground = true; m.stam = 100; m.exhausted = false; m.restT = 0; m.crouchK = 0;
      this.yaw = y.yw; this.pitch = 0; this.pending.length = 0; this.camY = m.y; this.off = { x: 0, y: 0, z: 0 };
      this.w = y.w; this.pw = y.pw; this.ammo = [...y.am]; this.reserve = [...y.re]; this.reloadT = 0; this.bloom = 0; this.adsT = 0;
      if (wasAlive === false && this.gotAlive && !this.muted) sfx('pickup');
      this.gotAlive = true;
    } else if (this.alive && this.st === 1) {
      this.reconcile(y);
    } else if (!this.alive) {
      m.x = y.x; m.y = y.y; m.z = y.z; m.vx = 0; m.vz = 0;
    }
    this.pw = this.outPw ?? y.pw;
    // munição: depois de um tempinho sem atirar, vale o número oficial
    if (this.t - this.lastShotT > 0.5 && this.reloadT <= 0 && !y.rl) { this.ammo = [...y.am]; this.reserve = [...y.re]; if (this.outW === null && this.swapT <= 0) this.w = y.w; }
    for (const ev of y.ev || []) this.onSrvEvent(ev);
  }

  reconcile(y) {
    const m = this.me;
    const ox = m.x, oy = m.y, oz = m.z;
    this.pending = this.pending.filter(p => p.q > y.q);
    m.x = y.x; m.y = y.y; m.z = y.z; m.vx = y.vx; m.vy = y.vy; m.vz = y.vz; m.ground = !!y.g; m.crouchK = y.ck; m.stam = y.st; m.exhausted = !!y.ex; m.restT = y.rt;
    for (const p of this.pending) stepMove(this.layout, m, p.cmd, p.dt, p.w);
    const ex = ox - m.x, ey = oy - m.y, ez = oz - m.z;
    if (Math.hypot(ex, ey, ez) < 2.5) { this.off.x += ex; this.off.y += ey; this.off.z += ez; } else this.off = { x: 0, y: 0, z: 0 };
  }

  onSrvEvent(ev) {
    switch (ev[0]) {
      case 'h':
        this.hitT = ev[3] ? 0.3 : 0.14; this.hitKill = !!ev[3]; this.hitHead = !!ev[2];
        this.onEvent('hit');
        if (ev[3]) { this.onEvent('kill'); if (!this.muted) sfx('fvKill'); if (ev[2]) this.say('NA CABEÇA!', '#ffd166', 1.1); }
        else if (!this.muted) sfx(ev[2] ? 'fvHead' : 'fvHit');
        break;
      case 'd': {
        this.dmgT = Math.min(0.9, this.dmgT + ev[1] / 45);
        const a = Math.atan2(ev[2] - this.me.x, ev[3] - this.me.z);
        this.dmgDir = this.yaw - a;
        if (!this.muted) sfx('fvHurt');
        break;
      }
      case 'k':
        this.onEvent('death');
        this.dmgT = 0.8; this.adsT = 0; this.pending.length = 0;
        break;
      case 'a':
        this.say(`Assistência em ${ev[1]}  +50`, '#bfe0ff', 1.2);
        break;
      case 'm': {
        const big = ev[1] === 'ACE';
        this.banner = ev[1];
        this.bannerT = big ? 3 : 2.2;
        this.bannerC = big ? '#ff5ad1' : ev[2] >= 200 ? '#ff7a3c' : ev[2] >= 100 ? '#ffb347' : '#ffd166';
        if (ev[2] > 0) { this.onEvent(big || ev[2] >= 100 ? 'epic' : 'streak'); }
        if (!this.muted) sfx(big ? 'tcAce' : 'tcMulti');
        break;
      }
    }
  }

  // ------------------------------------------------------------ outros jogadores, um pouco no passado, para andar liso
  others() {
    const b = this.buf;
    if (!b.length) return [];
    const at = performance.now() - INTERP_MS;
    let A = b[b.length - 1], B = A;
    for (let i = b.length - 1; i > 0; i--) if (b[i - 1].t <= at) { A = b[i - 1]; B = b[i]; break; }
    const k = B === A ? 1 : clamp((at - A.t) / Math.max(1, B.t - A.t), 0, 1);
    const prev = new Map(A.p.map(p => [p[0], p]));
    const rows = new Map(this.table.map(r => [r[0], r]));
    const out = [];
    for (const p of B.p) {
      if (p[0] === this.myI) continue;
      const q = prev.get(p[0]) || p;
      const row = rows.get(p[0]);
      let dy = p[4] - q[4];
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const fl = p[7];
      const team = row ? row[2] : 0;
      out.push([r2(q[1] + (p[1] - q[1]) * k), r2(q[2] + (p[2] - q[2]) * k), r2(q[3] + (p[3] - q[3]) * k), r2(q[4] + dy * k), p[6], fl & 1 ? 1 : 0, fl & 4 ? 2 : fl & 32 ? 1 : 0, p[0], fl & 16 ? 1 : 0, team, fl & 2 ? 1 : 0, row ? row[1] : '', team === this.team ? 1 : 0]);
    }
    return out;
  }

  // ------------------------------------------------------------ estado para desenhar (também vai para quem assiste)
  snap(forNet = false) {
    if (!this.online) {
      // no menu, a câmera dá voltas pelo mapa
      const t = performance.now() / 1000 * 0.08;
      const cx = Math.sin(t) * 44, cz = Math.cos(t) * 44;
      return { idle: 1, mp: this.mapId, m: [r2(cx), 15, r2(cz), r2(Math.atan2(-cx, -cz)), -0.28], al: 0, w: 1, b: [], tr: [], ad: 0, fq: this.q, fc: this.qc };
    }
    const m = this.me, W = WEAPONS[this.w];
    const eye = eyeOf(m.crouchK);
    const s = {
      v: 1, mp: this.mapId,
      m: [r2(m.x + this.off.x), r2((this.alive ? this.camY : m.y) + this.off.y + eye), r2(m.z + this.off.z), r2(this.yaw), r2(this.pitch)],
      hp: this.hp, al: this.alive ? 1 : 0, rs: r2(this.respawn), ki: this.killer, kw: this.killerW, pr: this.prot ? 1 : 0,
      w: this.w, pw: this.pw, wn2: W.name, wk: W.kind, am: this.ammo[this.w], re: this.reserve[this.w],
      sp: r2(this.spreadNow(W)), sp2: r2(m.ground ? Math.hypot(m.vx, m.vz) : 0), sr: m.sprinting ? 1 : 0, ad: r2(this.adsT), rl: this.reloadT > 0 ? r2(this.reloadT / W.reload) : 0, fl: this.fl ? 1 : 0,
      sm: Math.round(m.stam), ex: m.exhausted ? 1 : 0,
      hi: r2(this.hitT), hk: this.hitKill ? 1 : 0, hh: this.hitHead ? 1 : 0, dm: r2(this.dmgT), dd: this.dmgDir === null ? null : r2(this.dmgDir),
      st: this.st, ct: r2(this.ct), tl: Math.ceil(this.tl), ot: this.ot, et: r2(this.et), wn: this.wn, sc: this.sc, tm: this.team, mi: this.myI, bd: this.board ? 1 : 0,
      tb: this.table, fd: this.feed, b: this.others(), tr: this.fx.map(f => f.a),
      bn: this.bannerT > 0 ? this.banner : '', bc: this.bannerC, bt: r2(this.bannerT), ms: this.msgT > 0 ? this.msg : '', mc: this.msgC, mt: r2(this.msgT),
      rs2: this.result, rk: this.rank, pg: Math.round(this.rtt * 1000), kd: this.kind,
    };
    if (!forNet) { s.fq = this.q; s.fc = this.qc; } else s.fq = this.q;
    return s;
  }
}
