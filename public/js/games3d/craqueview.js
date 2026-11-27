// Craque 26: o desenho em 3D (estádio de dia, gramado, 22 jogadores animados, bola e câmera de TV).
// Usa só o estado do jogo, então serve para quem joga, para o replay e para quem assiste à live.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HL, HW, GHW, GH, GD, BOX_L, BOX_HW, SIX_L, SIX_HW, PEN_D, CIRCLE_R, BALL_R, ST, ANIM, kitsFor } from '/shared/craque.js';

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

const MARGIN = 7;
function pitchTex(big) {
  const ppm = big ? 18 : 11;
  const W = (HL + MARGIN) * 2, D = (HW + MARGIN) * 2;
  return canvasTex(Math.round(W * ppm), Math.round(D * ppm), (x, w, h) => {
    const r = seeded(41);
    const X = v => (v + HL + MARGIN) * ppm, Z = v => (v + HW + MARGIN) * ppm;
    x.fillStyle = '#2b6d33'; x.fillRect(0, 0, w, h);
    const n = 14, sw = (HL * 2) / n;
    for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? '#2f8a3f' : '#38994a'; x.fillRect(X(-HL + i * sw), Z(-HW), sw * ppm + 1, HW * 2 * ppm); }
    for (let i = 0; i < (big ? 90000 : 32000); i++) {
      x.fillStyle = ['rgba(16,60,24,0.2)', 'rgba(120,190,110,0.13)', 'rgba(12,44,18,0.18)'][(r() * 3) | 0];
      x.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 2.4);
    }
    // desgaste nas áreas e no meio de campo
    for (const [cx, cz, rd] of [[-HL + 6, 0, 8], [HL - 6, 0, 8], [0, 0, 7]]) {
      const g = x.createRadialGradient(X(cx), Z(cz), 0, X(cx), Z(cz), rd * ppm);
      g.addColorStop(0, 'rgba(120,110,60,0.2)'); g.addColorStop(1, 'rgba(120,110,60,0)');
      x.fillStyle = g; x.fillRect(X(cx) - rd * ppm, Z(cz) - rd * ppm, rd * 2 * ppm, rd * 2 * ppm);
    }
    x.strokeStyle = 'rgba(248,250,246,0.94)';
    x.fillStyle = 'rgba(248,250,246,0.94)';
    x.lineWidth = Math.max(2, 0.14 * ppm);
    const rect = (a, b, c, d) => x.strokeRect(X(a), Z(b), (c - a) * ppm, (d - b) * ppm);
    rect(-HL, -HW, HL, HW);
    x.beginPath(); x.moveTo(X(0), Z(-HW)); x.lineTo(X(0), Z(HW)); x.stroke();
    x.beginPath(); x.arc(X(0), Z(0), CIRCLE_R * ppm, 0, 7); x.stroke();
    x.beginPath(); x.arc(X(0), Z(0), 0.2 * ppm, 0, 7); x.fill();
    const ang = Math.acos((BOX_L - PEN_D) / CIRCLE_R);
    for (const s of [-1, 1]) {
      const bx = s * HL;
      rect(Math.min(bx, bx - s * BOX_L), -BOX_HW, Math.max(bx, bx - s * BOX_L), BOX_HW);
      rect(Math.min(bx, bx - s * SIX_L), -SIX_HW, Math.max(bx, bx - s * SIX_L), SIX_HW);
      const px = s * (HL - PEN_D);
      x.beginPath(); x.arc(X(px), Z(0), 0.2 * ppm, 0, 7); x.fill();
      x.beginPath();
      if (s > 0) x.arc(X(px), Z(0), CIRCLE_R * ppm, Math.PI - ang, Math.PI + ang);
      else x.arc(X(px), Z(0), CIRCLE_R * ppm, -ang, ang);
      x.stroke();
      for (const t of [-1, 1]) {
        const a0 = s > 0 ? (t > 0 ? Math.PI / 2 : Math.PI) : (t > 0 ? 0 : -Math.PI / 2);
        x.beginPath(); x.arc(X(bx), Z(t * HW), 1 * ppm, a0, a0 + Math.PI / 2); x.stroke();
      }
    }
  }, { aniso: big ? 12 : 6 });
}

function boardTex() {
  const brands = [['TechMania', '#0d5bd1'], ['EnergiX', '#20262b'], ['NetVelox', '#006bd6'], ['Banco Nacional', '#0f6b3c'], ['PedeJá', '#d81f2a'], ['BomPreço', '#c81e1e'], ['StreamHub', '#6b2bd9'], ['AutoShow', '#a81616'], ['CRAQUE 26', '#101820'], ['Lanchonete do Zé', '#d98a00']];
  return canvasTex(2048, 96, (x, w, h) => {
    const bw = w / brands.length;
    brands.forEach(([n, c], i) => {
      x.fillStyle = c; x.fillRect(i * bw, 0, bw, h);
      x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(i * bw, 0, bw, h * 0.42);
      x.fillStyle = n === 'EnergiX' ? '#c6ff00' : '#fff';
      x.font = '900 40px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(n, i * bw + bw / 2, h / 2 + 2, bw - 14);
    });
  }, { repeat: [1, 1] });
}

function crowdTex() {
  return canvasTex(1024, 512, (x, w, h) => {
    const r = seeded(99);
    x.fillStyle = '#20232c'; x.fillRect(0, 0, w, h);
    const COL = ['#f2efe6', '#d03b3b', '#2d6ed1', '#35b86f', '#f2c230', '#30343b', '#8a919e', '#ffffff', '#e27b2f', '#7b4bd6', '#f2c230', '#ffffff'];
    for (let row = 0; row < 26; row++) {
      for (let i = 0; i < 90; i++) {
        if (r() < 0.06) continue;
        const px = i * w / 90 + r() * 5, py = row * h / 26 + r() * 4;
        x.fillStyle = COL[(r() * COL.length) | 0];
        x.fillRect(px, py + 5, 8, 11);
        x.fillStyle = ['#e0ac69', '#c68642', '#8d5524', '#f1c27d'][(r() * 4) | 0];
        x.fillRect(px + 1.5, py, 5, 5);
      }
    }
  }, { repeat: [1, 1] });
}

function netTex() {
  return canvasTex(128, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(245,247,250,0.85)'; x.lineWidth = 2.2;
    for (let i = 0; i <= 8; i++) {
      x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.stroke();
      x.beginPath(); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke();
    }
  }, { repeat: [10, 4] });
}

function ballTex() {
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#fbfbf7'; x.fillRect(0, 0, w, h);
    const hex = (cx, cy, r) => {
      x.beginPath();
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      x.closePath(); x.fill();
    };
    x.fillStyle = '#16181d';
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) hex((i + (row % 2 ? 0.5 : 0)) * w / 6, (row + 0.5) * h / 3, 21);
  }, { aniso: 4 });
}

function skyTex() {
  return canvasTex(1024, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3f7fc9'); g.addColorStop(0.42, '#86bbe8'); g.addColorStop(0.5, '#dbe8ef'); g.addColorStop(1, '#a9b6a8');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = seeded(17);
    for (let i = 0; i < 46; i++) {
      const cx = r() * w, cy = h * (0.12 + r() * 0.3), n = 6 + (r() * 8 | 0);
      for (let k = 0; k < n; k++) {
        const rad = 12 + r() * 30;
        const px = cx + (k - n / 2) * 16 + r() * 8, py = cy + r() * 10;
        const c = x.createRadialGradient(px, py, 0, px, py, rad);
        c.addColorStop(0, 'rgba(255,255,255,0.32)'); c.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = c; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
  });
}

const shadowTex = () => canvasTex(96, 96, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.7, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});

function box(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g.toNonIndexed();
}

// degrau da arquibancada: a textura repete, para cada torcedor ter o tamanho de uma pessoa
function crowdBox(w, h, d, x, y, z, seed) {
  const g = new THREE.BoxGeometry(w, h, d);
  const a = g.attributes.uv;
  const size = [d, d, w, w, w, w];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      // no topo do degrau a textura precisa correr pelo lado comprido, senão vira listras
      const swap = (f === 2 || f === 3) && d > w;
      const u = swap ? a.getY(i) * d / 60 : a.getX(i) * size[f] / 60;
      const v = swap ? a.getX(i) : a.getY(i);
      a.setXY(i, u + seed * 0.37, v * 0.16 + (seed * 0.17) % 0.84);
    }
  }
  g.translate(x, y, z);
  return g.toNonIndexed();
}

// placa de publicidade: repete conforme o tamanho
function boardBox(len, h, d, x, y, z, rotated, seed) {
  const g = new THREE.BoxGeometry(rotated ? d : len, h, rotated ? len : d);
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const side = rotated ? f === 0 || f === 1 : f === 4 || f === 5;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (side) uv.setX(i, uv.getX(i) * len / 110 + seed * 0.13);
      else uv.setXY(i, 0.01, 0.02);
    }
  }
  g.translate(x, y, z);
  return g.toNonIndexed();
}

function buildStadium(scene, q) {
  const groups = {};
  const put = (k, g) => { (groups[k] ||= []).push(g); };
  const lam = o => new THREE.MeshLambertMaterial(o);
  const mats = {
    board: lam({ map: boardTex(), emissive: '#ffffff', emissiveIntensity: 0.1 }),
    concrete: lam({ color: '#6f7480' }),
    dark: lam({ color: '#2a2e36' }),
    steel: lam({ color: '#454a54' }),
    white: lam({ color: '#f5f6f8' }),
    crowd: lam({ map: crowdTex(), color: '#e6e8ee' }),
    bench: lam({ color: '#1d3f8a' }),
    flag: lam({ color: '#ffd23a', side: THREE.DoubleSide }),
  };
  // gramado
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry((HL + MARGIN) * 2, (HW + MARGIN) * 2).rotateX(-Math.PI / 2), lam({ map: pitchTex(q.scale >= 0.85) }));
  pitch.receiveShadow = !!q.shadows;
  scene.add(pitch);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), lam({ color: '#3f4a3c' }));
  under.position.y = -0.06;
  scene.add(under);

  // placas em volta do campo
  const boardH = 1;
  for (const s of [-1, 1]) {
    put('board', boardBox((HL + 6) * 2, boardH, 0.2, 0, boardH / 2, s * (HW + 4.2), false, s + 2));
    put('board', boardBox(GHW * 2 + 22, boardH, 0.2, s * (HL + 5.4), boardH / 2, -GHW - 11 - 13, true, s + 3));
    put('board', boardBox(GHW * 2 + 22, boardH, 0.2, s * (HL + 5.4), boardH / 2, GHW + 11 + 13, true, s + 4));
    put('board', boardBox(GHW * 2 + 10, boardH, 0.2, s * (HL + 5.4), boardH / 2, 0, true, s + 5));
  }

  // arquibancadas nos quatro lados, em degraus
  const rows = q.props ? 11 : 7;
  const inX = HL + 8, inZ = HW + 7.5;
  for (const s of [-1, 1]) {
    put('concrete', box(2, 1.8, (inZ + 1) * 2, s * (inX - 1), 0.9, 0));
    put('concrete', box((inX) * 2, 1.8, 2, 0, 0.9, s * (inZ - 1)));
  }
  for (let i = 0; i < rows; i++) {
    const y = 1.3 + i * 2.5 + 1.25, off = i * 3.1 + 1.55, hh = 2.5;
    const lenZ = (inZ + i * 3.1 + 3.1) * 2, lenX = (inX + i * 3.1) * 2;
    for (const s of [-1, 1]) {
      put('crowd', crowdBox(3.1, hh, lenZ, s * (inX + off), y, 0, i + 1));
      put('crowd', crowdBox(lenX, hh, 3.1, 0, y, s * (inZ + off), i + 5));
    }
  }
  const topY = 1.3 + rows * 2.5;
  const outX = inX + rows * 3.1, outZ = inZ + rows * 3.1;
  for (const s of [-1, 1]) {
    put('concrete', box(3, topY + 8, (outZ + 3) * 2, s * (outX + 1.5), (topY + 8) / 2, 0));
    put('concrete', box(outX * 2, topY + 8, 3, 0, (topY + 8) / 2, s * (outZ + 1.5)));
  }
  // cobertura: a do lado da câmera some, para não tapar a visão
  const roofM = lam({ color: '#c9ced8', side: THREE.DoubleSide });
  const roofs = {};
  const roofY = topY + 8;
  const roofIn = 16;
  roofs.s = new THREE.Mesh(new THREE.BoxGeometry((outX + 3) * 2, 0.5, roofIn), roofM); roofs.s.position.set(0, roofY, outZ - roofIn / 2 + 3);
  roofs.n = new THREE.Mesh(new THREE.BoxGeometry((outX + 3) * 2, 0.5, roofIn), roofM); roofs.n.position.set(0, roofY, -(outZ - roofIn / 2 + 3));
  const roofE = new THREE.Mesh(new THREE.BoxGeometry(roofIn, 0.5, (outZ - roofIn + 3) * 2), roofM); roofE.position.set(outX - roofIn / 2 + 3, roofY, 0);
  const roofW = new THREE.Mesh(new THREE.BoxGeometry(roofIn, 0.5, (outZ - roofIn + 3) * 2), roofM); roofW.position.set(-(outX - roofIn / 2 + 3), roofY, 0);
  scene.add(roofs.s, roofs.n, roofE, roofW);

  // torres de luz
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (outX + 1), z = sz * (outZ + 1);
    put('steel', box(1.4, roofY + 14, 1.4, x, (roofY + 14) / 2, z));
    put('dark', box(9, 5, 0.8, x, roofY + 15, z, Math.atan2(sx, sz) + Math.PI / 2));
  }

  // bancos de reservas no lado de lá
  for (const s of [-1, 1]) {
    put('bench', box(9, 1.6, 1.2, s * 12, 0.8, -(HW + 2.6)));
    put('dark', box(9.4, 0.14, 1.8, s * 12, 1.7, -(HW + 2.6)));
  }

  // gols
  const postR = 0.07;
  const postG = (x0, y0, z0, x1, y1, z1) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const g = new THREE.CylinderGeometry(postR, postR, a.distanceTo(b), 8);
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0.01));
    g.rotateX(Math.PI / 2);
    g.applyMatrix4(m);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    put('white', g.toNonIndexed());
  };
  const netM = lam({ map: netTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.1 });
  for (const s of [-1, 1]) {
    const x = s * HL, xb = s * (HL + GD);
    postG(x, 0, -GHW, x, GH, -GHW); postG(x, 0, GHW, x, GH, GHW); postG(x, GH, -GHW, x, GH, GHW);
    postG(x, GH, -GHW, xb, GH * 0.7, -GHW); postG(x, GH, GHW, xb, GH * 0.7, GHW);
    postG(xb, 0, -GHW, xb, GH * 0.7, -GHW); postG(xb, 0, GHW, xb, GH * 0.7, GHW); postG(xb, GH * 0.7, -GHW, xb, GH * 0.7, GHW);
    const tilt = Math.hypot(GD, GH * 0.3);
    const top = new THREE.PlaneGeometry(tilt, GHW * 2);
    top.rotateX(-Math.PI / 2);
    top.rotateY(Math.PI / 2);
    top.rotateZ(0);
    const back = new THREE.PlaneGeometry(GHW * 2, GH * 0.7).rotateY(Math.PI / 2).translate(xb, GH * 0.35, 0);
    const side = z => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([x, 0, z, xb, 0, z, xb, GH * 0.7, z, x, GH, z], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.3, 0, 0.3, 0.7, 0, 1], 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g.toNonIndexed();
    };
    const roofNet = new THREE.BufferGeometry();
    roofNet.setAttribute('position', new THREE.Float32BufferAttribute([x, GH, -GHW, xb, GH * 0.7, -GHW, xb, GH * 0.7, GHW, x, GH, GHW], 3));
    roofNet.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.3, 0, 0.3, 1, 0, 1], 2));
    roofNet.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    roofNet.setIndex([0, 1, 2, 0, 2, 3]);
    scene.add(new THREE.Mesh(mergeGeometries([back.toNonIndexed(), side(-GHW), side(GHW), roofNet.toNonIndexed()], false), netM));
    // bandeiras de escanteio
    for (const t of [-1, 1]) {
      const fx = s * HL, fz = t * HW;
      put('white', box(0.05, 1.5, 0.05, fx, 0.75, fz));
      const fl = new THREE.BufferGeometry();
      fl.setAttribute('position', new THREE.Float32BufferAttribute([fx, 1.5, fz, fx - s * 0.45, 1.33, fz, fx, 1.16, fz], 3));
      fl.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      fl.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
      put('flag', fl);
    }
  }
  for (const [k, list] of Object.entries(groups)) {
    const m = new THREE.Mesh(mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false), mats[k]);
    m.receiveShadow = !!q.shadows && k !== 'crowd';
    m.castShadow = !!q.shadows && (k === 'white');
    scene.add(m);
  }
  return { roofs };
}

// ---------------------------------------------------------------- jogadores: uma malha por parte do corpo, com 22 cópias
const TH = 0.4, SH = 0.4, HIP = 0.88, BODY = 1.1;
const SKINS = ['#f1c9a0', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e', '#f5d7b5', '#a86f3c'];
const HAIRS = ['#14110f', '#2b1b10', '#4a2d18', '#6b4423', '#b98a3c', '#0d0d0d', '#2b1b10'];

function capsule(r, len) { return new THREE.CapsuleGeometry(r, len, 3, 8); }

class Crew {
  constructor(scene, shadows) {
    const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const G = {
      torso: capsule(0.165, 0.28).scale(1, 1, 0.68),
      hips: capsule(0.15, 0.08).scale(1, 1, 0.74),
      head: new THREE.SphereGeometry(0.118, 12, 10),
      hair: new THREE.SphereGeometry(0.126, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.012, -0.012),
      thigh: capsule(0.082, TH - 0.12).translate(0, -TH / 2, 0),
      shin: capsule(0.06, SH - 0.1).translate(0, -SH / 2, 0),
      foot: new THREE.BoxGeometry(0.1, 0.075, 0.24).translate(0, -0.03, 0.055),
      uarm: capsule(0.054, 0.2).translate(0, -0.14, 0),
      farm: capsule(0.045, 0.2).translate(0, -0.14, 0),
    };
    this.parts = {};
    const mk = (k, n) => {
      const im = new THREE.InstancedMesh(G[k], m, n);
      im.frustumCulled = false;
      im.castShadow = !!shadows;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      this.parts[k] = im;
    };
    mk('torso', 22); mk('hips', 22); mk('head', 22); mk('hair', 22);
    mk('thigh', 44); mk('shin', 44); mk('foot', 44); mk('uarm', 44); mk('farm', 44);
    this.material = m;
    this.state = Array.from({ length: 22 }, () => ({ ph: Math.random() * 6, anim: 0, animT: 0, x: 0, z: 0, yaw: 0, first: true }));
    this.kitKey = '';
    const shG = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
    this.shadow = new THREE.InstancedMesh(shG, new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 22);
    this.shadow.frustumCulled = false;
    scene.add(this.shadow);
    this._m = {};
    for (const k of ['root', 'a', 'b']) this._m[k] = new THREE.Matrix4();
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }

  setKits(tm) {
    const key = tm.join(',');
    if (key === this.kitKey) return;
    this.kitKey = key;
    const kits = kitsFor(tm[0], tm[1]);
    const c = new THREE.Color();
    const r = seeded(7 + tm[0] * 3 + tm[1] * 11);
    for (let i = 0; i < 22; i++) {
      const t = i < 11 ? 0 : 1, kit = i % 11 === 0 ? kits[t].gk : kits[t].line;
      const skin = SKINS[(r() * SKINS.length) | 0], hair = HAIRS[(r() * HAIRS.length) | 0];
      const boot = r() < 0.5 ? '#16181d' : '#e9ebef';
      this.parts.torso.setColorAt(i, c.set(kit[0]));
      this.parts.hips.setColorAt(i, c.set(kit[1]));
      this.parts.head.setColorAt(i, c.set(skin));
      this.parts.hair.setColorAt(i, c.set(hair));
      for (const k of [0, 1]) {
        const n = i * 2 + k;
        this.parts.thigh.setColorAt(n, c.set(kit[1]));
        this.parts.shin.setColorAt(n, c.set(kit[2]));
        this.parts.foot.setColorAt(n, c.set(boot));
        this.parts.uarm.setColorAt(n, c.set(kit[0]));
        this.parts.farm.setColorAt(n, c.set(skin));
      }
    }
    for (const k of Object.keys(this.parts)) this.parts[k].instanceColor.needsUpdate = true;
  }

  // out = pai * T(x,y,z) * R(rx,ry,rz)
  link(out, parent, x, y, z, rx = 0, ry = 0, rz = 0) {
    this._e.set(rx, ry, rz);
    this._q.setFromEuler(this._e);
    this._p.set(x, y, z);
    out.compose(this._p, this._q, this._s);
    out.premultiply(parent);
    return out;
  }

  apply(ca, dt, smooth) {
    const k = smooth ? 1 - Math.exp(-dt * 12) : 1;
    const P = this.parts;
    const M = new THREE.Matrix4(), root = this._m.root, A = this._m.a, B = this._m.b;
    const S = 1.1;
    const mS = new THREE.Vector3(S, S, S);
    const shM = new THREE.Matrix4();
    for (let i = 0; i < 22; i++) {
      const a = ca[i];
      const v = this.state[i];
      const kk = v.first ? 1 : k;
      v.first = false;
      v.x += (a[0] - v.x) * kk; v.z += (a[1] - v.z) * kk;
      let dy = a[2] - v.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.yaw += dy * (smooth ? kk : 1);
      const spd = a[3] || 0, anim = a[4] || 0;
      if (anim !== v.anim) { v.anim = anim; v.animT = 0; } else v.animT += dt;
      v.ph += spd * dt * 1.95;
      const amp = Math.min(1, spd / 7.6);
      const run = 0.12 + amp * 0.98;
      const sn = Math.sin(v.ph), cs = Math.cos(v.ph);
      let thL = -sn * run, thR = sn * run;
      let knL = 0.15 + Math.max(0, cs) * (0.4 + amp * 1.1), knR = 0.15 + Math.max(0, -cs) * (0.4 + amp * 1.1);
      let arL = sn * run * 0.85, arR = -sn * run * 0.85, elL = -0.45 - amp * 0.75, elR = -0.45 - amp * 0.75;
      let armOutL = 0.1, armOutR = -0.1;
      let lean = amp * 0.2, rootY = 0, rootRz = 0, rootRxExtra = 0;
      const T = v.animT;
      switch (anim) {
        case ANIM.KICK: {
          const u = Math.min(1, T / 0.26);
          thR = 0.75 - u * 2.15; knR = u < 0.55 ? 1.15 - u * 1.8 : 0.15;
          thL = 0.05; knL = 0.22;
          arL = -0.75; arR = 0.5; armOutL = 0.55; armOutR = -0.35;
          lean = 0.12 - u * 0.2;
          break;
        }
        case ANIM.SLIDE:
          rootRxExtra = -1.2; rootY = -0.53;
          thR = -1.05; knR = 0.1; thL = -0.35; knL = 1.3; arL = 0.6; arR = 0.9; elL = -0.2; elR = -0.2; lean = 0;
          break;
        case ANIM.FALL:
          rootRxExtra = -1.5; rootY = -0.72;
          thR = -0.25; knR = 0.5; thL = -0.1; knL = 0.3; arL = -2.6; arR = -2.6; lean = 0;
          break;
        case ANIM.DIVE_L: case ANIM.DIVE_R: {
          const s = anim === ANIM.DIVE_L ? 1 : -1;
          const u = Math.min(1, T / 0.55);
          rootRz = s * (0.4 + u * 1.05);
          rootY = Math.sin(u * Math.PI) * 0.75 - u * 0.5;
          arL = -3; arR = -3; elL = 0; elR = 0; thL = 0.25; thR = -0.2; knL = 0.5; knR = 0.3; lean = 0;
          break;
        }
        case ANIM.CELEB:
          rootY = Math.abs(Math.sin(T * 5.5)) * 0.22;
          arL = -3 + Math.sin(T * 9) * 0.2; arR = -3 - Math.sin(T * 9) * 0.2; elL = -0.15; elR = -0.15; armOutL = 0.32; armOutR = -0.32;
          break;
        case ANIM.THROW:
          arL = -3.05; arR = -3.05; elL = -0.75; elR = -0.75; thL = 0.1; thR = -0.12; knL = 0.2; knR = 0.2; lean = -0.05; armOutL = 0.1; armOutR = -0.1;
          break;
        case ANIM.HOLD:
          arL = -1.15; arR = -1.15; elL = -0.75; elR = -0.75;
          break;
      }
      this._e.set(lean + rootRxExtra, v.yaw, rootRz, 'YXZ');
      this._q.setFromEuler(this._e);
      this._e.order = 'XYZ';
      this._p.set(v.x, rootY, v.z);
      root.compose(this._p, this._q, mS);
      // tronco e cabeça
      this.link(M, root, 0, BODY + 0.06, 0); P.torso.setMatrixAt(i, M);
      this.link(M, root, 0, HIP + 0.02, 0); P.hips.setMatrixAt(i, M);
      this.link(M, root, 0, 1.56, 0.015); P.head.setMatrixAt(i, M); P.hair.setMatrixAt(i, M);
      // pernas
      for (const side of [0, 1]) {
        const sx = side ? -0.095 : 0.095;
        const th = side ? thR : thL, kn = side ? knR : knL;
        this.link(A, root, sx, HIP, 0, th);
        P.thigh.setMatrixAt(i * 2 + side, A);
        this.link(B, A, 0, -TH, 0, kn);
        P.shin.setMatrixAt(i * 2 + side, B);
        this.link(M, B, 0, -SH, 0, -kn - th * 0.6);
        P.foot.setMatrixAt(i * 2 + side, M);
        // braços
        const sa = side ? -0.215 : 0.215;
        const ar = side ? arR : arL, el = side ? elR : elL, out = side ? armOutR : armOutL;
        this.link(A, root, sa, 1.33, 0, ar, 0, out);
        P.uarm.setMatrixAt(i * 2 + side, A);
        this.link(B, A, 0, -0.28, 0, el);
        P.farm.setMatrixAt(i * 2 + side, B);
      }
      shM.makeTranslation(v.x, 0.03, v.z);
      this.shadow.setMatrixAt(i, shM);
    }
    for (const k2 of Object.keys(P)) P[k2].instanceMatrix.needsUpdate = true;
    this.shadow.instanceMatrix.needsUpdate = true;
  }
}

// câmera de TV: na frente da parede da arquibancada e acima dos degraus de perto
const CAM_Y = 23, CAM_Z = 20, CAM_FOV = 25;

export class CraqueView {
  constructor(canvas, tier, _layout, { smooth = false, preserve = false } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.smooth = smooth;
    const r = new THREE.WebGLRenderer({ canvas, antialias: !!tier.aa, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = !!tier.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    const scene = new THREE.Scene();
    this.scene = scene;
    scene.background = new THREE.Color('#86bbe8');
    scene.add(new THREE.HemisphereLight('#dcebff', '#4d6b3f', 1.5));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.5);
    sun.position.set(36, 90, 26);
    scene.add(sun, sun.target);
    this.sun = sun;
    if (tier.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(tier.shadow, tier.shadow);
      const c = sun.shadow.camera;
      c.left = -44; c.right = 44; c.top = 34; c.bottom = -34; c.near = 20; c.far = 190;
      sun.shadow.bias = -0.0009;
      sun.shadow.normalBias = 0.04;
    }
    const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 14), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false }));
    scene.add(sky);

    const st = buildStadium(scene, tier);
    this.roofs = st.roofs;
    this.crew = new Crew(scene, tier.shadows);

    // bola
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.25, 20, 14), new THREE.MeshLambertMaterial({ map: ballTex(), emissive: '#2a2a26' }));
    this.ball.castShadow = !!tier.shadows;
    scene.add(this.ball);
    this.bp = null;
    this.ballQ = new THREE.Quaternion();
    this.ballShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    scene.add(this.ballShadow);

    // quem você controla: anel no chão e setinha
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    scene.add(this.ring);
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 3).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffe066' }));
    scene.add(this.marker);

    // papel picado no gol
    this.pN = tier.props ? 320 : 150;
    this.pPos = new Float32Array(this.pN * 3);
    this.pCol = new Float32Array(this.pN * 3);
    this.pV = Array.from({ length: this.pN }, () => ({ vx: 0, vy: 0, vz: 0, l: 0 }));
    for (let i = 0; i < this.pN; i++) this.pPos[i * 3 + 1] = -99;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pGeo = pg;
    const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, depthWrite: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    this.pI = 0;

    this.camera = new THREE.PerspectiveCamera(CAM_FOV, 16 / 9, 1, 1400);
    this.look = new THREE.Vector3(0, 1, 0);
    this.camPos = new THREE.Vector3(0, CAM_Y, HW + CAM_Z);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.look);
    this.camFov = CAM_FOV;
    this.lastSt = -1;
    this.lastRp = 0;
    this.t = 0;
    this.camSide = 0;
    this.size(canvas.clientWidth || 640, canvas.clientHeight || 360);
  }

  size(w, h, ratio = this.tier.scale * Math.min(window.devicePixelRatio || 1, 1.5)) {
    this.w = w; this.h = h;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  setRatio(r) { this.size(this.w, this.h, r); }
  warm() { this.renderer.compile(this.scene, this.camera); }

  confetti(x, z, colors, n) {
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = this.pI;
      this.pI = (this.pI + 1) % this.pN;
      c.set(colors[k % colors.length]);
      this.pPos[i * 3] = x + (Math.random() - 0.5) * 8; this.pPos[i * 3 + 1] = 5 + Math.random() * 7; this.pPos[i * 3 + 2] = z + (Math.random() - 0.5) * 16;
      this.pCol[i * 3] = c.r; this.pCol[i * 3 + 1] = c.g; this.pCol[i * 3 + 2] = c.b;
      const p = this.pV[i];
      p.vx = (Math.random() - 0.5) * 6; p.vy = Math.random() * 5; p.vz = (Math.random() - 0.5) * 6;
      p.l = 2 + Math.random() * 2.2;
    }
  }

  apply(s, dt) {
    if (!s.ca) return;
    this.t += dt;
    if (s.tm) this.crew.setKits(s.tm);
    this.crew.apply(s.ca, dt, this.smooth);
    const crew = this.crew.state;

    // bola: rola conforme anda
    const [bx, by, bz] = s.ba;
    const k = this.smooth ? 1 - Math.exp(-dt * 14) : 1;
    const B = this.ball;
    const nx = this.bp ? B.position.x + (bx - B.position.x) * k : bx, nz = this.bp ? B.position.z + (bz - B.position.z) * k : bz, ny = this.bp ? B.position.y + (by - B.position.y) * k : by;
    if (this.bp) {
      const dx = nx - B.position.x, dz = nz - B.position.z, d = Math.hypot(dx, dz);
      if (d > 1e-4 && d < 3) {
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / d, 0, -dx / d), d / BALL_R);
        B.quaternion.premultiply(q);
      }
    }
    this.bp = true;
    B.position.set(nx, ny, nz);
    this.ballShadow.position.set(nx, 0.035, nz);
    const hgt = Math.max(0, ny - BALL_R);
    const bsz = 1 + hgt * 0.14;
    this.ballShadow.scale.set(bsz, 1, bsz);
    this.ballShadow.material.opacity = Math.max(0.25, 1 - hgt * 0.12);

    // indicador do seu jogador
    const mi = s.mi || 0;
    const ci = s.ct ? s.ct[mi] : -1;
    const me = ci >= 0 ? crew[ci] : null;
    const showMark = me && s.st !== ST.END && s.st !== ST.GOAL;
    this.ring.visible = !!showMark;
    this.marker.visible = !!showMark;
    if (showMark) {
      this.ring.position.set(me.x, 0.045, me.z);
      this.marker.position.set(me.x, 2.55 + Math.sin(this.t * 5) * 0.08, me.z);
      this.marker.rotation.y = this.t * 2;
    }

    // gol: papel picado na cor do time
    if (s.st === ST.GOAL && this.lastSt !== ST.GOAL) {
      const kits = kitsFor(s.tm[0], s.tm[1]);
      const kit = kits[s.gc >= 0 ? s.gc : 0].line;
      this.confetti(bx > 0 ? HL - 4 : -HL + 4, 0, [kit[0], kit[1], '#ffffff', '#ffd166'], this.pN);
    }
    this.lastSt = s.st;
    const pa = this.pGeo.attributes.position;
    for (let i = 0; i < this.pN; i++) {
      const p = this.pV[i];
      if (p.l <= 0) continue;
      p.l -= dt;
      p.vy -= 4.5 * dt;
      p.vx *= 0.99; p.vz *= 0.99;
      this.pPos[i * 3] += p.vx * dt;
      this.pPos[i * 3 + 1] = Math.max(0.05, this.pPos[i * 3 + 1] + p.vy * dt);
      this.pPos[i * 3 + 2] += p.vz * dt;
      if (p.l <= 0) this.pPos[i * 3 + 1] = -99;
    }
    pa.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;

    this.updateCamera(s, dt, nx, ny, nz, me, mi);
  }

  updateCamera(s, dt, bx, by, bz, me, mi) {
    const flip = mi === 1 ? -1 : 1;
    const cam = this.camera;
    const crew = this.crew.state;
    if (this.camSide !== flip) {
      this.camSide = flip;
      this.roofs.s.visible = flip < 0;
      this.roofs.n.visible = flip > 0;
      this.camPos.set(bx * 0.9, CAM_Y, bz * 0.25 + flip * (HW + CAM_Z));
    }
    let tx, ty, tz, px, py, pz, fov, f, cut = false;
    if (s.rp) {
      // replay: atrás do gol
      const gs = bx >= 0 ? 1 : -1;
      if (!this.lastRp) cut = true;
      tx = bx; ty = Math.max(1, by * 0.8 + 0.5); tz = bz;
      px = gs * (HL + 12); py = 7; pz = bz * 0.35 + 5 * flip;
      fov = 32; f = 1 - Math.exp(-dt * 6);
    } else if (s.st === ST.GOAL) {
      // comemoração: fecha em quem fez o gol
      let c = null;
      for (let i = 0; i < 22; i++) if (s.ca[i][4] === ANIM.CELEB) c = crew[i];
      if (this.lastRp) cut = true;
      const q = c || { x: bx, z: bz };
      tx = q.x; ty = 1.2; tz = q.z;
      px = q.x - Math.sign(q.x) * 3; py = 5.5;
      // fica do lado de dentro das placas: a arquibancada de perto tapa a visão
      pz = flip * Math.min(HW + 3, (q.z * flip) + 20);
      fov = 20; f = 1 - Math.exp(-dt * 2.6);
    } else {
      // câmera de TV: acompanha a bola de lado, sem sair muito do campo
      let fx = me ? bx * 0.74 + me.x * 0.26 : bx, fz = me ? bz * 0.66 + me.z * 0.34 : bz;
      // escanteio: enquadra a bola e a área, onde estão quem vai cabecear
      if (s.st === ST.SET && s.sp === 'corner') { fx = bx * 0.9; fz = bz * 0.56; }
      tx = Math.max(-HL + 12, Math.min(HL - 12, fx));
      tz = Math.max(-HW + 8, Math.min(HW - 8, fz));
      ty = 0.5;
      px = tx * 0.9; py = CAM_Y; pz = tz * 0.25 + flip * (HW + CAM_Z);
      fov = CAM_FOV; f = 1 - Math.exp(-dt * (this.smooth ? 2.6 : 3.4));
      if (this.lastRp) cut = true;
    }
    this.lastRp = s.rp ? 1 : 0;
    if (cut) { this.look.set(tx, ty, tz); this.camPos.set(px, py, pz); this.camFov = fov; } else {
      this.look.x += (tx - this.look.x) * f; this.look.y += (ty - this.look.y) * f; this.look.z += (tz - this.look.z) * f;
      this.camPos.x += (px - this.camPos.x) * f; this.camPos.y += (py - this.camPos.y) * f; this.camPos.z += (pz - this.camPos.z) * f;
      this.camFov += (fov - this.camFov) * Math.min(1, dt * 2.2);
    }
    cam.position.copy(this.camPos);
    cam.lookAt(this.look);
    if (Math.abs(cam.fov - this.camFov) > 0.02) { cam.fov = this.camFov; cam.updateProjectionMatrix(); }
    if (this.tier.shadows) {
      this.sun.target.position.set(this.look.x, 0, this.look.z);
      this.sun.position.set(this.look.x + 36, 90, this.look.z + 26);
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    const seen = new Set();
    this.scene.traverse(o => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      if (o.isInstancedMesh) o.dispose();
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
