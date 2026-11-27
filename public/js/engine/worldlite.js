// Cidade em modo leve: só nos objetos do mundo, troca o material físico por um mais simples (sem brilho) e o vidro por um sem luz.
// Os jogos do PC têm cena própria e continuam com o material completo: o material original nunca é alterado.
import * as THREE from 'three';
import { settings } from '../core.js';

const memo = new WeakMap();
const glasses = [];
let glassNight = 0;

// a cópia leve acompanha o original: quem mexe no brilho ou na transparência continua mexendo no material de sempre
function follow(l, m, prop) {
  Object.defineProperty(l, prop, { get: () => m[prop], set: v => { m[prop] = v; }, configurable: true });
}

function liteOf(m) {
  let l = memo.get(m);
  if (l) return l;
  const lit = m.emissive && m.emissive.getHex() !== 0;
  if (m.transparent && !m.map && !lit) {
    // vidro: só uma película colorida. Cada vidro na frente da câmera calculava toda a iluminação de novo
    l = new THREE.MeshBasicMaterial({ color: m.color.clone().multiplyScalar(0.8 * (1 - 0.85 * glassNight)), transparent: true, depthWrite: m.depthWrite, fog: m.fog, side: m.side });
    follow(l, m, 'opacity');
    glasses.push({ l, base: m.color });
  } else {
    l = new THREE.MeshLambertMaterial({
      map: m.map, emissiveMap: m.emissiveMap, vertexColors: m.vertexColors, flatShading: m.flatShading, side: m.side, fog: m.fog,
      transparent: m.transparent, depthWrite: m.depthWrite, depthTest: m.depthTest, alphaTest: m.alphaTest,
      polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, shadowSide: m.shadowSide,
    });
    // metal sem reflexo ficaria claro demais: escurece na mesma medida em que o material físico escurecia
    l.color = m.metalness > 0.01 ? m.color.clone().multiplyScalar(1 - 0.7 * m.metalness) : m.color;
    l.emissive = m.emissive;
    follow(l, m, 'emissiveIntensity');
    follow(l, m, 'opacity');
    if (m.customProgramCacheKey() !== new THREE.Material().customProgramCacheKey()) {
      l.onBeforeCompile = m.onBeforeCompile;
      l.customProgramCacheKey = m.customProgramCacheKey;
    }
  }
  l.userData = { ...m.userData, src: m };
  memo.set(m, l);
  return l;
}

function sweepTree(root) {
  root.traverse(o => {
    if (!o.isMesh || o.userData.screen) return;
    const m = o.material;
    if (m && m.isMeshStandardMaterial) o.material = liteOf(m);
  });
}

// roda a cada quadro, antes de desenhar: o que acabou de nascer já entra leve, sem compilar o material pesado à toa.
// A cidade não muda depois de pronta, então só passa por ela uma vez.
let cityDone = false;
export function liteSweep(scene) {
  if (settings.quality === 'alta') return;
  for (const c of scene.children) {
    if (c.name === 'cidade') { if (cityDone) continue; cityDone = true; }
    sweepTree(c);
  }
}

// vidro não recebe luz: quem escurece ele à noite é este ajuste
export function liteNight(night) {
  glassNight = night;
  for (const g of glasses) g.l.color.copy(g.base).multiplyScalar(0.8 * (1 - 0.85 * night));
}
