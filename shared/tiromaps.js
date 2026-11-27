// Tiro Certo: os três mapas urbanos e a parte do mundo que servidor e jogador precisam igual (colisão e navegação).
// Todo mapa é simétrico: girando 180 graus, o lado de um time vira o do outro, para ninguém sair em vantagem.

export const STEP = 0.55;        // o que o jogador sobe andando
const NAV_STEP = 0.82;           // o que os bots aceitam subir entre uma célula e outra
const OVERHEAD = 2.2;            // o que começa acima disso não atrapalha quem anda no térreo

function builder(half) {
  const B = [];
  const add = (kind, x, z, w, d, h, y = 0, color = null, extra = {}) => {
    const b = { kind, x, z, w, d, h, y, color, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: y, y1: y + h, ...extra };
    B.push(b);
    return b;
  };
  // coloca a peça e a sua cópia girada 180 graus
  const both = (kind, x, z, w, d, h, y = 0, color = null, extra = {}) => {
    add(kind, x, z, w, d, h, y, color, extra);
    add(kind, -x, -z, w, d, h, y, color, { ...extra, turned: !extra.turned });
  };
  // escada: sobe a partir de (x, z) na direção (dx, dz), um degrau sólido por vez
  const stairs = (x, z, dx, dz, width, top, y = 0, mirror = true) => {
    const rise = 0.4, run = 0.62, n = Math.round((top - y) / rise);
    const put = mirror ? both : add;
    for (let i = 0; i < n; i++) {
      const px = x + dx * run * (i + 0.5), pz = z + dz * run * (i + 0.5);
      const h = (i + 1) * (top - y) / n;
      put('step', px, pz, dx ? run : width, dz ? run : width, h, y, null, { top });
    }
  };
  // construção com interior: paredes com vão de porta, verga em cima e laje por cima de tudo
  const room = (x, z, w, d, h, color, doors = [], { mirror = true, style = 'shop', roof = true } = {}) => {
    const put = mirror ? both : add;
    const T = 0.3;
    const wall = (side, ax, az, len, horiz) => {
      const here = doors.filter(o => o[0] === side).sort((p, q) => p[1] - q[1]);
      let from = -len / 2;
      const seg = (a, b) => {
        if (b - a < 0.05) return;
        const c = (a + b) / 2;
        put('rwall', horiz ? ax + c : ax, horiz ? az : az + c, horiz ? b - a : T, horiz ? T : b - a, h, 0, color, { style, horiz });
      };
      for (const [, off, wd] of here) {
        seg(from, off - wd / 2);
        const c = off;
        put('rwall', horiz ? ax + c : ax, horiz ? az : az + c, horiz ? wd : T, horiz ? T : wd, h - 2.4, 2.4, color, { style, horiz, lintel: true });
        from = off + wd / 2;
      }
      seg(from, len / 2);
    };
    wall('s', x, z - d / 2 + T / 2, w, true);
    wall('n', x, z + d / 2 - T / 2, w, true);
    wall('w', x - w / 2 + T / 2, z, d - T * 2, false);
    wall('e', x + w / 2 - T / 2, z, d - T * 2, false);
    if (roof) put('slab', x, z, w, d, 0.3, h, color);
  };
  const edges = h => {
    for (const [x, z, w, d] of [[0, -half - 1, half * 2 + 4, 2], [0, half + 1, half * 2 + 4, 2], [-half - 1, 0, 2, half * 2 + 4], [half + 1, 0, 2, half * 2 + 4]]) add('edge', x, z, w, d, h);
  };
  return { B, add, both, stairs, room, edges };
}

const PAL = {
  bldg: ['#a9988a', '#8c8f96', '#b08a6a', '#7f8a83', '#9c7f7a', '#6f7788'],
  car: ['#b23a30', '#2d5f8a', '#d9d6cf', '#2e2f33', '#c9a13a', '#3f6e4f', '#7d7f84'],
  house: ['#e27d60', '#e8b84a', '#4ea5a5', '#c76b98', '#7fb069', '#f0e4c8', '#6d8fd6', '#d9534f'],
};

// ---------------------------------------------------------------- Cruzamento: centro da cidade, fim de tarde
function cruzamento() {
  const half = 36;
  const { B, add, both, stairs, room, edges } = builder(half);
  edges(16);
  // quarteirão perto do time de cima: prédio alto e loja com interior
  both('bldg', 14, 28.5, 10, 13, 15, 0, PAL.bldg[0], { floors: 5 });
  both('bldg', 30.5, 29, 9, 12, 11, 0, PAL.bldg[1], { floors: 3 });
  room(27, 14, 14, 10, 3.6, '#cfc5b4', [['s', 0, 2.6], ['n', 3.5, 2], ['w', 1, 1.8]]);
  stairs(21, 19.8, 1, 0, 2.2, 3.9);       // escada para o teto da loja
  both('counter', 24, 16.5, 5, 0.8, 1, 0, '#6b4a2b');
  both('counter', 30.5, 11, 0.8, 3.6, 1, 0, '#6b4a2b');
  both('shelf', 32.9, 16.5, 1.6, 0.6, 1.9, 0);
  both('shelf', 29, 18, 2.4, 0.6, 1.9, 0);
  // pátio dos fundos
  both('dumpster', 23, 23, 2.2, 1.3, 1.3);
  both('dumpster', 23, 25, 1.3, 2.2, 1.3);
  both('crate', 22.4, 32, 1.2, 1.2, 1.2);
  both('crate', 23.6, 32, 1.2, 1.2, 1.2);
  both('crate', 23, 32, 1.2, 1.2, 1.2, 1.2);
  // estacionamento do outro lado
  both('bldg', 29.5, -29.5, 11, 11, 12, 0, PAL.bldg[2], { floors: 4 });
  both('booth', 11.5, -11.5, 2.2, 2.2, 2.6, 0, '#2f6fd1');
  for (const [x, z, c] of [[14, -16, 0], [19, -16, 1], [24, -16, 3], [14, -28, 4], [19, -28, 5]]) both('car', x, z, 1.9, 4.2, 1.34, 0, PAL.car[c], { rotated: true });
  both('barrier', 19, -22, 12, 0.6, 1.05);
  both('barrier', 30, -18, 0.6, 9, 1.05);
  // rua: ônibus, carros, barreiras e a banca de jornal
  both('bus', -3, 16, 2.6, 9.5, 3.1, 0, '#d8742a', { rotated: true });
  both('car', 3.4, 24, 1.9, 4.2, 1.34, 0, PAL.car[2], { rotated: true });
  both('car', 16, 3.4, 4.2, 1.9, 1.34, 0, PAL.car[0]);
  both('car', 26, -3.4, 4.2, 1.9, 1.34, 0, PAL.car[6]);
  both('van', 21, 3.3, 4.8, 2.1, 2.1, 0, '#e9e7e2');
  both('barrier', 0, 7, 7, 0.6, 1.05);
  both('barrier', 8, 2.5, 0.6, 5, 1.05);
  both('kiosk', 7.8, 12, 2.4, 2.4, 2.5, 0, '#2c7a4b');
  both('planter', 7.6, 19, 1.5, 1.5, 0.72);
  both('planter', 7.6, 31, 1.5, 1.5, 0.72);
  both('planter', 19, 7.6, 1.5, 1.5, 0.72);
  both('planter', 31, 7.6, 1.5, 1.5, 0.72);
  both('fence', 0, 34.4, 12, 0.3, 2.2);
  both('fence', 34.4, 0, 0.3, 12, 2.2);
  const spawn = [[-3, -33], [3, -33], [0, -29.5], [-5, -30], [5, -30], [7.5, -33], [-7.5, -33], [0, -33.5]];
  return {
    id: 'cruzamento', name: 'Cruzamento', sub: 'Centro da cidade, fim de tarde', half, boxes: B,
    spawns: [spawn, spawn.map(([x, z]) => [-x, -z])],
    roads: [[-half, -6, half, 6, 'x'], [-6, -half, 6, half, 'z']],
    walks: [[-half, -9, -6, -6], [6, -9, half, -6], [-half, 6, -6, 9], [6, 6, half, 9], [-9, -half, -6, -9], [-9, 9, -6, half], [6, -half, 9, -9], [6, 9, 9, half]],
    lots: [[9, -35, 35, -9], [-35, 9, -9, 35]],
    lamps: [[9.2, 8.6], [-9.2, -8.6], [9.2, -8.6], [-9.2, 8.6], [7, 27], [-7, -27], [27, 7], [-27, -7]],
    theme: { key: 'tarde', sky: ['#31456e', '#8c7a96', '#ee9f6b', '#ffd6a6', '#7b6f66', '#3d362f'], fog: '#d9a07c', fogNear: 34, sun: ['#ffc78e', 2.7, [-34, 28, -20]], hemi: ['#ffdcb8', '#4c4238', 1.3], sunSprite: [-190, 62, -115], night: false, far: 1 },
  };
}

// ---------------------------------------------------------------- Viaduto: pista elevada e galpões, à noite
function viaduto() {
  const half = 36;
  const { B, add, both, stairs, room, edges } = builder(half);
  edges(14);
  const DY = 5.2, DT = 0.4, TOP = DY + DT;
  // o tabuleiro do viaduto e os pilares
  add('deck', 0, 0, 12, 52, DT, DY);
  for (const z of [-22, -11, 0, 11, 22]) for (const s of [-1, 1]) add('pillar', s * 4.4, z, 1.1, 1.1, DY);
  // guarda-corpo do viaduto, com vão para as escadas do meio
  both('rail', 5.85, -11, 0.3, 30, 1, TOP);
  both('rail', 5.85, 19, 0.3, 14, 1, TOP);
  both('rail', -2.8, 25.85, 6.4, 0.3, 1, TOP, null, { skip: true });
  // rampas das pontas (cada time sobe pela sua) e escadas do meio
  for (const s of [-1, 1]) stairs(0, s * 35.2, 0, -s, 12, TOP, 0, false);
  stairs(15.5, 10, -1, 0, 3, TOP);
  // pista de baixo: carros atravessados
  both('car', -1.5, 8, 4.2, 1.9, 1.34, 0, PAL.car[1]);
  both('car', 2, 17, 1.9, 4.2, 1.34, 0, PAL.car[3], { rotated: true });
  both('barrier', -1.5, 14, 5, 0.6, 1.05);
  both('van', 11, 3.2, 4.8, 2.1, 2.1, 0, '#c9c6bf');
  both('truck', 24, 3.4, 7.5, 2.6, 3.2, 0, '#b04a2c');
  both('barrier', 12, -2.8, 7, 0.6, 1.05);
  // galpão com interior
  room(23, -19, 22, 16, 5, '#7c7f86', [['n', -6, 3.4], ['n', 6, 3.4], ['w', 3, 2.6], ['s', 0, 2.6]], { style: 'shed' });
  both('crate', 18, -21, 1.3, 1.3, 1.3);
  both('crate', 18, -19.7, 1.3, 1.3, 1.3);
  both('crate', 18, -20.4, 1.3, 1.3, 1.3, 1.3);
  both('crate', 28, -16, 1.3, 1.3, 1.3);
  both('crate', 29.3, -16, 1.3, 1.3, 1.3);
  both('shelf', 23, -25, 6, 1, 3, 0);
  both('shelf', 30, -24, 1, 5, 3, 0);
  both('van', 16, -15, 2.1, 4.8, 2.1, 0, '#3d6e8a', { rotated: true });
  // pátio de contêineres
  const COL = ['#a8452b', '#2d6a8e', '#3f7d4e', '#c98a24', '#7a3b6e'];
  both('cont', 17, 15, 2.44, 6.1, 2.6, 0, COL[0], { rotated: true });
  both('cont', 21, 18, 6.1, 2.44, 2.6, 0, COL[1]);
  both('cont', 21, 18, 6.1, 2.44, 2.6, 2.6, COL[2]);
  both('cont', 30, 13, 2.44, 6.1, 2.6, 0, COL[3], { rotated: true });
  both('cont', 27, 25, 6.1, 2.44, 2.6, 0, COL[4]);
  both('cont', 18, 28, 2.44, 6.1, 2.6, 0, COL[2], { rotated: true });
  both('dumpster', 11, 26, 2.2, 1.3, 1.3);
  both('barrel', 12, 22, 0.66, 0.66, 0.98);
  both('barrel', 12.7, 22.6, 0.66, 0.66, 0.98);
  both('barrel', 33, 20, 0.66, 0.66, 0.98);
  both('fence', 34.4, 0, 0.3, 12, 2.4);
  const spawn = [[-9, -33], [9, -33], [-12, -30.5], [12, -30.5], [-8, -29], [8, -29], [-15, -33], [15, -33]];
  return {
    id: 'viaduto', name: 'Viaduto', sub: 'Pista elevada e galpões, à noite', half, boxes: B,
    spawns: [spawn, spawn.map(([x, z]) => [-x, -z])],
    roads: [[-half, -6, half, 6, 'x'], [-6, -half, 6, half, 'z']],
    walks: [[-half, -8, -6, -6], [6, -8, half, -6], [-half, 6, -6, 8], [6, 6, half, 8]],
    lots: [[8, 10, 35, 35], [-35, -35, -8, -10]],
    lamps: [[7, 8], [-7, -8], [7, -8], [-7, 8], [20, 8], [-20, -8], [32, -8], [-32, 8]],
    deckTop: TOP,
    theme: { key: 'noite', sky: ['#060914', '#0d1426', '#1a2340', '#3a3550', '#14151c', '#0a0b10'], fog: '#1b2238', fogNear: 30, sun: ['#c2d0ff', 1.5, [24, 44, -30]], hemi: ['#a3b4e6', '#4a4a58', 2.3], night: true, far: 1 },
  };
}

// ---------------------------------------------------------------- Ladeira: casinhas coloridas, vielas e lajes
function ladeira() {
  const half = 36;
  const { B, add, both, stairs, room, edges } = builder(half);
  edges(12);
  // quadra de esportes no meio
  add('court', 0, 0, 20, 12, 0.02);
  both('fence', 10.3, 0, 0.3, 7, 2.4);
  both('fence', 0, 6.3, 8, 0.3, 2.4);
  both('goal', 9.3, 0, 0.5, 2.4, 1.6);
  // casas: [x, z, largura, fundo, altura, cor]
  const H = (x, z, w, d, h, c) => both('house', x, z, w, d, h, 0, PAL.house[c], { floors: Math.round(h / 3) });
  H(14.5, 11, 6, 6, 3, 0);
  H(23.5, 11, 7, 6, 6, 2);
  H(32, 11, 6, 7, 3, 4);
  H(14, 21, 7, 7, 6, 1);
  H(24, 21, 6, 7, 3, 3);
  H(32.5, 22, 5, 8, 6, 5);
  H(14.5, 31.5, 6, 5, 3, 6);
  H(24, 31.5, 8, 5, 3, 7);
  H(14.5, -11, 6, 6, 6, 3);
  H(24, -11, 7, 6, 3, 6);
  H(32, -11, 6, 7, 6, 1);
  H(14, -21, 7, 7, 3, 2);
  H(24, -21.5, 6, 6, 6, 0);
  H(32.5, -22, 5, 8, 3, 7);
  // barzinho com interior na esquina
  room(5.5, -21, 8, 8, 3, '#e8b84a', [['n', 0, 2.2], ['e', -1, 1.8]], { style: 'bar' });
  both('counter', 4, -23.2, 4, 0.7, 1, 0, '#6b4a2b');
  // escadas para as lajes
  stairs(17.8, 7.2, 1, 0, 1.5, 3.3);
  stairs(11.2, 26, 0, -1, 1.5, 3.3);
  stairs(27.8, -7.5, 0, -1, 1.5, 3.3);
  // caixas d'água nas lajes
  both('tank', 14.5, 11, 1.5, 1.5, 1.3, 3.3);
  both('tank', 24, 21, 1.5, 1.5, 1.3, 3.3);
  both('tank', 24, -11, 1.5, 1.5, 1.3, 3.3);
  both('tank', 14, -21, 1.5, 1.5, 1.3, 3.3);
  // mureta e tralha nas vielas
  both('lowwall', 8.5, 11, 0.4, 5, 1.05, 0, '#b9b2a6');
  both('lowwall', 8.5, -12, 0.4, 5, 1.05, 0, '#b9b2a6');
  both('lowwall', 19.5, 16, 4, 0.4, 1.05, 0, '#b9b2a6');
  both('lowwall', 28, -16, 4, 0.4, 1.05, 0, '#b9b2a6');
  both('moto', 3, 12, 0.7, 1.9, 1.05, 0, '#c0392b');
  both('moto', -6.5, 18, 0.7, 1.9, 1.05, 0, '#2471a3');
  both('car', -4, 26, 1.9, 4.2, 1.34, 0, PAL.car[4], { rotated: true });
  both('car', 4.5, 15.5, 1.9, 4.2, 1.34, 0, PAL.car[5], { rotated: true });
  both('barrel', 19, 26.5, 0.66, 0.66, 0.98);
  both('barrel', 19.6, 27.2, 0.66, 0.66, 0.98);
  both('crate', 28, 26.5, 1.1, 1.1, 1.1);
  both('crate', 29.1, 26.5, 1.1, 1.1, 1.1);
  both('crate', -8.5, 21, 1.1, 1.1, 1.1);
  both('planter', 2, 21, 1.4, 1.4, 0.72);
  both('planter', -9, 30, 1.4, 1.4, 0.72);
  const spawn = [[-4, -33], [4, -33], [0, -30], [-9, -33], [9, -33], [-6.5, -29.5], [14, -33.5], [0, -34]];
  return {
    id: 'ladeira', name: 'Ladeira', sub: 'Vielas e lajes coloridas, de manhã', half, boxes: B,
    spawns: [spawn, spawn.map(([x, z]) => [-x, -z])],
    roads: [[-11, -half, 11, -6.5, 'z'], [-11, 6.5, 11, half, 'z']],
    walks: [],
    lots: [],
    lamps: [[10.8, 7.2], [-10.8, -7.2], [10.8, 28], [-10.8, -28]],
    wires: true,
    theme: { key: 'manha', sky: ['#4f8fd6', '#8ec0ea', '#cfe6f5', '#f4f1e2', '#8b8676', '#57534a'], fog: '#c9dcea', fogNear: 40, sun: ['#fff1d6', 2.8, [30, 46, 24]], hemi: ['#dcecff', '#6a6250', 1.35], night: false, far: 1 },
  };
}

export const TIRO_MAPS = { cruzamento: cruzamento(), viaduto: viaduto(), ladeira: ladeira() };
export const TIRO_MAP_IDS = Object.keys(TIRO_MAPS);
export const tiroMap = id => TIRO_MAPS[id] || TIRO_MAPS.cruzamento;

// ---------------------------------------------------------------- colisão
// raio contra o mundo (caixas + chão). Devolve { t, nx, ny, nz } ou null
export function rayWorld(B, ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT, nx = 0, ny = 0, nz = 0, hit = false;
  if (dy < -1e-5) { const t = -oy / dy; if (t > 0 && t < best) { best = t; nx = 0; ny = 1; nz = 0; hit = true; } }
  const ix = dx !== 0 ? 1 / dx : 1e9, iy = dy !== 0 ? 1 / dy : 1e9, iz = dz !== 0 ? 1 / dz : 1e9;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    const t1x = (b.x0 - ox) * ix, t2x = (b.x1 - ox) * ix;
    const t1y = (b.y0 - oy) * iy, t2y = (b.y1 - oy) * iy;
    const t1z = (b.z0 - oz) * iz, t2z = (b.z1 - oz) * iz;
    const minx = t1x < t2x ? t1x : t2x, maxx = t1x < t2x ? t2x : t1x;
    const miny = t1y < t2y ? t1y : t2y, maxy = t1y < t2y ? t2y : t1y;
    const minz = t1z < t2z ? t1z : t2z, maxz = t1z < t2z ? t2z : t1z;
    const tn = Math.max(minx, miny, minz), tf = Math.min(maxx, maxy, maxz);
    if (tn > tf || tf < 0 || tn < 0.001 || tn >= best) continue;
    best = tn; hit = true;
    if (tn === minx) { nx = dx > 0 ? -1 : 1; ny = 0; nz = 0; }
    else if (tn === miny) { nx = 0; ny = dy > 0 ? -1 : 1; nz = 0; }
    else { nx = 0; ny = 0; nz = dz > 0 ? -1 : 1; }
  }
  return hit ? { t: best, nx, ny, nz } : null;
}

// empurra um círculo (x, z) para fora das caixas que atravessam a altura do corpo
export function pushOut(B, p, r, feet, head) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (b.y1 <= feet + STEP || b.y0 >= head) continue;
      const cx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x;
      const cz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z;
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + dx / d * r;
        p.z = cz + dz / d * r;
      } else {
        // centro dentro da caixa: sai pelo lado mais próximo
        const l = p.x - b.x0, R = b.x1 - p.x, n = p.z - b.z0, s = b.z1 - p.z;
        const m = Math.min(l, R, n, s);
        if (m === l) p.x = b.x0 - r; else if (m === R) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
}

// altura do chão embaixo do círculo, só contando o que dá para alcançar a partir de "feet"
export function groundAt(B, x, z, r, feet) {
  let g = 0;
  const lim = feet + STEP;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (b.y1 > lim || b.y1 <= g) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.y1;
  }
  return g;
}

// teto em cima da cabeça, para o pulo não atravessar a laje
export function ceilingAt(B, x, z, r, head) {
  let c = 1e9;
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (b.y0 < head - 0.3 || b.y0 >= c) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) c = b.y0;
  }
  return c;
}

// ---------------------------------------------------------------- navegação dos bots (térreo)
export function makeNav(map) {
  const B = map.boxes, HALF = map.half;
  const N = HALF * 2;
  const H = new Float32Array(N * N);
  const idx = (cx, cz) => cz * N + cx;
  for (let cz = 0; cz < N; cz++) {
    for (let cx = 0; cx < N; cx++) {
      const x0 = cx - HALF + 0.05, x1 = x0 + 0.9, z0 = cz - HALF + 0.05, z1 = z0 + 0.9;
      let h = 0;
      for (const b of B) if (b.y0 < OVERHEAD && x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1 && b.y1 > h) h = b.y1;
      H[idx(cx, cz)] = h;
    }
  }
  const toCell = v => Math.max(0, Math.min(N - 1, Math.floor(v + HALF)));
  const can = (a, b) => Math.abs(H[a] - H[b]) <= NAV_STEP;
  const G = new Float32Array(N * N), F = new Float32Array(N * N), From = new Int32Array(N * N), Stamp = new Int32Array(N * N);
  let stamp = 0;
  const heap = [];
  const push = i => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (F[heap[p]] <= F[heap[c]]) break; const t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && F[heap[l]] < F[heap[m]]) m = l;
        if (r < heap.length && F[heap[r]] < F[heap[m]]) m = r;
        if (m === c) break;
        const t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m;
      }
    }
    return top;
  };
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];
  function findPath(sx, sz, tx, tz) {
    const s = idx(toCell(sx), toCell(sz));
    const t = idx(toCell(tx), toCell(tz));
    stamp++;
    heap.length = 0;
    const tcx = t % N, tcz = (t / N) | 0;
    const hf = (cx, cz) => { const dx = Math.abs(cx - tcx), dz = Math.abs(cz - tcz); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
    G[s] = 0; F[s] = hf(s % N, (s / N) | 0); Stamp[s] = stamp; From[s] = -1;
    push(s);
    let it = 0, found = -1;
    while (heap.length && it++ < 3000) {
      const c = pop();
      if (c === t) { found = c; break; }
      const cx = c % N, cz = (c / N) | 0;
      for (const [dx, dz, w] of DIRS) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const n = idx(nx, nz);
        if (!can(c, n)) continue;
        if (dx && dz && (!can(c, idx(nx, cz)) || !can(c, idx(cx, nz)))) continue;
        const g = G[c] + w;
        if (Stamp[n] === stamp && g >= G[n]) continue;
        Stamp[n] = stamp; G[n] = g; F[n] = g + hf(nx, nz); From[n] = c;
        push(n);
      }
    }
    if (found < 0) return null;
    const path = [];
    for (let c = found; c !== -1 && path.length < 240; c = From[c]) path.push([(c % N) - HALF + 0.5, ((c / N) | 0) - HALF + 0.5]);
    path.reverse();
    return path;
  }
  const heightAt = (x, z) => H[idx(toCell(x), toCell(z))];
  const randomFree = () => {
    for (let k = 0; k < 60; k++) {
      const x = -HALF + 2 + Math.random() * (HALF * 2 - 4), z = -HALF + 2 + Math.random() * (HALF * 2 - 4);
      if (heightAt(x, z) < 0.05) return [x, z];
    }
    return [0, 0];
  };
  return { findPath, heightAt, randomFree };
}
