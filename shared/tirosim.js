// Tiro Certo: regras da partida. Dois times, 5 minutos, quem fizer mais abates vence e quem morre volta em 5 segundos.
// O movimento (stepMove) roda igual no servidor e no jogador; o resto da partida quem decide é o servidor.
import { tiroMap, makeNav, rayWorld, pushOut, groundAt, ceilingAt } from './tiromaps.js';

export const TEAM_NAMES = ['AZUL', 'LARANJA'];
export const TEAM_COLORS = ['#4a9bff', '#ff8f33'];
export const MATCH_SECS = 300, WARMUP_SECS = 6, RESPAWN_SECS = 5, OVERTIME_SECS = 60, END_SECS = 14;
export const MAX_TEAM = 5;
export const EYE = 1.62, EYE_CROUCH = 1.12, RADIUS = 0.34;
export const BOT_LEVELS = { facil: { name: 'Fácil', skill: 0.3 }, normal: { name: 'Normal', skill: 0.55 }, dificil: { name: 'Difícil', skill: 0.82 } };

// divisões da ranqueada
export const RANKS = [
  { name: 'Bronze', min: 0, color: '#c98a5a' }, { name: 'Prata', min: 900, color: '#c7ccd6' }, { name: 'Ouro', min: 1100, color: '#ffd166' },
  { name: 'Platina', min: 1300, color: '#6fe0d2' }, { name: 'Diamante', min: 1500, color: '#7fb8ff' }, { name: 'Lenda', min: 1700, color: '#ff6bd6' },
];
export const rankOf = mmr => { let r = RANKS[0]; for (const x of RANKS) if (mmr >= x.min) r = x; return r; };

// as quatro armas. Índices 0 a 2: arma principal, à escolha. Índice 3: a pistola, que todo mundo carrega.
export const WEAPONS = [
  { id: 'smg', name: 'Vespa', kind: 'Submetralhadora', mag: 32, reserve: 192, rate: 12.5, dmg: 17, auto: true, spread: 0.016, add: 0.004, max: 0.05, recoil: 0.008, reload: 1.8, range: 70, near: 16, far: 45, farK: 0.55, speed: 1, zoom: 18, snd: 'smg' },
  { id: 'rifle', name: 'Onça', kind: 'Fuzil', mag: 28, reserve: 140, rate: 9, dmg: 26, auto: true, spread: 0.009, add: 0.005, max: 0.052, recoil: 0.013, reload: 2.2, range: 120, near: 40, far: 90, farK: 0.75, speed: 0.95, zoom: 26, snd: 'rifle' },
  { id: 'sniper', name: 'Gavião', kind: 'Precisão', mag: 5, reserve: 25, rate: 0.95, dmg: 88, auto: false, spread: 0.07, adsSpread: 0.0012, add: 0.03, max: 0.09, recoil: 0.05, reload: 2.9, range: 220, near: 200, far: 220, farK: 1, speed: 0.88, zoom: 50, snd: 'sniper' },
  { id: 'pistol', name: 'Cobra', kind: 'Pistola', mag: 12, reserve: 72, rate: 5.5, dmg: 30, auto: false, spread: 0.006, add: 0.012, max: 0.045, recoil: 0.02, reload: 1.3, range: 75, near: 20, far: 55, farK: 0.7, speed: 1.05, zoom: 14, snd: 'pistol' },
];

export const PRIMARY = [0, 1, 2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const r2 = v => Math.round(v * 100) / 100;

export const eyeOf = k => EYE + (EYE_CROUCH - EYE) * k;

export function newMover() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, crouchK: 0, stam: 100, exhausted: false, restT: 0, sprinting: false };
}

// Um passo de movimento. c = { f, r, yaw, jump, crouch, sprint, aim }, w = arma na mão
export function stepMove(map, s, c, dt, w = 0) {
  const B = map.boxes, W = WEAPONS[w] || WEAPONS[0];
  s.crouchK += ((c.crouch ? 1 : 0) - s.crouchK) * Math.min(1, dt * 11);
  // corrida gasta fôlego; zerou, só volta a correr depois de recuperar um pouco
  const moving = Math.abs(c.f) + Math.abs(c.r) > 0.1;
  const run = c.sprint && c.f > 0.1 && !c.crouch && !c.aim && !s.exhausted && s.stam > 0;
  s.sprinting = run;
  if (run) {
    s.stam = Math.max(0, s.stam - 19 * dt);
    s.restT = 0.8;
    if (s.stam <= 0) s.exhausted = true;
  } else {
    s.restT = Math.max(0, s.restT - dt);
    if (s.restT <= 0) s.stam = Math.min(100, s.stam + (moving ? 16 : 26) * dt);
    if (s.exhausted && s.stam >= 28) s.exhausted = false;
  }
  const sp = (run ? 6.9 : 4.6) * W.speed * (c.crouch ? 0.52 : 1) * (c.aim ? 0.62 : 1) * (s.exhausted ? 0.88 : 1);
  const si = Math.sin(c.yaw), co = Math.cos(c.yaw);
  const wx = (si * c.f - co * c.r) * sp, wz = (co * c.f + si * c.r) * sp;
  const acc = s.ground ? 13 : 2.6;
  s.vx += (wx - s.vx) * Math.min(1, dt * acc);
  s.vz += (wz - s.vz) * Math.min(1, dt * acc);
  s.vy -= 19 * dt;
  if (c.jump && s.ground && !c.crouch && s.stam >= 8) {
    s.vy = 6.4;
    s.ground = false;
    s.stam = Math.max(0, s.stam - 10);
    s.restT = Math.max(s.restT, 0.5);
  }
  const prevY = s.y;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y += s.vy * dt;
  const eye = eyeOf(s.crouchK);
  pushOut(B, s, RADIUS, s.y, s.y + eye + 0.12);
  const L = map.half - RADIUS;
  s.x = clamp(s.x, -L, L);
  s.z = clamp(s.z, -L, L);
  if (s.vy > 0) {
    const top = ceilingAt(B, s.x, s.z, RADIUS * 0.72, prevY + eye + 0.05);
    if (s.y + eye + 0.08 > top) { s.y = top - eye - 0.08; s.vy = 0; }
  }
  const g = groundAt(B, s.x, s.z, RADIUS * 0.72, Math.max(s.y, prevY));
  if (s.y <= g) { s.y = g; s.vy = 0; s.ground = true; } else s.ground = s.y - g < 0.03;
  return s;
}

// ---------------------------------------------------------------- navegação guardada por mapa
const navCache = {};
const navOf = id => (navCache[id] ||= makeNav(tiroMap(id)));

function makeEnt(i, o) {
  const m = newMover();
  return Object.assign(m, {
    i, id: o.id, name: o.name, team: o.team, bot: !!o.bot, skill: o.skill || 0.5,
    yaw: 0, pitch: 0, hp: 100, alive: false, respawn: 0.1, prot: 0, speed: 0,
    k: 0, d: 0, a: 0, hs: 0, score: 0, streak: 0, multi: 0, multiT: -99, victims: new Set(), bestMulti: 0, dmg: 0,
    pw: o.weapon ?? (o.bot ? (Math.random() < 0.5 ? 0 : 1) : 1), w: 0, ammo: WEAPONS.map(x => x.mag), reserve: WEAPONS.map(x => x.reserve), reloadT: 0, fireT: 0, swapT: 0,
    flashT: 0, shotT: 0, hurtT: 0, lastHurt: -99, hurtBy: new Map(), ev: [], ack: 0, seen: 0, hist: [], crouch: false, aim: false, lagMs: 60, budget: 0, lastCmd: 0, gone: false,
    killerName: '', killerW: 0,
    // bots
    path: null, pi: 0, target: null, think: Math.random() * 0.3, react: 0, burst: 0, burstT: 0, goalT: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, invest: null, stuckT: 0, lx: 0, lz: 0,
  });
}

export class TiroMatch {
  // players: [{ id, name, team, bot, skill, weapon }]. mustWin: empate não existe (campeonato)
  constructor({ map, players, mustWin = false, kind = 'casual', secs = MATCH_SECS, warmup = WARMUP_SECS }) {
    this.mapId = map;
    this.map = tiroMap(map);
    this.kind = kind;
    this.mustWin = mustWin;
    this.ents = [];
    this.nextI = 0;
    this.state = 0;           // 0 preparação, 1 jogando, 2 fim
    this.countT = warmup;
    this.timeLeft = secs;
    this.over = false;
    this.endT = 0;
    this.winner = -1;
    this.score = [0, 0];
    this.t = 0;
    this.feed = [];
    this.tracers = [];
    this.shotId = 0;
    this.pathBudget = 1;
    this.firstBlood = false;
    this.tableDirty = true;
    this.result = null;
    this.bots = players.filter(p => p.bot).length;
    if (this.bots) navOf(map);   // calcula agora, para não engasgar no meio da partida
    for (const p of players) this.addEnt(p);
  }

  addEnt(p) {
    const e = makeEnt(this.nextI++, p);
    this.ents.push(e);
    this.spawn(e);
    this.tableDirty = true;
    return e;
  }

  entOf(id) { return this.ents.find(e => e.id === id); }

  removeEnt(id) {
    const e = this.entOf(id);
    if (!e) return;
    e.gone = true;
    e.alive = false;
    this.ents = this.ents.filter(x => x !== e);
    for (const o of this.ents) if (o.target === e) o.target = null;
    this.tableDirty = true;
  }

  teamCount(team) { return this.ents.filter(e => e.team === team).length; }
  humansIn(team) { return this.ents.filter(e => e.team === team && !e.bot).length; }

  // nasce no ponto do próprio lado mais longe de inimigos
  spawn(e) {
    const list = this.map.spawns[e.team];
    let best = list[0], bs = -1;
    for (const sp of list) {
      let d = 90;
      for (const o of this.ents) {
        if (o === e || !o.alive) continue;
        const dd = Math.hypot(o.x - sp[0], o.z - sp[1]);
        d = Math.min(d, o.team === e.team ? dd + 6 : dd);
      }
      d += Math.random() * 6;
      if (d > bs) { bs = d; best = sp; }
    }
    e.x = best[0]; e.z = best[1]; e.y = 0;
    e.vx = e.vy = e.vz = 0;
    e.ground = true; e.crouchK = 0; e.stam = 100; e.exhausted = false; e.restT = 0;
    e.hp = 100; e.alive = true; e.prot = e.bot ? 0.8 : 1.6; e.speed = 0; e.streak = 0;
    e.w = e.pw;
    e.ammo = WEAPONS.map(x => x.mag);
    e.reserve = WEAPONS.map(x => x.reserve);
    e.reloadT = 0; e.fireT = 0; e.swapT = 0;
    e.hurtBy = new Map();
    e.hist.length = 0;
    // olha para o outro lado do mapa
    e.yaw = e.team === 0 ? 0 : Math.PI;
    e.spawnYaw = e.yaw;
    e.pitch = 0;
    e.spawnSeq = (e.spawnSeq || 0) + 1;
    e.spawnT = this.t;
    if (e.bot) { e.path = null; e.target = null; e.invest = null; e.goalT = 0; }
  }

  // ------------------------------------------------------------ comandos do jogador
  // cmd: [seq, dt, f, r, yaw, pitch, flags]. flags: 1 pulo, 2 agachar, 4 correr, 8 mira
  applyCmd(e, cmd) {
    if (!Array.isArray(cmd) || cmd.length < 7) return;
    const [q, dtRaw, fRaw, rRaw, yaw, pitch, fl] = cmd;
    if (!Number.isFinite(q) || !Number.isFinite(dtRaw)) return;
    e.ack = q;
    e.lastCmd = this.t;
    if (!e.alive || this.state === 2) return;
    if (e.prot > 0 && this.t - e.spawnT < 0.25) return;
    e.yaw = Number.isFinite(yaw) ? yaw : e.yaw;
    e.pitch = Number.isFinite(pitch) ? clamp(pitch, -1.5, 1.5) : e.pitch;
    e.crouch = !!(fl & 2);
    e.aim = !!(fl & 8);
    if (this.state !== 1) return;
    // o tempo que o jogador alega ter passado não pode ser maior que o tempo real
    const dt = Math.min(clamp(+dtRaw || 0, 0, 0.05), e.budget);
    if (dt <= 0) return;
    e.budget -= dt;
    stepMove(this.map, e, { f: clamp(+fRaw || 0, -1, 1), r: clamp(+rRaw || 0, -1, 1), yaw: e.yaw, jump: !!(fl & 1), crouch: e.crouch, sprint: !!(fl & 4), aim: e.aim }, dt, e.w);
    e.speed = Math.hypot(e.vx, e.vz);
  }

  setWeapon(e, w) {
    if (!e.alive || !WEAPONS[w] || e.swapT > 0 || e.w === w) return;
    if (w !== 3 && w !== e.pw) return;
    e.w = w;
    e.swapT = 0.3;
    e.reloadT = 0;
  }

  choosePrimary(e, w) {
    if (!PRIMARY.includes(w)) return;
    e.pw = w;
    // recém-nascido ainda pode trocar sem esperar a próxima vida
    if (e.alive && e.prot > 0) { e.w = w; e.swapT = 0.2; e.reloadT = 0; }
    this.tableDirty = true;
  }

  reload(e) {
    const W = WEAPONS[e.w];
    if (!e.alive || e.reloadT > 0 || e.ammo[e.w] >= W.mag || e.reserve[e.w] <= 0) return;
    e.reloadT = W.reload;
  }

  // tiro enviado pelo jogador: direção já com a dispersão calculada por ele, conferida aqui
  fireFrom(e, w, yaw, pitch) {
    if (!e.alive || this.state !== 1 || w !== e.w) return;
    const W = WEAPONS[w];
    if (e.fireTok < 0.95 || e.reloadT > 0.04 || e.swapT > 0.04 || e.ammo[w] <= 0) return;
    if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return;
    e.ammo[w]--;
    e.fireTok -= 1;
    e.flashT = 0.06;
    e.shotT = 2.2;
    e.prot = 0;
    const cp = Math.cos(pitch);
    const dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
    this.shoot(e, e.x, e.y + eyeOf(e.crouchK), e.z, dx, dy, dz, W, e.lagMs);
    this.alertBots(e);
  }

  alertBots(e) {
    for (const b of this.ents) {
      if (!b.bot || !b.alive || b.team === e.team || b.target) continue;
      if (Math.hypot(b.x - e.x, b.z - e.z) < 36 && Math.random() < 0.45) { b.invest = [e.x, e.z]; b.path = null; }
    }
  }

  // ------------------------------------------------------------ tiros e dano
  posAt(e, lagMs) {
    if (!lagMs || !e.hist.length) return e;
    const t = this.t - lagMs / 1000;
    for (let i = e.hist.length - 1; i >= 0; i--) if (e.hist[i].t <= t) return e.hist[i];
    return e.hist[0];
  }

  shoot(shooter, ox, oy, oz, dx, dy, dz, W, lagMs = 0, dmgK = 1) {
    const B = this.map.boxes;
    const w = rayWorld(B, ox, oy, oz, dx, dy, dz, W.range);
    let t = w ? w.t : W.range, victim = null, part = 0;
    for (const e of this.ents) {
      if (e === shooter || !e.alive || e.team === shooter.team) continue;
      const p = this.posAt(e, shooter.bot ? 0 : lagMs);
      const eye = eyeOf(p.crouchK ?? e.crouchK);
      // cabeça (esfera)
      const hx = p.x - ox, hy = p.y + eye - oy, hz = p.z - oz;
      const tc = hx * dx + hy * dy + hz * dz;
      if (tc > 0 && tc < t) {
        const d2 = hx * hx + hy * hy + hz * hz - tc * tc;
        if (d2 < 0.17 * 0.17) { t = tc; victim = e; part = 2; continue; }
      }
      // corpo (caixa)
      const R = 0.3, top = p.y + eye - 0.2;
      const x0 = (p.x - R - ox) / (dx || 1e-9), x1 = (p.x + R - ox) / (dx || 1e-9);
      const y0 = (p.y - oy) / (dy || 1e-9), y1 = (top - oy) / (dy || 1e-9);
      const z0 = (p.z - R - oz) / (dz || 1e-9), z1 = (p.z + R - oz) / (dz || 1e-9);
      const tn = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1));
      const tf = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
      if (tn <= tf && tn > 0 && tn < t) { t = tn; victim = e; part = oy + dy * tn < p.y + 0.75 ? 0 : 1; }
    }
    const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
    this.tracers.push([++this.shotId, r2(ox), r2(oy - 0.1), r2(oz), r2(hx), r2(hy), r2(hz), victim ? 1 : w ? 0 : 2, w && !victim ? w.nx : 0, w && !victim ? w.ny : 0, w && !victim ? w.nz : 0, shooter.i, WEAPONS.indexOf(W)]);
    if (!victim) return;
    // a bala perde força com a distância
    const falloff = t <= W.near ? 1 : t >= W.far ? W.farK : 1 - (1 - W.farK) * (t - W.near) / (W.far - W.near);
    const mult = part === 2 ? (W.id === 'sniper' ? 1.6 : 2) : part === 0 ? 0.8 : 1;
    this.damage(victim, W.dmg * falloff * mult * dmgK, shooter, part === 2, W);
  }

  damage(v, amount, by, head, W) {
    if (!v.alive || v.prot > 0 || this.state !== 1) return;
    amount = Math.max(1, Math.round(amount));
    v.hp -= amount;
    v.hurtT = 0.12;
    v.lastHurt = this.t;
    by.dmg += amount;
    v.hurtBy.set(by, (v.hurtBy.get(by) || 0) + amount);
    const killed = v.hp <= 0;
    by.ev.push(['h', amount, head ? 1 : 0, killed ? 1 : 0]);
    v.ev.push(['d', amount, r2(by.x), r2(by.z)]);
    if (v.bot && !v.target) { v.invest = [by.x, by.z]; v.path = null; }
    if (killed) this.kill(v, by, head, W);
  }

  kill(v, by, head, W) {
    v.hp = 0;
    v.alive = false;
    v.respawn = RESPAWN_SECS;
    v.d++;
    v.streak = 0;
    v.multi = 0;
    v.killerName = by.name;
    v.killerW = WEAPONS.indexOf(W);
    v.ev.push(['k', by.name, v.killerW, head ? 1 : 0]);
    by.k++;
    by.streak++;
    if (head) by.hs++;
    by.score += 100 + (head ? 25 : 0);
    this.score[by.team]++;
    this.tableDirty = true;
    this.feed.unshift([by.name, by.team, v.name, v.team, head ? 1 : 0, v.killerW, this.t + 6]);
    if (this.feed.length > 6) this.feed.pop();
    if (!this.firstBlood) {
      this.firstBlood = true;
      by.score += 50;
      by.ev.push(['m', 'PRIMEIRO SANGUE', 50]);
    }
    // assistência para quem tirou boa parte da vida
    for (const [o, dmg] of v.hurtBy) if (o !== by && !o.gone && dmg >= 35) { o.a++; o.score += 50; o.ev.push(['a', v.name]); }
    v.hurtBy = new Map();
    // abates em sequência: double, triple, quadra e ace
    if (this.t - by.multiT > 4.5) { by.multi = 0; by.victims = new Set(); }
    by.multi++;
    by.multiT = this.t;
    by.victims.add(v.i);
    const enemies = this.teamCount(v.team);
    let label = '', bonus = 0;
    const ace = (enemies >= 2 && by.victims.size >= enemies) || by.multi >= 5;
    if (ace) { label = 'ACE'; bonus = 300; }
    else if (by.multi === 2) { label = 'DOUBLE KILL'; bonus = 50; }
    else if (by.multi === 3) { label = 'TRIPLE KILL'; bonus = 100; }
    else if (by.multi === 4) { label = 'QUADRA KILL'; bonus = 200; }
    if (label) {
      by.score += bonus;
      by.bestMulti = Math.max(by.bestMulti, ace ? 5 : by.multi);
      by.ev.push(['m', label, bonus]);
      this.feed[0][7] = label;
      if (ace) { by.multi = 0; by.victims = new Set(); }
    } else if (by.streak === 5 || by.streak === 10 || by.streak === 15) {
      by.ev.push(['m', by.streak === 5 ? 'EM CHAMAS' : by.streak === 10 ? 'IMPARÁVEL' : 'LENDÁRIO', 0]);
    }
    // gol de ouro: na prorrogação, o primeiro abate decide
    if (this.over) this.finish(by.team, 'ouro');
  }

  // ------------------------------------------------------------ fim da partida
  teamPoints(team) { return this.ents.filter(e => e.team === team).reduce((a, e) => a + e.score, 0); }

  mvpOf() {
    const list = [...this.ents].sort((a, b) => b.score - a.score || b.k - a.k || a.d - b.d);
    return list[0] || null;
  }

  finish(winner, reason = 'tempo') {
    if (this.state === 2) return;
    this.state = 2;
    this.endT = END_SECS;
    this.winner = winner;
    this.tableDirty = true;
    const mvp = this.mvpOf();
    this.result = {
      winner, reason, score: [...this.score], map: this.mapId,
      mvp: mvp ? { name: mvp.name, id: mvp.id, team: mvp.team, k: mvp.k, d: mvp.d, a: mvp.a, hs: mvp.hs, score: mvp.score, bot: mvp.bot, multi: mvp.bestMulti } : null,
      rows: this.ents.map(e => ({ id: e.id, name: e.name, team: e.team, bot: e.bot, k: e.k, d: e.d, a: e.a, hs: e.hs, score: e.score })),
    };
  }

  checkTime() {
    if (this.timeLeft > 0) return;
    this.timeLeft = 0;
    const [a, b] = this.score;
    if (a !== b) { this.finish(a > b ? 0 : 1); return; }
    if (!this.over) {
      this.over = true;
      this.timeLeft = OVERTIME_SECS;
      for (const e of this.ents) e.ev.push(['m', 'PRORROGAÇÃO: O PRÓXIMO ABATE VENCE', 0]);
      return;
    }
    // prorrogação terminou sem abate
    if (this.mustWin) {
      const pa = this.teamPoints(0), pb = this.teamPoints(1);
      this.finish(pa >= pb ? 0 : 1, 'pontos');
    } else this.finish(-1, 'empate');
  }

  // ------------------------------------------------------------ passo da simulação
  tick(dt) {
    this.t += dt;
    this.pathBudget = 2;
    if (this.state === 0) {
      this.countT -= dt;
      if (this.countT <= 0) this.state = 1;
    } else if (this.state === 1) {
      this.timeLeft -= dt;
      this.checkTime();
    } else {
      this.endT -= dt;
    }
    for (const e of this.ents) {
      e.flashT = Math.max(0, e.flashT - dt);
      e.shotT = Math.max(0, e.shotT - dt);
      e.hurtT = Math.max(0, e.hurtT - dt);
      { const W = WEAPONS[e.w]; e.fireTok = Math.min(W.rate >= 5 ? 3 : 1.15, (e.fireTok ?? 1) + W.rate * dt); }
      e.swapT = Math.max(0, e.swapT - dt);
      if (!e.alive) {
        if (this.state === 1) {
          e.respawn -= dt;
          e.speed = 0;
          if (e.respawn <= 0) this.spawn(e);
        }
        continue;
      }
      e.prot = Math.max(0, e.prot - dt);
      if (e.reloadT > 0) {
        e.reloadT -= dt;
        if (e.reloadT <= 0) {
          const W = WEAPONS[e.w], take = Math.min(W.mag - e.ammo[e.w], e.reserve[e.w]);
          e.ammo[e.w] += take;
          e.reserve[e.w] -= take;
        }
      }
      // vida volta devagar depois de um tempo sem levar tiro
      if (this.t - e.lastHurt > 6 && e.hp < 100) e.hp = Math.min(100, e.hp + dt * 9);
      if (e.bot) { if (this.state === 1) this.updateBot(e, dt); }
      else {
        e.budget = Math.min(0.25, e.budget + dt);
        // jogador sem enviar comandos não fica deslizando
        if (this.t - e.lastCmd > 0.35 && this.state === 1) {
          stepMove(this.map, e, { f: 0, r: 0, yaw: e.yaw, jump: false, crouch: e.crouch, sprint: false, aim: false }, dt, e.w);
          e.speed = Math.hypot(e.vx, e.vz);
        }
      }
      e.hist.push({ t: this.t, x: e.x, y: e.y, z: e.z, crouchK: e.crouchK });
      if (e.hist.length > 24) e.hist.shift();
    }
  }

  // ------------------------------------------------------------ bots
  canSee(b, e) {
    const ox = b.x, oy = b.y + 1.5, oz = b.z;
    const dx = e.x - ox, dy = e.y + eyeOf(e.crouchK) - 0.3 - oy, dz = e.z - oz;
    const d = Math.hypot(dx, dy, dz);
    if (d > 62 || d < 0.01) return false;
    return !rayWorld(this.map.boxes, ox, oy, oz, dx / d, dy / d, dz / d, d);
  }

  findTarget(b) {
    let best = null, bd = 1e9;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (const e of this.ents) {
      if (e.team === b.team || !e.alive || e.prot > 0) continue;
      const dx = e.x - b.x, dz = e.z - b.z, d = Math.hypot(dx, dz);
      if (d > 58) continue;
      const dot = (dx * fx + dz * fz) / Math.max(0.1, d);
      if (dot < -0.25 && d > 7) continue;       // atrás e longe: não vê
      if (d < bd && this.canSee(b, e)) { bd = d; best = e; }
    }
    return best;
  }

  botGoal(b) {
    const nav = navOf(this.mapId);
    if (b.invest) { const g = b.invest; b.invest = null; return g; }
    // na maior parte do tempo vai atrás de onde os inimigos estão, senão roda o mapa
    if (Math.random() < 0.6) {
      const foes = this.ents.filter(e => e.team !== b.team && e.alive);
      if (foes.length) { const f = foes[Math.floor(Math.random() * foes.length)]; return [f.x + rnd(-10, 10), f.z + rnd(-10, 10)]; }
    }
    return nav.randomFree();
  }

  updateBot(b, dt) {
    const nav = navOf(this.mapId);
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.2 + Math.random() * 0.12;
      const t = this.findTarget(b);
      if (t !== b.target) { b.react = rnd(0.25, 0.55) * (1.5 - b.skill); b.target = t; }
      if (t) { b.invest = [t.x, t.z]; b.goalT = 0; b.path = null; }
    }
    let mx = 0, mz = 0, sp = 0, run = false;
    const t = b.target;
    if (t && (!t.alive || t.prot > 0 || t.gone)) b.target = null;
    if (b.target) {
      const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz);
      let dy = Math.atan2(dx, dz) - b.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += clamp(dy, -dt * (2.6 + b.skill * 4.5), dt * (2.6 + b.skill * 4.5));
      b.pitch = Math.atan2(t.y + eyeOf(t.crouchK) - 0.5 - (b.y + 1.5), Math.max(0.5, d));
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = rnd(0.5, 1.4); b.strafe = Math.random() < 0.5 ? 1 : -1; }
      const ux = dx / Math.max(0.1, d), uz = dz / Math.max(0.1, d);
      mx = -uz * b.strafe; mz = ux * b.strafe; sp = 2.4;
      const W = WEAPONS[b.w];
      if (d > W.near + 6) { mx += ux; mz += uz; sp = 3.4; } else if (d < 6) { mx -= ux * 0.7; mz -= uz * 0.7; }
      if (b.hp < 28 && d > 8) { mx -= ux * 0.8; mz -= uz * 0.8; sp = 3.6; }
      b.react -= dt;
      b.burstT -= dt;
      if (b.reloadT <= 0 && b.ammo[b.w] <= 0) this.reload(b);
      if (b.react <= 0 && Math.abs(dy) < 0.16 && b.burstT <= 0 && b.reloadT <= 0 && b.ammo[b.w] > 0) {
        if (b.burst <= 0) b.burst = Math.floor(rnd(3, 8));
        this.botFire(b, t, d, W);
        b.burst--;
        b.burstT = b.burst > 0 ? 1 / W.rate : rnd(0.4, 1) * (1.35 - b.skill * 0.6);
      }
    } else {
      b.goalT -= dt;
      if (!b.path && b.goalT <= 0 && this.pathBudget > 0) {
        this.pathBudget--;
        const goal = this.botGoal(b);
        b.path = nav.findPath(b.x, b.z, goal[0], goal[1]);
        b.pi = 0;
        b.goalT = b.path ? 0 : 0.5;
        b.stuckT = 0; b.lx = b.x; b.lz = b.z;
      }
      if (b.path) {
        const wp = b.path[b.pi];
        if (!wp) { b.path = null; b.goalT = rnd(0.2, 1.2); } else {
          const dx = wp[0] - b.x, dz = wp[1] - b.z, d = Math.hypot(dx, dz);
          if (d < 0.55) b.pi++;
          else {
            mx = dx / d; mz = dz / d; run = b.path.length - b.pi > 12 && b.stam > 25; sp = run ? 6.2 : 4;
            let dy = Math.atan2(dx, dz) - b.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            b.yaw += clamp(dy, -dt * 5, dt * 5);
            b.pitch *= Math.exp(-dt * 4);
          }
          b.stuckT += dt;
          if (b.stuckT > 1.1) {
            if (Math.hypot(b.x - b.lx, b.z - b.lz) < 0.35) { b.path = null; b.goalT = 0.2; }
            b.stuckT = 0; b.lx = b.x; b.lz = b.z;
          }
        }
      }
    }
    if (run) { b.stam = Math.max(0, b.stam - 19 * dt); b.sprinting = true; } else { b.stam = Math.min(100, b.stam + 22 * dt); b.sprinting = false; }
    if (sp > 0) {
      const l = Math.hypot(mx, mz) || 1;
      b.x += mx / l * sp * dt;
      b.z += mz / l * sp * dt;
      pushOut(this.map.boxes, b, 0.32, b.y, b.y + 1.7);
      const L = this.map.half - 0.4;
      b.x = clamp(b.x, -L, L); b.z = clamp(b.z, -L, L);
      b.speed += (sp - b.speed) * Math.min(1, dt * 8);
    } else b.speed = Math.max(0, b.speed - dt * 10);
    const g = groundAt(this.map.boxes, b.x, b.z, 0.22, b.y);
    b.y += (g - b.y) * Math.min(1, dt * (g > b.y ? 16 : 9));
  }

  botFire(b, t, d, W) {
    const ox = b.x, oy = b.y + 1.5, oz = b.z;
    // mira no peito; o erro cresce com a distância, com a velocidade do alvo e com a falta de habilidade
    const err = d * (0.018 + (1 - b.skill) * 0.05) + t.speed * (0.16 - b.skill * 0.08);
    const eye = eyeOf(t.crouchK);
    const tx = t.x + rnd(-err, err), ty = t.y + eye - 0.45 + rnd(-err, err) * 0.8 + (Math.random() < b.skill * 0.16 ? 0.45 : 0), tz = t.z + rnd(-err, err);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz, l = Math.hypot(dx, dy, dz) || 1;
    b.ammo[b.w]--;
    b.flashT = 0.06;
    b.shotT = 2.2;
    this.shoot(b, ox, oy, oz, dx / l, dy / l, dz / l, W, 0, 0.55 + b.skill * 0.35);
  }

  // ------------------------------------------------------------ o que vai para os jogadores
  sharedSnap() {
    const s = {
      st: this.state, ct: r2(this.countT), tl: r2(this.timeLeft), ot: this.over ? 1 : 0, sc: this.score, et: r2(this.endT), wn: this.winner,
      p: this.ents.map(e => {
        const fl = (e.alive ? 1 : 0) | (e.crouch || e.crouchK > 0.5 ? 2 : 0) | (e.flashT > 0 ? 4 : 0) | (e.prot > 0 ? 8 : 0) | (e.hurtT > 0 ? 16 : 0) | (e.shotT > 0 ? 32 : 0) | (e.sprinting ? 64 : 0);
        return [e.i, r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), r2(e.pitch), r2(e.speed), fl, e.w];
      }),
      tr: this.tracers,
      fd: this.feed.filter(f => f[6] > this.t).map(f => [f[0], f[1], f[2], f[3], f[4], f[5], f[7] || '']),
    };
    this.tracers = [];
    if (this.tableDirty) {
      s.tb = this.ents.map(e => [e.i, e.name, e.team, e.k, e.d, e.a, e.score, e.bot ? 1 : 0, e.id]);
      this.tableDirty = false;
    }
    if (this.result) s.rs = this.result;
    return s;
  }

  personalSnap(e) {
    const ev = e.ev;
    e.ev = [];
    return {
      i: e.i, q: e.ack, ts: e.lastTs || 0,
      x: r2(e.x), y: Math.round(e.y * 1000) / 1000, z: r2(e.z), vx: r2(e.vx), vy: r2(e.vy), vz: r2(e.vz), g: e.ground ? 1 : 0, ck: r2(e.crouchK), st: Math.round(e.stam * 10) / 10, ex: e.exhausted ? 1 : 0, rt: r2(e.restT),
      hp: Math.ceil(e.hp), al: e.alive ? 1 : 0, rs: r2(e.respawn), sq: e.spawnSeq || 0, w: e.w, pw: e.pw, am: e.ammo, re: e.reserve, rl: r2(e.reloadT), pr: e.prot > 0 ? 1 : 0, ki: e.killerName, kw: e.killerW, yw: r2(e.spawnYaw ?? e.yaw), ev,
    };
  }
}
