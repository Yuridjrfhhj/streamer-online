// Ferro-Velho: o mapa. Colisão (caixas alinhadas aos eixos), navegação dos bots e cenário 3D.
// O layout é fixo: quem assiste à live vê exatamente o mesmo mapa de quem está jogando.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const HALF = 32;          // o mapa vai de -32 a +32 nos eixos X e Z
export const STEP = 0.55;        // o que o jogador sobe andando
const NAV_STEP = 0.82;           // o que os bots aceitam subir entre uma célula e outra (pneus têm 0,84)

// ---------------------------------------------------------------- layout e colisão
export function buildLayout() {
  const B = [];
  const add = (kind, x, z, w, d, h, y = 0, color = null, extra = {}) => {
    const b = { kind, x, z, w, d, h, y, color, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h, ...extra };
    B.push(b);
    return b;
  };
  // muros
  for (const [x, z, w, d] of [[0, -HALF - 0.5, 66, 1], [0, HALF + 0.5, 66, 1], [-HALF - 0.5, 0, 1, 66], [HALF + 0.5, 0, 1, 66]]) add('wall', x, z, w, d, 7);

  const COL = ['#b5482a', '#2d6a8e', '#3f7d4e', '#c98a24', '#7a3b6e', '#8a8f96'];
  const cont = (x, z, hor, c, stack = 0) => {
    const w = hor ? 6.1 : 2.44, d = hor ? 2.44 : 6.1;
    add('cont', x, z, w, d, 2.6, 0, COL[c], { hor });
    if (stack) add('cont', x, z, w, d, 2.6, 2.6, COL[(c + stack) % COL.length], { hor });
  };
  // quadrante noroeste
  cont(-23, -21, true, 0); cont(-23, -18.4, true, 1, 1); cont(-12.5, -26, false, 3); cont(-9.9, -26, false, 2, 2);
  // quadrante nordeste
  cont(20, -24, false, 1); cont(22.6, -24, false, 4, 1); cont(12, -15, true, 0); cont(26, -11, false, 5);
  // quadrante sudoeste
  cont(-21, 20, false, 2); cont(-18.4, 20, false, 3, 1); cont(-12, 26.5, true, 5); cont(-26, 9, true, 4, 1);
  // quadrante sudeste
  cont(23, 17, true, 3); cont(23, 19.6, true, 1, 2); cont(11, 25.5, false, 0); cont(13.6, 12.5, false, 2);

  // torre central: bloco de 3 m com duas escadas (dá visão, mas expõe quem sobe)
  add('tower', 0, 0, 6, 6, 3);
  for (let i = 0; i < 7; i++) {
    const h = 2.6 - i * 0.4;
    add('step', 0, 3.3 + i * 0.6, 2.4, 0.6, h);
    add('step', 0, -3.3 - i * 0.6, 2.4, 0.6, h);
  }
  // escada para o teto de um contêiner (ponto alto de atirador)
  for (let i = 0; i < 6; i++) add('step', -22.52 - i * 0.6, 20, 0.6, 2.4, 2.2 - i * 0.4);

  // carcaças de carro
  const CARS = [[-9, -9, 0, '#7d2f26'], [9, 8.5, 1, '#264d78'], [-15, 4, 1, '#54622f'], [15, -4, 0, '#7a6a2c'], [3, -18, 1, '#5a3a68'], [-3, 18, 0, '#7c5427'], [-26, -6, 0, '#3c5a5e'], [27, 3, 1, '#7d2f26']];
  for (const [x, z, rotated, color] of CARS) add('car', x, z, rotated ? 1.9 : 4.2, rotated ? 4.2 : 1.9, 1.32, 0, color, { rotated });

  // cubos de sucata prensada (a marca do lugar)
  const CUBE = ['#8c5a3a', '#4e6d7a', '#7a7040', '#6e4a56', '#566b4c', '#7f7f7f'];
  const cube = (x, z, y, c) => add('cube', x, z, 1.5, 1.5, 1.3, y, CUBE[c % CUBE.length]);
  for (const [x, z, n, c] of [[-6, -22, 3, 0], [-4.5, -22, 2, 1], [-5.25, -20.5, 1, 2], [18, 3.5, 2, 3], [19.5, 3.5, 3, 4], [18.75, 5, 1, 5], [-19, -5, 2, 2], [-20.5, -5, 1, 0], [6, 20, 3, 1], [7.5, 20, 1, 3], [24, -24, 2, 4], [-27, 26, 3, 5], [-25.5, 26, 2, 0], [27, 26.5, 2, 1]]) {
    for (let i = 0; i < n; i++) cube(x, z, i * 1.3, c + i);
  }
  // caixotes, tambores e pilhas de pneus
  for (const [x, z, n] of [[-3, -7, 1], [-1.9, -7, 2], [7, -8, 1], [4, 7.5, 1], [5.1, 7.5, 2], [-7, 8, 1], [-17, -12, 2], [-15.9, -12, 1], [17, -18, 1], [18.1, -18, 2], [-10, 14, 1], [10, -21, 1], [21, 9, 2], [-28, -14, 1], [28.5, -18, 2], [-5, 27, 1]]) {
    for (let i = 0; i < n; i++) add('crate', x, z, 1.1, 1.1, 1.1, i * 1.1);
  }
  for (const [x, z] of [[-13, -4, 0], [11, 3], [-4, -13], [5, 13], [16, -11], [-16, 13], [24, -5], [-24, 2], [2, 25], [-8, -28]]) add('barrel', x, z, 0.66, 0.66, 0.98);
  for (const [x, z] of [[-11, 1], [12, -9], [-7, -16], [8, 16], [-22, 13], [20, -15], [29, 12], [-29, 16]]) add('tires', x, z, 1, 1, 0.84);
  // barreiras de concreto
  for (const [x, z, w, d] of [[0, -11, 8, 0.6], [0, 11, 8, 0.6], [-27, -1, 0.6, 7], [28.5, 8, 0.6, 7], [-12, 9.5, 0.6, 5], [12.5, -9.5, 0.6, 5]]) add('barrier', x, z, w, d, 1.05);

  const SPAWNS = [[-29, -29], [29, -29], [-29, 29], [29, 29], [0, -29], [0, 29], [-29, 3], [29, -2], [-17, -15], [17, 15], [-5, 23], [6, -24], [-15, 21], [16, -6]];
  // kit médico (m) e munição (a) espalhados pelo mapa
  const PICKUPS = [[0, 0, 'm', 3], [-20, -12, 'a'], [20, 10, 'a'], [-12, 19, 'm'], [13, -20, 'm'], [-29, -22, 'a'], [28, 25, 'a']];
  return { boxes: B, spawns: SPAWNS, pickups: PICKUPS };
}

// raio contra o mundo (caixas + chão). Devolve { t, nx, ny, nz } ou null
export function rayWorld(B, ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT, nx = 0, ny = 0, nz = 0, hit = false;
  if (dy < -1e-5) { const t = -oy / dy; if (t > 0 && t < best) { best = t; nx = 0; ny = 1; nz = 0; hit = true; } }
  const ix = dx !== 0 ? 1 / dx : 1e9, iy = dy !== 0 ? 1 / dy : 1e9, iz = dz !== 0 ? 1 / dz : 1e9;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    const t1x = (b.x0 - ox) * ix, t2x = (b.x1 - ox) * ix;
    const t1y = (b.y0 - oy) * iy, t2y = (b.y1 - oy) * iy;
    const t1z = (b.z0 - oz) * iz, t2z = (b.z1 - oz) * iz;
    const minx = t1x < t2x ? t1x : t2x, maxx = t1x < t2x ? t2x : t1x;
    const miny = t1y < t2y ? t1y : t2y, maxy = t1y < t2y ? t2y : t1y;
    const minz = t1z < t2z ? t1z : t2z, maxz = t1z < t2z ? t2z : t1z;
    const tn = Math.max(minx, miny, minz), tf = Math.min(maxx, maxy, maxz);
    if (tn > tf || tf < 0 || tn < 0.001 || tn >= best) continue;
    best = tn; hit = true;
    if (tn === minx) { nx = dx > 0 ? -1 : 1; ny = 0; nz = 0; }
    else if (tn === miny) { nx = 0; ny = dy > 0 ? -1 : 1; nz = 0; }
    else { nx = 0; ny = 0; nz = dz > 0 ? -1 : 1; }
  }
  return hit ? { t: best, nx, ny, nz } : null;
}

// empurra um círculo (x, z) para fora das caixas que atravessam a altura do corpo
export function pushOut(B, p, r, feet, head) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (b.y1 <= feet + STEP || b.y0 >= head) continue;
      const cx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x;
      const cz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z;
      let dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + dx / d * r;
        p.z = cz + dz / d * r;
      } else {
        // centro dentro da caixa: sai pelo lado mais próximo
        const l = p.x - b.x0, R = b.x1 - p.x, n = p.z - b.z0, s = b.z1 - p.z;
        const m = Math.min(l, R, n, s);
        if (m === l) p.x = b.x0 - r; else if (m === R) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
}

// altura do chão embaixo do círculo, só contando o que dá para alcançar a partir de "feet"
export function groundAt(B, x, z, r, feet) {
  let g = 0;
  const lim = feet + STEP;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (b.y1 > lim || b.y1 <= g) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.y1;
  }
  return g;
}

// ---------------------------------------------------------------- navegação dos bots
export function makeNav(B) {
  const N = HALF * 2;
  const H = new Float32Array(N * N);
  const idx = (cx, cz) => cz * N + cx;
  for (let cz = 0; cz < N; cz++) {
    for (let cx = 0; cx < N; cx++) {
      const x0 = cx - HALF + 0.05, x1 = x0 + 0.9, z0 = cz - HALF + 0.05, z1 = z0 + 0.9;
      let h = 0;
      for (const b of B) if (x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1 && b.y1 > h) h = b.y1;
      H[idx(cx, cz)] = h;
    }
  }
  const toCell = v => Math.max(0, Math.min(N - 1, Math.floor(v + HALF)));
  const can = (a, b) => Math.abs(H[a] - H[b]) <= NAV_STEP;
  const G = new Float32Array(N * N), F = new Float32Array(N * N), From = new Int32Array(N * N), Stamp = new Int32Array(N * N);
  let stamp = 0;
  const heap = [];
  const push = i => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (F[heap[p]] <= F[heap[c]]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && F[heap[l]] < F[heap[m]]) m = l;
        if (r < heap.length && F[heap[r]] < F[heap[m]]) m = r;
        if (m === c) break;
        const t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m;
      }
    }
    return top;
  };
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];

  function findPath(sx, sz, tx, tz) {
    const s = idx(toCell(sx), toCell(sz));
    let t = idx(toCell(tx), toCell(tz));
    stamp++;
    heap.length = 0;
    const tcx = t % N, tcz = (t / N) | 0;
    const hf = (cx, cz) => { const dx = Math.abs(cx - tcx), dz = Math.abs(cz - tcz); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
    G[s] = 0; F[s] = hf(s % N, (s / N) | 0); Stamp[s] = stamp; From[s] = -1;
    push(s);
    let it = 0, found = -1;
    while (heap.length && it++ < 2400) {
      const c = pop();
      if (c === t) { found = c; break; }
      const cx = c % N, cz = (c / N) | 0;
      for (const [dx, dz, w] of DIRS) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const n = idx(nx, nz);
        if (!can(c, n)) continue;
        if (dx && dz && (!can(c, idx(nx, cz)) || !can(c, idx(cx, nz)))) continue;
        const g = G[c] + w;
        if (Stamp[n] === stamp && g >= G[n]) continue;
        Stamp[n] = stamp; G[n] = g; F[n] = g + hf(nx, nz); From[n] = c;
        push(n);
      }
    }
    if (found < 0) return null;
    const path = [];
    for (let c = found; c !== -1 && path.length < 200; c = From[c]) path.push([(c % N) - HALF + 0.5, ((c / N) | 0) - HALF + 0.5]);
    path.reverse();
    return path;
  }
  const heightAt = (x, z) => H[idx(toCell(x), toCell(z))];
  // célula livre no nível do chão, para os bots passearem
  const randomFree = () => {
    for (let k = 0; k < 50; k++) {
      const x = -30 + Math.random() * 60, z = -30 + Math.random() * 60;
      if (heightAt(x, z) < 0.05) return [x, z];
    }
    return [0, 12];
  };
  return { findPath, heightAt, randomFree };
}

// ---------------------------------------------------------------- texturas feitas no canvas
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function speckle(x, w, h, n, colors, rnd, smin = 1, smax = 3) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colors[(rnd() * colors.length) | 0];
    const s = smin + rnd() * (smax - smin);
    x.fillRect(rnd() * w, rnd() * h, s, s);
  }
}
const groundTex = () => tex(1024, 1024, (x, w, h) => {
  const r = seeded(11);
  x.fillStyle = '#6d6052'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 26000, ['#5a4f43', '#7a6c5c', '#655a4c', '#83745f', '#4f463b'], r, 1, 4);
  for (let i = 0; i < 26; i++) { // manchas de óleo e terra
    const g = x.createRadialGradient(0, 0, 4, 0, 0, 40 + r() * 110);
    const px = r() * w, py = r() * h;
    g.addColorStop(0, i % 3 ? 'rgba(40,34,28,0.5)' : 'rgba(20,18,18,0.65)');
    g.addColorStop(1, 'rgba(40,34,28,0)');
    x.save(); x.translate(px, py); x.fillStyle = g; x.fillRect(-160, -160, 320, 320); x.restore();
  }
  x.strokeStyle = 'rgba(30,26,22,0.32)'; x.lineWidth = 7;
  for (let i = 0; i < 7; i++) { // marcas de pneu
    x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 260; py += (r() - 0.5) * 260; x.lineTo(px, py); }
    x.stroke();
  }
});
const containerTex = color => tex(512, 256, (x, w, h) => {
  const r = seeded(color.charCodeAt(1) * 97 + color.charCodeAt(3));
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 16) { // ondulado da chapa
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(i, 0, 5, h);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(i + 7, 0, 3, h);
  }
  x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, 0, w, 12); x.fillRect(0, h - 14, w, 14); x.fillRect(0, 0, 12, h); x.fillRect(w - 12, 0, 12, h);
  for (let i = 0; i < 46; i++) { // ferrugem escorrendo
    const px = r() * w, py = r() * h * 0.7, ln = 18 + r() * 90;
    const g = x.createLinearGradient(0, py, 0, py + ln);
    g.addColorStop(0, 'rgba(120,62,24,0.75)'); g.addColorStop(1, 'rgba(120,62,24,0)');
    x.fillStyle = g; x.fillRect(px, py, 2 + r() * 7, ln);
  }
  x.font = '900 34px Arial'; x.fillStyle = 'rgba(255,255,255,0.72)'; x.fillText('FV-LOG', 44, 62);
  x.font = '700 15px Arial'; x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillText(`CTN ${(r() * 900000 + 100000) | 0}`, 44, 84);
});
const corrugated = () => tex(512, 256, (x, w, h) => {
  const r = seeded(5);
  x.fillStyle = '#7b7f83'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 22) {
    const g = x.createLinearGradient(i, 0, i + 22, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
    x.fillStyle = g; x.fillRect(i, 0, 22, h);
  }
  for (let i = 0; i < 90; i++) {
    const px = r() * w, py = r() * h, ln = 30 + r() * 120;
    const g = x.createLinearGradient(0, py, 0, py + ln);
    g.addColorStop(0, 'rgba(110,62,28,0.7)'); g.addColorStop(1, 'rgba(110,62,28,0)');
    x.fillStyle = g; x.fillRect(px, py, 3 + r() * 16, ln);
  }
}, null);
const concrete = () => tex(256, 256, (x, w, h) => {
  const r = seeded(17);
  x.fillStyle = '#9b9a93'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 5000, ['#8a8982', '#a9a8a1', '#7f7e77', '#b3b2aa'], r, 1, 3);
  x.fillStyle = '#d6b23a'; for (let i = 0; i < 4; i++) { x.save(); x.translate(i * 64 + 16, 210); x.rotate(0.6); x.fillRect(-10, -24, 18, 48); x.restore(); }
});
const crateTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(23);
  x.fillStyle = '#9b7443'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 42) {
    x.fillStyle = i % 84 ? '#a17a48' : '#8e6a3c'; x.fillRect(0, i, w, 40);
    x.fillStyle = 'rgba(40,24,10,0.6)'; x.fillRect(0, i + 40, w, 2);
  }
  speckle(x, w, h, 1500, ['rgba(60,38,14,0.25)', 'rgba(190,150,100,0.2)'], r, 1, 7);
  x.strokeStyle = '#5e4322'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16);
  x.beginPath(); x.moveTo(12, 12); x.lineTo(w - 12, h - 12); x.stroke();
});
const scrapTex = color => tex(256, 256, (x, w, h) => {
  const r = seeded(color.charCodeAt(2) * 131 + 7);
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { // chapas amassadas
    x.fillStyle = ['rgba(0,0,0,0.3)', 'rgba(255,255,255,0.1)', 'rgba(120,60,20,0.45)', 'rgba(40,40,44,0.5)'][(r() * 4) | 0];
    x.beginPath();
    const px = r() * w, py = r() * h;
    x.moveTo(px, py);
    for (let k = 0; k < 4; k++) x.lineTo(px + (r() - 0.5) * 70, py + (r() - 0.5) * 50);
    x.fill();
  }
});
const rustyMetal = () => tex(256, 256, (x, w, h) => {
  const r = seeded(31);
  x.fillStyle = '#5b4a3c'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 4000, ['#6e5442', '#463a30', '#7c5a3e', '#3a322c'], r, 1, 5);
});
const skyTex = () => tex(16, 512, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#26395f'); g.addColorStop(0.32, '#7b6a8e'); g.addColorStop(0.46, '#e79a68'); g.addColorStop(0.505, '#ffd2a0');
  g.addColorStop(0.53, '#7d6a5a'); g.addColorStop(1, '#3d342c');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
export const glowTex = (inner = 'rgba(255,240,200,1)', outer = 'rgba(255,170,60,0)') => tex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, inner); g.addColorStop(0.35, 'rgba(255,190,90,0.75)'); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const blobTex = () => tex(64, 64, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});

// ---------------------------------------------------------------- cena 3D
function boxGeo(w, h, d, x, y, z, uv = 0, rotY = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uv) {
    const a = g.attributes.uv;
    const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; a.setXY(i, a.getX(i) * size[f][0] / uv, a.getY(i) * size[f][1] / uv); }
  }
  if (rotY) g.rotateY(rotY);
  g.translate(x, y, z);
  return g;
}
function cylGeo(r0, r1, h, x, y, z, seg = 12, rotZ = 0, rotX = 0) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  if (rotZ) g.rotateZ(rotZ);
  if (rotX) g.rotateX(rotX);
  g.translate(x, y, z);
  return g;
}

export function buildScene(layout, q) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d49a72', 30, q.far);
  const hemi = new THREE.HemisphereLight('#ffd9b4', '#4a3d30', 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffc78e', 2.6);
  sun.position.set(-34, 26, -22);
  scene.add(sun);
  scene.add(sun.target);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    const c = sun.shadow.camera;
    c.left = -46; c.right = 46; c.top = 46; c.bottom = -46; c.near = 1; c.far = 110;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
  }

  // céu e horizonte
  const skyM = new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 24, 16), skyM);
  scene.add(sky);
  const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,250,225,1)', 'rgba(255,190,110,0)'), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
  sunS.position.set(-190, 58, -125);
  sunS.scale.set(120, 120, 1);
  scene.add(sunS);

  const groups = new Map();
  const put = (matKey, geo) => { if (!groups.has(matKey)) groups.set(matKey, []); groups.get(matKey).push(geo); };
  const lam = o => new THREE.MeshLambertMaterial(o);
  const mats = {
    ground: lam({ map: groundTex() }),
    wall: lam({ map: corrugated() }),
    concrete: lam({ map: concrete() }),
    crate: lam({ map: crateTex() }),
    rust: lam({ map: rustyMetal() }),
    dark: lam({ color: '#1d1f22' }),
    glass: lam({ color: '#20262c' }),
    tire: lam({ color: '#17181a' }),
    barrelA: lam({ color: '#2d5f86' }),
    barrelB: lam({ color: '#a33d23' }),
    steel: lam({ color: '#6d7276' }),
    post: lam({ color: '#3c3d3e' }),
  };
  const texCache = {};
  const contMat = c => (mats['c' + c] ||= lam({ map: (texCache['c' + c] ||= containerTex(c)) }));
  const scrapMat = c => (mats['s' + c] ||= lam({ map: (texCache['s' + c] ||= scrapTex(c)) }));
  const carMat = c => (mats['k' + c] ||= lam({ color: c }));

  // chão
  const g0 = new THREE.PlaneGeometry(420, 420);
  g0.rotateX(-Math.PI / 2);
  const gt = mats.ground.map;
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  gt.repeat.set(28, 28);
  const ground = new THREE.Mesh(g0, mats.ground);
  ground.receiveShadow = true;
  scene.add(ground);

  const rs = seeded(77);
  layout.boxes.forEach(b => {
    switch (b.kind) {
      case 'wall': put('wall', boxGeo(b.w, b.h, b.d, b.x, b.h / 2, b.z, 7)); break;
      case 'cont': {
        put('C' + b.color, boxGeo(b.w, b.h, b.d, b.x, b.y + b.h / 2, b.z));
        // cantoneiras
        const hx = b.w / 2 - 0.06, hz = b.d / 2 - 0.06;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('dark', boxGeo(0.14, b.h + 0.02, 0.14, b.x + sx * hx, b.y + b.h / 2, b.z + sz * hz));
        break;
      }
      case 'tower': {
        put('concrete', boxGeo(b.w, b.h, b.d, b.x, b.h / 2, b.z, 3));
        put('steel', boxGeo(b.w + 0.3, 0.14, b.d + 0.3, b.x, b.h + 0.02, b.z));
        for (const [sx, sz] of [[-1, 0], [1, 0]]) put('post', boxGeo(0.08, 1, b.d, b.x + sx * b.w / 2, b.h + 0.6, b.z + sz));
        break;
      }
      case 'step': put('steel', boxGeo(b.w, b.h, b.d, b.x, b.y + b.h / 2, b.z)); break;
      case 'car': {
        const rot = b.rotated;
        const L = 4.2, W = 1.9;
        const ry = rot ? Math.PI / 2 : 0;
        const k = 'K' + b.color;
        put(k, boxGeo(L, 0.62, W, b.x, 0.62, b.z, 0, ry));
        const cab = new THREE.Vector3(-0.2, 1.08, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        put(k, boxGeo(2.1, 0.46, W - 0.22, b.x + cab.x, 1.09, b.z + cab.z, 0, ry));
        put('glass', boxGeo(2.16, 0.32, W - 0.32, b.x + cab.x, 1.09, b.z + cab.z, 0, ry));
        for (const [ax, az] of [[1.25, 0.88], [-1.25, 0.88], [1.25, -0.88], [-1.25, -0.88]]) {
          const v = new THREE.Vector3(ax, 0.32, az).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
          const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
          wheel.rotateX(Math.PI / 2);
          wheel.rotateY(ry);
          wheel.translate(b.x + v.x, 0.32, b.z + v.z);
          put('tire', wheel);
        }
        put('rust', boxGeo(L + 0.04, 0.16, W + 0.04, b.x, 0.34, b.z, 0, ry));
        break;
      }
      case 'cube': put('S' + b.color, boxGeo(b.w, b.h, b.d, b.x, b.y + b.h / 2, b.z)); break;
      case 'crate': put('crate', boxGeo(b.w, b.h, b.d, b.x, b.y + b.h / 2, b.z, 0, 0)); break;
      case 'barrel': {
        put(rs() < 0.5 ? 'barrelA' : 'barrelB', cylGeo(0.31, 0.31, b.h, b.x, b.h / 2, b.z, 14));
        put('dark', cylGeo(0.325, 0.325, 0.04, b.x, 0.32, b.z, 14));
        put('dark', cylGeo(0.325, 0.325, 0.04, b.x, 0.66, b.z, 14));
        break;
      }
      case 'tires': {
        for (let i = 0; i < 3; i++) {
          const t = new THREE.TorusGeometry(0.34, 0.15, 8, 14);
          t.rotateX(Math.PI / 2);
          t.translate(b.x + (i === 1 ? 0.05 : 0), 0.14 + i * 0.28, b.z + (i === 2 ? -0.04 : 0));
          put('tire', t);
        }
        break;
      }
      case 'barrier': put('concrete', boxGeo(b.w, b.h, b.d, b.x, b.h / 2, b.z, 3)); break;
    }
  });

  if (q.props) {
    // guindaste ao longe, galpão e silhueta da cidade
    const CX = 44, CZ = -44;
    for (let i = 0; i < 10; i++) {
      put('post', boxGeo(2.2, 0.3, 0.3, CX, 2 + i * 4, CZ - 1)); put('post', boxGeo(2.2, 0.3, 0.3, CX, 2 + i * 4, CZ + 1));
      put('post', boxGeo(0.3, 0.3, 2.2, CX - 1, 4 + i * 4, CZ)); put('post', boxGeo(0.3, 0.3, 2.2, CX + 1, 4 + i * 4, CZ));
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('post', boxGeo(0.34, 42, 0.34, CX + sx, 21, CZ + sz));
    put('post', boxGeo(44, 0.9, 1.2, CX - 16, 41, CZ));
    put('post', boxGeo(8, 3, 3, CX + 7, 41, CZ));
    put('dark', boxGeo(0.12, 16, 0.12, CX - 30, 33, CZ));
    put('rust', cylGeo(1.5, 1.5, 0.5, CX - 30, 24.6, CZ, 16));
    const rb = seeded(9);
    for (let i = 0; i < 46; i++) {
      const a = rb() * Math.PI * 2, d = 90 + rb() * 90;
      const w = 10 + rb() * 22, h = 10 + rb() * 44;
      put(i % 3 ? 'post' : 'dark', boxGeo(w, h, 10 + rb() * 22, Math.cos(a) * d, h / 2, Math.sin(a) * d));
    }
    // postes de luz e cabos
    for (const [x, z] of [[-31, -31], [31, -31], [-31, 31], [31, 31], [-31, 0], [31, 0]]) {
      put('post', boxGeo(0.2, 11, 0.2, x, 5.5, z));
      put('post', boxGeo(1.6, 0.14, 0.14, x + Math.sign(-x) * 0.7, 10.9, z));
      put('rust', boxGeo(0.7, 0.2, 0.42, x + Math.sign(-x) * 1.3, 10.76, z));
    }
    // mato nascendo no pátio
    const rw = seeded(55);
    for (let i = 0; i < 90; i++) {
      const x = -30 + rw() * 60, z = -30 + rw() * 60;
      if (layout.boxes.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3)) continue;
      const h = 0.25 + rw() * 0.4, ry = rw() * 3;
      put('weed', boxGeo(0.34, h, 0.02, x, h / 2, z, 0, ry));
      put('weed', boxGeo(0.34, h, 0.02, x, h / 2, z, 0, ry + 1.6));
    }
    mats.weed = lam({ color: '#5d6a31' });
  }

  for (const [key, list] of groups) {
    let mat;
    const c = key[0], arg = key.slice(1);
    if (c === 'C' && arg.startsWith('#')) mat = contMat(arg);
    else if (c === 'S' && arg.startsWith('#')) mat = scrapMat(arg);
    else if (c === 'K' && arg.startsWith('#')) mat = carMat(arg);
    else mat = mats[key];
    if (key === 'wall') {
      mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    }
    if (key === 'concrete') mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
    const merged = mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g), false);
    list.forEach(g => g.dispose());
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = q.shadows && key !== 'weed';
    m.receiveShadow = q.shadows;
    scene.add(m);
  }
  return { scene, sun, hemi, mats };
}

// ---------------------------------------------------------------- personagem
const SKINS = ['#e0ac69', '#c68642', '#8d5524', '#f1c27d', '#5c3a1e'];
const SHIRTS = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#117a65', '#884e2a', '#34495e'];
const blob = { tex: null };

export function makeCharacter(i) {
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const shirt = lam(SHIRTS[i % SHIRTS.length]);
  const pants = lam(i % 2 ? '#2c2f36' : '#3b3f2f');
  const skin = lam(SKINS[i % SKINS.length]);
  const gear = lam('#1c1d20');
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  root.add(body);
  const box = (w, h, d, m, x, y, z, parent = body) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  box(0.46, 0.62, 0.26, shirt, 0, 0.3, 0);
  box(0.48, 0.3, 0.28, gear, 0, 0.36, 0.01);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
  head.position.set(0, 0.76, 0);
  body.add(head);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.11, 10), i % 3 === 0 ? gear : shirt);
  hat.position.set(0, 0.86, 0);
  body.add(hat);
  box(0.16, 0.03, 0.14, i % 3 === 0 ? gear : shirt, 0, 0.82, 0.18);
  const limb = (x, y, w, h, m) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    body.add(g);
    box(w, h, w + 0.02, m, 0, -h / 2, 0, g);
    return g;
  };
  const legL = limb(-0.13, 0, 0.17, 0.9, pants), legR = limb(0.13, 0, 0.17, 0.9, pants);
  const armR = new THREE.Group(); armR.position.set(0.3, 0.56, 0); armR.rotation.x = -1.25; body.add(armR);
  box(0.12, 0.56, 0.12, shirt, 0, -0.28, 0, armR);
  const armL = new THREE.Group(); armL.position.set(-0.3, 0.56, 0); armL.rotation.x = -1.3; armL.rotation.z = -0.55; body.add(armL);
  box(0.12, 0.6, 0.12, shirt, 0, -0.3, 0, armL);
  const gun = new THREE.Group();
  gun.position.set(0.1, 0.36, 0.5);
  body.add(gun);
  box(0.07, 0.11, 0.75, gear, 0, 0, 0, gun);
  box(0.05, 0.14, 0.09, gear, 0, -0.1, 0.05, gun);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.01, 0.42);
  gun.add(muzzle);
  blob.tex ||= blobTex();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: blob.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);
  return { root, body, legL, legR, muzzle, shadow, parts: [shirt, pants, skin, gear], phase: i * 1.7, fall: 0, hurt: 0 };
}

// anima andar, levar tiro e cair
export function poseCharacter(c, x, y, z, yaw, speed, alive, dt) {
  c.root.position.set(x, y, z);
  c.root.rotation.y = yaw;
  c.phase += dt * (3 + speed * 2.2);
  const sw = Math.sin(c.phase) * Math.min(0.75, speed * 0.2);
  c.legL.rotation.x = sw;
  c.legR.rotation.x = -sw;
  c.body.position.y = 0.92 + Math.abs(Math.cos(c.phase)) * Math.min(0.05, speed * 0.012);
  if (alive) {
    c.fall = Math.max(0, c.fall - dt * 6);
    c.root.scale.setScalar(1);
  } else {
    c.fall = Math.min(1, c.fall + dt * 3.4);
  }
  c.body.rotation.x = -c.fall * Math.PI * 0.48;
  c.body.position.y -= c.fall * 0.66;
  if (c.hurt > 0) {
    c.hurt -= dt;
    for (const m of c.parts) m.emissive.setRGB(c.hurt > 0 ? 0.7 : 0, 0.08 * (c.hurt > 0 ? 1 : 0), 0);
  }
}
