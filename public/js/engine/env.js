// Renderizador, câmera, céu, sol/lua, neblina, ciclo dia/noite e luzes pontuais reaproveitadas.
import * as THREE from 'three';
import { settings } from '../core.js';
import { setAniso, rng } from './textures.js';
import { M, setNightGlow } from './mats.js';
import { worldUV } from './geo.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fastSort } from './fastgl.js';
import { DynRes } from './dynres.js';
import { liteSweep, liteNight } from './worldlite.js';

// hora, céu topo, horizonte, neblina, cor do sol, intensidade, hemisfério céu, chão, intensidade
const KEYS = [
  [0, '#060a1a', '#121a36', '#0d1326', '#9db0ff', 0, '#2b3a66', '#14121a', 0.34],
  [4.6, '#0a1230', '#1b244c', '#141b36', '#9db0ff', 0, '#2e3c6a', '#16141c', 0.36],
  [6, '#2b4080', '#e8996a', '#b98d7c', '#ffae66', 0.9, '#8aa0d0', '#5a4a3a', 0.62],
  [7.5, '#4a86d8', '#f2d6b0', '#cfd8e0', '#ffdcae', 2.3, '#bcd4f0', '#958067', 0.92],
  [10, '#3a8be8', '#bcdcfb', '#c3d9ee', '#fff4e2', 3.0, '#cfe5ff', '#9a8c78', 1.05],
  [15, '#3888e6', '#c2e0fd', '#c5dbef', '#fff0d8', 2.9, '#cfe5ff', '#9a8c78', 1.05],
  [17.4, '#4876c4', '#ffc68c', '#dfc3aa', '#ffb06a', 2.0, '#b8c8e8', '#8d7860', 0.88],
  [18.6, '#2b3c78', '#ff875a', '#9a6a6a', '#ff7a45', 0.75, '#8a8ab8', '#4a3a32', 0.62],
  [19.8, '#0d1433', '#2a2a55', '#191d38', '#9db0ff', 0, '#34406e', '#16141c', 0.38],
  [24, '#060a1a', '#121a36', '#0d1326', '#9db0ff', 0, '#2b3a66', '#14121a', 0.34],
];
const KC = KEYS.map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), new THREE.Color(k[4]), k[5], new THREE.Color(k[6]), new THREE.Color(k[7]), k[8]]);

export const env = {
  renderer: null, scene: null, camera: null, sun: null, hemi: null, night: 0, hour: 12,
  lamps: [], pool: [],
};

const MAX_LAMPS = 5;
const SHADOW_EVERY = 1 / 12;     // segundos entre uma atualização da sombra e outra
const tmpC = [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()];

export function initEnv(container) {
  // o antisserrilhado é decidido ao criar o renderizador: trocar a opção de gráficos vale ao reabrir o jogo
  const renderer = new THREE.WebGLRenderer({ antialias: settings.quality === 'alta', powerPreference: 'high-performance' });
  fastSort(renderer);
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  env.dyn = new DynRes(renderer, maxRatio());
  renderer.shadowMap.enabled = settings.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // a sombra é refeita em ritmo próprio (ver updateEnv), não a cada quadro
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c3d9ee', 70, 320);
  const camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.05, 2000);
  camera.rotation.order = 'YXZ';

  const hemi = new THREE.HemisphereLight('#cfe5ff', '#6f6250', 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e2', 3);
  sun.castShadow = true;
  const sz = 1536;
  sun.shadow.mapSize.set(sz, sz);
  const sc = sun.shadow.camera;
  sc.left = -48; sc.right = 48; sc.top = 48; sc.bottom = -48; sc.near = 1; sc.far = 300;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  for (let i = 0; i < MAX_LAMPS; i++) {
    const l = new THREE.PointLight('#ffd9a0', 0, 10, 2);
    scene.add(l);
    env.pool.push(l);
  }

  Object.assign(env, { renderer, scene, camera, sun, hemi, draw: drawWorld });
  buildSky(scene);
  buildFar(scene);
  window.addEventListener('resize', resize);
  return env;
}

export function resize() {
  const { renderer, camera } = env;
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

// a resolução começa em 1 pixel por ponto da tela; só passa disso em tela de alta densidade, se a placa tiver folga
function maxRatio() { return Math.min(window.devicePixelRatio, settings.quality === 'alta' ? 1.5 : 1); }

export function applyQuality() {
  const { renderer, sun } = env;
  env.dyn.maxRatio = maxRatio();
  env.dyn.apply(Math.min(1, env.dyn.maxRatio));
  renderer.shadowMap.enabled = settings.shadows;
  env.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => (m.needsUpdate = true)); } });
  env.camera.fov = settings.fov;
  env.camera.updateProjectionMatrix();
  resize();
}

// ---------------------------------------------------------------- céu
let sky, sunCap, moonCap, stars, clouds = [], mountains, shadowT = 0, lastLiteNight = -1;
const UP = new THREE.Vector3(0, 1, 0);

// meia-esfera de anéis mais juntos onde o gradiente muda rápido
function skyDome(R) {
  const rings = [-1, -0.5, -0.25, -0.17, -0.1, -0.05, -0.02, 0, 0.006, 0.015, 0.03, 0.05, 0.08, 0.12, 0.17, 0.23, 0.31, 0.41, 0.52, 0.625, 0.8, 1];
  const SEG = 32, pos = [], idx = [];
  rings.forEach(h => {
    const y = Math.max(-1, Math.min(1, h)), r = Math.sqrt(1 - y * y);
    for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2; pos.push(Math.cos(a) * r * R, y * R, Math.sin(a) * r * R); }
  });
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < SEG; i++) {
    const a = k * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
function buildSky(scene) {
  const uniforms = {
    top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color('#2c3a2a') },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color('#fff') }, sunVis: { value: 1 },
    moonDir: { value: new THREE.Vector3(0, 1, 0) }, moonVis: { value: 0 },
  };
  const GRADIENT = `vec3 skyGradient(vec3 d) { float h = d.y; return h > 0.0 ? mix(horizon, top, pow(min(h * 1.6, 1.0), 0.55)) : mix(horizon, bottom, min(-h * 6.0, 1.0)); }`;
  // O gradiente é calculado nos vértices, em anéis mais juntos perto do horizonte: o pixel só copia a cor.
  // Eram 7 potências por pixel em quase metade da tela, e isso sozinho custava uns 10 ms na Vega 8.
  const mat = new THREE.ShaderMaterial({
    side: THREE.FrontSide, depthWrite: false, fog: false, toneMapped: false, uniforms,
    vertexShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vCol; ${GRADIENT}
      void main(){ vec3 c = skyGradient(normalize(position)); vCol = pow(max(c, vec3(0.0)), vec3(0.41666)) * 1.055 - 0.055;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: 'varying vec3 vCol; void main(){ gl_FragColor = vec4(vCol, 1.0); }',
  });
  sky = new THREE.Mesh(skyDome(1500), mat);
  // o céu vem depois de tudo que é sólido: só é calculado nos pixels que sobraram
  sky.renderOrder = 10;
  sky.frustumCulled = false;
  scene.add(sky);
  // Sol e lua: a conta completa só numa calota em volta deles. Ela some suave na borda, então não dá para ver a emenda.
  const capMat = half => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, transparent: true,
    uniforms: { ...uniforms, center: { value: new THREE.Vector3(0, 1, 0) }, rim0: { value: Math.cos(half) }, rim1: { value: Math.cos(half * 0.8) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = (modelMatrix * vec4(position, 0.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunVis;
      uniform vec3 moonDir; uniform float moonVis; uniform vec3 center; uniform float rim0; uniform float rim1; varying vec3 vDir; ${GRADIENT}
      void main(){
        vec3 d = normalize(vDir);
        vec3 col = skyGradient(d);
        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.28) * sunVis;
        float m = max(dot(d, moonDir), 0.0);
        col += vec3(0.9, 0.93, 1.0) * (smoothstep(0.9993, 0.9996, m) * 1.2 + pow(m, 40.0) * 0.08) * moonVis;
        gl_FragColor = vec4(col, smoothstep(rim0, rim1, dot(d, center)));
        #include <colorspace_fragment>
      }`,
  });
  const cap = half => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1490, 28, 10, 0, Math.PI * 2, 0, half), capMat(half));
    m.frustumCulled = false;
    m.renderOrder = -1;
    scene.add(m);
    return m;
  };
  sunCap = cap(0.95);
  moonCap = cap(0.62);

  const r = rng(77);
  const pts = [];
  for (let i = 0; i < 1400; i++) {
    const u = r() * Math.PI * 2, v = Math.acos(r() * 0.95);
    pts.push(Math.cos(u) * Math.sin(v) * 1300, Math.cos(v) * 1300, Math.sin(u) * Math.sin(v) * 1300);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.frustumCulled = false;
  scene.add(stars);

  const cm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, fog: false, emissive: '#3a4660', emissiveIntensity: 0.4 });
  const ico = new THREE.IcosahedronGeometry(1, 1);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), ps = new THREE.Vector3(), ss = new THREE.Vector3();
  for (let i = 0; i < 16; i++) {
    // cada nuvem é um desenho só, em vez de um para cada bola
    const n = 4 + Math.floor(r() * 4), parts = [];
    for (let k = 0; k < n; k++) {
      const s = 14 + r() * 18;
      ss.set(s * 1.4, s * 0.55, s);
      ps.set((k - n / 2) * 16 + r() * 8, r() * 6, r() * 14);
      parts.push(ico.clone().applyMatrix4(mtx.compose(ps, q, ss)));
    }
    const g = new THREE.Mesh(mergeGeometries(parts, false), cm);
    parts.forEach(p => p.dispose());
    g.position.set(-700 + r() * 1400, 170 + r() * 70, -700 + r() * 1400);
    g.userData.v = 1.5 + r() * 2;
    clouds.push(g);
    scene.add(g);
  }
  ico.dispose();
}

function buildFar(scene) {
  // chão distante
  const g = new THREE.PlaneGeometry(2400, 2400);
  g.rotateX(-Math.PI / 2);
  worldUV(g, 5);
  const ground = new THREE.Mesh(g, M('grass'));
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  ground.renderOrder = 8;
  scene.add(ground);
  // montanhas no horizonte
  const r = rng(88);
  const N = 160, R = 900;
  const pos = [], idx = [];
  const heights = [];
  for (let i = 0; i <= N; i++) heights.push(i === N ? heights[0] : 60 + r() * 120 + Math.sin(i * 0.31) * 50);
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    const rr = R + Math.sin(i * 1.7) * 60;
    pos.push(Math.cos(a) * rr, -20, Math.sin(a) * rr, Math.cos(a) * rr, heights[i], Math.sin(a) * rr);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  mg.setIndex(idx);
  mountains = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: '#4c5f75', fog: false, side: THREE.DoubleSide }));
  mountains.renderOrder = 9;
  scene.add(mountains);
}

// ---------------------------------------------------------------- pré-passada de profundidade
// Perto das construções, cada pixel era pintado até 4 vezes: parede de fora, parede de dentro, móvel, azulejo, o lote do lado.
// Antes de tudo, as construções próximas gravam só a profundidade (bem barato). Depois, a luz só é calculada no que aparece de verdade.
const occScene = new THREE.Scene();
occScene.matrixWorldAutoUpdate = false;
const occMat = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const OCC_RANGE = 34;

// só entra o que é sólido e fica sempre visível; skip deixa de fora o que some ou anda
export function addOccluders(tag, root, skip = () => false) {
  root.updateWorldMatrix(true, false);
  const walk = o => {
    if (skip(o)) return;
    for (const c of o.children) walk(c);
    if (!o.isMesh || o.isInstancedMesh || !o.visible || o.userData.it || o.userData.screen) return;
    const m = o.material;
    if (!m || m.transparent || m.alphaTest > 0 || !m.visible || !m.colorWrite || !o.geometry.attributes.position) return;
    o.updateWorldMatrix(false, false);
    o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox.getSize(new THREE.Vector3());
    if (Math.max(size.x, size.y, size.z) < 2.5) return;
    o.geometry.computeBoundingSphere();
    const p = new THREE.Mesh(o.geometry, occMat);
    p.matrixAutoUpdate = false;
    p.matrixWorld.copy(o.matrixWorld);
    p.userData.tag = tag;
    p.userData.center = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    p.userData.r = o.geometry.boundingSphere.radius;
    occScene.add(p);
  };
  walk(root);
}
export function removeOccluders(tag) {
  for (const c of [...occScene.children]) if (c.userData.tag === tag) occScene.remove(c);
}

let occT = 0;
function updateOccluders(dt, cam) {
  occT -= dt;
  if (occT > 0) return;
  occT = 0.25;
  for (const c of occScene.children) c.visible = c.userData.center.distanceTo(cam) < OCC_RANGE + c.userData.r;
}

function drawWorld() {
  const { renderer: r, scene, camera } = env;
  liteSweep(scene);
  if (env.noOcc) { r.render(scene, camera); return; }
  r.autoClear = true;
  r.render(occScene, camera);
  r.autoClear = false;
  r.render(scene, camera);
  r.autoClear = true;
}

// antes da primeira imagem: já prepara a cidade leve, para não compilar à toa o material que não vai ser usado
export function warmWorld() {
  liteSweep(env.scene);
  env.renderer.compile(env.scene, env.camera);
}

// ---------------------------------------------------------------- luzes pontuais
// Fontes de luz registradas pelo mundo; as mais próximas que a câmera enxerga recebem uma PointLight real.
export function addLamp(o) { env.lamps.push(o); return o; }
export function removeLamps(tag) { env.lamps = env.lamps.filter(l => l.tag !== tag); }

let lampTimer = 0;
const camFrustum = new THREE.Frustum(), camPV = new THREE.Matrix4(), lampSphere = new THREE.Sphere();
function updateLamps(dt, camera) {
  lampTimer -= dt;
  if (lampTimer > 0) return;
  lampTimer = 0.12;
  const night = env.night, cam = camera.position, lite = settings.quality !== 'alta';
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camFrustum.setFromProjectionMatrix(camPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const cands = [];
  for (const l of env.lamps) {
    if (l.night && night < 0.15) continue;
    if (l.off) continue;
    const d = (l.x - cam.x) ** 2 + (l.y - cam.y) ** 2 + (l.z - cam.z) ** 2;
    if (d >= 45 * 45) continue;
    const range = l.d || 9;
    // lâmpada de dentro de uma construção: de fora só daria para ver pela janela, e cada luz acesa pesa em todo pixel
    const inside = !l.area || (cam.x > l.area[0] - 3 && cam.x < l.area[2] + 3 && cam.z > l.area[1] - 3 && cam.z < l.area[3] + 3);
    if (lite && !inside) continue;
    // de dia, lâmpada de dentro das lojas e das casas só acende com a gente chegando perto
    if (!l.night && night < 0.15 && d > (range + 12) ** 2) continue;
    // luz cujo alcance não encosta no que a câmera vê não muda nenhum pixel
    lampSphere.center.set(l.x, l.y, l.z);
    lampSphere.radius = range;
    // a de dentro tem preferência sobre o poste da rua
    if (camFrustum.intersectsSphere(lampSphere)) cands.push([l.area ? d - 1e6 : d, l]);
  }
  cands.sort((a, b) => a[0] - b[0]);
  // cada luz acesa custa uns 2 ms em todo pixel
  cands.length = Math.min(cands.length, lite ? (night < 0.15 ? 2 : 3) : (night < 0.15 ? 3 : MAX_LAMPS));
  for (let i = 0; i < env.pool.length; i++) {
    const P = env.pool[i], c = cands[i];
    if (!c) { P.intensity = 0; continue; }
    const l = c[1];
    P.position.set(l.x, l.y, l.z);
    P.color.set(l.color || '#ffd9a0');
    P.distance = l.d || 9;
    P.intensity = (l.i || 6) * (l.night ? night : 0.55 + 0.45 * night);
  }
}

// ---------------------------------------------------------------- atualização por quadro
export function updateEnv(dt, minute, focus) {
  const h = (minute % 1440) / 60;
  env.hour = h;
  let k = 0;
  while (k < KC.length - 2 && h >= KC[k + 1][0]) k++;
  const A = KC[k], B = KC[k + 1];
  const t = Math.min(1, Math.max(0, (h - A[0]) / (B[0] - A[0])));
  const top = tmpC[0].copy(A[1]).lerp(B[1], t);
  const hor = tmpC[1].copy(A[2]).lerp(B[2], t);
  const fog = tmpC[2].copy(A[3]).lerp(B[3], t);
  const sunCol = tmpC[3].copy(A[4]).lerp(B[4], t);
  const sunI = A[5] + (B[5] - A[5]) * t;
  const hs = tmpC[4].copy(A[6]).lerp(B[6], t);
  const hg = tmpC[5].copy(A[7]).lerp(B[7], t);
  const hi = A[8] + (B[8] - A[8]) * t;
  const night = Math.min(1, Math.max(0, 1 - sunI / 1.2));
  env.night = night;

  const u = sky.material.uniforms;
  u.top.value.copy(top);
  u.horizon.value.copy(hor);
  env.scene.fog.color.copy(fog);
  env.hemi.color.copy(hs);
  env.hemi.groundColor.copy(hg);
  env.hemi.intensity = hi;

  // posição do sol (nasce 6h, se põe 18h40)
  const dayT = (h - 5.8) / (18.8 - 5.8);
  const sunDir = new THREE.Vector3(Math.cos(Math.PI * dayT), Math.max(-0.4, Math.sin(Math.PI * dayT)) * 0.95, 0.42).normalize();
  const nightT = ((h + 24 - 18.8) % 24) / 11;
  const moonDir = new THREE.Vector3(Math.cos(Math.PI * nightT), Math.max(0.05, Math.sin(Math.PI * nightT)) * 0.9, -0.35).normalize();
  u.sunDir.value.copy(sunDir);
  u.sunColor.value.copy(sunCol);
  u.sunVis.value = Math.min(1, sunI);
  u.moonDir.value.copy(moonDir);
  u.moonVis.value = night;

  const sun = env.sun;
  const useMoon = sunI < 0.25;
  const dir = useMoon ? moonDir : sunDir;
  if (useMoon) { sun.color.set('#9db0ff'); sun.intensity = 0.28 * night; }
  else { sun.color.copy(sunCol); sun.intensity = sunI; }
  const fx = Math.round(focus.x / 2) * 2, fz = Math.round(focus.z / 2) * 2;
  sun.target.position.set(fx, 0, fz);
  sun.position.set(fx + dir.x * 140, dir.y * 140, fz + dir.z * 140);
  sun.target.updateMatrixWorld();

  stars.material.opacity = night * 0.9;
  const cam = env.camera.position;
  sky.position.copy(cam);
  stars.position.copy(cam);
  sunCap.visible = sunI > 0.01;
  moonCap.visible = night > 0.01;
  if (sunCap.visible) { sunCap.position.copy(cam); sunCap.quaternion.setFromUnitVectors(UP, sunDir); sunCap.material.uniforms.center.value.copy(sunDir); }
  if (moonCap.visible) { moonCap.position.copy(cam); moonCap.quaternion.setFromUnitVectors(UP, moonDir); moonCap.material.uniforms.center.value.copy(moonDir); }
  for (const c of clouds) {
    c.position.x += c.userData.v * dt;
    if (c.position.x > 800) c.position.x = -800;
  }
  mountains.material.color.copy(hor).lerp(tmpC[0].set('#2a3442'), 0.55);
  setNightGlow(night);
  if (Math.abs(night - lastLiteNight) > 0.004) { lastLiteNight = night; liteNight(night); }
  updateLamps(dt, env.camera);
  updateOccluders(dt, cam);
  shadowT -= dt;
  if (shadowT <= 0) { shadowT = SHADOW_EVERY; env.renderer.shadowMap.needsUpdate = true; }
}
