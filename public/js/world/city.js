// Construção da cidade: ruas, calçadas, lojas, praça, parque, postes e árvores.
import * as THREE from 'three';
import { G } from '../core.js';
import { M } from '../engine/mats.js';
import { Batch, bakeStatic, boxG, cylG, icoG, planeG } from '../engine/geo.js';
import * as TX from '../engine/textures.js';
import { animateAvatar } from '../engine/avatar.js';
import { createCar } from '../engine/vehicles.js';
import { addLamp, addOccluders } from '../engine/env.js';
import { bigScreen, drawLeaderboard } from '../engine/screens.js';
import { addBox } from './colliders.js';
import { buildShop, proxy, animateShops, shopMovers } from './shops.js';
import { ROADS, SIDEWALKS, BUILDINGS, PARKS, CAR_LOT, BOUNDS } from '/shared/city.js';

export { proxy };

// ---------------------------------------------------------------- ruas
function buildStreets(b) {
  for (const r of ROADS) {
    b.box(M('asphalt'), r.x0, -0.1, r.z0, r.x1, 0.02, r.z1);
    addBox({ x0: r.x0, y0: -0.1, z0: r.z0, x1: r.x1, y1: 0.02, z1: r.z1 });
  }
  for (const [x0, z0, x1, z1] of SIDEWALKS) {
    b.box(M('sidewalk'), x0, -0.1, z0, x1, 0.15, z1);
    addBox({ x0, y0: -0.1, z0, x1, y1: 0.15, z1 });
    // meio-fio
    b.box(M('concrete:#d6d2ca'), x0, 0.15, z0, x1, 0.16, z0 + 0.12);
    b.box(M('concrete:#d6d2ca'), x0, 0.15, z1 - 0.12, x1, 0.16, z1);
  }
  const yellow = M('matte:#f2c230'), white = M('matte:#f4f4f2');
  const dashes = (x0, z0, x1, z1, dir, skip) => {
    if (dir === 'x') for (let x = x0; x < x1; x += 6) { if (skip(x)) continue; b.box(yellow, x, 0.02, z0 - 0.08, x + 3, 0.026, z0 + 0.08); }
    else for (let z = z0; z < z1; z += 6) { if (skip(z)) continue; b.box(yellow, x0 - 0.08, 0.02, z, x0 + 0.08, 0.026, z + 3); }
  };
  dashes(-140, 0, 140, 0, 'x', x => Math.abs(x + 95) < 7 || Math.abs(x - 95) < 7);
  dashes(-100, 77, 100, 77, 'x', x => Math.abs(x + 95) < 7 || Math.abs(x - 95) < 7);
  dashes(-95, 6, -95, 70, 'z', () => false);
  dashes(95, 6, 95, 70, 'z', () => false);
  dashes(-100, 147, 100, 147, 'x', x => Math.abs(x + 95) < 7 || Math.abs(x - 95) < 7);
  dashes(-95, 84, -95, 140, 'z', () => false);
  dashes(95, 84, 95, 140, 'z', () => false);
  const zebra = (cx, cz, along) => {
    for (let i = -4; i <= 4; i++) {
      if (along === 'z') b.box(white, cx + i * 1.0 - 0.3, 0.02, cz - 1.5, cx + i * 1.0 + 0.3, 0.027, cz + 1.5);
      else b.box(white, cx - 1.5, 0.02, cz + i * 1.0 - 0.3, cx + 1.5, 0.027, cz + i * 1.0 + 0.3);
    }
  };
  for (const x of [-60, -16, 26, 56]) zebra(x, 0, 'z');
  for (const x of [-52, 0, 52]) { zebra(x, 77, 'z'); zebra(x, 147, 'z'); }
  // fim do mapa: barreiras listradas
  for (const x of [-127, 127]) {
    for (let z = -4.5; z <= 4.5; z += 1.8) {
      b.box(M('matte:#e8e8e8'), x - 0.15, 0, z - 0.8, x + 0.15, 1.0, z + 0.8);
      b.box(M('matte:#d62828'), x - 0.16, 0.55, z - 0.8, x + 0.16, 0.8, z + 0.8);
    }
  }
}

// ---------------------------------------------------------------- praças e parque
function bench(b, x, z, rotY = 0) {
  const sw = rotY ? 0.5 : 1.8, sd = rotY ? 1.8 : 0.5;
  b.box(M('wood:#a0703c'), x - sw / 2, 0.45, z - sd / 2, x + sw / 2, 0.52, z + sd / 2);
  if (rotY) b.box(M('wood:#a0703c'), x - 0.27, 0.52, z - sd / 2, x - 0.22, 0.95, z + sd / 2);
  else b.box(M('wood:#a0703c'), x - sw / 2, 0.52, z - 0.27, x + sw / 2, 0.95, z - 0.22);
  for (const s of [-1, 1]) {
    if (rotY) b.box(M('metal:#3a3d44'), x - 0.25, 0, z + s * 0.7 - 0.04, x + 0.25, 0.45, z + s * 0.7 + 0.04);
    else b.box(M('metal:#3a3d44'), x + s * 0.7 - 0.04, 0, z - 0.25, x + s * 0.7 + 0.04, 0.45, z + 0.25);
  }
  addBox({ x0: x - sw / 2, y0: 0, z0: z - sd / 2, x1: x + sw / 2, y1: 0.95, z1: z + sd / 2 });
}

function buildParks(root, b, trees) {
  const pr = PARKS.find(p => p.id === 'praca');
  b.box(M('paver'), pr.x0, -0.1, pr.z0, pr.x1, 0.15, pr.z1);
  addBox({ x0: pr.x0, y0: -0.1, z0: pr.z0, x1: pr.x1, y1: 0.15, z1: pr.z1 });
  const fx = (pr.x0 + pr.x1) / 2, fz = (pr.z0 + pr.z1) / 2 - 4;
  const fountain = new THREE.Group();
  fountain.position.set(fx, 0.15, fz);
  root.add(fountain);
  const ring = new THREE.Mesh(cylG(4, 4.2, 0.6, 32), M('concrete:#d8d2c6'));
  ring.position.y = 0.3; ring.castShadow = ring.receiveShadow = true; fountain.add(ring);
  const water = new THREE.Mesh(cylG(3.7, 3.7, 0.05, 32), M('water'));
  water.position.y = 0.56; fountain.add(water);
  const col = new THREE.Mesh(cylG(0.4, 0.6, 2.2, 16), M('marble'));
  col.position.y = 1.1; col.castShadow = true; fountain.add(col);
  const top = new THREE.Mesh(cylG(1.2, 0.5, 0.3, 24), M('marble'));
  top.position.y = 2.2; fountain.add(top);
  addBox({ x0: fx - 4.1, y0: 0.15, z0: fz - 4.1, x1: fx + 4.1, y1: 0.75, z1: fz + 4.1 });
  for (const [dx, dz, r] of [[-9, -6, 0], [9, -6, 0], [-9, 4, 0], [9, 4, 0], [-12, -1, 1], [12, -1, 1]]) bench(b, fx + dx, fz + dz, r);
  for (const [x, z] of [[pr.x0 + 2.5, pr.z0 + 2.5], [pr.x1 - 2.5, pr.z0 + 2.5], [pr.x0 + 2.5, pr.z1 - 6], [pr.x1 - 2.5, pr.z1 - 6], [pr.x0 + 2.5, fz], [pr.x1 - 2.5, fz]]) trees.push([x, 0.15, z, 1.1]);
  // telão do ranking
  const bx = fx, bz = pr.z1 - 2.5;
  for (const s of [-1, 1]) {
    b.box(M('metal:#2b2f36'), bx + s * 6.4 - 0.25, 0.15, bz - 0.25, bx + s * 6.4 + 0.25, 10.6, bz + 0.25);
    addBox({ x0: bx + s * 6.4 - 0.25, y0: 0, z0: bz - 0.25, x1: bx + s * 6.4 + 0.25, y1: 11, z1: bz + 0.25 });
  }
  b.box(M('matte:#15161b'), bx - 6.6, 3.7, bz - 0.35, bx + 6.6, 10.5, bz + 0.05);
  const scr = new THREE.Mesh(planeG(12.8, 6.4), M('screenoff'));
  scr.position.set(bx, 7.1, bz + 0.07);
  root.add(scr);
  bigScreen(scr, 1024, 512, 1.0, drawLeaderboard);
  proxy(root, bx - 6.4, 3.7, bz - 0.4, bx + 6.4, 10.5, bz + 0.5, { kind: 'billboard', label: 'Telão: ranking dos streamers' });

  // parque com playground
  const pk = PARKS.find(p => p.id === 'parque');
  b.box(M('paver'), pk.x0 + 2, -0.1, (pk.z0 + pk.z1) / 2 - 1.5, pk.x1 - 2, 0.1, (pk.z0 + pk.z1) / 2 + 1.5);
  b.box(M('paver'), (pk.x0 + pk.x1) / 2 - 1.5, -0.1, pk.z0, (pk.x0 + pk.x1) / 2 + 1.5, 0.1, pk.z1 - 2);
  const sx = pk.x1 - 9, sz = pk.z1 - 8;
  b.box(M('sand'), sx - 5, -0.1, sz - 4, sx + 5, 0.08, sz + 4);
  for (const s of [-1, 1]) b.box(M('metal:#c0392b'), sx - 3 + s * 1.6 - 0.06, 0, sz - 1.8, sx - 3 + s * 1.6 + 0.06, 2.4, sz - 1.7);
  b.box(M('metal:#c0392b'), sx - 4.7, 2.3, sz - 1.8, sx - 1.3, 2.42, sz - 1.7);
  for (const s of [-1, 1]) b.box(M('wood:#d9b48a'), sx - 3 + s * 0.8 - 0.3, 0.55, sz - 1.95, sx - 3 + s * 0.8 + 0.3, 0.6, sz - 1.55);
  addBox({ x0: sx - 4.7, y0: 0, z0: sz - 1.9, x1: sx - 1.3, y1: 2.5, z1: sz - 1.6 });
  b.box(M('glossy:#ffd166'), sx + 1, 0, sz - 0.6, sx + 2.2, 1.8, sz + 0.6);
  b.box(M('glossy:#2a9d8f'), sx + 2.2, 0.2, sz - 0.5, sx + 4.4, 0.3, sz + 0.5);
  addBox({ x0: sx + 1, y0: 0, z0: sz - 0.6, x1: sx + 2.2, y1: 1.8, z1: sz + 0.6 });
  for (const [x, z] of [[pk.x0 + 4, pk.z0 + 4], [pk.x0 + 4, pk.z1 - 4], [pk.x0 + 12, pk.z0 + 5], [pk.x1 - 4, pk.z0 + 4], [pk.x0 + 9, pk.z1 - 6], [pk.x1 - 16, pk.z0 + 6], [pk.x0 + 20, pk.z1 - 4]]) trees.push([x, 0, z, 1 + Math.random() * 0.4]);
  bench(b, (pk.x0 + pk.x1) / 2 - 6, (pk.z0 + pk.z1) / 2 - 2.6, 0);
  bench(b, (pk.x0 + pk.x1) / 2 + 6, (pk.z0 + pk.z1) / 2 + 2.6, 0);

  // ponto de ônibus
  const ox = -20, oz = 7.5;
  b.box(M('glass'), ox - 2, 0.15, oz + 1.0, ox + 2, 2.4, oz + 1.06);
  b.box(M('matte:#1f6feb'), ox - 2.2, 2.4, oz - 0.5, ox + 2.2, 2.55, oz + 1.2);
  for (const s of [-1, 1]) b.box(M('metal:#555'), ox + s * 2 - 0.05, 0.15, oz + 0.95, ox + s * 2 + 0.05, 2.4, oz + 1.05);
  b.box(M('wood:#a0703c'), ox - 1.5, 0.6, oz + 0.6, ox + 1.5, 0.66, oz + 0.95);
  addBox({ x0: ox - 2, y0: 0, z0: oz + 0.95, x1: ox + 2, y1: 2.5, z1: oz + 1.1 });
}

// ---------------------------------------------------------------- vegetação e postes
function buildTrees(root, trees) {
  const trunkG = cylG(0.18, 0.26, 1, 7);
  const crownG = icoG(1, 1);
  const trunks = new THREE.InstancedMesh(trunkG, M('wood:#6b4a32'), trees.length);
  const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }), trees.length * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const r = TX.rng(4242);
  trees.forEach(([x, y, z, k], i) => {
    const h = 2.4 * k;
    p.set(x, y + h / 2, z); s.set(k, h, k); q.identity();
    m.compose(p, q, s);
    trunks.setMatrixAt(i, m);
    for (let j = 0; j < 2; j++) {
      const cs = (1.8 - j * 0.5) * k * (0.85 + r() * 0.3);
      p.set(x + (r() - 0.5) * 0.6, y + h + cs * (0.5 + j * 0.9), z + (r() - 0.5) * 0.6);
      q.setFromEuler(new THREE.Euler(r(), r() * 3, r()));
      s.set(cs, cs * 0.85, cs);
      m.compose(p, q, s);
      crowns.setMatrixAt(i * 2 + j, m);
      col.setHSL(0.24 + r() * 0.08, 0.45 + r() * 0.2, 0.26 + r() * 0.1);
      crowns.setColorAt(i * 2 + j, col);
    }
    addBox({ x0: x - 0.3, y0: y, z0: z - 0.3, x1: x + 0.3, y1: y + h, z1: z + 0.3 });
  });
  trunks.castShadow = crowns.castShadow = true;
  trunks.receiveShadow = crowns.receiveShadow = true;
  root.add(trunks, crowns);
}

function buildLamps(root, spots) {
  const pole = new THREE.InstancedMesh(cylG(0.08, 0.11, 6, 8), M('metal:#3a3f47'), spots.length);
  const arm = new THREE.InstancedMesh(boxG(1.4, 0.1, 0.12), M('metal:#3a3f47'), spots.length);
  const head = new THREE.InstancedMesh(boxG(0.6, 0.12, 0.3), M('glow:#ffe2a8'), spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  spots.forEach(([x, z, dir], i) => {
    p.set(x, 3.15, z); q.identity(); m.compose(p, q, s); pole.setMatrixAt(i, m);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), dir);
    const ax = x + Math.cos(dir) * 0.6, az = z - Math.sin(dir) * 0.6;
    p.set(ax, 6.05, az); m.compose(p, q, s); arm.setMatrixAt(i, m);
    const hx = x + Math.cos(dir) * 1.2, hz = z - Math.sin(dir) * 1.2;
    p.set(hx, 5.95, hz); m.compose(p, q, s); head.setMatrixAt(i, m);
    addLamp({ x: hx, y: 5.6, z: hz, color: '#ffd59a', i: 22, d: 20, night: true, tag: 'city' });
    addBox({ x0: x - 0.12, y0: 0, z0: z - 0.12, x1: x + 0.12, y1: 6, z1: z + 0.12 });
  });
  pole.castShadow = true;
  root.add(pole, arm, head);
}

// ---------------------------------------------------------------- montagem
export function buildCity(scene) {
  const root = new THREE.Group();
  root.name = 'cidade';
  scene.add(root);
  const b = new Batch();
  buildStreets(b);
  for (const def of BUILDINGS) buildShop(root, def);
  // calçadões em frente às lojas
  b.box(M('paver'), -86, -0.1, -12, 54, 0.15, -9);
  addBox({ x0: -86, y0: -0.1, z0: -12, x1: 54, y1: 0.15, z1: -9 });
  b.box(M('paver'), -86, -0.1, 9, 18, 0.15, 12);
  addBox({ x0: -86, y0: -0.1, z0: 9, x1: 18, y1: 0.15, z1: 12 });
  b.box(M('asphalt'), CAR_LOT.x0, -0.1, CAR_LOT.z0 + 1, CAR_LOT.x1, 0.03, CAR_LOT.z1 + 1);
  for (let x = CAR_LOT.x0 + 1; x < CAR_LOT.x1; x += 6) b.box(M('matte:#f4f4f2'), x, 0.03, CAR_LOT.z0 + 2, x + 0.12, 0.035, CAR_LOT.z1);
  [['popular', '#1565c0', -11], ['hatch', '#f5f5f5', -4], ['moto', '#d32f2f', 2], ['suv', '#2e7d32', 8]].forEach(([t, c, x]) => {
    const car = createCar(t, c);
    car.position.set(x, 0.03, 16.5);
    car.rotation.y = Math.PI;
    root.add(car);
    addBox({ x0: x - 1.1, y0: 0, z0: 14.2, x1: x + 1.1, y1: 1.6, z1: 18.8 });
  });
  const trees = [];
  buildParks(root, b, trees);
  // árvores ao longo das calçadas e nas bordas
  const doors = BUILDINGS.filter(d => d.shop).map(d => [(d.x0 + d.x1) / 2, d.front === 's' ? -1 : 1]);
  const atDoor = (x, side, gap) => doors.some(([dx, s]) => s === side && Math.abs(x - dx) < gap);
  for (let x = -120; x <= 120; x += 22) { if (Math.abs(x + 95) > 8 && Math.abs(x - 95) > 8 && !atDoor(x + 9, -1, 6)) { trees.push([x + 9, 0.15, -8.2, 0.9]); } }
  for (let x = -86; x <= 86; x += 26) trees.push([x + 13, 0.15, 85.2, 0.85], [x, 0.15, 68.8, 0.85], [x + 13, 0.15, 155.2, 0.85], [x, 0.15, 138.8, 0.85]);
  const r = TX.rng(77);
  for (let i = 0; i < 160; i++) {
    const a = r() * Math.PI * 2, d = 0.5 + r() * 0.5;
    const x = Math.cos(a) * (150 + d * 120), z = 35 + Math.sin(a) * (110 + d * 90), k = 0.9 + r() * 0.8;
    // nada de árvore no meio do bairro novo
    if (Math.abs(x) < 118 && z > 100 && z < 192) continue;
    trees.push([x, 0, z, k]);
  }
  for (let i = 0; i < 18; i++) trees.push([-118 + r() * 10, 0, -40 + i * 8.5, 1 + r() * 0.5], [112 + r() * 10, 0, -40 + i * 8.5, 1 + r() * 0.5]);
  for (let x = -60; x <= 60; x += 20) trees.push([x + r() * 6, 0, 39.5, 1 + r() * 0.3]);
  buildTrees(root, trees);
  // postes
  const lamps = [];
  for (let x = -120; x <= 120; x += 20) { if (Math.abs(x + 95) < 6 || Math.abs(x - 95) < 6) continue; if (!atDoor(x, -1, 4)) lamps.push([x, -5.6, -Math.PI / 2]); if (!atDoor(x + 10, 1, 4)) lamps.push([x + 10, 5.6, Math.PI / 2]); }
  for (let x = -85; x <= 85; x += 22) lamps.push([x, 71.4, -Math.PI / 2], [x + 11, 82.6, Math.PI / 2], [x, 141.4, -Math.PI / 2], [x + 11, 152.6, Math.PI / 2]);
  for (let z = 15; z <= 65; z += 18) lamps.push([-100.6, z, 0], [-89.4, z, Math.PI], [89.4, z, 0], [100.6, z, Math.PI]);
  for (let z = 90; z <= 135; z += 18) lamps.push([-100.6, z, 0], [-89.4, z, Math.PI], [89.4, z, 0], [100.6, z, Math.PI]);
  buildLamps(root, lamps);
  // limites invisíveis do mapa
  const { x0, x1, z0, z1 } = BOUNDS;
  addBox({ x0: x0 - 2, y0: -1, z0: z0 - 2, x1: x0, y1: 20, z1: z1 + 2 });
  addBox({ x0: x1, y0: -1, z0: z0 - 2, x1: x1 + 2, y1: 20, z1: z1 + 2 });
  addBox({ x0: x0, y0: -1, z0: z0 - 2, x1: x1, y1: 20, z1: z0 });
  addBox({ x0: x0, y0: -1, z0: z1, x1: x1, y1: 20, z1: z1 + 2 });
  b.build(root);
  freezeCity(root);
  return root;
}

export function animateCity(t) {
  for (const c of G.clerks) if (c.inner.visible) animateAvatar(c, 0, t);
  animateShops(t);
}

// A cidade não se mexe: junta o que dá em poucos desenhos por prédio, congela as matrizes
// e só atualiza o que anda de verdade (atendentes e carros girando na vitrine).
function freezeCity(root) {
  const movers = [...G.clerks.map(c => c.root), ...shopMovers()];
  const moving = new Set(movers);
  for (const c of [...root.children]) {
    if (c.isMesh || moving.has(c)) continue;
    const inner = c.children.find(k => k.name === 'in');
    if (inner) bakeStatic(inner, o => moving.has(o));
    bakeStatic(c, o => o === inner || moving.has(o));
  }
  bakeStatic(root, o => !o.isMesh);
  root.updateMatrixWorld(true);
  root.traverse(o => { o.matrixAutoUpdate = false; });
  // paredes, pisos e tetos entram na pré-passada; o interior some de longe, então fica de fora
  for (const c of root.children) if (!c.isMesh && !moving.has(c)) addOccluders('city', c, o => o.name === 'in' || moving.has(o));
  for (const m of movers) m.traverse(o => { o.matrixAutoUpdate = true; });
  const full = root.updateMatrixWorld;
  root.updateMatrixWorld = function (force) {
    if (force) { full.call(this, true); return; }
    for (const m of movers) if (m.parent.visible) m.updateMatrixWorld();
  };
}
