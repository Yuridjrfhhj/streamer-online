// Outros jogadores (avatares interpolados) e todos os veículos dos jogadores.
import * as THREE from 'three';
import { G, S } from '../core.js';
import { createAvatar, setLook, animateAvatar, nameSprite } from '../engine/avatar.js';
import { createCar, carSize, seatOf } from '../engine/vehicles.js';
import { addBox, removeGroup, groundAt } from './colliders.js';
import { proxy } from './city.js';
import { CARS } from '/shared/data.js';

const avatars = new Map();
const cars = new Map();

const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

function dropProxy(m) { const i = G.inter.indexOf(m); if (i >= 0) G.inter.splice(i, 1); }

export function setPlayers(list) {
  S.players = new Map(list.map(p => [p.id, p]));
  for (const p of list) if (p.id !== S.myId) ensureAvatar(p);
  for (const [id, a] of avatars) {
    if (!S.players.has(id)) { a.av.root.removeFromParent(); dropProxy(a.proxy); avatars.delete(id); }
  }
}

function ensureAvatar(p) {
  let a = avatars.get(p.id);
  if (!a) {
    const av = createAvatar(p.look);
    G.scene.add(av.root);
    av.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    a = { av, pos: new THREE.Vector3(), target: new THREE.Vector3(), ry: 0, tRy: 0, mode: 0, car: 0, init: false, tagKey: '', tag: null, last: new THREE.Vector3() };
    a.proxy = proxy(av.root, -0.32, 0, -0.32, 0.32, 1.9, 0.32, { kind: 'player', id: p.id, label: p.name });
    avatars.set(p.id, a);
    const pos = G.lastPos && G.lastPos.get(p.id);
    if (pos) applyPos(a, pos);
  }
  setLook(a.av, p.look);
  a.proxy.userData.it.label = p.name + (p.live ? ' (ao vivo)' : '');
  const tagKey = `${p.name}|${!!p.live}`;
  if (tagKey !== a.tagKey) {
    a.tagKey = tagKey;
    if (a.tag) a.tag.removeFromParent();
    a.tag = nameSprite(p.live ? `${p.name}  •  AO VIVO` : p.name, p.live ? { dot: '#ff2d55', bg: 'rgba(120,10,35,0.85)' } : {});
    a.tag.position.y = 2.2;
    a.av.root.add(a.tag);
  }
}

function applyPos(a, [x, y, z, ry, mode, car]) {
  a.target.set(x, y, z);
  a.tRy = ry;
  a.mode = mode;
  a.car = car || 0;
  if (!a.init || a.pos.distanceTo(a.target) > 12) { a.pos.copy(a.target); a.ry = ry; a.init = true; }
}

export function onPositions(list) {
  G.lastPos ||= new Map();
  for (const e of list) {
    const [id] = e;
    if (id === S.myId) continue;
    G.lastPos.set(id, e.slice(1));
    const a = avatars.get(id);
    if (a) applyPos(a, e.slice(1));
  }
}

export function updateOthers(dt, t) {
  const k = 1 - Math.exp(-dt * 12);
  for (const a of avatars.values()) {
    a.last.copy(a.pos);
    a.pos.lerp(a.target, k);
    a.ry = lerpAngle(a.ry, a.tRy, k);
    if (a.car) {
      const c = cars.get(a.car);
      if (c) {
        c.obj.position.set(a.pos.x, a.pos.y, a.pos.z);
        c.obj.rotation.y = a.ry;
        const sp = a.pos.distanceTo(a.last) / Math.max(dt, 1e-3);
        for (const w of c.obj.userData.wheels || []) w.children.forEach(m => { m.rotation.x += sp * dt / 0.33; });
        const def = CARS.find(x => x.id === c.data.id);
        sitDriver(a.av, def ? def.type : 'popular', a.pos.x, a.pos.y, a.pos.z, a.ry, t);
      } else a.av.root.visible = false;
      continue;
    }
    a.av.root.visible = true;
    a.av.root.scale.setScalar(1);
    a.av.root.position.copy(a.pos);
    a.av.root.rotation.y = a.ry + Math.PI;
    animateAvatar(a.av, a.mode === 5 ? 0 : a.mode, t);
  }
  updateSelfDriver(t);
  carColTimer -= dt;
  if (carColTimer <= 0) { carColTimer = 0.4; rebuildCarColliders(); }
}

// coloca o boneco no banco do carro, ou em cima da moto
function sitDriver(av, type, x, y, z, ry, t) {
  const s = seatOf(type);
  const c = Math.cos(ry), n = Math.sin(ry);
  av.root.visible = true;
  av.root.scale.setScalar(s.scale);
  av.root.position.set(x + c * s.x + n * s.z, y + s.y, z - n * s.x + c * s.z);
  av.root.rotation.y = ry;
  animateAvatar(av, s.pose === 'moto' ? 7 : 6, t);
}

// o próprio jogador só aparece quando está dirigindo (a câmera fica atrás do veículo)
let selfAv = null;
function updateSelfDriver(t) {
  const pl = G.player;
  const k = pl && pl.mode === 'drive' ? pl.car : null;
  if (!k) { if (selfAv) selfAv.root.visible = false; return; }
  if (!selfAv) {
    selfAv = createAvatar(S.me.look);
    selfAv.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    G.scene.add(selfAv.root);
  }
  setLook(selfAv, S.me.look);
  sitDriver(selfAv, k.def.type, k.x, k.y, k.z, k.heading, t);
}

// ---------------------------------------------------------------- veículos
let carColTimer = 0, carColKey = '';

export function setCars(list) {
  S.cars = list;
  const seen = new Set();
  for (const c of list) {
    seen.add(c.uid);
    let o = cars.get(c.uid);
    const def = CARS.find(x => x.id === c.id);
    if (!def) continue;
    const vk = c.id + c.color;
    if (!o || o.vk !== vk) {
      if (o) { o.obj.removeFromParent(); dropProxy(o.proxy); }
      const obj = createCar(def.type, c.color);
      G.scene.add(obj);
      const sz = carSize(def.type);
      o = { obj, vk, data: c };
      o.proxy = proxy(obj, -sz.w / 2, 0, -sz.l / 2, sz.w / 2, 1.5, sz.l / 2, { kind: 'car', uid: c.uid, owner: c.owner, label: def.name });
      cars.set(c.uid, o);
      o.obj.position.set(c.x, groundAt(c.x, c.z, 0.5), c.z);
      o.obj.rotation.y = c.r;
    }
    o.data = c;
    const drivenByMe = G.player && G.player.car && G.player.car.uid === c.uid;
    if (!drivenByMe && !drivenByOther(c.uid)) {
      o.obj.position.set(c.x, groundAt(c.x, c.z, 0.5), c.z);
      o.obj.rotation.y = c.r;
    }
  }
  for (const [uid, o] of cars) if (!seen.has(uid)) { o.obj.removeFromParent(); dropProxy(o.proxy); cars.delete(uid); }
  carColKey = '';
  rebuildCarColliders();
}

function drivenByOther(uid) { for (const a of avatars.values()) if (a.car === uid) return true; return false; }
export function getCarObj(uid) { const o = cars.get(uid); return o ? o.obj : null; }
export function carData(uid) { const o = cars.get(uid); return o ? o.data : null; }

function rebuildCarColliders() {
  const driven = [];
  for (const a of avatars.values()) if (a.car) driven.push(a.car);
  if (G.player && G.player.car) driven.push(G.player.car.uid);
  const key = driven.sort().join(',') + '|' + cars.size;
  if (key === carColKey) return;
  carColKey = key;
  removeGroup('cars');
  for (const [uid, o] of cars) {
    if (driven.includes(uid)) continue;
    const def = CARS.find(x => x.id === o.data.id);
    const sz = carSize(def.type);
    const p = o.obj.position, r = o.obj.rotation.y;
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const hx = (sz.w * c + sz.l * s) / 2, hz = (sz.w * s + sz.l * c) / 2;
    addBox({ x0: p.x - hx, y0: p.y, z0: p.z - hz, x1: p.x + hx, y1: p.y + 1.4, z1: p.z + hz, car: uid }, 'cars');
  }
}

export function avatarOf(id) { const a = avatars.get(id); return a ? a.av : null; }
