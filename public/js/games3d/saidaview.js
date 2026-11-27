// Última Saída: o hospital no escuro, a lanterna, a criatura e os outros jogadores.
import * as THREE from 'three';
import { createAvatar, setLook, animateAvatar, nameSprite } from '../engine/avatar.js';
import { hospital, cellAt, CELL, WALL_H } from '/shared/saida.js';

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
const wallTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(11);
  x.fillStyle = '#8f9389'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#5f7566'; x.fillRect(0, h * 0.62, w, h * 0.38);
  x.fillStyle = '#2d3a33'; x.fillRect(0, h * 0.6, w, 5);
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '20,16,10' : '230,226,210'},${r() * 0.13})`; x.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 14; i++) { const px = r() * w, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(30,20,10,.3)'); g.addColorStop(1, 'rgba(30,20,10,0)'); x.fillStyle = g; x.fillRect(px, 0, 3 + r() * 10, h * (0.2 + r() * 0.7)); }
});
const floorTex = repeat => tex(256, 256, (x, w, h) => {
  const r = seeded(23);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#52554f' : '#6a6d66'; x.fillRect(i * 64, j * 64, 64, 64); }
  for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.2})`; x.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 5); }
  x.strokeStyle = 'rgba(20,20,18,.75)'; x.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); }
}, repeat);

function mergedBox(parts) {
  // várias caixas num só desenho: [largura, altura, fundo, x, y, z]
  const geos = parts.map(([w, h, d, x, y, z]) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; });
  const pos = [], nor = [], uv = [];
  for (const g of geos) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); uv.push(...n.attributes.uv.array); g.dispose(); n.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

export class SaidaView {
  constructor(canvas, tier, _l, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
    this.renderer.shadowMap.enabled = !!tier.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.5;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020203');
    this.scene.fog = new THREE.FogExp2('#040506', 0.052);
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 90);
    this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight('#5d6a74', '#14140f', 1);
    this.scene.add(this.hemi);
    // lanterna do jogador
    this.flash = new THREE.SpotLight('#fff1d6', 110, 30, 0.68, 0.6, 1.6);
    this.flash.position.set(0.18, -0.2, 0);
    this.flash.target.position.set(0, -0.2, -5);
    this.camera.add(this.flash, this.flash.target);
    if (tier.shadows) {
      this.flash.castShadow = true;
      this.flash.shadow.mapSize.set(tier.shadow || 1024, tier.shadow || 1024);
      this.flash.shadow.camera.near = 0.3;
      this.flash.shadow.camera.far = 26;
    }
    // luzes do teto mais próximas (as outras ficam só no painel)
    this.ceil = Array.from({ length: tier.props === false ? 2 : 4 }, () => { const l = new THREE.PointLight('#c9e6d2', 0, 11, 1.8); this.scene.add(l); return l; });
    // lanternas dos outros
    this.others = Array.from({ length: 3 }, () => {
      const l = new THREE.SpotLight('#ffeac4', 0, 20, 0.5, 0.6, 1.8);
      l.target = new THREE.Object3D();
      l.visible = false;
      this.scene.add(l, l.target);
      return l;
    });
    this.crowd = new Map();
    this.world = null;
    this.seed = null;
    this.t = 0;
    this.creature = this.makeCreature();
    this.creature.visible = false;
    this.scene.add(this.creature);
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
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* contexto já perdido */ }
  }

  makeCreature() {
    // corpo alto e magro, com olhos que aparecem no escuro: desenho próprio do jogo
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: '#070608', roughness: 0.55 });
    const rag = new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.95, 3, 8), rag);
    body.position.set(0, 1.36, 0.05);
    body.rotation.x = 0.2;
    g.add(body);
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.2), rag);
    shoulders.position.set(0, 1.88, 0.12);
    shoulders.rotation.x = 0.2;
    g.add(shoulders);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skin);
    head.scale.set(0.8, 1.3, 0.9);
    head.position.set(0, 2.14, 0.24);
    g.add(head);
    g.userData.head = head;
    const eye = new THREE.MeshBasicMaterial({ color: '#ffe9c7' });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), eye); e.position.set(s * 0.06, 2.18, 0.38); g.add(e); }
    g.userData.limbs = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.26, 1.88, 0);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 1.25, 6), skin);
      up.position.y = -0.62;
      arm.add(up);
      g.add(arm);
      const leg = new THREE.Group();
      leg.position.set(s * 0.12, 0.85, 0);
      const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.88, 6), skin);
      lo.position.y = -0.42;
      leg.add(lo);
      g.add(leg);
      g.userData.limbs.push({ arm, leg, s });
    }
    return g;
  }

  clearWorld() {
    if (!this.world) return;
    this.world.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    this.world.removeFromParent();
    this.world = null;
  }

  build(seed) {
    this.clearWorld();
    this.seed = seed;
    const m = hospital(seed);
    this.map = m;
    const root = new THREE.Group();
    this.world = root;
    this.scene.add(root);
    const WW = m.W * CELL, HH = m.H * CELL;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(WW, HH), new THREE.MeshStandardMaterial({ map: floorTex([m.W / 2, m.H / 2]), roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(WW / 2, 0, HH / 2);
    floor.receiveShadow = true;
    root.add(floor);
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(WW, HH), new THREE.MeshStandardMaterial({ color: '#3a3c38', roughness: 1 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(WW / 2, WALL_H, HH / 2);
    root.add(ceiling);
    // paredes: só as que encostam em algum chão
    const open = (x, y) => x >= 0 && y >= 0 && x < m.W && y < m.H && m.cells[y * m.W + x] !== 0;
    const list = [];
    for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) if (m.cells[y * m.W + x] === 0 && (open(x + 1, y) || open(x - 1, y) || open(x, y + 1) || open(x, y - 1))) list.push([x, y]);
    const box = new THREE.BoxGeometry(CELL, WALL_H, CELL);
    const walls = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.92 }), list.length);
    const M = new THREE.Matrix4();
    list.forEach(([x, y], i) => { M.makeTranslation((x + 0.5) * CELL, WALL_H / 2, (y + 0.5) * CELL); walls.setMatrixAt(i, M); });
    walls.castShadow = walls.receiveShadow = !!this.tier.shadows;
    root.add(walls);
    // móveis
    const bedG = mergedBox([[1.9, 0.08, 0.95, 0, 0.62, 0], [1.75, 0.14, 0.85, 0, 0.72, 0], [0.5, 0.1, 0.72, -0.62, 0.84, 0], [0.05, 0.62, 0.05, -0.9, 0.31, -0.42], [0.05, 0.62, 0.05, 0.9, 0.31, -0.42], [0.05, 0.62, 0.05, -0.9, 0.31, 0.42], [0.05, 0.62, 0.05, 0.9, 0.31, 0.42], [0.05, 1.05, 0.95, -0.95, 0.52, 0]]);
    const deskG = mergedBox([[1.5, 0.07, 0.8, 0, 0.82, 0], [0.5, 0.78, 0.7, -0.45, 0.4, 0], [0.04, 0.78, 0.7, 0.68, 0.4, 0], [0.5, 0.26, 0.04, 0.3, 0.98, -0.1]]);
    const lockG = mergedBox([[1.45, 2.1, 1.3, 0, 1.05, 0], [0.68, 1.95, 0.02, -0.36, 1.05, 0.66], [0.68, 1.95, 0.02, 0.36, 1.05, 0.66], [0.04, 0.22, 0.03, -0.06, 1.08, 0.68], [0.04, 0.22, 0.03, 0.06, 1.08, 0.68]]);
    const beds = m.props.filter(p => p[2] === 'cama'), desks = m.props.filter(p => p[2] !== 'cama');
    const inst = (geo, mat, arr) => {
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, arr.length));
      mesh.count = arr.length;
      const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
      arr.forEach((a, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (a[0] * 7 + a[1] * 3) % 4 * Math.PI / 2); p.set((a[0] + 0.5) * CELL, 0, (a[1] + 0.5) * CELL); M.compose(p, q, s); mesh.setMatrixAt(i, M); });
      mesh.castShadow = !!this.tier.shadows;
      mesh.receiveShadow = !!this.tier.shadows;
      root.add(mesh);
    };
    inst(bedG, new THREE.MeshStandardMaterial({ color: '#8d8f86', roughness: 0.8 }), beds);
    inst(deskG, new THREE.MeshStandardMaterial({ color: '#5a4c3a', roughness: 0.85 }), desks);
    inst(lockG, new THREE.MeshStandardMaterial({ color: '#46564f', roughness: 0.6, metalness: 0.2 }), m.lockers);
    // painéis do teto
    const panelG = new THREE.BoxGeometry(1.1, 0.05, 0.4);
    this.panelMat = new THREE.MeshBasicMaterial({ color: '#7f9b89' });
    const panels = new THREE.InstancedMesh(panelG, this.panelMat, m.lights.length);
    m.lights.forEach(([x, z], i) => { M.makeTranslation(x, WALL_H - 0.03, z); panels.setMatrixAt(i, M); });
    root.add(panels);
    // porta de saída, com luz vermelha ou verde
    const [ex, ez] = m.exit;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, WALL_H, CELL), new THREE.MeshStandardMaterial({ color: '#40362b', roughness: 0.7 }));
    door.position.set(ex - CELL / 2 + 0.2, WALL_H / 2, ez);
    root.add(door);
    this.exitDoor = door;
    this.exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 1.2), new THREE.MeshBasicMaterial({ map: tex(256, 64, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#111'; x.font = '900 44px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SAÍDA', w / 2, h / 2 + 2); }) }));
    this.exitSign.position.set(ex - CELL / 2 + 0.34, WALL_H - 0.3, ez);
    root.add(this.exitSign);
    this.exitLight = new THREE.PointLight('#ff2a2a', 2, 9, 1.6);
    this.exitLight.position.set(ex + 0.5, WALL_H - 0.6, ez);
    root.add(this.exitLight);
    // fusíveis e geradores (posição vem do estado)
    this.fuseMat = new THREE.MeshStandardMaterial({ color: '#d7a23a', emissive: '#a86a10', emissiveIntensity: 0.9, roughness: 0.4 });
    this.fuses = Array.from({ length: 3 }, () => { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), this.fuseMat); f.rotation.z = Math.PI / 2; f.visible = false; root.add(f); return f; });
    this.gens = Array.from({ length: 2 }, () => {
      const g = new THREE.Group();
      const bodyG = new THREE.Mesh(new THREE.BoxGeometry(1, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: '#4a2413', roughness: 0.7, metalness: 0.3 }));
      bodyG.position.y = 0.45;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), new THREE.MeshBasicMaterial({ color: '#ff2a2a' }));
      led.position.set(0.3, 0.72, 0.37);
      g.add(bodyG, led);
      g.userData.led = led;
      g.visible = false;
      root.add(g);
      return g;
    });
    this.scene.add(this.creature);
  }

  avatar(i, look, name) {
    let a = this.crowd.get(i);
    if (!a) {
      const av = createAvatar(look || { skin: '#e0ac69', hair: '#3b2a1e', hairStyle: 0, shirt: '#5b6ee1', pants: '#2d3142', shoes: '#f1f1f1' });
      if (name) { const tag = nameSprite(name, {}); tag.position.y = 2.15; av.root.add(tag); }
      this.scene.add(av.root);
      a = { av, x: 0, z: 0, yaw: 0, seen: false };
      this.crowd.set(i, a);
    } else if (look) setLook(a.av, look);
    return a;
  }

  apply(s, dt) {
    if (!s.sd) return;
    this.t += dt;
    if (s.sd !== this.seed) this.build(s.sd);
    const m = this.map;
    if (s.menu) {
      // tela do menu: o corredor principal, a luz falhando e ele parado lá no fundo
      const a = s.t * 0.06, z = 15.5 * CELL;
      const cx = 30 * CELL + Math.sin(a) * 6;
      this.camera.rotation.order = 'YXZ';
      this.camera.position.set(cx, 1.5, z + Math.sin(a * 1.7) * 0.35);
      this.camera.rotation.set(-0.02, Math.PI / 2 + Math.sin(a * 0.6) * 0.1, 0);
      this.flash.intensity = Math.sin(this.t * 31) + Math.sin(this.t * 47) > 1.6 ? 14 : 80;
      this.placeCeil(cx, z, this.t, 1);
      const g = this.creature;
      g.visible = true;
      g.userData.seen = false;
      g.position.set(cx - 13, 0, z);
      g.rotation.set(0, Math.PI / 2, 0);
      g.userData.head.rotation.z = 0.28 + Math.sin(this.t * 0.7) * 0.06;
      for (const l of g.userData.limbs) { l.leg.rotation.x = 0; l.arm.rotation.x = -0.1; }
      return;
    }
    // câmera: em pé, agachado ou caído
    const down = s.you === 1;
    const eye = down ? 0.3 : s.hid ? 1.45 : 1.58 - (s.ck || 0) * 0.68;
    const bob = !down && !s.hid ? Math.sin(s.bob || 0) * 0.03 : 0;
    this.camera.position.set(s.x, eye + bob, s.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(s.pitch || 0, s.yaw || 0, down ? 0.7 : 0);
    this.camera.fov = 72;
    // lanterna falha quando ela está perto
    const flick = (s.fear || 0) > 0.55 ? (Math.sin(this.t * 37) + Math.sin(this.t * 53) > 0.9 ? 0.15 : 1) : 1;
    // perto da parede a lanterna abre menos, para não estourar a imagem
    let wall = 3;
    if (m) { const fx = -Math.sin(s.yaw || 0), fz = -Math.cos(s.yaw || 0); for (let d = 0.3; d < 3; d += 0.3) if (cellAt(m, s.x + fx * d, s.z + fz * d) !== 1) { wall = d; break; } }
    const near = Math.pow(Math.max(0.12, wall / 3), 1.5);
    this.flash.intensity = s.fl && !s.hid ? 110 * flick * near : 0;
    const gOn = (s.ge || []).filter(g => g[2]).length;
    this.placeCeil(s.x, s.z, this.t, gOn);
    // objetos do objetivo
    (s.it || []).forEach((it, i) => { const f = this.fuses[i]; if (!f) return; f.visible = !!it; if (it) { f.position.set(it[0], 0.78 + Math.sin(this.t * 2 + i) * 0.03, it[1]); f.rotation.y = this.t; } });
    (s.ge || []).forEach((g, i) => {
      const o = this.gens[i];
      if (!o) return;
      o.visible = true;
      o.position.set(g[0], 0, g[1]);
      o.userData.led.material.color.set(g[2] ? '#39ff77' : g[3] > 0 ? '#ffd23a' : '#ff2a2a');
      if (g[2]) o.position.x += Math.sin(this.t * 40) * 0.006;
    });
    this.exitLight.color.set(s.op ? '#35ff6e' : '#ff2a2a');
    this.exitLight.intensity = s.op ? 5 : 2 + Math.sin(this.t * 3);
    this.exitDoor.position.y = s.op ? WALL_H * 1.45 : WALL_H / 2;
    // criatura: só o movimento, sem atalhos, e o corpo balança ao andar
    const c = s.cr;
    if (c) {
      const g = this.creature;
      g.visible = true;
      if (!g.userData.seen) { g.position.set(c[0], 0, c[1]); g.userData.seen = true; }
      const k = 1 - Math.exp(-dt * 12);
      g.position.x += (c[0] - g.position.x) * k;
      g.position.z += (c[1] - g.position.z) * k;
      g.rotation.y = c[2];
      const sp = c[4] || 2;
      g.userData.ph = (g.userData.ph || 0) + dt * sp * 2.4;
      for (const l of g.userData.limbs) {
        const v = Math.sin(g.userData.ph) * l.s;
        l.leg.rotation.x = v * 0.75;
        l.arm.rotation.x = (c[3] === 2 ? -1.1 : -0.15) - v * 0.45;
      }
      g.userData.head.rotation.z = Math.sin(this.t * 1.7) * 0.22;
      g.rotation.z = Math.sin(g.userData.ph) * 0.05;
    }
    // os outros jogadores
    let lit = 0;
    (s.ps || []).forEach(p => {
      const i = p[0];
      if (i === s.me) return;
      const a = this.avatar(i, s.lk && s.lk[i], s.nm && s.nm[i]);
      if (!a.seen) { a.x = p[1]; a.z = p[2]; a.seen = true; }
      const k = 1 - Math.exp(-dt * 12);
      const mv = Math.hypot(p[1] - a.x, p[2] - a.z) / Math.max(dt, 0.001);
      a.x += (p[1] - a.x) * k;
      a.z += (p[2] - a.z) * k;
      a.av.root.position.set(a.x, 0, a.z);
      a.av.root.rotation.y = p[3] + Math.PI;
      a.av.root.visible = p[6] !== 2 && !p[7];
      animateAvatar(a.av, p[6] === 1 ? 4 : mv > 3.5 ? 2 : mv > 0.4 ? 1 : 0, this.t);
      const L = this.others[lit];
      if (L) {
        const on = p[5] & 4 && a.av.root.visible && p[6] === 0;
        L.visible = true;
        L.intensity = on ? 34 : 0;
        L.position.set(a.x, 1.4, a.z);
        L.target.position.set(a.x - Math.sin(p[3]) * 5, 1.2 + Math.sin(p[4]) * 5, a.z - Math.cos(p[3]) * 5);
        lit++;
      }
    });
    void m;
  }

  placeCeil(x, z, t, gOn) {
    const m = this.map;
    const base = gOn === 2 ? 7 : gOn === 1 ? 4 : 2.2;
    this.hemi.intensity = gOn === 2 ? 1.7 : gOn === 1 ? 1.3 : 1;
    this.panelMat.color.setRGB(0.25 + base * 0.08, 0.3 + base * 0.1, 0.27 + base * 0.09);
    const near = [...m.lights].map(l => [(l[0] - x) ** 2 + (l[1] - z) ** 2, l]).sort((a, b) => a[0] - b[0]);
    this.ceil.forEach((L, i) => {
      const l = near[i] && near[i][1];
      if (!l) { L.intensity = 0.002; return; }
      L.position.set(l[0], WALL_H - 0.25, l[1]);
      // cada lâmpada falha num ritmo próprio
      const seed = l[0] * 13 + l[1] * 7;
      const f = Math.sin(t * 2.3 + seed) + Math.sin(t * 7.1 + seed * 2) + Math.sin(t * 17 + seed * 3);
      L.intensity = f > 2.1 ? 0.002 : base * (gOn === 2 ? 1 : 0.85 + 0.15 * Math.sin(t * 40 + seed));
    });
  }
}
