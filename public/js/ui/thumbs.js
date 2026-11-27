// Fotos dos produtos das lojas: cada item é desenhado em 3D uma vez, numa tela pequena fora da página,
// e vira uma imagem guardada. As peças de PC (que não ficam soltas pela casa) ganham um modelo próprio aqui.
import * as THREE from 'three';
import { buildModel } from '../engine/models.js';
import { RGB } from '../engine/mats.js';
import { ITEMS } from '/shared/items.js';

const W = 300, H = 225;
const cache = new Map();
const queue = [];
let renderer = null, scene = null, camera = null, timer = null, broken = false;
const NO_MODEL = new Set(['food', 'drink']);

function mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, ...o }); }
function B(g, m, w, h, d, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; }
function C(g, m, r0, r1, h, x = 0, y = 0, z = 0, seg = 24, rx = 0, rz = 0) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; }

// ventoinha virada para +Z
function fan(g, x, y, z, r, rgb) {
  const dark = mat('#17181c', { roughness: 0.7 });
  C(g, dark, r, r, 0.012, x, y, z, 28, Math.PI / 2);
  const hub = mat(rgb ? '#22252b' : '#2c2f36');
  C(g, hub, r * 0.32, r * 0.32, 0.016, x, y, z + 0.002, 18, Math.PI / 2);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    const b = B(g, mat('#2a2d33', { roughness: 0.4 }), r * 0.55, r * 0.2, 0.003, x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, z + 0.005);
    b.rotation.z = a + 0.6;
  }
  if (rgb) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, r * 0.03, 8, 32), RGB);
    t.position.set(x, y, z + 0.006);
    g.add(t);
  }
}

const PART = {
  gpu(g, def) {
    const L = def.len || 0.24, bodyH = 0.11, top = def.score >= 60;
    const nv = /NVIDEO/.test(def.name);
    const shroud = mat(top ? '#1d1f24' : nv ? '#23262b' : '#2b2024', { metalness: 0.45, roughness: 0.42 });
    B(g, shroud, L, bodyH, 0.04, 0, 0, 0);
    B(g, mat('#14161a', { metalness: 0.6, roughness: 0.3 }), L, 0.01, 0.042, 0, bodyH / 2 - 0.004, 0);
    const arko = /Arko/.test(def.name);
    const accent = mat(nv ? '#76b900' : arko ? '#2f7ff0' : '#d9342b', { emissive: nv ? '#2c4a00' : arko ? '#0a2348' : '#4a0d08' });
    B(g, accent, L * 0.5, 0.005, 0.043, -L * 0.2, -bodyH / 2 + 0.008, 0);
    const n = L > 0.26 ? 3 : L > 0.2 ? 2 : 1;
    const r = Math.min(0.044, L / (n * 2.3));
    for (let i = 0; i < n; i++) fan(g, (i - (n - 1) / 2) * (L / n), 0.002, 0.022, r, !!def.rgb);
    B(g, mat('#c9a227', { metalness: 0.9, roughness: 0.3 }), L * 0.56, 0.012, 0.004, -L * 0.1, -bodyH / 2 - 0.006, -0.01);
    B(g, mat('#8d9299', { metalness: 0.8 }), 0.004, bodyH + 0.02, 0.046, -L / 2 - 0.002, 0.004, 0);
    if (def.rgb) B(g, RGB, L * 0.7, 0.004, 0.003, 0.02, bodyH / 2 - 0.012, 0.0215);
  },
  cpu(g, def) {
    const amd = /AMX/.test(def.name);
    B(g, mat('#215c3a', { roughness: 0.6 }), 0.05, 0.003, 0.05);
    B(g, mat('#c8ccd2', { metalness: 0.92, roughness: 0.28 }), amd ? 0.042 : 0.036, 0.004, amd ? 0.042 : 0.036, 0, 0.003, 0);
    B(g, mat(amd ? '#e0632a' : '#2a7de1', { emissive: amd ? '#40190a' : '#0a2348' }), 0.018, 0.0005, 0.006, 0, 0.0053, -0.008);
    const pin = mat('#d4af37', { metalness: 1, roughness: 0.3 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(g, pin, 0.004, 0.0006, 0.004, x * 0.022, 0.0018, z * 0.022);
  },
  mobo(g, def) {
    const big = def.form === 'atx' ? 1 : def.form === 'matx' ? 0.85 : 0.62;
    const S = 0.3 * big;
    const dark = def.rgb || def.form === 'atx';
    B(g, mat(dark ? '#16181c' : '#1e4a35', { roughness: 0.55 }), S, 0.004, S);
    B(g, mat('#b9bdc4', { metalness: 0.9, roughness: 0.3 }), 0.07, 0.008, 0.07, -S * 0.1, 0.006, -S * 0.18);
    const hs = mat(def.rgb ? '#3b3f48' : '#44484f', { metalness: 0.7, roughness: 0.4 });
    B(g, hs, 0.1 * big, 0.02, 0.03, -S * 0.1, 0.012, -S * 0.42);
    B(g, hs, 0.03, 0.02, 0.09 * big, -S * 0.42, 0.012, -S * 0.15);
    B(g, hs, 0.07, 0.012, 0.07, S * 0.22, 0.008, S * 0.3);
    for (let i = 0; i < def.ramSlots; i++) B(g, mat(i % 2 ? '#30343b' : '#6a2e3a'), 0.008, 0.012, 0.13 * big, S * 0.28 + i * 0.013, 0.008, -S * 0.2);
    for (let i = 0; i < 2; i++) B(g, mat('#2b2e34'), S * 0.62, 0.012, 0.012, -S * 0.1, 0.008, S * (0.06 + i * 0.22));
    for (let i = 0; i < 4; i++) C(g, mat('#23252a', { metalness: 0.4 }), 0.006, 0.006, 0.012, -S * 0.36 + i * 0.022, 0.009, S * 0.42, 10);
    if (def.rgb) B(g, RGB, 0.008, 0.004, S * 0.6, S * 0.47, 0.005, 0);
  },
  cooler(g, def) {
    const kind = def.kind || (def.tier >= 3 ? 'aio' : def.tier === 2 ? 'tower' : 'box');
    if (kind === 'box') {
      B(g, mat('#b0b4ba', { metalness: 0.8 }), 0.09, 0.03, 0.09, 0, 0, 0);
      const f = new THREE.Group(); f.rotation.x = -Math.PI / 2; f.position.y = 0.022; g.add(f);
      fan(f, 0, 0, 0, 0.042, false);
    } else if (kind === 'tower' || kind === 'tower2') {
      const fin = mat('#c4c8ce', { metalness: 0.85, roughness: 0.35 });
      const dual = kind === 'tower2' || def.id === 'cool_tower';
      for (const sx of dual ? [-0.03, 0.05] : [0]) for (let i = 0; i < 12; i++) B(g, fin, 0.03, 0.0035, 0.12, sx, 0.02 + i * 0.011, 0);
      B(g, mat('#a06a38', { metalness: 0.9 }), 0.09, 0.012, 0.05, 0.01, 0.006, 0);
      const f = new THREE.Group(); f.rotation.y = Math.PI / 2; f.position.set(dual ? -0.052 : -0.022, 0.08, 0); g.add(f);
      fan(f, 0, 0, 0, 0.058, !!def.rgb);
    } else {
      const n = def.fans || (def.tier >= 4 ? 3 : 2);
      const L = n * 0.122;
      B(g, mat('#17191d', { metalness: 0.35 }), L, 0.124, 0.03, 0, 0.07, 0);
      for (let i = 0; i < n; i++) fan(g, (i - (n - 1) / 2) * 0.122, 0.07, 0.018, 0.056, !!def.rgb);
      C(g, mat('#22252a', { metalness: 0.5 }), 0.034, 0.034, 0.03, L * 0.2, -0.05, 0.08, 24, Math.PI / 2);
      if (def.rgb) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.003, 8, 28), RGB); t.position.set(L * 0.2, -0.05, 0.096); g.add(t); }
      const tube = mat('#111214', { roughness: 0.8 });
      for (const s of [-1, 1]) C(g, tube, 0.005, 0.005, 0.13, -L * 0.1 + s * 0.012, -0.02, 0.05, 8, 0, 1.2);
      if (kind === 'loop') C(g, mat('#7fd6ff', { transparent: true, opacity: 0.55, emissive: '#2aa7e0', emissiveIntensity: 0.6 }), 0.026, 0.026, 0.13, -L * 0.42, -0.04, 0.05, 20);
    }
  },
  ram(g, def) {
    const c = def.ramType === 'DDR5' ? '#23262c' : '#2f3238';
    for (const z of [-0.012, 0.012]) {
      B(g, mat('#1f5c3a'), 0.133, 0.03, 0.0015, 0, 0, z);
      B(g, mat(c, { metalness: 0.65, roughness: 0.35 }), 0.135, 0.034, 0.006, 0, 0.002, z);
      B(g, mat('#c9a227', { metalness: 1, roughness: 0.3 }), 0.125, 0.004, 0.002, 0, -0.018, z);
      if (def.rgb) B(g, RGB, 0.13, 0.006, 0.005, 0, 0.022, z);
    }
  },
  psu(g, def) {
    B(g, mat('#17181b', { metalness: 0.35, roughness: 0.55 }), 0.15, 0.086, 0.15, 0, 0, 0);
    const f = new THREE.Group(); f.rotation.x = -Math.PI / 2; f.position.y = 0.044; g.add(f);
    fan(f, 0, 0, 0, 0.06, false);
    B(g, mat(def.watts >= 750 ? '#d4af37' : '#8a8f96', { metalness: 0.7 }), 0.05, 0.02, 0.0015, 0.04, 0.012, 0.076);
    for (let i = 0; i < 3; i++) B(g, mat('#0c0d0f'), 0.016, 0.012, 0.003, -0.05 + i * 0.022, -0.02, 0.076);
  },
  sto(g, def) {
    if (/NVMe/.test(def.name)) {
      B(g, mat('#14181c'), 0.08, 0.002, 0.022);
      for (let i = 0; i < 3; i++) B(g, mat('#2a2d33', { metalness: 0.3 }), 0.016, 0.0025, 0.016, -0.024 + i * 0.022, 0.002, 0);
      B(g, mat('#c9a227', { metalness: 1 }), 0.006, 0.0025, 0.019, -0.04, 0, 0);
      B(g, mat(/Gen5/.test(def.name) ? '#d9342b' : '#2a7de1', { metalness: 0.6 }), 0.05, 0.003, 0.021, 0.012, 0.0035, 0);
    } else if (/SSD/.test(def.name)) {
      B(g, mat('#22252b', { metalness: 0.5, roughness: 0.4 }), 0.1, 0.007, 0.07);
      B(g, mat('#2a7de1', { emissive: '#0a2348' }), 0.06, 0.001, 0.03, -0.005, 0.004, 0);
      B(g, mat('#c9a227', { metalness: 1 }), 0.002, 0.004, 0.03, 0.05, 0, 0);
    } else {
      B(g, mat('#3b3f46', { metalness: 0.65, roughness: 0.45 }), 0.147, 0.026, 0.102);
      B(g, mat('#d5d7dc', { metalness: 0.4 }), 0.09, 0.0015, 0.09, -0.02, 0.0135, 0);
      C(g, mat('#a5a9b0', { metalness: 0.8 }), 0.017, 0.017, 0.002, 0.052, 0.0135, 0.02, 20);
    }
  },
};

function init() {
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene = new THREE.Scene();
  // estúdio de fotografia: reflexo suave nos metais
  const envS = new THREE.Scene();
  envS.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: '#9aa4b4', side: THREE.BackSide })));
  for (const [x, y, z, s] of [[5, 6, 4, 6], [-6, 3, 3, 4], [0, -6, 0, 8]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), new THREE.MeshBasicMaterial({ color: y < 0 ? '#2b2f38' : '#ffffff' }));
    p.position.set(x, y, z);
    envS.add(p);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envS, 0.04).texture;
  scene.add(new THREE.AmbientLight('#ffffff', 0.5));
  const key = new THREE.DirectionalLight('#fff4e6', 2.2);
  key.position.set(2, 4, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9fc4ff', 1.1);
  rim.position.set(-3, 2, -2);
  scene.add(rim);
  camera = new THREE.PerspectiveCamera(30, W / H, 0.001, 60);
}

function shoot(id) {
  const def = ITEMS[id];
  const g = new THREE.Group();
  if (PART[def.cat]) PART[def.cat](g, def);
  else g.add(buildModel(id));
  scene.add(g);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const R = Math.max(0.02, size.length() / 2);
  const dist = R / Math.tan((camera.fov / 2) * Math.PI / 180) * 1.02;
  const flat = def.pl && def.pl.on === 'wall';
  const dir = flat ? new THREE.Vector3(0.28, 0.14, 1).normalize()
    : ['cpu', 'mobo', 'sto'].includes(def.cat) ? new THREE.Vector3(0.45, 1, 0.9).normalize()
      : new THREE.Vector3(0.68, 0.5, 1).normalize();
  camera.near = dist / 50;
  camera.far = dist * 6;
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  renderer.clear();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/webp', 0.86);
  scene.remove(g);
  return url;
}

function pump() {
  timer = null;
  while (queue.length) {
    const id = queue.pop();
    if (cache.has(id)) continue;
    let url = null;
    try {
      if (!renderer) init();
      url = shoot(id);
    } catch (e) {
      console.warn('[fotos] não consegui gerar', id, e);
      broken = true;
    }
    cache.set(id, url);
    if (url) document.querySelectorAll(`[data-th="${id}"]`).forEach(el => { el.innerHTML = `<img src="${url}" alt="" draggable="false">`; });
    break;
  }
  if (queue.length && !broken) timer = setTimeout(pump, 16);
}

// devolve a imagem pronta, ou null (e coloca na fila). Quem usa mostra o emoji até a foto chegar.
export function thumbUrl(id) {
  if (cache.has(id)) return cache.get(id);
  const def = ITEMS[id];
  if (!def || NO_MODEL.has(def.cat) || broken) return null;
  if (!queue.includes(id)) queue.push(id);
  if (!timer) timer = setTimeout(pump, 16);
  return null;
}
