// Pista Quente: a pista, a cidade em volta, os carros e os efeitos. Desenha só a partir do estado, para quem joga e para quem assiste.
import * as THREE from 'three';
import { createCar } from '../engine/vehicles.js';
import { trackOf, RACE_CARS } from '/shared/pista.js';

const THEMES = {
  neon: { sky: '#0a0b22', fog: '#141133', fogD: 0.0038, ground: '#1b1b2a', hemi: ['#8c90ee', '#2a2240', 2.5], sun: ['#a6a8ff', 1], strip: '#ff2f92', strip2: '#3df2ff', road: '#3d3e4e', line: '#f2f2f2', kind: 'city' },
  porto: { sky: '#e8905a', fog: '#d98a62', fogD: 0.003, ground: '#4b4640', hemi: ['#ffd9b0', '#4a3b30', 1.9], sun: ['#ffb070', 2.4], strip: '#ffb02e', strip2: '#ff6a2b', road: '#3a3936', line: '#f0e9d8', kind: 'port' },
  serra: { sky: '#9fcdf0', fog: '#c2dcea', fogD: 0.0028, ground: '#4d7a3c', hemi: ['#dff1ff', '#47663a', 2.2], sun: ['#fff1d0', 2.6], strip: '#ffffff', strip2: '#d62828', road: '#3c3d40', line: '#f6f6f0', kind: 'forest' },
};

function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function roadTex(th) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = th.road; x.fillRect(0, 0, w, h);
    const r = seeded(5);
    for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.09)'; x.fillRect(r() * w, r() * h, 2, 2); }
    x.fillStyle = th.line;
    x.fillRect(w * 0.015, 0, w * 0.018, h);
    x.fillRect(w * 0.967, 0, w * 0.018, h);
    x.fillRect(w * 0.495, 0, w * 0.012, h * 0.5);
  });
}

// faixa que acompanha a pista: de -a até +b em relação ao centro
function ribbon(S, a, b, y, vScale, closed = true) {
  const n = S.length, pos = [], uv = [], idx = [];
  S.forEach((s, i) => {
    pos.push(s.x - s.nx * a, y, s.z - s.nz * a, s.x + s.nx * b, y, s.z + s.nz * b);
    uv.push(0, i * vScale, 1, i * vScale);
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, A = i * 2, B = i * 2 + 1, C = j * 2, D = j * 2 + 1;
    idx.push(A, C, B, B, C, D);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// mureta de um lado da pista, com vão onde há atalho
function barrier(tr, side, y0, y1) {
  const { S, N, width } = tr;
  const pos = [], idx = [];
  const w = width + 0.25;
  const free = (x, z) => tr.cuts.some(c => c.pts.some((p, i) => { const q = c.pts[i + 1]; if (!q) return false; const dx = q[0] - p[0], dz = q[1] - p[1], l2 = dx * dx + dz * dz; const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / l2)); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < c.w + 1.5; }));
  let v = 0;
  for (let i = 0; i < N; i++) {
    const a = S[i], b = S[(i + 1) % N];
    const ax = a.x + a.nx * side * w, az = a.z + a.nz * side * w, bx = b.x + b.nx * side * w, bz = b.z + b.nz * side * w;
    if (free(ax, az) || free(bx, bz)) continue;
    pos.push(ax, y0, az, ax, y1, az, bx, y0, bz, bx, y1, bz);
    idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 1, v, v + 2, v + 3, v + 1);
    v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const dist2Track = (tr, x, z) => { let best = 1e9; for (let i = 0; i < tr.N; i += 2) { const s = tr.S[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) best = d; } return Math.sqrt(best); };
const dist2Cut = (c, x, z) => {
  let best = 1e9;
  for (let i = 0; i + 1 < c.pts.length; i++) {
    const [ax, az] = c.pts[i], [bx, bz] = c.pts[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
// nada do cenário pode encostar na pista nem no atalho: r é o raio do que vai ali
const roomFor = (tr, x, z, r) => dist2Track(tr, x, z) > tr.width + 3 + r && tr.cuts.every(c => dist2Cut(c, x, z) > c.w + 2 + r);

export class PistaView {
  constructor(canvas, tier, _l, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
    this.renderer.shadowMap.enabled = !!tier.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(66, 16 / 9, 0.3, Math.max(tier.far || 170, 260) * 2);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#222222', 1.4);
    this.sun = new THREE.DirectionalLight('#ffffff', 1);
    this.sun.position.set(60, 90, 30);
    if (tier.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(tier.shadow || 1024, tier.shadow || 1024);
      Object.assign(this.sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 220 });
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // farol do jogador, e a luz que mostra o carro no menu
    this.beam = new THREE.SpotLight('#fff3d8', 0, 60, 0.55, 0.6, 1.4);
    this.beam.target = new THREE.Object3D();
    this.scene.add(this.beam, this.beam.target);
    this.show = new THREE.PointLight('#ffffff', 0, 22, 1.5);
    this.scene.add(this.show);
    this.world = null;
    this.trackId = null;
    this.cars = new Map();
    this.t = 0;
    this.camPos = new THREE.Vector3();
    this.camInit = false;
    this.fov = 66;
    // fumaça da derrapagem e chama do turbo
    this.parts = Array.from({ length: 80 }, () => ({ l: 0 }));
    this.partGeo = new THREE.BufferGeometry();
    this.partPos = new Float32Array(240);
    this.partCol = new Float32Array(240);
    this.partGeo.setAttribute('position', new THREE.BufferAttribute(this.partPos, 3));
    this.partGeo.setAttribute('color', new THREE.BufferAttribute(this.partCol, 3));
    this.partMesh = new THREE.Points(this.partGeo, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
    this.partMesh.frustumCulled = false;
    this.scene.add(this.partMesh);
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
    this.clearWorld();
    for (const o of this.cars.values()) o.obj.removeFromParent();
    this.cars.clear();
    this.partGeo.dispose();
    this.partMesh.material.dispose();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* contexto já perdido */ }
  }

  clearWorld() {
    if (!this.world) return;
    this.world.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !o.userData.shared) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    this.world.removeFromParent();
    this.world = null;
  }

  build(id) {
    this.clearWorld();
    this.trackId = id;
    const tr = trackOf(id);
    this.tr = tr;
    const th = THEMES[tr.theme];
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    this.scene.background = new THREE.Color(th.sky);
    this.scene.fog = new THREE.FogExp2(th.fog, th.fogD);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.set(th.sun[0]); this.sun.intensity = th.sun[1];

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ color: th.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    root.add(ground);

    const road = new THREE.Mesh(ribbon(tr.S, tr.width, tr.width, 0.02, 0.5), new THREE.MeshStandardMaterial({ map: roadTex(th), roughness: 0.82 }));
    road.receiveShadow = true;
    root.add(road);

    // atalhos: terra batida
    for (const c of tr.cuts) {
      const pts = [];
      for (let i = 0; i + 1 < c.pts.length; i++) {
        const [ax, az] = c.pts[i], [bx, bz] = c.pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(l / 4));
        for (let j = 0; j <= n; j++) { const t = j / n; pts.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, nx: (bz - az) / l, nz: -(bx - ax) / l }); }
      }
      const cut = new THREE.Mesh(ribbon(pts, c.w, c.w, 0.03, 0.5, false), new THREE.MeshStandardMaterial({ color: tr.theme === 'neon' ? '#5a4a38' : '#7a6246', roughness: 1 }));
      root.add(cut);
    }

    // muretas com a faixa que brilha
    const wallM = new THREE.MeshStandardMaterial({ color: tr.theme === 'serra' ? '#d7d7d2' : '#2a2c36', roughness: 0.7, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      root.add(new THREE.Mesh(barrier(tr, s, 0, 0.75), wallM));
      root.add(new THREE.Mesh(barrier(tr, s, 0.75, 0.95), new THREE.MeshBasicMaterial({ color: s > 0 ? th.strip : th.strip2, side: THREE.DoubleSide })));
    }

    // portal da largada, com faixa quadriculada
    const S0 = tr.S[0];
    const check = canvasTex(64, 64, (x, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#eee'; x.fillRect(i * 8, j * 8, 8, 8); } void w; void h; });
    const line = new THREE.Mesh(new THREE.BoxGeometry(tr.width * 2, 0.02, 2.2), new THREE.MeshStandardMaterial({ map: check, roughness: 0.8 }));
    line.position.set(S0.x, 0.035, S0.z);
    line.rotation.y = S0.yaw;
    root.add(line);
    const gate = new THREE.Group();
    gate.position.set(S0.x, 0, S0.z);
    gate.rotation.y = S0.yaw;
    const metal = new THREE.MeshStandardMaterial({ color: '#30323c', roughness: 0.6 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.4, 0.7), metal); p.position.set(s * (tr.width + 0.9), 3.7, 0); gate.add(p); }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(tr.width * 2 + 2.4, 1.5, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 96, (x, w, h) => { x.fillStyle = '#12081f'; x.fillRect(0, 0, w, h); x.font = 'italic 900 70px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = th.strip; x.fillText('PISTA QUENTE', w / 2, h / 2 + 4); }) }));
    banner.position.y = 7;
    gate.add(banner);
    root.add(gate);

    this.decor(root, tr, th);
    this.camInit = false;
  }

  decor(root, tr, th) {
    const r = seeded(tr.id.length * 971 + 13);
    const dense = this.tier.props === false ? 0.45 : 1;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const spots = [];
    for (let i = 0; i < 700 * dense && spots.length < 300 * dense; i++) {
      const x = (r() - 0.5) * 620, z = (r() - 0.5) * 560;
      if (dist2Track(tr, x, z) > tr.width + 7 && dist2Track(tr, x, z) < 120) spots.push([x, z]);
    }
    if (th.kind === 'city' || th.kind === 'port') {
      const win = canvasTex(128, 256, (x, w, h) => {
        x.fillStyle = th.kind === 'city' ? '#0b0d1a' : '#3a3530'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) {
          const v = r();
          x.fillStyle = th.kind === 'city' ? (v < 0.42 ? ['#ffd98a', '#7fdcff', '#ff9ad6'][j % 3] : '#141828') : (v < 0.12 ? '#ffd28a' : '#4a443c');
          x.fillRect(i * 16 + 3, j * 16 + 3, 10, 10);
        }
      });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      if (th.kind === 'city') {
        const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: win, emissiveMap: win, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.7 }), spots.length);
        let n = 0;
        spots.forEach(([x, z]) => {
          const w = 12 + r() * 16, d = 12 + r() * 16, h = 14 + r() * 42;
          if (!roomFor(tr, x, z, Math.hypot(w, d) / 2)) return;
          p.set(x, h / 2, z); s.set(w, h, d); q.identity();
          m.compose(p, q, s);
          mesh.setMatrixAt(n++, m);
        });
        mesh.count = n;
        root.add(mesh);
        this.neonSigns(root, tr, th, r);
      } else {
        // contêineres empilhados
        const palette = ['#b4422c', '#2a6f97', '#d08c2f', '#3f7d4e', '#7a3f8f', '#8a8a8a'];
        const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 }), spots.length * 2);
        let n = 0;
        spots.forEach(([x, z]) => {
          if (!roomFor(tr, x, z, 6.2)) return;
          const a = Math.round(r()) * Math.PI / 2, levels = 1 + Math.floor(r() * 2);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
          for (let k = 0; k < levels; k++) {
            p.set(x, 1.3 + k * 2.6, z); s.set(2.5, 2.6, 12);
            m.compose(p, q, s);
            mesh.setMatrixAt(n, m);
            mesh.setColorAt(n, col.set(palette[Math.floor(r() * palette.length)]));
            n++;
          }
        });
        mesh.count = n;
        mesh.castShadow = !!this.tier.shadows;
        root.add(mesh);
      }
    } else {
      // mata: troncos e copas
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 1, 7), new THREE.MeshStandardMaterial({ color: '#5d4630', roughness: 1 }), spots.length);
      const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), spots.length);
      let n = 0;
      spots.forEach(([x, z]) => {
        if (!roomFor(tr, x, z, 3)) return;
        const i = n++;
        const h = 5 + r() * 7, w = 2.4 + r() * 2.6;
        q.identity();
        p.set(x, h * 0.25, z); s.set(1, h * 0.5, 1); m.compose(p, q, s); trunk.setMatrixAt(i, m);
        p.set(x, h * 0.72, z); s.set(w, h * 0.8, w); m.compose(p, q, s); crown.setMatrixAt(i, m);
        crown.setColorAt(i, col.setHSL(0.27 + r() * 0.08, 0.42, 0.24 + r() * 0.12));
      });
      trunk.count = crown.count = n;
      crown.castShadow = !!this.tier.shadows;
      root.add(trunk, crown);
    }
    // postes ao longo da pista
    const st = Math.round(9 / (dense || 1));
    const nPosts = Math.floor(tr.N / st);
    const pole = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 7.2, 0.18), new THREE.MeshStandardMaterial({ color: '#22242c' }), nPosts);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.14, 0.4), new THREE.MeshBasicMaterial({ color: th.kind === 'city' ? '#bfe9ff' : '#ffe6b8' }), nPosts);
    for (let i = 0; i < nPosts; i++) {
      const a = tr.S[i * st], sd = i % 2 ? 1 : -1;
      const x = a.x + a.nx * sd * (tr.width + 1.2), z = a.z + a.nz * sd * (tr.width + 1.2);
      q.identity(); s.set(1, 1, 1);
      p.set(x, 3.6, z); m.compose(p, q, s); pole.setMatrixAt(i, m);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.yaw + Math.PI / 2);
      p.set(a.x + a.nx * sd * (tr.width + 0.5), 7.2, a.z + a.nz * sd * (tr.width + 0.5)); m.compose(p, q, s); head.setMatrixAt(i, m);
    }
    root.add(pole, head);
  }

  neonSigns(root, tr, th, r) {
    const names = ['HOTEL', 'BAR 24H', 'LANCHES', 'CINE', 'TATTOO', 'KARAOKÊ', 'FLIPER', 'SALÃO'];
    for (let i = 0; i < 14; i++) {
      const a = tr.S[Math.floor(r() * tr.N)], sd = r() < 0.5 ? 1 : -1, col = r() < 0.5 ? th.strip : th.strip2;
      const text = names[i % names.length];
      const tx = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#080812'; x.fillRect(0, 0, w, h); x.strokeStyle = col; x.lineWidth = 4; x.strokeRect(4, 4, w - 8, h - 8); x.font = '900 38px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(text, w / 2, h / 2 + 2); });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 1.5, 0.25), new THREE.MeshBasicMaterial({ map: tx }));
      sign.position.set(a.x + a.nx * sd * (tr.width + 3), 4.8, a.z + a.nz * sd * (tr.width + 3));
      sign.rotation.y = a.yaw + Math.PI / 2 * sd;
      root.add(sign);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.2, 0.18), new THREE.MeshStandardMaterial({ color: '#22242c' }));
      post.position.set(sign.position.x, 2.1, sign.position.z);
      root.add(post);
    }
  }

  carFor(i, def, color) {
    const key = `${def}|${color}`;
    let o = this.cars.get(i);
    if (o && o.key !== key) { o.obj.removeFromParent(); o = null; }
    if (!o) {
      const obj = createCar((RACE_CARS[def] || RACE_CARS.hatch).type, color, { driver: true });
      this.scene.add(obj);
      o = { obj, key };
      this.cars.set(i, o);
    }
    return o;
  }

  puff(x, y, z, r, g, b, life, vy = 0.4, spread = 1) {
    const p = this.parts.find(a => a.l <= 0);
    if (!p) return;
    p.l = life; p.x = x + (Math.random() - 0.5) * spread; p.y = y; p.z = z + (Math.random() - 0.5) * spread; p.r = r; p.g = g; p.b = b; p.vy = vy;
  }

  stepParts(dt) {
    this.parts.forEach((p, i) => {
      if (p.l > 0) { p.l -= dt; p.y += p.vy * dt; }
      const on = p.l > 0;
      this.partPos[i * 3] = on ? p.x : 0; this.partPos[i * 3 + 1] = on ? p.y : -50; this.partPos[i * 3 + 2] = on ? p.z : 0;
      this.partCol[i * 3] = p.r || 0; this.partCol[i * 3 + 1] = p.g || 0; this.partCol[i * 3 + 2] = p.b || 0;
    });
    this.partGeo.attributes.position.needsUpdate = true;
    this.partGeo.attributes.color.needsUpdate = true;
  }

  spin(o, sp, dt) { for (const w of o.obj.userData.wheels || []) w.children.forEach(c => { c.rotation.x += sp * dt / 0.33; }); }

  apply(s, dt) {
    if (!s.tk) return;
    this.t += dt;
    if (s.tk !== this.trackId) this.build(s.tk);
    const tr = this.tr;
    if (s.menu) {
      // vitrine do carro escolhido, na linha de largada
      for (const [i, o] of this.cars) if (i !== 'menu') { o.obj.removeFromParent(); this.cars.delete(i); }
      const o = this.carFor('menu', s.car, s.col);
      const a = tr.S[6];
      o.obj.position.set(a.x, 0.03, a.z);
      o.obj.rotation.y = a.yaw;
      // o carro fica à direita da tela, no vão entre o painel e os botões
      const ang = this.t * 0.22, R = 7.6, cx = a.x + Math.sin(ang) * R, cz = a.z + Math.cos(ang) * R;
      this.camera.position.set(cx, 2.1 + Math.sin(ang * 0.7) * 0.4, cz);
      this.camera.lookAt(a.x + (a.z - cz) / R * 2.2, 0.05, a.z - (a.x - cx) / R * 2.2);
      this.sun.target.position.set(a.x, 0, a.z);
      this.sun.position.set(a.x + 50, 90, a.z + 30);
      this.show.intensity = 70;
      this.show.position.set(cx * 0.6 + a.x * 0.4, 3.6, cz * 0.6 + a.z * 0.4);
      this.beam.intensity = 0;
      this.camInit = false;
      this.stepParts(dt);
      return;
    }
    const menuCar = this.cars.get('menu');
    if (menuCar) { menuCar.obj.removeFromParent(); this.cars.delete('menu'); }
    const K = this.smooth ? 1 - Math.exp(-dt * 10) : 1;
    (s.c || []).forEach((c, i) => {
      const inf = (s.info || [])[i];
      if (!inf) return;
      const o = this.carFor(i, inf[1], inf[2]);
      const mine = i === s.me;
      const gone = c[4] & 8;
      o.obj.visible = !gone;
      const x = mine ? s.x : c[0], z = mine ? s.z : c[1], yaw = mine ? s.yaw : c[2], sp = mine ? s.spd : c[3];
      if (this.smooth && o.seen) {
        o.obj.position.x += (x - o.obj.position.x) * K;
        o.obj.position.z += (z - o.obj.position.z) * K;
        o.obj.rotation.y = yaw;
      } else { o.obj.position.set(x, 0.03, z); o.obj.rotation.y = yaw; }
      o.seen = true;
      o.obj.position.y = 0.03;
      this.spin(o, sp, dt);
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      if ((mine ? s.dr : c[4] & 1) && Math.random() < 0.7) this.puff(x - fx * 1.6, 0.25, z - fz * 1.6, 0.75, 0.75, 0.8, 0.7, 0.8, 1.4);
      if (mine ? s.bo : c[4] & 2) for (let k = 0; k < 2; k++) this.puff(x - fx * 2.2, 0.5, z - fz * 2.2, 1, 0.45 + Math.random() * 0.4, 0.1, 0.22, 0.2, 0.3);
    });
    this.stepParts(dt);
    // câmera de perseguição: abre com a velocidade e treme no turbo
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const mode = s.cam || 0;
    const back = mode === 1 ? 10 : mode === 2 ? -0.4 : 5.6, up = mode === 1 ? 4.4 : mode === 2 ? 1.05 : 2.25;
    const wantX = s.x - fx * back, wantZ = s.z - fz * back;
    if (!this.camInit) { this.camPos.set(wantX, up, wantZ); this.camInit = true; }
    const ck = mode === 2 ? 1 : 1 - Math.exp(-dt * 9);
    this.camPos.x += (wantX - this.camPos.x) * ck;
    this.camPos.z += (wantZ - this.camPos.z) * ck;
    this.camPos.y += (up - this.camPos.y) * ck;
    this.camera.position.copy(this.camPos);
    if (s.bo) { this.camera.position.x += (Math.random() - 0.5) * 0.06; this.camera.position.y += (Math.random() - 0.5) * 0.05; }
    this.camera.lookAt(s.x + fx * 7, 1.1, s.z + fz * 7);
    const dark = tr.theme === 'neon';
    this.show.intensity = dark ? 16 : 0;
    this.show.position.set(s.x - fx * 2, 2.6, s.z - fz * 2);
    this.beam.intensity = dark ? 90 : 0;
    this.beam.position.set(s.x + fx * 1.6, 0.9, s.z + fz * 1.6);
    this.beam.target.position.set(s.x + fx * 26, 0, s.z + fz * 26);
    const wantFov = 62 + Math.min(22, s.spd * 0.34) + (s.bo ? 7 : 0);
    this.fov += (wantFov - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.sun.target.position.set(s.x, 0, s.z);
    this.sun.position.set(s.x + 50, 90, s.z + 30);
    // o carro do jogador some na câmera de capô
    const mineCar = this.cars.get(s.me);
    if (mineCar) mineCar.obj.visible = mode !== 2;
    void tr;
  }
}
