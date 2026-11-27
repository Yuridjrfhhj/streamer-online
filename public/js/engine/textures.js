// Texturas procedurais (geradas em canvas, sem arquivos de imagem).
import * as THREE from 'three';

let maxAniso = 4;
export function setAniso(n) { maxAniso = n; }

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ruído de valor com repetição perfeita (período P)
function noiseFn(P, seed) {
  const r = rng(seed);
  const g = new Float32Array(P * P);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = g[y0 * P + x0], b = g[y0 * P + x1], c = g[y1 * P + x0], d = g[y1 * P + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, oct = 4) {
  let v = 0, a = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { v += a * n(x * f, y * f); norm += a; a *= 0.5; f *= 2; }
  return v / norm;
}
const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mix = (a, b, t) => a + (b - a) * t;

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function paint(size, fn) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const out = [0, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      fn(x, y, out);
      const i = (y * size + x) * 4;
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

// ---------------------------------------------------------------- superfícies
export function grass() {
  const S = 512, n = noiseFn(16, 11), m = noiseFn(64, 12);
  const a = hex('#4d7a2e'), b = hex('#78a53f');
  const c = paint(S, (x, y, o) => {
    const v = fbm(n, x / S * 16, y / S * 16, 4);
    const w = m(x / S * 64, y / S * 64) * 0.18;
    for (let k = 0; k < 3; k++) o[k] = mix(a[k], b[k], v) * (0.92 + w);
  });
  const ctx = c.getContext('2d');
  const r = rng(5);
  for (let i = 0; i < 9000; i++) {
    const x = r() * S, y = r() * S, l = 3 + r() * 6;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(40,70,20,0.35)' : 'rgba(150,190,80,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 3, y - l); ctx.stroke();
  }
  return c;
}

export function asphalt() {
  const S = 512, n = noiseFn(32, 21), r = rng(22);
  return paint(S, (x, y, o) => {
    const v = fbm(n, x / S * 32, y / S * 32, 3);
    let g = 52 + v * 22;
    if (r() < 0.035) g += 30 * r();
    o[0] = g; o[1] = g + 1; o[2] = g + 4;
  });
}

export function sidewalk() {
  const S = 512, n = noiseFn(32, 31), cell = 128;
  const jit = [];
  const r = rng(32);
  for (let i = 0; i < 16; i++) jit.push(0.94 + r() * 0.1);
  return paint(S, (x, y, o) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const lx = x % cell, ly = y % cell;
    const joint = lx < 3 || ly < 3;
    const v = fbm(n, x / S * 32, y / S * 32, 3);
    let g = (178 + v * 26) * jit[(cy * 4 + cx) % 16];
    if (joint) g *= 0.62;
    o[0] = g; o[1] = g * 0.98; o[2] = g * 0.94;
  });
}

export function concrete(tint = '#a9a59d') {
  const S = 256, n = noiseFn(16, 41), t = hex(tint);
  return paint(S, (x, y, o) => {
    const v = 0.86 + fbm(n, x / S * 16, y / S * 16, 4) * 0.24;
    for (let k = 0; k < 3; k++) o[k] = t[k] * v;
  });
}

export function brick(color = '#a4533a') {
  const S = 512, bw = 128, bh = 64, n = noiseFn(32, 51), base = hex(color), r = rng(52);
  const jit = Array.from({ length: 64 }, () => 0.82 + r() * 0.3);
  return paint(S, (x, y, o) => {
    const row = Math.floor(y / bh);
    const off = row % 2 ? bw / 2 : 0;
    const col = Math.floor((x + off) / bw);
    const lx = (x + off) % bw, ly = y % bh;
    const mortar = lx < 5 || ly < 5;
    const v = fbm(n, x / S * 32, y / S * 32, 3);
    if (mortar) { const g = 196 + v * 30; o[0] = g; o[1] = g * 0.97; o[2] = g * 0.92; return; }
    const j = jit[(row * 8 + col) % 64] * (0.88 + v * 0.24);
    for (let k = 0; k < 3; k++) o[k] = base[k] * j;
  });
}

export function plaster() {
  const S = 256, n = noiseFn(16, 61), m = noiseFn(64, 62);
  return paint(S, (x, y, o) => {
    const v = 236 + fbm(n, x / S * 16, y / S * 16, 4) * 14 + m(x / S * 64, y / S * 64) * 6;
    o[0] = o[1] = o[2] = Math.min(255, v);
  });
}

export function woodFloor(light = true) {
  const S = 512, n = noiseFn(32, 71), r = rng(72);
  const a = hex(light ? '#c9a072' : '#6e4a31'), b = hex(light ? '#a77a4e' : '#4f3322');
  const plankW = S / 10, segL = 256;
  const offs = Array.from({ length: 10 }, () => r() * S);
  const tints = Array.from({ length: 32 }, () => 0.88 + r() * 0.2);
  return paint(S, (x, y, o) => {
    const p = Math.min(9, Math.floor(x / plankW));
    const yy = (y + offs[p]) % S;
    const seg = Math.floor(yy / segL);
    const lx = x % plankW;
    const edge = lx < 2 || yy % segL < 2;
    const grain = 0.5 + 0.5 * Math.sin((x * 0.9 + fbm(n, x / S * 8, yy / S * 32, 3) * 40) * 0.6);
    const t = tints[(p * 4 + seg) % 32];
    for (let k = 0; k < 3; k++) o[k] = mix(a[k], b[k], grain * 0.55) * t * (edge ? 0.55 : 1);
  });
}

export function tiles(c1 = '#e7edf0', grout = '#9aa3a8', count = 6, gw = 3) {
  const S = 512, cell = S / count, n = noiseFn(16, 81), a = hex(c1), gcol = hex(grout), r = rng(82);
  const jit = Array.from({ length: count * count }, () => 0.95 + r() * 0.08);
  return paint(S, (x, y, o) => {
    const lx = x % cell, ly = y % cell;
    if (lx < gw || ly < gw) { for (let k = 0; k < 3; k++) o[k] = gcol[k]; return; }
    const j = jit[Math.floor(y / cell) * count + Math.floor(x / cell)] * (0.96 + fbm(n, x / S * 16, y / S * 16, 3) * 0.06);
    for (let k = 0; k < 3; k++) o[k] = Math.min(255, a[k] * j);
  });
}

export function carpet() {
  const S = 256, n = noiseFn(64, 91), r = rng(92);
  return paint(S, (x, y, o) => {
    const v = 200 + n(x / S * 64, y / S * 64) * 40 + (r() - 0.5) * 30;
    o[0] = o[1] = o[2] = v;
  });
}

export function fabric() {
  const S = 256, n = noiseFn(32, 101), r = rng(102);
  return paint(S, (x, y, o) => {
    const w = ((x >> 1) % 2) ^ ((y >> 1) % 2) ? 12 : -12;
    const v = 210 + w + fbm(n, x / S * 32, y / S * 32, 2) * 30 + (r() - 0.5) * 10;
    o[0] = o[1] = o[2] = Math.max(0, Math.min(255, v));
  });
}

export function woodGrain() {
  const S = 512, n = noiseFn(32, 111);
  return paint(S, (x, y, o) => {
    const g = 0.5 + 0.5 * Math.sin((y * 0.35 + fbm(n, x / S * 4, y / S * 16, 4) * 60) * 0.7);
    const v = 205 + g * 40;
    o[0] = v; o[1] = v * 0.93; o[2] = v * 0.85;
  });
}

export function marble() {
  const S = 512, n = noiseFn(16, 121);
  return paint(S, (x, y, o) => {
    const t = fbm(n, x / S * 8, y / S * 8, 5);
    const vein = Math.pow(Math.abs(Math.sin((x / S * 6 + t * 7) * Math.PI)), 0.25);
    const v = 200 + vein * 50;
    o[0] = v; o[1] = v; o[2] = v + 4;
  });
}

// espelho: não reflete de verdade, mas tem o degradê e os brilhos de um espelho
export function mirror() {
  const S = 256;
  return paint(S, (x, y, o) => {
    const band = Math.max(0, 34 - Math.abs(x + y - S * 0.8) * 0.5) + Math.max(0, 18 - Math.abs(x + y - S * 1.25) * 0.45);
    const v = Math.min(255, 150 + (1 - y / S) * 62 + band);
    o[0] = v * 0.95; o[1] = v * 0.98; o[2] = Math.min(255, v * 1.03);
  });
}

export function brushed() {
  const S = 256, r = rng(131);
  const rows = Array.from({ length: S }, () => r());
  return paint(S, (x, y, o) => {
    const v = 175 + rows[y] * 40 + Math.sin(x * 0.05 + rows[y] * 9) * 6;
    o[0] = o[1] = o[2] = v;
  });
}

export function gravel() {
  const S = 256, r = rng(141), n = noiseFn(32, 142);
  return paint(S, (x, y, o) => {
    const v = 92 + fbm(n, x / S * 32, y / S * 32, 3) * 40 + (r() - 0.5) * 40;
    o[0] = v; o[1] = v; o[2] = v * 1.03;
  });
}

export function water() {
  const S = 256, n = noiseFn(8, 151);
  return paint(S, (x, y, o) => {
    const t = fbm(n, x / S * 8, y / S * 8, 4);
    const c = Math.pow(1 - Math.abs(Math.sin(t * 14)), 6);
    o[0] = 40 + c * 170; o[1] = 150 + c * 100; o[2] = 200 + c * 55;
  });
}

export function cardboard() {
  const S = 256, n = noiseFn(64, 161), r = rng(162);
  const c = paint(S, (x, y, o) => {
    const v = 0.9 + n(x / S * 64, y / S * 4) * 0.12 + (r() - 0.5) * 0.04;
    o[0] = 190 * v; o[1] = 142 * v; o[2] = 90 * v;
  });
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(225,205,160,0.85)';
  ctx.fillRect(S * 0.42, 0, S * 0.16, S);
  return c;
}

export function deck() {
  const S = 512, n = noiseFn(32, 171), r = rng(172), plank = 64;
  const tint = Array.from({ length: 8 }, () => 0.85 + r() * 0.25);
  return paint(S, (x, y, o) => {
    const p = Math.floor(y / plank), ly = y % plank;
    const grain = 0.5 + 0.5 * Math.sin((y * 0.8 + fbm(n, x / S * 16, y / S * 4, 3) * 50) * 0.5);
    const v = (ly < 4 ? 0.4 : 1) * tint[p];
    o[0] = (150 + grain * 30) * v; o[1] = (110 + grain * 22) * v; o[2] = (76 + grain * 14) * v;
  });
}

export function pavers() {
  const S = 512, cell = 64, n = noiseFn(32, 181), r = rng(182);
  const cols = Array.from({ length: 64 }, () => [0.8 + r() * 0.25, r()]);
  return paint(S, (x, y, o) => {
    const row = Math.floor(y / cell), off = row % 2 ? cell / 2 : 0;
    const col = Math.floor((x + off) / cell) % 8;
    const lx = (x + off) % cell, ly = y % cell;
    const joint = lx < 3 || ly < 3;
    const [j, hue] = cols[(row * 8 + col) % 64];
    const v = (0.9 + fbm(n, x / S * 32, y / S * 32, 3) * 0.2) * j;
    if (joint) { o[0] = 70; o[1] = 68; o[2] = 64; return; }
    o[0] = (168 + hue * 30) * v; o[1] = (150 + hue * 14) * v; o[2] = 130 * v;
  });
}

export function hedge() {
  const S = 256, c = canvas(S), ctx = c.getContext('2d'), r = rng(191);
  ctx.fillStyle = '#2f5a24'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1600; i++) {
    const x = r() * S, y = r() * S, s = 3 + r() * 6;
    ctx.fillStyle = `hsl(${95 + r() * 30},${40 + r() * 25}%,${18 + r() * 22}%)`;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, s, s * 0.6, r() * 3, 0, Math.PI * 2); ctx.fill(); }
  }
  return c;
}

export function sand() {
  const S = 256, n = noiseFn(32, 201), r = rng(202);
  return paint(S, (x, y, o) => {
    const v = 0.88 + fbm(n, x / S * 32, y / S * 32, 3) * 0.18 + (r() - 0.5) * 0.06;
    o[0] = 214 * v; o[1] = 190 * v; o[2] = 140 * v;
  });
}

// ---------------------------------------------------------------- arte e detalhes
const POSTERS = [
  ['LEVEL UP', '#ff2d55', '#2b0a3d'], ['GG WP', '#00d9ff', '#06243a'], ['PIXEL', '#ffd166', '#3a1c05'],
  ['NEON CITY', '#ff4fd8', '#170a33'], ['GAME ON', '#3ddc84', '#0a2a1a'], ['RETRÔ 85', '#ff9f1c', '#2a0d0d'],
];
export function poster(v = 0) {
  const [title, c1, c2] = POSTERS[v % POSTERS.length];
  const c = canvas(256, 360), x = c.getContext('2d'), r = rng(300 + v);
  const g = x.createLinearGradient(0, 0, 0, 360);
  g.addColorStop(0, c2); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 256, 360);
  x.globalAlpha = 0.9;
  for (let i = 0; i < 6; i++) {
    x.fillStyle = i % 2 ? c1 : '#ffffff';
    x.globalAlpha = 0.12 + r() * 0.3;
    x.beginPath();
    if (v % 2) x.arc(128 + (r() - 0.5) * 120, 150 + (r() - 0.5) * 120, 20 + r() * 70, 0, Math.PI * 2);
    else { x.moveTo(r() * 256, r() * 300); x.lineTo(r() * 256, r() * 300); x.lineTo(r() * 256, r() * 300); }
    x.fill();
  }
  x.globalAlpha = 1;
  x.strokeStyle = c1; x.lineWidth = 6;
  x.beginPath(); x.arc(128, 150, 70, 0, Math.PI * 2); x.stroke();
  x.fillStyle = c1;
  x.beginPath(); x.moveTo(108, 115); x.lineTo(108, 185); x.lineTo(165, 150); x.fill();
  x.font = '900 40px Segoe UI, Arial'; x.textAlign = 'center';
  x.shadowColor = c1; x.shadowBlur = 18;
  x.fillStyle = '#fff'; x.fillText(title, 128, 290);
  x.shadowBlur = 0; x.font = '600 14px Segoe UI, Arial'; x.fillStyle = c1;
  x.fillText('EDIÇÃO DE COLECIONADOR', 128, 318);
  return c;
}

export function painting(v = 0) {
  const c = canvas(256, 190), x = c.getContext('2d'), r = rng(400 + v);
  const pal = [['#f4a261', '#e76f51', '#2a9d8f', '#264653', '#e9c46a'], ['#ffcdb2', '#ffb4a2', '#e5989b', '#b5838d', '#6d6875'],
    ['#003049', '#d62828', '#f77f00', '#fcbf49', '#eae2b7'], ['#cad2c5', '#84a98c', '#52796f', '#354f52', '#2f3e46']][v % 4];
  x.fillStyle = pal[4]; x.fillRect(0, 0, 256, 190);
  if (v % 4 === 3) {
    for (let i = 0; i < 4; i++) { x.fillStyle = pal[i]; x.beginPath(); x.moveTo(0, 190); for (let k = 0; k <= 256; k += 16) x.lineTo(k, 120 - i * 22 + Math.sin(k * 0.03 + i) * 18); x.lineTo(256, 190); x.fill(); }
  } else {
    for (let i = 0; i < 9; i++) {
      x.fillStyle = pal[i % 4]; x.globalAlpha = 0.85;
      if (i % 2) { x.beginPath(); x.arc(r() * 256, r() * 190, 15 + r() * 55, 0, Math.PI * 2); x.fill(); }
      else x.fillRect(r() * 200, r() * 150, 30 + r() * 90, 20 + r() * 70);
    }
  }
  return c;
}

export function plaque(kind) {
  const conf = { plaque_silver: ['#e8edf2', '#9aa4ae', '10 MIL'], plaque_gold: ['#ffe58a', '#c8961e', '100 MIL'], plaque_diamond: ['#e6fbff', '#7fd6f0', '1 MILHÃO'] }[kind] || ['#ccc', '#888', ''];
  const c = canvas(256, 330), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 330);
  g.addColorStop(0, conf[0]); g.addColorStop(0.5, conf[1]); g.addColorStop(1, conf[0]);
  x.fillStyle = '#15131c'; x.fillRect(0, 0, 256, 330);
  x.fillStyle = g; x.fillRect(28, 28, 200, 200);
  x.fillStyle = '#15131c'; x.beginPath(); x.moveTo(100, 78); x.lineTo(100, 178); x.lineTo(180, 128); x.fill();
  x.fillStyle = conf[0]; x.font = '800 26px Segoe UI, Arial'; x.textAlign = 'center';
  x.fillText(conf[2], 128, 268);
  x.font = '500 13px Segoe UI, Arial'; x.fillStyle = '#aaa'; x.fillText('SEGUIDORES • STREAMHUB', 128, 296);
  return c;
}

// estilo: 'rgb' (teclas iluminadas), 'white' (teclas brancas) ou comum
export function keyboardTop(style) {
  const rgb = style === true || style === 'rgb', white = style === 'white';
  const c = canvas(256, 88), x = c.getContext('2d');
  x.fillStyle = white ? '#d9dadf' : '#16161a'; x.fillRect(0, 0, 256, 88);
  for (let r = 0; r < 5; r++) for (let k = 0; k < 15; k++) {
    x.fillStyle = rgb ? `hsl(${(k * 24 + r * 30) % 360},80%,55%)` : white ? '#f6f6f8' : '#2b2d33';
    x.fillRect(6 + k * 16.5, 6 + r * 16, 14, 13);
    if (rgb) { x.fillStyle = '#1a1a1f'; x.fillRect(7.5 + k * 16.5, 7.5 + r * 16, 11, 10); }
    else if (white) { x.fillStyle = '#c4c6cc'; x.fillRect(6 + k * 16.5, 17 + r * 16, 14, 2); }
  }
  return c;
}

export function face(skin = '#e0ac69') {
  const c = canvas(128), x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.fillStyle = '#ffffff';
  x.beginPath(); x.ellipse(42, 58, 11, 13, 0, 0, Math.PI * 2); x.ellipse(86, 58, 11, 13, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#2b1d14';
  x.beginPath(); x.arc(44, 60, 6, 0, Math.PI * 2); x.arc(84, 60, 6, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(46, 57, 2, 0, Math.PI * 2); x.arc(86, 57, 2, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#3b2a1e'; x.lineWidth = 4; x.lineCap = 'round';
  x.beginPath(); x.moveTo(30, 40); x.lineTo(52, 38); x.moveTo(76, 38); x.lineTo(98, 40); x.stroke();
  x.strokeStyle = '#7a3b2e'; x.lineWidth = 4;
  x.beginPath(); x.arc(64, 82, 14, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
  return c;
}

export function neonText(text, color = '#ff2d55') {
  const c = canvas(512, 200), x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 512, 200);
  x.font = '900 104px Segoe UI, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = color; x.shadowBlur = 30;
  x.strokeStyle = color; x.lineWidth = 8; x.strokeText(text, 256, 104);
  x.shadowBlur = 12; x.fillStyle = '#fff'; x.fillText(text, 256, 104);
  return c;
}

export function sign(title, sub, color, opts = {}) {
  const w = opts.w || 1024, h = opts.h || 256;
  const c = canvas(w, h), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, opts.bg || '#17151f'); g.addColorStop(1, opts.bg2 || '#0d0c12');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = color; x.fillRect(0, h - 14, w, 14);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 ${Math.round(h * 0.42)}px Segoe UI, Arial`;
  x.shadowColor = color; x.shadowBlur = 24;
  x.fillStyle = '#ffffff';
  x.fillText(title, w / 2, sub ? h * 0.42 : h * 0.5, w * 0.94);
  if (sub) {
    x.shadowBlur = 0; x.fillStyle = color;
    x.font = `700 ${Math.round(h * 0.15)}px Segoe UI, Arial`;
    x.fillText(sub, w / 2, h * 0.78, w * 0.94);
  }
  return c;
}

export function label(text, opts = {}) {
  const font = opts.font || '700 34px Segoe UI, Arial';
  const m = canvas(8).getContext('2d');
  m.font = font;
  const tw = Math.ceil(m.measureText(text).width);
  const pad = opts.pad ?? 18, h = opts.h || 52;
  const c = canvas(tw + pad * 2 + (opts.dot ? 30 : 0), h);
  const x = c.getContext('2d');
  x.fillStyle = opts.bg || 'rgba(12,10,22,0.72)';
  const r = h / 2;
  x.beginPath(); x.roundRect(0, 0, c.width, h, r); x.fill();
  let tx = pad;
  if (opts.dot) { x.fillStyle = opts.dot; x.beginPath(); x.arc(pad + 8, h / 2, 9, 0, Math.PI * 2); x.fill(); tx += 30; }
  x.font = font; x.textBaseline = 'middle';
  x.fillStyle = opts.color || '#fff';
  x.fillText(text, tx, h / 2 + 1);
  return c;
}
