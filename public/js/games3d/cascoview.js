// Casco Duro: o deserto, as pedras, o ponto de controle, os tanques, os tiros e as explosões.
import * as THREE from 'three';
import { nameSprite } from '../engine/avatar.js';
import { KitView, Sparks, canvasTex, skyTex, disposeTree } from './kit.js';
import { seeded } from '/shared/salakit.js';
import { mapOf, ARENA, POINT_R, TEAM_COLOR } from '/shared/casco.js';

const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), ID = new THREE.Quaternion(), COL = new THREE.Color(), E = new THREE.Euler();
const HULL = ['#6f8436', '#a8502f'], HULL_ME = ['#8fae3f', '#d9663a'];

function sandTex() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#d2ad74'; x.fillRect(0, 0, w, h);
    const r = seeded(31);
    for (let i = 0; i < 5200; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,240,200,.09)' : 'rgba(110,70,30,.08)'; x.fillRect(r() * w, r() * h, 2 + r() * 2, 1 + r() * 2); }
    x.strokeStyle = 'rgba(120,80,40,.1)'; x.lineWidth = 2;
    for (let i = 0; i < 9; i++) { x.beginPath(); const y = i * 30 + r() * 10; x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + 10, w * 0.6, y - 10, w, y); x.stroke(); }
  }, [34, 34]);
}

function makeTank(team, mine, shadows) {
  const g = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: (mine ? HULL_ME : HULL)[team] });
  const dark = new THREE.MeshLambertMaterial({ color: '#2b2a26' });
  const box = (w, h, d, m, x, y, z, parent = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = shadows; parent.add(o); return o; };
  box(3.3, 0.95, 5.3, body, 0, 1.05, 0);
  const nose = box(3.3, 0.7, 1.3, body, 0, 0.95, 2.9); nose.rotation.x = 0.5;
  for (const s of [-1, 1]) { box(0.85, 0.95, 5.9, dark, s * 1.8, 0.5, 0); box(1.0, 0.16, 6, body, s * 1.8, 1.05, 0); }
  box(1.2, 0.4, 0.9, dark, 0, 1.6, -2.1);
  const tur = new THREE.Group();
  tur.position.set(0, 1.55, -0.25);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.85, 10), body);
  dome.position.y = 0.42; dome.castShadow = shadows;
  tur.add(dome);
  box(1.5, 0.5, 1.2, body, 0, 0.45, -1.3, tur);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 3.7, 8), dark);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.45, 2.9); barrel.castShadow = shadows;
  const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 8), dark);
  brake.rotation.x = Math.PI / 2; brake.position.set(0, 0.45, 4.6);
  box(0.5, 0.3, 0.5, dark, 0.55, 0.95, -0.2, tur);
  tur.add(barrel, brake);
  g.add(tur);
  return { g, tur, barrel, body, dark };
}

export class CascoView extends KitView {
  constructor(canvas, tier, _l, o = {}) {
    super(canvas, tier, o, { fov: 60, near: 0.4, far: 900, box: 46 });
    this.rich = tier.props !== false;
    this.mapId = null;
    this.tanks = new Map();
    this.scene.background = skyTex([[0, '#3d6fb0'], [0.45, '#9cc0dd'], [0.62, '#f3d9a8'], [1, '#f6c98a']]);
    this.scene.fog = new THREE.Fog('#ecd2a6', 80, 520);
    this.hemi.color.set('#fff3dc'); this.hemi.groundColor.set('#a8804c'); this.hemi.intensity = 1.6;
    this.sun.color.set('#ffe2b0'); this.sun.intensity = 2.3;
    this.sunDir.set(-0.5, 0.62, 0.42).normalize();
    this.sparks = new Sparks(this.scene, 220, 0.6, { opacity: 0.95, gravity: 9 });
    this.dust = new Sparks(this.scene, 160, 1.6, { opacity: 0.32, gravity: -0.6 });
    this.flash = new THREE.PointLight('#ffb060', 0, 40, 1.6);
    this.scene.add(this.flash);
    const shellG = new THREE.BoxGeometry(0.2, 0.2, 2.6);
    const shellM = new THREE.MeshBasicMaterial({ color: '#fff2b0' });
    this.shells = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(shellG, shellM); m.visible = false; this.scene.add(m); return m; });
    this.fxSeen = 0;
    this.cam = new THREE.Vector3();
    this.camInit = false;
  }

  onDispose() {
    for (const o of this.tanks.values()) disposeTree(o.g);
    this.tanks.clear();
    this.sparks.dispose(); this.dust.dispose();
  }

  build(id) {
    this.clearWorld();
    this.mapId = id;
    const Mp = mapOf(id);
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    const r = seeded(id.length * 77 + 3), sh = !!this.tier.shadows;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ map: sandTex(), color: '#ffffff' }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = sh;
    root.add(ground);
    // pedras
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), Mp.rocks.length);
    Mp.rocks.forEach((o, i) => {
      E.set(r() * 3, r() * 3, r() * 3);
      M.compose(V.set(o.x, o.r * 0.45, o.z), Q.setFromEuler(E), SC.set(o.r * 1.08, o.r * (0.8 + r() * 0.5), o.r * 1.08));
      rocks.setMatrixAt(i, M);
      rocks.setColorAt(i, COL.setHSL(0.07 + r() * 0.03, 0.3, 0.36 + r() * 0.12));
    });
    rocks.castShadow = sh; rocks.receiveShadow = sh;
    root.add(rocks);
    // ruínas
    if (Mp.walls.length) {
      const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), Mp.walls.length);
      Mp.walls.forEach((o, i) => {
        const h = 2.8 + r() * 1.4;
        M.compose(V.set(o.x, h / 2, o.z), ID, SC.set(o.w, h, o.d));
        walls.setMatrixAt(i, M);
        walls.setColorAt(i, COL.setHSL(0.09, 0.3, 0.55 + r() * 0.1));
      });
      walls.castShadow = sh; walls.receiveShadow = sh;
      root.add(walls);
    }
    // borda do mapa: dunas e, mais longe, chapadas
    const nD = 64, dunes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshLambertMaterial({ color: '#cfa66a' }), nD);
    for (let i = 0; i < nD; i++) {
      const side = i % 4, k = (Math.floor(i / 4) + r() * 0.6) / (nD / 4) * 2 - 1, L = ARENA + 5 + r() * 5;
      const x = side < 2 ? k * L : (side === 2 ? -L : L), z = side < 2 ? (side ? L : -L) : k * L;
      M.compose(V.set(x, -0.6, z), ID, SC.set(9 + r() * 9, 3 + r() * 3.5, 9 + r() * 9));
      dunes.setMatrixAt(i, M);
    }
    root.add(dunes);
    const mesa = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.82, 1, 1, 7), new THREE.MeshLambertMaterial({ color: '#b9814e', flatShading: true }), 22);
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * Math.PI * 2 + r() * 0.2, d = 230 + r() * 150, w = 40 + r() * 70, h = 26 + r() * 50;
      M.compose(V.set(Math.cos(a) * d, h / 2 - 1, Math.sin(a) * d), ID, SC.set(w, h, w * (0.6 + r() * 0.6)));
      mesa.setMatrixAt(i, M);
    }
    root.add(mesa);
    // cactos e arbustos secos
    if (this.rich) {
      const cact = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.32, 1, 6), new THREE.MeshLambertMaterial({ color: '#5d7a3a' }), 60);
      for (let i = 0; i < 60; i++) {
        const x = (r() - 0.5) * 170, z = (r() - 0.5) * 170, h = 1.5 + r() * 2.2;
        const bad = Math.hypot(x, z) < POINT_R + 3;
        M.compose(V.set(x, bad ? -9 : h / 2, z), ID, SC.set(1, h, 1));
        cact.setMatrixAt(i, M);
      }
      root.add(cact);
    }
    // bases dos times
    for (const team of [0, 1]) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(44, 12), new THREE.MeshBasicMaterial({ color: TEAM_COLOR[team], transparent: true, opacity: 0.25, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.05, team ? 72 : -72);
      root.add(pad);
    }
    // ponto de controle: anel, parede de luz e bandeira
    this.ring = new THREE.Mesh(new THREE.RingGeometry(POINT_R - 0.9, POINT_R, 56), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.08;
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(POINT_R, POINT_R, 3.2, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    this.wall.position.y = 1.6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 11, 8), new THREE.MeshLambertMaterial({ color: '#e9e4d8' }));
    pole.position.y = 5.5;
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
    this.flag.position.set(1.8, 3, 0);
    root.add(this.ring, this.wall, pole, this.flag);
    this.camInit = false;
  }

  tank(i, inf, mine) {
    let o = this.tanks.get(i);
    if (o && o.team === inf[2]) return o;
    if (o) disposeTree(o.g);
    o = makeTank(inf[2], mine, !!this.tier.shadows);
    o.team = inf[2];
    const tag = nameSprite(inf[0], {});
    tag.position.y = 4.2; tag.scale.multiplyScalar(2.4);
    o.g.add(tag); o.tag = tag;
    this.scene.add(o.g);
    this.tanks.set(i, o);
    return o;
  }

  boom(x, z, big) {
    this.sparks.burst(x, 1.6, z, big ? 46 : 12, big ? 13 : 7, 1, 0.6, 0.15, big ? 1.1 : 0.5, big ? 6 : 3);
    for (let k = 0; k < (big ? 16 : 5); k++) this.dust.emit(x + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.25, 0.22, 0.2, 1.6 + Math.random());
    if (big) { this.flash.position.set(x, 4, z); this.flash.intensity = 900; }
  }

  apply(s, dt) {
    this.t += dt;
    if (s.mp && s.mp !== this.mapId) this.build(s.mp);
    if (!this.world) return;
    this.sparks.step(dt); this.dust.step(dt);
    this.flash.intensity *= Math.pow(0.002, dt);
    if (s.menu || !s.t) {
      for (const o of this.tanks.values()) o.g.visible = false;
      for (const m of this.shells) m.visible = false;
      const a = this.t * 0.07;
      this.camera.position.set(Math.sin(a) * 34, 9 + Math.sin(a * 2) * 2, Math.cos(a) * 34);
      this.camera.lookAt(0, 3, 0);
      this.flag.position.y = 6 + Math.sin(this.t) * 3;
      this.flag.rotation.y = Math.sin(this.t * 2) * 0.2;
      this.sunAt(0, 0, 0);
      this.camInit = false;
      return;
    }
    // ponto
    const own = s.own, col = own >= 0 ? TEAM_COLOR[own] : s.cap < -0.05 ? TEAM_COLOR[0] : s.cap > 0.05 ? TEAM_COLOR[1] : '#ffffff';
    this.ring.material.color.set(col); this.wall.material.color.set(col); this.flag.material.color.set(col);
    this.wall.material.opacity = s.ctd ? 0.1 + Math.abs(Math.sin(this.t * 8)) * 0.14 : 0.12;
    this.flag.position.y = 2.2 + Math.abs(s.cap) * 7.6;
    this.flag.rotation.y = Math.sin(this.t * 2.4) * 0.25;
    // tanques
    (s.i || []).forEach((inf, i) => {
      const e = s.t[i];
      if (!e) return;
      const mine = i === s.me;
      const o = this.tank(i, inf, mine);
      const x = mine ? s.x : e[0], z = mine ? s.z : e[1], hull = mine ? s.hull : e[2], tur = mine ? s.tur : e[3], dead = e[5] & 1, sp = mine ? s.spd : e[8];
      o.g.visible = !(e[5] & 8);
      o.g.position.set(x, 0, z);
      o.g.rotation.y = hull;
      o.tur.rotation.y = tur - hull;
      o.barrel.position.z = 2.9 - (mine ? s.rec * 0.5 : 0);
      o.tag.visible = !mine && !dead;
      if (o.wasDead !== dead) { o.wasDead = dead; o.body.color.set(dead ? '#2a2623' : (mine ? HULL_ME : HULL)[inf[2]]); o.tur.rotation.z = dead ? 0.22 : 0; }
      if (dead) { if (Math.random() < dt * 9) this.dust.emit(x, 2.2, z, (Math.random() - 0.5) * 1.5, 3 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 0.12, 0.11, 0.1, 2.2); } else if (Math.abs(sp) > 2 && Math.random() < dt * 14) {
        const bx = x - Math.sin(hull) * 2.9 * Math.sign(sp), bz = z - Math.cos(hull) * 2.9 * Math.sign(sp);
        this.dust.emit(bx + (Math.random() - 0.5) * 3, 0.4, bz + (Math.random() - 0.5) * 3, 0, 1 + Math.random(), 0, 0.86, 0.72, 0.5, 1.3);
      }
    });
    // tiros no ar
    this.shells.forEach((m, i) => {
      const e = (s.sh || [])[i];
      m.visible = !!e;
      if (e) { m.position.set(e[0], 2, e[1]); m.rotation.y = e[2]; }
    });
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      if (f.k === 'fire') { this.sparks.burst(f.x + Math.sin(f.a) * 1.6, 2, f.z + Math.cos(f.a) * 1.6, 9, 5, 1, 0.8, 0.35, 0.22, 1); this.dust.emit(f.x, 2, f.z, Math.sin(f.a) * 3, 1, Math.cos(f.a) * 3, 0.6, 0.58, 0.55, 0.9); } else if (f.k === 'hit') this.boom(f.x, f.z, false);
      else if (f.k === 'boom') this.boom(f.x, f.z, true);
      else if (f.k === 'miss') for (let k = 0; k < 6; k++) this.dust.emit(f.x, 0.6, f.z, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.85, 0.72, 0.5, 0.9);
    }
    // câmera atrás da mira; com o botão direito, aproxima
    const fx = Math.sin(s.aim), fz = Math.cos(s.aim), zoom = !!s.zoom;
    V.set(s.x - fx * (zoom ? 1.5 : 11.5), zoom ? 3.3 : 5.6, s.z - fz * (zoom ? 1.5 : 11.5));
    if (!this.camInit) { this.cam.copy(V); this.camInit = true; }
    this.cam.lerp(V, Math.min(1, dt * (zoom ? 18 : 10)));
    this.camera.position.copy(this.cam);
    if (s.rec > 0.2) { this.camera.position.x += (Math.random() - 0.5) * 0.25 * s.rec; this.camera.position.y += (Math.random() - 0.5) * 0.2 * s.rec; }
    this.camera.lookAt(s.x + fx * 30, zoom ? 2 : 1.4, s.z + fz * 30);
    this.setFov(zoom ? 26 : 60, dt * 2.5);
    this.sunAt(s.x, 0, s.z);
  }
}
