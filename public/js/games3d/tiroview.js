// Tiro Certo: tudo o que é desenhado em 3D. Desenha só a partir do estado, então serve para quem joga e para quem assiste.
import * as THREE from 'three';
import { makeCharacter, poseCharacter, glowTex } from './arena.js';
import { buildTiroWorld, disposeWorld } from './tiroworld.js';
import { TEAM_COLORS, WEAPONS } from '/shared/tirosim.js';
import { tiroMap } from '/shared/tiromaps.js';

const MAX_TRACERS = 24, MAX_SPARKS = 90, MAX_DECALS = 48, MAX_CHARS = 10;

function lam(c) { return new THREE.MeshLambertMaterial({ color: c }); }

// ---------------------------------------------------------------- armas na mão: as quatro são próprias do jogo
function hands(g, frontZ, backZ) {
  const skin = lam('#d8a06c'), sleeve = lam('#39424f');
  const seg = (x, y, z, rx, ry, l, t, m) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(t, t, l), m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, 0);
    g.add(o);
    return o;
  };
  seg(0.012, -0.095, backZ + 0.02, 0.5, 0, 0.08, 0.042, skin);
  g.userData.arms = [seg(0.05, -0.2, backZ + 0.2, 0.75, -0.18, 0.34, 0.052, sleeve)];
  seg(-0.012, -0.045, frontZ, 0.1, 0, 0.09, 0.042, skin);
  g.userData.arms.push(seg(-0.085, -0.15, frontZ + 0.18, 0.55, 0.42, 0.38, 0.05, sleeve));
}
function kit() {
  const g = new THREE.Group();
  const B = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
  const C = (r, l, m, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
  return { g, B, C };
}
function finish(g, muzzleZ, hip, ads) {
  g.userData.muzzle = new THREE.Vector3(0, 0.016, muzzleZ);
  g.scale.setScalar(0.72);
  g.userData.hip = new THREE.Vector3(...hip);
  g.userData.ads = new THREE.Vector3(...ads);
  return g;
}
function buildSmg() {
  const { g, B, C } = kit();
  const d = lam('#2a2d33'), m = lam('#4b5059'), acc = lam('#d9a12c');
  B(0.05, 0.08, 0.28, d, 0, 0, -0.02);
  B(0.042, 0.03, 0.14, m, 0, 0.05, -0.04);
  C(0.016, 0.16, d, 0, 0.014, -0.24);
  B(0.03, 0.2, 0.05, m, 0, -0.14, -0.08, 0.08);
  B(0.032, 0.1, 0.044, d, 0, -0.08, 0.08, -0.35);
  B(0.03, 0.03, 0.18, m, 0, -0.01, 0.2);
  B(0.05, 0.012, 0.09, acc, 0, 0.03, -0.1);
  B(0.012, 0.03, 0.012, d, 0, 0.078, 0.05);
  B(0.012, 0.024, 0.012, d, 0, 0.078, -0.09);
  hands(g, -0.17, 0.06);
  return finish(g, -0.33, [0.15, -0.145, -0.34], [0, -0.058, -0.42]);
}
function buildRifle() {
  const { g, B, C } = kit();
  const d = lam('#23262b'), m = lam('#555a63'), acc = lam('#7a5a32');
  B(0.052, 0.08, 0.36, d, 0, 0, -0.02);
  B(0.048, 0.056, 0.28, acc, 0, 0.002, -0.33);
  C(0.011, 0.24, d, 0, 0.018, -0.57);
  B(0.022, 0.024, 0.05, m, 0, 0.018, -0.7);
  B(0.036, 0.16, 0.07, m, 0, -0.11, -0.08, 0.22);
  B(0.034, 0.1, 0.044, d, 0, -0.08, 0.1, -0.38);
  B(0.04, 0.06, 0.22, acc, 0, -0.008, 0.27);
  B(0.03, 0.022, 0.12, m, 0, 0.056, -0.02);
  B(0.012, 0.03, 0.012, d, 0, 0.076, 0.03);
  B(0.012, 0.028, 0.012, d, 0, 0.054, -0.44);
  hands(g, -0.32, 0.08);
  return finish(g, -0.74, [0.155, -0.15, -0.37], [0, -0.052, -0.52]);
}
function buildSniper() {
  const { g, B, C } = kit();
  const d = lam('#2b3a2c'), m = lam('#1d1f22'), acc = lam('#556b4a');
  B(0.05, 0.075, 0.46, d, 0, 0, 0);
  C(0.012, 0.56, m, 0, 0.016, -0.5);
  C(0.02, 0.05, m, 0, 0.016, -0.8);
  B(0.03, 0.09, 0.06, m, 0, -0.08, -0.02);
  B(0.036, 0.1, 0.05, d, 0, -0.08, 0.15, -0.35);
  B(0.044, 0.08, 0.2, acc, 0, -0.012, 0.32);
  C(0.028, 0.26, m, 0, 0.082, -0.03);
  C(0.034, 0.04, m, 0, 0.082, -0.17);
  C(0.032, 0.04, m, 0, 0.082, 0.1);
  B(0.012, 0.03, 0.03, m, 0, 0.05, -0.08);
  B(0.012, 0.03, 0.03, m, 0, 0.05, 0.03);
  hands(g, -0.28, 0.1);
  return finish(g, -0.84, [0.16, -0.155, -0.38], [0, -0.09, -0.3]);
}
function buildPistol() {
  const { g, B } = kit();
  const d = lam('#2b2d32'), m = lam('#6a6f79');
  B(0.034, 0.04, 0.2, m, 0, 0.014, -0.06);
  B(0.03, 0.026, 0.18, d, 0, -0.016, -0.05);
  B(0.03, 0.11, 0.05, d, 0, -0.08, 0.005, -0.2);
  B(0.01, 0.012, 0.01, d, 0, 0.04, 0.02);
  B(0.008, 0.012, 0.008, d, 0, 0.04, -0.14);
  hands(g, -0.04, 0);
  return finish(g, -0.17, [0.13, -0.125, -0.33], [0, -0.03, -0.42]);
}

// etiqueta com o nome em cima dos companheiros de time
function nameSprite(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const x = c.getContext('2d');
  x.font = '800 26px "Segoe UI", Arial';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.strokeStyle = 'rgba(0,0,0,0.85)'; x.lineWidth = 5;
  x.strokeText(text, 128, 24, 244);
  x.fillStyle = color;
  x.fillText(text, 128, 24, 244);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  s.scale.set(1.6, 0.3, 1);
  s.renderOrder = 5;
  return s;
}

export class TiroView {
  constructor(canvas, tier, layout, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    const r = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = !!tier.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.06, 420);
    this.camera.rotation.order = 'YXZ';
    this.baseFov = 74;
    this.mapId = null;
    this.world = null;
    this.setMap(layout);

    this.chars = [];
    for (let i = 0; i < MAX_CHARS; i++) {
      const c = makeCharacter(i);
      c.root.visible = false;
      this.scene.add(c.root);
      c.vx = 0; c.vy = 0; c.vz = 0; c.vy2 = 0; c.team = -1; c.name = '';
      this.chars.push(c);
    }

    const trM = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const trG = new THREE.BoxGeometry(0.018, 0.018, 1);
    trG.translate(0, 0, 0.5);
    this.tracers = Array.from({ length: MAX_TRACERS }, () => { const m = new THREE.Mesh(trG, trM); m.visible = false; m.userData.t = 0; this.scene.add(m); return m; });
    this.trI = 0;

    const sp = new Float32Array(MAX_SPARKS * 3);
    this.sparkG = new THREE.BufferGeometry();
    this.sparkG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.sparkV = Array.from({ length: MAX_SPARKS }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, l: 0 }));
    this.sparkI = 0;
    const sparks = new THREE.Points(this.sparkG, new THREE.PointsMaterial({ color: '#ffcf7a', size: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sparks.frustumCulled = false;
    this.scene.add(sparks);

    const dG = new THREE.CircleGeometry(0.055, 7);
    const dM = new THREE.MeshBasicMaterial({ color: '#16120e', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.decals = Array.from({ length: MAX_DECALS }, () => { const m = new THREE.Mesh(dG, dM); m.visible = false; this.scene.add(m); return m; });
    this.decI = 0;

    this.flashTex = glowTex();
    this.flashes = Array.from({ length: MAX_CHARS }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.scale.set(0.55, 0.55, 1);
      s.visible = false;
      this.scene.add(s);
      return s;
    });

    // arma na mão: cena própria, para nunca atravessar as paredes
    this.vmScene = new THREE.Scene();
    this.vmScene.add(new THREE.HemisphereLight('#ffe2c4', '#4a3d30', 1.5));
    const dl = new THREE.DirectionalLight('#ffd9b0', 2.1);
    dl.position.set(-1, 2, -0.6);
    this.vmScene.add(dl);
    this.vmCam = new THREE.PerspectiveCamera(58, 16 / 9, 0.01, 10);
    this.weapons = [buildSmg(), buildRifle(), buildSniper(), buildPistol()];
    this.weapons.forEach(w => { w.visible = false; this.vmScene.add(w); });
    this.vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.vmFlash.visible = false;
    this.vmScene.add(this.vmFlash);

    this.seen = 0;
    this.kick = 0;
    this.bob = 0;
    this.lastW = -1;
    this.swap = 0;
    this.cam = null;
    this.t = 0;
    this.size(canvas.clientWidth || 640, canvas.clientHeight || 360);
  }

  setMap(map) {
    if (!map || this.mapId === map.id) return;
    if (this.world) { this.scene.remove(this.world.root); disposeWorld(this.world.root); }
    this.mapId = map.id;
    this.world = buildTiroWorld(map, this.tier);
    this.scene.add(this.world.root);
    const [c, near, far] = this.world.fog;
    this.scene.fog = new THREE.Fog(c, near, far);
    this.map = map;
  }

  size(w, h, ratio = this.tier.scale * Math.min(window.devicePixelRatio || 1, 1.5)) {
    this.w = w; this.h = h;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vmCam.aspect = w / h; this.vmCam.updateProjectionMatrix();
  }
  setRatio(r) { this.size(this.w, this.h, r); }

  warm() {
    this.apply({ m: [0, 5, -30, 0, -0.1], b: [], al: 0, w: 1, tr: [], ad: 0 }, 0);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.compile(this.vmScene, this.vmCam);
  }

  addSpark(x, y, z, nx, ny, nz, n) {
    for (let i = 0; i < n; i++) {
      const s = this.sparkV[this.sparkI];
      this.sparkI = (this.sparkI + 1) % MAX_SPARKS;
      const sp = 1.5 + Math.random() * 3;
      s.x = x; s.y = y; s.z = z;
      s.vx = nx * sp + (Math.random() - 0.5) * 3;
      s.vy = ny * sp + Math.random() * 2.4;
      s.vz = nz * sp + (Math.random() - 0.5) * 3;
      s.l = 0.18 + Math.random() * 0.26;
    }
  }

  addShot(a) {
    const dx = a[4] - a[1], dy = a[5] - a[2], dz = a[6] - a[3];
    const len = Math.hypot(dx, dy, dz) || 1;
    const m = this.tracers[this.trI];
    this.trI = (this.trI + 1) % MAX_TRACERS;
    m.position.set(a[1], a[2], a[3]);
    m.lookAt(a[4], a[5], a[6]);
    m.scale.set(1, 1, Math.max(0.1, len));
    m.visible = true;
    m.userData.t = 0.05;
    if (a[7] === 1) this.addSpark(a[4], a[5], a[6], -dx / len, -dy / len, -dz / len, 5);
    else if (a[7] === 0) {
      this.addSpark(a[4], a[5], a[6], a[8], a[9], a[10], 4);
      const d = this.decals[this.decI];
      this.decI = (this.decI + 1) % MAX_DECALS;
      d.position.set(a[4] + a[8] * 0.012, a[5] + a[9] * 0.012, a[6] + a[10] * 0.012);
      d.lookAt(a[4] + a[8], a[5] + a[9], a[6] + a[10]);
      d.visible = true;
    }
  }

  apply(s, dt) {
    if (!s.m) return;
    this.t += dt;
    if (s.mp && s.mp !== this.mapId) this.setMap(tiroMap(s.mp));
    const k = this.smooth ? 1 - Math.exp(-dt * 11) : 1;
    let [cx, cy, cz, yaw, pitch] = s.m;
    if (this.smooth && this.cam) {
      const c = this.cam;
      cx = c[0] + (cx - c[0]) * k; cy = c[1] + (cy - c[1]) * k; cz = c[2] + (cz - c[2]) * k;
      let dy = yaw - c[3];
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yaw = c[3] + dy * k;
      pitch = c[4] + (pitch - c[4]) * k;
    }
    this.cam = [cx, cy, cz, yaw, pitch];
    const cam = this.camera;
    cam.position.set(cx, cy, cz);
    cam.rotation.y = yaw + Math.PI;
    cam.rotation.x = pitch;
    const ad = s.ad || 0;
    const zoom = (WEAPONS[s.w] || WEAPONS[1]).zoom;
    const fov = this.baseFov - ad * zoom + (s.sr ? 5 : 0);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14 || 1); cam.updateProjectionMatrix(); }

    // outros jogadores
    const list = s.b || [];
    this.chars.forEach((c, i) => {
      const b = list[i];
      if (!b) { c.root.visible = false; this.flashes[i].visible = false; c.first = false; return; }
      // [x, y, z, yaw, velocidade, vivo, tiro, id, ferido, time, agachado, nome, companheiro]
      c.root.visible = true;
      if (c.team !== b[9]) { c.team = b[9]; c.parts[0].color.set(TEAM_COLORS[b[9]] || '#888'); }
      if (b[8]) c.hurt = 0.1;
      const kk = c.first ? k : 1;
      c.first = true;
      c.vx += (b[0] - c.vx) * kk; c.vy += (b[1] - c.vy) * kk; c.vz += (b[2] - c.vz) * kk;
      let dy = b[3] - c.vy2;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.vy2 += dy * kk;
      poseCharacter(c, c.vx, c.vy, c.vz, c.vy2, b[4], !!b[5], dt);
      c.root.scale.y = b[10] ? 0.74 : 1;
      // nome só em cima dos companheiros
      const mate = !!b[12] && !!b[5];
      if (mate && c.name !== b[11]) {
        if (c.tag) { c.root.remove(c.tag); c.tag.material.map.dispose(); c.tag.material.dispose(); }
        c.tag = nameSprite(b[11] || '', '#bfe0ff');
        c.tag.position.y = 2.1;
        c.root.add(c.tag);
        c.name = b[11];
      }
      if (c.tag) c.tag.visible = mate;
      const fl = this.flashes[i];
      if (b[6] === 2 && b[5]) {
        c.root.updateMatrixWorld(true);
        c.muzzle.getWorldPosition(fl.position);
        fl.material.rotation = Math.random() * 6;
        fl.visible = true;
      } else fl.visible = false;
    });

    // tiros novos
    for (const a of s.tr || []) if (a[0] > this.seen || a[0] < this.seen - 5000) { this.addShot(a); this.seen = a[0]; }
    for (const m of this.tracers) if (m.visible) { m.userData.t -= dt; if (m.userData.t <= 0) m.visible = false; }
    const pa = this.sparkG.attributes.position;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.sparkV[i];
      if (p.l > 0) {
        p.l -= dt; p.vy -= 12 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        pa.setXYZ(i, p.x, p.y, p.z);
      } else pa.setXYZ(i, 0, -99, 0);
    }
    pa.needsUpdate = true;

    // arma na mão
    const w = s.w ?? 1;
    if (w !== this.lastW) { this.lastW = w; this.swap = 0.3; }
    this.swap = Math.max(0, this.swap - dt);
    this.kick = Math.max(0, this.kick * Math.exp(-dt * 16) + (s.fl ? 1 : 0) * 0.5 * (dt > 0 ? 1 : 0));
    this.bob += dt * (s.sp2 || 0) * 1.9;
    // de luneta, a arma some: quem desenha a mira é o HUD
    const scoped = w === 2 && ad > 0.75;
    const G = this.weapons[w];
    this.weapons.forEach((g, i) => { g.visible = i === w && !!s.al && !scoped; });
    if (G) {
      for (const a of G.userData.arms) a.visible = ad < 0.55;
      const hip = G.userData.hip, ads = G.userData.ads;
      const sb = Math.min(1, (s.sp2 || 0) / 5) * (1 - ad * 0.85);
      const bx = Math.cos(this.bob) * 0.011 * sb, by = -Math.abs(Math.sin(this.bob)) * 0.014 * sb;
      const rl = s.rl || 0;
      const down = Math.sin(Math.min(1, rl) * Math.PI);
      const run = s.sr ? 1 : 0;
      this.runK = (this.runK || 0) + (run - (this.runK || 0)) * Math.min(1, dt * 9 || 1);
      G.position.set(hip.x + (ads.x - hip.x) * ad + bx + this.runK * 0.03, hip.y + (ads.y - hip.y) * ad + by - down * 0.1 - this.swap * 0.5 - this.runK * 0.05, hip.z + (ads.z - hip.z) * ad + this.kick * 0.045);
      G.rotation.set(this.kick * 0.055 + down * 0.65 - this.swap * 1.1 - this.runK * 0.25, this.runK * 0.55, down * 0.28);
      const flashOn = s.fl && s.al && !scoped;
      this.vmFlash.visible = !!flashOn;
      if (flashOn) {
        const mz = G.userData.muzzle, gs = G.scale.x;
        this.vmFlash.position.set(G.position.x + mz.x * gs, G.position.y + mz.y * gs + this.kick * 0.03, G.position.z + mz.z * gs);
        this.vmFlash.material.rotation = Math.random() * 6;
        const sc = 0.2 + Math.random() * 0.2;
        this.vmFlash.scale.set(sc, sc, 1);
      }
    }
  }

  render() {
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    r.clearDepth();
    r.render(this.vmScene, this.vmCam);
  }

  dispose() {
    const r = this.renderer;
    const seen = new Set();
    const free = o => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      const m = o.material;
      if (m && !seen.has(m)) {
        seen.add(m);
        if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.dispose(); }
        m.dispose();
      }
    };
    this.scene.traverse(free);
    this.vmScene.traverse(free);
    r.dispose();
    try { r.forceContextLoss(); } catch { /* contexto já perdido */ }
  }
}
