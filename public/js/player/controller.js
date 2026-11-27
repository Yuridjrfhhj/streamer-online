// Controle do jogador: andar (1ª pessoa), sentar, dormir e dirigir (3ª pessoa).
import * as THREE from 'three';
import { G, S, settings } from '../core.js';
import { net } from '../net.js';
import { input, takeMouse, down } from './input.js';
import { touch } from './touchstate.js';
import { collideCylinder, collision } from '../world/colliders.js';
import { CARS } from '/shared/data.js';
import { carSize } from '../engine/vehicles.js';
import { getCarObj } from '../world/others.js';
import { engineSound, sfx } from '../audio.js';
import { ui, toast } from '../ui/ui.js';

export const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0, onGround: true,
  mode: 'walk', seat: null, sleep: null, car: null, bob: 0, net: 0, sendT: 0, frozen: false,
};
const EYE = 1.62, R = 0.3, HGT = 1.75;
const tmp = new THREE.Vector3();

export function spawnAt(p) {
  player.pos.set(p.x, (p.y ?? 0.2) + 0.05, p.z);
  player.yaw = p.ry || 0;
  player.pitch = 0;
  player.vy = 0;
  player.mode = 'walk';
}

function lookAt(cam, from, to) {
  cam.position.copy(from);
  const d = tmp.copy(to).sub(from);
  const yaw = Math.atan2(-d.x, -d.z);
  const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  cam.rotation.set(pitch, yaw, 0);
  return { yaw, pitch };
}

export function updatePlayer(dt) {
  const cam = G.camera;
  if (player.mode === 'drive') { updateDrive(dt); return; }
  const [mx, my] = takeMouse();
  const canLook = (input.locked || touch.on) && !ui.anyOpen();
  if (canLook && (player.mode === 'walk' || player.mode === 'chair')) {
    const s = 0.0022 * settings.sens;
    player.yaw -= mx * s;
    player.pitch -= my * s * (settings.invertY ? -1 : 1);
    player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
  }
  if (player.mode === 'walk') {
    walk(dt, canLook && !player.frozen);
    player.bob += player.net ? dt * (player.net === 2 ? 13 : 9) : 0;
    const bob = player.net && player.onGround ? Math.sin(player.bob) * 0.035 : 0;
    cam.position.set(player.pos.x, player.pos.y + EYE + bob, player.pos.z);
    cam.rotation.set(player.pitch, player.yaw, 0);
  } else if (player.mode === 'seat') {
    const s = player.seat;
    lookAt(cam, s.cam, s.target);
  } else if (player.mode === 'chair') {
    cam.position.copy(player.seat.cam);
    cam.rotation.set(player.pitch, player.yaw, 0);
  } else if (player.mode === 'sleep') {
    const s = player.sleep;
    cam.position.set(s.x, s.y + 0.75, s.z);
    cam.rotation.set(1.1, s.rot + Math.PI, 0);
  }
}

function walk(dt, active) {
  let fwd = active ? (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0) : 0;
  let str = active ? (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0) : 0;
  const joy = Math.hypot(touch.mx, touch.my);
  if (active && touch.on && joy > 0.12) { fwd = -touch.my; str = touch.mx; }
  const mag = Math.min(1, Math.hypot(fwd, str));
  const tired = S.me && S.me.needs && S.me.needs.energy < 12;
  const run = (down('ShiftLeft') || (touch.on && (touch.run || joy > 0.97))) && !tired && fwd > 0.3;
  const speed = (run ? 6.2 : 3.5) * (tired ? 0.7 : 1);
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  let vx = -sin * fwd + cos * str, vz = -cos * fwd - sin * str;
  const len = Math.hypot(vx, vz);
  if (len > 0) { vx = vx / len * speed * mag; vz = vz / len * speed * mag; }
  const k = Math.min(1, dt * (player.onGround ? 12 : 3));
  player.vel.x += (vx - player.vel.x) * k;
  player.vel.z += (vz - player.vel.z) * k;
  const p = player.pos;
  p.x += player.vel.x * dt;
  p.z += player.vel.z * dt;
  player.vy -= 18 * dt;
  p.y += player.vy * dt;
  const g = collideCylinder(p, R, HGT, 0.42);
  // bateu a cabeça no teto ou no telhado: para de subir
  if (collision.ceil < p.y + HGT) { p.y = Math.max(g, collision.ceil - HGT); if (player.vy > 0) player.vy = 0; }
  if (p.y <= g) { p.y = g; player.vy = 0; player.onGround = true; }
  else if (player.onGround && p.y - g < 0.3 && player.vy <= 0) { p.y = g; player.vy = 0; }
  else player.onGround = false;
  if (active && (down('Space') || touch.jump) && player.onGround) { player.vy = 5.4; player.onGround = false; }
  touch.jump = false;
  if (p.y < -5) { p.y = 1; player.vy = 0; }
  const moving = Math.hypot(player.vel.x, player.vel.z) > 0.6;
  player.net = moving ? (run ? 2 : 1) : 0;
}

// ---------------------------------------------------------------- sentar / dormir
export function sitAt(seat) {
  player.seat = seat;
  player.mode = seat.kind === 'chair' ? 'chair' : 'seat';
  if (seat.kind === 'chair') { player.yaw = seat.avatarRot + Math.PI; player.pitch = -0.1; }
}
export function standUp() {
  const s = player.seat;
  if (!s) return;
  player.mode = 'walk';
  player.seat = null;
  player.pos.set(s.pos.x - Math.sin(s.avatarRot) * 0.6, s.pos.y + 0.05, s.pos.z - Math.cos(s.avatarRot) * 0.6);
  player.yaw = s.avatarRot + Math.PI;
  player.pitch = 0;
}
export function sleepAt(sl) { player.sleep = sl; player.mode = 'sleep'; }
export function wakeUp() {
  const s = player.sleep;
  player.mode = 'walk';
  player.sleep = null;
  if (s && s.side) player.pos.set(s.side.x, s.side.y, s.side.z);
}

// ---------------------------------------------------------------- dirigir
export function enterCar(car) {
  const obj = getCarObj(car.uid);
  if (!obj) return false;
  const def = CARS.find(c => c.id === car.id);
  player.car = { uid: car.uid, def, obj, x: obj.position.x, y: obj.position.y, z: obj.position.z, heading: obj.rotation.y, speed: 0, steer: 0, size: carSize(def.type), camYaw: 0 };
  player.mode = 'drive';
  engineSound(true, 0);
  sfx('car');
  G.camera.position.set(player.car.x - Math.sin(player.car.heading) * 6, player.car.y + 2.6, player.car.z - Math.cos(player.car.heading) * 6);
  return true;
}

export function exitCar(force) {
  const c = player.car;
  if (!c) return;
  if (!force && Math.abs(c.speed) > 3) { toast('Pare o carro antes de sair!', 'warn'); return; }
  const lx = Math.cos(c.heading), lz = -Math.sin(c.heading);
  const side = c.size.w / 2 + 0.6, back = c.size.l / 2 + 0.6;
  let spot = null;
  for (const [sx, sz, dist] of [[lx, lz, side], [-lx, -lz, side], [-Math.sin(c.heading), -Math.cos(c.heading), back]]) {
    const p = { x: c.x + sx * dist, y: c.y + 0.1, z: c.z + sz * dist };
    const ox = p.x, oz = p.z;
    collideCylinder(p, R, HGT, 0.42, b => b.car !== c.uid);
    if (Math.hypot(p.x - ox, p.z - oz) < 0.05) { spot = p; break; }
    if (!spot) spot = p;
  }
  player.pos.set(spot.x, spot.y, spot.z);
  player.yaw = c.heading + Math.PI;
  player.pitch = 0;
  player.vel.set(0, 0, 0);
  player.mode = 'walk';
  player.car = null;
  engineSound(false);
  player.sendT = 0;
  sendMove(1);
}

function updateDrive(dt) {
  const c = player.car;
  const def = c.def;
  const active = !ui.anyOpen();
  const [mx] = takeMouse();
  const ty = touch.on ? -touch.my : 0, tx = touch.on ? touch.mx : 0;
  const th = active && (down('KeyW') || down('ArrowUp') || ty > 0.3) ? 1 : 0;
  const br = active && (down('KeyS') || down('ArrowDown') || ty < -0.3) ? 1 : 0;
  let st = active ? ((down('KeyA') || down('ArrowLeft') ? 1 : 0) - (down('KeyD') || down('ArrowRight') ? 1 : 0)) : 0;
  if (active && !st && Math.abs(tx) > 0.1) st = Math.max(-1, Math.min(1, -tx * 1.3));
  if (th) c.speed += (c.speed < 0 ? 12 : def.accel * (1 - Math.max(0, c.speed) / def.max * 0.6)) * dt;
  if (br) c.speed -= (c.speed > 0.3 ? 15 : 5) * dt;
  if (!th && !br) c.speed -= c.speed * Math.min(1, 0.5 * dt) + Math.sign(c.speed) * Math.min(Math.abs(c.speed), 0.6 * dt);
  if (active && (down('Space') || touch.brake)) c.speed -= c.speed * Math.min(1, 3.5 * dt);
  c.speed = Math.max(-7, Math.min(def.max, c.speed));
  const maxSteer = 0.6 / (1 + Math.abs(c.speed) * 0.05);
  c.steer += (st * maxSteer - c.steer) * Math.min(1, dt * 6);
  const wb = def.type === 'moto' ? 1.4 : 2.6;
  c.heading += c.speed / wb * Math.tan(c.steer) * dt;
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  c.x += fx * c.speed * dt;
  c.z += fz * c.speed * dt;
  const r = Math.min(c.size.w / 2, 1.0);
  const off = Math.max(0, c.size.l / 2 - r);
  let bumped = false, gy = 0;
  for (const s of [1, 0, -1]) {
    const p = { x: c.x + fx * off * s, y: c.y, z: c.z + fz * off * s };
    const ox = p.x, oz = p.z;
    const g = collideCylinder(p, r, 1.3, 0.36, b => b.car !== c.uid);
    if (Math.abs(p.x - ox) + Math.abs(p.z - oz) > 1e-4) { bumped = true; c.x += p.x - ox; c.z += p.z - oz; }
    gy = Math.max(gy, g);
  }
  if (bumped) {
    if (Math.abs(c.speed) > 7) sfx('car');
    c.speed *= Math.pow(0.02, dt);
  }
  c.y += (gy - c.y) * Math.min(1, dt * 12);
  const o = c.obj;
  o.position.set(c.x, c.y, c.z);
  o.rotation.y = c.heading;
  for (const w of o.userData.wheels || []) w.children.forEach(m => { m.rotation.x += c.speed * dt / 0.33; });
  const wheels = o.userData.wheels || [];
  if (wheels.length === 4) { wheels[0].rotation.y = c.steer; wheels[1].rotation.y = c.steer; }
  else if (wheels.length === 2) wheels[0].rotation.y = c.steer;
  c.camYaw = c.camYaw * Math.pow(0.15, dt) - mx * 0.002 * settings.sens;
  const ch = c.heading + c.camYaw;
  const dist = def.type === 'moto' ? 4.5 : 6.4, hgt = def.type === 'moto' ? 2.0 : 2.6;
  tmp.set(c.x - Math.sin(ch) * dist, c.y + hgt, c.z - Math.cos(ch) * dist);
  G.camera.position.lerp(tmp, 1 - Math.exp(-dt * 7));
  G.camera.lookAt(c.x + fx * 2, c.y + 1.1, c.z + fz * 2);
  engineSound(true, c.speed);
}

// ---------------------------------------------------------------- rede
const r2 = v => Math.round(v * 100) / 100;
export function sendMove(dt) {
  player.sendT -= dt;
  if (player.sendT > 0) return;
  player.sendT = 0.1;
  let p, ry, m, c = 0;
  if (player.mode === 'drive') { const k = player.car; p = [k.x, k.y, k.z]; ry = k.heading; m = 5; c = k.uid; }
  else if ((player.mode === 'seat' || player.mode === 'chair') && player.seat) { const s = player.seat; p = [s.pos.x, s.pos.y, s.pos.z]; ry = s.avatarRot - Math.PI; m = 3; }
  else if (player.mode === 'sleep' && player.sleep) { const s = player.sleep; p = [s.x, s.y, s.z]; ry = s.rot - Math.PI; m = 4; }
  else { p = [player.pos.x, player.pos.y, player.pos.z]; ry = player.yaw; m = player.net; }
  const msg = { t: 'mv', p: p.map(r2), r: r2(ry), m };
  if (c) msg.c = c;
  net.send(msg);
}
