// Neve Solta: o relevo coberto de neve, a mata, os portões, as rampas, os postes da noturna e os snowboarders.
import * as THREE from 'three';
import { createAvatar, nameSprite } from '../engine/avatar.js';
import { KitView, Sparks, canvasTex, skyTex, disposeTree } from './kit.js';
import { seeded, botLook } from '/shared/salakit.js';
import { courseOf, heightAt, MOUNTS, EDGE, W, GATE_W, RAMP_L, RAMP_H } from '/shared/neve.js';

const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), ID = new THREE.Quaternion(), COL = new THREE.Color(), E = new THREE.Euler();
const GATE_COL = ['#e63946', '#277da1'], PASS = '#52b788', MISS = '#6c757d';
const SKY = {
  dia: { sky: [[0, '#2f6fc0'], [0.5, '#8fc3ef'], [0.72, '#dcecfa'], [1, '#f4f8ff']], fog: ['#d6e4f2', 110, 650], hemi: ['#f4f8ff', '#6f8fb8', 1.05], sun: ['#fff6e0', 2.3], dir: [0.75, 0.55, 0.35] },
  tarde: { sky: [[0, '#3a3f7a'], [0.45, '#c97b84'], [0.66, '#f6b98a'], [1, '#ffe2c2']], fog: ['#f0c8ae', 90, 560], hemi: ['#ffe2cc', '#6c6596', 1.0], sun: ['#ffb27a', 2.5], dir: [-0.6, 0.35, 0.7] },
  noite: { sky: [[0, '#04060f'], [0.55, '#0d1630'], [1, '#1c2a4f']], fog: ['#0d1630', 40, 250], hemi: ['#8fa7d8', '#1a2238', 0.5], sun: ['#9db4ff', 0.45], dir: [0.3, 0.8, -0.4] },
};

function snowTex() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    const r = seeded(17);
    for (let i = 0; i < 4200; i++) { x.fillStyle = r() < 0.5 ? 'rgba(170,195,225,.10)' : 'rgba(255,255,255,.5)'; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
    x.strokeStyle = 'rgba(160,185,215,.13)'; x.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const px = i * 10 + r() * 4; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (r() - 0.5) * 6, h); x.stroke(); }
  }, [8, 60]);
}

export class NeveView extends KitView {
  constructor(canvas, tier, _l, o = {}) {
    super(canvas, tier, o, { fov: 66, near: 0.3, far: 1400, box: 34 });
    this.rich = tier.props !== false;
    this.mt = null;
    this.people = new Map();
    this.spray = new Sparks(this.scene, 240, 0.32, { opacity: 0.85, gravity: 7 });
    this.lamp = new THREE.SpotLight('#fff4dc', 0, 70, 0.6, 0.55, 1.2);
    this.lamp.target = new THREE.Object3D();
    this.scene.add(this.lamp, this.lamp.target);
    this.cam = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.camInit = false;
    this.gKey = '';
  }

  onDispose() {
    for (const a of this.people.values()) disposeTree(a.holder);
    this.people.clear();
    this.spray.dispose();
  }

  build(mt) {
    this.clearWorld();
    this.mt = mt;
    const C = courseOf(mt), D = MOUNTS[mt], S = SKY[D.sky], sh = !!this.tier.shadows;
    this.C = C; this.night = D.sky === 'noite';
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    const r = seeded(D.seed + 101);
    this.scene.background = skyTex(S.sky);
    this.scene.fog = new THREE.Fog(S.fog[0], S.fog[1], S.fog[2]);
    this.hemi.color.set(S.hemi[0]); this.hemi.groundColor.set(S.hemi[1]); this.hemi.intensity = S.hemi[2];
    this.sun.color.set(S.sun[0]); this.sun.intensity = S.sun[1];
    this.sunDir.set(...S.dir).normalize();
    this.lamp.intensity = this.night ? 140 : 0;

    // relevo: uma grade que segue a altura da pista, mais clara onde a neve foi alisada
    const x0 = -75, x1 = 75, z0 = -50, z1 = C.L + 90, sx = this.rich ? 2.5 : 4, sz = this.rich ? 3 : 5;
    const nx = Math.round((x1 - x0) / sx), nz = Math.round((z1 - z0) / sz);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), col = new Float32Array((nx + 1) * (nz + 1) * 3), idx = [];
    const inC = new THREE.Color('#ffffff'), outC = new THREE.Color(this.night ? '#c9d4ea' : '#e2eaf4');
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * sx, z = z0 + j * sz, k = j * (nx + 1) + i;
      pos.set([x, heightAt(C, x, z), z], k * 3);
      uv.set([i / nx, j / nz], k * 2);
      COL.copy(inC).lerp(outC, Math.min(1, Math.max(0, (Math.abs(x) - W + 2) / 6)));
      // manchas de neve fofa e sulcos de quem já desceu: dão relevo ao branco
      const v = 0.9 + 0.06 * Math.sin(x * 0.35 + z * 0.07) * Math.sin(z * 0.11) + 0.04 * Math.sin(z * 0.9 + x * 0.2);
      COL.multiplyScalar(v);
      col.set([COL.r, COL.g, COL.b], k * 3);
      if (i < nx && j < nz) { const a = k, b = k + 1, c = k + nx + 1, d = k + nx + 2; idx.push(a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: snowTex(), vertexColors: true }));
    ground.receiveShadow = sh;
    root.add(ground);

    // montanhas ao fundo
    const peaks = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshLambertMaterial({ color: this.night ? '#3a4a6e' : '#c9d6e6', flatShading: true }), 26);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, z = -100 + (i / 26) * (C.L + 500), h = 120 + r() * 160, w = 120 + r() * 120;
      M.compose(V.set(side * (180 + r() * 160), heightAt(C, 0, Math.min(z, C.L)) + h / 2 - 60, z), ID, SC.set(w, h, w));
      peaks.setMatrixAt(i, M);
    }
    root.add(peaks);

    // árvores com neve em cima
    const T = C.trees, nT = T.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 6), new THREE.MeshLambertMaterial({ color: '#4d3a2a' }), nT);
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ flatShading: true }), nT * 2);
    const cap = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: '#f6f9ff', flatShading: true }), nT);
    T.forEach((t, i) => {
      const y = heightAt(C, t.x, t.z), h = t.h * t.s, w = 1.6 * t.s;
      M.compose(V.set(t.x, y + h * 0.12, t.z), ID, SC.set(1, h * 0.25, 1)); trunk.setMatrixAt(i, M);
      M.compose(V.set(t.x, y + h * 0.45, t.z), ID, SC.set(w, h * 0.6, w)); crown.setMatrixAt(i * 2, M);
      M.compose(V.set(t.x, y + h * 0.72, t.z), ID, SC.set(w * 0.72, h * 0.45, w * 0.72)); crown.setMatrixAt(i * 2 + 1, M);
      M.compose(V.set(t.x, y + h * 0.88, t.z), ID, SC.set(w * 0.38, h * 0.2, w * 0.38)); cap.setMatrixAt(i, M);
      COL.setHSL(0.36 + r() * 0.06, 0.38, (this.night ? 0.12 : 0.17) + r() * 0.07);
      crown.setColorAt(i * 2, COL); crown.setColorAt(i * 2 + 1, COL);
    });
    crown.castShadow = sh;
    root.add(trunk, crown, cap);
    // pedras
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#7d8796', flatShading: true }), Math.max(1, C.rocks.length));
    C.rocks.forEach((o, i) => { E.set(r() * 3, r() * 3, r() * 3); M.compose(V.set(o.x, heightAt(C, o.x, o.z) + o.r * 0.3, o.z), Q.setFromEuler(E), SC.set(o.r, o.r * 0.75, o.r)); rocks.setMatrixAt(i, M); });
    rocks.castShadow = sh;
    root.add(rocks);

    // portões: duas varas com bandeira
    const nG = C.gates.length;
    this.poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), new THREE.MeshLambertMaterial(), nG * 2);
    this.flags = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.0, 1.5), new THREE.MeshLambertMaterial({ emissive: this.night ? '#222222' : '#000000' }), nG * 2);
    C.gates.forEach((gt, i) => {
      for (const s of [-1, 1]) {
        const x = gt.x + s * GATE_W, y = heightAt(C, x, gt.z), k = i * 2 + (s > 0 ? 1 : 0);
        M.compose(V.set(x, y + 1.3, gt.z), ID, SC.set(1, 1, 1)); this.poles.setMatrixAt(k, M);
        M.compose(V.set(x - s * 0.04, y + 2.0, gt.z + 0.75), ID, SC.set(1, 1, 1)); this.flags.setMatrixAt(k, M);
      }
    });
    this.gKey = '';
    this.paintGates('');
    root.add(this.poles, this.flags);

    // rampas
    const rampTex = canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#e8f1fb'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a86c8'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 32, w, 10); x.fillStyle = '#ff7b00'; x.fillRect(0, h - 10, w, 10); });
    const rampM = new THREE.MeshLambertMaterial({ map: rampTex });
    for (const p of C.ramps) {
      const ya = heightAt(C, p.x, p.z), yb = heightAt(C, p.x, p.z + RAMP_L) + RAMP_H;
      const m = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, Math.hypot(RAMP_L, yb - ya)), rampM);
      m.position.set(p.x, (ya + yb) / 2 - 0.17, p.z + RAMP_L / 2);
      m.rotation.x = -Math.atan2(yb - ya, RAMP_L);
      m.castShadow = sh; m.receiveShadow = sh;
      root.add(m);
    }
    // cerca laranja nas beiradas
    const fence = side => {
      const n = Math.ceil((C.L + 60) / 4), p2 = new Float32Array((n + 1) * 6), ix = [];
      for (let i = 0; i <= n; i++) { const z = -20 + i * 4, x = side * (EDGE + 0.8), y = heightAt(C, x, z); p2.set([x, y, z, x, y + 1.1, z], i * 6); if (i < n) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(p2, 3)); fg.setIndex(ix);
      return new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: '#ff7b00', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    };
    root.add(fence(-1), fence(1));
    // largada e chegada
    const arch = (z, text, bg, fg) => {
      const y = heightAt(C, 0, z), grp = new THREE.Group();
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), new THREE.MeshLambertMaterial({ color: bg })); p.position.set(s * 13, 3.5, 0); grp.add(p); }
      const b = new THREE.Mesh(new THREE.BoxGeometry(27, 1.8, 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 72, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.font = '900 52px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 3); }) }));
      b.position.y = 7; b.rotation.y = Math.PI;
      grp.add(b);
      grp.position.set(0, y, z);
      root.add(grp);
    };
    arch(-1, `${D.name.toUpperCase()}  •  LARGADA`, '#1d3557', '#ffffff');
    arch(C.L, 'CHEGADA', '#e63946', '#ffffff');
    // postes de luz na noturna (a luz no chão é desenhada, não calculada)
    if (this.night) {
      const n = Math.floor(C.L / 34) * 2;
      const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 6, 0.2), new THREE.MeshLambertMaterial({ color: '#2b2f3a' }), n);
      const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.25, 0.5), new THREE.MeshBasicMaterial({ color: '#fff1c9' }), n);
      const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (x, w) => { const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,235,190,.75)'); gr.addColorStop(1, 'rgba(255,235,190,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, w); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), n);
      const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, z = 20 + Math.floor(i / 2) * 34 + (s > 0 ? 17 : 0), x = s * (W + 2.5), y = heightAt(C, x, z);
        M.compose(V.set(x, y + 3, z), ID, SC.set(1, 1, 1)); post.setMatrixAt(i, M);
        M.compose(V.set(x - s * 0.6, y + 6, z), ID, SC.set(1, 1, 1)); head.setMatrixAt(i, M);
        M.compose(V.set(x - s * 5, heightAt(C, x - s * 5, z) + 0.06, z), flat, SC.setScalar(9)); pool.setMatrixAt(i, M);
      }
      root.add(post, head, pool);
    }
    // neve caindo em volta da câmera
    this.flakes = null;
    if (D.sky !== 'dia' || this.rich) {
      const n = this.rich ? 900 : 400, fp = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) fp.set([(Math.random() - 0.5) * 60, Math.random() * 30, (Math.random() - 0.5) * 60], i * 3);
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
      this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffffff', size: D.sky === 'dia' ? 0.08 : 0.13, transparent: true, opacity: 0.85, depthWrite: false }));
      this.flakes.frustumCulled = false;
      root.add(this.flakes);
    }
    this.camInit = false;
  }

  paintGates(gs) {
    if (gs === this.gKey) return;
    this.gKey = gs;
    this.C.gates.forEach((gt, i) => {
      const st = +(gs[i] || 0), c = st === 1 ? PASS : st === 2 ? MISS : GATE_COL[gt.c];
      for (const k of [i * 2, i * 2 + 1]) { this.flags.setColorAt(k, COL.set(c)); this.poles.setColorAt(k, COL.set(c)); }
    });
    if (this.flags.instanceColor) this.flags.instanceColor.needsUpdate = true;
    if (this.poles.instanceColor) this.poles.instanceColor.needsUpdate = true;
  }

  rider(i, inf) {
    let a = this.people.get(i);
    if (a) return a;
    const av = createAvatar(inf[2] || botLook(i));
    const holder = new THREE.Group(), inner = new THREE.Group();
    holder.add(inner);
    av.root.rotation.y = -Math.PI / 2;
    av.body.position.y = -0.12;
    av.arms[0].rotation.z = 0.9; av.arms[1].rotation.z = -0.9;
    inner.add(av.root);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 1.6), new THREE.MeshLambertMaterial({ color: ['#ff7b00', '#3a86c8', '#e63946', '#2a9d8f', '#9b5de5', '#ffd166'][i % 6] }));
    board.position.y = 0.03;
    inner.add(board);
    const tag = nameSprite(inf[0], {});
    tag.position.y = 2.1;
    holder.add(tag);
    if (this.tier.shadows) inner.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(holder);
    a = { av, holder, inner, tag };
    this.people.set(i, a);
    return a;
  }

  apply(s, dt) {
    this.t += dt;
    if (s.mt && s.mt !== this.mt) this.build(s.mt);
    const C = this.C;
    if (!C) return;
    this.spray.step(dt);
    if (s.menu || !s.p) {
      for (const a of this.people.values()) a.holder.visible = false;
      const z = (this.t * 9) % C.L;
      this.camera.position.set(Math.sin(this.t * 0.2) * 16, heightAt(C, 0, z) + 14, z - 10);
      this.camera.lookAt(C.line(z + 40), heightAt(C, 0, z + 40), z + 40);
      this.lamp.position.copy(this.camera.position);
      this.lamp.target.position.set(0, heightAt(C, 0, z + 20), z + 20);
      this.moveFlakes(dt);
      this.sunAt(0, heightAt(C, 0, z), z + 20);
      this.camInit = false;
      return;
    }
    this.paintGates(s.gs || '');
    const K = this.smooth ? 1 - Math.exp(-dt * 10) : 1;
    (s.i || []).forEach((inf, i) => {
      const p = s.p[i];
      if (!p) return;
      const a = this.rider(i, inf);
      const mine = i === s.me;
      const x = mine ? s.x : p[0], y = mine ? s.y : p[1], z = mine ? s.z : p[2], yaw = mine ? s.yaw : p[3], fl = mine ? s.fl : p[4], spin = mine ? s.spin : p[10], sp = mine ? s.sp : p[5];
      a.holder.visible = !(p[4] & 8);
      if (this.smooth && a.seen) a.holder.position.lerp(V.set(x, y, z), K); else a.holder.position.set(x, y, z);
      a.seen = true;
      a.inner.rotation.set(fl & 2 ? this.t * 9 : 0, yaw + spin, mine ? -s.lean * 0.4 : 0, 'YXZ');
      a.tag.visible = !mine;
      if (!(fl & 1) && sp > 3 && (mine ? s.spr : Math.random() < 0.3)) {
        const bx = x - Math.sin(yaw) * 0.6, bz = z - Math.cos(yaw) * 0.6;
        for (let k = 0; k < 2; k++) this.spray.emit(bx, y + 0.15, bz, (Math.random() - 0.5) * 3 + Math.cos(yaw) * (mine ? s.lean : 0) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.95, 0.97, 1, 0.6);
      }
    });
    // câmera atrás do jogador, morro abaixo
    const fx = Math.sin(s.yaw * 0.6), fz = Math.cos(s.yaw * 0.6);
    V.set(s.x - fx * 7.5, Math.max(s.y, heightAt(C, s.x, s.z)) + 3.4, s.z - fz * 7.5);
    V.y = Math.max(V.y, heightAt(C, V.x, V.z) + 1.2);
    SC.set(s.x + fx * 7, s.y + 0.6, s.z + fz * 7);
    if (!this.camInit) { this.cam.copy(V); this.look.copy(SC); this.camInit = true; }
    this.cam.lerp(V, Math.min(1, dt * 9)); this.look.lerp(SC, Math.min(1, dt * 12));
    this.camera.position.copy(this.cam);
    if (s.fl & 2) this.camera.position.y += Math.sin(this.t * 40) * 0.05;
    this.camera.lookAt(this.look);
    this.setFov(64 + Math.min(20, s.sp * 0.55), dt);
    this.lamp.position.set(s.x, s.y + 2.4, s.z - 0.5);
    this.lamp.target.position.set(s.x + Math.sin(s.yaw) * 20, s.y - 5, s.z + Math.cos(s.yaw) * 20);
    this.moveFlakes(dt);
    this.sunAt(s.x, s.y, s.z + 10);
  }

  moveFlakes(dt) {
    if (!this.flakes) return;
    const p = this.flakes.geometry.attributes.position, c = this.camera.position, a = p.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * 2.2; a[i] += Math.sin(this.t + i) * dt * 0.4;
      if (a[i + 1] < c.y - 12) a[i + 1] += 30;
      if (a[i] - c.x > 30) a[i] -= 60; else if (c.x - a[i] > 30) a[i] += 60;
      if (a[i + 2] - c.z > 30) a[i + 2] -= 60; else if (c.z - a[i + 2] > 30) a[i + 2] += 60;
      if (a[i + 1] > c.y + 18) a[i + 1] -= 30;
    }
    p.needsUpdate = true;
  }
}
