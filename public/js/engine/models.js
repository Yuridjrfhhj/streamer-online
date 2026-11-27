// Modelos 3D procedurais dos itens (origem: centro da base; frente: +z).
// Itens de parede: origem no centro do verso, encostado na parede, frente em +z.
import * as THREE from 'three';
import { M, RGB } from './mats.js';
import { boxG, rboxG, cylG, sphG, torusG, planeG, icoG, mergeModel } from './geo.js';
import { ITEMS } from '/shared/items.js';
import { rng } from './textures.js';

function P(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const B = (g, mat, w, h, d, x = 0, y = 0, z = 0, rx, ry, rz) => P(g, boxG(w, h, d, mat.userData.uvScale || 1), mat, x, y, z, rx, ry, rz);
const R = (g, mat, w, h, d, r, x = 0, y = 0, z = 0, rx, ry, rz) => P(g, rboxG(w, h, d, r), mat, x, y, z, rx, ry, rz);
const C = (g, mat, rt, rb, h, x = 0, y = 0, z = 0, seg = 16, rx, ry, rz) => P(g, cylG(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
const SP = (g, mat, r, x = 0, y = 0, z = 0) => P(g, sphG(r), mat, x, y, z);

const W_LIGHT = () => M('wood:#d9b48a'), W_DARK = () => M('wood:#7a5236'), W_WHITE = () => M('wood:#f1ece4');
const BLACK = () => M('matte:#1c1d21'), MBLACK = () => M('metal:#2b2d32'), WHITE = () => M('plastic:#f1f1f1');

function legs4(g, mat, w, d, h, inset = 0.04, r = 0.022) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, mat, r, r, h, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), 10);
}
function starBase(g, chrome) {
  const mat = chrome ? M('chrome') : MBLACK();
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    B(g, mat, 0.05, 0.035, 0.3, Math.sin(a) * 0.14, 0.075, Math.cos(a) * 0.14, 0, a, 0);
    SP(g, BLACK(), 0.03, Math.sin(a) * 0.28, 0.03, Math.cos(a) * 0.28);
  }
  C(g, mat, 0.028, 0.028, 0.3, 0, 0.24, 0);
}
// ventoinha (anel + miolo); rot gira o conjunto (padrão: virada para +z)
function fan(g, x, y, z, r = 0.045, rot = [0, 0, 0], rgb = true) {
  const f = new THREE.Group();
  f.position.set(x, y, z);
  f.rotation.set(rot[0], rot[1], rot[2]);
  g.add(f);
  P(f, torusG(r, r * 0.13, 6, 20), rgb ? RGB : MBLACK());
  P(f, cylG(r * 0.35, r * 0.35, 0.01, 10), BLACK(), 0, 0, 0, Math.PI / 2, 0, 0);
}
const FAN_X = [0, Math.PI / 2, 0];   // ventoinha virada para os lados (eixo x)
const FAN_Y = [Math.PI / 2, 0, 0];   // ventoinha virada para cima/baixo (eixo y)

// ---------------------------------------------------------------- PC
function pcCase(g, def, d) {
  const { w, h, d: dp } = def.pl;
  const look = def.look;
  const body = M('glossy:' + look.color);
  const t = 0.012;
  const vents = () => { for (let i = 0; i < 3; i++) B(g, M('matte:#3a3c42'), w * 0.8, 0.004, 0.004, 0, h * (0.82 - i * 0.05), dp / 2 + 0.002); };
  if (look.open) {
    // bancada aberta: base, bandeja da placa-mãe (+x), colunas e trilhos — peças à mostra
    const frame = M('metal:' + look.color);
    B(g, frame, w, t, dp, 0, t / 2, 0);
    B(g, frame, t, h, dp, w / 2 - t / 2, h / 2, 0);
    for (const sz of [-1, 1]) {
      B(g, frame, 0.016, h - t, 0.016, -w / 2 + 0.008, (h + t) / 2, sz * (dp / 2 - 0.008));
      B(g, frame, w - t, 0.016, 0.016, -t / 2, h - 0.008, sz * (dp / 2 - 0.008));
    }
    B(g, frame, 0.016, 0.016, dp - 0.032, -w / 2 + 0.008, h - 0.008, 0);
    if (look.rgb) { B(g, RGB, w - 0.03, 0.006, 0.006, -0.01, t + 0.003, dp / 2 - 0.004); B(g, RGB, 0.006, 0.006, dp - 0.03, -w / 2 + 0.004, t + 0.003, 0); }
  } else {
    // painéis: fundo, topo, trás, lado direito (+x); frente e lado esquerdo variam com o modelo
    B(g, body, w, t, dp, 0, t / 2, 0);
    B(g, body, w, t, dp, 0, h - t / 2, 0);
    B(g, body, w, h, t, 0, h / 2, -dp / 2 + t / 2);
    B(g, body, t, h, dp, w / 2 - t / 2, h / 2, 0);
    if (look.mesh) {
      // frente de tela (mesh): moldura + grade fina na frente das ventoinhas
      const mm = M('matte:#0e0f12');
      for (const sx of [-1, 1]) B(g, body, 0.02, h, t, sx * (w / 2 - 0.01), h / 2, dp / 2 - t / 2);
      B(g, body, w, 0.03, t, 0, 0.015, dp / 2 - t / 2);
      B(g, body, w, 0.03, t, 0, h - 0.015, dp / 2 - t / 2);
      for (let i = 1; i < 14; i++) B(g, mm, w - 0.04, 0.003, 0.003, 0, 0.03 + i * (h - 0.06) / 14, dp / 2 - 0.002);
      for (let i = 1; i < 6; i++) B(g, mm, 0.003, h - 0.06, 0.003, -w / 2 + 0.02 + i * (w - 0.04) / 6, h / 2, dp / 2 - 0.002);
    } else if (look.dual) {
      const gf = B(g, M('glass'), w - 0.01, h - 0.02, 0.004, 0, h / 2, dp / 2 - 0.002);
      gf.userData.keep = true;
      for (const sx of [-1, 1]) B(g, body, 0.012, h, 0.012, sx * (w / 2 - 0.006), h / 2, dp / 2 - 0.006);
    } else if (look.glass && !look.small) B(g, M('darkglass'), w, h, t, 0, h / 2, dp / 2 - t / 2);
    else { B(g, body, w, h, t, 0, h / 2, dp / 2 - t / 2); vents(); }
    if (!look.glass) B(g, body, t, h, dp, -w / 2 + t / 2, h / 2, 0);
    else {
      const gl = B(g, M('glass'), 0.004, h - 0.02, dp - 0.02, -w / 2 + 0.002, h / 2, 0);
      gl.userData.keep = true;
      B(g, M('matte:#0c0d10'), 0.003, h - 0.03, dp - 0.03, w / 2 - t - 0.002, h / 2, 0);
    }
    if (look.rgb && look.dual) {
      // aquário: ventoinhas embaixo (soprando para cima) e na lateral de trás
      for (let i = 0; i < 3; i++) fan(g, -0.03, t + 0.012, -dp / 2 + 0.07 + i * (dp - 0.14) / 2, Math.min(0.05, w * 0.3), FAN_Y);
      for (let i = 0; i < 2; i++) fan(g, -w / 2 + 0.03, h * (0.35 + i * 0.32), -dp / 2 + t + 0.012, 0.045);
    } else if (look.rgb) {
      const n = look.big || look.mesh ? 3 : 2;
      const fz = look.mesh ? dp / 2 - t - 0.014 : dp / 2 + 0.003;
      for (let i = 0; i < n; i++) fan(g, 0, h * (0.28 + i * (0.5 / n) * 1.6), fz, Math.min(0.05, w * 0.36));
    }
    C(g, M('emit:#3ad1ff'), 0.006, 0.006, 0.004, w * 0.25, h + 0.001, dp / 2 - 0.04, 8);
  }
  // peças visíveis
  const P_ = (d && d.parts) || {};
  const def_ = it => (it ? ITEMS[it.id] : null);
  const mobo = def_(P_.mobo), cooler = def_(P_.cooler), gpu = def_(P_.gpu), psu = def_(P_.psu);
  const ix = w / 2 - t - 0.006;
  if (mobo) {
    const mh = mobo.form === 'itx' ? Math.min(h * 0.6, 0.17) : h * 0.6, md = mobo.form === 'itx' ? Math.min(dp * 0.62, 0.17) : dp * 0.62;
    B(g, M(mobo.rgb ? 'matte:#141418' : 'matte:#1d3a2a'), 0.006, mh, md, ix, h * 0.6, -dp * 0.08);
    if (mobo.rgb) B(g, RGB, 0.007, 0.006, md * 0.5, ix - 0.001, h * 0.6 - mh / 2 + 0.01, -dp * 0.08);
    const rams = (P_.ram || []).filter(Boolean);
    rams.forEach((r, i) => {
      const rd = def_(r);
      B(g, M('matte:#1a1a1a'), 0.012, 0.05, 0.008, ix - 0.012, h * 0.68, dp * 0.06 + i * 0.016);
      if (rd && rd.rgb) B(g, RGB, 0.013, 0.008, 0.008, ix - 0.012, h * 0.68 + 0.029, dp * 0.06 + i * 0.016);
    });
  }
  if (cooler) coolerModel(g, cooler, { w, h, dp, t, ix });
  if (gpu) {
    const len = Math.min(gpu.len, dp - 0.06);
    const gy = h * 0.4, gz = -dp / 2 + 0.03 + len / 2;
    B(g, M(gpu.score >= 60 ? 'matte:#202226' : 'matte:#2a2b2f'), 0.045, 0.1, len, ix - 0.03, gy, gz);
    // detalhe da marca: Radeen vermelho, NVIDEO prata
    B(g, M(/^Radeen/.test(gpu.name) ? 'matte:#b3121f' : 'metal:#aeb4bb'), 0.046, 0.006, len * 0.92, ix - 0.03, gy - 0.044, gz);
    if (gpu.rgb) B(g, RGB, 0.046, 0.008, len * 0.8, ix - 0.03, gy + 0.05, gz);
    const nf = len >= 0.28 ? 3 : len >= 0.19 ? 2 : 1;
    for (let i = 0; i < nf; i++) fan(g, ix - 0.055, gy, -dp / 2 + 0.03 + len * (i + 0.5) / nf, Math.min(0.034, len / nf / 2 - 0.004), FAN_X, false);
  }
  if (psu && !look.dual) B(g, M('matte:#151517'), w - 0.04, 0.075, dp * 0.42, 0, 0.05, -dp * 0.27);
}

// cooler do processador (dentro do gabinete): box, torre simples/dupla, water cooler (aio) ou custom (loop)
function coolerModel(g, cooler, { w, h, dp, t, ix }) {
  const kind = cooler.kind || (cooler.tier >= 3 ? 'aio' : cooler.tier === 2 ? 'tower2' : 'box');
  const cy = h * 0.72, cz = -dp * 0.06;
  if (kind === 'box') {
    C(g, M('metal:#9aa0a8'), 0.035, 0.035, 0.03, ix - 0.02, cy, cz, 14, 0, 0, Math.PI / 2);
    fan(g, ix - 0.036, cy, cz, 0.03, FAN_X, false);
    return;
  }
  if (kind === 'tower' || kind === 'tower2') {
    const fins = M('metal:#c8ccd2');
    const dual = kind === 'tower2';
    const fh = dual ? 0.12 : 0.11, fd = dual ? 0.05 : 0.06;
    if (dual) for (const s of [-1, 1]) B(g, fins, 0.075, fh, fd, ix - 0.048, cy, cz + s * 0.04);
    else B(g, fins, 0.07, fh, fd, ix - 0.045, cy, cz);
    for (let i = 0; i < 4; i++) B(g, M('chrome'), 0.006, 0.006, dual ? 0.13 : 0.07, ix - 0.02 - i * 0.012, cy + fh / 2 + 0.002, cz);
    // ventoinha na frente da torre (empurrando o ar para trás)
    const fz = dual ? cz : cz + fd / 2 + 0.006;
    const f = new THREE.Group();
    f.position.set(ix - 0.048, cy, fz);
    g.add(f);
    B(f, cooler.rgb ? M('matte:#141418') : BLACK(), 0.075, fh - 0.005, 0.012);
    P(f, torusG(0.03, 0.005, 6, 18), cooler.rgb ? RGB : MBLACK(), 0, 0, 0.007);
    if (cooler.id === 'cool_premium') B(f, M('matte:#6b4a3a'), 0.072, fh - 0.008, 0.004, 0, 0, 0.009);
    return;
  }
  // water cooler: bomba no processador e radiador no teto com ventoinhas
  const fans = cooler.fans || (cooler.tier >= 4 ? 3 : 2);
  const fr = cooler.big ? 0.05 : 0.042;
  const len = Math.min(dp - 0.06, fans * fr * 2.15 + 0.02);
  const ry = h - t - 0.02;
  C(g, kind === 'loop' ? M('chrome') : RGB, 0.025, 0.025, 0.02, ix - 0.015, cy, cz, 16, 0, 0, Math.PI / 2);
  B(g, M('matte:#18181b'), w * 0.62, 0.025, len, 0, ry, 0);
  for (let i = 0; i < fans; i++) fan(g, -0.02, ry - 0.02, -len / 2 + len * (i + 0.5) / fans, Math.min(fr, len / fans / 2 - 0.003), FAN_Y);
  const tube = M(kind === 'loop' ? 'glow:#28e0ff' : 'matte:#151517');
  const tr = kind === 'loop' ? 0.007 : 0.006;
  // mangueiras da bomba até o radiador
  for (const dz of [-0.012, 0.012]) B(g, tube, tr * 2, ry - cy - 0.012, tr * 2, ix - 0.03, (cy + ry) / 2, cz + dz);
  if (kind === 'loop') {
    // custom: reservatório de vidro com líquido, tubos rígidos e bloco na placa de vídeo
    const rx = -w * 0.12, rz = dp / 2 - 0.06;
    const res = C(g, M('glass'), 0.028, 0.028, 0.17, rx, 0.17, rz, 16);
    res.userData.keep = true;
    C(g, M('glow:#28e0ff'), 0.024, 0.024, 0.14, rx, 0.16, rz, 14);
    C(g, M('chrome'), 0.03, 0.03, 0.012, rx, 0.26, rz, 16);
    C(g, M('chrome'), 0.03, 0.03, 0.012, rx, 0.08, rz, 16);
    B(g, tube, tr * 2, ry - 0.27, tr * 2, rx, (ry + 0.27) / 2, rz);
    B(g, tube, Math.abs(ix - 0.03 - rx), tr * 2, tr * 2, (ix - 0.03 + rx) / 2, 0.12, rz);
    B(g, tube, tr * 2, tr * 2, Math.abs(rz - cz), ix - 0.03, 0.12, (rz + cz) / 2);
    B(g, tube, tr * 2, cy - 0.12, tr * 2, ix - 0.03, (cy + 0.12) / 2, cz);
    B(g, RGB, 0.004, 0.006, 0.05, ix - 0.025, cy + 0.03, cz);
  }
}

function monitor(g, def) {
  const { w, h } = def.pl;
  const look = def.look || {};
  // o painel tem o formato da resolução (um 17" 4:3 é mais quadrado que um ultrawide)
  const sw = w - 0.024, sh = def.res ? Math.min(h * 0.86, sw * def.res[1] / def.res[0]) : h * 0.66 - 0.024;
  const ph = sh + 0.024, py = h - ph / 2;
  const frame = look.white ? M('plastic:#ecedf0') : M('matte:#16171a');
  const stand = look.white ? M('metal:#d9dce1') : MBLACK();
  if (look.thin) {
    // OLED / super ultrawide: painel fino, base metálica baixinha e coluna achatada
    R(g, M('metal:#6b6f78'), Math.min(0.42, w * 0.38), 0.016, 0.17, 0.006, 0, 0.008, -0.01);
    B(g, M('metal:#6b6f78'), 0.05, py - 0.01, 0.018, 0, (py - 0.01) / 2 + 0.008, -0.04);
    R(g, frame, w, ph, 0.012, 0.004, 0, py, 0);
    B(g, frame, Math.min(0.3, w * 0.35), ph * 0.42, 0.035, 0, py, -0.022);
  } else {
    B(g, stand, w * 0.42, 0.014, 0.16, 0, 0.007, 0);
    B(g, stand, 0.04, py - 0.01, 0.03, 0, (py - 0.01) / 2, -0.03);
    R(g, frame, w, ph, 0.03, 0.008, 0, py, 0);
    B(g, frame, w * 0.4, ph * 0.5, 0.05, 0, py, -0.03);
  }
  const zs = look.thin ? 0.0065 : 0.0155;
  const scr = P(g, planeG(sw, sh), M('screenoff'), 0, py, zs);
  scr.userData.keep = true;
  scr.userData.screen = { w: sw, h: sh };
  if (def.tier >= 3) B(g, RGB, w * 0.9, 0.005, 0.005, 0, py - ph / 2 - 0.002, look.thin ? -0.008 : -0.012);
}

function keyboard(g, def) {
  const { w, h, d } = def.pl;
  const look = def.look || {};
  const keys = look.keys === 'white' ? 'kbd:white' : def.rgb ? 'kbd:rgb' : 'kbd:plain';
  B(g, look.alu ? M('metal:' + look.body) : M(look.body ? 'plastic:' + look.body : 'matte:#121316'), w, h * 0.7, d, 0, h * 0.35, 0);
  P(g, planeG(w * 0.96, d * 0.86), M(keys), 0, h * 0.71, 0, -Math.PI / 2);
  if (def.rgb) B(g, RGB, w, 0.004, 0.004, 0, 0.004, d / 2);
  if (look.alu) C(g, M('metal:#c9ccd3'), 0.012, 0.012, 0.006, w / 2 - 0.025, h * 0.72, -d / 2 + 0.02, 14);
}

function headset(g, def) {
  C(g, MBLACK(), 0.06, 0.07, 0.015, 0, 0.0075, 0);
  C(g, MBLACK(), 0.008, 0.008, 0.16, 0, 0.09, 0);
  const col = { hs_gamer: 'glossy:#b3122e', hs_studio: 'glossy:#e9e9ec', hs_wireless: 'glossy:#2b2f3a' }[def.id] || 'glossy:#26272c';
  P(g, torusG(0.085, 0.012, 6, 18, Math.PI), M(col), 0, 0.12, 0, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    C(g, M('matte:#1a1a1d'), 0.045, 0.045, 0.035, 0, 0.11, s * 0.085, 16, Math.PI / 2, 0, 0);
    if (def.rgb) P(g, torusG(0.04, 0.005, 6, 16), RGB, 0, 0.11, s * 0.104);
  }
  if (def.micTier) B(g, M('matte:#1a1a1d'), 0.006, 0.006, 0.09, 0.03, 0.08, 0.1, 0.4, 0.4, 0);
  if (def.id === 'hs_wireless') C(g, M('matte:#1a1a1d'), 0.004, 0.004, 0.03, 0.02, 0.15, -0.104, 6);
}

function mic(g, def) {
  if (def.id === 'mic_lapel') {
    // transmissor sem fio + cabinho enrolado + capsulinha com prendedor
    R(g, MBLACK(), 0.05, 0.022, 0.07, 0.006, 0, 0.011, -0.005);
    C(g, M('emit:#3ddc84'), 0.003, 0.003, 0.002, 0.015, 0.023, 0.02, 6);
    P(g, torusG(0.02, 0.0018, 4, 18), BLACK(), 0.0, 0.005, 0.045, Math.PI / 2, 0, 0);
    C(g, BLACK(), 0.005, 0.005, 0.016, 0.0, 0.01, 0.065, 8, Math.PI / 2, 0, 0);
    B(g, M('chrome'), 0.008, 0.004, 0.014, 0, 0.004, 0.065);
    return;
  }
  if (def.id === 'mic_dyn') {
    // microfone dinâmico de rádio num braço articulado preso à mesa
    const arm = MBLACK();
    B(g, arm, 0.05, 0.03, 0.07, 0, 0.015, -0.11);
    C(g, arm, 0.012, 0.012, 0.22, 0, 0.14, -0.11, 10);
    B(g, arm, 0.016, 0.016, 0.2, 0, 0.27, -0.03, -0.35, 0, 0);
    B(g, arm, 0.016, 0.016, 0.18, 0, 0.36, 0.08, 0.6, 0, 0);
    for (const [y, z] of [[0.25, -0.1], [0.3, 0.04]]) C(g, M('metal:#55585f'), 0.004, 0.004, 0.1, 0, y, z, 6, -0.35, 0, 0);
    const body = new THREE.Group();
    body.position.set(0, 0.36, 0.15);
    body.rotation.x = 0.35;
    g.add(body);
    C(body, M('matte:#1d1e22'), 0.032, 0.03, 0.16, 0, 0, 0.0, 16, Math.PI / 2, 0, 0);
    C(body, M('fabric:#2a2b30'), 0.034, 0.034, 0.05, 0, 0, 0.09, 16, Math.PI / 2, 0, 0);
    C(body, M('metal:#9aa0a8'), 0.033, 0.033, 0.01, 0, 0, 0.055, 16, Math.PI / 2, 0, 0);
    return;
  }
  if (def.id === 'mic_usb') {
    C(g, MBLACK(), 0.055, 0.065, 0.018, 0, 0.009, 0);
    C(g, MBLACK(), 0.008, 0.008, 0.12, 0, 0.07, 0);
    C(g, M('metal:#3a3d44'), 0.034, 0.034, 0.13, 0, 0.19, 0);
    SP(g, M('metal:#55585f'), 0.034, 0, 0.255, 0);
    return;
  }
  B(g, MBLACK(), 0.05, 0.05, 0.05, 0, 0.025, -0.05);
  B(g, MBLACK(), 0.02, 0.22, 0.02, 0, 0.15, -0.03, 0.35, 0, 0);
  B(g, MBLACK(), 0.02, 0.2, 0.02, 0, 0.3, 0.03, -0.9, 0, 0);
  C(g, M('metal:#2d2f35'), 0.03, 0.03, 0.15, 0, 0.32, 0.1);
  P(g, torusG(0.05, 0.004, 6, 20), MBLACK(), 0, 0.33, 0.16);
  P(g, cylG(0.048, 0.048, 0.002, 20), M('darkglass'), 0, 0.33, 0.16, Math.PI / 2, 0, 0);
}

function webcam(g, def) {
  if (def.id === 'cam_mirrorless') {
    // tripé de mesa + cabeça + câmera com lente grande e telinha
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; B(g, MBLACK(), 0.012, 0.19, 0.012, Math.sin(a) * 0.05, 0.09, Math.cos(a) * 0.05, Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45); }
    SP(g, M('metal:#3a3d44'), 0.02, 0, 0.19, 0);
    R(g, M('matte:#1b1c20'), 0.13, 0.085, 0.06, 0.012, 0, 0.245, -0.01);
    R(g, M('matte:#1b1c20'), 0.04, 0.07, 0.03, 0.01, 0.05, 0.24, 0.025);
    C(g, M('matte:#121316'), 0.034, 0.036, 0.09, 0, 0.245, 0.065, 18, Math.PI / 2, 0, 0);
    C(g, M('darkglass'), 0.028, 0.028, 0.004, 0, 0.245, 0.111, 18, Math.PI / 2, 0, 0);
    P(g, torusG(0.034, 0.003, 6, 20), M('emit:#ff2d55'), 0, 0.245, 0.1);
    B(g, M('matte:#2a2c31'), 0.03, 0.012, 0.03, 0, 0.294, -0.01);
    B(g, M('screenoff'), 0.08, 0.05, 0.003, 0, 0.245, -0.042);
    return;
  }
  if (def.id === 'cam_4k') {
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; B(g, MBLACK(), 0.01, 0.17, 0.01, Math.sin(a) * 0.04, 0.08, Math.cos(a) * 0.04, Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); }
    R(g, M('matte:#1f2024'), 0.12, 0.08, 0.1, 0.01, 0, 0.2, 0);
    C(g, M('darkglass'), 0.03, 0.035, 0.06, 0, 0.2, 0.07, 16, Math.PI / 2, 0, 0);
    C(g, M('emit:#ff2d55'), 0.004, 0.004, 0.003, 0.045, 0.235, 0.05, 8);
    return;
  }
  const { w, h } = def.pl;
  B(g, MBLACK(), 0.03, h * 0.45, 0.03, 0, h * 0.22, 0);
  R(g, M('matte:#202125'), w, h * 0.5, 0.045, 0.012, 0, h * 0.72, 0);
  C(g, M('darkglass'), 0.016, 0.016, 0.01, 0, h * 0.72, 0.024, 14, Math.PI / 2, 0, 0);
  C(g, M('emit:#3ddc84'), 0.003, 0.003, 0.003, w * 0.32, h * 0.8, 0.023, 6, Math.PI / 2, 0, 0);
}

function tripod(g, height) {
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    B(g, MBLACK(), 0.015, 0.5, 0.015, Math.sin(a) * 0.12, 0.24, Math.cos(a) * 0.12, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
  }
  C(g, MBLACK(), 0.012, 0.012, height - 0.45, 0, 0.45 + (height - 0.45) / 2, 0);
}

function lightItem(g, def, d) {
  const on = !d || d.on !== false;
  if (def.id === 'light_ring') {
    tripod(g, 1.42);
    P(g, torusG(0.2, 0.025, 8, 32), on ? M('glow:#fff6e8') : WHITE(), 0, 1.42, 0);
    B(g, MBLACK(), 0.06, 0.1, 0.01, 0, 1.42, 0.01);
  } else if (def.id === 'light_softbox') {
    tripod(g, 1.45);
    B(g, M('matte:#18181b'), 0.5, 0.5, 0.3, 0, 1.5, -0.05, -0.15, 0, 0);
    B(g, on ? M('glow:#fffaf0') : WHITE(), 0.47, 0.47, 0.01, 0, 1.52, 0.11, -0.15, 0, 0);
  } else if (def.id === 'light_key') {
    // key light de mesa: base com grampo, haste telescópica e painel inclinado
    B(g, MBLACK(), 0.08, 0.03, 0.08, 0, 0.015, -0.06);
    C(g, M('metal:#3a3d44'), 0.01, 0.01, 0.48, 0, 0.27, -0.06, 10);
    C(g, M('metal:#55585f'), 0.007, 0.007, 0.08, 0, 0.5, -0.03, 8, 0.9, 0, 0);
    const p = new THREE.Group();
    p.position.set(0, 0.5, 0.01);
    p.rotation.x = -0.25;
    g.add(p);
    R(p, M('matte:#1d1e22'), 0.34, 0.2, 0.03, 0.01, 0, 0, 0);
    B(p, on ? M('glow:#fff6ea') : WHITE(), 0.32, 0.18, 0.004, 0, 0, 0.016);
  } else if (def.id === 'light_bar') {
    // luminária de mesa com braço e cabeça em barra de LED
    C(g, MBLACK(), 0.07, 0.075, 0.02, 0, 0.01, -0.05, 20);
    C(g, M('metal:#3a3d44'), 0.008, 0.008, 0.4, 0, 0.21, -0.05, 8);
    B(g, M('metal:#3a3d44'), 0.016, 0.016, 0.16, 0, 0.41, 0.02);
    B(g, MBLACK(), 0.28, 0.02, 0.05, 0, 0.405, 0.1);
    B(g, on ? M('glow:#fff1dc') : WHITE(), 0.26, 0.004, 0.035, 0, 0.394, 0.1);
  } else if (def.id === 'light_tube') {
    // bastão de LED RGB em pé, numa base redonda
    C(g, MBLACK(), 0.13, 0.14, 0.03, 0, 0.015, 0, 24);
    C(g, M('metal:#3a3d44'), 0.02, 0.02, 0.06, 0, 0.06, 0, 12);
    C(g, on ? RGB : M('matte:#d9d9de'), 0.022, 0.022, 1.32, 0, 0.75, 0, 14);
    C(g, MBLACK(), 0.024, 0.024, 0.04, 0, 1.43, 0, 14);
  } else {
    B(g, MBLACK(), 0.08, 0.02, 0.08, 0, 0.01, 0);
    B(g, MBLACK(), 0.015, 0.16, 0.015, 0, 0.09, 0);
    R(g, on ? RGB : BLACK(), 0.3, 0.2, 0.025, 0.01, 0, 0.28, 0);
  }
}

function rig(g, def, d) {
  const al = M('metal:#b8bec6');
  const { w: W, d: D, h: H } = def.pl;
  const n = def.slots || 6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, al, 0.02, H, 0.02, sx * (W / 2 - 0.01), H / 2, sz * (D / 2 - 0.01));
  for (const y of [0.02, H - 0.01]) for (const sz of [-1, 1]) B(g, al, W, 0.02, 0.02, 0, y, sz * (D / 2 - 0.01));
  for (const sx of [-1, 1]) B(g, al, 0.02, 0.02, D, sx * (W / 2 - 0.01), H - 0.01, 0);
  B(g, al, W - 0.04, 0.012, 0.012, 0, 0.26, -D / 2 + 0.06);
  B(g, M('matte:#1d3a2a'), W - 0.06, 0.008, D * 0.55, 0, 0.12, -0.05);
  B(g, M('matte:#151517'), 0.16, 0.08, 0.15, W / 2 - 0.12, 0.07, D * 0.25);
  const gpus = (d && d.gpus) || [];
  const gap = (W - 0.16) / Math.max(1, n - 1);
  gpus.forEach((it, i) => {
    if (!it || i >= n) return;
    const gd = ITEMS[it.id];
    if (!gd) return;
    const x = -W / 2 + 0.08 + i * gap;
    const len = Math.min(gd.len, D - 0.07);
    B(g, M('matte:#232428'), 0.04, 0.11, len, x, 0.32, 0);
    B(g, M(/^Radeen/.test(gd.name) ? 'matte:#b3121f' : 'metal:#aeb4bb'), 0.041, 0.006, len * 0.9, x, 0.27, 0);
    if (gd.rgb) B(g, RGB, 0.041, 0.006, len * 0.8, x, 0.38, 0);
    fan(g, x - 0.022, 0.32, -0.06, 0.032, FAN_X, false);
  });
  if (d && d.on && gpus.some(Boolean)) C(g, M('emit:#3ddc84'), 0.006, 0.006, 0.004, W / 2 - 0.05, 0.115, D * 0.25 + 0.076, 8, Math.PI / 2, 0, 0);
}

function asic(g, def, d) {
  const on = d && d.on;
  if (def.id === 'asic_x1') {
    B(g, M('metal:#9aa1aa'), 0.4, 0.22, 0.28, 0, 0.11, 0);
    for (const s of [-1, 1]) {
      C(g, M('darkglass'), 0.085, 0.085, 0.01, s * 0.2, 0.11, 0, 20, 0, 0, Math.PI / 2);
      P(g, torusG(0.085, 0.006, 6, 20), BLACK(), s * 0.2, 0.11, 0, 0, Math.PI / 2, 0);
    }
    C(g, M(on ? 'emit:#3ddc84' : 'matte:#333'), 0.005, 0.005, 0.004, 0.12, 0.2, 0.141, 8, Math.PI / 2, 0, 0);
    return;
  }
  // caixa de alumínio com ventoinhas nas duas pontas (x), aletas no topo e LEDs de status
  const { w, d: dp, h } = def.pl;
  const bh = h * 0.86, r = Math.min(bh, dp) * 0.4;
  const pro = def.id === 'asic_x2';
  B(g, M(pro ? 'metal:#5b6068' : 'metal:#9aa1aa'), w, bh, dp, 0, bh / 2, 0);
  for (const s of [-1, 1]) {
    C(g, M('darkglass'), r, r, 0.01, s * w / 2, bh / 2, 0, 20, 0, 0, Math.PI / 2);
    P(g, torusG(r, 0.006, 6, 20), pro ? RGB : BLACK(), s * w / 2, bh / 2, 0, 0, Math.PI / 2, 0);
  }
  for (let i = 0; i < 6; i++) B(g, M('metal:#7d838c'), w * 0.7, 0.006, 0.004, 0, bh + 0.002, -dp / 2 + 0.03 + i * (dp - 0.06) / 5);
  for (let i = 0; i < (pro ? 3 : 2); i++) C(g, M(on ? (i ? 'emit:#3ad1ff' : 'emit:#3ddc84') : 'matte:#333'), 0.005, 0.005, 0.004, w * 0.3 - i * 0.02, bh * 0.85, dp / 2 + 0.001, 8, Math.PI / 2, 0, 0);
}

// placa de captura: caixinha com faixa de LED
function capture(g, def) {
  const { w, h, d } = def.pl;
  R(g, M(def.tier >= 2 ? 'matte:#16171b' : 'plastic:#202125'), w, h, d, 0.006, 0, h / 2, 0);
  B(g, def.tier >= 2 ? RGB : M('emit:#ff2d55'), w * 0.7, 0.003, 0.003, 0, h * 0.6, d / 2 + 0.001);
  for (const s of [-1, 1]) B(g, M('matte:#0b0b0d'), 0.012, h * 0.4, 0.004, s * w * 0.3, h * 0.45, -d / 2 - 0.001);
  C(g, M('emit:#3ad1ff'), 0.003, 0.003, 0.002, w * 0.38, h + 0.001, d * 0.3, 8);
}

// roteador: corpo, antenas (mais antenas nos modelos melhores) e LEDs
function router(g, def) {
  const { w, d } = def.pl;
  const tier = def.tier || 1;
  const bh = tier >= 3 ? 0.08 : 0.04;
  const body = M(tier === 2 ? 'matte:#151519' : tier >= 3 ? 'glossy:#24262d' : 'plastic:#f0f0f2');
  R(g, body, w, bh, d * 0.75, 0.012, 0, bh / 2, 0);
  if (tier === 2) { B(g, M('matte:#b3121f'), w * 0.6, 0.004, d * 0.5, 0, bh + 0.001, 0); B(g, RGB, w * 0.92, 0.004, 0.004, 0, bh * 0.5, d * 0.375 + 0.001); }
  if (tier >= 3) { P(g, torusG(Math.min(w, d) * 0.22, 0.004, 6, 24), RGB, 0, bh + 0.001, 0, Math.PI / 2, 0, 0); }
  const n = [2, 2, 4, 6][tier] || 2;
  for (let i = 0; i < n; i++) {
    // antenas atrás (no Wi-Fi 7, metade na frente), abrindo para os lados
    const back = tier < 3 || i % 2 === 0;
    const x = -w * 0.4 + i * (w * 0.8) / Math.max(1, n - 1);
    const z = back ? -d * 0.36 : d * 0.36;
    const ah = def.pl.h - bh;
    B(g, MBLACK(), 0.012, ah, 0.008, x, bh + ah / 2 - 0.004, z, back ? -0.08 : 0.08, 0, -x / (w * 0.4) * 0.12);
  }
  for (let i = 0; i < 4; i++) C(g, M(i === 0 ? 'emit:#3ddc84' : 'emit:#3ad1ff'), 0.003, 0.003, 0.002, -w * 0.25 + i * 0.03, bh * 0.55, d * 0.375 + 0.001, 6, Math.PI / 2, 0, 0);
}

// acessórios de mesa
function accessory(g, def) {
  const { w, h, d } = def.pl;
  switch (def.id) {
    case 'pad_rgb':
      B(g, M('fabric:#16171b'), w, h, d, 0, h / 2, 0);
      for (const s of [-1, 1]) {
        B(g, RGB, w, 0.003, 0.004, 0, h, s * (d / 2 - 0.002));
        B(g, RGB, 0.004, 0.003, d, s * (w / 2 - 0.002), h, 0);
      }
      return;
    case 'hs_stand':
      R(g, MBLACK(), w, 0.02, d, 0.01, 0, 0.01, 0);
      P(g, torusG(w * 0.38, 0.003, 4, 24), RGB, 0, 0.021, 0, Math.PI / 2, 0, 0);
      C(g, M('metal:#3a3d44'), 0.008, 0.01, 0.24, 0, 0.14, -0.02, 10);
      B(g, M('metal:#3a3d44'), 0.014, 0.012, 0.11, 0, 0.26, 0.01, 0.15, 0, 0);
      return;
    case 'gamepad': {
      const c = M('plastic:#f0f0f3'), k = M('plastic:#1c1d21');
      R(g, c, 0.12, 0.035, 0.07, 0.015, 0, 0.02, 0.005);
      for (const s of [-1, 1]) R(g, c, 0.045, 0.034, 0.075, 0.015, s * 0.055, 0.019, 0.028, 0, s * 0.35, 0);
      for (const s of [-1, 1]) { C(g, k, 0.011, 0.011, 0.012, s * 0.03, 0.042, 0.015, 12); C(g, k, 0.014, 0.014, 0.004, s * 0.03, 0.049, 0.015, 12); }
      ['#3ddc84', '#ff2d55', '#2f6fd1', '#ffd166'].forEach((col, i) => SP(g, M('glossy:' + col), 0.0045, 0.045 + [0, 0.011, -0.011, 0][i], 0.04, -0.012 + [0.011, 0, 0, -0.011][i]));
      B(g, k, 0.02, 0.008, 0.02, -0.045, 0.039, -0.012);
      B(g, M('emit:#3ad1ff'), 0.03, 0.002, 0.006, 0, 0.038, -0.028);
      return;
    }
    case 'spk_pair':
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.05);
        R(g, M('wood:#3a2a1f'), 0.1, h, 0.12, 0.008, x, h / 2, 0);
        C(g, M('matte:#151517'), 0.035, 0.035, 0.006, x, h * 0.4, 0.061, 20, Math.PI / 2, 0, 0);
        C(g, M('darkglass'), 0.02, 0.02, 0.008, x, h * 0.4, 0.062, 16, Math.PI / 2, 0, 0);
        C(g, M('metal:#9aa0a8'), 0.012, 0.012, 0.006, x, h * 0.78, 0.061, 14, Math.PI / 2, 0, 0);
      }
      return;
    case 'soundbar':
      R(g, M('matte:#1a1b1f'), w, h, d, 0.02, 0, h / 2, 0);
      B(g, M('fabric:#2a2b30'), w - 0.03, h * 0.7, 0.003, 0, h * 0.52, d / 2 + 0.001);
      B(g, RGB, w - 0.06, 0.004, 0.004, 0, 0.006, d / 2 + 0.002);
      return;
  }
}

// ---------------------------------------------------------------- móveis
function desk(g, def) {
  const { w, d } = def.pl;
  if (def.id === 'desk_l') {
    const top = W_DARK();
    B(g, top, 1.8, 0.035, 0.6, 0, 0.7325, -0.3);
    B(g, top, 0.6, 0.035, 0.6, 0.6, 0.7325, 0.3);
    for (const [x, z] of [[-0.86, -0.56], [0.86, -0.56], [-0.86, -0.04], [0.86, 0.56], [0.34, 0.56]]) C(g, MBLACK(), 0.025, 0.025, 0.715, x, 0.3575, z, 10);
    B(g, RGB, 1.7, 0.01, 0.01, 0, 0.71, -0.004);
    return;
  }
  if (def.id === 'desk_gamer') {
    B(g, M('matte:#17181c'), w, 0.035, d, 0, 0.7325, 0);
    B(g, RGB, w - 0.04, 0.012, 0.012, 0, 0.71, d / 2 - 0.006);
    for (const s of [-1, 1]) {
      B(g, M('glossy:#c1121f'), 0.06, 0.7, 0.06, s * (w / 2 - 0.1), 0.36, 0);
      B(g, MBLACK(), 0.08, 0.04, d - 0.04, s * (w / 2 - 0.1), 0.02, 0);
    }
    B(g, MBLACK(), w - 0.2, 0.05, 0.03, 0, 0.6, -d / 2 + 0.06);
    return;
  }
  B(g, W_LIGHT(), w, 0.035, d, 0, 0.7325, 0);
  legs4(g, MBLACK(), w, d, 0.715, 0.05, 0.02);
}

function chair(g, def) {
  switch (def.id) {
    case 'chair_plastic': {
      const m = WHITE();
      R(g, m, 0.44, 0.04, 0.42, 0.015, 0, 0.45, 0);
      R(g, m, 0.44, 0.36, 0.035, 0.015, 0, 0.68, -0.2, -0.12, 0, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(g, m, 0.018, 0.022, 0.45, sx * 0.19, 0.225, sz * 0.18, 8);
      return;
    }
    case 'chair_office':
      starBase(g, false);
      R(g, M('fabric:#3c3f46'), 0.5, 0.08, 0.48, 0.03, 0, 0.44, 0);
      R(g, M('fabric:#3c3f46'), 0.46, 0.52, 0.06, 0.03, 0, 0.78, -0.22, -0.08, 0, 0);
      for (const s of [-1, 1]) B(g, BLACK(), 0.04, 0.2, 0.25, s * 0.26, 0.56, 0);
      return;
    case 'chair_gamer': {
      starBase(g, false);
      const blk = M('leather:#1b1b1f'), red = M('leather:#c1121f');
      R(g, blk, 0.52, 0.1, 0.5, 0.04, 0, 0.46, 0);
      for (const s of [-1, 1]) R(g, red, 0.07, 0.12, 0.5, 0.03, s * 0.25, 0.5, 0);
      R(g, blk, 0.5, 0.82, 0.1, 0.04, 0, 0.92, -0.24, -0.1, 0, 0);
      for (const s of [-1, 1]) R(g, red, 0.08, 0.78, 0.12, 0.03, s * 0.23, 0.9, -0.22, -0.1, 0, 0);
      R(g, red, 0.26, 0.12, 0.08, 0.04, 0, 1.17, -0.2, -0.1, 0, 0);
      for (const s of [-1, 1]) { B(g, BLACK(), 0.05, 0.22, 0.05, s * 0.29, 0.6, 0.02); B(g, BLACK(), 0.08, 0.03, 0.24, s * 0.29, 0.71, 0.02); }
      return;
    }
    case 'chair_ergo':
      starBase(g, true);
      R(g, M('fabric:#2a2c31'), 0.52, 0.08, 0.5, 0.03, 0, 0.46, 0);
      B(g, M('chrome'), 0.04, 0.6, 0.04, 0, 0.75, -0.27, -0.12, 0, 0);
      R(g, M('fabric:#55585f'), 0.48, 0.62, 0.04, 0.03, 0, 0.86, -0.25, -0.12, 0, 0);
      R(g, M('fabric:#2a2c31'), 0.3, 0.14, 0.05, 0.03, 0, 1.2, -0.29, -0.15, 0, 0);
      for (const s of [-1, 1]) { B(g, M('chrome'), 0.03, 0.2, 0.03, s * 0.28, 0.58, 0); B(g, BLACK(), 0.07, 0.025, 0.22, s * 0.28, 0.69, 0); }
      return;
    case 'bean_bag': {
      const m = SP(g, M('fabric:#7b3fd1'), 0.4, 0, 0.27, 0);
      m.scale.set(1, 0.68, 1);
      return;
    }
  }
}

function bed(g, def) {
  const { w, d } = def.pl;
  const king = def.id === 'bed_king', dbl = def.id === 'bed_double';
  const frame = king ? M('wood:#4e3424') : dbl ? W_DARK() : W_LIGHT();
  B(g, frame, w, 0.26, d, 0, 0.2, 0);
  R(g, M('fabric:#f4f2ee'), w - 0.06, 0.2, d - 0.08, 0.05, 0, 0.42, 0.02);
  const duvet = king ? '#efe9df' : dbl ? '#6f8f84' : '#4f6fa8';
  R(g, M('fabric:' + duvet), w - 0.02, 0.08, d * 0.66, 0.04, 0, 0.53, d * 0.16);
  if (king) R(g, M('fabric:#8a6a4a'), w, 0.085, 0.35, 0.03, 0, 0.535, d * 0.35);
  const np = w > 1.3 ? 2 : 1;
  for (let i = 0; i < np; i++) R(g, M('fabric:#ffffff'), np === 2 ? w * 0.4 : 0.6, 0.11, 0.32, 0.05, np === 2 ? (i ? 1 : -1) * w * 0.22 : 0, 0.57, -d / 2 + 0.3);
  if (king) R(g, M('fabric:#cbbfa9'), w + 0.04, 1.0, 0.12, 0.05, 0, 0.7, -d / 2 - 0.02);
  else B(g, frame, w, dbl ? 0.85 : 0.6, 0.06, 0, dbl ? 0.58 : 0.45, -d / 2 + 0.03);
}

function sofa(g, def) {
  const { w, d } = def.pl;
  const col = def.id === 'sofa_big' ? '#3b4a6b' : def.id === 'armchair' ? '#c99a3b' : '#7d8590';
  const f = M('fabric:' + col);
  B(g, M('matte:#2a2a2d'), w - 0.1, 0.08, d - 0.1, 0, 0.04, 0);
  R(g, f, w, 0.32, d * 0.9, 0.05, 0, 0.24, 0);
  const n = def.id === 'armchair' ? 1 : def.id === 'sofa_big' ? 3 : 2;
  const cw = (w - 0.3) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.15 + cw * (i + 0.5);
    R(g, f, cw - 0.02, 0.14, d * 0.62, 0.05, x, 0.46, 0.06);
    R(g, f, cw - 0.02, 0.42, 0.2, 0.07, x, 0.66, -d / 2 + 0.17, -0.12, 0, 0);
  }
  for (const s of [-1, 1]) R(g, f, 0.16, 0.56, d * 0.92, 0.06, s * (w / 2 - 0.08), 0.36, 0);
}

function table(g, def) {
  const { w, h, d } = def.pl;
  if (def.id === 'tv_rack') {
    B(g, W_LIGHT(), w, h - 0.06, d, 0, (h - 0.06) / 2 + 0.06, 0);
    for (let i = 0; i < 3; i++) B(g, M('matte:#3a2c22'), 0.005, h - 0.12, 0.004, -w / 2 + w / 3 * (i + 0.5) + w / 6 - 0.001, h / 2 + 0.03, d / 2 + 0.002);
    for (const s of [-1, 1]) B(g, MBLACK(), 0.04, 0.06, d - 0.06, s * (w / 2 - 0.1), 0.03, 0);
    return;
  }
  if (def.id === 'nightstand') {
    B(g, W_WHITE(), w, h - 0.05, d, 0, (h - 0.05) / 2 + 0.05, 0);
    B(g, M('matte:#bdb6aa'), w - 0.04, 0.004, 0.004, 0, h * 0.62, d / 2 + 0.002);
    SP(g, M('gold'), 0.012, 0, h * 0.78, d / 2 + 0.01);
    legs4(g, M('gold'), w, d, 0.05, 0.04, 0.012);
    return;
  }
  const top = def.id === 'table_coffee' ? M('marble') : W_DARK();
  B(g, top, w, 0.04, d, 0, h - 0.02, 0);
  legs4(g, def.id === 'table_coffee' ? M('gold') : W_DARK(), w, d, h - 0.04, 0.06, def.id === 'table_coffee' ? 0.015 : 0.03);
  if (def.id === 'table_coffee') B(g, W_DARK(), w - 0.12, 0.02, d - 0.1, 0, 0.12, 0);
}

function tv(g, def, d) {
  if (def.id === 'console') {
    R(g, WHITE(), 0.38, 0.07, 0.28, 0.02, 0, 0.035, 0);
    B(g, M('glow:#4da3ff'), 0.3, 0.004, 0.004, 0, 0.05, 0.141);
    R(g, M('plastic:#202124'), 0.14, 0.03, 0.08, 0.015, 0.1, 0.085, 0.2, 0, 0.4, 0);
    return;
  }
  if (def.id === 'arcade') {
    const side = M('glossy:#3d1a78');
    B(g, side, 0.04, 1.75, 0.75, -0.33, 0.875, 0);
    B(g, side, 0.04, 1.75, 0.75, 0.33, 0.875, 0);
    B(g, BLACK(), 0.62, 1.75, 0.04, 0, 0.875, -0.355);
    B(g, BLACK(), 0.62, 0.9, 0.5, 0, 0.45, -0.1);
    B(g, M('matte:#26262b'), 0.62, 0.06, 0.32, 0, 0.95, 0.16, 0.25, 0, 0);
    for (let i = 0; i < 4; i++) C(g, M('glow:' + ['#ff2d55', '#ffd166', '#3ddc84', '#00d9ff'][i]), 0.018, 0.018, 0.02, -0.05 + i * 0.06, 0.99, 0.18, 10, 0.25, 0, 0);
    C(g, M('plastic:#c1121f'), 0.012, 0.012, 0.07, -0.18, 1.0, 0.18);
    SP(g, M('plastic:#c1121f'), 0.022, -0.18, 1.04, 0.18);
    const scr = P(g, planeG(0.5, 0.4), M('screenoff'), 0, 1.3, 0.05, -0.2, 0, 0);
    scr.userData.keep = true;
    scr.userData.screen = { w: 0.5, h: 0.4, arcade: true };
    B(g, BLACK(), 0.62, 0.5, 0.3, 0, 1.3, -0.12);
    B(g, M('glow:#ff4fd8'), 0.6, 0.16, 0.02, 0, 1.66, 0.2);
    return;
  }
  B(g, M('glossy:#0d0e10'), 1.12, 0.66, 0.045, 0, 0.42, 0);
  for (const s of [-1, 1]) B(g, MBLACK(), 0.05, 0.09, 0.22, s * 0.42, 0.045, 0.02, 0.3, 0, 0);
  const scr = P(g, planeG(1.08, 0.62), M('screenoff'), 0, 0.42, 0.0235);
  scr.userData.keep = true;
  scr.userData.screen = { w: 1.08, h: 0.62, tv: true };
}

function kitchen(g, def) {
  const { w, h, d } = def.pl;
  if (def.id === 'fridge_small' || def.id === 'fridge_big') {
    const big = def.id === 'fridge_big';
    R(g, big ? M('metal:#d6dade') : WHITE(), w, h, d, 0.03, 0, h / 2, 0);
    if (big) B(g, M('matte:#2b2d31'), 0.006, h - 0.1, 0.004, 0, h / 2, d / 2 + 0.002);
    else B(g, M('matte:#c9c9c9'), w - 0.04, 0.008, 0.004, 0, h * 0.68, d / 2 + 0.002);
    const hx = big ? [-0.05, 0.05] : [w / 2 - 0.08];
    for (const x of hx) B(g, M('chrome'), 0.02, big ? 0.5 : 0.3, 0.03, x, h * (big ? 0.62 : 0.5), d / 2 + 0.02);
    if (big) B(g, M('darkglass'), 0.14, 0.22, 0.006, -0.2, h * 0.6, d / 2 + 0.003);
    return;
  }
  if (def.id === 'microwave') {
    R(g, M('plastic:#e8e8ea'), w, h, d, 0.015, 0, h / 2, 0);
    B(g, M('darkglass'), w * 0.62, h * 0.7, 0.006, -w * 0.12, h / 2, d / 2 + 0.003);
    B(g, M('matte:#2b2d31'), w * 0.2, h * 0.75, 0.006, w * 0.36, h / 2, d / 2 + 0.003);
    C(g, M('emit:#3ad1ff'), 0.01, 0.01, 0.003, w * 0.36, h * 0.72, d / 2 + 0.007, 8, Math.PI / 2, 0, 0);
    return;
  }
  B(g, BLACK(), 0.2, 0.05, 0.22, 0, 0.025, 0);
  B(g, BLACK(), 0.2, 0.3, 0.07, 0, 0.15, -0.075);
  B(g, BLACK(), 0.2, 0.06, 0.2, 0, 0.29, -0.01);
  C(g, M('glass'), 0.065, 0.06, 0.14, 0, 0.12, 0.04);
  C(g, M('matte:#3b2416'), 0.058, 0.058, 0.06, 0, 0.08, 0.04);
}

function storage(g, def) {
  const { w, h, d } = def.pl;
  if (def.id === 'wardrobe') {
    B(g, W_WHITE(), w, h, d, 0, h / 2, 0);
    B(g, M('matte:#bdb6aa'), 0.006, h - 0.08, 0.004, 0, h / 2, d / 2 + 0.002);
    for (const s of [-1, 1]) B(g, M('chrome'), 0.015, 0.3, 0.02, s * 0.06, h * 0.55, d / 2 + 0.012);
    return;
  }
  if (def.id === 'chest') {
    B(g, W_DARK(), w, h, d, 0, h / 2, 0);
    B(g, M('matte:#2a1d14'), w + 0.004, 0.008, d + 0.004, 0, h * 0.78, 0);
    for (const s of [-1, 1]) B(g, M('gold'), 0.05, 0.05, 0.01, s * 0.2, h * 0.62, d / 2 + 0.006);
    return;
  }
  const wood = def.id === 'shelf_figures' ? W_WHITE() : W_DARK();
  B(g, wood, 0.03, h, d, -w / 2 + 0.015, h / 2, 0);
  B(g, wood, 0.03, h, d, w / 2 - 0.015, h / 2, 0);
  B(g, wood, w, 0.02, 0.01, 0, h / 2, -d / 2 + 0.005);
  B(g, wood, w, h, 0.01, 0, h / 2, -d / 2 + 0.005);
  const r = rng(def.id.length * 31);
  const shelves = 5;
  for (let i = 0; i < shelves; i++) {
    const y = 0.03 + i * (h - 0.06) / (shelves - 1);
    B(g, wood, w - 0.06, 0.025, d - 0.01, 0, y, 0.005);
    if (i === shelves - 1) continue;
    if (def.id === 'shelf_books') {
      let x = -w / 2 + 0.05;
      while (x < w / 2 - 0.08) {
        const bw = 0.025 + r() * 0.03, bh = 0.18 + r() * 0.12;
        B(g, M('matte:' + ['#8c2f39', '#2f4b7c', '#3a7d44', '#d9a441', '#5e3c99', '#e8e2d0', '#1d1d1d'][Math.floor(r() * 7)]), bw, bh, d * 0.75, x + bw / 2, y + 0.0125 + bh / 2, 0.01);
        x += bw + 0.004;
        if (r() < 0.08) x += 0.06;
      }
    } else {
      for (let k = 0; k < 4; k++) {
        const x = -w / 2 + 0.15 + k * 0.23;
        const col = M('glossy:' + ['#ff2d55', '#ffd166', '#00d9ff', '#3ddc84', '#9146ff'][Math.floor(r() * 5)]);
        C(g, col, 0.04, 0.05, 0.14, x, y + 0.0125 + 0.07, 0.02, 10);
        SP(g, col, 0.04, x, y + 0.0125 + 0.18, 0.02);
      }
      B(g, RGB, w - 0.08, 0.008, 0.008, 0, y + 0.02, -d / 2 + 0.02);
    }
  }
}

function decor(g, def, d) {
  if (def.id === 'aquarium') {
    B(g, BLACK(), 0.8, 0.04, 0.35, 0, 0.02, 0);
    const gl = B(g, M('glass'), 0.8, 0.42, 0.35, 0, 0.25, 0);
    gl.userData.keep = true;
    const wat = B(g, M('water'), 0.77, 0.36, 0.32, 0, 0.23, 0);
    wat.userData.keep = true;
    B(g, M('sand'), 0.77, 0.04, 0.32, 0, 0.06, 0);
    for (let i = 0; i < 4; i++) C(g, M('matte:#2e8b3e'), 0.005, 0.02, 0.2, -0.3 + i * 0.18, 0.17, -0.08 + (i % 2) * 0.1, 6);
    for (let i = 0; i < 3; i++) R(g, M('glossy:' + ['#ff7a00', '#ffd166', '#ff2d55'][i]), 0.04, 0.025, 0.012, 0.005, -0.2 + i * 0.17, 0.18 + i * 0.05, 0.02 * i);
    B(g, M('glow:#dff4ff'), 0.78, 0.02, 0.3, 0, 0.47, 0);
    return;
  }
  if (def.id === 'globe_lamp') {
    C(g, W_LIGHT(), 0.05, 0.06, 0.03, 0, 0.015, 0);
    SP(g, d && d.on === false ? M('matte:#ddd') : M('glow:#ffe2b0'), 0.09, 0, 0.13, 0);
    return;
  }
  C(g, BLACK(), 0.05, 0.05, 0.02, 0, 0.01, 0);
  C(g, M('glossy:#2f6fd1'), 0.03, 0.04, 0.12, 0, 0.08, 0, 10);
  SP(g, M('plastic:#f1c27d'), 0.035, 0, 0.17, 0);
  B(g, M('glossy:#c1121f'), 0.09, 0.08, 0.01, 0, 0.1, -0.035);
  SP(g, M('glossy:#2b1d14'), 0.036, 0, 0.185, -0.005);
}

function plant(g, def) {
  if (def.id === 'plant_big') {
    C(g, M('matte:#efece6'), 0.25, 0.2, 0.42, 0, 0.21, 0, 20);
    C(g, M('matte:#3b2a1d'), 0.23, 0.23, 0.02, 0, 0.41, 0, 20);
    const leaf = M('glossy:#2f7a3a');
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, hgt = 0.65 + (i % 3) * 0.22;
      C(g, M('matte:#3f6b2a'), 0.008, 0.01, hgt - 0.4, Math.sin(a) * 0.08, 0.4 + (hgt - 0.4) / 2, Math.cos(a) * 0.08, 5, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
      const m = SP(g, leaf, 0.2, Math.sin(a) * 0.24, hgt, Math.cos(a) * 0.24);
      m.scale.set(1, 0.12, 0.62);
      m.rotation.set(Math.cos(a) * 0.5, a, -Math.sin(a) * 0.5);
    }
    return;
  }
  if (def.id === 'bonsai') {
    B(g, M('glossy:#2a2b30'), 0.32, 0.08, 0.22, 0, 0.04, 0);
    C(g, M('wood:#5a3b25'), 0.015, 0.03, 0.18, 0, 0.17, 0, 6, 0, 0, 0.3);
    C(g, M('wood:#5a3b25'), 0.01, 0.015, 0.12, 0.05, 0.27, 0, 6, 0, 0, -0.6);
    for (const [x, y, s] of [[-0.06, 0.28, 0.08], [0.09, 0.32, 0.07], [0.02, 0.36, 0.06]]) {
      const m = P(g, icoG(s, 1), M('matte:#3e7d32'), x, y, 0);
      m.scale.set(1.4, 0.7, 1.2);
    }
    return;
  }
  C(g, M('matte:#b5653d'), 0.12, 0.09, 0.22, 0, 0.11, 0, 16);
  C(g, M('matte:#3b2a1d'), 0.11, 0.11, 0.015, 0, 0.215, 0, 16);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const m = P(g, icoG(0.07, 0), M('matte:#4f9a3e'), Math.sin(a) * 0.06, 0.3 + (i % 2) * 0.08, Math.cos(a) * 0.06);
    m.scale.set(0.8, 1.4, 0.8);
  }
}

function wallItem(g, def, d) {
  const { w, h, d: dp } = def.pl;
  switch (def.id) {
    case 'poster_game':
      B(g, BLACK(), w, h, 0.015, 0, 0, 0.0075);
      P(g, planeG(w - 0.03, h - 0.03), M('poster:' + ((d && d.v) || 0)), 0, 0, 0.016);
      return;
    case 'painting':
      B(g, M('wood:#3b2a1d'), w, h, 0.035, 0, 0, 0.0175);
      P(g, planeG(w - 0.06, h - 0.06), M('painting:' + ((d && d.v) || 0)), 0, 0, 0.036);
      return;
    case 'neon_live':
      B(g, M('darkglass'), w, h, 0.015, 0, 0, 0.0075);
      P(g, planeG(w - 0.04, h - 0.04), d && d.on === false ? M('matte:#222') : M('neon:AO VIVO'), 0, 0, 0.016);
      return;
    case 'led_strip':
      B(g, d && d.on === false ? BLACK() : RGB, w, h, dp, 0, 0, dp / 2);
      return;
    case 'hex_lights': {
      const pos = [[0, 0], [-0.21, 0.12], [0.21, 0.12], [-0.21, -0.12], [0.21, -0.12], [0, 0.24], [0, -0.24]];
      for (const [x, y] of pos) C(g, d && d.on === false ? M('matte:#ddd') : RGB, 0.12, 0.12, 0.02, x, y, 0.01, 6, Math.PI / 2, 0, 0);
      return;
    }
    case 'wall_shelf':
      B(g, W_LIGHT(), w, 0.03, dp, 0, 0, dp / 2);
      for (const s of [-1, 1]) B(g, MBLACK(), 0.02, 0.12, 0.15, s * (w / 2 - 0.1), -0.07, 0.075);
      return;
    case 'wall_clock':
      C(g, WHITE(), 0.17, 0.17, 0.03, 0, 0, 0.015, 32, Math.PI / 2, 0, 0);
      P(g, torusG(0.17, 0.012, 6, 32), BLACK(), 0, 0, 0.03);
      B(g, BLACK(), 0.012, 0.12, 0.006, 0, 0.05, 0.034, 0, 0, -0.5);
      B(g, BLACK(), 0.012, 0.08, 0.006, 0.02, -0.02, 0.036, 0, 0, 2.2);
      return;
    default:
      if (def.cat === 'plaque') {
        B(g, M('matte:#121216'), w, h, dp, 0, 0, dp / 2);
        P(g, planeG(w - 0.04, h - 0.04), M('plaque:' + def.id), 0, 0, dp + 0.001);
      }
  }
}

function rug(g, def) {
  if (def.id === 'rug_round') {
    C(g, M('carpet:#5b3b8c'), 0.8, 0.8, 0.012, 0, 0.006, 0, 40);
    C(g, M('carpet:#2c1d48'), 0.55, 0.55, 0.014, 0, 0.007, 0, 40);
    return;
  }
  B(g, M('carpet:#8e5b3c'), 2.0, 0.012, 1.4, 0, 0.006, 0);
  B(g, M('carpet:#d9c7a7'), 1.7, 0.014, 1.1, 0, 0.007, 0);
}

function lamp(g, def, d) {
  const on = !d || d.on !== false;
  const shade = on ? M('lampshade:#f6ead2') : M('matte:#e9dfc9');
  if (def.id === 'lamp_floor') {
    C(g, MBLACK(), 0.16, 0.18, 0.03, 0, 0.015, 0, 20);
    C(g, MBLACK(), 0.014, 0.014, 1.42, 0, 0.74, 0, 8);
    C(g, shade, 0.14, 0.22, 0.26, 0, 1.52, 0, 20);
    return;
  }
  SP(g, M('glossy:#3b6e8f'), 0.08, 0, 0.1, 0);
  C(g, M('gold'), 0.01, 0.01, 0.14, 0, 0.23, 0, 8);
  C(g, shade, 0.08, 0.12, 0.14, 0, 0.36, 0, 18);
}

function workbench(g) {
  B(g, M('wood:#c89a62'), 1.6, 0.06, 0.7, 0, 0.89, 0);
  legs4(g, M('metal:#4a5560'), 1.6, 0.7, 0.86, 0.06, 0.03);
  B(g, M('metal:#4a5560'), 1.5, 0.03, 0.6, 0, 0.2, 0);
  B(g, M('matte:#d8c9a8'), 1.6, 0.7, 0.03, 0, 1.3, -0.33);
  const tools = ['#c1121f', '#2f6fd1', '#ffd166', '#3a3d44', '#3ddc84'];
  for (let i = 0; i < 7; i++) B(g, M('glossy:' + tools[i % 5]), 0.03, 0.16 + (i % 3) * 0.05, 0.02, -0.6 + i * 0.2, 1.33, -0.31);
  B(g, M('metal:#5d6670'), 0.14, 0.08, 0.12, 0.6, 0.96, 0.15);
}

function box(g) {
  R(g, M('cardboard'), 0.5, 0.38, 0.42, 0.012, 0, 0.19, 0);
}

// ---------------------------------------------------------------- despachante
const BY_CAT = {
  case: pcCase, monitor, keyboard, headset, mic, webcam, light: lightItem, rig, asic, capture, router, acc: accessory,
  desk, chair, bed, sofa, table, tv, kitchen, storage, decor, plant, wall: wallItem, plaque: wallItem, rug, lamp, work: workbench,
};
const MISC = {
  mouse(g, def) {
    const { w, h, d } = def.pl;
    const col = def.look && def.look.color ? 'plastic:' + def.look.color : def.id === 'mouse_pro' ? 'plastic:#f2f2f2' : 'plastic:#1b1c20';
    R(g, M(col), w, h, d, 0.02, 0, h / 2, 0);
    if (def.rgb) B(g, RGB, 0.008, 0.004, d * 0.6, 0, h + 0.001, -0.005);
    if (def.tier >= 4) B(g, M('matte:#111'), 0.006, 0.003, d * 0.25, 0, h + 0.0005, d * 0.18);
  },
  green(g) {
    for (const s of [-1, 1]) { C(g, MBLACK(), 0.015, 0.015, 1.9, s * 0.74, 0.95, 0, 8); B(g, MBLACK(), 0.04, 0.03, 0.3, s * 0.74, 0.015, 0); }
    B(g, MBLACK(), 1.5, 0.03, 0.03, 0, 1.88, 0);
    B(g, M('matte:#1fae4a'), 1.45, 1.72, 0.01, 0, 1.0, 0.02);
  },
  deck(g, def) {
    const { w, d } = def.pl;
    R(g, BLACK(), w, 0.03, d, 0.008, 0, 0.02, 0, -0.25, 0, 0);
    P(g, planeG(w * 0.84, d * 0.66), M('kbd:rgb'), 0, 0.037, 0.004, -Math.PI / 2 - 0.25, 0, 0);
  },
};

export function buildModel(id, d) {
  const def = ITEMS[id];
  const g = new THREE.Group();
  if (!def) return g;
  const fn = MISC[def.cat] || BY_CAT[def.cat];
  if (fn) fn(g, def, d || {});
  else B(g, M('plastic:#ff00ff'), 0.3, 0.3, 0.3, 0, 0.15, 0);
  return g;
}

export function buildBox() { const g = new THREE.Group(); box(g); return g; }

// Modelo otimizado (merge por material), pronto para a cena
export function itemObject(id, d, opts = {}) {
  const g = buildModel(id, d);
  mergeModel(g, { cast: opts.cast !== false, receive: true });
  return g;
}

// Áreas onde dá para apoiar itens em cima: [x0, z0, x1, z1, altura] em coordenadas locais
export function surfacesOf(id) {
  const def = ITEMS[id];
  if (!def || !def.pl || !def.pl.surf) return [];
  if (id === 'desk_l') return [[-0.9, -0.6, 0.9, 0, 0.75], [0.3, 0, 0.9, 0.6, 0.75]];
  if (id === 'wall_shelf') return [[-0.4, 0, 0.4, 0.22, 0.015]];
  const { w, d } = def.pl;
  return [[-w / 2, -d / 2, w / 2, d / 2, def.pl.surf]];
}
