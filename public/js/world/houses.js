// Lotes e casas dos jogadores: estrutura (por nível), porta, móveis, encomendas.
import * as THREE from 'three';
import { G, S } from '../core.js';
import { net } from '../net.js';
import { M } from '../engine/mats.js';
import { Batch, boxG, cylG, planeG, rboxG } from '../engine/geo.js';
import * as TX from '../engine/textures.js';
import { itemObject, surfacesOf, buildBox } from '../engine/models.js';
import { mergeModel } from '../engine/geo.js';
import { addLamp, removeLamps, addOccluders, removeOccluders } from '../engine/env.js';
import { registerScreen, unregisterScreens } from '../engine/screens.js';
import { addBox, removeGroup, toWorld, obbBox } from './colliders.js';
import { proxy } from './city.js';
import { PLOTS, plotToWorld } from '/shared/city.js';
import { houseLayout, WALL_H, WALL_T, FLOOR_Y, PLOT_W, PLOT_D } from '/shared/houses.js';
import { WALL_COLORS, RULES } from '/shared/data.js';
import { ITEMS } from '/shared/items.js';

const EXT_COLORS = ['#efe7da', '#e5d6c1', '#dfe5ea', '#ebdfcf', '#f3f0ea', '#e2e6dc', '#efe2d6', '#dcdfe6', '#ece7dd', '#e6dccd'];
const Q = Math.PI / 2;

export const plots = PLOTS.map(pl => ({
  pl, i: pl.id, group: null, shell: null, furn: null, boxes: null, doorG: null, garageG: null,
  data: null, shellKey: null, furnKey: null, boxKey: null,
  doorOpen: false, doorAngle: 0, garageOpen: false, garageT: 0, inDoors: [], walls: [], surfaces: [], inter: { shell: [], furn: [], boxes: [] },
  center: null,
}));

export function initPlots(scene) {
  for (const P of plots) {
    P.group = new THREE.Group();
    P.group.position.set(P.pl.ox, 0, P.pl.oz);
    P.group.rotation.y = P.pl.rot;
    scene.add(P.group);
    const [cx, cz] = plotToWorld(P.pl, PLOT_W / 2, PLOT_D / 2);
    P.center = new THREE.Vector3(cx, 0, cz);
  }
}

const key = (P, k) => `plot${P.i}:${k}`;
function colL(P, group, x0, y0, z0, x1, y1, z1, extra) {
  const b = toWorld(x0, y0, z0, x1, y1, z1, P.pl.ox, P.pl.oz, P.pl.rot);
  if (extra) Object.assign(b, extra);
  return addBox(b, key(P, group));
}
function dropInter(list) {
  for (const m of list) { const i = G.inter.indexOf(m); if (i >= 0) G.inter.splice(i, 1); }
  list.length = 0;
}
function disposeGroup(g) {
  g.traverse(o => { if (o.isMesh && o.userData.own !== false && o.geometry && !o.geometry.userData.cached) o.geometry.dispose(); });
  g.removeFromParent();
}
export const wallHex = id => (WALL_COLORS.find(c => c.id === id) || WALL_COLORS[0]).color;

export function updatePlot(data) {
  const P = plots[data.i];
  if (!P) return;
  P.data = data;
  const sk = JSON.stringify([data.owner, data.name, data.tier, data.wall, data.floor]);
  if (sk !== P.shellKey) { P.shellKey = sk; buildShell(P); P.furnKey = null; }
  const fk = JSON.stringify(data.placed || []);
  if (fk !== P.furnKey) { P.furnKey = fk; buildFurniture(P); }
  const bk = JSON.stringify(data.boxes || []);
  if (bk !== P.boxKey) { P.boxKey = bk; buildBoxes(P); }
  setDoor(P, !!data.door);
  setGarage(P, !!data.garage);
}

// ---------------------------------------------------------------- estrutura
function buildWall(P, b, wb, w, ext, intM) {
  const alongX = w.z1 === w.z2;
  const T = WALL_T, H = WALL_H;
  let a = alongX ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
  let e = alongX ? Math.max(w.x1, w.x2) : Math.max(w.z1, w.z2);
  if (alongX) { a -= T / 2; e += T / 2; } else { a += T / 2; e -= T / 2; }
  const c = alongX ? w.z1 : w.x1;
  const ops = [...w.openings].sort((p, q) => p.at - q.at);
  const pieces = [];
  let cur = a;
  for (const o of ops) {
    const s0 = o.at - o.w / 2, s1 = o.at + o.w / 2;
    if (s0 > cur) pieces.push([cur, s0, 0, H]);
    if (o.type === 'win') { pieces.push([s0, s1, 0, o.sill]); pieces.push([s0, s1, o.top, H]); }
    else pieces.push([s0, s1, o.top, H]);
    cur = s1;
  }
  if (e > cur) pieces.push([cur, e, 0, H]);
  const outSign = w.out === 'nz' || w.out === 'nx' ? -1 : 1;
  const box = (mat, s0, s1, y0, y1, t0, t1, batch = wb) => {
    if (alongX) batch.box(mat, s0, y0, c + t0, s1, y1, c + t1);
    else batch.box(mat, c + t0, y0, s0, c + t1, y1, s1);
  };
  for (const [s0, s1, y0, y1] of pieces) {
    if (w.out) {
      const o0 = outSign < 0 ? -T / 2 : 0, o1 = outSign < 0 ? 0 : T / 2;
      const i0 = outSign < 0 ? 0 : -T / 2, i1 = outSign < 0 ? T / 2 : 0;
      box(ext, s0, s1, y0, y1, o0, o1);
      box(intM, s0, s1, y0, y1, i0, i1);
      if (y0 === 0) box(M('matte:#5d6067'), s0, s1, 0, 0.25, outSign < 0 ? -T / 2 - 0.02 : T / 2, outSign < 0 ? -T / 2 : T / 2 + 0.02, b);
    } else box(intM, s0, s1, y0, y1, -T / 2, T / 2);
    if (alongX) colL(P, 'shell', s0, y0, c - T / 2, s1, y1, c + T / 2);
    else colL(P, 'shell', c - T / 2, y0, s0, c + T / 2, y1, s1);
  }
  const frame = M('matte:#2b2d33');
  for (const o of ops) {
    const s0 = o.at - o.w / 2, s1 = o.at + o.w / 2;
    if (o.type === 'win') {
      box(M('glass'), s0, s1, o.sill, o.top, -0.015, 0.015, b);
      box(frame, s0, s1, o.sill - 0.04, o.sill, -T / 2 - 0.03, T / 2 + 0.03, b);
      box(frame, s0, s1, o.top, o.top + 0.04, -T / 2, T / 2, b);
      box(frame, s0, s0 + 0.05, o.sill, o.top, -T / 2, T / 2, b);
      box(frame, s1 - 0.05, s1, o.sill, o.top, -T / 2, T / 2, b);
      if (o.w > 1.1) box(frame, (s0 + s1) / 2 - 0.025, (s0 + s1) / 2 + 0.025, o.sill, o.top, -0.03, 0.03, b);
      if (alongX) colL(P, 'shell', s0, 0, c - T / 2, s1, H, c + T / 2);
      else colL(P, 'shell', c - T / 2, 0, s0, c + T / 2, H, s1);
    } else if (o.type !== 'garage') {
      const wood = M('wood:#8a5a3a');
      box(wood, s0, s0 + 0.06, 0, o.top, -T / 2 - 0.01, T / 2 + 0.01, b);
      box(wood, s1 - 0.06, s1, 0, o.top, -T / 2 - 0.01, T / 2 + 0.01, b);
      box(wood, s0, s1, o.top - 0.06, o.top, -T / 2 - 0.01, T / 2 + 0.01, b);
      if (o.type === 'door' && !o.main) buildInnerDoor(P, alongX, c, o);
    }
  }
}

// porta de dentro da casa: abre sozinha quando alguém chega perto
function buildInnerDoor(P, alongX, c, o) {
  const s0 = o.at - o.w / 2;
  const g = new THREE.Group();
  g.position.set(alongX ? s0 : c, FLOOR_Y, alongX ? c : s0);
  const b = new Batch();
  const w = o.w - 0.08, h = o.top - FLOOR_Y - 0.08;
  b.box(M('wood:#c9a57c'), 0.03, 0.01, -0.025, w, h, 0.025);
  for (const [y0, y1] of [[0.2, 0.85], [1.05, h - 0.2]]) for (const s of [-1, 1]) b.box(M('wood:#b89268'), 0.13, y0, s * 0.024, w - 0.1, y1, s * 0.03);
  for (const s of [-1, 1]) b.box(M('chrome'), w - 0.15, 0.96, s * 0.03, w - 0.03, 0.98, s * 0.065);
  b.build(g);
  P.shell.add(g);
  const rot0 = alongX ? 0 : -Q;
  g.rotation.y = rot0;
  const [wx, wz] = plotToWorld(P.pl, alongX ? o.at : c, alongX ? c : o.at);
  P.inDoors.push({ g, rot0, dq: alongX ? -Q * 0.95 : Q * 0.95, t: 0, x: wx, z: wz });
}

const m4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// azulejo até meia parede em volta do banheiro (sem cobrir portas), com filete em cima
function bathWalls(b, L, r) {
  const T = WALL_T / 2, top = FLOOR_Y + 1.05, tile = M('tile:bath'), trim = M('plastic:#ffffff');
  const sides = [[true, r.z0, r.x0, r.x1, 1], [true, r.z1, r.x0, r.x1, -1], [false, r.x0, r.z0, r.z1, 1], [false, r.x1, r.z0, r.z1, -1]];
  for (const [alongX, c, a0, a1, inward] of sides) {
    const holes = [];
    for (const w of L.walls) {
      if ((w.z1 === w.z2) !== alongX || (alongX ? w.z1 : w.x1) !== c) continue;
      for (const o of w.openings) if (o.type !== 'win' && o.at > a0 && o.at < a1) holes.push([o.at - o.w / 2, o.at + o.w / 2]);
    }
    holes.sort((p, q) => p[0] - q[0]);
    let cur = a0 + T;
    const seg = (s0, s1) => {
      if (s1 - s0 < 0.02) return;
      const t0 = c + inward * T, t1 = t0 + inward * 0.012, t2 = t0 + inward * 0.022;
      if (alongX) {
        b.box(tile, s0, FLOOR_Y, Math.min(t0, t1), s1, top, Math.max(t0, t1));
        b.box(trim, s0, top, Math.min(t0, t2), s1, top + 0.03, Math.max(t0, t2));
      } else {
        b.box(tile, Math.min(t0, t1), FLOOR_Y, s0, Math.max(t0, t1), top, s1);
        b.box(trim, Math.min(t0, t2), top, s0, Math.max(t0, t2), top + 0.03, s1);
      }
    };
    for (const [h0, h1] of holes) { seg(cur, h0); cur = h1; }
    seg(cur, a1 - T);
  }
}

function buildFixture(P, b, f) {
  const Y = FLOOR_Y;
  const white = M('plastic:#f4f4f4');
  if (f.type === 'counter') {
    b.box(M('wood:#efe9e0'), f.x0, Y, f.z0, f.x1, Y + 0.86, f.z1);
    b.box(M('marble'), f.x0 - 0.02, Y + 0.86, f.z0 - 0.02, f.x1, Y + f.h, f.z1);
    const sx = f.x0 + 0.9;
    b.box(M('metal:#b9c0c7'), sx - 0.3, Y + f.h - 0.005, f.z0 + 0.1, sx + 0.3, Y + f.h + 0.003, f.z1 - 0.12);
    b.box(M('chrome'), sx - 0.02, Y + f.h, f.z1 - 0.1, sx + 0.02, Y + f.h + 0.3, f.z1 - 0.06);
    b.box(M('chrome'), sx - 0.02, Y + f.h + 0.27, f.z1 - 0.3, sx + 0.02, Y + f.h + 0.3, f.z1 - 0.06);
    b.box(M('tile:kitchen'), f.x0, Y + f.h, f.z1 - 0.02, f.x1, Y + 1.5, f.z1);
    b.box(M('wood:#efe9e0'), f.x0, Y + 1.5, f.z1 - 0.35, f.x1, Y + 2.2, f.z1);
    for (let x = f.x0 + 0.02; x < f.x1 - 0.1; x += 0.62) b.box(M('matte:#c9c1b6'), x + 0.6, Y + 1.52, f.z1 - 0.36, x + 0.61, Y + 2.18, f.z1 - 0.35);
    for (let x = f.x0 + 0.2; x < f.x1 - 0.2; x += 0.6) b.box(M('chrome'), x, Y + 0.7, f.z0 - 0.025, x + 0.15, Y + 0.72, f.z0);
    colL(P, 'shell', f.x0, 0, f.z0, f.x1, Y + f.h, f.z1);
    const z1 = f.z1 - 0.02;
    P.surfaces.push({ x0: f.x0, z0: f.z0, x1: f.x1, z1, y: Y + f.h, uid: null, cx: (f.x0 + f.x1) / 2, cz: (f.z0 + z1) / 2, hx: (f.x1 - f.x0) / 2, hz: (z1 - f.z0) / 2, c: 1, s: 0, r: 0 });
  } else if (f.type === 'shower') {
    const metal = M('chrome'), cz = (f.z0 + f.z1) / 2, wx = f.x1 - 0.03;
    // base, azulejo até o alto e ralo
    b.box(white, f.x0, Y, f.z0, f.x1, Y + 0.05, f.z1);
    b.geo(M('matte:#6c7278'), cylG(0.05, 0.05, 0.006, 14), m4((f.x0 + f.x1) / 2, Y + 0.053, cz));
    b.box(M('tile:bath'), f.x0, Y, f.z1 - 0.03, f.x1, Y + 2.1, f.z1);
    b.box(M('tile:bath'), f.x1 - 0.03, Y, f.z0, f.x1, Y + 2.1, f.z1);
    // box de vidro com perfis
    b.box(M('glass'), f.x0, Y + 0.05, f.z0 + 0.03, f.x0 + 0.012, Y + 2.0, f.z1 - 0.03);
    b.box(M('glass'), f.x0 + 0.03, Y + 0.05, f.z0, f.x1 - 0.03, Y + 2.0, f.z0 + 0.012);
    b.box(metal, f.x0 - 0.008, Y + 0.05, f.z0 - 0.008, f.x0 + 0.03, Y + 2.02, f.z0 + 0.03);
    b.box(metal, f.x0 - 0.008, Y + 0.05, f.z1 - 0.03, f.x0 + 0.022, Y + 2.02, f.z1);
    b.box(metal, f.x1 - 0.03, Y + 0.05, f.z0 - 0.008, f.x1, Y + 2.02, f.z0 + 0.022);
    b.box(metal, f.x0, Y + 2.0, f.z0 - 0.008, f.x1, Y + 2.03, f.z0 + 0.022);
    b.box(metal, f.x0 - 0.008, Y + 2.0, f.z0, f.x0 + 0.022, Y + 2.03, f.z1);
    b.box(metal, (f.x0 + f.x1) / 2 - 0.012, Y + 0.9, f.z0 - 0.03, (f.x0 + f.x1) / 2 + 0.012, Y + 1.2, f.z0 - 0.012);
    // cano, registro e chuveiro
    b.geo(metal, cylG(0.012, 0.012, 0.95, 8), m4(wx - 0.02, Y + 1.5, cz));
    b.geo(metal, cylG(0.012, 0.012, 0.3, 8), m4(wx - 0.17, Y + 1.97, cz, 1, 1, 1, 0, 0, Math.PI / 2));
    b.geo(metal, cylG(0.1, 0.07, 0.03, 18), m4(wx - 0.32, Y + 1.95, cz));
    b.geo(metal, cylG(0.035, 0.035, 0.03, 12), m4(wx - 0.03, Y + 1.1, cz, 1, 1, 1, 0, 0, Math.PI / 2));
    b.box(metal, wx - 0.05, Y + 1.09, cz - 0.05, wx - 0.04, Y + 1.11, cz + 0.05);
    // tapete na frente do box
    b.box(M('carpet:#7fa8c2'), f.x0 - 0.56, Y, cz - 0.3, f.x0 - 0.04, Y + 0.012, cz + 0.2);
    colL(P, 'shell', f.x0, 0, f.z0, f.x1, 2.2, f.z1);
  } else if (f.type === 'toilet') {
    const cx = (f.x0 + f.x1) / 2, cz = f.z0 + 0.25, seat = M('plastic:#e6e6e4');
    // pé, bacia, assento e caixa acoplada
    b.geo(white, cylG(0.13, 0.15, 0.3, 16), m4(cx, Y + 0.15, cz + 0.02, 1, 1, 1.15));
    b.geo(white, cylG(0.2, 0.15, 0.12, 20), m4(cx, Y + 0.35, cz, 1, 1, 1.22));
    b.geo(seat, cylG(0.205, 0.205, 0.03, 20), m4(cx, Y + 0.425, cz, 1, 1, 1.22));
    b.geo(white, cylG(0.19, 0.195, 0.022, 20), m4(cx, Y + 0.45, cz, 1, 1, 1.2));
    b.geo(white, rboxG(f.x1 - f.x0 - 0.04, 0.42, 0.17, 0.03), m4(cx, Y + 0.54, f.z1 - 0.09));
    b.geo(seat, rboxG(f.x1 - f.x0, 0.03, 0.19, 0.012), m4(cx, Y + 0.765, f.z1 - 0.09));
    b.geo(M('chrome'), cylG(0.022, 0.022, 0.012, 12), m4(cx, Y + 0.785, f.z1 - 0.09));
    // papel higiênico na parede do lado
    const px = f.x0 - 0.13, pz = f.z0 + 0.2;
    b.box(M('chrome'), px - 0.012, Y + 0.72, pz - 0.075, px + 0.05, Y + 0.735, pz + 0.075);
    b.geo(M('plastic:#ffffff'), cylG(0.05, 0.05, 0.1, 14), m4(px + 0.05, Y + 0.68, pz, 1, 1, 1, Math.PI / 2));
    colL(P, 'shell', f.x0, 0, f.z0, f.x1, Y + f.h, f.z1);
  } else if (f.type === 'sink') {
    const cx = (f.x0 + f.x1) / 2, metal = M('chrome'), bz = f.z0 + 0.27;
    // gabinete com portas
    b.box(M('wood:#e8e0d3'), f.x0, Y, f.z0, f.x1, Y + 0.78, f.z1);
    b.box(M('matte:#b8ae9f'), cx - 0.004, Y + 0.08, f.z1, cx + 0.004, Y + 0.74, f.z1 + 0.003);
    for (const s of [-1, 1]) b.box(metal, cx + s * 0.05 - 0.01, Y + 0.56, f.z1, cx + s * 0.05 + 0.01, Y + 0.68, f.z1 + 0.02);
    // bancada e cuba
    b.box(white, f.x0 - 0.02, Y + 0.78, f.z0, f.x1 + 0.02, Y + f.h - 0.03, f.z1 + 0.02);
    b.geo(white, cylG(0.18, 0.13, 0.08, 20), m4(cx, Y + f.h + 0.01, bz, 1, 1, 0.8));
    b.geo(M('plastic:#cfd6da'), cylG(0.15, 0.15, 0.005, 20), m4(cx, Y + f.h + 0.052, bz, 1, 1, 0.8));
    // torneira
    b.geo(metal, cylG(0.014, 0.018, 0.2, 10), m4(cx, Y + f.h + 0.07, f.z0 + 0.05));
    b.geo(metal, cylG(0.012, 0.012, 0.12, 8), m4(cx, Y + f.h + 0.17, f.z0 + 0.1, 1, 1, 1, Math.PI / 2));
    for (const s of [-1, 1]) b.geo(metal, cylG(0.022, 0.022, 0.03, 10), m4(cx + s * 0.1, Y + f.h - 0.015, f.z0 + 0.05));
    // espelho com moldura e luz em cima
    const mx0 = f.x0 - 0.04, mx1 = f.x1 + 0.04;
    b.box(M('glossy:#2f3338'), mx0 - 0.03, Y + 1.13, f.z0, mx1 + 0.03, Y + 1.95, f.z0 + 0.012);
    b.box(M('mirror'), mx0, Y + 1.16, f.z0 + 0.012, mx1, Y + 1.92, f.z0 + 0.016);
    b.box(M('glow:#fff6e0'), cx - 0.22, Y + 1.98, f.z0, cx + 0.22, Y + 2.02, f.z0 + 0.05);
    // toalheiro e toalha
    const rx0 = f.x0 - 0.92, rx1 = f.x0 - 0.2;
    b.box(metal, rx0, Y + 1.32, f.z0 + 0.05, rx1, Y + 1.34, f.z0 + 0.07);
    for (const x of [rx0, rx1 - 0.02]) b.box(metal, x, Y + 1.32, f.z0, x + 0.02, Y + 1.34, f.z0 + 0.06);
    b.box(M('fabric:#3f7f8c'), rx0 + 0.18, Y + 0.82, f.z0 + 0.04, rx1 - 0.18, Y + 1.35, f.z0 + 0.08);
    colL(P, 'shell', f.x0, 0, f.z0, f.x1, Y + f.h, f.z1);
  }
  const labels = { counter: 'Pia da cozinha', shower: 'Chuveiro', toilet: 'Vaso sanitário', sink: 'Pia do banheiro' };
  P.inter.shell.push(proxy(P.shell, f.x0, Y, f.z0, f.x1, Y + Math.max(0.9, f.type === 'shower' ? 2 : f.h), f.z1, { kind: 'fixture', type: f.type, plot: P.i, label: labels[f.type] }));
}

function buildShell(P) {
  const tag = key(P, 'shell');
  removeGroup(tag);
  removeGroup(key(P, 'door'));
  removeGroup(key(P, 'garage'));
  removeLamps(tag);
  removeOccluders(tag);
  dropInter(P.inter.shell);
  if (P.shell) disposeGroup(P.shell);
  if (P.doorG) disposeGroup(P.doorG);
  if (P.garageG) disposeGroup(P.garageG);
  P.doorG = null;
  P.garageG = null;
  P.inDoors = [];
  P.surfaces = [];
  const sh = new THREE.Group();
  P.shell = sh;
  P.group.add(sh);
  const d = P.data;
  const b = new Batch(), wb = new Batch();
  b.box(M('grass'), 0, -0.1, 0, PLOT_W, 0.06, PLOT_D);
  colL(P, 'shell', 0, -0.1, 0, PLOT_W, 0.06, PLOT_D);
  const hedge = (x0, z0, x1, z1) => { b.box(M('hedge'), x0, 0, z0, x1, 1.0, z1); colL(P, 'shell', x0, 0, z0, x1, 1.0, z1); };
  hedge(0.1, 1.2, 0.6, PLOT_D - 0.1);
  hedge(0.6, PLOT_D - 0.6, PLOT_W - (P.pl.edge ? 0.6 : 0.1), PLOT_D - 0.1);
  if (P.pl.edge) hedge(PLOT_W - 0.6, 1.2, PLOT_W - 0.1, PLOT_D - 0.1);
  b.box(M('paver'), 4.4, -0.1, 0, 5.6, 0.1, 3.3);
  colL(P, 'shell', 4.4, -0.1, 0, 5.6, 0.1, 3.3);
  b.box(M('concrete:#c9c4bb'), 19, -0.1, 0, 23, 0.09, 4.05);
  colL(P, 'shell', 19, -0.1, 0, 23, 0.09, 4.05);
  // placa com o nome
  const text = d && d.owner ? `🏠 Casa de ${d.name}` : `Terreno vago • Lote ${P.i + 1}`;
  b.box(M('wood:#6b4a32'), 2.15, 0, 0.95, 2.27, 1.3, 1.07);
  const lc = TX.label(text, { bg: d && d.owner ? 'rgba(20,16,32,0.92)' : 'rgba(70,84,58,0.92)', font: '700 30px Segoe UI' });
  const lt = TX.toTex(lc, { repeat: false });
  const lw = Math.min(2.4, 0.5 * lc.width / lc.height);
  const lmat = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.6 });
  for (const back of [false, true]) {
    const lm = new THREE.Mesh(planeG(lw, 0.5), lmat);
    lm.position.set(2.21, 1.35, back ? 1.005 : 0.995);
    lm.rotation.y = back ? 0 : Math.PI;
    sh.add(lm);
  }
  if (!d || !d.owner) { b.build(sh); wb.build(sh); P.walls = []; return; }

  const L = houseLayout(d.tier);
  P.area = areaOf(P, L);
  const ext = M('plaster:' + EXT_COLORS[P.i % EXT_COLORS.length]);
  const intM = M('plaster:' + wallHex(d.wall));
  for (const r of L.rooms) {
    const fm = r.type === 'bath' ? M('tile:bath') : r.type === 'garage' ? M('floor:cimento') : M('floor:' + d.floor);
    b.box(fm, r.x0, -0.1, r.z0, r.x1, FLOOR_Y, r.z1);
    colL(P, 'shell', r.x0, -0.1, r.z0, r.x1, FLOOR_Y, r.z1);
  }
  b.box(M('concrete:#d9d4cc'), 4.1, -0.1, 3.3, 5.9, FLOOR_Y - 0.03, 4.0);
  colL(P, 'shell', 4.1, -0.1, 3.3, 5.9, FLOOR_Y - 0.03, 4.0);
  for (const w of L.walls) buildWall(P, b, wb, w, ext, intM);
  for (const [x0, z0, x1, z1] of L.roofs) {
    b.box(M('roofcap:#3b3f46'), x0 - 0.35, WALL_H, z0 - 0.35, x1 + 0.35, WALL_H + 0.32, z1 + 0.35);
    b.box(M('ceiling'), x0 + 0.1, WALL_H - 0.03, z0 + 0.1, x1 - 0.1, WALL_H, z1 - 0.1);
    // telhado de verdade: dá para pisar em cima e ninguém atravessa
    colL(P, 'shell', x0 - 0.35, WALL_H - 0.03, z0 - 0.35, x1 + 0.35, WALL_H + 0.32, z1 + 0.35, { roof: true });
  }
  // jardim da frente: floreiras sob as janelas e palmeiras na mansão
  const planter = (x0, x1) => {
    b.box(M('concrete:#bdb6aa'), x0, 0, 3.3, x1, 0.45, 3.86);
    b.box(M('hedge'), x0 + 0.05, 0.45, 3.35, x1 - 0.05, 0.78, 3.82);
    colL(P, 'shell', x0, 0, 3.3, x1, 0.78, 3.86);
  };
  planter(8.3, 10.1);
  if (d.tier >= 1) planter(13.6, 16.4);
  if (d.tier >= 3) {
    const m4 = new THREE.Matrix4();
    const palm = (x, z) => {
      for (let i = 0; i < 6; i++) { m4.makeTranslation(x + i * 0.05, 0.4 + i * 0.8, z); b.geo(M('wood:#8a6a48'), cylG(0.15 - i * 0.012, 0.17 - i * 0.012, 0.82, 8), m4); }
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, a, 0, 'YXZ'));
        m4.compose(new THREE.Vector3(x + 0.3 + Math.sin(a) * 0.95, 4.95, z + Math.cos(a) * 0.95), q, new THREE.Vector3(1, 1, 1));
        b.geo(M('matte:#3f8f3a'), boxG(0.55, 0.05, 2.1), m4);
      }
      colL(P, 'shell', x - 0.25, 0, z - 0.25, x + 0.25, 5, z + 0.25);
    };
    palm(1.7, 2.6);
    palm(24.6, 2.6);
    palm(2.0, 23.5);
    palm(22.6, 23.8);
  }
  b.box(M('wood:#8a5a3a'), 3.6, WALL_H - 0.6, 3.75, 6.4, WALL_H - 0.45, 3.9);
  const wl = plotToWorld(P.pl, 6.1, 3.7);
  addLamp({ x: wl[0], y: 2.4, z: wl[1], color: '#ffd59a', i: 6, d: 7, night: true, tag });
  b.box(M('glow:#ffe2a8'), 6.0, 2.3, 3.82, 6.2, 2.5, 3.9);
  for (const r of L.rooms) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    b.box(M('glow:#fff3dc'), cx - 0.28, WALL_H - 0.07, cz - 0.28, cx + 0.28, WALL_H - 0.03, cz + 0.28);
    const [wx, wz] = plotToWorld(P.pl, cx, cz);
    addLamp({ x: wx, y: 2.45, z: wz, color: '#ffe6c4', i: 10, d: 9, tag, area: P.area });
  }
  for (const r of L.rooms) if (r.type === 'bath') bathWalls(b, L, r);
  for (const f of L.fixtures) buildFixture(P, b, f);
  if (L.pool) {
    const p = L.pool, [d0, d1, d2, d3] = p.deck;
    const deck = (x0, z0, x1, z1) => { b.box(M('deck'), x0, -0.1, z0, x1, FLOOR_Y, z1); colL(P, 'shell', x0, -0.1, z0, x1, FLOOR_Y, z1); };
    deck(d0, d1, d2, p.z0 - 0.3); deck(d0, p.z1 + 0.3, d2, d3); deck(d0, p.z0 - 0.3, p.x0 - 0.3, p.z1 + 0.3); deck(p.x1 + 0.3, p.z0 - 0.3, d2, p.z1 + 0.3);
    b.box(M('marble'), p.x0 - 0.3, -0.1, p.z0 - 0.3, p.x1 + 0.3, FLOOR_Y + 0.04, p.z0);
    b.box(M('marble'), p.x0 - 0.3, -0.1, p.z1, p.x1 + 0.3, FLOOR_Y + 0.04, p.z1 + 0.3);
    b.box(M('marble'), p.x0 - 0.3, -0.1, p.z0, p.x0, FLOOR_Y + 0.04, p.z1);
    b.box(M('marble'), p.x1, -0.1, p.z0, p.x1 + 0.3, FLOOR_Y + 0.04, p.z1);
    b.box(M('tile:bath'), p.x0, -1.3, p.z0, p.x1, -1.2, p.z1);
    for (const [x0, z0, x1, z1] of [[p.x0, p.z0, p.x1, p.z0 + 0.05], [p.x0, p.z1 - 0.05, p.x1, p.z1], [p.x0, p.z0, p.x0 + 0.05, p.z1], [p.x1 - 0.05, p.z0, p.x1, p.z1]]) b.box(M('tile:bath'), x0, -1.3, z0, x1, 0.0, z1);
    b.box(M('water'), p.x0 + 0.05, -1.2, p.z0 + 0.05, p.x1 - 0.05, FLOOR_Y - 0.1, p.z1 - 0.05);
    colL(P, 'shell', p.x0 - 0.3, 0, p.z0 - 0.3, p.x1 + 0.3, 1.0, p.z1 + 0.3);
    for (const x of [d0 + 0.6, d2 - 1.4]) {
      b.box(M('plastic:#f4f4f4'), x, FLOOR_Y, d1 + 0.3, x + 0.7, FLOOR_Y + 0.35, d1 + 0.3 + 1.8);
      b.box(M('fabric:#2a9d8f'), x + 0.05, FLOOR_Y + 0.35, d1 + 0.35, x + 0.65, FLOOR_Y + 0.42, d1 + 0.3 + 1.75);
    }
  }
  b.build(sh);
  P.walls = wb.build(sh);
  for (const m of P.walls) m.userData.wall = true;
  buildDoor(P, L);
  buildGarage(P, L);
  addOccluders(tag, sh);
}

// retângulo da casa no mundo, para saber quando alguém está dentro
function areaOf(P, L) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const r of L.rooms) for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z1]]) {
    const [wx, wz] = plotToWorld(P.pl, x, z);
    x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz);
  }
  return [x0, z0, x1, z1];
}

// portão de enrolar da garagem
function buildGarage(P, L) {
  const gd = L.garageDoor;
  if (!gd) return;
  const g = new THREE.Group();
  g.position.set(0, gd.top, gd.z);
  P.group.add(g);
  P.garageG = g;
  const b = new Batch(), slats = 10, h = gd.top - 0.02;
  for (let i = 0; i < slats; i++) {
    const y1 = -h * i / slats, y0 = -h * (i + 1) / slats;
    b.box(M('plastic:#d9dcdf'), gd.x0 + 0.02, y0 + 0.012, -0.03, gd.x1 - 0.02, y1, 0.03);
    b.box(M('matte:#8e949a'), gd.x0 + 0.02, y0, -0.022, gd.x1 - 0.02, y0 + 0.012, 0.022);
  }
  const hx = (gd.x0 + gd.x1) / 2;
  b.box(M('matte:#3a3f46'), hx - 0.3, -h + 0.12, -0.05, hx + 0.3, -h + 0.16, 0.05);
  b.build(g);
  // ao enrolar, o clique fica lá em cima, sem atrapalhar quem olha para dentro
  P.inter.shell.push(proxy(g, gd.x0, -h, -0.08, gd.x1, 0, 0.08, { kind: 'garage', plot: P.i, label: 'Portão da garagem' }));
  // caixa do rolo e interruptores dos dois lados da parede
  const s = new Batch();
  s.box(M('matte:#6c7278'), gd.x0, gd.top - 0.04, gd.z + 0.1, gd.x1, gd.top + 0.2, gd.z + 0.34);
  for (const side of [-1, 1]) {
    const z = gd.z + side * 0.105;
    s.box(M('plastic:#f1f1f1'), gd.x0 - 0.42, 1.2, Math.min(z, z + side * 0.015), gd.x0 - 0.3, 1.38, Math.max(z, z + side * 0.015));
    s.box(M('emit:#35d07f'), gd.x0 - 0.38, 1.3, Math.min(z, z + side * 0.02), gd.x0 - 0.34, 1.34, Math.max(z, z + side * 0.02));
    P.inter.shell.push(proxy(P.shell, gd.x0 - 0.46, 1.14, Math.min(z, z + side * 0.05), gd.x0 - 0.26, 1.44, Math.max(z, z + side * 0.05), { kind: 'garage', plot: P.i, label: 'Portão da garagem' }));
  }
  s.build(P.shell);
  P.garageT = P.garageOpen ? 1 : 0;
  g.scale.y = Math.max(0.03, 1 - P.garageT);
  garageCollider(P);
}

function garageCollider(P) {
  removeGroup(key(P, 'garage'));
  const gd = P.data && P.data.owner ? houseLayout(P.data.tier).garageDoor : null;
  if (gd && !P.garageOpen) colL(P, 'garage', gd.x0, 0, gd.z - 0.08, gd.x1, gd.top, gd.z + 0.08);
}

function setGarage(P, open) {
  if (P.garageOpen === open) return;
  P.garageOpen = open;
  garageCollider(P);
}

// chegando de carro em casa, o portão abre sozinho; indo embora, ele fecha
let garageCd = 0;
export function updateGarageAuto(dt, player) {
  garageCd -= dt;
  const P = myPlot();
  if (!P || !P.data || !P.data.owner || player.mode !== 'drive' || garageCd > 0) return;
  const gd = houseLayout(P.data.tier).garageDoor;
  if (!gd) return;
  const [wx, wz] = plotToWorld(P.pl, (gd.x0 + gd.x1) / 2, gd.z);
  const d = Math.hypot(player.car.x - wx, player.car.z - wz);
  let want = null;
  if (d < 9 && !P.garageOpen) want = true;
  else if (d > 15 && P.garageOpen) want = false;
  if (want === null) return;
  garageCd = 1.5;
  net.call('garage', { plot: P.i, open: want }).catch(() => {});
}

function buildDoor(P, L) {
  const dg = new THREE.Group();
  const md = L.mainDoor;
  dg.position.set(md.x - md.w / 2, FLOOR_Y, md.z);
  P.group.add(dg);
  P.doorG = dg;
  const leaf = new THREE.Group();
  dg.add(leaf);
  const b = new Batch();
  b.box(M('wood:#5a3b25'), 0.02, 0, -0.03, md.w - 0.02, 2.1, 0.03);
  b.box(M('wood:#4a2f1d'), 0.15, 0.3, 0.03, md.w - 0.15, 0.32, 0.04);
  b.box(M('wood:#4a2f1d'), 0.15, 1.6, 0.03, md.w - 0.15, 1.62, 0.04);
  b.box(M('gold'), md.w - 0.14, 1.0, -0.07, md.w - 0.1, 1.04, 0.07);
  b.build(leaf);
  P.inter.shell.push(proxy(leaf, 0, 0, -0.06, md.w, 2.1, 0.06, { kind: 'door', plot: P.i, label: 'Porta' }));
  P.doorAngle = P.doorOpen ? -Q : 0;
  dg.rotation.y = P.doorAngle;
  doorCollider(P);
}

function doorCollider(P) {
  removeGroup(key(P, 'door'));
  if (!P.data || !P.data.owner) return;
  const md = houseLayout(P.data.tier).mainDoor;
  const x0 = md.x - md.w / 2;
  if (P.doorOpen) colL(P, 'door', x0 - 0.05, 0, md.z, x0 + 0.08, 2.2, md.z + md.w + 0.05);
  else colL(P, 'door', x0, 0, md.z - 0.08, x0 + md.w, 2.2, md.z + 0.08);
}

function setDoor(P, open) {
  if (P.doorOpen === open) return;
  P.doorOpen = open;
  doorCollider(P);
}

// ---------------------------------------------------------------- móveis
// ângulo múltiplo de 90°? (aí a colisão continua sendo uma caixa alinhada, como sempre foi)
export const axisAligned = r => Math.abs(Math.sin(2 * (r || 0))) < 1e-4;

// Itens de parede podem ser inclinados (tilt = giro no plano da parede)
export function wallExtent(def, tilt = 0) {
  const { w, h } = def.pl, c = Math.abs(Math.cos(tilt)), s = Math.abs(Math.sin(tilt));
  return { w: c * w + s * h, h: s * w + c * h };
}

// Pegada do item no chão do lote: retângulo orientado { cx, cz, hx, hz, c, s }
export function footprint(def, it) {
  const r = it.r || 0, c = Math.cos(r), s = Math.sin(r);
  const { w, d } = def.pl;
  if (def.pl.on === 'wall') {
    const e = wallExtent(def, it.tilt);
    return { cx: it.x + s * d / 2, cz: it.z + c * d / 2, hx: e.w / 2, hz: d / 2, c, s };
  }
  return { cx: it.x, cz: it.z, hx: w / 2, hz: d / 2, c, s };
}

// Caixa alinhada que envolve o item (limites do lote, colisão de itens não girados)
export function itemRect(def, it) {
  const f = footprint(def, it);
  const ex = Math.abs(f.c) * f.hx + Math.abs(f.s) * f.hz, ez = Math.abs(f.s) * f.hx + Math.abs(f.c) * f.hz;
  let y0 = it.y, y1 = it.y + def.pl.h;
  if (def.pl.on === 'wall') { const hh = wallExtent(def, it.tilt).h / 2; y0 = it.y - hh; y1 = it.y + hh; }
  return { x0: f.cx - ex, x1: f.cx + ex, z0: f.cz - ez, z1: f.cz + ez, y0, y1 };
}

// Superfície de apoio (tampo) de um item girado: retângulo orientado no lote + AABB para busca rápida
function surfRect(rect, it) {
  const [x0, z0, x1, z1, h] = rect;
  const r = it.r || 0, c = Math.cos(r), s = Math.sin(r);
  const lx = (x0 + x1) / 2, lz = (z0 + z1) / 2;
  const cx = it.x + lx * c + lz * s, cz = it.z - lx * s + lz * c;
  const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
  const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
  return { cx, cz, hx, hz, c, s, r, x0: cx - ex, x1: cx + ex, z0: cz - ez, z1: cz + ez, y: it.y + h };
}

const LAMP_INFO = {
  lamp_floor: [1.5, '#ffd9a0', 6, 7], lamp_table: [0.36, '#ffd9a0', 3, 4.5], globe_lamp: [0.14, '#ffe2b0', 2, 3.5],
  light_ring: [1.42, '#f4f8ff', 4, 5], light_softbox: [1.5, '#fffaf0', 5, 6], neon_live: [0, '#ff2d55', 3, 4], hex_lights: [0, '#b18cff', 2.5, 4],
  aquarium: [0.45, '#bfe8ff', 1.5, 3], light_key: [0.5, '#fff6ea', 3.5, 4.5], light_bar: [0.38, '#fff1dc', 2.5, 3.5], light_tube: [0.8, '#b18cff', 2.5, 4],
};

let boxProto = null;
function buildFurniture(P) {
  const tag = key(P, 'furn');
  removeGroup(tag);
  removeLamps(tag);
  unregisterScreens(tag);
  dropInter(P.inter.furn);
  if (P.furn) disposeGroup(P.furn);
  P.surfaces = P.surfaces.filter(s => s.uid === null);
  const fg = new THREE.Group();
  P.furn = fg;
  P.group.add(fg);
  const d = P.data;
  if (!d || !d.owner) return;
  const placed = d.placed || [];
  const cases = placed.filter(it => ITEMS[it.id] && ITEMS[it.id].cat === 'case');
  for (const it of placed) {
    const def = ITEMS[it.id];
    if (!def || !def.pl) continue;
    const obj = itemObject(it.id, it.d);
    obj.position.set(it.x, it.y, it.z);
    obj.rotation.set(0, it.r, def.pl.on === 'wall' ? it.tilt || 0 : 0);
    obj.userData.uid = it.uid;
    // móvel fica embaixo do teto: a casa já faz a sombra
    obj.traverse(o => { o.castShadow = false; });
    fg.add(obj);
    const rect = itemRect(def, it);
    if (def.pl.solid && def.pl.on !== 'wall') {
      if (axisAligned(it.r)) colL(P, 'furn', rect.x0, rect.y0, rect.z0, rect.x1, rect.y1, rect.z1, { uid: it.uid });
      else {
        // girado num ângulo qualquer: caixa orientada (colisão do tamanho certo, sem "paredes invisíveis")
        const f = footprint(def, it);
        const [wx, wz] = plotToWorld(P.pl, f.cx, f.cz);
        addBox(obbBox(wx, wz, f.hx, f.hz, it.r + P.pl.rot, rect.y0, rect.y1, { uid: it.uid }), tag);
      }
    }
    const { w, h, d: dp } = def.pl;
    const ph = Math.max(h, 0.08), pd = Math.max(dp, 0.08);
    const it2 = { kind: 'item', plot: P.i, uid: it.uid, id: it.id, label: def.name };
    if (def.pl.on === 'wall') P.inter.furn.push(proxy(obj, -w / 2, -ph / 2, 0, w / 2, ph / 2, pd, it2));
    else P.inter.furn.push(proxy(obj, -w / 2, 0, -pd / 2, w / 2, ph, pd / 2, it2));
    for (const s of surfacesOf(it.id)) P.surfaces.push({ ...surfRect(s, it), uid: it.uid });
    obj.traverse(o => {
      const sc = o.userData && o.userData.screen;
      if (!sc) return;
      if (sc.tv) registerScreen({ mesh: o, kind: 'tv', on: !!(it.d && it.d.on), tag });
      else if (sc.arcade) registerScreen({ mesh: o, kind: 'arcade', on: !(it.d && it.d.on === false), tag });
      else {
        let best = null, bd = RULES.peripheralRange;
        for (const c of cases) { const dd = Math.hypot(c.x - it.x, c.z - it.z); if (dd <= bd) { bd = dd; best = c; } }
        registerScreen({ mesh: o, kind: 'monitor', owner: d.owner, pc: best ? best.uid : null, tag });
      }
    });
    const li = LAMP_INFO[it.id];
    if (li && !(it.d && it.d.on === false)) {
      let lx = it.x, lz = it.z;
      if (def.pl.on === 'wall') { lx += Math.sin(it.r) * 0.4; lz += Math.cos(it.r) * 0.4; }
      const [wx, wz] = plotToWorld(P.pl, lx, lz);
      addLamp({ x: wx, y: it.y + li[0], z: wz, color: li[1], i: li[2], d: li[3], tag, area: P.area });
    }
    if (it.id === 'tv_50' && it.d && it.d.on) {
      const [wx, wz] = plotToWorld(P.pl, it.x + Math.sin(it.r) * 0.6, it.z + Math.cos(it.r) * 0.6);
      addLamp({ x: wx, y: it.y + 0.5, z: wz, color: '#9ec9ff', i: 2, d: 4, tag, area: P.area });
    }
  }
}

function buildBoxes(P) {
  dropInter(P.inter.boxes);
  if (P.boxes) P.boxes.removeFromParent();
  const g = new THREE.Group();
  P.boxes = g;
  P.group.add(g);
  const d = P.data;
  if (!d || !d.boxes || !d.boxes.length) return;
  if (!boxProto) { boxProto = buildBox(); mergeModel(boxProto); boxProto.traverse(o => { if (o.isMesh) o.userData.own = false; }); }
  d.boxes.forEach((bx, k) => {
    const o = boxProto.clone();
    const x = 6.8 + (k % 3) * 0.56, z = 2.4 - Math.floor(k / 3) % 3 * 0.5, y = 0.06 + Math.floor(k / 9) * 0.38;
    o.position.set(x, y, z);
    o.rotation.y = (k * 0.37) % 0.4 - 0.2;
    g.add(o);
    const def = ITEMS[bx.id];
    P.inter.boxes.push(proxy(o, -0.27, 0, -0.23, 0.27, 0.4, 0.23, { kind: 'box', plot: P.i, uid: bx.uid, owner: d.owner, label: `📦 Encomenda: ${def ? def.name : 'caixa'}` }));
  });
}

// ---------------------------------------------------------------- por quadro
let cullT = 0;
export function updatePlots(dt, cam) {
  for (const P of plots) {
    if (!P.doorG) continue;
    const target = P.doorOpen ? -Q : 0;
    if (Math.abs(P.doorAngle - target) > 0.001) {
      P.doorAngle += (target - P.doorAngle) * Math.min(1, dt * 8);
      P.doorG.rotation.y = P.doorAngle;
    }
  }
  for (const P of plots) {
    if (P.garageG) {
      const target = P.garageOpen ? 1 : 0;
      if (Math.abs(P.garageT - target) > 0.001) {
        P.garageT += Math.sign(target - P.garageT) * Math.min(Math.abs(target - P.garageT), dt * 0.7);
        P.garageG.scale.y = Math.max(0.03, 1 - P.garageT);
      }
    }
    // portas de dentro: abrem para quem chega perto
    if (!P.inDoors.length || P.center.distanceTo(cam) > 45) continue;
    for (const d of P.inDoors) {
      let near = G.player && G.player.mode !== 'drive' && Math.hypot(G.player.pos.x - d.x, G.player.pos.z - d.z) < 1.5;
      if (!near && G.lastPos) for (const [id, v] of G.lastPos) if (S.players.has(id) && Math.hypot(v[0] - d.x, v[2] - d.z) < 1.5) { near = true; break; }
      const target = near ? 1 : 0;
      if (Math.abs(d.t - target) > 0.002) {
        d.t += (target - d.t) * Math.min(1, dt * 7);
        d.g.rotation.y = d.rot0 + d.t * d.dq;
      }
    }
  }
  cullT -= dt;
  if (cullT > 0) return;
  cullT = 0.5;
  for (const P of plots) if (P.furn) P.furn.visible = P.center.distanceTo(cam) < 70;
}

// lote em que um ponto (mundo) está, com coordenadas locais
export function plotAtWorld(x, z) {
  for (const P of plots) {
    const pl = P.pl;
    const lx = pl.rot === 0 ? x - pl.ox : pl.ox - x;
    const lz = pl.rot === 0 ? z - pl.oz : pl.oz - z;
    if (lx >= 0 && lx <= PLOT_W && lz >= 0 && lz <= PLOT_D) return { P, lx, lz };
  }
  return null;
}
export function myPlot() { return S.me ? plots[S.me.plot] : null; }
