// Geometria: UV em metros, agrupamento (merge) de malhas estáticas e formas reutilizáveis.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tintBase } from './mats.js';

export function worldUV(geo, scale = 1) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  if (!uv || !nor) return geo;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = pos.getX(i); v = pos.getZ(i); }
    else if (nx >= nz) { u = pos.getZ(i); v = pos.getY(i); }
    else { u = pos.getX(i); v = pos.getY(i); }
    uv.setXY(i, u / scale, v / scale);
  }
  uv.needsUpdate = true;
  return geo;
}

function mergeList(list) {
  if (list.length === 1) return list[0];
  const anyNon = list.some(g => !g.index);
  const norm = anyNon ? list.map(g => (g.index ? g.toNonIndexed() : g)) : list;
  for (const g of norm) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  // peças de origens diferentes podem vir sem UV: completa, senão a junção falha
  if (norm.some(g => g.attributes.uv)) for (const g of norm) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const merged = mergeGeometries(norm, false);
  for (const g of list) g.dispose();
  return merged;
}

export class Batch {
  constructor() { this.map = new Map(); }
  add(mat, geo) {
    const base = tintBase(mat);
    if (base) {
      const n = geo.attributes.position.count, c = new Float32Array(n * 3), { r, g, b } = mat.color;
      for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (!base.map) geo.deleteAttribute('uv');
      mat = base;
    }
    let l = this.map.get(mat);
    if (!l) this.map.set(mat, l = []);
    l.push(geo);
  }
  box(mat, x0, y0, z0, x1, y1, z1) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    worldUV(g, mat.userData.uvScale || 1);
    this.add(mat, g);
  }
  // geometria qualquer, transformada por uma matriz
  geo(mat, geo, matrix, uv = false) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    if (uv) worldUV(g, mat.userData.uvScale || 1);
    this.add(mat, g);
  }
  build(parent, { cast = true, receive = true } = {}) {
    const meshes = [];
    for (const [mat, list] of this.map) {
      const geo = mergeList(list);
      geo.userData = {};
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = cast && !mat.transparent;
      // vidro quase invisível recebendo sombra era conta sem efeito
      mesh.receiveShadow = receive && !(mat.transparent && mat.opacity < 0.5);
      if (mat.userData.last) mesh.renderOrder = 5;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.map.clear();
    return meshes;
  }
}

// Junta as malhas de um modelo por material (menos draw calls). Malhas com userData.keep ficam separadas.
export function mergeModel(root, { cast = true, receive = true } = {}) {
  root.updateMatrixWorld(true);
  const batch = new Batch();
  const keep = [];
  const remove = [];
  root.traverse(o => {
    if (o === root || !o.isMesh) return;
    if (o.userData.keep) { keep.push(o); return; }
    batch.geo(o.material, o.geometry, o.matrixWorld);
    remove.push(o);
  });
  for (const k of keep) root.attach(k);
  for (const o of remove) o.removeFromParent();
  for (const c of [...root.children]) if (!c.isMesh && c.children.length === 0) c.removeFromParent();
  const meshes = batch.build(root, { cast, receive });
  for (const k of keep) { k.castShadow = cast; k.receiveShadow = receive; }
  return meshes;
}

// Junta tudo que não se mexe dentro de um grupo, por material. Fica de fora o que anda, troca de material ou é só colisão.
export function bakeStatic(root, skip = () => false) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const shadow = new Batch(), plain = new Batch();
  const rel = new THREE.Matrix4();
  const gone = [];
  const walk = o => {
    for (const c of o.children) {
      if (skip(c) || c.userData.keep || c.userData.screen || c.userData.it || c.isInstancedMesh || c.isPoints || c.isSprite || c.isLine) continue;
      walk(c);
      if (!c.isMesh || !c.visible || c.renderOrder !== 0 || !c.frustumCulled) continue;
      const m = c.material;
      if (!m || !m.isMeshStandardMaterial) continue;
      (c.castShadow ? shadow : plain).geo(m, c.geometry, rel.multiplyMatrices(inv, c.matrixWorld));
      gone.push(c);
    }
  };
  walk(root);
  for (const c of gone) {
    c.removeFromParent();
    if (!c.geometry.userData.cached && c.userData.own !== false) c.geometry.dispose();
  }
  const prune = o => { for (const c of [...o.children]) { prune(c); if (!c.isMesh && !c.children.length && !skip(c) && !c.userData.keep) c.removeFromParent(); } };
  prune(root);
  shadow.build(root, { cast: true });
  plain.build(root, { cast: false });
}

// ---------------------------------------------------------------- formas com cache
const cache = new Map();
function cached(key, make) {
  let g = cache.get(key);
  if (!g) { g = make(); g.userData.cached = true; cache.set(key, g); }
  return g;
}
const f = n => Math.round(n * 1000);

export function boxG(w, h, d, uvScale = 1) {
  return cached(`b${f(w)}_${f(h)}_${f(d)}_${uvScale}`, () => worldUV(new THREE.BoxGeometry(w, h, d), uvScale));
}
export function rboxG(w, h, d, r = 0.03, seg = 2) {
  const rr = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  return cached(`r${f(w)}_${f(h)}_${f(d)}_${f(rr)}_${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, rr)));
}
export function cylG(rt, rb, h, seg = 16) {
  return cached(`c${f(rt)}_${f(rb)}_${f(h)}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
}
export function sphG(r, ws = 14, hs = 10) {
  return cached(`s${f(r)}_${ws}_${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
}
export function torusG(r, t, rs = 8, ts = 24, arc = Math.PI * 2) {
  return cached(`t${f(r)}_${f(t)}_${rs}_${ts}_${f(arc)}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
}
export function planeG(w, h) {
  return cached(`p${f(w)}_${f(h)}`, () => new THREE.PlaneGeometry(w, h));
}
export function icoG(r, detail = 0) {
  return cached(`i${f(r)}_${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
}
