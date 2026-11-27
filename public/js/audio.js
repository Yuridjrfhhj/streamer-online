// Efeitos sonoros sintetizados (WebAudio), sem arquivos de áudio.
import { settings } from './core.js';

let ctx = null, master = null;
function ac() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  master.gain.value = settings.vol;
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, slide = 0) {
  const c = ac();
  if (!c || settings.vol <= 0) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.15, freq = 1200) {
  const c = ac();
  if (!c || settings.vol <= 0) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start();
}

const SFX = {
  click: () => tone(660, 0.05, 'triangle', 0.06),
  note: () => { tone(880, 0.09, 'sine', 0.08); tone(1320, 0.12, 'sine', 0.06, 0.07); },
  good: () => { tone(660, 0.1, 'triangle', 0.1); tone(990, 0.16, 'triangle', 0.1, 0.08); },
  bad: () => { tone(220, 0.18, 'sawtooth', 0.07); tone(180, 0.2, 'sawtooth', 0.06, 0.1); },
  ach: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, i * 0.09)); },
  cash: () => { tone(1568, 0.06, 'square', 0.05); tone(2093, 0.12, 'square', 0.05, 0.05); },
  donation: () => { tone(1046, 0.1, 'sine', 0.12); tone(1318, 0.1, 'sine', 0.12, 0.08); tone(1568, 0.2, 'sine', 0.12, 0.16); },
  follow: () => tone(880, 0.12, 'sine', 0.08, 0, 400),
  hit: () => { tone(784, 0.08, 'square', 0.08); tone(1175, 0.2, 'square', 0.08, 0.06); },
  miss: () => tone(300, 0.25, 'sawtooth', 0.08, 0, -150),
  door: () => noise(0.25, 0.2, 500),
  pickup: () => tone(520, 0.08, 'triangle', 0.1, 0, 300),
  place: () => tone(300, 0.08, 'triangle', 0.12, 0, -100),
  eat: () => { noise(0.08, 0.12, 2000); setTimeout(() => noise(0.08, 0.12, 2000), 140); },
  shower: () => noise(1.6, 0.08, 3000),
  bell: () => { tone(1318, 0.4, 'sine', 0.12); tone(1046, 0.6, 'sine', 0.12, 0.35); },
  car: () => tone(90, 0.4, 'sawtooth', 0.06, 0, 60),
  // Ferro-Velho (jogo 3D)
  fvHit: () => tone(1500, 0.05, 'square', 0.05),
  fvHead: () => { tone(1900, 0.05, 'square', 0.07); tone(2500, 0.08, 'square', 0.05, 0.03); },
  fvKill: () => { tone(880, 0.07, 'triangle', 0.12); tone(1320, 0.14, 'triangle', 0.12, 0.06); },
  fvHurt: () => { noise(0.1, 0.1, 500); tone(150, 0.12, 'sawtooth', 0.07); },
  fvSwap: () => { noise(0.05, 0.08, 2600); tone(420, 0.05, 'square', 0.03, 0.05); },
  fvReload: () => { noise(0.05, 0.1, 3000); setTimeout(() => noise(0.06, 0.12, 2200), 520); setTimeout(() => { noise(0.05, 0.12, 3200); tone(300, 0.05, 'square', 0.03); }, 1050); },
  fvDry: () => tone(1100, 0.03, 'square', 0.05),
  // Tiro Certo
  tcMulti: () => { tone(740, 0.09, 'square', 0.07); tone(988, 0.12, 'square', 0.07, 0.08); tone(1319, 0.2, 'square', 0.06, 0.16); },
  tcAce: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.07, i * 0.09)); },
  // Golaço Turbo
  saScare: () => { noise(0.7, 0.34, 2600); tone(90, 0.9, 'sawtooth', 0.16, 0, -40); tone(733, 0.5, 'sawtooth', 0.09); },
  saHeart: () => { tone(58, 0.11, 'sine', 0.22); tone(52, 0.13, 'sine', 0.18, 0.16); },
  saGen: () => { tone(70, 0.2, 'sawtooth', 0.05); noise(0.12, 0.05, 700); },
  ftWood: () => { noise(0.07, 0.16, 1600); tone(190, 0.06, 'square', 0.05); },
  ftRock: () => { noise(0.06, 0.16, 3200); tone(420, 0.05, 'square', 0.05); },
  ftSwing: () => noise(0.12, 0.05, 900),
  ftBreak: () => { noise(0.3, 0.2, 900); tone(110, 0.2, 'sawtooth', 0.07); },
  gtJump: () => { noise(0.08, 0.1, 900); tone(240, 0.1, 'triangle', 0.08, 0, 160); },
  gtPad: () => { tone(700, 0.08, 'triangle', 0.1, 0, 500); tone(1400, 0.1, 'sine', 0.06, 0.05); },
  gtWhistle: () => { tone(2300, 0.13, 'sine', 0.09); tone(2500, 0.2, 'sine', 0.09, 0.11); },
  gtGoal: () => { noise(1.6, 0.26, 1700); tone(220, 0.75, 'sawtooth', 0.09); tone(330, 0.75, 'sawtooth', 0.07); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, 0.12 + i * 0.11)); },
  gtGoalBad: () => { noise(0.9, 0.12, 800); tone(196, 0.5, 'sawtooth', 0.07); tone(147, 0.7, 'sawtooth', 0.07, 0.2); },
  // Craque 26
  fcWhistleEnd: () => { [0, 0.34, 0.68].forEach((d, i) => tone(2350, i === 2 ? 0.55 : 0.24, 'sine', 0.09, d)); },
  fcSlide: () => noise(0.28, 0.1, 1100),
  fcPost: () => { tone(1180, 0.16, 'triangle', 0.14); tone(1760, 0.1, 'sine', 0.07, 0.01); },
  fcCrowdUp: () => noise(0.9, 0.09, 1500),
  fcRoar: () => { noise(2.6, 0.26, 2100); noise(1.6, 0.14, 900); },
  // Maré Mansa
  mmCast: () => { noise(0.22, 0.08, 2600); setTimeout(() => { noise(0.12, 0.12, 900); tone(520, 0.08, 'sine', 0.05, 0, -260); }, 620); },
  mmBite: () => { tone(1180, 0.07, 'triangle', 0.13); tone(1560, 0.1, 'triangle', 0.13, 0.09); },
  mmReel: () => tone(1900 + Math.random() * 300, 0.02, 'square', 0.025),
  mmSurge: () => { noise(0.3, 0.12, 700); tone(140, 0.25, 'sawtooth', 0.05, 0, 60); },
  mmSnap: () => { tone(900, 0.06, 'square', 0.1, 0, -600); noise(0.1, 0.1, 3000); },
  // Tropeço
  tpJump: () => tone(380, 0.12, 'triangle', 0.07, 0, 260),
  tpBonk: () => { tone(160, 0.14, 'square', 0.1, 0, -60); noise(0.08, 0.12, 700); },
  tpFall: () => tone(700, 0.5, 'sine', 0.08, 0, -560),
  tpCheck: () => { tone(784, 0.08, 'triangle', 0.1); tone(1175, 0.14, 'triangle', 0.1, 0.07); },
  // Casco Duro
  cdFire: () => { noise(0.5, 0.34, 420); tone(70, 0.4, 'sawtooth', 0.16, 0, -30); },
  cdFar: () => noise(0.35, 0.1, 300),
  cdHit: () => { noise(0.22, 0.24, 1500); tone(240, 0.16, 'square', 0.08, 0, -120); },
  cdBoom: () => { noise(0.9, 0.36, 500); tone(55, 0.8, 'sawtooth', 0.18, 0, -20); },
  cdReady: () => { tone(300, 0.05, 'square', 0.05); noise(0.06, 0.08, 2400); },
  // Neve Solta
  nsCarve: () => noise(0.16, 0.05, 3400),
  nsJump: () => { noise(0.14, 0.08, 1800); tone(300, 0.16, 'triangle', 0.06, 0, 320); },
  nsLand: () => { noise(0.2, 0.14, 900); tone(120, 0.1, 'sine', 0.08); },
  nsGate: () => tone(1320, 0.07, 'sine', 0.08),
  nsMiss: () => tone(240, 0.22, 'sawtooth', 0.07, 0, -80),
  nsTrick: () => { [659, 880, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.09, i * 0.06)); },
  nsCrash: () => { noise(0.4, 0.22, 1000); tone(110, 0.25, 'sawtooth', 0.08); },
  // Órbita Zero
  ozLaser: () => tone(1500, 0.09, 'sawtooth', 0.045, 0, -1100),
  ozLaserFar: () => tone(900, 0.07, 'sawtooth', 0.02, 0, -600),
  ozHit: () => tone(2100, 0.04, 'square', 0.05),
  ozShield: () => { tone(520, 0.12, 'sine', 0.08, 0, 300); noise(0.08, 0.06, 4000); },
  ozBoom: () => { noise(1.1, 0.34, 600); tone(60, 0.9, 'sawtooth', 0.14, 0, -25); },
  ozBoost: () => { noise(0.5, 0.1, 1400); tone(180, 0.4, 'sawtooth', 0.05, 0, 240); },
  ozHeat: () => { tone(880, 0.08, 'square', 0.06); tone(880, 0.08, 'square', 0.06, 0.14); },
  ozPick: () => { tone(660, 0.1, 'sine', 0.1); tone(990, 0.16, 'sine', 0.1, 0.08); },
  ozWarn: () => tone(440, 0.18, 'square', 0.05),
};

// tiros e passos do jogo 3D: ruído pronto, sem alocar um buffer novo a cada disparo
const noiseBufs = {};
function noiseBuf(c, dur) {
  const key = Math.round(dur * 100);
  if (noiseBufs[key]) return noiseBufs[key];
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.4); }
  return (noiseBufs[key] = buf);
}
const SHOTS = { rifle: [0.16, 2600, 0.26, 95], pistol: [0.12, 3400, 0.2, 130], bot: [0.15, 1300, 0.3, 80], smg: [0.1, 3200, 0.19, 120], sniper: [0.34, 1500, 0.42, 62] };
export function shotSfx(kind, vol = 1) {
  const c = ac();
  if (!c || settings.vol <= 0 || vol < 0.004) return;
  const [dur, freq, v, thump] = SHOTS[kind] || SHOTS.rifle;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c, dur);
  s.playbackRate.value = 0.92 + Math.random() * 0.16;
  f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = v * vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start();
  tone(thump, 0.09, 'sine', 0.22 * vol, 0, -40);
}
export function stepSfx(vol = 0.5) {
  const c = ac();
  if (!c || settings.vol <= 0) return;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c, 0.07);
  f.type = 'lowpass'; f.frequency.value = 520 + Math.random() * 220; g.gain.value = 0.16 * vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start();
}

// batida na bola: quanto mais forte, mais grave e mais alto
export function ballHitSfx(v = 0.5) {
  const c = ac();
  if (!c || settings.vol <= 0 || v < 0.02) return;
  tone(150 + (1 - v) * 90, 0.13, 'sine', 0.3 * v, 0, -70);
  noise(0.05, 0.13 * v, 1400);
}

// motor do carro do Golaço Turbo (não usa o motor da cidade, que é desligado pelo laço principal)
let gtEng = null;
export function carEngine(speed, boosting) {
  const c = ac();
  if (!c || settings.vol <= 0) return;
  if (!gtEng) {
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(master);
    o.start(); o2.start();
    gtEng = { o, o2, g, f };
  }
  const t = c.currentTime;
  const base = 58 + speed * 3.6 + (boosting ? 38 : 0);
  gtEng.o.frequency.setTargetAtTime(base, t, 0.06);
  gtEng.o2.frequency.setTargetAtTime(base * 0.5, t, 0.06);
  gtEng.f.frequency.setTargetAtTime(boosting ? 1100 : 520, t, 0.08);
  gtEng.g.gain.setTargetAtTime(0.028 + Math.min(0.03, speed * 0.0009) + (boosting ? 0.02 : 0), t, 0.08);
}
export function carEngineStop() {
  if (!gtEng) return;
  try { gtEng.o.stop(); gtEng.o2.stop(); gtEng.g.disconnect(); } catch { /* já parado */ }
  gtEng = null;
}

// torcida do Craque 26: ruído contínuo, mais alto perto do gol
let fcCrowd = null;
export function crowdLoop(level = 0.3) {
  const c = ac();
  if (!c || settings.vol <= 0) return;
  if (!fcCrowd) {
    const len = c.sampleRate * 3;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) { v = v * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = v * 6 * (0.75 + 0.25 * Math.sin(i / c.sampleRate * 4.2)); }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 780; f.Q.value = 0.5; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master);
    s.start();
    fcCrowd = { s, g };
  }
  fcCrowd.g.gain.setTargetAtTime(0.09 + level * 0.3, c.currentTime, 0.35);
}
export function crowdStop() {
  if (!fcCrowd) return;
  try { fcCrowd.s.stop(); fcCrowd.g.disconnect(); } catch { /* já parado */ }
  fcCrowd = null;
}

export function sfx(name) { try { const f = SFX[name]; if (f) f(); } catch { /* sem áudio */ } }

// motor do carro (oscilador contínuo)
let engine = null;
export function engineSound(on, speed = 0) {
  if (!on && !engine) return;
  const c = ac();
  if (!c) return;
  if (on && !engine) {
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(master);
    o.start();
    engine = { o, g };
  }
  if (!engine) return;
  if (!on) { engine.g.gain.value = 0; try { engine.o.stop(); } catch { /* já parou */ } engine = null; return; }
  engine.o.frequency.value = 45 + Math.abs(speed) * 4;
  engine.g.gain.value = 0.035 * settings.vol;
}
