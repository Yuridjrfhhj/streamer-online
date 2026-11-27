// As lojas da cidade: fachada, interior decorado e produtos nas prateleiras. Cada loja tem o seu tema,
// mas todas usam as mesmas peças: casca do prédio, balcão, estantes, gôndolas, placas e móveis de verdade.
import * as THREE from 'three';
import { G } from '../core.js';
import { M, RGB } from '../engine/mats.js';
import { Batch, cylG, icoG, planeG, boxG } from '../engine/geo.js';
import * as TX from '../engine/textures.js';
import { itemObject } from '../engine/models.js';
import { createAvatar } from '../engine/avatar.js';
import { createCar } from '../engine/vehicles.js';
import { addLamp } from '../engine/env.js';
import { bigScreen, drawTower, registerScreen } from '../engine/screens.js';
import { addBox, toWorld } from './colliders.js';
import { GAMES } from '/shared/games.js';

const INVIS = new THREE.MeshBasicMaterial({ visible: false });
export function proxy(parent, x0, y0, z0, x1, y1, z1, it) {
  const m = new THREE.Mesh(boxG(x1 - x0, y1 - y0, z1 - z0), INVIS);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.userData.it = it;
  parent.add(m);
  G.inter.push(m);
  return m;
}

// ---------------------------------------------------------------- texturas pintadas
function paint(w, h, draw, repeat = false) {
  const c = TX.canvas(w, h);
  draw(c.getContext('2d'), w, h);
  return TX.toTex(c, { repeat });
}
function litMat(t, i = 0.6) {
  return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: i, roughness: 0.55 });
}
function fit(x, text, maxW, weight, size, font = 'Segoe UI, Arial') {
  let s = size;
  x.font = `${weight} ${s}px ${font}`;
  const m = x.measureText(text).width;
  if (m > maxW) { s = Math.floor(s * maxW / m); x.font = `${weight} ${s}px ${font}`; }
  return s;
}

// Placa pintada: fundo, título grande e subtítulo
function plateTex(title, sub, bg, fg = '#fff', w = 512, h = 160) {
  return paint(w, h, (x, W, H) => {
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, 0, W, H * 0.08);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg;
    fit(x, title, W * 0.9, 900, Math.round(H * (sub ? 0.46 : 0.6)));
    x.fillText(title, W / 2, H * (sub ? 0.4 : 0.52));
    if (sub) { fit(x, sub, W * 0.9, 700, Math.round(H * 0.2)); x.globalAlpha = 0.9; x.fillText(sub, W / 2, H * 0.76); x.globalAlpha = 1; }
  });
}

// ---------------------------------------------------------------- embalagens dos produtos
const atlases = {};
function makeAtlas(key, tiles, cols = 4) {
  if (atlases[key]) return atlases[key];
  const rows = Math.ceil(tiles.length / cols), S = 128;
  const t = paint(cols * S, rows * S, x => {
    tiles.forEach((d, i) => {
      x.save();
      x.translate((i % cols) * S, Math.floor(i / cols) * S);
      x.beginPath(); x.rect(0, 0, S, S); x.clip();
      d(x, S);
      x.restore();
    });
  });
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 });
  const A = {
    mat, n: tiles.length,
    tile(i) {
      const k = i % tiles.length, c = k % cols, r = Math.floor(k / cols);
      return { u0: c / cols, u1: (c + 1) / cols, v1: 1 - r / rows, v0: 1 - (r + 1) / rows };
    },
  };
  atlases[key] = A;
  return A;
}
const FACE = { 'x+': 0, 'x-': 1, 'y+': 2, 'y-': 3, 'z+': 4, 'z-': 5 };
// caixa com a arte na face da frente; as outras faces pegam só a cor de fundo da embalagem
function pbox(B, A, i, x0, y0, z0, x1, y1, z1, face = 'z+') {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const uv = g.attributes.uv, t = A.tile(i), f0 = FACE[face];
  const du = t.u1 - t.u0, dv = t.v1 - t.v0;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const j = f * 4 + k;
    if (f === f0) uv.setXY(j, t.u0 + uv.getX(j) * du, t.v0 + uv.getY(j) * dv);
    else uv.setXY(j, t.u0 + 0.03 * du, t.v0 + 0.03 * dv);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  B.add(A.mat, g);
}

function techAtlas() {
  const pack = (title, sub, c, bg) => (x, S) => {
    x.fillStyle = bg; x.fillRect(0, 0, S, S);
    x.fillStyle = c; x.fillRect(0, S * 0.72, S, S * 0.28);
    x.beginPath(); x.moveTo(0, S * 0.72); x.lineTo(S, S * 0.48); x.lineTo(S, S * 0.72); x.fill();
    x.textAlign = 'center'; x.fillStyle = '#fff';
    fit(x, title, S * 0.86, 900, 30); x.fillText(title, S / 2, S * 0.3);
    x.fillStyle = '#10131a'; fit(x, sub, S * 0.86, 800, 15); x.fillText(sub, S / 2, S * 0.9);
  };
  return makeAtlas('tech', [
    pack('GPU', 'GTZ 5070', '#76b900', '#14171a'), pack('GPU', 'RZ 9070', '#d9342b', '#1b1416'), pack('CPU', 'Kore i7', '#2a7de1', '#0e1a30'), pack('CPU', 'AMX R7', '#e0632a', '#231208'),
    pack('RAM', '32 GB DDR5', '#ffd166', '#20202a'), pack('SSD', 'NVMe 2 TB', '#39d353', '#101a14'), pack('FONTE', '850 W', '#f2f2f2', '#1c1c20'), pack('COOLER', 'RGB 360', '#40c4ff', '#0d1a24'),
    pack('PLACA', 'Z790 ATX', '#b26bff', '#17102a'), pack('MOUSE', 'Gamer', '#ff4d6d', '#1a1015'), pack('TECLADO', 'Mecânico', '#7ce0c3', '#0f1c19'), pack('HEADSET', 'Som 7.1', '#ffae42', '#1d140a'),
    pack('WEBCAM', '4K', '#9fb7ff', '#10131f'), pack('WI-FI', 'Roteador', '#5ee0ff', '#0b181f'), pack('MIC', 'Estúdio', '#ff8a65', '#1b110e'), pack('HD', '4 TB', '#c7ccd6', '#15171b'),
  ]);
}

function marketAtlas() {
  const pack = (name, sub, bg, band) => (x, S) => {
    x.fillStyle = bg; x.fillRect(0, 0, S, S);
    x.fillStyle = band; x.fillRect(0, S * 0.26, S, S * 0.42);
    x.fillStyle = 'rgba(255,255,255,0.22)'; x.fillRect(S * 0.06, 0, S * 0.1, S);
    x.textAlign = 'center'; x.fillStyle = '#fff';
    fit(x, name, S * 0.9, 900, 32); x.fillText(name, S / 2, S * 0.53);
    x.fillStyle = band; fit(x, sub, S * 0.86, 800, 15); x.fillText(sub, S / 2, S * 0.86);
  };
  return makeAtlas('market', [
    pack('ARROZ', '5 kg', '#f6efd9', '#c0392b'), pack('FEIJÃO', '1 kg', '#f0e3c4', '#6d3b12'), pack('MACARRÃO', 'Espaguete', '#fff4c9', '#1f5fbf'), pack('CAFÉ', 'Torrado', '#3a2415', '#b5651d'),
    pack('AÇÚCAR', 'Refinado', '#eef3fb', '#2a7de1'), pack('ÓLEO', 'de soja', '#fff2a8', '#d39b00'), pack('LEITE', 'Integral', '#eaf4ff', '#1d71c9'), pack('CEREAL', 'Crocante', '#ffd166', '#d6451b'),
    pack('BISCOITO', 'Recheado', '#ffe3ec', '#a81d4f'), pack('MOLHO', 'de tomate', '#ffdcd2', '#c0271a'), pack('REFRI', '2 litros', '#ffe0e0', '#c9141f'), pack('SUCO', 'de uva', '#efdcff', '#6a2bb0'),
    pack('SABÃO', 'em pó', '#dff3ff', '#0a78c2'), pack('DETERGENTE', 'Limão', '#eaffd9', '#3f9c1f'), pack('XAMPU', 'Hidratante', '#ffe8f6', '#c7288f'), pack('PAPEL', '12 rolos', '#f4f7fb', '#3b7dd8'),
  ]);
}

function gamesAtlas() {
  const list = GAMES.filter(g => !g.noGame).slice(0, 16);
  return makeAtlas('games', list.map(g => (x, S) => {
    x.fillStyle = '#101018'; x.fillRect(0, 0, S, S);
    const gr = x.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, g.color); gr.addColorStop(1, '#0c0c12');
    x.fillStyle = gr; x.fillRect(S * 0.05, 0, S * 0.95, S);
    x.fillStyle = 'rgba(255,255,255,0.75)';
    x.beginPath(); x.arc(S * 0.55, S * 0.38, S * 0.2, 0, 7); x.fill();
    x.fillStyle = g.color;
    x.beginPath(); x.moveTo(S * 0.48, S * 0.28); x.lineTo(S * 0.48, S * 0.48); x.lineTo(S * 0.66, S * 0.38); x.fill();
    x.textAlign = 'center'; x.fillStyle = '#fff';
    const words = g.name.split(' ');
    const a = words.slice(0, Math.ceil(words.length / 2)).join(' '), b = words.slice(Math.ceil(words.length / 2)).join(' ');
    fit(x, a, S * 0.86, 900, 18); x.fillText(a, S * 0.53, S * 0.74);
    if (b) { fit(x, b, S * 0.86, 900, 18); x.fillText(b, S * 0.53, S * 0.9); }
  }));
}

function tagAtlas() {
  return makeAtlas('tags', ['R$ 49', 'R$ 129', 'R$ 299', 'R$ 799', 'R$ 1.499', 'R$ 3.200', 'OFERTA', 'NOVO'].map((t, i) => (x, S) => {
    x.fillStyle = i >= 6 ? '#ffd23c' : '#ffffff'; x.fillRect(0, 0, S, S);
    x.fillStyle = '#d3222a'; x.fillRect(0, 0, S, S * 0.2);
    x.fillStyle = '#16181d'; x.textAlign = 'center'; x.textBaseline = 'middle';
    fit(x, t, S * 0.9, 900, 34); x.fillText(t, S / 2, S * 0.62);
  }));
}

// piso ou tapete com luz própria: o interior não depende de sol nem de lâmpada por perto
const litCache = new Map();
function litFloor(key, k = 0.42) {
  let m = litCache.get(key);
  if (m) return m;
  const base = M(key);
  m = base.clone();
  m.userData = { ...base.userData };
  m.emissive = base.color.clone();
  m.emissiveMap = base.map;
  m.emissiveIntensity = k;
  litCache.set(key, m);
  return m;
}
const rug = (color, k = 0.7) => litFloor('carpet:' + color, k);

// ---------------------------------------------------------------- casca do prédio
const mat4 = (x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0) => {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(sx, sy, sz));
  return m;
};

const THEME = {
  tech: { floor: () => litFloor('floor:porcelanato', 0.5), inner: '#e8ecf2', trim: '#20242c', top: 3.2 },
  market: { floor: () => litFloor('tile:kitchen', 0.5), inner: '#f6f0e4', trim: '#c23323', top: 3.2, awning: 'stripe' },
  snack: { floor: null, inner: '#f6e6c8', trim: '#8a4b12', top: 3, awning: 'stripe', planters: false },
  games: { lamp: 36, floor: () => rug('#3a3158', 0.75), inner: '#40356a', trim: '#0f0d18', top: 3 },
  bank: { floor: () => litFloor('marble', 0.5), inner: '#efeadf', trim: '#5d4029', top: 3.4, planters: true },
  office: { floor: () => litFloor('floor:madeira', 0.45), inner: '#f4eee3', trim: '#6b4a2b', top: 3, planters: true },
  decor: { floor: () => litFloor('floor:madeira', 0.45), inner: '#efe6da', trim: '#6b4a2b', top: 3.2, planters: true },
  cars: { lamp: 60, floor: () => litFloor('floor:porcelanato', 0.55), inner: '#3a3f4a', trim: '#0e1014', top: 3.6 },
};

function checkerMat() {
  const t = paint(256, 256, (x, W) => {
    x.fillStyle = '#f4efe6'; x.fillRect(0, 0, W, W);
    x.fillStyle = '#2d2a28'; x.fillRect(0, 0, W / 2, W / 2); x.fillRect(W / 2, W / 2, W / 2, W / 2);
  }, true);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.32 });
  m.userData.uvScale = 1.2;
  return m;
}

function shell(root, def) {
  const W = def.x1 - def.x0, D = def.z1 - def.z0, H = def.h;
  const cx = (def.x0 + def.x1) / 2, cz = (def.z0 + def.z1) / 2;
  const rot = def.front === 's' ? 0 : Math.PI;
  const g = new THREE.Group();
  g.name = def.id;
  g.position.set(cx, 0, cz);
  g.rotation.y = rot;
  root.add(g);
  // tudo que fica dentro da loja vai num grupo próprio, que some quando o jogador está longe
  const inner = new THREE.Group();
  inner.name = 'in';
  g.add(inner);
  const b = new Batch(), p = new Batch(), ib = new Batch();
  const col = (x0, y0, z0, x1, y1, z1) => addBox(toWorld(x0, y0, z0, x1, y1, z1, cx, cz, rot));
  const solid = (mat, x0, y0, z0, x1, y1, z1) => { b.box(mat, x0, y0, z0, x1, y1, z1); col(x0, y0, z0, x1, y1, z1); };
  const th = THEME[def.kind];
  const F = 0.16, T = 0.3, E = 4.2, top = th.top;
  const c = { def, g, in: inner, b: ib, sb: b, p, col, solid: (mat, x0, y0, z0, x1, y1, z1) => { ib.box(mat, x0, y0, z0, x1, y1, z1); col(x0, y0, z0, x1, y1, z1); }, W, D, H, F, T, E, top, cx, cz, rot, th, accent: M('matte:' + def.color), inner: M('iwall:' + th.inner) };

  // chão, paredes e teto
  const wallM = M('plaster:' + def.wall);
  b.box(th.floor ? th.floor() : checkerMat(), -W / 2, -0.1, -D / 2, W / 2, F, D / 2);
  col(-W / 2, -0.1, -D / 2, W / 2, F, D / 2);
  solid(wallM, -W / 2, 0, -D / 2, W / 2, H, -D / 2 + T);
  solid(wallM, -W / 2, 0, -D / 2 + T, -W / 2 + T, H, D / 2);
  solid(wallM, W / 2 - T, 0, -D / 2 + T, W / 2, H, D / 2);
  b.box(c.inner, -W / 2 + T, F, -D / 2 + T, W / 2 - T, H, -D / 2 + T + 0.015);
  b.box(c.inner, -W / 2 + T, F, -D / 2 + T, -W / 2 + T + 0.015, H, D / 2 - T);
  b.box(c.inner, W / 2 - T - 0.015, F, -D / 2 + T, W / 2 - T, H, D / 2 - T);
  b.box(M('ceiling'), -W / 2 + T, H - 0.1, -D / 2 + T, W / 2 - T, H, D / 2 - T);
  // rodapé e faixa na cor da loja
  const trim = M('matte:' + th.trim);
  for (const [x0, z0, x1, z1] of [[-W / 2 + T, -D / 2 + T, W / 2 - T, -D / 2 + T + 0.05], [-W / 2 + T, -D / 2 + T, -W / 2 + T + 0.05, D / 2 - T], [W / 2 - T - 0.05, -D / 2 + T, W / 2 - T, D / 2 - T]]) {
    b.box(trim, x0, F, z0, x1, F + 0.16, z1);
    b.box(c.accent, x0, H - 0.72, z0, x1, H - 0.56, z1);
  }

  // frente: vidraças, porta aberta e letreiro
  const fz0 = D / 2 - T, fz1 = D / 2;
  for (const [xa, xb] of [[-W / 2 + T, -E / 2], [E / 2, W / 2 - T]]) {
    b.box(wallM, xa, 0, fz0, xb, 0.6, fz1);
    b.box(c.inner, xa, F, fz0 - 0.015, xb, 0.6, fz0);
    b.box(M('glass'), xa, 0.6, fz0 + 0.12, xb, top, fz0 + 0.18);
    b.box(wallM, xa, top, fz0, xb, H, fz1);
    b.box(c.inner, xa, top, fz0 - 0.015, xb, H, fz0);
    const n = Math.max(1, Math.round((xb - xa) / 3));
    for (let i = 0; i <= n; i++) { const x = xa + (xb - xa) * i / n; b.box(M('matte:#2a2c33'), x - 0.05, 0.6, fz0 + 0.08, x + 0.05, top, fz0 + 0.22); }
    b.box(M('matte:#2a2c33'), xa, 0.6, fz0 + 0.08, xb, 0.66, fz0 + 0.22);
    col(xa, 0, fz0, xb, H, fz1);
  }
  b.box(wallM, -E / 2, top, fz0, E / 2, H, fz1);
  b.box(c.inner, -E / 2, top, fz0 - 0.015, E / 2, H, fz0);
  for (const s of [-1, 1]) {
    b.box(M('matte:#2a2c33'), s * E / 2 - 0.08, F, fz0 - 0.02, s * E / 2 + 0.08, top, fz1 + 0.02);
    // porta de correr, recolhida para o lado
    b.box(M('glass'), s > 0 ? E / 2 : -E / 2 - 1.3, F, fz0 + 0.02, s > 0 ? E / 2 + 1.3 : -E / 2, top - 0.1, fz0 + 0.07);
  }
  b.box(M('matte:#2a2c33'), -E / 2, top - 0.14, fz0 - 0.02, E / 2, top, fz1 + 0.02);
  // tapete de entrada
  p.box(M('carpet:#2c2f36'), -1.9, F, D / 2 - 2, 1.9, F + 0.012, D / 2 - 0.2);

  // cobertura e pilares da fachada
  b.box(M('roofcap:#3a3d44'), -W / 2 - 0.25, H, -D / 2 - 0.25, W / 2 + 0.25, H + 0.4, D / 2 + 0.25);
  col(-W / 2 - 0.25, H - 0.1, -D / 2 - 0.25, W / 2 + 0.25, H + 0.4, D / 2 + 0.25).roof = true;
  for (const s of [-1, 1]) b.box(M('matte:' + th.trim), s * W / 2 - 0.3, 0, D / 2, s * W / 2 + 0.05 * s + 0.0, H, D / 2 + 0.1);
  if (th.awning === 'stripe') {
    // toldo listrado, levemente inclinado
    const n = Math.round((W - 1) / 1.2), sw = (W - 1) / n;
    const white = M('matte:#f6f3ec');
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.5 + sw * (i + 0.5);
      const mm = i % 2 ? white : c.accent;
      b.geo(mm, boxG(sw, 0.05, 1.9), mat4(x, top + 0.03, D / 2 + 0.9, 1, 1, 1, 0, 0.2));
      b.box(mm, x - sw / 2, top - 0.42, D / 2 + 1.8, x + sw / 2, top - 0.17, D / 2 + 1.83);
    }
  } else {
    b.box(c.accent, -W / 2 + 0.4, top + 0.03, D / 2, W / 2 - 0.4, top + 0.17, D / 2 + 1.5);
    b.box(M('glow:#fff1d0'), -W / 2 + 0.6, top + 0.015, D / 2 + 1.28, W / 2 - 0.6, top + 0.03, D / 2 + 1.36);
  }
  // letreiro: largura e altura de acordo com a fachada, sem esticar o texto
  const sw = Math.min(W - 2, 16), sh = Math.min(H - top - 0.55, 2.9);
  const signT = TX.toTex(TX.sign(def.name, def.sub, def.color, { w: 1024, h: Math.round(1024 * sh / sw) }), { repeat: false });
  const smat = new THREE.MeshStandardMaterial({ map: signT, emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.55, roughness: 0.5 });
  G.glowMats.push(smat);
  const sm = new THREE.Mesh(planeG(sw, sh), smat);
  sm.position.set(0, top + 0.32 + sh / 2, D / 2 + 0.03);
  g.add(sm);
  b.box(M('matte:#17181c'), -sw / 2 - 0.1, top + 0.22, D / 2, sw / 2 + 0.1, top + 0.42 + sh, D / 2 + 0.02);
  // arandelas dos dois lados da porta
  for (const s of [-1, 1]) {
    b.box(M('matte:#2a2c33'), s * (E / 2 + 0.35) - 0.05, 2.3, D / 2, s * (E / 2 + 0.35) + 0.05, 2.75, D / 2 + 0.12);
    b.box(M('glow:#ffe2a8'), s * (E / 2 + 0.35) - 0.08, 2.75, D / 2 + 0.02, s * (E / 2 + 0.35) + 0.08, 2.92, D / 2 + 0.16);
  }
  // floreiras
  if (th.planters) {
    for (const s of [-1, 1]) {
      const x0 = s * (E / 2 + 0.7);
      solid(M('concrete:#b9b4aa'), Math.min(x0, x0 + s * 1.6), 0.15, D / 2 + 0.2, Math.max(x0, x0 + s * 1.6), 0.6, D / 2 + 0.8);
      b.box(M('hedge'), Math.min(x0, x0 + s * 1.6) + 0.05, 0.6, D / 2 + 0.25, Math.max(x0, x0 + s * 1.6) - 0.05, 1, D / 2 + 0.75);
    }
  }

  // luzes internas
  for (let x = -W / 2 + 3.5; x < W / 2 - 2; x += 5) for (let z = -D / 2 + 3.5; z < D / 2 - 2; z += 5) {
    b.box(M('glow:#fff6e6'), x - 0.7, H - 0.13, z - 0.3, x + 0.7, H - 0.1, z + 0.3);
    b.box(M('matte:#c9ced6'), x - 0.75, H - 0.115, z - 0.35, x + 0.75, H - 0.1, z + 0.35);
  }
  for (const lz of [-D / 4, D / 4]) {
    const v = new THREE.Vector3(0, H - 0.6, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    addLamp({ x: cx + v.x, y: H - 0.6, z: cz + v.z, color: '#fff1dc', i: th.lamp || 26, d: Math.max(W, D) * 1.1, tag: 'city', area: [cx - W / 2, cz - D / 2, cx + W / 2, cz + D / 2] });
  }
  return c;
}

// ---------------------------------------------------------------- peças de decoração
function place(c, obj, x, y, z, r = 0) { obj.position.set(x, y, z); obj.rotation.y = r; c.in.add(obj); return obj; }

// móvel de verdade do catálogo, com colisão do tamanho dele
function furn(c, id, x, z, r = 0, d = null, y = c.F, solid = true) {
  const o = itemObject(id, d);
  place(c, o, x, y, z, r);
  if (solid) {
    const saved = o.rotation.y;
    o.rotation.y = 0;
    o.position.set(0, 0, 0);
    o.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(o);
    o.rotation.y = saved;
    o.position.set(x, y, z);
    const w = bb.max.x - bb.min.x, dd = bb.max.z - bb.min.z;
    const swap = Math.abs(Math.sin(r)) > 0.5;
    const hw = (swap ? dd : w) / 2, hd = (swap ? w : dd) / 2;
    c.col(x - hw, y, z - hd, x + hw, y + (bb.max.y - bb.min.y), z + hd);
  }
  return o;
}

function decal(c, mat, w, h, x, y, z, ry = 0) {
  const m = new THREE.Mesh(planeG(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  c.in.add(m);
  return m;
}

// balcão com atendente: é aqui que o jogador aperta E
function counter(c, x, z, w, { wood = '#7a5236', top = 'marble', label, clerkZ = -0.75 } = {}) {
  const { b, F, def } = c;
  c.solid(M('wood:' + wood), x - w / 2, F, z, x + w / 2, 1.04, z + 0.8);
  b.box(M(top), x - w / 2 - 0.05, 1.04, z - 0.05, x + w / 2 + 0.05, 1.1, z + 0.85);
  b.box(c.accent, x - w / 2, 0.3, z + 0.8, x + w / 2, 0.78, z + 0.812);
  b.box(M('glow:#ffffff'), x - w / 2, 0.82, z + 0.8, x + w / 2, 0.85, z + 0.815);
  addClerk(c, x, z + clerkZ);
  proxy(c.g, x - w / 2, F, z - 0.2, x + w / 2, 1.5, z + 1.3, { kind: 'shop', shop: def.shop, label: label || `${def.name} — balcão de atendimento` });
}

function addClerk(c, x, z, ry = 0, i = 0) {
  const n = c.def.id.length + i;
  const a = createAvatar({ skin: ['#c68642', '#e0ac69', '#8d5524', '#f1c27d'][n % 4], hair: '#2b1d14', hairStyle: n % 3, shirt: c.def.color, pants: '#2d3142', shoes: '#222' });
  a.root.position.set(x, c.F, z);
  a.root.rotation.y = ry;
  c.in.add(a.root);
  a.root.traverse(o => { o.castShadow = false; });
  a.inner = c.in;
  G.clerks.push(a);
}

// placa pendurada no teto, legível dos dois lados
function hangSign(c, text, x, z, color, { y = null, ry = 0, w = 3 } = {}) {
  const yy = y ?? c.H - 1.15;
  const mat = litMat(plateTex(text, '', color), 0.65);
  const h = w * 0.3;
  decal(c, mat, w, h, x, yy, z + (ry ? 0 : 0.012), ry);
  decal(c, mat, w, h, x, yy, z - (ry ? 0 : 0.012), ry + Math.PI);
  const dx = ry ? 0 : w * 0.42, dz = ry ? w * 0.42 : 0;
  for (const s of [-1, 1]) c.p.box(M('metal:#8d939c'), x + s * dx - 0.012, yy + h / 2, z + s * dz - 0.012, x + s * dx + 0.012, c.H - 0.1, z + s * dz + 0.012);
}

// estante encostada na parede lateral, cheia de produtos virados para o corredor
function wallShelf(c, A, tiles, side, z0, z1, { hgt = 2.6, levels = 5, depth = 0.5, frame = 'metal:#c9ced6', back = 'matte:#2a2c33', seed = 1, wmin = 0.2, wmax = 0.34 } = {}) {
  const { b, p, W, T, F } = c;
  const xw = side * (W / 2 - T), xf = side * (W / 2 - T - depth);
  const x0 = Math.min(xw, xf), x1 = Math.max(xw, xf);
  b.box(M(back), side < 0 ? x0 : x1 - 0.03, F, z0, side < 0 ? x0 + 0.03 : x1, F + hgt, z1);
  c.col(x0, F, z0, x1, F + hgt, z1);
  const r = TX.rng(seed);
  const step = (hgt - 0.15) / levels;
  for (let z = z0; z <= z1 + 0.01; z += Math.max(1, (z1 - z0) / Math.round((z1 - z0) / 1.3))) b.box(M(frame), x0, F, z - 0.03, x1, F + hgt, z + 0.03);
  for (let l = 0; l < levels; l++) {
    const y = F + 0.1 + l * step;
    b.box(M(frame), x0, y - 0.03, z0, x1, y, z1);
    p.box(M('matte:#f4f4f2'), side < 0 ? x1 : x0 - 0.006, y - 0.05, z0, side < 0 ? x1 + 0.006 : x0, y + 0.005, z1);
    let z = z0 + 0.06;
    while (z < z1 - 0.2) {
      const t = tiles[Math.floor(r() * tiles.length)], run = 2 + Math.floor(r() * 4);
      const bw = wmin + r() * (wmax - wmin), hh = Math.min(step - 0.08, 0.2 + r() * 0.24);
      for (let k = 0; k < run && z + bw < z1 - 0.04; k++, z += bw + 0.012) {
        pbox(p, A, t, x0 + 0.05, y, z, x1 - 0.04, y + hh, z + bw, side < 0 ? 'x+' : 'x-');
      }
      z += 0.05;
    }
  }
  b.box(M('glow:#fff6e6'), x0 + 0.04, F + hgt + 0.02, z0, x1, F + hgt + 0.05, z1);
}

// gôndola de dois lados, no meio da loja
function gondola(c, A, tiles, x, z0, z1, { h = 1.8, levels = 4, w = 0.9, seed = 1, cap = null, base = 'matte:#3a3f47', shelf = 'metal:#eef0f3' } = {}) {
  const { b, p, F } = c;
  c.col(x - w / 2, F, z0, x + w / 2, F + h, z1);
  b.box(M(shelf), x - 0.05, F, z0, x + 0.05, F + h, z1);
  b.box(M(base), x - w / 2, F, z0, x + w / 2, F + 0.12, z1);
  b.box(c.accent, x - 0.08, F + h, z0, x + 0.08, F + h + 0.08, z1);
  const r = TX.rng(seed);
  const step = (h - 0.16) / levels;
  for (let l = 0; l < levels; l++) {
    const y = F + 0.14 + l * step;
    for (const s of [-1, 1]) {
      const xa = s < 0 ? x - w / 2 : x + 0.05, xb = s < 0 ? x - 0.05 : x + w / 2;
      b.box(M(shelf), xa, y - 0.025, z0, xb, y, z1);
      p.box(M('matte:#ffffff'), s < 0 ? xa - 0.006 : xb, y - 0.05, z0, s < 0 ? xa : xb + 0.006, y + 0.006, z1);
      let z = z0 + 0.05;
      while (z < z1 - 0.2) {
        const t = tiles[Math.floor(r() * tiles.length)], run = 2 + Math.floor(r() * 4);
        const bw = 0.15 + r() * 0.13, hh = Math.min(step - 0.07, 0.17 + r() * 0.2);
        for (let k = 0; k < run && z + bw < z1 - 0.04; k++, z += bw + 0.01) {
          pbox(p, A, t, xa + 0.02, y, z, xb - 0.03, y + hh, z + bw, s < 0 ? 'x-' : 'x+');
        }
        z += 0.04;
      }
    }
  }
  // pontas da gôndola com cartaz
  for (const [zz, ry] of [[z0 - 0.012, Math.PI], [z1 + 0.012, 0]]) {
    b.box(M(base), x - w / 2, F, Math.min(zz, zz + (ry ? 0.02 : -0.02)), x + w / 2, F + h, Math.max(zz, zz + (ry ? 0.02 : -0.02)));
    if (cap) decal(c, cap, w * 0.86, h * 0.62, x, F + h * 0.62, zz + (ry ? -0.003 : 0.003), ry);
  }
}

function poster(c, n, x, y, z, ry = 0, scale = 1) {
  const fr = decal(c, M('matte:#101116'), 0.92 * scale, 1.28 * scale, x, y, z, ry);
  const off = new THREE.Vector3(0, 0, 0.008).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  decal(c, M('poster:' + n), 0.84 * scale, 1.2 * scale, x + off.x, y, z + off.z, ry);
  return fr;
}

function priceTag(c, i, x, y, z, ry = 0) {
  const A = tagAtlas();
  const g = new THREE.BoxGeometry(0.26, 0.26, 0.012);
  const uv = g.attributes.uv, t = A.tile(i);
  for (let j = 0; j < uv.count; j++) uv.setXY(j, t.u0 + uv.getX(j) * (t.u1 - t.u0), t.v0 + uv.getY(j) * (t.v1 - t.v0));
  g.applyMatrix4(mat4(x, y, z, 1, 1, 1, ry));
  c.p.add(A.mat, g);
}

// tela de monitor ligada, com um papel de parede (não gasta nada para desenhar)
let wallpaper = null;
function screenOn(obj) {
  if (!wallpaper) {
    wallpaper = litMat(paint(256, 144, (x, W, H) => {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#2747c7'); g.addColorStop(0.55, '#7a2bd6'); g.addColorStop(1, '#e0398f');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.font = '900 26px Segoe UI, Arial'; x.textAlign = 'center';
      x.fillText('TechMania', W / 2, H / 2 + 8);
    }), 0.95);
  }
  obj.traverse(o => { if (o.userData && o.userData.screen) o.material = wallpaper; });
}

// ---------------------------------------------------------------- TechMania
const FULL_PC = { mobo: { id: 'mobo_z790' }, cpu: { id: 'cpu_i9_14900' }, cooler: { id: 'cool_wc360' }, gpu: { id: 'gpu_5090' }, psu: { id: 'psu_1200' }, ram: [{ id: 'ram_32_d5' }, { id: 'ram_32_d5' }, null, null], sto: [{ id: 'sto_nvme2t' }, null, null, null] };

function buildTech(c) {
  const { b, p, W, D, H, F, T } = c;
  const A = techAtlas();
  const back = -D / 2 + T;
  // corredor azul da porta até o balcão
  p.box(rug('#2a5bc0'), -2.3, F, back + 3.2, 2.3, F + 0.01, D / 2 - 2);
  // parede de marca atrás do balcão
  b.box(M('matte:#10213f'), -8.5, F, back + 0.015, 8.5, H - 0.8, back + 0.06);
  b.box(M('glow:#4c9dff'), -8.5, H - 0.86, back + 0.015, 8.5, H - 0.8, back + 0.08);
  b.box(M('glow:#4c9dff'), -8.5, F + 0.2, back + 0.06, 8.5, F + 0.25, back + 0.08);
  decal(c, litMat(plateTex('TechMania', 'PEÇAS • PERIFÉRICOS • SETUPS', '#10213f', '#fff', 1024, 256), 0.8), 8.4, 2.1, 0, H - 2.1, back + 0.07);
  counter(c, 0, back + 1.7, 6.4, { wood: '#1a1d24', label: 'TechMania — balcão de atendimento' });
  furn(c, 'case_glass', -2.4, back + 2.05, 0, { parts: FULL_PC }, 1.1, false);
  place(c, itemObject('kb_mech'), 1.9, 1.1, back + 2.1);
  // caixas atrás do atendente
  for (const [x0, x1, seed] of [[-8.2, -3.4, 3], [3.4, 8.2, 5]]) {
    c.solid(M('matte:#1a1d24'), x0, F, back + 0.06, x1, F + 1.9, back + 0.56);
    const r = TX.rng(seed);
    for (let l = 0; l < 3; l++) {
      const y = F + 0.12 + l * 0.6;
      b.box(M('metal:#c9ced6'), x0, y - 0.02, back + 0.5, x1, y, back + 0.6);
      for (let x = x0 + 0.05; x < x1 - 0.3; x += 0.32) pbox(p, A, Math.floor(r() * A.n), x, y, back + 0.56, x + 0.29, y + 0.28 + r() * 0.16, back + 0.68);
    }
  }
  // parede esquerda: peças de PC
  wallShelf(c, A, [0, 1, 2, 3, 4, 5, 6, 7, 8, 15], -1, back + 3, D / 2 - 3.2, { seed: 7, frame: 'metal:#aab2bd' });
  hangSign(c, 'PEÇAS', -10.4, 0.5, '#2f6fd1', { ry: Math.PI / 2 });
  // parede direita: monitores ligados em cima do móvel e caixas na prateleira
  const rx = W / 2 - T;
  c.solid(M('matte:#1a1d24'), rx - 0.75, F, back + 3, rx, F + 0.85, D / 2 - 3.2);
  b.box(RGB, rx - 0.76, F + 0.83, back + 3, rx - 0.75, F + 0.86, D / 2 - 3.2);
  const mons = ['mon_19', 'mon_24', 'mon_27', 'mon_27_4k', 'mon_34', 'mon_32_oled', 'mon_24_240', 'mon_22'];
  const zs = D / 2 - 3.2 - (back + 3);
  mons.forEach((id, i) => {
    const z = back + 3 + zs * (i + 0.5) / mons.length;
    const o = itemObject(id);
    place(c, o, rx - 0.38, F + 0.85, z, -Math.PI / 2);
    screenOn(o);
    priceTag(c, Math.min(5, i), rx - 0.76, F + 0.55, z, -Math.PI / 2);
  });
  for (let k = 0; k < 2; k++) {
    const y = F + 2.2 + k * 0.62;
    b.box(M('metal:#aab2bd'), rx - 0.42, y - 0.03, back + 3, rx, y, D / 2 - 3.2);
    for (let z = back + 3.05; z < D / 2 - 3.5; z += 0.34) pbox(p, A, 9 + (Math.floor(z * 3) + k) % 6, rx - 0.38, y, z, rx - 0.04, y + 0.34, z + 0.3, 'x-');
  }
  hangSign(c, 'MONITORES', 10.4, 0.5, '#2f6fd1', { ry: -Math.PI / 2 });
  // ilhas de periféricos
  for (const [x, seed] of [[-9.6, 11], [9.6, 13]]) gondola(c, A, [9, 10, 11, 12, 13, 14], x, back + 4.5, D / 2 - 4.5, { h: 1.45, levels: 3, seed, base: 'matte:#1a1d24', shelf: 'metal:#aab2bd', cap: litMat(plateTex('SETUP', 'gamer', '#2f6fd1', '#fff', 256, 256), 0.5) });
  // setups montados, com os produtos de verdade
  const setups = [
    [-5.2, -2.6, 'case_glass', { parts: FULL_PC }, 'mon_27', 'kb_mech', 'hs_gamer', 5],
    [5.2, -2.6, 'case_dual', { parts: { ...FULL_PC, mobo: { id: 'mobo_x870' }, cpu: { id: 'cpu_r7_9800x3d' }, cooler: { id: 'cool_custom' }, gpu: { id: 'gpu_4090' } } }, 'mon_32_oled', 'kb_custom', 'mic_dyn', 5],
    [-5.2, 2.6, 'case_mesh', { parts: { ...FULL_PC, mobo: { id: 'mobo_z890' }, cpu: { id: 'cpu_u7_265' }, cooler: { id: 'cool_wc420' }, gpu: { id: 'gpu_rz9070' } } }, 'mon_27_4k', 'kb_tkl', 'router_ax', 4],
    [5.2, 2.6, 'case_rgb', { parts: { ...FULL_PC, gpu: { id: 'gpu_4060' } } }, 'mon_24', 'kb_membrane', 'hs_wireless', 3],
  ];
  for (const [x, z, cs, parts, mon, kb, side, tag] of setups) {
    c.solid(M('matte:#1a1d24'), x - 1.45, F, z - 0.62, x + 1.45, F + 0.82, z + 0.62);
    b.box(RGB, x - 1.45, F + 0.8, z + 0.62, x + 1.45, F + 0.83, z + 0.635);
    b.box(M('matte:#2c3038'), x - 1.5, F + 0.82, z - 0.66, x + 1.5, F + 0.85, z + 0.66);
    place(c, itemObject(cs, parts), x - 1, F + 0.85, z - 0.05);
    const m = itemObject(mon);
    place(c, m, x + 0.1, F + 0.85, z - 0.22);
    screenOn(m);
    place(c, itemObject(kb), x + 0.1, F + 0.85, z + 0.28);
    place(c, itemObject('mouse_gamer'), x + 0.42, F + 0.85, z + 0.28);
    place(c, itemObject(side), x + 1.08, F + 0.85, z);
    priceTag(c, tag, x, F + 0.42, z + 0.645);
  }
  // vitrines: cadeiras gamer e cartazes voltados para a rua
  for (const s of [-1, 1]) {
    const z = D / 2 - T - 1;
    c.solid(M('matte:#1a1d24'), s < 0 ? -11.5 : 5, F, z - 0.7, s < 0 ? -5 : 11.5, F + 0.2, z + 0.7);
    b.box(M('glow:#4c9dff'), s < 0 ? -11.5 : 5, F + 0.2, z + 0.69, s < 0 ? -5 : 11.5, F + 0.23, z + 0.72);
    furn(c, 'chair_gamer', s * 6.6, z, Math.PI, null, F + 0.2, false);
    place(c, itemObject(s < 0 ? 'case_tower' : 'case_mesh_white'), s * 9.8, F + 0.2, z);
    decal(c, M('poster:' + (s < 0 ? 1 : 3)), 1.1, 1.55, s * 8.2, F + 1.5, z + 0.5);
  }
  furn(c, 'plant_big', -3.2, D / 2 - 2.6);
  furn(c, 'plant_big', 3.2, D / 2 - 2.6);
  poster(c, 0, -W / 2 + T + 0.02, 4.4, 0, Math.PI / 2, 1.1);
}

// ---------------------------------------------------------------- BomPreço
function freezer(c, x0, x1, z) {
  const { b, p, F } = c;
  c.col(x0, F, z, x1, F + 2.3, z + 1.1);
  b.box(M('metal:#e3e6ea'), x0, F, z, x1, F + 0.2, z + 1.1);
  b.box(M('metal:#e3e6ea'), x0, F + 2.1, z, x1, F + 2.3, z + 1.1);
  b.box(M('glow:#dff4ff'), x0, F + 0.2, z, x1, F + 2.1, z + 0.04);
  const cols = ['#c9141f', '#1d71c9', '#ffd23c', '#3f9c1f', '#f57c00', '#6a2bb0', '#f2f2f2', '#0a78c2'];
  const r = TX.rng(Math.round(x0 * 7) + 90);
  for (let l = 0; l < 4; l++) {
    const y = F + 0.24 + l * 0.46;
    b.box(M('metal:#cfd5db'), x0, y - 0.02, z + 0.04, x1, y, z + 0.95);
    for (let x = x0 + 0.06; x < x1 - 0.1;) {
      const col = cols[Math.floor(r() * cols.length)], run = 3 + Math.floor(r() * 5);
      for (let k = 0; k < run && x < x1 - 0.1; k++, x += 0.11) p.box(M('glossy:' + col), x, y, z + 0.5, x + 0.09, y + 0.3, z + 0.84);
    }
  }
  const n = Math.round((x1 - x0) / 1.5);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; b.box(M('metal:#9aa1aa'), x - 0.03, F + 0.2, z + 1.02, x + 0.03, F + 2.1, z + 1.1); }
  b.box(M('glass'), x0, F + 0.2, z + 1.05, x1, F + 2.1, z + 1.07);
}

function checkout(c, x, z, n, atendente) {
  const { b, p, F, def } = c;
  c.solid(M('matte:#3a3f47'), x - 0.45, F, z - 1.7, x + 0.45, F + 0.88, z + 1.7);
  b.box(M('rubber'), x - 0.4, F + 0.88, z - 1.65, x + 0.4, F + 0.91, z + 0.3);
  b.box(M('metal:#c9ced6'), x - 0.45, F + 0.88, z + 0.3, x + 0.45, F + 0.9, z + 1.7);
  b.box(c.accent, x - 0.46, F + 0.25, z - 1.7, x - 0.45, F + 0.6, z + 1.7);
  // caixa registradora
  b.box(M('matte:#22242a'), x + 0.05, F + 0.9, z + 0.6, x + 0.4, F + 1.05, z + 1);
  b.box(M('glow:#7fd6f0'), x + 0.1, F + 1.05, z + 0.68, x + 0.36, F + 1.26, z + 0.7);
  // poste com o número do caixa
  b.box(M('metal:#8d939c'), x + 0.38, F + 0.88, z - 1.68, x + 0.44, F + 2.5, z - 1.62);
  const sign = litMat(plateTex(`CAIXA ${n}`, atendente ? 'aberto' : 'fechado', atendente ? '#1f8a4c' : '#7a2020', '#fff', 256, 128), 0.8);
  decal(c, sign, 0.9, 0.45, x + 0.41, F + 2.65, z - 1.65, 0);
  decal(c, sign, 0.9, 0.45, x + 0.41, F + 2.65, z - 1.66, Math.PI);
  void p;
  if (atendente) {
    addClerk(c, x + 0.95, z + 0.5, -Math.PI / 2, n);
    proxy(c.g, x - 0.9, F, z - 1.7, x + 0.9, 1.5, z + 1.7, { kind: 'shop', shop: def.shop, label: `${def.name} — caixa ${n}` });
  }
}

function cart(c, x, z) {
  const { p, F } = c;
  const m = M('metal:#b8bec7');
  p.box(m, x - 0.27, F + 0.46, z - 0.42, x + 0.27, F + 0.49, z + 0.42);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    p.box(m, x + sx * 0.27 - 0.012, F + 0.46, z + sz * 0.42 - 0.012, x + sx * 0.27 + 0.012, F + 0.86, z + sz * 0.42 + 0.012);
    p.box(M('rubber'), x + sx * 0.24 - 0.03, F, z + sz * 0.38 - 0.03, x + sx * 0.24 + 0.03, F + 0.07, z + sz * 0.38 + 0.03);
    p.box(m, x + sx * 0.24 - 0.012, F + 0.06, z + sz * 0.38 - 0.012, x + sx * 0.24 + 0.012, F + 0.46, z + sz * 0.38 + 0.012);
  }
  p.box(m, x - 0.27, F + 0.86, z - 0.42, x + 0.27, F + 0.88, z - 0.4);
  p.box(m, x - 0.27, F + 0.86, z + 0.4, x + 0.27, F + 0.88, z + 0.42);
  for (const s of [-1, 1]) p.box(m, x + s * 0.27 - 0.01, F + 0.86, z - 0.42, x + s * 0.27 + 0.01, F + 0.88, z + 0.42);
  p.box(M('plastic:#d32f2f'), x - 0.26, F + 0.9, z + 0.46, x + 0.26, F + 0.94, z + 0.5);
}

function fruitCrate(c, x0, z0, x1, z1, color, seed) {
  const { b, p, F } = c;
  b.box(M('wood:#a97c50'), x0, F + 0.55, z0, x1, F + 0.72, z1);
  const r = TX.rng(seed);
  const ico = icoG(0.075, 0);
  for (let i = 0; i < 26; i++) {
    const x = x0 + 0.08 + r() * (x1 - x0 - 0.16), z = z0 + 0.08 + r() * (z1 - z0 - 0.16), y = F + 0.76 + r() * 0.12;
    p.geo(M('plastic:' + color), ico, mat4(x, y, z, 1, 0.95, 1, r() * 3));
  }
}

function buildMarket(c) {
  const { b, p, W, D, H, F, T } = c;
  const A = marketAtlas();
  const back = -D / 2 + T;
  const red = litMat(plateTex('OFERTA', 'só hoje', '#d81f2a', '#ffe14a', 256, 256), 0.55);
  // parede do fundo: geladeiras e painel com o nome
  b.box(M('matte:#c23323'), -W / 2 + T, H - 1.75, back + 0.015, W / 2 - T, H - 0.72, back + 0.05);
  decal(c, litMat(plateTex('BomPreço', 'SEMPRE O MENOR PREÇO DO BAIRRO', '#c23323', '#fff', 1024, 128), 0.75), 16, 1, 0, H - 1.25, back + 0.06);
  freezer(c, -W / 2 + T + 0.2, -1.6, back + 0.05);
  freezer(c, 1.6, W / 2 - T - 0.2, back + 0.05);
  hangSign(c, 'BEBIDAS GELADAS', 0, back + 2.2, '#1d71c9', { w: 4 });
  // corredores
  const zA = back + 3, zB = D / 2 - 7.5;
  const aisles = [[-11.4, 'MERCEARIA', [0, 1, 2, 4, 5, 9], 21], [-7.1, 'CAFÉ E LANCHES', [3, 7, 8, 6, 2], 22], [7.1, 'BEBIDAS', [10, 11, 6, 10, 11], 23], [11.4, 'LIMPEZA', [12, 13, 14, 15], 24]];
  for (const [x, name, tiles, seed] of aisles) {
    gondola(c, A, tiles, x, zA, zB, { seed, cap: red });
    hangSign(c, name, x, 0, '#c23323', { ry: Math.PI / 2, w: 2.8 });
  }
  // meio da loja: frutas e verduras
  const fx = 0, fz = back + 5.5;
  c.solid(M('wood:#8a5c34'), fx - 2.3, F, fz - 1.1, fx + 2.3, F + 0.55, fz + 1.1);
  const fruits = [['#e53935', 31], ['#fbc02d', 32], ['#7cb342', 33], ['#fb8c00', 34], ['#8e24aa', 35], ['#c0ca33', 36]];
  fruits.forEach(([col, seed], i) => {
    const x0 = fx - 2.25 + (i % 3) * 1.52, z0 = fz - 1.05 + Math.floor(i / 3) * 1.08;
    fruitCrate(c, x0, z0, x0 + 1.46, z0 + 1.02, col, seed);
  });
  hangSign(c, 'HORTIFRÚTI', fx, fz, '#3f9c1f', { w: 3 });
  // ilha de promoção com caixas empilhadas
  const px = 0, pz = back + 11;
  c.col(px - 1.1, F, pz - 0.8, px + 1.1, F + 1.2, pz + 0.8);
  b.box(M('wood:#b78a5c'), px - 1.1, F, pz - 0.8, px + 1.1, F + 0.14, pz + 0.8);
  const rr = TX.rng(41);
  for (let lv = 0; lv < 3; lv++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const t = lv === 2 && (i + j) % 2 ? 7 : 0 + Math.floor(rr() * 3);
    pbox(p, A, t, px - 1.05 + i * 0.7, F + 0.14 + lv * 0.36, pz - 0.76 + j * 0.76, px - 0.38 + i * 0.7, F + 0.5 + lv * 0.36, pz - 0.04 + j * 0.76, 'z+');
  }
  decal(c, red, 1, 1, px, F + 1.9, pz + 0.3);
  b.box(M('metal:#8d939c'), px - 0.03, F + 1.1, pz + 0.27, px + 0.03, F + 1.45, pz + 0.3);
  // caixas perto da porta
  const zC = D / 2 - 4;
  checkout(c, -11.2, zC, 1, false);
  checkout(c, -7.8, zC, 2, true);
  checkout(c, -4.4, zC, 3, true);
  // carrinhos do lado direito da entrada
  for (let i = 0; i < 4; i++) cart(c, 4.2 + i * 0.28, D / 2 - 2.6 + i * 0.02);
  c.col(3.9, F, D / 2 - 3.1, 5.4, F + 1, D / 2 - 2.1);
  // hortaliças e pães na vitrine da direita
  c.solid(M('wood:#8a5c34'), 6.4, F, D / 2 - 4.8, 13, F + 0.55, D / 2 - 3.2);
  [['#d8b273', 51], ['#8bc34a', 52], ['#ffcc80', 53], ['#ef5350', 54]].forEach(([col, seed], i) => fruitCrate(c, 6.45 + i * 1.64, D / 2 - 4.75, 8.05 + i * 1.64, D / 2 - 3.25, col, seed));
  hangSign(c, 'PADARIA E FEIRA', 9.7, D / 2 - 4, '#b5651d', { w: 3.4 });
  // cartazes colados na vidraça, voltados para a rua
  for (const [x, t, s] of [[-11, 'ARROZ 5 kg', 'R$ 24,90'], [-6, 'CAFÉ 500 g', 'R$ 17,50'], [6.5, 'LEITE 1 L', 'R$ 5,20'], [11, 'REFRI 2 L', 'R$ 8,90']]) {
    decal(c, litMat(plateTex(t, s, '#ffe14a', '#c0271a', 256, 200), 0.35), 1.7, 1.33, x, 2.15, D / 2 - T + 0.11);
  }
}

// ---------------------------------------------------------------- Lanchonete do Zé
function stool(c, x, z) {
  const { b, F } = c;
  b.geo(M('chrome'), cylG(0.03, 0.04, 0.62, 10), mat4(x, F + 0.31, z));
  b.geo(M('chrome'), cylG(0.16, 0.18, 0.03, 14), mat4(x, F + 0.015, z));
  b.geo(M('leather:#c62828'), cylG(0.18, 0.18, 0.09, 16), mat4(x, F + 0.66, z));
  c.col(x - 0.14, F, z - 0.14, x + 0.14, F + 0.7, z + 0.14);
}

function booth(c, x, z, side) {
  const { b, p, F } = c;
  // mesa encostada na parede, com um banco de cada lado
  const x0 = side < 0 ? x : x - 1.2, x1 = x0 + 1.2;
  c.solid(M('metal:#b0b6be'), (x0 + x1) / 2 - 0.05, F, z - 0.05, (x0 + x1) / 2 + 0.05, F + 0.72, z + 0.05);
  b.box(M('wood:#c98f4f'), x0, F + 0.72, z - 0.42, x1, F + 0.77, z + 0.42);
  b.box(M('chrome'), x0, F + 0.7, z - 0.44, x1, F + 0.72, z + 0.44);
  c.col(x0, F, z - 0.42, x1, F + 0.77, z + 0.42);
  for (const s of [-1, 1]) {
    const zs = z + s * 0.92;
    c.solid(M('leather:#c62828'), x0, F, zs - 0.26, x1, F + 0.46, zs + 0.26);
    c.solid(M('leather:#a51f1f'), x0, F, zs + s * 0.26, x1, F + 1.12, zs + s * 0.38);
  }
  // porta-guardanapo, ketchup e mostarda
  const cx = (x0 + x1) / 2 + side * 0.28;
  p.box(M('metal:#c9ced6'), cx - 0.06, F + 0.77, z - 0.05, cx + 0.06, F + 0.89, z + 0.05);
  p.geo(M('glossy:#d32f2f'), cylG(0.025, 0.03, 0.15, 8), mat4(cx - 0.02, F + 0.845, z + 0.14));
  p.geo(M('glossy:#fbc02d'), cylG(0.025, 0.03, 0.15, 8), mat4(cx + 0.05, F + 0.845, z + 0.14));
}

function buildSnack(c) {
  const { b, p, g, W, D, H, F, T } = c;
  const back = -D / 2 + T;
  // cozinha atrás do balcão: azulejo, coifa, chapa e geladeira
  b.box(M('tile:wall'), -W / 2 + T, F, back + 0.015, W / 2 - T, F + 2.3, back + 0.03);
  c.solid(M('metal:#d3d7dc'), -W / 2 + T, F, back + 0.03, W / 2 - T, F + 0.9, back + 0.75);
  b.box(M('metal:#eceff2'), -W / 2 + T, F + 0.9, back + 0.03, W / 2 - T, F + 0.94, back + 0.78);
  // chapa e coifa
  b.box(M('matte:#17181c'), -4.6, F + 0.94, back + 0.1, -2.4, F + 0.98, back + 0.7);
  b.box(M('metal:#aab2bd'), -4.8, H - 1.5, back + 0.03, -2.2, H - 1.05, back + 0.9);
  b.box(M('metal:#aab2bd'), -3.9, H - 1.05, back + 0.03, -3.1, H - 0.1, back + 0.5);
  for (let i = 0; i < 4; i++) p.geo(M('plastic:#8d5524'), cylG(0.08, 0.08, 0.03, 10), mat4(-4.2 + i * 0.5, F + 1, back + 0.4));
  // máquinas no balcão de trás
  place(c, itemObject('coffee_maker'), -1.4, F + 0.94, back + 0.4);
  place(c, itemObject('coffee_maker'), -0.9, F + 0.94, back + 0.4);
  place(c, itemObject('microwave'), 0.2, F + 0.94, back + 0.4);
  // dispensador de suco
  b.box(M('metal:#c9ced6'), 1.2, F + 0.94, back + 0.15, 2.2, F + 1.12, back + 0.65);
  for (const [i, col] of [[0, '#ffa726'], [1, '#e53935']]) {
    p.geo(M('glass'), cylG(0.2, 0.17, 0.42, 14), mat4(1.45 + i * 0.5, F + 1.33, back + 0.4));
    p.geo(M('glossy:' + col), cylG(0.16, 0.15, 0.26, 12), mat4(1.45 + i * 0.5, F + 1.27, back + 0.4));
  }
  furn(c, 'fridge_big', W / 2 - T - 0.5, back + 1.15, -Math.PI / 2);
  // prateleira com copos
  b.box(M('wood:#7a4a1f'), -W / 2 + T + 0.3, F + 1.85, back + 0.03, 4.8, F + 1.9, back + 0.3);
  for (let x = 0.4; x < 4.6; x += 0.2) p.geo(M('glossy:' + (Math.round(x * 5) % 2 ? '#ffffff' : '#d84315')), cylG(0.045, 0.035, 0.13, 8), mat4(x, F + 1.97, back + 0.16));
  // cardápio luminoso
  const menuT = paint(1024, 400, (x, w, h) => {
    x.fillStyle = '#2b1a0e'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f7a400'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#ffd166'; x.font = '900 58px Segoe UI, Arial'; x.textAlign = 'center'; x.fillText('CARDÁPIO DO ZÉ', w / 2, 72);
    x.font = '700 38px Segoe UI, Arial'; x.textAlign = 'left';
    [['X-Burguer', 'R$ 28'], ['Prato Feito', 'R$ 30'], ['Pastel', 'R$ 12'], ['Açaí 500 ml', 'R$ 22'], ['Caldo de Cana', 'R$ 9'], ['Cafezinho', 'R$ 4'], ['Coxinha', 'R$ 8'], ['Suco natural', 'R$ 11']].forEach(([n, pr], i) => {
      const cx = i % 2 ? 540 : 40, cy = 136 + Math.floor(i / 2) * 62;
      x.fillStyle = '#fff'; x.fillText(n, cx, cy);
      x.fillStyle = '#ffd166'; x.textAlign = 'right'; x.fillText(pr, cx + 440, cy); x.textAlign = 'left';
    });
  });
  decal(c, litMat(menuT, 0.75), 5.6, 2.2, 1.6, H - 1.5, back + 0.05);
  // balcão com banquetas
  const cz = back + 2.3;
  c.solid(M('wood:#8a4b12'), -5.8, F, cz, 3.6, F + 1, cz + 0.55);
  b.box(M('marble'), -5.9, F + 1, cz - 0.1, 3.7, F + 1.06, cz + 0.68);
  b.box(M('chrome'), -5.8, F + 0.28, cz + 0.55, 3.6, F + 0.33, cz + 0.58);
  b.box(c.accent, -5.8, F + 0.5, cz + 0.55, 3.6, F + 0.8, cz + 0.56);
  for (let x = -5.2; x <= 3.2; x += 1.2) stool(c, x, cz + 1.05);
  // vitrine de salgados no balcão
  b.box(M('glass'), -5.5, F + 1.06, cz + 0.02, -3.2, F + 1.48, cz + 0.5);
  b.box(M('metal:#c9ced6'), -5.5, F + 1.47, cz, -3.2, F + 1.5, cz + 0.52);
  const rs = TX.rng(61);
  for (let i = 0; i < 16; i++) p.geo(M('plastic:' + ['#d9a441', '#c98f30', '#e8bd6a'][i % 3]), icoG(0.06, 0), mat4(-5.35 + (i % 8) * 0.28, F + 1.13, cz + 0.13 + Math.floor(i / 8) * 0.22, 1.2, 0.8, 1, rs()));
  addClerk(c, -0.8, cz - 0.7);
  proxy(g, -5.8, F, cz - 0.2, 3.6, 1.5, cz + 1.3, { kind: 'shop', shop: c.def.shop, label: `${c.def.name} — fazer pedido` });
  // luminárias pendentes sobre o balcão
  for (let x = -4.6; x <= 3; x += 2.5) {
    p.box(M('matte:#17181c'), x - 0.01, H - 1.2, cz + 0.2, x + 0.01, H - 0.1, cz + 0.22);
    b.geo(M('lampshade:#f7a400'), new THREE.ConeGeometry(0.24, 0.26, 14, 1, true), mat4(x, H - 1.32, cz + 0.21));
    p.geo(M('glow:#fff1d0'), icoG(0.07, 1), mat4(x, H - 1.42, cz + 0.21));
  }
  // mesas nas janelas
  booth(c, -W / 2 + T + 0.05, 1.2, -1);
  booth(c, -W / 2 + T + 0.05, 4.2, -1);
  booth(c, W / 2 - T - 0.05, 1.2, 1);
  booth(c, W / 2 - T - 0.05, 4.2, 1);
  // mesinhas no meio do salão, deixando o corredor da porta livre
  for (const [x, z] of [[-3.2, 1.6], [3.2, 1.6], [-3.2, 4.4], [3.2, 4.4]]) {
    b.geo(M('wood:#c98f4f'), cylG(0.5, 0.5, 0.05, 20), mat4(x, F + 0.74, z));
    b.geo(M('chrome'), cylG(0.04, 0.05, 0.72, 10), mat4(x, F + 0.36, z));
    b.geo(M('chrome'), cylG(0.26, 0.28, 0.03, 16), mat4(x, F + 0.015, z));
    c.col(x - 0.4, F, z - 0.4, x + 0.4, F + 0.77, z + 0.4);
    stool(c, x - 0.82, z);
    stool(c, x + 0.82, z);
    p.geo(M('glossy:#d32f2f'), cylG(0.025, 0.03, 0.15, 8), mat4(x - 0.05, F + 0.84, z));
    p.geo(M('glossy:#fbc02d'), cylG(0.025, 0.03, 0.15, 8), mat4(x + 0.05, F + 0.84, z));
  }
  // decoração das paredes
  furn(c, 'wall_clock', -W / 2 + T + 0.03, 1.2, Math.PI / 2, null, 3.3, false);
  furn(c, 'painting', W / 2 - T - 0.03, 2.7, -Math.PI / 2, { v: 1 }, 2.9, false);
  furn(c, 'painting', -W / 2 + T + 0.03, 3.7, Math.PI / 2, { v: 3 }, 2.9, false);
  furn(c, 'plant_big', -2.9, D / 2 - T - 0.9);
  furn(c, 'plant_big', 2.9, D / 2 - T - 0.9);
  decal(c, M('neon:ABERTO'), 1.5, 0.6, 3.6, 2.25, D / 2 - T + 0.11);
  // mesas de fora, com guarda-sol, afastadas da porta
  for (const [x, cor] of [[-5.3, '#e63946'], [5.3, '#ffd166']]) {
    const z = D / 2 + 1.5;
    const tg = new THREE.Group();
    tg.position.set(x, 0.15, z);
    c.g.add(tg);
    const tb = new Batch();
    tb.box(M('plastic:#e63946'), -0.5, 0.72, -0.5, 0.5, 0.76, 0.5);
    tb.box(M('metal:#999'), -0.04, 0, -0.04, 0.04, 0.72, 0.04);
    for (const [sx, sz] of [[-0.8, 0], [0.8, 0], [0, -0.8], [0, 0.8]]) { tb.box(M('plastic:#ffd166'), sx - 0.18, 0.42, sz - 0.18, sx + 0.18, 0.46, sz + 0.18); tb.box(M('metal:#999'), sx - 0.03, 0, sz - 0.03, sx + 0.03, 0.42, sz + 0.03); }
    tb.build(tg);
    c.col(x - 0.5, 0.15, z - 0.5, x + 0.5, 0.9, z + 0.5);
    const pole = new THREE.Mesh(cylG(0.03, 0.03, 2.2, 6), M('metal:#999'));
    pole.position.y = 1.1;
    tg.add(pole);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.5, 8), M('matte:' + cor));
    umb.position.y = 2.3;
    umb.castShadow = true;
    tg.add(umb);
  }
}

// ---------------------------------------------------------------- Games & Cia
function buildGames(c) {
  const { b, p, g, W, D, H, F, T } = c;
  const A = gamesAtlas();
  const back = -D / 2 + T;
  const neonP = M('glow:#b14dff'), neonC = M('glow:#28e0ff');
  // tiras de neon nas paredes
  for (const [mat, y] of [[neonP, H - 0.95], [neonC, F + 0.32]]) {
    b.box(mat, -W / 2 + T, y, back + 0.015, W / 2 - T, y + 0.05, back + 0.04);
    b.box(mat, -W / 2 + T, y, back, -W / 2 + T + 0.04, y + 0.05, D / 2 - T);
    b.box(mat, W / 2 - T - 0.04, y, back, W / 2 - T, y + 0.05, D / 2 - T);
  }
  // caminho iluminado no tapete
  p.box(rug('#5a48a0'), -1.8, F, back + 3, 1.8, F + 0.01, D / 2 - 2);
  for (const s of [-1, 1]) p.box(neonC, s * 1.8 - 0.03, F + 0.01, back + 3, s * 1.8 + 0.03, F + 0.02, D / 2 - 2);
  // telão atrás do balcão
  const tv = itemObject('tv_50');
  tv.scale.setScalar(3.2);
  place(c, tv, 0, F + 1.25, back + 0.06);
  tv.traverse(o => { if (o.userData && o.userData.screen) registerScreen({ mesh: o, kind: 'tv', on: true, tag: 'city' }); });
  decal(c, M('neon:GAMES'), 3.6, 1.4, -5.6, H - 2.2, back + 0.05);
  decal(c, M('neon:LEVEL UP'), 3.6, 1.4, 5.6, H - 2.2, back + 0.05);
  counter(c, 0, back + 1.75, 6, { wood: '#1a1626', label: 'Games & Cia — balcão de atendimento' });
  place(c, itemObject('console'), -1.6, 1.1, back + 2.1);
  place(c, itemObject('gamepad'), -1, 1.1, back + 2.3);
  place(c, itemObject('figure'), 1.8, 1.1, back + 2.1);
  place(c, itemObject('globe_lamp'), 2.3, 1.1, back + 2.1);
  // estantes de jogos nas duas paredes
  const games = [...Array(16).keys()];
  wallShelf(c, A, games, -1, back + 2.6, D / 2 - 5, { seed: 71, frame: 'matte:#3a2f5a', back: 'matte:#16121f', levels: 6, hgt: 2.6, depth: 0.4, wmin: 0.14, wmax: 0.17 });
  wallShelf(c, A, games, 1, back + 2.6, D / 2 - 5, { seed: 72, frame: 'matte:#3a2f5a', back: 'matte:#16121f', levels: 6, hgt: 2.6, depth: 0.4, wmin: 0.14, wmax: 0.17 });
  // ilha de consoles no meio
  for (const [x, z, seed] of [[-4.2, -1.6, 73], [4.2, -1.6, 74]]) {
    c.solid(M('iwall:#2f2650'), x - 1.3, F, z - 0.55, x + 1.3, F + 0.85, z + 0.55);
    b.box(neonP, x - 1.3, F + 0.84, z + 0.55, x + 1.3, F + 0.87, z + 0.565);
    b.box(M('iwall:#51448a'), x - 1.35, F + 0.85, z - 0.6, x + 1.35, F + 0.89, z + 0.6);
    const r = TX.rng(seed);
    for (let i = 0; i < 8; i++) pbox(p, A, Math.floor(r() * A.n), x - 1.25 + i * 0.32, F + 0.89, z - 0.02, x - 0.97 + i * 0.32, F + 1.25, z + 0.03, 'z+');
    place(c, itemObject('console'), x - 0.7, F + 0.89, z + 0.3);
    place(c, itemObject('gamepad'), x + 0.2, F + 0.89, z + 0.32);
    place(c, itemObject('gamepad'), x + 0.65, F + 0.89, z + 0.32, 0.5);
    priceTag(c, x < 0 ? 3 : 7, x, F + 0.45, z + 0.565);
  }
  // fliperamas
  const x0 = -W / 2 + T + 0.55;
  place(c, itemObject('arcade', { on: true }), x0, F, D / 2 - 3, Math.PI / 2);
  place(c, itemObject('arcade', { on: true }), x0, F, D / 2 - 4.1, Math.PI / 2);
  c.col(x0 - 0.4, F, D / 2 - 4.6, x0 + 0.4, F + 1.75, D / 2 - 2.5);
  c.in.traverse(o => { if (o.userData && o.userData.screen && o.userData.screen.arcade) registerScreen({ mesh: o, kind: 'arcade', on: true, tag: 'city' }); });
  // cantinho para testar os jogos
  const rx = W / 2 - T - 0.45;
  furn(c, 'tv_rack', rx, D / 2 - 3.6, -Math.PI / 2);
  const dt = itemObject('tv_50');
  place(c, dt, rx - 0.02, F + 0.5, D / 2 - 3.6, -Math.PI / 2);
  dt.traverse(o => { if (o.userData && o.userData.screen) registerScreen({ mesh: o, kind: 'tv', on: true, tag: 'city' }); });
  place(c, itemObject('console'), rx, F + 0.5, D / 2 - 2.9, -Math.PI / 2);
  p.box(rug('#7a3bc0'), rx - 3.2, F, D / 2 - 5.2, rx - 0.4, F + 0.012, D / 2 - 2);
  furn(c, 'bean_bag', rx - 2.4, D / 2 - 4.2, Math.PI / 2);
  furn(c, 'bean_bag', rx - 2.4, D / 2 - 3, Math.PI / 2);
  // cartazes
  for (let i = 0; i < 4; i++) poster(c, i, -W / 2 + T + 0.02, 3.6, back + 3.4 + i * 2.2, Math.PI / 2);
  for (let i = 0; i < 4; i++) poster(c, i + 2, W / 2 - T - 0.02, 3.6, back + 3.4 + i * 2.2, -Math.PI / 2);
  decal(c, M('poster:2'), 1.2, 1.7, -4.8, F + 1.9, D / 2 - T + 0.11);
  decal(c, M('poster:4'), 1.2, 1.7, 4.8, F + 1.9, D / 2 - T + 0.11);
  decal(c, M('neon:ABERTO'), 1.4, 0.55, -7, 2.3, D / 2 - T + 0.11);
}

// ---------------------------------------------------------------- Banco Nacional
function buildBank(c) {
  const { b, p, g, W, D, H, F, T } = c;
  const back = -D / 2 + T;
  // lambri de madeira nas paredes
  const wood = M('wood:#5d4029');
  b.box(wood, -W / 2 + T, F, back + 0.015, W / 2 - T, F + 1.4, back + 0.05);
  b.box(wood, -W / 2 + T, F, back, -W / 2 + T + 0.05, F + 1.4, D / 2 - T);
  b.box(wood, W / 2 - T - 0.05, F, back, W / 2 - T, F + 1.4, D / 2 - T);
  b.box(M('gold'), -W / 2 + T, F + 1.4, back + 0.015, W / 2 - T, F + 1.44, back + 0.06);
  // parede de marca e cofre
  decal(c, litMat(plateTex('Banco Nacional', 'SEU DINHEIRO EM BOAS MÃOS', '#14663a', '#ffe9a8', 1024, 200), 0.75), 10.5, 2, -3, H - 2.1, back + 0.03);
  const vz = back + 0.06;
  b.geo(M('glossy:#9aa1aa'), cylG(1.25, 1.25, 0.2, 32), mat4(7, F + 2.6, vz + 0.1, 1, 1, 1, 0, Math.PI / 2));
  b.geo(M('glossy:#c9ced6'), cylG(0.95, 0.95, 0.06, 32), mat4(7, F + 2.6, vz + 0.22, 1, 1, 1, 0, Math.PI / 2));
  b.geo(M('gold'), cylG(0.22, 0.22, 0.12, 20), mat4(7, F + 2.6, vz + 0.28, 1, 1, 1, 0, Math.PI / 2));
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; p.geo(M('gold'), boxG(0.86, 0.05, 0.05), new THREE.Matrix4().compose(new THREE.Vector3(7, F + 2.6, vz + 0.34), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, a)), new THREE.Vector3(1, 1, 1))); }
  // balcão com três guichês de vidro
  const cz = back + 2.6;
  c.solid(M('wood:#5d4029'), -9, F, cz, 9, 1.04, cz + 0.8);
  b.box(M('marble'), -9.05, 1.04, cz - 0.05, 9.05, 1.1, cz + 0.85);
  b.box(M('matte:#1f8a4c'), -9, 0.34, cz + 0.8, 9, 0.8, cz + 0.812);
  for (const [n, x] of [[1, -6], [2, 0], [3, 6]]) {
    // vidro em cima do balcão, com divisórias
    b.box(M('glass'), x - 2.6, 1.1, cz + 0.3, x + 2.6, 2.4, cz + 0.34);
    for (const s of [-1, 1]) b.box(M('wood:#3e2a1a'), x + s * 2.6 - 0.05, 1.1, cz, x + s * 2.6 + 0.05, 2.45, cz + 0.8);
    b.box(M('wood:#3e2a1a'), x - 2.65, 2.4, cz, x + 2.65, 2.55, cz + 0.8);
    decal(c, litMat(plateTex(`CAIXA ${n}`, '', '#1f8a4c', '#fff', 256, 80), 0.85), 1.6, 0.5, x, 2.85, cz + 0.8);
    b.box(M('matte:#1d1f24'), x + 0.6, 1.1, cz + 0.06, x + 1.1, 1.42, cz + 0.1);
    addClerk(c, x, cz - 0.7, 0, n);
    proxy(g, x - 2.5, F, cz - 0.2, x + 2.5, 1.5, cz + 1.3, { kind: 'shop', shop: c.def.shop, label: `Banco Nacional — caixa ${n}` });
  }
  furn(c, 'wall_clock', 4, back + 0.05, 0, null, 3.4, false);
  // tapete verde e fila com cordas
  p.box(rug('#1f8a4c'), -2.2, F, cz + 1.1, 2.2, F + 0.012, D / 2 - 2);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = cz + 1.7 + k * 1.9, x = s * 2.4;
      b.geo(M('chrome'), cylG(0.035, 0.035, 0.95, 10), mat4(x, F + 0.475, z));
      b.geo(M('chrome'), cylG(0.15, 0.17, 0.05, 14), mat4(x, F + 0.025, z));
      b.geo(M('gold'), icoG(0.05, 1), mat4(x, F + 0.98, z));
      c.col(x - 0.09, F, z - 0.09, x + 0.09, F + 1, z + 0.09);
      if (k < 3) p.box(M('leather:#8a1c1c'), x - 0.02, F + 0.76, z, x + 0.02, F + 0.86, z + 1.9);
    }
  }
  // colunas de mármore
  for (const x of [-8, 8]) {
    c.solid(M('marble'), x - 0.4, F, 1.5 - 0.4, x + 0.4, H, 1.5 + 0.4);
    b.box(M('gold'), x - 0.45, H - 0.5, 1.05, x + 0.45, H - 0.42, 1.95);
    b.box(M('gold'), x - 0.45, F + 0.1, 1.05, x + 0.45, F + 0.18, 1.95);
  }
  // espera com bancos, mesinha e plantas
  for (const z of [4, 6.2]) furn(c, 'sofa_2', -W / 2 + T + 1, z, Math.PI / 2);
  furn(c, 'table_coffee', -W / 2 + T + 2.2, 5.1, Math.PI / 2);
  furn(c, 'plant_big', -W / 2 + T + 0.7, 8.2);
  furn(c, 'plant_big', W / 2 - T - 0.7, 8.2);
  furn(c, 'plant_big', -W / 2 + T + 0.7, 2.4);
  // caixas eletrônicos dentro da agência
  for (const z of [3.2, 5.2]) {
    const ax = W / 2 - T - 0.4;
    const atm = new THREE.Group();
    atm.position.set(ax, F, z);
    atm.rotation.y = -Math.PI / 2;
    g.add(atm);
    const ab = new Batch();
    ab.box(M('metal:#7d8794'), -0.4, 0, -0.35, 0.4, 1.8, 0.35);
    ab.box(M('glow:#4dabf7'), -0.25, 1.15, 0.351, 0.25, 1.5, 0.36);
    ab.box(M('matte:#1d1f24'), -0.25, 0.85, 0.351, 0.25, 1.05, 0.38);
    ab.box(M('matte:#1f8a4c'), -0.42, 1.8, -0.37, 0.42, 2, 0.37);
    ab.build(atm);
    c.col(ax - 0.35, F, z - 0.4, ax + 0.35, F + 2, z + 0.4);
    proxy(atm, -0.45, 0, -0.4, 0.45, 2, 0.6, { kind: 'atm', label: 'Caixa eletrônico' });
  }
  // caixa 24 horas do lado de fora
  const ox = -Math.min(W / 2 - 2, 6) - 1.4;
  const atm = new THREE.Group();
  atm.position.set(ox, 0.15, D / 2 + 0.45);
  g.add(atm);
  const ab = new Batch();
  ab.box(M('metal:#7d8794'), -0.4, 0, -0.35, 0.4, 1.8, 0.35);
  ab.box(M('glow:#4dabf7'), -0.25, 1.15, 0.351, 0.25, 1.5, 0.36);
  ab.box(M('matte:#1d1f24'), -0.25, 0.85, 0.351, 0.25, 1.05, 0.38);
  ab.box(M('matte:#1f8a4c'), -0.42, 1.8, -0.37, 0.42, 2, 0.37);
  ab.build(atm);
  c.col(ox - 0.4, 0.15, D / 2 + 0.1, ox + 0.4, 2, D / 2 + 0.8);
  proxy(atm, -0.45, 0, -0.4, 0.45, 2, 0.6, { kind: 'atm', label: 'Caixa eletrônico 24h' });
}

// ---------------------------------------------------------------- Lar Doce Lar
function houseCard(i) {
  const hs = [['Kitnet', 'Grátis', '#d9e7ef', '#b5503c'], ['Casa Pequena', 'R$ 25 mil', '#cfe6d0', '#7a4a2b'], ['Casa Grande', 'R$ 150 mil', '#f3e3c4', '#a0643a'], ['Mansão', 'R$ 750 mil', '#d7dcf5', '#37474f']][i % 4];
  return paint(256, 300, (x, W, H) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = hs[2]; x.fillRect(10, 10, W - 20, 190);
    x.fillStyle = '#6fa96b'; x.fillRect(10, 160, W - 20, 40);
    const s = 0.7 + i * 0.1, cx = W / 2, by = 170;
    x.fillStyle = '#f7f3ea'; x.fillRect(cx - 70 * s, by - 80 * s, 140 * s, 80 * s);
    x.fillStyle = hs[3]; x.beginPath(); x.moveTo(cx - 84 * s, by - 80 * s); x.lineTo(cx, by - 135 * s); x.lineTo(cx + 84 * s, by - 80 * s); x.fill();
    x.fillStyle = '#5b3a23'; x.fillRect(cx - 12 * s, by - 44 * s, 24 * s, 44 * s);
    x.fillStyle = '#9fd0ea'; x.fillRect(cx - 54 * s, by - 62 * s, 26 * s, 24 * s); x.fillRect(cx + 28 * s, by - 62 * s, 26 * s, 24 * s);
    x.fillStyle = '#16181d'; x.textAlign = 'center'; fit(x, hs[0], W * 0.9, 800, 26); x.fillText(hs[0], W / 2, 236);
    x.fillStyle = '#00806f'; fit(x, hs[1], W * 0.9, 900, 30); x.fillText(hs[1], W / 2, 278);
  });
}

function miniHouse(c, x, z, s, wall, roof) {
  const { b, F } = c;
  const y = F + 0.92;
  b.box(M('plastic:' + wall), x - 0.2 * s, y, z - 0.16 * s, x + 0.2 * s, y + 0.22 * s, z + 0.16 * s);
  b.geo(M('plastic:' + roof), new THREE.ConeGeometry(0.31 * s, 0.17 * s, 4), mat4(x, y + 0.305 * s, z, 1, 1, 0.82, Math.PI / 4));
}

function buildOffice(c) {
  const { b, p, W, D, H, F, T } = c;
  const back = -D / 2 + T;
  // parede de marca e balcão
  b.box(M('matte:#007d6c'), -5, F, back + 0.015, 5, H - 0.72, back + 0.05);
  decal(c, litMat(plateTex('Lar Doce Lar', 'IMÓVEIS E REFORMAS', '#007d6c', '#fff', 1024, 256), 0.75), 7, 1.75, 0, H - 1.9, back + 0.06);
  counter(c, 0, back + 1.7, 6, { wood: '#a0764a', label: 'Lar Doce Lar — atendimento' });
  place(c, itemObject('lamp_table', { on: true }), -2.4, 1.1, back + 2.1);
  furn(c, 'plant_small', 2.5, back + 2.05, 0, null, 1.1, false);
  // mural de imóveis na parede esquerda
  const lx = -W / 2 + T + 0.02;
  b.box(M('wood:#8a6a48'), lx - 0.01, F + 1.05, -5.6, lx + 0.03, F + 3.15, 2.8);
  b.box(M('matte:#f0e7d5'), lx + 0.03, F + 1.12, -5.5, lx + 0.045, F + 3.08, 2.7);
  for (let i = 0; i < 4; i++) decal(c, litMat(houseCard(i), 0.3), 1.45, 1.7, lx + 0.055, F + 2.1, -4.5 + i * 2.05, Math.PI / 2);
  decal(c, litMat(plateTex('ENCONTRE SEU LAR', '', '#00a08a', '#fff', 512, 80), 0.7), 5, 0.62, lx + 0.03, F + 3.55, -1.4, Math.PI / 2);
  // amostras de tinta e piso na parede direita
  const rx = W / 2 - T - 0.02;
  const swatches = paint(512, 380, (x, w, h) => {
    x.fillStyle = '#fbf8f1'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#16181d'; x.font = '900 34px Segoe UI, Arial'; x.textAlign = 'center'; x.fillText('REFORMAS: TINTAS E PISOS', w / 2, 40);
    const cols = ['#e8e1d4', '#c7dbe6', '#d9e8cf', '#f1d7c8', '#d4cdea', '#f3e29f', '#8fb1c9', '#a6c48a', '#d98f6f', '#8f7ab8', '#555b66', '#2d3540'];
    cols.forEach((col, i) => { x.fillStyle = col; x.fillRect(22 + (i % 6) * 80, 62 + Math.floor(i / 6) * 76, 70, 66); });
    ['#c79a68', '#8a5a33', '#d7d0c4', '#a3a7ad', '#5a5e68', '#ece6da'].forEach((col, i) => {
      x.fillStyle = col; x.fillRect(22 + i * 80, 228, 70, 130);
      x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2;
      for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(22 + i * 80, 228 + k * 32); x.lineTo(92 + i * 80, 228 + k * 32); x.stroke(); }
    });
  });
  decal(c, litMat(swatches, 0.3), 6, 4.45 * 0.8, rx, F + 2.25, -1.6, -Math.PI / 2);
  // maquete de bairro
  c.solid(M('wood:#7a5236'), -6.4, F, -0.5, -3, F + 0.86, 1.7);
  b.box(M('hedge'), -6.35, F + 0.86, -0.45, -3.05, F + 0.92, 1.65);
  [[-5.8, 0, 1.1, '#f7f3ea', '#b5503c'], [-4.9, 0.8, 1.4, '#f3e3c4', '#a0643a'], [-3.8, 0.1, 1.7, '#d7dcf5', '#37474f'], [-5.5, 1.2, 0.9, '#cfe6d0', '#7a4a2b']].forEach(([x, z, s, w, r]) => miniHouse(c, x, z, s, w, r));
  // mesas dos corretores
  for (const [x, z] of [[4.8, -1.8], [4.8, 2]]) {
    furn(c, 'table_dining', x, z);
    furn(c, 'chair_office', x, z - 0.95);
    furn(c, 'chair_plastic', x - 0.5, z + 0.95, Math.PI);
    furn(c, 'chair_plastic', x + 0.5, z + 0.95, Math.PI);
    const m = itemObject('mon_22');
    place(c, m, x - 0.1, F + 0.76, z - 0.15);
    place(c, itemObject('lamp_table', { on: true }), x + 0.5, F + 0.76, z - 0.1);
  }
  // sala de espera junto à janela
  p.box(rug('#8fb1a9'), -9.6, F, 4, -4.2, F + 0.012, 7.6);
  furn(c, 'sofa_2', -W / 2 + T + 1, 5.7, Math.PI / 2);
  furn(c, 'armchair', -7, 7, Math.PI);
  furn(c, 'table_coffee', -8.2, 5.5, Math.PI / 2);
  furn(c, 'lamp_floor', -W / 2 + T + 0.5, 4.2, 0, { on: true });
  furn(c, 'plant_big', W / 2 - T - 0.7, 6.8);
  furn(c, 'plant_big', 3.3, 7);
  furn(c, 'plant_big', -3.3, 7.2);
  // na vidraça, os anúncios voltados para a rua
  for (const [x, i] of [[-7.5, 2], [7.5, 3]]) decal(c, litMat(houseCard(i), 0.35), 1.5, 1.76, x, 1.95, D / 2 - T + 0.11);
}

// ---------------------------------------------------------------- CasaDecor
function roomBack(c, x0, z0, x1, z1, color) {
  const { b, F } = c;
  c.solid(M('iwall:' + color), x0, F, z0, x1, F + 3.1, z1);
  const horiz = x1 - x0 > z1 - z0;
  if (horiz) b.box(M('wood:#6b4a2b'), x0, F + 3.1, z0 - 0.02, x1, F + 3.18, z1 + 0.02);
  else b.box(M('wood:#6b4a2b'), x0 - 0.02, F + 3.1, z0, x1 + 0.02, F + 3.18, z1);
}

function buildDecor(c) {
  const { b, p, W, D, H, F, T } = c;
  const back = -D / 2 + T;
  const wx = W / 2 - T;
  // parede de marca e balcão ao fundo
  b.box(M('wood:#6b4a2b'), -6, F, back + 0.015, 6, H - 0.72, back + 0.05);
  decal(c, litMat(plateTex('CasaDecor', 'MÓVEIS & DECORAÇÃO', '#6b4a2b', '#f7e7cf', 1024, 256), 0.7), 8, 2, 0, H - 2.1, back + 0.06);
  counter(c, 0, back + 1.7, 6, { wood: '#a0764a', label: 'CasaDecor — atendimento' });
  furn(c, 'lamp_table', 2.3, back + 2.05, 0, { on: true }, 1.1, false);
  furn(c, 'plant_small', -2.5, back + 2.05, 0, null, 1.1, false);
  furn(c, 'shelf_books', -4.6, back + 0.25);
  furn(c, 'shelf_figures', 4.6, back + 0.25);
  // ---- sala de estar (esquerda, ao fundo)
  roomBack(c, -wx, -6.2, -wx + 8.6, -6, '#7f9c8a');
  roomBack(c, -wx + 8.4, -6, -wx + 8.6, -2.2, '#7f9c8a');
  p.box(rug('#c9b18f'), -wx + 1.4, F, -4.8, -wx + 7, F + 0.012, -0.6);
  furn(c, 'sofa_big', -wx + 4.2, -5.3);
  furn(c, 'table_coffee', -wx + 4.2, -3.2);
  furn(c, 'armchair', -wx + 1.2, -3.2, Math.PI / 2);
  furn(c, 'lamp_floor', -wx + 0.7, -5.3, 0, { on: true });
  furn(c, 'tv_rack', -wx + 4.2, -0.7, Math.PI);
  const tv = itemObject('tv_50');
  place(c, tv, -wx + 4.2, F + 0.5, -0.7, Math.PI);
  furn(c, 'plant_big', -wx + 7.4, -5.2);
  furn(c, 'painting', -wx + 4.2, -5.98, 0, { v: 0 }, 2.15, false);
  priceTag(c, 5, -wx + 5.7, F + 0.5, -4.85);
  // ---- escritório (esquerda, na frente)
  roomBack(c, -wx, 2.2, -wx + 8.6, 2.4, '#3e5168');
  p.box(rug('#55657d'), -wx + 1.2, F, 2.6, -wx + 6.8, F + 0.012, 7);
  furn(c, 'desk_gamer', -wx + 3.8, 3);
  furn(c, 'chair_gamer', -wx + 3.8, 3.95, Math.PI);
  const dm = itemObject('mon_27');
  place(c, dm, -wx + 3.8, F + 0.75, 2.85);
  screenOn(dm);
  furn(c, 'shelf_books', -wx + 0.55, 3.4, Math.PI / 2);
  furn(c, 'shelf_figures', -wx + 0.55, 5, Math.PI / 2);
  furn(c, 'poster_game', -wx + 2.4, 2.42, 0, { v: 1 }, 2, false);
  furn(c, 'poster_game', -wx + 5.2, 2.42, 0, { v: 2 }, 2, false);
  furn(c, 'neon_live', -wx + 3.8, 2.42, 0, null, 2.5, false);
  // ---- quarto (direita, ao fundo)
  roomBack(c, wx - 8.6, -6.2, wx, -6, '#c9a79c');
  roomBack(c, wx - 8.6, -6, wx - 8.4, -2.2, '#c9a79c');
  p.box(rug('#e4d6c3'), wx - 7, F, -5.6, wx - 1.4, F + 0.012, -1);
  furn(c, 'bed_double', wx - 4.2, -4.8);
  furn(c, 'nightstand', wx - 5.4, -5.7);
  furn(c, 'nightstand', wx - 3, -5.7);
  furn(c, 'lamp_table', wx - 5.4, -5.7, 0, { on: true }, F + 0.55, false);
  furn(c, 'lamp_table', wx - 3, -5.7, 0, { on: true }, F + 0.55, false);
  furn(c, 'wardrobe', wx - 0.5, -3.4, -Math.PI / 2);
  furn(c, 'chest', wx - 4.2, -2.9);
  furn(c, 'painting', wx - 4.2, -5.98, 0, { v: 2 }, 2.2, false);
  furn(c, 'plant_big', wx - 7.4, -5.2);
  priceTag(c, 4, wx - 2.4, F + 0.5, -3.72);
  // ---- jardim de inverno (direita, na frente)
  roomBack(c, wx - 8.6, 2.2, wx, 2.4, '#d9c98f');
  p.box(rug('#7f9c5a'), wx - 7.2, F, 2.6, wx - 0.6, F + 0.012, 7.4);
  furn(c, 'armchair', wx - 5.6, 3.3);
  furn(c, 'armchair', wx - 3.4, 3.3);
  furn(c, 'table_coffee', wx - 4.5, 4.7);
  furn(c, 'aquarium', wx - 0.6, 3.5, -Math.PI / 2, null, F + 0.5, false);
  c.solid(M('wood:#6b4a2b'), wx - 0.85, F, 3, wx - 0.35, F + 0.5, 4);
  for (const [x, z, id] of [[wx - 7, 3, 'plant_big'], [wx - 1.5, 6.6, 'plant_big'], [wx - 3, 6.8, 'plant_big'], [wx - 6.4, 6.7, 'plant_big']]) furn(c, id, x, z);
  furn(c, 'bonsai', wx - 4.5, 4.7, 0, null, F + 0.42, false);
  furn(c, 'painting', wx - 4.5, 2.42, 0, { v: 3 }, 2.1, false);
  // ---- no meio: mesas com pequenos objetos e tapetes enrolados
  for (const [x, z, a, bb, cc] of [[-1.8, -0.5, 'lamp_table', 'plant_small', 'globe_lamp'], [1.8, -0.5, 'bonsai', 'figure', 'coffee_maker']]) {
    c.solid(M('wood:#c9a173'), x - 1, F, z - 0.6, x + 1, F + 0.78, z + 0.6);
    b.box(M('wood:#8a6a48'), x - 1.04, F + 0.78, z - 0.64, x + 1.04, F + 0.82, z + 0.64);
    place(c, itemObject(a, a === 'lamp_table' ? { on: true } : null), x - 0.6, F + 0.82, z);
    place(c, itemObject(bb), x, F + 0.82, z);
    place(c, itemObject(cc), x + 0.6, F + 0.82, z);
    priceTag(c, 1, x, F + 0.42, z + 0.61);
  }
  // ---- sala de jantar e vitrine de cadeiras, formando o corredor central
  p.box(rug('#b08d63'), -6, F, 1.2, -2.6, F + 0.012, 5);
  furn(c, 'table_dining', -4.3, 3.1, Math.PI / 2);
  for (const [dx, dz, r] of [[-0.75, -0.45, Math.PI / 2], [-0.75, 0.45, Math.PI / 2], [0.75, -0.45, -Math.PI / 2], [0.75, 0.45, -Math.PI / 2]]) furn(c, 'chair_plastic', -4.3 + dx, 3.1 + dz, r);
  place(c, itemObject('plant_small'), -4.3, F + 0.76, 3.1);
  for (const [z, id] of [[1.5, 'chair_office'], [3.1, 'chair_gamer'], [4.7, 'chair_ergo']]) {
    b.geo(M('wood:#c9a173'), cylG(0.6, 0.62, 0.1, 24), mat4(4.2, F + 0.05, z));
    furn(c, id, 4.2, z, -Math.PI / 2, null, F + 0.1);
    priceTag(c, id === 'chair_office' ? 2 : 3, 3.56, F + 0.06, z, -Math.PI / 2);
  }
  for (const [x, z, v, ry] of [[-wx + 0.02, -1.4, 1, Math.PI / 2], [wx - 0.02, -1.4, 2, -Math.PI / 2], [-wx + 0.02, 8.8, 0, Math.PI / 2], [wx - 0.02, 8.8, 3, -Math.PI / 2]]) {
    decal(c, M('wood:#6b4a2b'), 1.7, 1.3, x + (ry > 0 ? 0.01 : -0.01), 2.8, z, ry);
    decal(c, M('painting:' + v), 1.55, 1.15, x + (ry > 0 ? 0.02 : -0.02), 2.8, z, ry);
  }
  // rolos de tapete no canto
  ['#b5503c', '#3f6d8a', '#c79a44', '#6a8f5d'].forEach((col, i) => {
    b.geo(M('carpet:' + col), cylG(0.16, 0.16, 2.2, 12), mat4(-wx + 0.45 + i * 0.36, F + 1.1, D / 2 - T - 2.2));
  });
  c.col(-wx + 0.25, F, D / 2 - T - 2.45, -wx + 1.75, F + 2.2, D / 2 - T - 1.95);
  furn(c, 'plant_big', 3.2, D / 2 - T - 1.2);
  furn(c, 'plant_big', -3.2, D / 2 - T - 1.2);
}

// ---------------------------------------------------------------- AutoShow
const spinners = [];
const interiors = [];
let lodAt = -1;
export function shopMovers() { return spinners.map(s => s.car); }

export function animateShops(t) {
  for (const s of spinners) s.car.rotation.y = s.base + t * 0.12;
  if (t - lodAt < 0.35 || !G.camera) return;
  lodAt = t;
  const p = G.camera.position;
  for (const i of interiors) i.o.visible = Math.hypot(p.x - i.x, p.z - i.z) < i.r;
}

function carPoster(type, color) {
  return paint(512, 288, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, color); g.addColorStop(1, '#0b0c10');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.beginPath();
    x.moveTo(60, 190); x.lineTo(120, 190); x.lineTo(180, 130); x.lineTo(320, 130); x.lineTo(400, 180); x.lineTo(460, 190); x.lineTo(460, 215); x.lineTo(60, 215);
    x.closePath(); x.fill();
    x.fillStyle = '#111';
    x.beginPath(); x.arc(150, 216, 26, 0, 7); x.arc(372, 216, 26, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = '900 40px Segoe UI, Arial'; x.textAlign = 'center'; x.fillText(type, W / 2, 62);
  });
}

function buildCars(c) {
  const { b, p, g, W, D, H, F, T } = c;
  const back = -D / 2 + T;
  // luzes vermelhas em volta do salão
  const red = M('glow:#ff3b3b');
  b.box(red, -W / 2 + T, H - 0.9, back + 0.015, W / 2 - T, H - 0.84, back + 0.04);
  b.box(red, -W / 2 + T, H - 0.9, back, -W / 2 + T + 0.03, H - 0.84, D / 2 - T);
  b.box(red, W / 2 - T - 0.03, H - 0.9, back, W / 2 - T, H - 0.84, D / 2 - T);
  // marca e balcão
  decal(c, litMat(plateTex('AutoShow', 'VEÍCULOS NOVOS', '#a81616', '#fff', 1024, 256), 0.85), 7.5, 1.9, 0, H - 2.2, back + 0.03);
  counter(c, 0, back + 1.6, 5.4, { wood: '#1a1d24', top: 'metal:#d7dbe0', label: 'AutoShow — vendedor' });
  place(c, itemObject('mon_24'), -1.7, 1.1, back + 1.95);
  // cartazes dos modelos
  decal(c, litMat(carPoster('ESPORTIVO GT', '#7a1414'), 0.55), 4.2, 2.36, -10, 3.1, back + 0.03);
  decal(c, litMat(carPoster('HIPERCARRO', '#8a6a00'), 0.55), 4.2, 2.36, 10, 3.1, back + 0.03);
  decal(c, litMat(carPoster('SUV FAMÍLIA', '#14401c'), 0.55), 3.6, 2.03, -W / 2 + T + 0.03, 3.2, 0, Math.PI / 2);
  decal(c, litMat(carPoster('POPULAR 0 KM', '#123a66'), 0.55), 3.6, 2.03, W / 2 - T - 0.03, 3.2, 0, -Math.PI / 2);
  // carros em plataformas giratórias, deixando o caminho da porta livre
  const show = [['gt', '#d32f2f', -9.6, 3.1, 0.6], ['hyper', '#ffb300', 9.6, 3.1, -0.6], ['suv', '#78909c', -9.6, -3.1, 2.4], ['popular', '#1565c0', 9.6, -3.1, 3.8]];
  for (const [type, color, x, z, base] of show) {
    b.geo(M('iwall:#c9ced6'), cylG(2.9, 3, 0.12, 40), mat4(x, F + 0.06, z));
    b.geo(red, cylG(3.03, 3.03, 0.03, 40), mat4(x, F + 0.02, z));
    const car = createCar(type, color);
    car.position.set(x, F + 0.12, z);
    car.rotation.y = base;
    c.in.add(car);
    spinners.push({ car, base });
    c.col(x - 2.2, F, z - 2.2, x + 2.2, F + 1.5, z + 2.2);
    decal(c, litMat(plateTex(`R$ ${{ gt: '180 mil', hyper: '900 mil', suv: '95 mil', popular: '38 mil' }[type]}`, '', '#16181d', '#ffd166', 256, 80), 0.8), 1.3, 0.4, x, F + 2.5, z);
    p.box(M('matte:#16181d'), x - 0.02, F + 0.12, z - 0.02, x + 0.02, F + 2.3, z + 0.02);
  }
  // caminho até o balcão
  p.box(rug('#a81616', 0.6), -1.9, F, back + 3, 1.9, F + 0.012, D / 2 - 2);
  // mesa de negociação e pneus
  furn(c, 'sofa_2', -4.6, back + 1.1);
  furn(c, 'plant_big', -6.2, back + 0.9);
  furn(c, 'plant_big', 6.4, back + 0.9);
  const tx = 4.6, tz = back + 0.9;
  c.col(tx - 0.8, F, tz - 0.5, tx + 0.8, F + 1.6, tz + 0.5);
  for (let i = 0; i < 3; i++) {
    b.geo(M('rubber'), cylG(0.34, 0.34, 0.24, 18), mat4(tx - 0.5 + i * 0.5, F + 0.34, tz, 1, 1, 1, 0, Math.PI / 2));
    b.geo(M('chrome'), cylG(0.17, 0.17, 0.25, 12), mat4(tx - 0.5 + i * 0.5, F + 0.34, tz, 1, 1, 1, 0, Math.PI / 2));
    b.geo(M('rubber'), cylG(0.34, 0.34, 0.24, 18), mat4(tx - 0.5 + i * 0.5, F + 1.05, tz, 1, 1, 1, 0, Math.PI / 2));
    b.geo(M('chrome'), cylG(0.17, 0.17, 0.25, 12), mat4(tx - 0.5 + i * 0.5, F + 1.05, tz, 1, 1, 1, 0, Math.PI / 2));
  }
  b.box(M('metal:#8d939c'), tx - 0.8, F + 0.67, tz - 0.2, tx + 0.8, F + 0.72, tz + 0.2);
  hangSign(c, 'ZERO KM', 0, 1.6, '#a81616', { w: 3 });
}

// ---------------------------------------------------------------- sede do StreamHub
function buildTower(root, def) {
  const W = def.x1 - def.x0, D = def.z1 - def.z0, H = def.h;
  const cx = (def.x0 + def.x1) / 2, cz = (def.z0 + def.z1) / 2;
  const rot = def.front === 's' ? 0 : Math.PI;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  g.rotation.y = rot;
  root.add(g);
  const b = new Batch();
  const col = (x0, y0, z0, x1, y1, z1) => addBox(toWorld(x0, y0, z0, x1, y1, z1, cx, cz, rot));
  const c = TX.canvas(256, 512), x = c.getContext('2d'), r = TX.rng(9);
  x.fillStyle = '#26303d'; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) {
    x.fillStyle = r() < 0.55 ? '#ffe8b0' : '#1b2633';
    x.fillRect(i * 32 + 3, j * 32 + 4, 26, 24);
  }
  const em = TX.toTex(c);
  const cm = TX.canvas(256, 512).getContext('2d');
  cm.fillStyle = '#5d7d9a'; cm.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) { cm.fillStyle = '#8fb3cf'; cm.fillRect(i * 32 + 3, j * 32 + 4, 26, 24); }
  const mat = new THREE.MeshStandardMaterial({ map: TX.toTex(cm.canvas), emissive: '#ffffff', emissiveMap: em, emissiveIntensity: 0.1, roughness: 0.2, metalness: 0.4 });
  mat.userData.uvScale = 8;
  G.towerMat = mat;
  b.box(M('concrete:#bfc7d1'), -W / 2, -0.1, -D / 2, W / 2, 4.5, D / 2);
  b.box(mat, -W / 2 + 0.5, 4.5, -D / 2 + 0.5, W / 2 - 0.5, H, D / 2 - 0.5);
  b.box(M('matte:#2a2f38'), -W / 2, H, -D / 2, W / 2, H + 0.6, D / 2);
  b.box(M('glass'), -6, 0.2, D / 2, 6, 4.2, D / 2 + 0.1);
  col(-W / 2, 0, -D / 2, W / 2, H, D / 2);
  const scr = new THREE.Mesh(planeG(14, 7.9), M('screenoff'));
  scr.position.set(0, 14, D / 2 + 0.05);
  g.add(scr);
  bigScreen(scr, 448, 252, 0.1, drawTower);
  const logoT = TX.toTex(TX.sign('StreamHub', 'SEDE OFICIAL', '#9146ff', { w: 1024, h: 256 }), { repeat: false });
  const logoM = new THREE.MeshStandardMaterial({ map: logoT, emissive: '#ffffff', emissiveMap: logoT, emissiveIntensity: 0.55, roughness: 0.5 });
  G.glowMats.push(logoM);
  const logo = new THREE.Mesh(planeG(16, 4), logoM);
  logo.position.set(0, H - 3, D / 2 + 0.05);
  g.add(logo);
  b.build(g);
}

// ---------------------------------------------------------------- montagem
const BUILD = { tech: buildTech, market: buildMarket, snack: buildSnack, games: buildGames, bank: buildBank, office: buildOffice, decor: buildDecor, cars: buildCars };

export function buildShop(root, def) {
  if (def.kind === 'tower') { buildTower(root, def); return; }
  const c = shell(root, def);
  BUILD[def.kind](c);
  c.sb.build(c.g);
  // o que fica dentro da loja está sempre embaixo do teto: não precisa projetar sombra do sol
  c.b.build(c.in, { cast: false });
  // produtos pequenos não fazem sombra: o interior fica muito mais leve
  c.p.build(c.in, { cast: false });
  interiors.push({ o: c.in, x: c.cx, z: c.cz, r: Math.max(c.W, c.D) / 2 + 32 });
}
