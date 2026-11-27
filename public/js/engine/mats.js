// Biblioteca de materiais compartilhados (com cache).
// Materiais que diferem só na cor são unidos pelo Batch (ver tintBase), para gastar menos desenhos.
import * as THREE from 'three';
import * as T from './textures.js';

const texCache = {};
function tex(key, fn, opts) {
  if (!texCache[key]) texCache[key] = T.toTex(fn(), opts);
  return texCache[key];
}
const cache = new Map();

function std(opts, uvScale = 1) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.userData.uvScale = uvScale;
  // material comum, sem brilho próprio: várias cores dele podem virar um desenho só (ver tintBase)
  m.userData.tint = !opts.emissive && !opts.transparent && !opts.side;
  return m;
}

// Materiais que diferem só na cor viram um só, com a cor gravada em cada vértice: menos draw calls, mesma imagem.
const tintCache = new Map();
const nightGlowBases = [];
export function tintBase(m) {
  if (m.userData.glowTint) return glowBase(m);
  if (!m.userData.tint) return null;
  const k = `${m.map ? m.map.uuid : ''}|${m.roughness}|${m.metalness}|${m.userData.last ? 1 : 0}`;
  let b = tintCache.get(k);
  if (!b) {
    b = new THREE.MeshStandardMaterial({ map: m.map, roughness: m.roughness, metalness: m.metalness, vertexColors: true });
    b.userData.uvScale = m.userData.uvScale;
    b.userData.last = m.userData.last;
    tintCache.set(k, b);
  }
  return b;
}

export const RGB = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ff00ff', emissiveIntensity: 2.2, roughness: 0.4 });
RGB.userData.uvScale = 1;

// Brilho da mesma cor da superfície: a cor de vértice serve para os dois
function glowBase(m) {
  const night = m.userData.glowTint === 'night';
  const k = `glow|${m.map ? m.map.uuid : ''}|${m.roughness}|${night ? 'n' : m.emissiveIntensity}`;
  let b = tintCache.get(k);
  if (!b) {
    b = new THREE.MeshStandardMaterial({ map: m.map, roughness: m.roughness, metalness: m.metalness, vertexColors: true, emissive: '#ffffff', emissiveIntensity: m.emissiveIntensity });
    b.userData.uvScale = m.userData.uvScale;
    b.userData.last = m.userData.last;
    b.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;'); };
    b.customProgramCacheKey = () => 'glowVC';
    if (night) nightGlowBases.push(b);
    tintCache.set(k, b);
  }
  return b;
}

export function M(key) {
  let m = cache.get(key);
  if (m) return m;
  const i = key.indexOf(':');
  const kind = i < 0 ? key : key.slice(0, i);
  const arg = i < 0 ? '' : key.slice(i + 1);
  switch (kind) {
    // chão: fica por último na ordem de desenho, porque quase tudo está na frente dele
    case 'grass': m = std({ map: tex('grass', T.grass), roughness: 0.96 }, 5); m.userData.last = true; break;
    case 'asphalt': m = std({ map: tex('asphalt', T.asphalt), roughness: 0.92 }, 7); m.userData.last = true; break;
    case 'sidewalk': m = std({ map: tex('sidewalk', T.sidewalk), roughness: 0.88 }, 4); m.userData.last = true; break;
    case 'concrete': m = std({ map: tex('concrete', T.concrete), color: arg || '#ffffff', roughness: 0.9 }, 3); break;
    case 'brick': m = std({ map: tex('brick' + arg, () => T.brick(arg)), roughness: 0.92 }, 1.6); break;
    case 'plaster': m = std({ map: tex('plaster', T.plaster), color: arg || '#ffffff', roughness: 0.93 }, 2.5); break;
    // parede de dentro: tem luz própria, para não ficar preta longe das lâmpadas
    case 'iwall': m = std({ map: tex('plaster', T.plaster), color: arg || '#ffffff', emissive: arg || '#ffffff', emissiveIntensity: 0.34, roughness: 0.93 }, 2.5); m.userData.glowTint = 'fixed'; m.userData.last = true; break;
    case 'ceiling': m = std({ map: tex('plaster', T.plaster), color: '#f4f3f0', emissive: '#fff8ee', emissiveIntensity: 0.28, roughness: 0.95 }, 2.5); m.userData.last = true; break;
    case 'floor': {
      if (arg === 'madeira') m = std({ map: tex('wf1', () => T.woodFloor(true)), roughness: 0.62 }, 2.4);
      else if (arg === 'madeira_escura') m = std({ map: tex('wf2', () => T.woodFloor(false)), roughness: 0.55 }, 2.4);
      else if (arg === 'porcelanato') m = std({ map: tex('porc', () => T.tiles('#ddd5c8', '#b8b0a3', 2, 2)), roughness: 0.25, metalness: 0.05 }, 2.4);
      else if (arg === 'carpete') m = std({ map: tex('carpet', T.carpet), color: '#5a5e68', roughness: 1 }, 1.5);
      else m = std({ map: tex('concrete', T.concrete), color: '#cfcac2', roughness: 0.55 }, 3);
      m.userData.last = true;
      break;
    }
    case 'tile': m = std({ map: tex('tile' + arg, () => (arg === 'kitchen' ? T.tiles('#f2efe8', '#c9c4bb', 4, 3) : T.tiles('#e4eef3', '#a5b2b8', 6, 3))), roughness: 0.3 }, 1.2); break;
    case 'carpet': m = std({ map: tex('carpet', T.carpet), color: arg, roughness: 1 }, 1.5); break;
    case 'fabric': m = std({ map: tex('fabric', T.fabric), color: arg, roughness: 0.95 }, 0.6); break;
    case 'wood': m = std({ map: tex('woodgrain', T.woodGrain), color: arg || '#ffffff', roughness: 0.7 }, 1.2); break;
    case 'marble': m = std({ map: tex('marble', T.marble), roughness: 0.25 }, 2); break;
    case 'metal': m = std({ map: tex('brushed', T.brushed), color: arg || '#cfd3d8', metalness: 0.75, roughness: 0.38 }, 1); break;
    // sem mapa de ambiente, metal puro sai preto: por isso o cromo é um cinza claro e brilhante
    case 'chrome': m = std({ color: '#d4dae0', metalness: 0.3, roughness: 0.2 }); break;
    case 'mirror': m = std({ map: tex('mirror', T.mirror), roughness: 0.1, metalness: 0.05 }); break;
    case 'carglass': m = new THREE.MeshStandardMaterial({ color: '#7fa3b8', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.36, depthWrite: false }); break;
    case 'plastic': m = std({ color: arg, roughness: 0.45 }); break;
    case 'matte': m = std({ color: arg, roughness: 0.88 }); break;
    case 'roofcap': m = std({ color: arg, roughness: 0.88 }); m.shadowSide = THREE.FrontSide; m.userData.tint = false; break;
    case 'glossy': m = std({ color: arg, roughness: 0.18, metalness: 0.1 }); break;
    case 'carpaint': m = std({ color: arg, roughness: 0.26, metalness: 0.18 }); break;
    case 'leather': m = std({ color: arg, roughness: 0.5 }); break;
    case 'rubber': m = std({ color: '#18181a', roughness: 0.92 }); break;
    case 'glass': m = new THREE.MeshStandardMaterial({ color: '#a9d2e6', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false }); break;
    case 'darkglass': m = new THREE.MeshStandardMaterial({ color: '#0d1116', roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.82 }); break;
    case 'emit': m = std({ color: '#000', emissive: arg, emissiveIntensity: 1.6, roughness: 0.5 }); break;
    case 'glow': m = std({ color: arg, emissive: arg, emissiveIntensity: 0.9, roughness: 0.5 }); m.userData.glowTint = 'night'; break;
    case 'screenoff': m = std({ color: '#06070a', roughness: 0.12, metalness: 0.35 }); m.userData.tint = false; break;
    case 'water': {
      const t = tex('water', T.water);
      m = new THREE.MeshStandardMaterial({ map: t, color: '#ffffff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 });
      m.userData.uvScale = 3;
      break;
    }
    case 'roof': m = std({ map: tex('gravel', T.gravel), roughness: 0.95 }, 2); break;
    case 'deck': m = std({ map: tex('deck', T.deck), roughness: 0.8 }, 2.4); break;
    case 'paver': m = std({ map: tex('pavers', T.pavers), roughness: 0.85 }, 4); m.userData.last = true; break;
    case 'hedge': m = std({ map: tex('hedge', T.hedge), roughness: 1 }, 1.4); break;
    case 'sand': m = std({ map: tex('sand', T.sand), roughness: 1 }, 2); break;
    case 'cardboard': m = std({ map: tex('cardboard', T.cardboard), roughness: 0.9 }, 0.5); break;
    case 'poster': m = std({ map: tex('poster' + arg, () => T.poster(+arg)), roughness: 0.6 }); break;
    case 'painting': m = std({ map: tex('painting' + arg, () => T.painting(+arg)), roughness: 0.7 }); break;
    case 'plaque': m = std({ map: tex('plaque' + arg, () => T.plaque(arg)), roughness: 0.3, metalness: 0.5 }); break;
    case 'kbd': m = std({ map: tex('kbd' + arg, () => T.keyboardTop(arg)), roughness: 0.5, emissive: arg === 'rgb' ? '#ffffff' : '#000000', emissiveMap: arg === 'rgb' ? tex('kbd' + arg, () => T.keyboardTop(arg)) : null, emissiveIntensity: 0.7 }); break;
    case 'neon': {
      const t = tex('neon' + arg, () => T.neonText(arg));
      m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.6, roughness: 0.4 });
      break;
    }
    case 'gold': m = std({ color: '#e7b53d', metalness: 0.35, roughness: 0.25 }); break;
    case 'lampshade': m = std({ color: arg || '#f3e7cf', emissive: arg || '#ffe2a8', emissiveIntensity: 0.6, roughness: 0.9, side: THREE.DoubleSide }); break;
    default:
      m = std({ color: '#ff00ff' });
  }
  cache.set(key, m);
  return m;
}

// Animações globais de material (RGB e água)
export function animateMats(t) {
  RGB.emissive.setHSL((t * 0.08) % 1, 1, 0.5);
  const w = texCache.water;
  if (w) { w.offset.x = t * 0.02; w.offset.y = t * 0.013; }
}

let lastGlow = -1;
export function setNightGlow(night) {
  // letreiros e lâmpadas brilham mais à noite (o céu muda devagar: não precisa refazer a cada quadro)
  if (Math.abs(night - lastGlow) < 0.004) return;
  lastGlow = night;
  for (const [k, m] of cache) if (k.startsWith('glow') || k.startsWith('lampshade')) m.emissiveIntensity = (k.startsWith('glow') ? 0.6 : 0.5) + night * 1.2;
  for (const b of nightGlowBases) b.emissiveIntensity = 0.6 + night * 1.2;
}
