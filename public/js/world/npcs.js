// Vida na cidade: carros circulando e pedestres (simulados localmente em cada jogador).
import * as THREE from 'three';
import { G } from '../core.js';
import { createCar } from '../engine/vehicles.js';
import { createAvatar, animateAvatar, avatarLod } from '../engine/avatar.js';
import { addBox, removeGroup } from './colliders.js';
import { TRAFFIC_LOOPS } from '/shared/city.js';
import { CAR_COLORS } from '/shared/data.js';

const loops = TRAFFIC_LOOPS.map(pts => {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len, s0: total });
    total += len;
  }
  return { segs, total };
});

function at(loop, s) {
  s = ((s % loop.total) + loop.total) % loop.total;
  for (const g of loop.segs) {
    if (s <= g.s0 + g.len) {
      const t = (s - g.s0) / g.len;
      return { x: g.a[0] + (g.b[0] - g.a[0]) * t, z: g.a[1] + (g.b[1] - g.a[1]) * t, h: Math.atan2(g.b[0] - g.a[0], g.b[1] - g.a[1]) };
    }
  }
  return { x: 0, z: 0, h: 0 };
}

const traffic = [];
const peds = [];
const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const SHIRTS = ['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8338ec', '#ffbe0b', '#3a86ff', '#fb5607', '#6c757d'];
const PED_LINES = [
  [[-115, -7], [115, -7]], [[-84, 7.2], [84, 7.2]], [[-84, 70], [84, 70]], [[-100, 84], [100, 84]],
  [[-102, 12], [-102, 80]], [[102, 12], [102, 80]], [[-60, -10.5], [50, -10.5]], [[-80, 10.5], [16, 10.5]],
];

export function initNpcs(scene, light = false) {
  const types = ['popular', 'hatch', 'suv', 'popular', 'hatch', 'gt'];
  const perLoop = light ? 2 : 4;
  loops.forEach((loop, li) => {
    for (let i = 0; i < perLoop; i++) {
      const obj = createCar(types[(i + li * 2) % types.length], CAR_COLORS[(i * 3 + li * 5) % CAR_COLORS.length], { driver: true });
      scene.add(obj);
      traffic.push({ loop, s: loop.total * (i / perLoop) + li * 30, v: 0, vmax: 8 + Math.random() * 3, obj });
    }
  });
  for (let i = 0; i < (light ? 6 : 14); i++) {
    const line = PED_LINES[i % PED_LINES.length];
    const av = createAvatar({ skin: SKINS[i % 5], hair: ['#2b1d14', '#5a3b25', '#d4a017', '#111', '#8b4513'][i % 5], hairStyle: i % 6, shirt: SHIRTS[i % SHIRTS.length], pants: ['#2d3142', '#3d5a80', '#495057', '#6b4f3a'][i % 4], shoes: '#ddd' });
    scene.add(av.root);
    peds.push({ av, line, t: Math.random(), dir: Math.random() < 0.5 ? 1 : -1, speed: 1.1 + Math.random() * 0.5, wait: 0 });
  }
}

const tmp = new THREE.Vector3();
let colT = 0;
export function updateNpcs(dt, t, playerPos, playerCar) {
  const cam = G.camera ? G.camera.position : null;
  for (const c of traffic) {
    const p = at(c.loop, c.s);
    let block = false;
    const fx = Math.sin(p.h), fz = Math.cos(p.h);
    const check = (x, z, dist) => {
      const dx = x - p.x, dz = z - p.z;
      const ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      return ahead > 0 && ahead < dist && lat < 2.2;
    };
    if (playerPos && check(playerPos.x, playerPos.z, 9)) block = true;
    if (playerCar && check(playerCar.x, playerCar.z, 11)) block = true;
    for (const o of traffic) if (o !== c && o.loop === c.loop) { const q = at(o.loop, o.s); if (check(q.x, q.z, 10)) block = true; }
    if (G.lastPos) for (const v of G.lastPos.values()) if (check(v[0], v[2], v[4] === 5 ? 11 : 9)) block = true;
    const target = block ? 0 : c.vmax;
    c.v += Math.max(-10 * dt, Math.min(4 * dt, target - c.v));
    c.s += c.v * dt;
    const q = at(c.loop, c.s);
    const ahead = at(c.loop, c.s + 3);
    c.obj.position.set(q.x, 0.02, q.z);
    const h = Math.atan2(ahead.x - q.x, ahead.z - q.z);
    c.obj.rotation.y = h;
    if (cam) {
      const d = Math.hypot(q.x - cam.x, q.z - cam.z), far = d > 45;
      c.obj.visible = d < 240;
      // longe, a roda é só o pneu: o aro são 4 desenhos a mais que quase não aparecem
      if (c.far !== far) { c.far = far; for (const w of c.obj.userData.wheels || []) if (w.children[1]) w.children[1].visible = !far; }
      if (!far) for (const w of c.obj.userData.wheels || []) w.children.forEach(m => { m.rotation.x += c.v * dt / 0.33; });
    }
  }
  for (const p of peds) {
    const [a, b] = p.line;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const x = a[0] + (b[0] - a[0]) * p.t, z = a[1] + (b[1] - a[1]) * p.t;
    let moving = true;
    if (playerPos) {
      const d = Math.hypot(playerPos.x - x, playerPos.z - z);
      if (d < 1.1) moving = false;
    }
    if (p.wait > 0) { p.wait -= dt; moving = false; }
    else if (Math.random() < dt * 0.02) p.wait = 2 + Math.random() * 4;
    if (moving) {
      p.t += p.dir * p.speed * dt / len;
      if (p.t > 1 || p.t < 0) { p.dir *= -1; p.t = Math.max(0, Math.min(1, p.t)); }
    }
    p.av.root.position.set(x, 0.15, z);
    const hd = Math.atan2((b[0] - a[0]) * p.dir, (b[1] - a[1]) * p.dir);
    p.av.root.rotation.y = hd;
    const pd = cam ? Math.hypot(x - cam.x, z - cam.z) : 0;
    avatarLod(p.av, pd > 100 ? 2 : pd > 26 ? 1 : 0);
    if (pd <= 100) animateAvatar(p.av, moving ? 1 : 0, t + p.speed * 10);
  }
  colT -= dt;
  if (colT <= 0) {
    colT = 0.1;
    removeGroup('npc');
    for (const c of traffic) {
      const pp = c.obj.position, r = c.obj.rotation.y;
      const ca = Math.abs(Math.cos(r)), sa = Math.abs(Math.sin(r));
      const hx = (1.8 * ca + 4.2 * sa) / 2, hz = (1.8 * sa + 4.2 * ca) / 2;
      addBox({ x0: pp.x - hx, y0: 0, z0: pp.z - hz, x1: pp.x + hx, y1: 1.5, z1: pp.z + hz, npc: true }, 'npc');
    }
  }
  void tmp;
}
