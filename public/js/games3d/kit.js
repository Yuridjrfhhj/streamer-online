// Base das telas 3D dos jogos de sala mais novos: renderizador, luzes, textura desenhada, céu e partículas.
import * as THREE from 'three';

export function canvasTex(w, h, draw, repeat) {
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

// céu em degradê: [[posição 0..1, cor], ...] de cima para baixo
export function skyTex(stops) {
  const t = canvasTex(8, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    for (const [p, c] of stops) g.addColorStop(p, c);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function disposeTree(root) {
  if (!root) return;
  root.traverse(o => {
    if (o.geometry && !o.userData.keepGeo) o.geometry.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) { if (m.userData && m.userData.shared) continue; if (m.map) m.map.dispose(); m.dispose(); }
  });
  root.removeFromParent();
}

export class KitView {
  constructor(canvas, tier, { smooth = false, preserve = false } = {}, { fov = 62, near = 0.3, far = 600, box = 45 } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve });
    this.renderer.shadowMap.enabled = !!tier.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(fov, 16 / 9, near, far);
    this.fov = fov;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#333333', 1.5);
    this.sun = new THREE.DirectionalLight('#ffffff', 1.6);
    this.sunDir = new THREE.Vector3(0.5, 0.8, 0.3).normalize();
    if (tier.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(tier.shadow || 1024, tier.shadow || 1024);
      Object.assign(this.sun.shadow.camera, { left: -box, right: box, top: box, bottom: -box, near: 1, far: 260 });
      this.sun.shadow.bias = -0.0006;
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.world = null;
    this.t = 0;
  }

  // o sol acompanha o ponto de interesse, para a sombra cobrir onde a câmera está
  sunAt(x, y, z) {
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x + this.sunDir.x * 120, y + this.sunDir.y * 120, z + this.sunDir.z * 120);
  }

  setFov(f, dt = 1) {
    this.fov += (f - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  size(w, h, ratio = 1) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  warm() {}
  render() { this.renderer.render(this.scene, this.camera); }

  clearWorld() { disposeTree(this.world); this.world = null; }

  dispose() {
    this.clearWorld();
    if (this.onDispose) this.onDispose();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* contexto já perdido */ }
  }
}

// ponto redondo e suave para as partículas (sem ele, cada partícula vira um quadrado)
let DOT = null;
const dotTex = () => DOT || (DOT = canvasTex(32, 32, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }));

// partículas simples: pontos coloridos que sobem, caem e somem
export class Sparks {
  constructor(scene, n = 120, size = 0.5, { opacity = 0.8, add = false, gravity = 0 } = {}) {
    this.n = n;
    this.g = gravity;
    this.p = Array.from({ length: n }, () => ({ l: 0 }));
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.Points(this.geo, new THREE.PointsMaterial({ size, map: dotTex(), vertexColors: true, transparent: true, opacity, depthWrite: false, sizeAttenuation: true, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false;
    this.next = 0;
    scene.add(this.mesh);
  }

  emit(x, y, z, vx, vy, vz, r, g, b, life) {
    let p = null;
    for (let i = 0; i < this.n; i++) { const q = this.p[(this.next + i) % this.n]; if (q.l <= 0) { p = q; this.next = (this.next + i + 1) % this.n; break; } }
    if (!p) { p = this.p[this.next]; this.next = (this.next + 1) % this.n; }
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.r = r; p.g = g; p.b = b; p.l = life; p.l0 = life;
  }

  burst(x, y, z, n, speed, r, g, b, life, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * Math.PI, s = speed * (0.4 + Math.random() * 0.6);
      this.emit(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up, Math.sin(a) * Math.cos(e) * s, r, g, b, life * (0.6 + Math.random() * 0.4));
    }
  }

  step(dt) {
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      const on = p.l > 0;
      if (on) { p.l -= dt; p.vy -= this.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      const k = on ? Math.min(1, p.l / (p.l0 * 0.5)) : 0;
      this.pos[i * 3] = on ? p.x : 0; this.pos[i * 3 + 1] = on ? p.y : -9999; this.pos[i * 3 + 2] = on ? p.z : 0;
      this.col[i * 3] = (p.r || 0) * k; this.col[i * 3 + 1] = (p.g || 0) * k; this.col[i * 3 + 2] = (p.b || 0) * k;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.map = null; this.mesh.material.dispose(); }
}

// HUD: texto com contorno, barra e caixa, na escala da janela
export const hudScale = (w, h) => Math.max(0.8, Math.min(w / 1100, h / 620));
export function hudText(x, text, px, py, size, color = '#fff', align = 'left', font = '800') {
  x.font = `${font} ${size}px "Segoe UI", Arial`;
  x.textAlign = align;
  x.lineWidth = Math.max(2, size * 0.16);
  x.strokeStyle = 'rgba(0,0,0,.6)';
  x.lineJoin = 'round';
  x.strokeText(text, px, py);
  x.fillStyle = color;
  x.fillText(text, px, py);
}
export function hudBar(x, px, py, w, h, v, color, back = 'rgba(0,0,0,.55)') {
  x.fillStyle = back;
  x.fillRect(px, py, w, h);
  x.fillStyle = color;
  x.fillRect(px, py, w * Math.max(0, Math.min(1, v)), h);
}
export const fmtTime = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
