// Golaço Turbo: o desenho em 3D (estádio à noite, carros, bola gigante e efeitos). Usa só o estado do jogo,
// então serve para quem joga e para quem assiste à live.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W, L, H, GW, GH, GD, CH, BALL_R, PADS, TEAM_COLORS } from './golaco.js';

function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso || 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return t;
}

// gramado com faixas e marcações do campo
function fieldTex(big) {
  const S = big ? 2 : 1;
  return canvasTex(1024 * S, 1536 * S, (x, w, h) => {
    const r = seeded(21);
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      x.fillStyle = i % 2 ? '#2c7a3a' : '#338a43';
      x.fillRect(0, i * h / stripes, w, h / stripes + 1);
    }
    for (let i = 0; i < 26000 * S; i++) {
      x.fillStyle = ['rgba(20,70,28,0.3)', 'rgba(90,170,90,0.2)', 'rgba(14,50,20,0.28)'][(r() * 3) | 0];
      x.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
    }
    // áreas pintadas com a cor de cada time
    const ks = w / (W * 2), kz = h / (L * 2);
    const zOf = z => (z + L) * kz, xOf = v => (v + W) * ks;
    const area = (z0, z1, c) => { x.fillStyle = c; x.fillRect(xOf(-GW - 7), zOf(z0), (GW + 7) * 2 * ks, zOf(z1) - zOf(z0)); };
    area(-L, -L + 18, 'rgba(53,208,127,0.2)');
    area(L - 18, L, 'rgba(178,107,255,0.22)');
    // linhas, acompanhando os cantos cortados da parede
    x.strokeStyle = 'rgba(245,250,240,0.88)';
    x.lineWidth = 5 * S;
    const m = 1.2;
    x.beginPath();
    [[-W + CH, -L + m], [W - CH, -L + m], [W - m, -L + CH], [W - m, L - CH], [W - CH, L - m], [-W + CH, L - m], [-W + m, L - CH], [-W + m, -L + CH]].forEach(([px, pz], i) => x[i ? 'lineTo' : 'moveTo'](xOf(px), zOf(pz)));
    x.closePath();
    x.stroke();
    x.beginPath(); x.moveTo(xOf(-W + m), zOf(0)); x.lineTo(xOf(W - m), zOf(0)); x.stroke();
    x.beginPath(); x.arc(xOf(0), zOf(0), 11 * ks, 0, 7); x.stroke();
    x.fillStyle = 'rgba(245,250,240,0.9)';
    x.beginPath(); x.arc(xOf(0), zOf(0), 1 * ks, 0, 7); x.fill();
    for (const sz of [-1, 1]) {
      const z0 = sz * (L - m), z1 = sz * (L - 18);
      x.strokeRect(xOf(-GW - 7), zOf(Math.min(z0, z1)), (GW + 7) * 2 * ks, Math.abs(z1 - z0) * kz);
      const z2 = sz * (L - 7);
      x.strokeRect(xOf(-GW - 2), zOf(Math.min(z0, z2)), (GW + 2) * 2 * ks, Math.abs(z2 - z0) * kz);
    }
    // nome no meio do campo
    x.save();
    x.translate(xOf(0), zOf(0));
    x.rotate(Math.PI / 2);
    x.font = `900 ${84 * S}px Arial`;
    x.fillStyle = 'rgba(255,255,255,0.14)';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('GOLAÇO', 0, -2);
    x.restore();
  }, { aniso: 8 });
}

function boardTex() {
  const brands = [['TechMania', '#0d5bd1'], ['EnergiX', '#20262b'], ['NetVelox', '#006bd6'], ['Banco Nacional', '#0f6b3c'], ['PedeJá', '#d81f2a'], ['BomPreço', '#c81e1e'], ['StreamHub', '#6b2bd9'], ['AutoShow', '#a81616']];
  return canvasTex(2048, 128, (x, w, h) => {
    const bw = w / brands.length;
    brands.forEach(([n, c], i) => {
      x.fillStyle = c; x.fillRect(i * bw, 0, bw, h);
      x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(i * bw, 0, bw, h * 0.45);
      x.fillStyle = n === 'EnergiX' ? '#c6ff00' : '#fff';
      x.font = '900 44px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(n, i * bw + bw / 2, h / 2 + 2, bw - 16);
    });
  }, { repeat: [1, 1] });
}

// arquibancada cheia: pontinhos coloridos em fileiras
function crowdTex() {
  return canvasTex(1024, 512, (x, w, h) => {
    const r = seeded(99);
    x.fillStyle = '#14161d'; x.fillRect(0, 0, w, h);
    const COL = ['#e9e4d6', '#d03b3b', '#2d6ed1', '#35d07f', '#b26bff', '#f2c230', '#30343b', '#6d7480', '#ffffff', '#e27b2f'];
    for (let row = 0; row < 26; row++) {
      for (let i = 0; i < 90; i++) {
        if (r() < 0.1) continue;
        const px = i * w / 90 + r() * 5, py = row * h / 26 + r() * 4;
        x.fillStyle = COL[(r() * COL.length) | 0];
        x.fillRect(px, py + 5, 8, 10);
        x.fillStyle = ['#e0ac69', '#c68642', '#8d5524', '#f1c27d'][(r() * 4) | 0];
        x.fillRect(px + 1.5, py, 5, 5);
      }
    }
  }, { repeat: [1, 1] });
}

function netTex() {
  return canvasTex(128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(240,244,250,0.75)'; x.lineWidth = 2.4;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.stroke();
      x.beginPath(); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke();
    }
  }, { repeat: [8, 4] });
}

function ballTex() {
  return canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#f5f4ec'; x.fillRect(0, 0, w, h);
    const hex = (cx, cy, r, c) => {
      x.fillStyle = c; x.beginPath();
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.86); }
      x.closePath(); x.fill();
    };
    // gomos alternados: bola de várzea verde, amarela e preta
    const cols = ['#1e8f4e', '#f2c230', '#22252b', '#1e8f4e', '#22252b', '#f2c230'];
    let k = 0;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 8; i++) {
        const cx = (i + (row % 2 ? 0.5 : 0)) * w / 8, cy = (row + 0.5) * h / 5;
        hex(cx, cy, 44, cols[k++ % cols.length]);
        if (cx < 60) hex(cx + w, cy, 44, cols[(k - 1) % cols.length]);
      }
    }
    x.strokeStyle = 'rgba(30,30,34,0.35)'; x.lineWidth = 3;
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * w / 16, 0); x.lineTo(i * w / 16 + 18, h); x.stroke(); }
  }, { aniso: 8 });
}

const glowTex = () => canvasTex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const shadowTex = () => canvasTex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.7, 'rgba(0,0,0,0.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});

// degrau da arquibancada: a textura repete, para cada torcedor ter o tamanho de uma pessoa
function crowdBox(w, h, d, x, y, z, seed) {
  const g = new THREE.BoxGeometry(w, h, d);
  const a = g.attributes.uv;
  const size = [d, d, w, w, w, w];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      a.setXY(i, a.getX(i) * size[f] / 72 + seed * 0.37, a.getY(i) * 0.14 + (seed * 0.17) % 0.86);
    }
  }
  g.translate(x, y, z);
  return g.toNonIndexed();
}

function teamScreen(name, color) {
  return canvasTex(512, 96, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#0a0d14'); g.addColorStop(0.5, color); g.addColorStop(1, '#0a0d14');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,0.2)';
    for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 1);
    x.font = '900 52px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    x.fillText(name, w / 2, h / 2 + 3);
  });
}

function box(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g.toNonIndexed();
}

// contorno do campo, com os quatro cantos cortados
const OUTLINE = [[-W + CH, -L], [W - CH, -L], [W, -L + CH], [W, L - CH], [W - CH, L], [-W + CH, L], [-W, L - CH], [-W, -L + CH]];

// direção "para fora do campo" de um trecho de parede
function wallOut(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
  let nx = dz / len, nz = -dx / len;
  if (nx * (x0 + x1) + nz * (z0 + z1) < 0) { nx = -nx; nz = -nz; }
  return [nx, nz];
}

// trecho de parede de (x0,z0) até (x1,z1): a face de dentro fica sobre a linha, a espessura vai para fora
function wallBox(x0, z0, x1, z1, t, y0, y1, tile = false) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
  const [nx, nz] = wallOut(x0, z0, x1, z1);
  const g = new THREE.BoxGeometry(len, y1 - y0, t);
  if (tile) {
    // a publicidade repete conforme o tamanho do trecho, em vez de esticar; topo e pontas ficam numa cor só
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 4 || f === 5) uv.setX(i, uv.getX(i) * len / 72 + (Math.abs(x0) + Math.abs(z0)) * 0.013);
      else uv.setXY(i, 0.5, 0.02);
    }
  }
  g.rotateY(Math.atan2(-dz, dx));
  g.translate((x0 + x1) / 2 + nx * t / 2, (y0 + y1) / 2, (z0 + z1) / 2 + nz * t / 2);
  return g.toNonIndexed();
}

// ---------------------------------------------------------------- carro
function buildCar(team, tex) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mainC = team === 0 ? '#19a35b' : '#8a3ff0';
  const darkC = team === 0 ? '#0e6b3b' : '#5a22ad';
  const paint = new THREE.MeshLambertMaterial({ color: mainC });
  const dark = new THREE.MeshLambertMaterial({ color: darkC });
  const black = new THREE.MeshLambertMaterial({ color: '#17181c' });
  const glass = new THREE.MeshLambertMaterial({ color: '#10202c', emissive: '#0b1a24' });
  const accent = new THREE.MeshLambertMaterial({ color: '#eef1f4' });
  const light = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
  const add = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; body.add(o); return o; };
  add(2.2, 0.44, 3.8, paint, 0, 0.12, 0);                    // chassi
  add(2.26, 0.14, 3.84, black, 0, -0.1, 0);                  // saia
  add(2.05, 0.2, 1.3, paint, 0, 0.42, 1.14, 0.2);            // capô inclinado
  add(1.9, 0.52, 1.55, glass, 0, 0.62, -0.25);               // cabine
  add(1.96, 0.1, 1.5, paint, 0, 0.92, -0.28);                // teto
  add(0.28, 0.1, 3.0, accent, 0, 0.35, 0.05);                // faixa
  add(2.1, 0.08, 0.5, dark, 0, 0.9, -1.74);                  // aerofólio
  for (const s of [-1, 1]) {
    add(0.08, 0.5, 0.3, dark, s * 0.85, 0.62, -1.74);
    add(0.4, 0.12, 0.05, light, s * 0.72, 0.2, 1.91);
    add(0.46, 0.12, 0.05, tail, s * 0.72, 0.22, -1.91);
  }
  const wheels = [];
  const wg = new THREE.CylinderGeometry(0.46, 0.46, 0.4, 14);
  wg.rotateZ(Math.PI / 2);
  const hg = new THREE.CylinderGeometry(0.22, 0.22, 0.42, 8);
  hg.rotateZ(Math.PI / 2);
  const hub = new THREE.MeshLambertMaterial({ color: '#c8ccd2' });
  for (const [sx, sz] of [[-1, 1.28], [1, 1.28], [-1, -1.28], [1, -1.28]]) {
    const w = new THREE.Group();
    w.position.set(sx * 1.1, -0.14, sz);
    w.add(new THREE.Mesh(wg, black), new THREE.Mesh(hg, hub));
    body.add(w);
    wheels.push(w);
  }
  // chama do turbo
  const flames = [-0.5, 0.5].map(sx => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: '#ffb347', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.position.set(sx, 0.2, -2.3);
    s.visible = false;
    body.add(s);
    return s;
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.2), new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  shadow.rotation.x = -Math.PI / 2;
  root.userData = { body, wheels, flames, shadow, roll: 0, accent };
  return { root, shadow };
}

// ---------------------------------------------------------------- estádio
function buildStadium(scene, q, tex) {
  const groups = {};
  const put = (k, g) => { (groups[k] ||= []).push(g); };
  const lam = o => new THREE.MeshLambertMaterial(o);
  const mats = {
    board: lam({ map: boardTex() }),
    wall: lam({ color: '#1b1f27' }),
    post: lam({ color: '#f3f4f6' }),
    concrete: lam({ color: '#3a3e47' }),
    steel: lam({ color: '#2c3038' }),
    crowd: lam({ map: crowdTex(), emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 }),
    lampHead: lam({ color: '#3a3f48' }),
  };
  mats.crowd.color.set('#d9dce6');

  // gramado: exatamente o contorno das paredes, cantos cortados inclusive
  const shape = new THREE.Shape(OUTLINE.map(([x, z]) => new THREE.Vector2(x, -z)));
  const fg = new THREE.ShapeGeometry(shape);
  fg.rotateX(-Math.PI / 2);
  const fp = fg.attributes.position, fu = fg.attributes.uv;
  for (let i = 0; i < fp.count; i++) fu.setXY(i, (fp.getX(i) + W) / (W * 2), 1 - (fp.getZ(i) + L) / (L * 2));
  const field = new THREE.Mesh(fg, lam({ map: fieldTex(q.scale >= 0.85) }));
  field.receiveShadow = !!q.shadows;
  scene.add(field);
  const out = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), lam({ color: '#14181c' }));
  out.position.y = -0.05;
  scene.add(out);

  // paredes: cada trecho tem a placa de publicidade embaixo e o vidro em cima, com a face de dentro
  // exatamente onde a bola e os carros batem
  const boardH = 3.2;
  const segs = [];
  for (const s of [-1, 1]) {
    segs.push([s * W, -L + CH, s * W, L - CH]);
    for (const sz of [-1, 1]) {
      segs.push([s * GW, sz * L, s * (W - CH), sz * L]);
      segs.push([s * (W - CH), sz * L, s * W, sz * (L - CH)]);
    }
  }
  const fence = [];
  for (const [x0, z0, x1, z1] of segs) {
    put('board', wallBox(x0, z0, x1, z1, 0.4, 0, boardH, true));
    fence.push(wallBox(x0, z0, x1, z1, 0.1, boardH, H));
    put('steel', wallBox(x0, z0, x1, z1, 0.5, H - 0.22, H + 0.04));
    put('steel', wallBox(x0, z0, x1, z1, 0.46, boardH, boardH + 0.16));
    // colunas do vidro
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 12));
    for (let i = 0; i <= n; i++) {
      const k = i / n, px = x0 + (x1 - x0) * k, pz = z0 + (z1 - z0) * k;
      const out2 = wallOut(x0, z0, x1, z1);
      put('steel', box(0.26, H - boardH, 0.26, px + out2[0] * 0.1, boardH + (H - boardH) / 2, pz + out2[1] * 0.1));
    }
  }
  for (const s of [-1, 1]) {
    // em cima do gol: telão do time e vidro até o teto
    put('wall', box(GW * 2 + 0.4, 5.6, 0.4, 0, GH + 2.8, s * (L + 0.2)));
    fence.push(box(GW * 2, H - GH - 5.6, 0.1, 0, GH + 5.6 + (H - GH - 5.6) / 2, s * (L + 0.05)));
    put('steel', box(GW * 2, 0.26, 0.5, 0, H - 0.09, s * (L + 0.25)));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2 - 0.4, 5), new THREE.MeshBasicMaterial({ map: teamScreen(s < 0 ? 'TIME VERDE' : 'TIME ROXO', s < 0 ? '#159a55' : '#7d35e0') }));
    screen.position.set(0, GH + 2.9, s * (L - 0.03));
    if (s > 0) screen.rotation.y = Math.PI;
    scene.add(screen);
  }
  // vidro alto em volta (mostra que a bola não sai)
  const glassM = new THREE.MeshBasicMaterial({ color: '#9fc4ff', transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false });
  scene.add(new THREE.Mesh(mergeGeometries(fence.map(g => (g.index ? g.toNonIndexed() : g)), false), glassM));
  // teto de rede: a bola quica nele, então ele precisa aparecer
  const roofT = netTex();
  roofT.repeat.set(W / 3, L / 3);
  const roofG = new THREE.ShapeGeometry(shape);
  roofG.rotateX(-Math.PI / 2);
  const rp = roofG.attributes.position, ru = roofG.attributes.uv;
  for (let i = 0; i < rp.count; i++) ru.setXY(i, (rp.getX(i) + W) / (W * 2), (rp.getZ(i) + L) / (L * 2));
  const roof = new THREE.Mesh(roofG, new THREE.MeshBasicMaterial({ map: roofT, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  roof.position.y = H;
  scene.add(roof);

  // gols
  const postR = 0.32;
  const post = (x0, y0, z0, x1, y1, z1, key = 'post') => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(postR, postR, len, 10);
    g.lookAt?.(b);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0.01));
    g.rotateX(Math.PI / 2);
    g.applyMatrix4(m);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    put(key, g.toNonIndexed());
  };
  const netM = new THREE.MeshLambertMaterial({ map: netTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.1 });
  for (const s of [-1, 1]) {
    const z = s * L, zb = s * (L + GD);
    post(-GW, 0, z, -GW, GH, z); post(GW, 0, z, GW, GH, z); post(-GW, GH, z, GW, GH, z);
    post(-GW, GH, z, -GW, GH, zb); post(GW, GH, z, GW, GH, zb); post(-GW, GH, zb, GW, GH, zb);
    post(-GW, 0, zb, -GW, GH, zb); post(GW, 0, zb, GW, GH, zb);
    const net = [
      new THREE.PlaneGeometry(GW * 2, GH).translate(0, GH / 2, zb),
      new THREE.PlaneGeometry(GD, GH).rotateY(Math.PI / 2).translate(-GW, GH / 2, (z + zb) / 2),
      new THREE.PlaneGeometry(GD, GH).rotateY(Math.PI / 2).translate(GW, GH / 2, (z + zb) / 2),
      new THREE.PlaneGeometry(GW * 2, GD).rotateX(Math.PI / 2).translate(0, GH, (z + zb) / 2),
    ];
    scene.add(new THREE.Mesh(mergeGeometries(net, false), netM));
    // luz da cor do time atrás do gol
    const col = s < 0 ? TEAM_COLORS[0] : TEAM_COLORS[1];
    const strip = new THREE.Mesh(new THREE.BoxGeometry(GW * 2, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: col }));
    strip.position.set(0, GH + 0.2, z - s * 0.18);
    scene.add(strip);
    // chão de dentro do gol, com a cor do time por cima
    const base = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, GD).rotateX(-Math.PI / 2), lam({ color: '#2a6a38' }));
    base.position.set(0, 0.005, (z + zb) / 2);
    scene.add(base);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, GD).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    floor.position.set(0, 0.03, (z + zb) / 2);
    scene.add(floor);
  }

  // arquibancadas nos quatro lados, em degraus: cada anel fecha nos cantos, sem pedaços sobrepostos
  const crowdRows = q.props ? 7 : 4;
  const ringBase = 3 - 1.7;
  for (const s of [-1, 1]) {
    put('concrete', box(3.4, 2.65, (L + GD + ringBase + 3.4) * 2, s * (W + ringBase + 1.7), 1.325, 0));
    put('concrete', box((W + ringBase) * 2, 2.65, 3.4, 0, 1.325, s * (L + GD + ringBase + 1.7)));
  }
  for (let i = 0; i < crowdRows; i++) {
    const y = 4.2 + i * 3.1, off = 3 + i * 3.4, hh = 3.1;
    const lenZ = (L + GD + off + 1.7) * 2, lenX = (W + off - 1.7) * 2;
    for (const s of [-1, 1]) {
      put('crowd', crowdBox(3.4, hh, lenZ, s * (W + off), y, 0, i + 1));
      put('crowd', crowdBox(lenX, hh, 3.4, 0, y, s * (L + GD + off), i + 5));
    }
  }
  // cobertura e colunas
  const top = 4.2 + crowdRows * 3.1 + 2;
  for (const s of [-1, 1]) {
    put('steel', box(26, 1, (L + GD + 24) * 2, s * (W + 22), top + 5, 0));
    for (let z = -L; z <= L; z += 25) put('steel', box(0.8, top + 5, 0.8, s * (W + 34), (top + 5) / 2, z));
  }

  // torres de iluminação
  const lamps = [];
  for (const [x, z] of [[-W - 16, -L - 16], [W + 16, -L - 16], [-W - 16, L + 16], [W + 16, L + 16]]) {
    const top2 = 56;
    put('steel', box(1.6, top2, 1.6, x, top2 / 2, z));
    put('lampHead', box(12, 6, 1, x, top2 + 2, z));
    lamps.push([x, top2 + 2, z]);
    for (let i = 0; i < 12; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.position.set(x + (i % 4 - 1.5) * 2.6, top2 + (Math.floor(i / 4) - 1) * 2, z - Math.sign(z) * 0.8);
      s.scale.set(3.4, 3.4, 1);
      scene.add(s);
    }
  }

  if (q.props) {
    // silhueta do bairro atrás do estádio, com janelas acesas
    const winTex = canvasTex(128, 256, (x, w, h) => {
      const r = seeded(7);
      x.fillStyle = '#0d1016'; x.fillRect(0, 0, w, h);
      for (let j = 0; j < 22; j++) for (let i = 0; i < 10; i++) { if (r() < 0.32) { x.fillStyle = r() < 0.7 ? '#e8c777' : '#a9c7e8'; x.fillRect(i * 12 + 6, j * 11 + 6, 6, 6); } }
    });
    mats.city = lam({ color: '#343943', emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0.65, map: winTex });
    const rb = seeded(44);
    for (let i = 0; i < 40; i++) {
      const a = rb() * Math.PI * 2, d = 130 + rb() * 80;
      const w = 12 + rb() * 18, h2 = 14 + rb() * 46;
      put('city', box(w, h2, w, Math.cos(a) * d, h2 / 2, Math.sin(a) * d));
    }
  }

  for (const [k, list] of Object.entries(groups)) {
    const m = new THREE.Mesh(mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false), mats[k]);
    m.receiveShadow = !!q.shadows && k !== 'city';
    m.castShadow = !!q.shadows && k === 'post';
    scene.add(m);
  }
  return mats;
}

export class GolacoView {
  constructor(canvas, tier, _layout, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    const r = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.08;
    r.shadowMap.enabled = !!tier.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    const scene = new THREE.Scene();
    this.scene = scene;
    scene.background = new THREE.Color('#0a0f1f');
    scene.fog = new THREE.Fog('#0d1324', 110, tier.far + 150);
    scene.add(new THREE.HemisphereLight('#c7d6ff', '#27351f', 1.35));
    const lamp = new THREE.DirectionalLight('#ffffff', 2.4);
    lamp.position.set(30, 70, 24);
    scene.add(lamp, lamp.target);
    const fill = new THREE.DirectionalLight('#dfe7ff', 1.0);
    fill.position.set(-30, 60, -24);
    scene.add(fill);
    if (tier.shadows) {
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(tier.shadow, tier.shadow);
      const c = lamp.shadow.camera;
      c.left = -80; c.right = 80; c.top = 90; c.bottom = -90; c.near = 5; c.far = 170;
      lamp.shadow.bias = -0.0009;
      lamp.shadow.normalBias = 0.05;
    }
    // céu com estrelas
    const starG = new THREE.BufferGeometry();
    const starP = [];
    const rs = seeded(3);
    for (let i = 0; i < 700; i++) {
      const a = rs() * Math.PI * 2, e = rs() * 1.3 + 0.1, d = 340;
      starP.push(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d);
    }
    starG.setAttribute('position', new THREE.Float32BufferAttribute(starP, 3));
    scene.add(new THREE.Points(starG, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.1, sizeAttenuation: false, fog: false, depthWrite: false })));

    this.tex = { glow: glowTex(), shadow: shadowTex() };
    buildStadium(scene, tier, this.tex);

    // bola
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 32, 22), new THREE.MeshLambertMaterial({ map: ballTex(), emissive: '#22241c' }));
    this.ball.castShadow = !!tier.shadows;
    this.ball.rotation.order = 'XZY';
    scene.add(this.ball);
    this.ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex.shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.ballShadow.rotation.x = -Math.PI / 2;
    scene.add(this.ballShadow);
    // anel no chão embaixo da bola: mostra onde ela vai cair
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    scene.add(this.ring);

    // carros
    this.cars = [0, 1].map(i => {
      const c = buildCar(i, this.tex);
      scene.add(c.root, c.shadow);
      c.view = { x: 0, y: 0, z: 0, yaw: 0, first: true };
      c.root.traverse(o => { if (o.isMesh) o.castShadow = !!tier.shadows && !o.material.transparent; });
      return c;
    });
    // setinha em cima do seu carro
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.8, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffd166', fog: false }));
    scene.add(this.marker);

    // turbos no chão
    this.pads = PADS.map(([x, z, big]) => {
      const col = big ? '#ffb347' : '#ffe08a';
      const o = new THREE.Group();
      o.position.set(x, 0, z);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(big ? 1.6 : 1, big ? 1.8 : 1.1, 0.12, 20), new THREE.MeshLambertMaterial({ color: '#2a2d33' }));
      disc.position.y = 0.06;
      o.add(disc);
      const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glow, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      orb.position.y = big ? 1.5 : 0.7;
      const sc = big ? 3.2 : 1.5;
      orb.scale.set(sc, sc, 1);
      o.add(orb);
      scene.add(o);
      return { o, orb };
    });

    // explosão de gol e faíscas
    this.pN = tier.props ? 420 : 200;
    this.pPos = new Float32Array(this.pN * 3);
    this.pCol = new Float32Array(this.pN * 3);
    this.pV = Array.from({ length: this.pN }, () => ({ vx: 0, vy: 0, vz: 0, l: 0 }));
    for (let i = 0; i < this.pN; i++) this.pPos[i * 3 + 1] = -99;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pGeo = pg;
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.62, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    this.pI = 0;

    this.camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.3, 900);
    this.camPos = new THREE.Vector3(0, 9, -70);
    this.camLook = new THREE.Vector3();
    this.lastSt = -1;
    this.flash = 0;
    this.t = 0;
    this.lastHit = 0;
    this.shake = 0;
    this.size(canvas.clientWidth || 640, canvas.clientHeight || 360);
  }

  // ratio: pixels desenhados por pixel da janela (quem joga decide, conforme o monitor e os gráficos)
  size(w, h, ratio = this.tier.scale * Math.min(window.devicePixelRatio || 1, 1.5)) {
    this.w = w; this.h = h;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  setRatio(r) { this.size(this.w, this.h, r); }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }

  burst(x, y, z, color, n, sp, up = 0) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pI;
      this.pI = (this.pI + 1) % this.pN;
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.35) * 1.5, v = sp * (0.3 + Math.random() * 0.8);
      this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
      this.pCol[i * 3] = c.r; this.pCol[i * 3 + 1] = c.g; this.pCol[i * 3 + 2] = c.b;
      const p = this.pV[i];
      p.vx = Math.cos(a) * Math.cos(e) * v; p.vy = Math.sin(e) * v + up; p.vz = Math.sin(a) * Math.cos(e) * v;
      p.l = 0.9 + Math.random() * 1.2;
    }
  }

  apply(s, dt) {
    if (!s.ca) return;
    this.t += dt;
    const k = this.smooth ? 1 - Math.exp(-dt * 12) : 1;
    // bola
    const [bx, by, bz, brx, brz] = s.ba;
    const B = this.ball;
    B.position.set(B.position.x + (bx - B.position.x) * k, B.position.y + (by - B.position.y) * k, B.position.z + (bz - B.position.z) * k);
    B.rotation.x = brx; B.rotation.z = brz;
    const hgt = Math.max(0, B.position.y - BALL_R);
    const sz = BALL_R * 2.6 * (1 + hgt * 0.02);
    this.ballShadow.position.set(B.position.x, 0.05, B.position.z);
    this.ballShadow.scale.set(sz, sz, 1);
    this.ballShadow.material.opacity = Math.max(0.25, 1 - hgt * 0.035);
    this.ring.position.set(B.position.x, 0.06, B.position.z);
    const rr = BALL_R * 1.05 + hgt * 0.08;
    this.ring.scale.set(rr, 1, rr);
    this.ring.visible = hgt > 1;

    // carros
    s.ca.forEach((a, i) => {
      const c = this.cars[i];
      const v = c.view;
      const kk = v.first ? 1 : k;
      v.first = false;
      v.x += (a[0] - v.x) * kk; v.y += (a[1] - v.y) * kk; v.z += (a[2] - v.z) * kk;
      let d = a[3] - v.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.yaw += d * kk;
      const u = c.root.userData;
      c.root.position.set(v.x, v.y, v.z);
      c.root.rotation.y = v.yaw;
      u.body.rotation.x = -a[4] + a[5];
      u.body.rotation.z = (a[8] || 0) * Math.min(1, (a[9] || 0) / 30) * -0.07;
      u.roll += (a[9] || 0) * dt / 0.46;
      u.wheels.forEach((w, n) => {
        w.rotation.x = u.roll;
        if (n < 2) w.rotation.y = -(a[8] || 0) * 0.42;
      });
      const on = !!a[6];
      u.flames.forEach(f => {
        f.visible = on;
        if (on) { const sc = 0.9 + Math.random() * 0.9; f.scale.set(sc, sc * 1.25, 1); f.material.color.set(Math.random() < 0.5 ? '#ffb347' : '#ff6a2b'); }
      });
      const gh = Math.max(0, v.y - 0.62);
      c.shadow.position.set(v.x, 0.04, v.z);
      c.shadow.rotation.z = v.yaw;
      c.shadow.material.opacity = Math.max(0.15, 1 - gh * 0.09);
    });
    // quem é você nesta partida: faixa dourada e setinha em cima do carro
    const mi = s.mi || 0;
    if (this.meIdx !== mi) {
      this.meIdx = mi;
      this.cars.forEach((c, i) => {
        const a = c.root.userData.accent;
        a.color.set(i === mi ? '#ffd166' : '#eef1f4');
        a.emissive.set(i === mi ? '#553f00' : '#000000');
      });
    }
    const me = this.cars[mi].view;
    this.marker.position.set(me.x, me.y + 2.2 + Math.sin(this.t * 4) * 0.12, me.z);
    this.marker.rotation.y = this.t * 2;
    const pk = s.pk || '';
    this.pads.forEach((p, i) => {
      p.orb.visible = pk[i] !== '0';
      p.orb.position.y = (i < 6 ? 1.5 : 0.7) + Math.sin(this.t * 3 + i) * 0.12;
    });

    // gol: explosão na cor do time
    if (s.st === 2 && this.lastSt !== 2) {
      const col = TEAM_COLORS[s.gc] || '#fff';
      const z = bz > 0 ? L + 1 : -L - 1;
      this.burst(bx, Math.max(by, 3), z, col, 170, 34, 8);
      this.burst(bx, 5, z, '#ffffff', 60, 26, 10);
      this.burst(0, 16, 0, '#ffd166', 60, 22, 2);
      this.flash = 1;
      this.shake = 1;
    }
    this.lastSt = s.st;
    if (s.hi > 0.1 && this.lastHit <= 0) { this.burst(bx, by, bz, '#ffe9b0', 12, 16); this.shake = Math.max(this.shake, 0.25); }
    this.lastHit = s.hi;
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.scene.background.setRGB(0.04 + this.flash * 0.3, 0.06 + this.flash * 0.3, 0.12 + this.flash * 0.3);

    // partículas
    const pa = this.pGeo.attributes.position;
    for (let i = 0; i < this.pN; i++) {
      const p = this.pV[i];
      if (p.l <= 0) continue;
      p.l -= dt;
      p.vy -= 14 * dt;
      this.pPos[i * 3] += p.vx * dt;
      this.pPos[i * 3 + 1] += p.vy * dt;
      this.pPos[i * 3 + 2] += p.vz * dt;
      if (this.pPos[i * 3 + 1] < 0.1) { this.pPos[i * 3 + 1] = 0.1; p.vy *= -0.4; }
      if (p.l <= 0) this.pPos[i * 3 + 1] = -99;
    }
    pa.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;

    // câmera atrás do carro; com a câmera da bola ligada, olhando para a bola
    const myYaw = me.yaw;
    const cam = this.camera;
    let dirX = Math.sin(myYaw), dirZ = Math.cos(myYaw);
    const ballCam = !!s.bc;
    let lookX, lookY, lookZ;
    if (ballCam) {
      const dx = B.position.x - me.x, dz = B.position.z - me.z, d = Math.hypot(dx, dz) || 1;
      dirX = dx / d; dirZ = dz / d;
      const near = Math.min(1, d / 30);
      lookX = me.x + dx * (0.4 + near * 0.3); lookZ = me.z + dz * (0.4 + near * 0.3);
      lookY = 1.6 + Math.min(B.position.y * 0.55, 11);
    } else {
      lookX = me.x + dirX * 8; lookZ = me.z + dirZ * 8; lookY = me.y + 1.5;
    }
    const spd = (s.sp || 0) / 3.6;
    const back = 10.5 + spd * 0.05, up = 4.4;
    let tx = me.x - dirX * back, tz = me.z - dirZ * back;
    const ty = Math.min(H - 1.5, me.y + up);
    // a câmera não atravessa as paredes, os cantos nem o que fica em cima do gol
    tx = Math.max(-W + 1.5, Math.min(W - 1.5, tx));
    tz = Math.max(-L - GD + 1.5, Math.min(L + GD - 1.5, tz));
    if (Math.abs(tz) > L - 1.5 && (Math.abs(tx) > GW - 1.2 || ty > GH - 1)) tz = Math.sign(tz) * (L - 1.5);
    const over = Math.abs(tx) + Math.abs(tz) - (W + L - CH - 2.2);
    if (over > 0 && Math.abs(tz) <= L) { tx -= Math.sign(tx) * over / 2; tz -= Math.sign(tz) * over / 2; }
    const f = this.smooth ? 1 - Math.exp(-dt * 4) : 1 - Math.exp(-dt * 7.5);
    this.camPos.x += (tx - this.camPos.x) * f;
    this.camPos.y += (ty - this.camPos.y) * f;
    this.camPos.z += (tz - this.camPos.z) * f;
    this.camLook.x += (lookX - this.camLook.x) * f * 1.5;
    this.camLook.y += (lookY - this.camLook.y) * f * 1.5;
    this.camLook.z += (lookZ - this.camLook.z) * f * 1.5;
    const sh = this.shake * 0.25;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sh, this.camPos.y + (Math.random() - 0.5) * sh, this.camPos.z + (Math.random() - 0.5) * sh);
    cam.lookAt(this.camLook);
    const fov = 70 + Math.min(14, Math.max(0, spd - 22) * 0.55);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix(); }
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    const seen = new Set();
    this.scene.traverse(o => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      const m = o.material;
      if (m && !seen.has(m)) {
        seen.add(m);
        if (m.map && !seen.has(m.map)) { seen.add(m.map); m.map.dispose(); }
        m.dispose();
      }
    });
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch { /* contexto já perdido */ }
  }
}
void H;
