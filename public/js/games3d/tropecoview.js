// Tropeço: as plataformas nas nuvens, os obstáculos girando e os corredores. Tudo é desenhado a partir do estado e do tempo da partida.
import * as THREE from 'three';
import { createAvatar, animateAvatar, nameSprite } from '../engine/avatar.js';
import { KitView, Sparks, canvasTex, skyTex, disposeTree } from './kit.js';
import { seeded, botLook } from '/shared/salakit.js';
import { courseOf, moverX, hammerAng, ballZ, SEG, KIND_NAME } from '/shared/tropeco.js';

const PAL = ['#fff3f7', '#ff8fab', '#74d7ee', '#f6c1d8', '#9ff0e1', '#ffd166'];
const TILE = ['#ffb3c7', '#ffe08a', '#a6e9f5', '#c9b6ff'];
const V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), ID = new THREE.Quaternion(), COL = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const stripes = (a, b, n = 8) => canvasTex(128, 32, (x, w, h) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * w / n, 0, w / n + 1, h); } });
function banner(text, bg, fg) {
  return canvasTex(512, 96, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.font = '900 64px "Arial Black", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = fg; x.fillText(text, w / 2, h / 2 + 4);
  });
}

export class TropecoView extends KitView {
  constructor(canvas, tier, _l, o = {}) {
    super(canvas, tier, o, { fov: 64, near: 0.3, far: 800, box: 28 });
    this.rich = tier.props !== false;
    this.seed = null;
    this.people = new Map();
    this.scene.background = skyTex([[0, '#3f9dff'], [0.5, '#9fd4ff'], [0.78, '#ffd6ec'], [1, '#fff1dc']]);
    this.scene.fog = new THREE.Fog('#d4e9ff', 110, 520);
    this.hemi.color.set('#ffffff'); this.hemi.groundColor.set('#ffc3de'); this.hemi.intensity = 1.75;
    this.sun.color.set('#fff3d2'); this.sun.intensity = 1.9;
    this.sunDir.set(0.42, 0.82, -0.36).normalize();
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 16), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.scene.add(this.blob);
    this.sparks = new Sparks(this.scene, 140, 0.4, { opacity: 1, gravity: 9 });
    this.fins = new Set();
  }

  onDispose() {
    for (const a of this.people.values()) disposeTree(a.holder);
    this.people.clear();
    this.sparks.dispose();
  }

  build(seed) {
    this.clearWorld();
    this.seed = seed;
    const C = courseOf(seed);
    this.C = C;
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    const r = seeded(seed + 5);
    const sh = !!this.tier.shadows;
    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    const box = new THREE.BoxGeometry(1, 1, 1);

    // plataformas fixas, com uma borda branca por baixo
    const np = C.plats.length;
    const top = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), np);
    const rim = new THREE.InstancedMesh(box, lam('#ffffff'), np);
    C.plats.forEach((p, i) => {
      M.compose(V.set(p.x, -0.3, p.z), ID, SC.set(p.w, 0.6, p.d)); top.setMatrixAt(i, M);
      top.setColorAt(i, COL.set(PAL[p.c]));
      M.compose(V.set(p.x, -0.95, p.z), ID, SC.set(p.w + 0.5, 0.7, p.d + 0.5)); rim.setMatrixAt(i, M);
    });
    top.receiveShadow = sh;
    root.add(top, rim);

    // pisos (verdadeiros e falsos são iguais)
    this.tiles = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), Math.max(1, C.tiles.length));
    this.tiles.count = C.tiles.length;
    C.tiles.forEach((t, i) => { this.tiles.setColorAt(i, COL.set(TILE[(Math.round(t.x / t.s) + Math.round(t.z / t.s) + 40) % TILE.length])); });
    this.tiles.receiveShadow = sh;
    this.tileKey = null;
    root.add(this.tiles);

    // ilhas que andam
    this.movers = C.movers.map(m => {
      const g = new THREE.Group();
      const a = new THREE.Mesh(box, lam(PAL[2])); a.scale.set(m.w, 0.6, m.d); a.position.y = -0.3; a.receiveShadow = sh;
      const b = new THREE.Mesh(box, lam('#ffffff')); b.scale.set(m.w + 0.4, 0.7, m.d + 0.4); b.position.y = -0.95;
      g.add(a, b); g.position.z = m.z;
      root.add(g);
      return g;
    });

    // discos giratórios, com fatias para dar para ver girar
    const pie = canvasTex(256, 256, (x, w) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffd166' : '#ff8fab'; x.beginPath(); x.moveTo(w / 2, w / 2); x.arc(w / 2, w / 2, w / 2, i * Math.PI / 4, (i + 1) * Math.PI / 4); x.fill(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(w / 2, w / 2, 18, 0, 7); x.fill(); });
    const pieM = new THREE.MeshLambertMaterial({ map: pie }), sideM = lam('#ffffff');
    this.discs = C.discs.map(d => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 0.92, 0.7, 30), [sideM, pieM, sideM]);
      m.position.set(d.x, -0.35, d.z);
      m.receiveShadow = sh;
      root.add(m);
      return m;
    });

    // varredoras
    const barTex = stripes('#ef476f', '#ffffff', 10);
    const barM = new THREE.MeshLambertMaterial({ map: barTex });
    this.bars = C.bars.map(b => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.1, 12), lam('#5b5f97'));
      post.position.y = 0.55;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(b.len * 2, 0.56, 0.56), barM);
      arm.position.y = 0.55; arm.castShadow = sh;
      g.add(post, arm);
      g.position.set(b.x, 0, b.z);
      root.add(g);
      return g;
    });

    // marretas penduradas num pórtico
    const metal = lam('#5b5f97'), headM = new THREE.MeshLambertMaterial({ map: stripes('#ffd166', '#3d405b', 6) });
    this.hammers = C.hammers.map(h => {
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, h.y0 + 3, 0.5), metal); p.position.set(s * 8.4, (h.y0 - 3) / 2 + 1.5, h.z); root.add(p); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(17.3, 0.5, 0.5), metal); beam.position.set(0, h.y0 + 0.3, h.z); root.add(beam);
      const g = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, h.L, 0.26), metal); arm.position.y = -h.L / 2;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.4, 18), headM); head.rotation.x = Math.PI / 2; head.position.y = -h.L; head.castShadow = sh;
      g.add(arm, head);
      g.position.set(0, h.y0, h.z);
      root.add(g);
      return g;
    });

    // esteiras: setas correndo para o lado em que empurram
    const arrow = dir => canvasTex(128, 128, (x, w, hh) => {
      x.fillStyle = '#3d405b'; x.fillRect(0, 0, w, hh);
      x.fillStyle = '#9ff0e1';
      for (let i = 0; i < 2; i++) { const cx = i * 64 + 32; x.beginPath(); x.moveTo(cx - dir * 20, 24); x.lineTo(cx + dir * 14, 64); x.lineTo(cx - dir * 20, 104); x.lineTo(cx - dir * 8, 64); x.closePath(); x.fill(); }
    }, [4, 2]);
    this.beltTex = [arrow(1), arrow(-1)];
    C.belts.forEach(b => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d), new THREE.MeshLambertMaterial({ map: this.beltTex[b.vx > 0 ? 0 : 1] }));
      m.rotation.x = -Math.PI / 2; m.position.set(b.x, 0.02, b.z); m.receiveShadow = sh;
      root.add(m);
    });

    // bolas da avalanche
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial({ color: '#ef476f' }), Math.max(1, C.balls.length));
    this.balls.count = C.balls.length;
    this.balls.castShadow = sh;
    this.balls.frustumCulled = false;
    root.add(this.balls);

    // arcos: largada, pontos de controle e chegada
    const arch = (z, text, bg, fg, wide = 15) => {
      const g = new THREE.Group();
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 6, 8), lam(bg)); p.position.set(s * wide / 2, 3, 0); g.add(p); }
      const b = new THREE.Mesh(new THREE.BoxGeometry(wide + 0.6, 1.5, 0.3), new THREE.MeshBasicMaterial({ map: banner(text, bg, fg) }));
      b.position.y = 6;
      g.add(b);
      g.position.z = z;
      g.rotation.y = Math.PI;
      root.add(g);
    };
    arch(5.5, 'TROPEÇO', '#ef476f', '#ffffff');
    C.cps.forEach((c, i) => { if (i) arch(c.z - 2.2, `${i} • ${KIND_NAME[C.segs[i] ? C.segs[i].kind : 'bars'].toUpperCase()}`, '#5b5f97', '#ffe08a', 13.4); });
    arch(C.finishZ, 'CHEGADA', '#ffd166', '#3d405b');

    // nuvens por baixo e em volta
    const nC = this.rich ? 90 : 40;
    const clouds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), new THREE.MeshBasicMaterial({ color: '#ffffff' }), nC);
    for (let i = 0; i < nC; i++) {
      const far = i % 3 === 0;
      M.compose(V.set((r() - 0.5) * (far ? 420 : 150), far ? -10 + r() * 60 : -16 - r() * 16, -50 + r() * 330), ID, SC.set(14 + r() * 22, 4 + r() * 5, 10 + r() * 16));
      clouds.setMatrixAt(i, M);
    }
    root.add(clouds);
    // balões ao longe
    if (this.rich) {
      const bal = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshLambertMaterial(), 26);
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1;
        M.compose(V.set(side * (26 + r() * 70), 4 + r() * 34, -20 + r() * 270), ID, SC.set(3, 3.6, 3).multiplyScalar(0.7 + r() * 0.9));
        bal.setMatrixAt(i, M);
        bal.setColorAt(i, COL.set(PAL[1 + Math.floor(r() * 5)]));
      }
      root.add(bal);
    }
    this.camInit = false;
    this.fins.clear();
  }

  person(i, inf) {
    let a = this.people.get(i);
    if (a) return a;
    const av = createAvatar(inf[2] || botLook(i));
    const holder = new THREE.Group(), spin = new THREE.Group();
    spin.position.y = 0.9; av.root.position.y = -0.9;
    spin.add(av.root); holder.add(spin);
    const tag = nameSprite(inf[0], {});
    tag.position.y = 2.2;
    holder.add(tag);
    if (this.tier.shadows) av.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(holder);
    a = { av, holder, spin, tag, seen: false };
    this.people.set(i, a);
    return a;
  }

  apply(s, dt) {
    this.t += dt;
    if (s.sd && s.sd !== this.seed) this.build(s.sd);
    const C = this.C;
    if (!C) return;
    const t = s.menu ? this.t : s.t || 0;
    this.movers.forEach((g, i) => { g.position.x = moverX(C.movers[i], t); });
    this.discs.forEach((m, i) => { m.rotation.y = -C.discs[i].w * t; });
    this.bars.forEach((g, i) => { g.rotation.y = -(C.bars[i].ph + C.bars[i].w * t); });
    this.hammers.forEach((g, i) => { g.rotation.z = hammerAng(C.hammers[i], t); });
    C.balls.forEach((b, i) => {
      const z = ballZ(b, t), e = Math.min(1, (z - b.z0) / 2, (b.z0 + SEG - z) / 2) * b.r;
      M.compose(V.set(b.x, b.r, z), ID, SC.setScalar(Math.max(0.01, e)));
      this.balls.setMatrixAt(i, M);
    });
    this.balls.instanceMatrix.needsUpdate = true;
    this.beltTex[0].offset.x = -t * 1.6; this.beltTex[1].offset.x = t * 1.6;
    const key = (s.tf || []).join(',');
    if (key !== this.tileKey) {
      this.tileKey = key;
      const down = new Set(s.tf || []);
      C.tiles.forEach((tl, i) => {
        if (down.has(tl.id)) this.tiles.setMatrixAt(i, ZERO);
        else { M.compose(V.set(tl.x, -0.25, tl.z), ID, SC.set(tl.s - 0.14, 0.5, tl.s - 0.14)); this.tiles.setMatrixAt(i, M); }
      });
      this.tiles.instanceMatrix.needsUpdate = true;
    }
    this.sparks.step(dt);

    if (s.menu || !s.p) {
      for (const a of this.people.values()) a.holder.visible = false;
      this.blob.visible = false;
      const z = (this.t * 7) % (C.endZ + 30) - 14;
      this.camera.position.set(11 + Math.sin(this.t * 0.3) * 3, 9, z - 15);
      this.camera.lookAt(0, 0.5, z + 8);
      this.sunAt(0, 0, z);
      this.camInit = false;
      return;
    }
    const K = this.smooth ? 1 - Math.exp(-dt * 10) : 1;
    (s.i || []).forEach((inf, i) => {
      const p = s.p[i];
      if (!p) return;
      const a = this.person(i, inf);
      const mine = i === s.me;
      const x = mine ? s.x : p[0], y = mine ? s.y : p[1], z = mine ? s.z : p[2], yaw = mine ? s.yaw : p[3], fl = mine ? s.fl : p[4];
      a.holder.visible = !(p[4] & 8) && y > -30;
      if (a.seen && this.smooth) a.holder.position.lerp(V.set(x, y, z), K); else a.holder.position.set(x, y, z);
      const moved = a.seen ? Math.hypot(x - a.lx, z - a.lz) / Math.max(dt, 0.001) : 0;
      a.lx = x; a.lz = z; a.seen = true;
      a.sp = (a.sp || 0) + ((mine ? s.sp : moved) - (a.sp || 0)) * 0.2;
      a.holder.rotation.y = yaw;
      a.tag.visible = !mine;
      animateAvatar(a.av, a.sp > 1.2 || (fl & 1) ? 2 : 0, this.t);
      a.spin.rotation.x = fl & 2 ? this.t * 13 : 0;
      if (fl & 1 && !(fl & 2)) { a.av.arms[0].rotation.z = 2.4; a.av.arms[1].rotation.z = -2.4; } else { a.av.arms[0].rotation.z = 0; a.av.arms[1].rotation.z = 0; }
      const fin = mine ? s.fin : p[4] & 4;
      if (fin && !this.fins.has(i)) {
        this.fins.add(i);
        for (let k = 0; k < 40; k++) { COL.set(PAL[1 + k % 5]); this.sparks.emit(x + (Math.random() - 0.5) * 6, 5 + Math.random() * 2, z + Math.random() * 3, (Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5, COL.r, COL.g, COL.b, 1.8); }
      }
    });
    // sombra redonda embaixo do boneco: ajuda a acertar o pulo
    this.blob.visible = s.gy === 0 && s.y > -0.5;
    if (this.blob.visible) { this.blob.position.set(s.x, 0.04, s.z); this.blob.scale.setScalar(Math.max(0.45, 1 - s.y * 0.22)); }
    // câmera em terceira pessoa, girando com o mouse
    const fx = Math.sin(s.cy), fz = Math.cos(s.cy), e = s.cpi, D = 7;
    const ty = Math.max(-2.5, s.y) + 1.35;
    V.set(s.x - fx * D * Math.cos(e), ty + D * Math.sin(e) + 0.3, s.z - fz * D * Math.cos(e));
    if (!this.camInit || !this.smooth) { this.camera.position.copy(V); this.camInit = true; } else this.camera.position.lerp(V, Math.min(1, dt * 14));
    this.camera.lookAt(s.x, ty, s.z);
    this.sunAt(s.x, 0, s.z);
  }
}
