// Maré Mansa: o lago ao amanhecer, os píeres, os pescadores, as linhas e as sombras dos peixes.
import * as THREE from 'three';
import { createAvatar, animateAvatar, nameSprite } from '../engine/avatar.js';
import { KitView, Sparks, skyTex } from './kit.js';
import { seeded, botLook } from '/shared/salakit.js';
import { LAKE_R, PIER_R, DECK_Y, SPECIES, pierOf } from '/shared/mare.js';

const ROD = 2.8;
const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

// ondulação da água: um mapa de relevo que se repete sem emenda
function waterNormals() {
  const N = 128, h = new Float32Array(N * N), r = seeded(7);
  const waves = Array.from({ length: 10 }, () => ({ fx: Math.round(1 + r() * 5) * (r() < 0.5 ? -1 : 1), fy: Math.round(1 + r() * 5), ph: r() * 6.28, a: 0.4 + r() * 0.6 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const w of waves) v += Math.sin((x * w.fx + y * w.fy) / N * 6.2832 + w.ph) * w.a / (Math.abs(w.fx) + w.fy);
    h[y * N + x] = v;
  }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -dx * 5, ny = -dy * 5, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(11, 11);
  t.needsUpdate = true;
  return t;
}

// silhueta de peixe deitada na água, de frente para +Z
function fishShape() {
  const pos = [0, 0, 0], idx = [], n = 14;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pos.push(Math.sin(a) * 0.17, 0, Math.cos(a) * 0.5); }
  for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + (i + 1) % n);
  const b = pos.length / 3;
  pos.push(0, 0, -0.42, 0.2, 0, -0.8, -0.2, 0, -0.8);
  idx.push(b, b + 1, b + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class MareView extends KitView {
  constructor(canvas, tier, _l, o = {}) {
    super(canvas, tier, o, { fov: 58, near: 0.3, far: 1200, box: 34 });
    this.rich = tier.props !== false;
    this.people = new Map();
    this.fs = [];
    this.look = new THREE.Vector3(0, 0, 0);
    this.lookInit = false;
    this.build();
    this.sparks = new Sparks(this.scene, 110, 0.32, { opacity: 0.9, gravity: 8 });
    this.fxSeen = 0;
  }

  onDispose() {
    for (const a of this.people.values()) a.av.root.removeFromParent();
    this.people.clear();
    this.sparks.dispose();
  }

  build() {
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    const r = seeded(4242);
    this.scene.background = skyTex([[0, '#263d6b'], [0.4, '#c9806c'], [0.56, '#ffc98f'], [0.66, '#ffe3b5'], [1, '#ffe9c8']]);
    this.scene.fog = new THREE.Fog('#f0c8a0', 70, 560);
    this.hemi.color.set('#ffdcc0'); this.hemi.groundColor.set('#3d4d3c'); this.hemi.intensity = 1.55;
    this.sun.color.set('#ffb680'); this.sun.intensity = 2.3;
    this.sunDir.set(-0.22, 0.3, -0.93).normalize();
    this.sunAt(0, 0, 30);

    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 40), lam('#56704a'));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    root.add(ground);
    const shore = new THREE.Mesh(new THREE.RingGeometry(LAKE_R - 0.6, LAKE_R + 5.5, 72), lam('#cbb689'));
    shore.rotation.x = -Math.PI / 2; shore.position.y = 0.03;
    shore.receiveShadow = true;
    root.add(shore);

    // água: com reflexo do sol nas ondinhas quando o gráfico permite
    this.waterN = this.rich ? waterNormals() : null;
    const waterM = this.rich
      ? new THREE.MeshStandardMaterial({ color: '#2a6885', roughness: 0.16, metalness: 0.4, normalMap: this.waterN, normalScale: new THREE.Vector2(0.5, 0.5) })
      : lam('#33789a');
    const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE_R, 72), waterM);
    water.rotation.x = -Math.PI / 2; water.position.y = 0.07;
    water.receiveShadow = true;
    root.add(water);

    // sol baixo do outro lado do lago
    const sunP = this.sunDir.clone().multiplyScalar(900);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(46, 32), new THREE.MeshBasicMaterial({ color: '#fff3cf', fog: false }));
    disc.position.copy(sunP); disc.lookAt(0, 0, 0);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(150, 32), new THREE.MeshBasicMaterial({ color: '#ffb46b', fog: false, transparent: true, opacity: 0.25, depthWrite: false }));
    halo.position.copy(sunP).multiplyScalar(1.01); halo.lookAt(0, 0, 0);
    root.add(halo, disc);

    // morros ao fundo
    const hills = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: '#4a6157', flatShading: true }), 16);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + r() * 0.3, d = 250 + r() * 130, w = 80 + r() * 90, h = 36 + r() * 60;
      M.compose(V.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d), Q.identity(), SC.set(w, h, w));
      hills.setMatrixAt(i, M);
    }
    root.add(hills);

    // mata em volta
    const nT = this.rich ? 190 : 90;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.45, 1, 6), lam('#5b4532'), nT);
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ flatShading: true }), nT);
    const col = new THREE.Color();
    for (let i = 0; i < nT; i++) {
      const a = r() * Math.PI * 2, d = LAKE_R + 9 + Math.pow(r(), 1.6) * 130, h = 6 + r() * 8, w = 2.6 + r() * 2.6;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      M.compose(V.set(x, h * 0.22, z), Q.identity(), SC.set(1, h * 0.45, 1)); trunk.setMatrixAt(i, M);
      M.compose(V.set(x, h * 0.68, z), Q.identity(), SC.set(w, h * 0.85, w)); crown.setMatrixAt(i, M);
      crown.setColorAt(i, col.setHSL(0.26 + r() * 0.08, 0.36, 0.2 + r() * 0.12));
    }
    crown.castShadow = !!this.tier.shadows;
    root.add(trunk, crown);

    // juncos na margem e vitórias-régias
    if (this.rich) {
      const reed = new THREE.InstancedMesh(new THREE.ConeGeometry(0.06, 1.5, 4), lam('#6f8a3d'), 220);
      for (let i = 0; i < 220; i++) {
        const a = r() * Math.PI * 2, d = LAKE_R - 2.6 + r() * 3.4;
        E.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
        M.compose(V.set(Math.cos(a) * d, 0.7, Math.sin(a) * d), Q.setFromEuler(E), SC.set(1, 0.7 + r() * 0.9, 1));
        reed.setMatrixAt(i, M);
      }
      const pad = new THREE.InstancedMesh(new THREE.CircleGeometry(0.55, 9), new THREE.MeshLambertMaterial({ color: '#3f8a4a', side: THREE.DoubleSide }), 46);
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2, d = 30 + r() * 25;
        M.compose(V.set(Math.cos(a) * d, 0.09, Math.sin(a) * d), FLAT, SC.setScalar(0.6 + r() * 0.9));
        pad.setMatrixAt(i, M);
      }
      root.add(reed, pad);
    }

    // píeres
    const wood = lam('#8a6a45'), dark = lam('#5e452b');
    const deckL = LAKE_R + 3.5 - (PIER_R - 0.9), deckC = (LAKE_R + 3.5 + PIER_R - 0.9) / 2;
    const deck = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.14, deckL), wood, 6);
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 6), dark, 36);
    for (let s = 0; s < 6; s++) {
      const P = pierOf(s), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), cx = -fx * deckC, cz = -fz * deckC;
      Q.setFromAxisAngle(UP, P.yaw);
      M.compose(V.set(cx, DECK_Y - 0.07, cz), Q, SC.set(1, 1, 1));
      deck.setMatrixAt(s, M);
      for (let k = 0; k < 6; k++) {
        const along = (Math.floor(k / 2) - 1) * (deckL / 2 - 0.5), side = k % 2 ? 1.05 : -1.05;
        M.compose(V.set(cx + fx * along - fz * side, DECK_Y - 0.55, cz + fz * along + fx * side), Q, SC.set(1, 1, 1));
        post.setMatrixAt(s * 6 + k, M);
      }
    }
    deck.castShadow = deck.receiveShadow = !!this.tier.shadows;
    root.add(deck, post);

    // sombras dos peixes, anéis na água, boias e linhas
    this.fishMesh = new THREE.InstancedMesh(fishShape(), new THREE.MeshBasicMaterial({ color: '#07202e', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), 40);
    this.fishMesh.count = 0;
    this.fishMesh.frustumCulled = false;
    root.add(this.fishMesh);
    this.rings = Array.from({ length: 12 }, () => {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.1; m.visible = false;
      root.add(m);
      return { m, t: 0, d: 1 };
    });
    this.lineGeo = new THREE.BufferGeometry();
    this.linePos = new Float32Array(6 * 6);
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    const lines = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
    lines.frustumCulled = false;
    root.add(lines);
    this.rodGeo = new THREE.CylinderGeometry(0.012, 0.03, ROD, 5);
    this.rodGeo.translate(0, ROD / 2, 0);
    this.rodMat = lam('#2b2b2b');
    this.bobGeo = new THREE.SphereGeometry(0.14, 10, 8);
    this.bobMat = new THREE.MeshLambertMaterial({ color: '#e63946', emissive: '#5a0a10' });
    this.catchGeo = new THREE.SphereGeometry(0.5, 10, 8);
  }

  ring(x, z, size = 1.6, life = 1.3) {
    const g = this.rings.find(a => a.t <= 0) || this.rings[0];
    g.t = life; g.d = life; g.size = size;
    g.m.position.set(x, 0.1, z);
    g.m.visible = true;
  }

  person(i, inf) {
    let a = this.people.get(i);
    if (a) return a;
    const av = createAvatar(inf[3] || botLook(i));
    const rod = new THREE.Mesh(this.rodGeo, this.rodMat);
    rod.userData.keepGeo = true;
    rod.position.set(0.3, 1.05, 0.22);
    av.root.add(rod);
    const tag = nameSprite(inf[0], {});
    tag.position.y = 2.2;
    av.root.add(tag);
    const bob = new THREE.Mesh(this.bobGeo, this.bobMat);
    bob.userData.keepGeo = true;
    const fish = new THREE.Mesh(this.catchGeo, new THREE.MeshLambertMaterial({ color: '#888' }));
    fish.userData.keepGeo = true;
    fish.visible = false;
    this.scene.add(av.root, bob, fish);
    const P = pierOf(inf[1]);
    av.root.position.set(P.x, DECK_Y, P.z);
    a = { av, rod, tag, bob, fish, P, st: -1, ringT: 0, tip: new THREE.Vector3(), yaw: P.yaw };
    this.people.set(i, a);
    return a;
  }

  apply(s, dt) {
    this.t += dt;
    if (this.waterN) this.waterN.offset.set(this.t * 0.012, this.t * 0.02);
    for (const g of this.rings) {
      if (g.t <= 0) continue;
      g.t -= dt;
      const k = 1 - g.t / g.d;
      g.m.scale.setScalar(0.3 + k * g.size);
      g.m.material.opacity = Math.max(0, 0.55 * (1 - k));
      if (g.t <= 0) g.m.visible = false;
    }
    this.sparks.step(dt);
    if (s.menu || !s.p) {
      for (const a of this.people.values()) { a.av.root.visible = false; a.bob.visible = false; a.fish.visible = false; }
      this.fishMesh.count = 0;
      this.linePos.fill(0); this.lineGeo.attributes.position.needsUpdate = true;
      const a = this.t * 0.06;
      this.camera.position.set(Math.sin(a) * 30 - 12, 6.5 + Math.sin(a * 1.7) * 1.2, 66 + Math.cos(a) * 8);
      this.camera.lookAt(-6, 0.5, -10);
      if (Math.random() < dt * 0.5) { const an = Math.random() * 6.28, d = Math.random() * 40; this.ring(Math.cos(an) * d, Math.sin(an) * d, 2.2, 1.8); }
      this.lookInit = false;
      return;
    }
    const K = 1 - Math.exp(-dt * 7);
    // peixes: sombras na água (o fisgado é desenhado junto da linha de quem fisgou)
    let n = 0;
    (s.f || []).forEach((f, i) => {
      const o = this.fs[i] || (this.fs[i] = { x: f[0], z: f[1], yaw: f[2] });
      if (Math.abs(f[0] - o.x) + Math.abs(f[1] - o.z) > 9) { o.x = f[0]; o.z = f[1]; }
      o.x += (f[0] - o.x) * K; o.z += (f[1] - o.z) * K;
      let d = f[2] - o.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); o.yaw += d * K;
      if (f[4] === 2 || n >= 40) return;
      const len = 0.7 + f[3] * 0.38;
      E.set(0, o.yaw + Math.sin(this.t * 5 + i) * 0.12, 0);
      M.compose(V.set(o.x, 0.1, o.z), Q.setFromEuler(E), SC.set(len, 1, len));
      this.fishMesh.setMatrixAt(n++, M);
    });
    let fightAt = null;
    const lp = this.linePos;
    lp.fill(0);
    (s.i || []).forEach((inf, i) => {
      const p = s.p[i];
      if (!p) return;
      const a = this.person(i, inf);
      const mine = i === s.me;
      const st = mine ? s.my : p[0], prog = mine ? s.prog : p[4], ten = mine ? s.ten : p[9], ch = mine ? s.ch : p[10];
      const yaw = mine ? s.yaw : p[3];
      a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * (mine ? 1 : K);
      a.av.root.visible = !p[7];
      a.av.root.rotation.y = a.yaw;
      a.tag.visible = !mine;
      animateAvatar(a.av, 0, this.t);
      // vara: para trás ao pegar força, para a frente no lançamento, envergando na briga
      let tilt = 0.55;
      if (st === 0 && ch > 0) tilt = 0.55 - ch * 1.5;
      else if (mine && s.cst > 0) tilt = -0.9 + (1 - s.cst / 0.7) * 2;
      else if (st === 1) tilt = 0.95;
      else if (st === 2) tilt = 0.95 + Math.sin(this.t * 40) * 0.07;
      else if (st === 3) tilt = 0.7 - ten * 0.55 + Math.sin(this.t * 30) * 0.02 * ten;
      else if (st === 4) tilt = 0.1;
      a.rod.rotation.x += (tilt - a.rod.rotation.x) * Math.min(1, dt * 12);
      a.av.arms[1].rotation.x = -1.0 - Math.max(0, 0.5 - a.rod.rotation.x) * 0.5;
      a.av.arms[0].rotation.x = st === 3 ? -0.9 : 0;
      a.av.body.rotation.x = st === 3 ? -0.14 * ten : 0;
      a.av.root.updateMatrixWorld(true);
      a.tip.set(0, ROD, 0).applyMatrix4(a.rod.matrixWorld);
      // ponta da linha
      const own = mine && (st === 1 || st === 2) && (s.cx || s.cz);   // a minha boia aparece na hora, sem esperar o servidor
      let bx = own ? s.cx : p[1], bz = own ? s.cz : p[2], by = 0.12;
      const show = st >= 1 && st <= 3;
      if (st === 1 || st === 2) {
        by += Math.sin(this.t * 3 + i) * 0.03;
        if (st === 2) { by -= 0.08 + Math.abs(Math.sin(this.t * 22)) * 0.08; if (Math.random() < dt * 9) this.ring(bx, bz, 0.9, 0.5); }
        a.ringT -= dt;
        if (a.ringT <= 0) { a.ringT = 2.6 + Math.random(); this.ring(bx, bz, 1.5, 1.6); }
        if (mine && s.cst > 0) {
          // a boia voando até cair na água
          const k = 1 - s.cst / 0.7;
          bx = a.tip.x + (bx - a.tip.x) * k; bz = a.tip.z + (bz - a.tip.z) * k; by = a.tip.y * (1 - k) + 0.12 * k + Math.sin(k * Math.PI) * 4;
        }
      } else if (st === 3) {
        const k = prog * 0.86, cx = p[1] + (a.P.x - p[1]) * k, cz = p[2] + (a.P.z - p[2]) * k;
        const dx = a.P.x - p[1], dz = a.P.z - p[2], l = Math.hypot(dx, dz) || 1, side = Math.sin(this.t * 2.6 + i * 2) * 2.4 * (1 - prog * 0.6);
        bx = cx - dz / l * side; bz = cz + dx / l * side; by = 0.05;
        if (n < 40 && p[8] >= 0) {
          const len = 0.7 + p[8] * 0.38;
          // de costas para o píer, se debatendo
          E.set(0, Math.atan2(-dx, -dz) + Math.cos(this.t * 2.6 + i * 2) * 0.9 + Math.sin(this.t * 14) * 0.25, 0);
          M.compose(V.set(bx, 0.1, bz), Q.setFromEuler(E), SC.set(len, 1, len));
          this.fishMesh.setMatrixAt(n++, M);
        }
        if (Math.random() < dt * (2 + ten * 10)) { this.sparks.burst(bx, 0.15, bz, 3, 1.6, 0.85, 0.95, 1, 0.6, 2.2); if (Math.random() < 0.4) this.ring(bx, bz, 1.4, 0.8); }
        if (mine) fightAt = [bx, bz];
      }
      if (a.st !== st) {
        if (st === 1 && !(mine && s.cst > 0)) this.ring(bx, bz, 1.8, 1.2);
        if (st === 4) { this.sparks.burst(a.P.x + Math.sin(a.yaw) * 2, 0.3, a.P.z + Math.cos(a.yaw) * 2, 16, 3, 0.85, 0.95, 1, 0.9, 3.5); this.ring(a.P.x + Math.sin(a.yaw) * 2, a.P.z + Math.cos(a.yaw) * 2, 2.4, 1.2); }
        a.st = st;
      }
      a.bob.visible = show && !p[7] && st !== 3;
      a.bob.position.set(bx, by, bz);
      if (show && !p[7]) { lp.set([a.tip.x, a.tip.y, a.tip.z, bx, by, bz], i * 6); }
      // peixe pescado, pendurado na ponta da vara
      a.fish.visible = st === 4 && p[8] >= 0 && !p[7];
      if (a.fish.visible) {
        const sp = SPECIES[p[8]], len = 0.5 + p[8] * 0.3;
        a.fish.material.color.set(sp.c);
        a.fish.scale.set(len * 0.32, len, len * 0.2);
        a.fish.position.set(a.tip.x, a.tip.y - len * 0.55 - 0.1, a.tip.z);
        a.fish.rotation.y = this.t * 2.2;
      }
    });
    this.fishMesh.count = n;
    this.fishMesh.instanceMatrix.needsUpdate = true;
    this.lineGeo.attributes.position.needsUpdate = true;

    // câmera: atrás do pescador, acompanhando a boia
    const me = this.people.get(s.me);
    if (me) {
      const yaw = s.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      this.camera.position.set(me.P.x - fx * 4.4 + rx * 1.25, DECK_Y + 2.55, me.P.z - fz * 4.4 + rz * 1.25);
      V.set(me.P.x + fx * 15, 0.6, me.P.z + fz * 15);
      if (fightAt) V.lerp(SC.set(fightAt[0], 0.2, fightAt[1]), 0.55);
      else if (s.my === 1 || s.my === 2) V.lerp(SC.set(s.cx, 0.2, s.cz), 0.5);
      if (!this.lookInit) { this.look.copy(V); this.lookInit = true; }
      this.look.lerp(V, Math.min(1, dt * 4));
      this.camera.lookAt(this.look);
      this.setFov(s.my === 3 ? 52 : 58, dt);
      this.sunAt(me.P.x, 0, me.P.z - 6);
    }
  }
}
