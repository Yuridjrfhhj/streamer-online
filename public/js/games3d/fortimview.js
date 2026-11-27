// Fortim: o campo, as árvores, os blocos, a fogueira, as hordas e a passagem do dia para a noite.
import * as THREE from 'three';
import { createAvatar, setLook, animateAvatar, nameSprite } from '../engine/avatar.js';
import { CELL, GRID, CORE, worldOf, keyOf, nodesOf, TOOLS } from '/shared/fortim.js';

function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
const grassTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(9);
  x.fillStyle = '#6a7f3a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 4200; i++) { x.fillStyle = ['rgba(90,110,48,.5)', 'rgba(125,138,66,.45)', 'rgba(70,88,40,.5)', 'rgba(150,132,80,.28)'][Math.floor(r() * 4)]; x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 5); }
}, [GRID, GRID]);
const woodTex = () => tex(128, 128, (x, w, h) => {
  x.fillStyle = '#7a5531'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#6c4a2a' : '#835b35'; x.fillRect(i * 32 + 1, 0, 30, h); x.fillStyle = '#3f2a16'; x.fillRect(i * 32, 0, 1.5, h); }
  x.fillStyle = '#4c3520'; x.fillRect(0, 22, w, 7); x.fillRect(0, 100, w, 7);
});
const stoneTex = () => tex(128, 128, (x, w, h) => {
  x.fillStyle = '#6e6c66'; x.fillRect(0, 0, w, h);
  const r = seeded(4);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const o = j % 2 ? 21 : 0; x.fillStyle = `hsl(40,5%,${44 + r() * 16}%)`; x.fillRect(i * 43 + o, j * 32, 41, 30); }
  x.fillStyle = '#3a3a36';
  for (let j = 0; j < 5; j++) x.fillRect(0, j * 32 - 1, w, 2);
});

const SKY = { day: new THREE.Color('#d9a877'), noon: new THREE.Color('#a7c6d8'), night: new THREE.Color('#0b1020') };
const lerpC = (a, b, t, out) => out.copy(a).lerp(b, t);

export class FortimView {
  constructor(canvas, tier, _l, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
    this.renderer.shadowMap.enabled = !!tier.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#d9a877');
    this.scene.fog = new THREE.Fog('#d9a877', 30, Math.min(tier.far || 140, 150));
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 320);
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight('#ffe2bc', '#54502f', 1.7);
    this.sun = new THREE.DirectionalLight('#ffcf94', 2.3);
    this.sun.position.set(60, 60, 30);
    this.sun.target.position.set(GRID, 0, GRID);
    if (tier.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(tier.shadow || 1024, tier.shadow || 1024);
      Object.assign(this.sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, far: 220 });
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.fire = new THREE.PointLight('#ff9a3c', 26, 34, 1.5);
    this.fire.position.set(worldOf(CORE[0]), 2.2, worldOf(CORE[1]));
    this.scene.add(this.fire);
    this.t = 0;
    this.mons = new Map();
    this.crowd = new Map();
    this.fxSeen = 0;
    this.fxItems = [];
    this.lastBl = null; this.lastNl = null; this.seed = null;
    this.k = 0;
    this.buildStatic();
    // peça fantasma e ferramenta na mão
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(CELL, 2.6, CELL), new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.32, depthWrite: false }));
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.hand = this.makeTool();
    this.camera.add(this.hand);
    this.boltMat = new THREE.LineBasicMaterial({ color: '#fff0c8', transparent: true, opacity: 0.9 });
  }

  size(w, h, ratio = 1) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  warm() {}
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    this.scene.traverse(o => { if (o.geometry && !o.geometry.userData.cached) o.geometry.dispose(); if (o.material && o.material.dispose && !o.userData.shared) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* contexto já perdido */ }
  }

  makeTool() {
    const g = new THREE.Group();
    g.position.set(0.46, -0.42, -0.82);
    g.scale.setScalar(0.8);
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4a2a', roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: '#8a8d90', roughness: 0.5, metalness: 0.35 });
    this.axe = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), wood);
    shaft.position.y = 0.1;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 3), iron);
    head.rotation.x = Math.PI / 2;
    head.position.set(-0.07, 0.34, 0);
    this.axe.add(shaft, head);
    this.bow = new THREE.Group();
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.55), wood);
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.05), iron);
    limb.position.z = -0.22;
    this.bow.add(stock, limb);
    this.block = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), wood);
    g.add(this.axe, this.bow, this.block);
    return g;
  }

  buildStatic() {
    const SIZE = GRID * CELL;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(SIZE / 2, 0, SIZE / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // campo em volta, até o horizonte
    const out = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: '#5b6c34', roughness: 1 }));
    out.rotation.x = -Math.PI / 2;
    out.position.set(SIZE / 2, -0.05, SIZE / 2);
    this.scene.add(out);
    // cerquinha no limite do mapa, para ninguém achar que dá para ir além
    const fence = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#4f3a22', roughness: 1 });
    for (let i = 0; i <= GRID; i++) {
      for (const [x, z] of [[i * CELL, 0], [i * CELL, SIZE], [0, i * CELL], [SIZE, i * CELL]]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.3, 0.16), mat);
        p.position.set(x, 0.65, z);
        fence.add(p);
      }
    }
    for (const [x, z, w, d] of [[SIZE / 2, 0, SIZE, 0.08], [SIZE / 2, SIZE, SIZE, 0.08], [0, SIZE / 2, 0.08, SIZE], [SIZE, SIZE / 2, 0.08, SIZE]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), mat);
      b.position.set(x, 1.1, z);
      fence.add(b);
    }
    this.scene.add(fence);
    // montanhas ao longe
    const R = seeded(31);
    const mt = new THREE.MeshStandardMaterial({ color: '#7d6a5a', roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, d = 170 + R() * 60, s = 30 + R() * 60;
      const m = new THREE.Mesh(new THREE.ConeGeometry(s, s * (0.6 + R() * 0.5), 5), mt);
      m.position.set(SIZE / 2 + Math.cos(a) * d, s * 0.25, SIZE / 2 + Math.sin(a) * d);
      m.rotation.y = R() * 3;
      this.scene.add(m);
    }
    // fogueira: pedras em volta, troncos, chama e a bandeira do acampamento
    const cx = worldOf(CORE[0]), cz = worldOf(CORE[1]);
    const camp = new THREE.Group();
    camp.position.set(cx, 0, cz);
    const rock = new THREE.MeshStandardMaterial({ color: '#6f6b63', roughness: 1, flatShading: true });
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), rock); s.position.set(Math.cos(a) * 2.75, 0.26, Math.sin(a) * 2.75); camp.add(s); }
    const logM = new THREE.MeshStandardMaterial({ color: '#3a2615', roughness: 1 });
    for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.8, 7), logM); l.rotation.z = Math.PI / 2 - 0.5; l.rotation.y = i / 5 * Math.PI * 2; l.position.y = 0.5; camp.add(l); }
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 7), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.92 }));
    this.flame.position.y = 1.4;
    camp.add(this.flame);
    this.flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.3, 6), new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.95 }));
    this.flame2.position.y = 1.05;
    camp.add(this.flame2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.5, 6), logM);
    mast.position.set(2.1, 3.25, -2.1);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1), new THREE.MeshStandardMaterial({ color: '#a8321e', side: THREE.DoubleSide, roughness: 1 }));
    flag.position.set(3.05, 5.9, -2.1);
    camp.add(mast, flag);
    this.flag = flag;
    this.scene.add(camp);
    // blocos, árvores e pedras em grupos, para desenhar tudo de uma vez
    this.blockMeshes = {
      1: new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 2.6, CELL), new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.95 }), 900),
      2: new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 2.6, CELL), new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95 }), 900),
      3: new THREE.InstancedMesh(new THREE.BoxGeometry(CELL, 2.2, 0.28), new THREE.MeshStandardMaterial({ map: woodTex(), color: '#c9a578', roughness: 0.9 }), 200),
      4: new THREE.InstancedMesh(new THREE.BoxGeometry(CELL * 0.85, 4.6, CELL * 0.85), new THREE.MeshStandardMaterial({ map: stoneTex(), color: '#c4b8a2', roughness: 0.9 }), 200),
    };
    for (const m of Object.values(this.blockMeshes)) { m.count = 0; m.castShadow = m.receiveShadow = !!this.tier.shadows; m.frustumCulled = false; this.scene.add(m); }
    this.towerTop = new THREE.InstancedMesh(new THREE.ConeGeometry(CELL * 0.72, 1.3, 4), new THREE.MeshStandardMaterial({ color: '#70301c', roughness: 1, flatShading: true }), 200);
    this.towerTop.count = 0;
    this.towerTop.frustumCulled = false;
    this.scene.add(this.towerTop);
    this.trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.42, 2.6, 7), new THREE.MeshStandardMaterial({ color: '#4d3620', roughness: 1 }), 80);
    this.crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.5, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), 80);
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: '#85837b', roughness: 1, flatShading: true }), 80);
    for (const m of [this.trunks, this.crowns, this.rocks]) { m.count = 0; m.frustumCulled = false; m.castShadow = !!this.tier.shadows; this.scene.add(m); }
  }

  syncBlocks(bl) {
    if (bl === this.lastBl) return;
    this.lastBl = bl;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    const n = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let tops = 0;
    for (const [k, t] of bl || []) {
      const x = k % GRID, z = (k - x) / GRID, mesh = this.blockMeshes[t];
      if (!mesh) continue;
      const h = t === 3 ? 2.2 : t === 4 ? 4.6 : 2.6;
      // portão acompanha a parede que estiver do lado
      const side = (bl.some(([o]) => o === keyOf(x, z - 1)) || bl.some(([o]) => o === keyOf(x, z + 1))) && !(bl.some(([o]) => o === keyOf(x - 1, z)) || bl.some(([o]) => o === keyOf(x + 1, z)));
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t === 3 && side ? Math.PI / 2 : 0);
      p.set(worldOf(x), h / 2, worldOf(z));
      M.compose(p, q, s);
      mesh.setMatrixAt(n[t]++, M);
      if (t === 4) { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4); p.set(worldOf(x), 5.25, worldOf(z)); M.compose(p, q, s); this.towerTop.setMatrixAt(tops++, M); }
    }
    for (const t of [1, 2, 3, 4]) { const m = this.blockMeshes[t]; m.count = n[t]; m.instanceMatrix.needsUpdate = true; }
    this.towerTop.count = tops;
    this.towerTop.instanceMatrix.needsUpdate = true;
  }

  syncNodes(seed, nl) {
    if (seed === this.seed && nl === this.lastNl) return;
    this.seed = seed;
    this.lastNl = nl;
    const nodes = nodesOf(seed);
    const left = nl ? new Set(nl) : null;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    let t = 0, r = 0;
    for (const n of nodes) {
      if (left && !left.has(keyOf(n.x, n.z))) continue;
      const wx = worldOf(n.x), wz = worldOf(n.z), v = n.v;
      if (n.kind === 'tree') {
        q.identity();
        s.set(1, 0.9 + v * 0.5, 1);
        p.set(wx, 1.3 * s.y, wz);
        M.compose(p, q, s);
        this.trunks.setMatrixAt(t, M);
        s.setScalar(1 + v * 0.55);
        p.set(wx, 2.6 + v * 1.5, wz);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), v * 6);
        M.compose(p, q, s);
        this.crowns.setMatrixAt(t, M);
        this.crowns.setColorAt(t, col.setHSL(0.13 + v * 0.14, 0.42, 0.28 + v * 0.1));
        t++;
      } else {
        s.set(1 + v * 0.3, 0.75 + v * 0.45, 1 + v * 0.2);
        p.set(wx, 0.48 * s.y, wz);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), v * 6);
        M.compose(p, q, s);
        this.rocks.setMatrixAt(r++, M);
      }
    }
    this.trunks.count = t; this.crowns.count = t; this.rocks.count = r;
    this.trunks.instanceMatrix.needsUpdate = true; this.crowns.instanceMatrix.needsUpdate = true; this.rocks.instanceMatrix.needsUpdate = true;
    if (this.crowns.instanceColor) this.crowns.instanceColor.needsUpdate = true;
  }

  // monstros de corpo baixo e chifres, com o tamanho variando pelo tipo: desenho próprio do jogo
  makeMonster(t) {
    const g = new THREE.Group();
    const c = t === 0 ? '#5c7040' : t === 1 ? '#7d4a3c' : '#4a3468';
    const mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true, emissive: c, emissiveIntensity: 0.28 });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat);
    body.scale.set(1, 0.8, 1.25);
    body.position.y = 0.75;
    g.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat);
    head.position.set(0, 1.05, 0.62);
    g.add(head);
    const eye = new THREE.MeshBasicMaterial({ color: '#ffb02e' });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), eye);
      e.position.set(s * 0.12, 1.1, 0.84);
      g.add(e);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 5), mat);
      horn.position.set(s * 0.16, 1.32, 0.56);
      horn.rotation.x = -0.4;
      g.add(horn);
    }
    g.userData.legs = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 0.15), mat);
      l.position.set(sx * 0.32, 0.3, sz * 0.38);
      g.add(l);
      g.userData.legs.push({ l, ph: (sx * sz > 0 ? 0 : Math.PI) });
    }
    const size = t === 0 ? 1 : t === 1 ? 1.45 : 2.1;
    g.scale.setScalar(size);
    g.traverse(o => { if (o.isMesh) o.castShadow = !!this.tier.shadows; });
    g.userData.mat = mat;
    g.userData.base = new THREE.Color(c);
    this.scene.add(g);
    return g;
  }

  avatar(i, look, name) {
    let a = this.crowd.get(i);
    if (!a) {
      const av = createAvatar(look || { skin: '#e0ac69', hair: '#3b2a1e', hairStyle: 0, shirt: '#5b6ee1', pants: '#2d3142', shoes: '#f1f1f1' });
      if (name) { const tag = nameSprite(name, {}); tag.position.y = 2.15; av.root.add(tag); }
      this.scene.add(av.root);
      a = { av, x: 0, z: 0, seen: false };
      this.crowd.set(i, a);
    } else if (look) setLook(a.av, look);
    return a;
  }

  // céu e luz: 0 é o meio do dia, 1 é o fundo da noite
  light(k) {
    const dusk = Math.sin(Math.min(1, k) * Math.PI) ** 3;
    const bg = this.scene.background;
    lerpC(SKY.noon, SKY.night, k, bg);
    bg.lerp(SKY.day, dusk * 0.75);
    this.scene.fog.color.copy(bg);
    this.hemi.intensity = 1.9 - k * 1.45;
    this.sun.intensity = 2.5 - k * 2.2;
    this.sun.color.set(k > 0.5 ? '#7f95d8' : '#ffd29c');
    this.fire.intensity = 10 + k * 34 + Math.sin(this.t * 13) * 2.6;
  }

  apply(s, dt) {
    if (!s.sd) return;
    this.t += dt;
    this.flame.scale.set(1 + Math.sin(this.t * 11) * 0.09, 1 + Math.sin(this.t * 8) * 0.14, 1 + Math.cos(this.t * 10) * 0.09);
    this.flame2.scale.y = 1 + Math.sin(this.t * 15) * 0.2;
    this.flag.rotation.y = Math.sin(this.t * 2.6) * 0.3;
    this.syncNodes(s.sd, s.nl);
    if (s.bl) this.syncBlocks(s.bl);
    if (s.menu) {
      // entardecer no acampamento
      this.light(0.28);
      this.scene.background.set('#d08d57');
      this.scene.fog.color.set('#d08d57');
      this.ghost.visible = false;
      this.hand.visible = false;
      const a = s.t * 0.05;
      const cx = worldOf(CORE[0]), cz = worldOf(CORE[1]);
      this.camera.position.set(cx + Math.sin(a) * 9, 3.2, cz + Math.cos(a) * 9);
      this.camera.lookAt(cx, 5, cz);
      return;
    }
    // dia e noite: a virada acontece nos últimos 20 segundos do dia
    const target = s.ph === 1 ? 1 : Math.max(0, 1 - s.pt / 20);
    this.k += (target - this.k) * Math.min(1, dt * 1.5);
    this.light(this.k * 0.95);
    // câmera do jogador
    const eye = s.dead > 0 ? 0.5 : 1.62 + Math.sin(s.bob || 0) * 0.025;
    this.camera.position.set(s.x, eye, s.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(s.pitch || 0, s.yaw || 0, s.dead > 0 ? 0.6 : 0);
    // ferramenta na mão
    const T = TOOLS[s.tool || 0];
    this.hand.visible = s.dead <= 0;
    this.axe.visible = T.key === 'axe';
    this.bow.visible = T.key === 'bow';
    this.block.visible = !!T.block;
    if (T.block) this.block.material.color.set(T.block === 2 || T.block === 4 ? '#8d8b84' : '#7a5531');
    const sw = s.sw || 0;
    this.hand.rotation.x = -sw * 3.1;
    this.hand.position.z = -0.82 - sw * 0.5;
    // peça que será colocada
    const G = s.gh;
    this.ghost.visible = !!G;
    if (G) {
      this.ghost.position.set(worldOf(G.cx), 1.3, worldOf(G.cz));
      this.ghost.material.color.set(G.ok ? '#7dff9a' : '#ff6060');
    }
    // monstros
    const seen = new Set();
    for (const e of s.mo || []) {
      const [id, x, z, yaw, t, , hurt] = e;
      seen.add(id);
      let o = this.mons.get(id);
      if (!o) { o = { g: this.makeMonster(t), x, z, ph: Math.random() * 6 }; this.mons.set(id, o); }
      const k = 1 - Math.exp(-dt * 10);
      const mv = Math.hypot(x - o.x, z - o.z);
      o.x += (x - o.x) * k;
      o.z += (z - o.z) * k;
      o.ph += mv * 6 + dt;
      o.g.position.set(o.x, 0, o.z);
      o.g.rotation.y = yaw;
      for (const L of o.g.userData.legs) L.l.rotation.x = Math.sin(o.ph * 3 + L.ph) * 0.7;
      o.g.userData.mat.color.copy(hurt ? new THREE.Color('#ff5a4a') : o.g.userData.base);
    }
    for (const [id, o] of this.mons) if (!seen.has(id)) { o.g.traverse(c => { if (c.geometry) c.geometry.dispose(); }); o.g.removeFromParent(); this.mons.delete(id); }
    // os outros jogadores
    for (const p of s.ps || []) {
      if (p[0] === s.me) continue;
      const a = this.avatar(p[0], s.lk && s.lk[p[0]], s.nm && s.nm[p[0]]);
      if (!a.seen) { a.x = p[1]; a.z = p[2]; a.seen = true; }
      const k = 1 - Math.exp(-dt * 12);
      const mv = Math.hypot(p[1] - a.x, p[2] - a.z) / Math.max(dt, 0.001);
      a.x += (p[1] - a.x) * k;
      a.z += (p[2] - a.z) * k;
      a.av.root.position.set(a.x, 0, a.z);
      a.av.root.rotation.y = p[3] + Math.PI;
      a.av.root.visible = !p[6];
      animateAvatar(a.av, mv > 5 ? 2 : mv > 0.4 ? 1 : 0, this.t);
    }
    // flechas
    for (const f of s.fx || []) {
      if (f.id <= this.fxSeen) continue;
      this.fxSeen = f.id;
      if (f.k !== 'bolt') continue;
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(f.a[0], f.y, f.a[1]), new THREE.Vector3(f.b[0], 1, f.b[1])]);
      const line = new THREE.Line(geo, this.boltMat);
      this.scene.add(line);
      this.fxItems.push({ line, t: 0.14 });
    }
    this.fxItems = this.fxItems.filter(i => { i.t -= dt; if (i.t <= 0) { i.line.geometry.dispose(); i.line.removeFromParent(); return false; } return true; });
  }
}
