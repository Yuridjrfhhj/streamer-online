// Tiro Certo: o cenário 3D dos mapas urbanos, montado a partir das caixas de colisão de shared/tiromaps.js.
// Tudo é desenhado aqui mesmo, em canvas: prédios, lojas, asfalto, carros, placas e céu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function tex(w, h, draw, wrap = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function speckle(x, w, h, n, colors, r, a = 1, b = 3) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colors[(r() * colors.length) | 0];
    const s = a + r() * (b - a);
    x.fillRect(r() * w, r() * h, s, s);
  }
}

// ---------------------------------------------------------------- texturas
const asphaltTex = () => tex(512, 512, (x, w, h) => {
  const r = seeded(11);
  x.fillStyle = '#3b3d42'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 16000, ['#33353a', '#44464c', '#2c2e33', '#4c4e54'], r, 1, 3);
  x.strokeStyle = 'rgba(15,15,18,0.55)';
  for (let i = 0; i < 9; i++) { // rachaduras e remendos
    x.lineWidth = 1 + r() * 2;
    x.beginPath();
    let px = r() * w, py = r() * h;
    x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 90; py += (r() - 0.5) * 90; x.lineTo(px, py); }
    x.stroke();
  }
  x.fillStyle = 'rgba(25,25,28,0.5)';
  for (let i = 0; i < 4; i++) x.fillRect(r() * w, r() * h, 40 + r() * 80, 26 + r() * 50);
});

const sidewalkTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(19);
  x.fillStyle = '#a7a39a'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 3000, ['#98948b', '#b3afa5', '#8f8b82'], r, 1, 3);
  x.strokeStyle = 'rgba(60,58,54,0.55)'; x.lineWidth = 3;
  for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); }
});

const dirtLotTex = () => tex(512, 512, (x, w, h) => {
  const r = seeded(29);
  x.fillStyle = '#55565a'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 12000, ['#4b4c50', '#5f6064', '#46474b'], r, 1, 4);
});

function facadeTex(color, night, seed) {
  return tex(512, 512, (x, w, h) => {
    const r = seeded(seed);
    x.fillStyle = color; x.fillRect(0, 0, w, h);
    speckle(x, w, h, 2600, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.05)'], r, 1, 5);
    for (let j = 0; j < 4; j++) {
      x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, j * 128 + 122, w, 6);   // laje entre andares
      for (let i = 0; i < 4; i++) {
        const px = i * 128 + 26, py = j * 128 + 28;
        const lit = night ? r() < 0.42 : false;
        const g = x.createLinearGradient(0, py, 0, py + 72);
        if (lit) { g.addColorStop(0, '#ffdf9e'); g.addColorStop(1, '#e8b268'); }
        else { g.addColorStop(0, night ? '#10141d' : '#6d8aa3'); g.addColorStop(1, night ? '#1a2029' : '#2f3f50'); }
        x.fillStyle = 'rgba(20,20,22,0.6)'; x.fillRect(px - 4, py - 4, 84, 80);
        x.fillStyle = g; x.fillRect(px, py, 76, 72);
        x.fillStyle = 'rgba(25,25,28,0.65)'; x.fillRect(px + 36, py, 4, 72);
        if (!lit && r() < 0.3) { x.fillStyle = 'rgba(200,190,170,0.55)'; x.fillRect(px, py, 76, 24 + r() * 26); }  // cortina
        x.fillStyle = 'rgba(225,225,225,0.3)'; x.fillRect(px - 6, py + 76, 88, 4);
      }
    }
    // manchas de chuva
    for (let i = 0; i < 26; i++) {
      const px = r() * w, py = r() * h * 0.8, ln = 30 + r() * 110;
      const g = x.createLinearGradient(0, py, 0, py + ln);
      g.addColorStop(0, 'rgba(0,0,0,0.13)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(px, py, 3 + r() * 10, ln);
    }
  });
}

// térreo de loja: quatro fachadas seguidas, com nomes inventados
function shopfrontTex(night) {
  return tex(1024, 128, (x, w, h) => {
    const shops = [['PADARIA PÃO QUENTE', '#b5651d', '#fff3d6'], ['FARMÁCIA VIDA', '#0f8a5f', '#ffffff'], ['BAR DO ZECA', '#8c1c13', '#ffd166'], ['LAVANDERIA BOLHA', '#2f6fd1', '#ffffff']];
    shops.forEach(([n, c, fg], i) => {
      const px = i * w / 4, sw = w / 4;
      x.fillStyle = '#2b2c30'; x.fillRect(px, 0, sw, h);
      x.fillStyle = c; x.fillRect(px + 3, 4, sw - 6, 30);
      x.fillStyle = fg; x.font = '900 19px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(n, px + sw / 2, 20, sw - 18);
      // vitrine e porta
      const g = x.createLinearGradient(0, 38, 0, h);
      if (night) { g.addColorStop(0, '#ffe2a8'); g.addColorStop(1, '#c58b48'); } else { g.addColorStop(0, '#7c95a8'); g.addColorStop(1, '#39485a'); }
      x.fillStyle = g; x.fillRect(px + 10, 40, sw * 0.62, h - 50);
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(px + sw * 0.7, 40, sw * 0.24, h - 42);
      x.fillStyle = 'rgba(255,255,255,0.14)';
      x.beginPath(); x.moveTo(px + 20, h - 10); x.lineTo(px + 60, 40); x.lineTo(px + 84, 40); x.lineTo(px + 44, h - 10); x.fill();
      x.fillStyle = '#17181c'; x.fillRect(px + 10, h - 12, sw - 20, 12);
    });
  });
}

const plasterTex = (color, seed) => tex(256, 256, (x, w, h) => {
  const r = seeded(seed);
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 1800, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.06)'], r, 1, 6);
  for (let i = 0; i < 8; i++) {
    const px = r() * w, py = r() * h, ln = 20 + r() * 80;
    const g = x.createLinearGradient(0, py, 0, py + ln);
    g.addColorStop(0, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px, py, 3 + r() * 8, ln);
  }
});

// casinha colorida: janela com grade, porta e reboco gasto na parte de baixo
const houseTex = (color, seed) => tex(512, 256, (x, w, h) => {
  const r = seeded(seed);
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 2200, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.07)'], r, 1, 6);
  x.fillStyle = 'rgba(70,60,50,0.28)'; x.fillRect(0, h - 26, w, 26);
  for (const px of [60, 330]) {
    x.fillStyle = '#efe8da'; x.fillRect(px - 5, 50, 110, 92);
    x.fillStyle = '#2d3a46'; x.fillRect(px, 55, 100, 82);
    x.strokeStyle = 'rgba(30,30,30,0.85)'; x.lineWidth = 4;
    for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(px + i * 25, 55); x.lineTo(px + i * 25, 137); x.moveTo(px, 55 + i * 20); x.lineTo(px + 100, 55 + i * 20); x.stroke(); }
  }
  x.fillStyle = '#5b3a23'; x.fillRect(214, 70, 76, h - 70);
  x.fillStyle = '#c9a13a'; x.fillRect(274, 158, 8, 8);
  // pichação de bairro, só com formas abstratas
  x.strokeStyle = ['#1f6feb', '#e0533c', '#111'][seed % 3]; x.lineWidth = 7; x.lineCap = 'round';
  x.beginPath(); x.moveTo(20 + r() * 30, h - 60); x.bezierCurveTo(60, h - 100, 100, h - 20, 170, h - 70); x.stroke();
});

const corrugatedTex = () => tex(512, 256, (x, w, h) => {
  const r = seeded(5);
  x.fillStyle = '#767a7f'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 22) {
    const g = x.createLinearGradient(i, 0, i + 22, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
    x.fillStyle = g; x.fillRect(i, 0, 22, h);
  }
  for (let i = 0; i < 60; i++) {
    const px = r() * w, py = r() * h, ln = 30 + r() * 120;
    const g = x.createLinearGradient(0, py, 0, py + ln);
    g.addColorStop(0, 'rgba(110,62,28,0.6)'); g.addColorStop(1, 'rgba(110,62,28,0)');
    x.fillStyle = g; x.fillRect(px, py, 3 + r() * 14, ln);
  }
});

const concreteTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(17);
  x.fillStyle = '#9b9a93'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 5000, ['#8a8982', '#a9a8a1', '#7f7e77', '#b3b2aa'], r, 1, 3);
});

const barrierTex = () => tex(256, 128, (x, w, h) => {
  const r = seeded(37);
  x.fillStyle = '#b5b3ab'; x.fillRect(0, 0, w, h);
  speckle(x, w, h, 1600, ['#a3a199', '#c2c0b8'], r, 1, 3);
  x.fillStyle = '#d6a724';
  for (let i = -1; i < 6; i += 2) { x.beginPath(); x.moveTo(i * 42, h); x.lineTo(i * 42 + 42, 60); x.lineTo(i * 42 + 84, 60); x.lineTo(i * 42 + 42, h); x.fill(); }
});

const crateTex = () => tex(256, 256, (x, w, h) => {
  const r = seeded(23);
  x.fillStyle = '#9b7443'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 42) { x.fillStyle = i % 84 ? '#a17a48' : '#8e6a3c'; x.fillRect(0, i, w, 40); x.fillStyle = 'rgba(40,24,10,0.6)'; x.fillRect(0, i + 40, w, 2); }
  speckle(x, w, h, 1200, ['rgba(60,38,14,0.25)', 'rgba(190,150,100,0.2)'], r, 1, 7);
  x.strokeStyle = '#5e4322'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16);
});

const containerTex = color => tex(512, 256, (x, w, h) => {
  x.fillStyle = color; x.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 16) { x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(i, 0, 5, h); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(i + 7, 0, 3, h); }
  x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, 0, w, 12); x.fillRect(0, h - 14, w, 14);
  x.font = '900 32px Arial'; x.fillStyle = 'rgba(255,255,255,0.7)'; x.fillText('TRANSLOG', 40, 64);
});

const fenceTex = () => {
  const t = tex(256, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(200,205,212,0.85)'; x.lineWidth = 2;
    for (let i = -h; i < w; i += 18) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); }
    x.fillStyle = '#6c7076'; x.fillRect(0, 0, w, 7); x.fillRect(0, h - 7, w, 7);
  });
  return t;
};

const courtTex = () => tex(1024, 614, (x, w, h) => {
  x.fillStyle = '#b6543a'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#2f7a56'; x.fillRect(40, 40, w - 80, h - 80);
  x.strokeStyle = '#f4f1e6'; x.lineWidth = 7;
  x.strokeRect(40, 40, w - 80, h - 80);
  x.beginPath(); x.moveTo(w / 2, 40); x.lineTo(w / 2, h - 40); x.stroke();
  x.beginPath(); x.arc(w / 2, h / 2, 90, 0, 7); x.stroke();
  x.strokeRect(40, h / 2 - 130, 120, 260);
  x.strokeRect(w - 160, h / 2 - 130, 120, 260);
}, false);

const billboardTex = (a, b, c1, c2) => tex(512, 200, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff'; x.font = '900 58px Arial'; x.textAlign = 'center'; x.fillText(a, w / 2, 92, w - 30);
  x.font = '700 26px Arial'; x.fillText(b, w / 2, 140, w - 30);
}, false);

const skyTex = cols => tex(16, 512, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, cols[0]); g.addColorStop(0.3, cols[1]); g.addColorStop(0.46, cols[2]); g.addColorStop(0.505, cols[3]); g.addColorStop(0.53, cols[4]); g.addColorStop(1, cols[5]);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}, false);

const glowTex = () => tex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}, false);

// ---------------------------------------------------------------- geometria
// uv > 0: a textura repete a cada "uv" metros. front: repete na horizontal e ocupa a altura toda
function box(w, h, d, x, y, z, uv = 0, ry = 0, front = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const a = g.attributes.uv;
  if (front) {
    const size = [d, d, 0, 0, w, w];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) a.setXY(i, 0, 0.98);
      else a.setX(i, a.getX(i) * size[f] / front);
    }
  } else if (uv) {
    const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; a.setXY(i, a.getX(i) * size[f][0] / uv, a.getY(i) * size[f][1] / uv); }
  }
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
function cyl(r0, r1, h, x, y, z, seg = 12, rz = 0, rx = 0) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg);
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
const rot = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [x * c + z * s, -x * s + z * c]; };

export function buildTiroWorld(map, q) {
  const root = new THREE.Group();
  const T = map.theme;
  const night = !!T.night;
  const hemi = new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2]);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(T.sun[0], T.sun[1]);
  sun.position.set(...T.sun[2]);
  root.add(sun, sun.target);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    const c = sun.shadow.camera;
    c.left = -52; c.right = 52; c.top = 52; c.bottom = -52; c.near = 1; c.far = 130;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
  }
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(T.sky), side: THREE.BackSide, fog: false, depthWrite: false }));
  root.add(sky);
  const glow = glowTex();
  if (T.sunSprite) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffe6c0', blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true }));
    s.position.set(...T.sunSprite);
    s.scale.set(120, 120, 1);
    root.add(s);
  }
  if (night) {
    const rs = seeded(3), pts = [];
    for (let i = 0; i < 500; i++) {
      const a = rs() * Math.PI * 2, e = rs() * 1.2 + 0.15, d = 250;
      pts.push(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    root.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1, sizeAttenuation: false, fog: false, depthWrite: false })));
  }

  // materiais agrupados: cada chave vira uma única malha
  const lam = o => new THREE.MeshLambertMaterial(o);
  const groups = new Map();
  const mats = {};
  const put = (key, geo) => { if (!groups.has(key)) groups.set(key, []); groups.get(key).push(geo); };
  const color = c => (mats['k' + c] ||= lam({ color: c }));
  const def = {
    asphalt: () => lam({ map: asphaltTex() }), walk: () => lam({ map: sidewalkTex() }), lot: () => lam({ map: dirtLotTex() }),
    conc: () => lam({ map: concreteTex() }), crate: () => lam({ map: crateTex() }), metal: () => lam({ color: '#5f6469' }), dark: () => lam({ color: '#1d1f22' }),
    glass: () => lam({ color: night ? '#2a3442' : '#22303c', emissive: night ? '#0e1420' : '#000000' }), tire: () => lam({ color: '#17181a' }), line: () => lam({ color: '#e8e4d6' }), yellow: () => lam({ color: '#e0b531' }),
    corr: () => lam({ map: corrugatedTex() }), barrier: () => lam({ map: barrierTex() }), wood: () => lam({ color: '#6b4a2b' }), green: () => lam({ color: '#2f6b45' }), leaf: () => lam({ color: night ? '#1d3a26' : '#4d8a45' }), trunk: () => lam({ color: '#5b4331' }),
    lamp: () => new THREE.MeshBasicMaterial({ color: night ? '#ffe2a8' : '#d9d3c4' }), tail: () => new THREE.MeshBasicMaterial({ color: night ? '#ff3b3b' : '#a32222' }), head: () => new THREE.MeshBasicMaterial({ color: night ? '#fff6d8' : '#e8e4d0' }),
    water: () => lam({ color: '#2e6fb5' }), front: () => lam({ map: shopfrontTex(night), emissive: night ? '#ffffff' : '#000000', emissiveMap: null, emissiveIntensity: 0 }),
  };
  const need = k => (mats[k] ||= def[k] ? def[k]() : null);

  // ---- chão, ruas e calçadas
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), lam({ map: (() => { const t = dirtLotTex(); t.repeat.set(40, 40); return t; })() }));
  ground.receiveShadow = true;
  root.add(ground);
  const flat = (x0, z0, x1, z1, y = 0.01) => box(x1 - x0, 0.02, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, 7);
  for (const [x0, z0, x1, z1, dir] of map.roads || []) {
    put('asphalt', flat(x0, z0, x1, z1));
    // faixas pintadas no meio da rua
    const L = dir === 'x' ? x1 - x0 : z1 - z0;
    for (let i = 0; i < L; i += 5.5) {
      const a = (dir === 'x' ? x0 : z0) + i + 1.2;
      if (dir === 'x') { if (Math.abs(a + 1.5) > 7) put('line', box(3, 0.02, 0.2, a + 1.5, 0.03, (z0 + z1) / 2)); }
      else if (Math.abs(a + 1.5) > 7) put('line', box(0.2, 0.02, 3, (x0 + x1) / 2, 0.03, a + 1.5));
    }
    // bordas e faixa de pedestre
    if (dir === 'x') { put('yellow', box(x1 - x0, 0.02, 0.14, (x0 + x1) / 2, 0.028, z0 + 0.3)); put('yellow', box(x1 - x0, 0.02, 0.14, (x0 + x1) / 2, 0.028, z1 - 0.3)); }
    else { put('yellow', box(0.14, 0.02, z1 - z0, x0 + 0.3, 0.028, (z0 + z1) / 2)); put('yellow', box(0.14, 0.02, z1 - z0, x1 - 0.3, 0.028, (z0 + z1) / 2)); }
  }
  if (map.id !== 'ladeira') {
    for (const s of [-1, 1]) for (let i = -5; i <= 5; i += 2) {
      put('line', box(1, 0.02, 2.4, i, 0.032, s * 8));
      put('line', box(2.4, 0.02, 1, s * 8, 0.032, i));
    }
  }
  for (const [x0, z0, x1, z1] of map.walks || []) {
    const g = box(x1 - x0, 0.05, z1 - z0, (x0 + x1) / 2, 0.025, (z0 + z1) / 2, 2);
    put('walk', g);
  }
  for (const [x0, z0, x1, z1] of map.lots || []) {
    put('lot', flat(x0, z0, x1, z1, 0.015));
    if (map.id === 'cruzamento') for (let x = x0 + 2; x < x1 - 2; x += 5) { put('line', box(0.14, 0.02, 5.2, x, 0.03, z0 < 0 ? -16 : 16)); put('line', box(0.14, 0.02, 5.2, x, 0.03, z0 < 0 ? -28 : 28)); }
  }
  if (map.id === 'ladeira') {
    // calçamento de pedra nas vielas
    const t = sidewalkTex();
    mats.stone = lam({ map: t, color: '#c9bfae' });
    put('stone', box(map.half * 2, 0.02, map.half * 2, 0, 0.005, 0, 3));
  }

  // ---- peças do mapa
  const rs = seeded(77);
  let texSeed = 31;
  const facadeKey = c => {
    const k = 'F' + c;
    if (!mats[k]) mats[k] = lam({ map: facadeTex(c, night, texSeed++), emissive: night ? '#332211' : '#000000' });
    return k;
  };
  const plasterKey = c => { const k = 'P' + c; if (!mats[k]) mats[k] = lam({ map: plasterTex(c, texSeed++) }); return k; };
  const houseKey = c => { const k = 'H' + c; if (!mats[k]) mats[k] = lam({ map: houseTex(c, texSeed++) }); return k; };
  const contKey = c => { const k = 'C' + c; if (!mats[k]) mats[k] = lam({ map: containerTex(c) }); return k; };
  const carKey = c => { color(c); return 'k' + c; };

  // carro de passeio, com rodas, vidros e faróis
  const car = (b, ry) => {
    const k = carKey(b.color);
    const at = (x, y, z) => { const [dx, dz] = rot(x, z, ry); return [b.x + dx, y, b.z + dz]; };
    put(k, box(4.2, 0.62, 1.9, ...at(0, 0.62, 0), 0, ry));
    put(k, box(2.1, 0.46, 1.68, ...at(-0.2, 1.09, 0), 0, ry));
    put('glass', box(2.16, 0.32, 1.58, ...at(-0.2, 1.09, 0), 0, ry));
    put('dark', box(4.24, 0.14, 1.94, ...at(0, 0.34, 0), 0, ry));
    for (const s of [-1, 1]) {
      put('head', box(0.05, 0.14, 0.4, ...at(2.11, 0.68, s * 0.62), 0, ry));
      put('tail', box(0.05, 0.14, 0.4, ...at(-2.11, 0.68, s * 0.62), 0, ry));
    }
    for (const [ax, az] of [[1.25, 0.88], [-1.25, 0.88], [1.25, -0.88], [-1.25, -0.88]]) {
      const [x, y, z] = at(ax, 0.32, az);
      const w = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
      w.rotateX(Math.PI / 2);
      w.rotateY(ry);
      w.translate(x, y, z);
      put('tire', w);
    }
  };

  const tall = (b, ry, L, W, H, cabLen, cargoKey) => {
    const at = (x, y, z) => { const [dx, dz] = rot(x, z, ry); return [b.x + dx, y, b.z + dz]; };
    put(cargoKey, box(L - cabLen, H - 0.5, W, ...at(-cabLen / 2, 0.5 + (H - 0.5) / 2, 0), 0, ry));
    const k = carKey(b.color);
    put(k, box(cabLen, H * 0.72, W, ...at(L / 2 - cabLen / 2, 0.5 + H * 0.36, 0), 0, ry));
    put('glass', box(cabLen * 0.5, H * 0.26, W + 0.02, ...at(L / 2 - cabLen * 0.35, 0.5 + H * 0.52, 0), 0, ry));
    put('glass', box(0.04, H * 0.26, W * 0.86, ...at(L / 2 + 0.01, 0.5 + H * 0.52, 0), 0, ry));
    put('dark', box(L + 0.04, 0.3, W + 0.04, ...at(0, 0.42, 0), 0, ry));
    for (const az of [W / 2 - 0.1, -W / 2 + 0.1]) for (const ax of [L / 2 - 0.9, -L / 2 + 1.1]) {
      const [x, y, z] = at(ax, 0.42, az);
      const w = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10);
      w.rotateX(Math.PI / 2);
      w.rotateY(ry);
      w.translate(x, y, z);
      put('tire', w);
    }
  };

  for (const b of map.boxes) {
    const mid = b.y + b.h / 2;
    switch (b.kind) {
      case 'edge': put(facadeKey('#6f7076'), box(b.w, b.h, b.d, b.x, mid, b.z, 12)); need('front'); put('front', box(b.w + 0.04, 3, b.d + 0.04, b.x, 1.5, b.z, 0, 0, 16)); break;
      case 'bldg': {
        put(facadeKey(b.color), box(b.w, b.h, b.d, b.x, mid, b.z, 12));
        need('front');
        put('front', box(b.w + 0.05, 3.1, b.d + 0.05, b.x, 1.55, b.z, 0, 0, 16));
        put('conc', box(b.w + 0.5, 0.35, b.d + 0.5, b.x, b.y1 + 0.17, b.z, 3));
        if (q.props) {
          put('metal', box(1.6, 1, 1.1, b.x - b.w / 4, b.y1 + 0.84, b.z + b.d / 5));
          put('metal', box(1.1, 0.8, 1.6, b.x + b.w / 4, b.y1 + 0.74, b.z - b.d / 5));
          put('dark', cyl(0.1, 0.1, 2.2, b.x, b.y1 + 1.4, b.z, 6));
        }
        break;
      }
      case 'rwall': {
        const key = b.style === 'shed' ? 'corr' : plasterKey(b.color);
        if (b.style === 'shed') need('corr');
        put(key, box(b.w, b.h, b.d, b.x, mid, b.z, 4));
        if (!b.lintel && b.style !== 'shed') put('dark', box(b.w + 0.02, 0.1, b.d + 0.02, b.x, 0.05, b.z));
        break;
      }
      case 'slab': put('conc', box(b.w + 0.2, b.h, b.d + 0.2, b.x, mid, b.z, 3)); put('dark', box(b.w + 0.26, 0.08, b.d + 0.26, b.x, b.y1 + 0.03, b.z)); break;
      case 'step': put('conc', box(b.w, b.h, b.d, b.x, mid, b.z, 3)); put('yellow', box(b.w, 0.02, 0.05, b.x, b.y1 + 0.005, b.z)); break;
      case 'counter': put(carKey(b.color || '#6b4a2b'), box(b.w, b.h, b.d, b.x, mid, b.z)); put('metal', box(b.w + 0.08, 0.05, b.d + 0.08, b.x, b.y1 + 0.02, b.z)); break;
      case 'shelf': {
        put('metal', box(b.w, b.h, b.d, b.x, mid, b.z));
        const rr = seeded(Math.abs(b.x * 13 + b.z * 7) + 11 | 0);
        const horiz = b.w >= b.d;
        for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) {
          const c = ['#c0392b', '#2471a3', '#e0b531', '#1e8449', '#e9e4d6'][(rr() * 5) | 0];
          const a = -0.42 + i * 0.17, y = 0.3 + l * (b.h / 3);
          const px = horiz ? b.x + a * b.w : b.x, pz = horiz ? b.z : b.z + a * b.d;
          put(carKey(c), box(horiz ? b.w * 0.13 : b.w + 0.04, 0.26, horiz ? b.d + 0.04 : b.d * 0.13, px, y, pz));
        }
        break;
      }
      case 'dumpster': {
        need('green');
        put('green', box(b.w, b.h - 0.2, b.d, b.x, 0.2 + (b.h - 0.2) / 2, b.z));
        put('dark', box(b.w + 0.1, 0.08, b.d + 0.1, b.x, b.y1 + 0.02, b.z));
        put('tire', box(b.w * 0.9, 0.2, b.d * 0.9, b.x, 0.1, b.z));
        break;
      }
      case 'crate': need('crate'); put('crate', box(b.w, b.h, b.d, b.x, mid, b.z)); break;
      case 'barrier': need('barrier'); put('barrier', box(b.w, b.h * 0.8, b.d, b.x, b.h * 0.4, b.z, 2)); put('conc', box(b.w, b.h * 0.2, b.d * 0.55, b.x, b.h * 0.9, b.z, 3)); break;
      case 'planter': {
        put('conc', box(b.w, b.h, b.d, b.x, mid, b.z, 3));
        if (q.props) {
          put('trunk', cyl(0.11, 0.15, 2.6, b.x, b.h + 1.3, b.z, 7));
          const g = new THREE.IcosahedronGeometry(1.5, 1);
          g.scale(1, 0.85, 1);
          g.translate(b.x, b.h + 3.5, b.z);
          put('leaf', g);
        }
        break;
      }
      case 'car': car(b, (b.rotated ? Math.PI / 2 : 0) + (b.turned ? Math.PI : 0)); break;
      case 'van': { const ry = (b.rotated ? Math.PI / 2 : 0) + (b.turned ? Math.PI : 0); const key = carKey(b.color); tall(b, ry, 4.8, 2.1, 2.1, 1.3, key); break; }
      case 'truck': { const ry = (b.rotated ? Math.PI / 2 : 0) + (b.turned ? Math.PI : 0); need('corr'); tall(b, ry, 7.5, 2.6, 3.2, 1.8, 'corr'); break; }
      case 'bus': {
        const ry = (b.rotated ? Math.PI / 2 : 0) + (b.turned ? Math.PI : 0);
        const k = carKey(b.color);
        const at = (x, y, z) => { const [dx, dz] = rot(x, z, ry); return [b.x + dx, y, b.z + dz]; };
        put(k, box(9.5, 2.5, 2.6, ...at(0, 1.75, 0), 0, ry));
        put('glass', box(8.9, 0.9, 2.64, ...at(0, 2.3, 0), 0, ry));
        put('glass', box(0.04, 1.1, 2.3, ...at(4.76, 2.2, 0), 0, ry));
        put(carKey('#f2efe6'), box(9.52, 0.3, 2.62, ...at(0, 1.45, 0), 0, ry));
        put('dark', box(9.54, 0.45, 2.64, ...at(0, 0.62, 0), 0, ry));
        for (const az of [1.2, -1.2]) for (const ax of [3, -3]) {
          const [x, y, z] = at(ax, 0.48, az);
          const w = new THREE.CylinderGeometry(0.48, 0.48, 0.3, 10);
          w.rotateX(Math.PI / 2);
          w.rotateY(ry);
          w.translate(x, y, z);
          put('tire', w);
        }
        break;
      }
      case 'moto': {
        put(carKey(b.color), box(0.24, 0.45, 1.3, b.x, 0.68, b.z));
        put('dark', box(0.2, 0.14, 0.7, b.x, 0.96, b.z - 0.2));
        put('metal', box(0.6, 0.05, 0.05, b.x, 1.04, b.z + 0.55));
        for (const s of [-1, 1]) put('tire', cyl(0.3, 0.3, 0.1, b.x, 0.3, b.z + s * 0.68, 12, Math.PI / 2));
        break;
      }
      case 'booth': case 'kiosk': {
        put(plasterKey('#e9e4d6'), box(b.w, b.h, b.d, b.x, mid, b.z, 3));
        put(carKey(b.color), box(b.w + 0.5, 0.22, b.d + 0.5, b.x, b.y1 + 0.11, b.z));
        put('glass', box(b.w + 0.02, 0.8, b.d * 0.6, b.x, 1.5, b.z));
        put('glass', box(b.w * 0.6, 0.8, b.d + 0.02, b.x, 1.5, b.z));
        break;
      }
      case 'fence': {
        mats.fence ||= new THREE.MeshLambertMaterial({ map: fenceTex(), transparent: true, alphaTest: 0.25, side: THREE.DoubleSide });
        put('fence', box(b.w, b.h, Math.min(b.d, 0.04) || 0.04, b.x, mid, b.z, 2));
        const horiz = b.w > b.d;
        const n = Math.max(1, Math.round((horiz ? b.w : b.d) / 3));
        for (let i = 0; i <= n; i++) {
          const a = -0.5 + i / n;
          put('metal', box(0.1, b.h, 0.1, b.x + (horiz ? a * b.w : 0), mid, b.z + (horiz ? 0 : a * b.d)));
        }
        break;
      }
      case 'deck': {
        put('conc', box(b.w, b.h, b.d, b.x, mid, b.z, 3));
        put('asphalt', box(b.w - 0.1, 0.02, b.d, b.x, b.y1 + 0.005, b.z, 7));
        for (let z = -24; z < 24; z += 5.5) put('line', box(0.2, 0.02, 3, b.x, b.y1 + 0.02, z + 1.2));
        break;
      }
      case 'pillar': put('conc', box(b.w, b.h, b.d, b.x, mid, b.z, 3)); break;
      case 'rail': put('metal', box(b.w, 0.12, b.d, b.x, b.y1 - 0.06, b.z)); put('barrier', box(b.w * 0.9 || 0.2, b.h * 0.72, b.d * 0.9 || 0.2, b.x, b.y + b.h * 0.36, b.z, 2)); need('barrier'); break;
      case 'cont': {
        const k = contKey(b.color);
        put(k, box(b.w, b.h, b.d, b.x, mid, b.z));
        const hx = b.w / 2 - 0.06, hz = b.d / 2 - 0.06;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('dark', box(0.14, b.h + 0.02, 0.14, b.x + sx * hx, mid, b.z + sz * hz));
        break;
      }
      case 'barrel': put(rs() < 0.5 ? carKey('#2d5f86') : carKey('#a33d23'), cyl(0.31, 0.31, b.h, b.x, b.h / 2, b.z, 12)); put('dark', cyl(0.325, 0.325, 0.04, b.x, 0.32, b.z, 12)); put('dark', cyl(0.325, 0.325, 0.04, b.x, 0.66, b.z, 12)); break;
      case 'house': {
        const k = houseKey(b.color);
        const fl = Math.max(1, b.floors || 1);
        // um andar por vez, para janelas e portas ficarem do tamanho certo
        for (let i = 0; i < fl; i++) put(k, box(b.w, b.h / fl, b.d, b.x, (i + 0.5) * b.h / fl, b.z, 0, 0, 6));
        put('conc', box(b.w + 0.3, 0.14, b.d + 0.3, b.x, b.y1 + 0.02, b.z, 3));
        if (fl > 1) put('dark', box(b.w + 0.04, 0.08, b.d + 0.04, b.x, b.h / fl, b.z));
        break;
      }
      case 'tank': need('water'); put('water', cyl(b.w / 2, b.w / 2.3, b.h, b.x, mid, b.z, 14)); put('dark', cyl(b.w / 2 + 0.02, b.w / 2 + 0.02, 0.06, b.x, b.y1, b.z, 14)); break;
      case 'lowwall': {
        const k = plasterKey(b.color);
        put(k, box(b.w, b.h, b.d, b.x, mid, b.z, 3));
        put('conc', box(b.w + 0.06, 0.06, b.d + 0.06, b.x, b.y1, b.z, 3));
        break;
      }
      case 'court': {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d).rotateX(-Math.PI / 2), lam({ map: courtTex() }));
        m.position.set(b.x, 0.035, b.z);
        m.receiveShadow = true;
        root.add(m);
        break;
      }
      case 'goal': {
        const sign = b.x > 0 ? 1 : -1;
        const white = carKey('#f2efe6');
        put(white, box(0.1, 2.4, 0.1, b.x, 1.2, b.z - 1.6));
        put(white, box(0.1, 2.4, 0.1, b.x, 1.2, b.z + 1.6));
        put(white, box(0.1, 0.1, 3.3, b.x, 2.4, b.z));
        void sign;
        break;
      }
    }
  }

  // ---- postes e luz deles no chão
  const pool = new THREE.MeshBasicMaterial({ map: glow, color: night ? '#ffbf6e' : '#fff0d0', transparent: true, opacity: night ? 0.55 : 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const [x, z] of map.lamps || []) {
    const dirX = Math.abs(x) > Math.abs(z) ? 0 : -Math.sign(x), dirZ = dirX ? 0 : -Math.sign(z);
    put('metal', cyl(0.07, 0.1, 7, x, 3.5, z, 8));
    put('metal', box(dirX ? 1.5 : 0.08, 0.08, dirX ? 0.08 : 1.5, x + dirX * 0.7, 7, z + dirZ * 0.7));
    need('lamp');
    put('lamp', box(0.5, 0.1, 0.5, x + dirX * 1.4, 6.92, z + dirZ * 1.4));
    if (night) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), pool);
      m.position.set(x + dirX * 1.4, 0.05, z + dirZ * 1.4);
      root.add(m);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffcf8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.position.set(x + dirX * 1.4, 6.85, z + dirZ * 1.4);
      s.scale.set(2.4, 2.4, 1);
      root.add(s);
    }
  }

  // ---- fios entre os postes da Ladeira, propaganda e cidade ao longe
  if (q.props) {
    if (map.wires) {
      const L = map.lamps;
      for (let i = 0; i < L.length; i++) {
        const [ax, az] = L[i], [bx, bz] = L[(i + 2) % L.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len > 40) continue;
        const g = new THREE.BoxGeometry(0.03, 0.03, len);
        g.rotateY(Math.atan2(bx - ax, bz - az));
        g.translate((ax + bx) / 2, 6.4, (az + bz) / 2);
        need('dark');
        put('dark', g);
      }
    }
    const adds = map.id === 'cruzamento' ? [[14, 22, 'CAFÉ DA ESQUINA', 'o melhor da cidade', '#6b3a1e', '#c9843a'], [-14, -22, 'REFRI GELADO', 'dois por um', '#c0271a', '#ff8a3c']] : map.id === 'viaduto' ? [[23, -11, 'VIAÇÃO EXPRESSA', 'só hoje', '#1f6feb', '#7a2bd6'], [-23, 11, 'BANCO DO BAIRRO', 'conta sem tarifa', '#0f8a5f', '#14496b']] : [];
    for (const [x, z, a, s, c1, c2] of adds) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.1), new THREE.MeshBasicMaterial({ map: billboardTex(a, s, c1, c2), side: THREE.DoubleSide }));
      m.position.set(x, 10.5, z);
      root.add(m);
      put('metal', box(0.25, 9, 0.25, x, 4.5, z + (z > 0 ? 0.1 : -0.1)));
    }
    const rb = seeded(9);
    for (let i = 0; i < 44; i++) {
      const a = rb() * Math.PI * 2, d = 78 + rb() * 80;
      const w = 12 + rb() * 22, h = 14 + rb() * 46;
      const c = ['#55585f', '#4a4d55', '#65605a', '#50565c'][i % 4];
      put(facadeKey(c), box(w, h, w * 0.8, Math.cos(a) * d, h / 2, Math.sin(a) * d, 12));
    }
  }

  for (const [key, list] of groups) {
    const mat = mats[key] || need(key);
    if (!mat) continue;
    const merged = mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false);
    list.forEach(g => g.dispose());
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = !!q.shadows && !mat.transparent && key !== 'line' && key !== 'yellow' && key !== 'walk' && key !== 'asphalt' && key !== 'lot' && key !== 'stone';
    m.receiveShadow = !!q.shadows;
    root.add(m);
  }
  return { root, sun, hemi, fog: [T.fog, T.fogNear, q.far] };
}

export function disposeWorld(root) {
  const seen = new Set();
  root.traverse(o => {
    if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
    const m = o.material;
    if (m && !seen.has(m)) {
      seen.add(m);
      if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.dispose(); }
      m.dispose();
    }
  });
}
