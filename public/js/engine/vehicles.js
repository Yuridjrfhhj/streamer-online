// Modelos de veículos (frente em +z, origem no chão no centro).
// Os carros têm a carroceria desenhada de perfil, cabine com vidros de verdade e banco para o motorista.
import * as THREE from 'three';
import { M } from './mats.js';
import { rboxG, cylG, boxG, torusG, mergeModel } from './geo.js';

// wb: entre-eixos; wr: raio da roda; clr: altura do fundo; belt: linha da janela; roof: teto
// cowl/rf/rr/back: pé do para-brisa, frente e fundo do teto e pé do vidro traseiro (em z)
const DIMS = {
  popular: { w: 1.7, l: 3.8, wb: 2.4, wr: 0.31, clr: 0.2, nose: 0.62, hood: 0.84, belt: 0.92, roof: 1.46, deck: 0.92, tail: 0.62, cw: 1.44, cowl: 0.72, rf: 0.12, rr: -1.22, back: -1.62 },
  hatch: { w: 1.76, l: 4.0, wb: 2.5, wr: 0.33, clr: 0.17, nose: 0.56, hood: 0.78, belt: 0.86, roof: 1.36, deck: 0.92, tail: 0.6, cw: 1.46, cowl: 0.68, rf: 0.04, rr: -1.2, back: -1.74, spoiler: true },
  suv: { w: 1.92, l: 4.5, wb: 2.75, wr: 0.4, clr: 0.34, nose: 0.86, hood: 1.08, belt: 1.14, roof: 1.76, deck: 1.16, tail: 0.84, cw: 1.68, cowl: 0.95, rf: 0.44, rr: -1.86, back: -2.08, rails: true },
  gt: { w: 1.96, l: 4.5, wb: 2.6, wr: 0.36, clr: 0.13, nose: 0.42, hood: 0.72, belt: 0.76, roof: 1.17, deck: 0.82, tail: 0.68, cw: 1.42, cowl: 0.42, rf: -0.28, rr: -0.92, back: -1.9, spoiler: true },
  hyper: { w: 2.02, l: 4.6, wb: 2.7, wr: 0.36, clr: 0.1, nose: 0.34, hood: 0.6, belt: 0.66, roof: 1.08, deck: 0.74, tail: 0.72, cw: 1.34, cowl: 1.0, rf: 0.2, rr: -0.5, back: -1.72, wing: true },
};

function part(g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

// roda: pneu + aro com raios (o que gira são os filhos do grupo)
const wheelCache = new Map();
function wheelGeos(r, w) {
  const key = `${r}_${w}`;
  if (!wheelCache.has(key)) {
    const b = new THREE.Group();
    part(b, cylG(r * 0.66, r * 0.66, w * 0.3, 16), null, 0, 0, 0, 0, 0, Math.PI / 2);
    const out = w / 2 + 0.002;
    for (const s of [-1, 1]) {
      part(b, cylG(r * 0.2, r * 0.2, 0.02, 10), null, s * out, 0, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        part(b, boxG(0.02, r * 0.56, r * 0.16), null, s * out, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, a);
      }
      part(b, torusG(r * 0.66, r * 0.05, 6, 22), null, s * (w / 2 - 0.01), 0, 0, 0, Math.PI / 2);
    }
    b.updateMatrixWorld(true);
    const list = [];
    b.traverse(o => {
      if (!o.isMesh) return;
      const gg = o.geometry.clone().applyMatrix4(o.matrixWorld);
      list.push(gg.index ? gg.toNonIndexed() : gg);
    });
    wheelCache.set(key, { rim: mergeNonIndexed(list), tire: cylG(r, r, w, 20) });
  }
  return wheelCache.get(key);
}
function mergeNonIndexed(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let at = 0;
  for (const g of list) { pos.set(g.attributes.position.array, at * 3); nor.set(g.attributes.normal.array, at * 3); at += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.userData.cached = true;
  return out;
}
function wheel(g, x, y, z, r, w) {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);
  const G = wheelGeos(r, w);
  part(wg, G.tire, M('rubber'), 0, 0, 0, 0, 0, Math.PI / 2);
  part(wg, G.rim, M('chrome'), 0, 0, 0);
  g.add(wg);
  return wg;
}

// sólido a partir de um desenho de perfil: x do desenho vira z (frente), y continua sendo a altura
function extrude(shape, width, bevel = 0.04) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, steps: 1, curveSegments: 10,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function bodyShape(D) {
  const L = D.l / 2, ax = D.wb / 2, R = D.wr + 0.05;
  const off = Math.asin(Math.max(-1, Math.min(1, (D.clr - D.wr) / R)));
  const s = new THREE.Shape();
  s.moveTo(-L + 0.16, D.clr);
  s.absarc(-ax, D.wr, R, Math.PI - off, off, true);
  s.absarc(ax, D.wr, R, Math.PI - off, off, true);
  s.lineTo(L - 0.14, D.clr);
  s.quadraticCurveTo(L, D.clr + 0.02, L, D.clr + (D.nose - D.clr) * 0.55);
  s.quadraticCurveTo(L, D.nose, L - 0.12, D.nose + 0.03);
  s.quadraticCurveTo((L + D.cowl) / 2, D.hood - 0.02, D.cowl, D.belt);
  s.lineTo(D.back, D.belt + (D.deck - D.belt) * 0.25);
  s.quadraticCurveTo(-L + 0.1, D.deck, -L + 0.03, D.tail + 0.06);
  s.quadraticCurveTo(-L, D.clr + 0.24, -L + 0.16, D.clr);
  return s;
}

// lateral da cabine: colunas e teto em volta do vidro
function cabinSide(D) {
  const out = new THREE.Shape();
  out.moveTo(D.cowl, D.belt - 0.02);
  out.lineTo(D.rf, D.roof);
  out.lineTo(D.rr, D.roof);
  out.lineTo(D.back, D.belt - 0.02);
  out.closePath();
  const hole = new THREE.Path();
  const g = cabinGlass(D, 0.07);
  hole.moveTo(g[0][0], g[0][1]);
  for (let i = 1; i < g.length; i++) hole.lineTo(g[i][0], g[i][1]);
  hole.closePath();
  out.holes.push(hole);
  return out;
}
function cabinGlass(D, m) {
  const top = D.roof - m * 1.1, bot = D.belt + 0.03;
  const t = (bot - D.belt) / (D.roof - D.belt), t2 = (top - D.belt) / (D.roof - D.belt);
  const x = (a, b, k) => a + (b - a) * k;
  return [
    [x(D.cowl, D.rf, t) - m * 1.4, bot], [x(D.cowl, D.rf, t2) - m * 1.2, top],
    [x(D.back, D.rr, t2) + m * 1.2, top], [x(D.back, D.rr, t) + m * 1.4, bot],
  ];
}

// placa fina entre dois pontos (z, y), usada nos para-brisas
function slab(g, mat, width, thick, z0, y0, z1, y1, x = 0) {
  const len = Math.hypot(z1 - z0, y1 - y0);
  const m = new THREE.Mesh(boxG(width, thick, len), mat);
  m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
  m.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
  g.add(m);
  return m;
}

function buildCarBody(body, D, color) {
  const paint = M('carpaint:' + color), dark = M('matte:#17181b'), trim = M('matte:#26282d'), glass = M('carglass');
  const shellG = extrude(bodyShape(D), D.w, 0.07);
  part(body, shellG, paint, 0, 0, 0);
  // saia e para-choques escuros
  const skirt = D.clr + 0.07;
  part(body, boxG(D.w - 0.05, 0.12, D.l - 1.9), dark, 0, skirt, 0);
  part(body, rboxG(D.w - 0.12, 0.13, 0.14, 0.04), dark, 0, D.clr + 0.12, D.l / 2 - 0.05);
  part(body, rboxG(D.w - 0.12, 0.13, 0.14, 0.04), dark, 0, D.clr + 0.12, -D.l / 2 + 0.05);

  // cabine: laterais, teto, para-brisa e vidro de trás
  const cw = D.cw;
  for (const s of [-1, 1]) {
    const sideG = extrude(cabinSide(D), 0.05, 0);
    part(body, sideG, paint, s * (cw / 2 - 0.025), 0, 0);
    const gl = new THREE.Shape();
    const pts = cabinGlass(D, 0.07);
    gl.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) gl.lineTo(pts[i][0], pts[i][1]);
    gl.closePath();
    part(body, extrude(gl, 0.012, 0), glass, s * (cw / 2 - 0.025), 0, 0);
    // coluna do meio
    const midZ = (D.rf + D.rr) / 2 + 0.05;
    part(body, boxG(0.05, D.roof - D.belt, 0.07), paint, s * (cw / 2 - 0.025), (D.roof + D.belt) / 2, midZ);
  }
  part(body, rboxG(cw + 0.02, 0.06, D.rf - D.rr + 0.14, 0.025), paint, 0, D.roof - 0.01, (D.rf + D.rr) / 2);
  slab(body, glass, cw - 0.06, 0.012, D.cowl - 0.02, D.belt, D.rf, D.roof - 0.02);
  slab(body, glass, cw - 0.06, 0.012, D.back + 0.02, D.belt + 0.03, D.rr, D.roof - 0.02);

  // bancos e volante, à vista pelos vidros
  const seatZ = (D.rf + D.rr) / 2 + 0.16;
  for (const s of [-1, 1]) {
    part(body, rboxG(0.42, 0.42, 0.14, 0.05), M('leather:#23242a'), s * 0.36, D.belt + 0.1, seatZ - 0.2, -0.14);
    part(body, rboxG(0.24, 0.16, 0.1, 0.03), M('leather:#23242a'), s * 0.36, D.belt + 0.37, seatZ - 0.25, -0.14);
  }
  part(body, torusG(0.15, 0.018, 6, 18), dark, 0.36, D.belt + 0.06, seatZ + 0.5, 1.1);
  part(body, boxG(cw - 0.14, 0.05, 0.4), trim, 0, D.belt + 0.005, D.cowl - 0.38 + (D.rf - D.cowl) * 0.1);

  // faróis, lanternas, grade e placas
  const fy = D.clr + (D.nose - D.clr) * 0.74, ry = D.tail - 0.02;
  for (const s of [-1, 1]) {
    part(body, rboxG(0.42, 0.11, 0.1, 0.03), M('emit:#fffbe8'), s * (D.w / 2 - 0.32), fy, D.l / 2 - 0.06);
    part(body, rboxG(0.5, 0.1, 0.06, 0.02), M('emit:#ff1d1d'), s * (D.w / 2 - 0.34), ry, -D.l / 2 + 0.03);
    part(body, rboxG(0.15, 0.08, 0.07, 0.02), paint, s * (cw / 2 + 0.09), D.belt + 0.06, D.cowl - 0.24);
    // maçanetas
    part(body, boxG(0.015, 0.025, 0.14), dark, s * (D.w / 2 + 0.001), D.belt - 0.13, (D.rf + D.rr) / 2 + 0.2);
    // vincos das portas
    for (const z of [D.cowl - 0.28, (D.rf + D.rr) / 2 + 0.05]) part(body, boxG(0.006, D.belt - D.clr - 0.2, 0.012), dark, s * (D.w / 2 + 0.002), (D.belt + D.clr) / 2 + 0.05, z);
  }
  part(body, boxG(D.w * 0.52, (D.nose - D.clr) * 0.3, 0.05), dark, 0, D.clr + (D.nose - D.clr) * 0.42, D.l / 2 - 0.015);
  part(body, boxG(0.36, 0.1, 0.02), M('matte:#eceff1'), 0, D.clr + 0.2, D.l / 2 + 0.03);
  part(body, boxG(0.36, 0.1, 0.02), M('matte:#eceff1'), 0, D.clr + 0.26, -D.l / 2 - 0.0);
  part(body, cylG(0.04, 0.04, 0.14, 8), M('chrome'), 0.45, D.clr + 0.08, -D.l / 2 - 0.02, Math.PI / 2);

  if (D.spoiler) part(body, rboxG(cw * 0.96, 0.04, 0.26, 0.015), paint, 0, D.roof - 0.02, D.rr - 0.12);
  if (D.wing) {
    part(body, rboxG(D.w * 0.92, 0.035, 0.34, 0.015), dark, 0, D.deck + 0.36, -D.l / 2 + 0.3);
    for (const s of [-1, 1]) part(body, boxG(0.04, 0.34, 0.14), dark, s * 0.56, D.deck + 0.18, -D.l / 2 + 0.3);
  }
  if (D.rails) for (const s of [-1, 1]) part(body, boxG(0.04, 0.04, (D.rf - D.rr) * 0.9), M('chrome'), s * (cw / 2 - 0.1), D.roof + 0.05, (D.rf + D.rr) / 2);
}

function buildMoto(body, color) {
  const paint = M('carpaint:' + color), dark = M('matte:#17181b'), metal = M('chrome');
  // quadro, tanque, banco e carenagem
  part(body, boxG(0.07, 0.07, 0.95), dark, 0, 0.5, -0.02, 0.1);
  part(body, boxG(0.06, 0.06, 0.7), dark, 0, 0.72, 0.12, -0.46);
  part(body, rboxG(0.26, 0.24, 0.5, 0.1), paint, 0, 0.82, 0.2);
  part(body, rboxG(0.24, 0.08, 0.58, 0.04), M('leather:#151515'), 0, 0.8, -0.28);
  part(body, rboxG(0.2, 0.12, 0.34, 0.05), paint, 0, 0.78, -0.62);
  part(body, rboxG(0.3, 0.3, 0.3, 0.1), dark, 0, 0.44, 0.1);
  part(body, rboxG(0.28, 0.34, 0.26, 0.1), paint, 0, 0.84, 0.62, -0.3);
  part(body, boxG(0.2, 0.16, 0.02), M('carglass'), 0, 1.03, 0.66, -0.5);
  // garfo, guidão, farol e lanterna
  for (const s of [-1, 1]) {
    part(body, cylG(0.018, 0.018, 0.62, 8), metal, s * 0.07, 0.62, 0.72, 0.42);
    part(body, cylG(0.016, 0.016, 0.6, 8), metal, s * 0.09, 0.42, -0.42, -1.2);
    part(body, boxG(0.03, 0.03, 0.11), dark, s * 0.32, 1.02, 0.5);
    part(body, boxG(0.03, 0.05, 0.18), dark, s * 0.13, 0.32, 0.08);
  }
  part(body, cylG(0.016, 0.016, 0.62, 8), metal, 0, 1.02, 0.5, 0, 0, Math.PI / 2);
  part(body, cylG(0.075, 0.075, 0.05, 14), M('emit:#fffbe0'), 0, 0.84, 0.78, Math.PI / 2);
  part(body, boxG(0.14, 0.05, 0.03), M('emit:#ff1a1a'), 0, 0.8, -0.8);
  // para-lamas e escapamento
  part(body, boxG(0.13, 0.025, 0.42), paint, 0, 0.66, 0.68, -0.1);
  part(body, boxG(0.15, 0.025, 0.42), paint, 0, 0.66, -0.74, 0.12);
  part(body, cylG(0.05, 0.04, 0.6, 10), metal, -0.17, 0.42, -0.42, 1.42);
}

export function createCar(type, color, opts = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const wheels = [];
  if (type === 'moto') {
    buildMoto(body, color);
    wheels.push(wheel(body, 0, 0.31, 0.7, 0.31, 0.11), wheel(body, 0, 0.31, -0.66, 0.31, 0.14));
  } else {
    const D = DIMS[type] || DIMS.popular;
    buildCarBody(body, D, color);
    const wx = D.w / 2 - 0.13;
    for (const sz of [1, -1]) for (const sx of [-1, 1]) wheels.push(wheel(body, sx * wx, D.wr, sz * D.wb / 2, D.wr, 0.24));
    // carros da cidade têm alguém dirigindo
    if (opts.driver) {
      const s = seatOf(type);
      part(body, rboxG(0.38, 0.5, 0.24, 0.07), M('matte:#3a4257'), s.x, s.y + 1.06, s.z);
      part(body, rboxG(0.24, 0.26, 0.24, 0.08), M('matte:#caa27f'), s.x, s.y + 1.44, s.z);
    }
  }
  const keep = new Set(wheels);
  for (const w of wheels) w.removeFromParent();
  mergeModel(body);
  for (const w of keep) body.add(w);
  g.traverse(o => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
  // a sombra da carroceria já cobre as rodas
  for (const w of wheels) w.traverse(o => { o.castShadow = false; });
  g.userData.wheels = wheels;
  return g;
}

export function carSize(type) {
  if (type === 'moto') return { w: 0.7, l: 2.0 };
  const D = DIMS[type] || DIMS.popular;
  return { w: D.w, l: D.l };
}

// Onde o personagem fica: dentro do carro, no banco da esquerda, ou em cima da moto.
// y é a posição dos pés do boneco; pose diz como ele fica sentado.
export function seatOf(type) {
  if (type === 'moto') return { x: 0, y: -0.06, z: -0.2, pose: 'moto', scale: 1 };
  const D = DIMS[type] || DIMS.popular;
  // a cabeça do boneco sentado (1,54 m acima dos pés) fica logo abaixo do teto
  const scale = Math.min(1, (D.roof - D.belt + 0.46) / 1.0);
  return { x: 0.36, y: D.roof - 0.08 - 1.54 * scale, z: (D.rf + D.rr) / 2 + 0.1, pose: 'car', scale };
}
