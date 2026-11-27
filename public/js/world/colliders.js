// Colisões: caixas alinhadas aos eixos (AABB) num grid espacial.
// Móveis girados num ângulo qualquer viram caixas orientadas: além do AABB (usado no grid),
// guardam b.obb = { cx, cz, c, s, hx, hz } — local → mundo: x = cx + lx*c + lz*s, z = cz - lx*s + lz*c
const CELL = 4;

// Retângulo orientado (centro, meias-medidas e ângulo) -> caixa de colisão com AABB envolvente
export function obbBox(cx, cz, hx, hz, ang, y0, y1, extra) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
  const b = { x0: cx - ex, x1: cx + ex, y0, y1, z0: cz - ez, z1: cz + ez, obb: { cx, cz, c, s, hx, hz } };
  if (extra) Object.assign(b, extra);
  return b;
}
// retângulo { cx, cz, hx, hz, c, s } de uma caixa (orientada ou não)
export function boxRect(b) {
  if (b.obb) return b.obb;
  return { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, hx: (b.x1 - b.x0) / 2, hz: (b.z1 - b.z0) / 2, c: 1, s: 0 };
}
// ponto dentro de um retângulo orientado (margem > 0 aumenta, < 0 encolhe)
export function inRect(o, x, z, margin = 0) {
  const dx = x - o.cx, dz = z - o.cz;
  const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
  return Math.abs(lx) <= o.hx + margin && Math.abs(lz) <= o.hz + margin;
}
export function rectCorners(o) {
  const out = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = sx * o.hx, lz = sz * o.hz;
    out.push([o.cx + lx * o.c + lz * o.s, o.cz - lx * o.s + lz * o.c]);
  }
  return out;
}
// Dois retângulos orientados se sobrepõem? (teorema do eixo separador; encostar não conta)
export function rectsOverlap(A, B) {
  const dx = B.cx - A.cx, dz = B.cz - A.cz;
  for (const [ax, az] of [[A.c, -A.s], [A.s, A.c], [B.c, -B.s], [B.s, B.c]]) {
    const ra = A.hx * Math.abs(A.c * ax - A.s * az) + A.hz * Math.abs(A.s * ax + A.c * az);
    const rb = B.hx * Math.abs(B.c * ax - B.s * az) + B.hz * Math.abs(B.s * ax + B.c * az);
    if (Math.abs(dx * ax + dz * az) >= ra + rb) return false;
  }
  return true;
}
const K = (ix, iz) => (ix + 2048) * 8192 + (iz + 2048);

const grid = new Map();
const groups = new Map();
let stamp = 0;

export function addBox(b, group = 'static') {
  b.group = group;
  b.s = 0;
  const x0 = Math.floor(b.x0 / CELL), x1 = Math.floor(b.x1 / CELL), z0 = Math.floor(b.z0 / CELL), z1 = Math.floor(b.z1 / CELL);
  b.cells = [];
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const k = K(ix, iz);
    let c = grid.get(k);
    if (!c) grid.set(k, c = []);
    c.push(b);
    b.cells.push(k);
  }
  let g = groups.get(group);
  if (!g) groups.set(group, g = []);
  g.push(b);
  return b;
}

export function removeGroup(group) {
  const g = groups.get(group);
  if (!g) return;
  for (const b of g) for (const k of b.cells) {
    const c = grid.get(k);
    if (!c) continue;
    const i = c.indexOf(b);
    if (i >= 0) c.splice(i, 1);
  }
  groups.delete(group);
}

export function query(x0, z0, x1, z1, out = []) {
  out.length = 0;
  stamp++;
  const a = Math.floor(x0 / CELL), b = Math.floor(x1 / CELL), c = Math.floor(z0 / CELL), d = Math.floor(z1 / CELL);
  for (let ix = a; ix <= b; ix++) for (let iz = c; iz <= d; iz++) {
    const cell = grid.get(K(ix, iz));
    if (!cell) continue;
    for (const box of cell) {
      if (box.s === stamp) continue;
      box.s = stamp;
      if (box.x1 < x0 || box.x0 > x1 || box.z1 < z0 || box.z0 > z1) continue;
      out.push(box);
    }
  }
  return out;
}

const tmp = [];

// o que fica acima da cabeça: telhados, teto e a parte de cima das portas
export const collision = { ceil: Infinity };

// cilindro contra caixa orientada: resolve no espaço local da caixa e volta para o mundo
function collideObb(b, p, r, h, step, ground) {
  const o = b.obb;
  const dx = p.x - o.cx, dz = p.z - o.cz;
  const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
  const qx = Math.max(-o.hx, Math.min(lx, o.hx)), qz = Math.max(-o.hz, Math.min(lz, o.hz));
  const ex = lx - qx, ez = lz - qz;
  const d2 = ex * ex + ez * ez;
  if (d2 >= r * r) return ground;
  if (b.y1 <= p.y + step) return b.y1 > ground ? b.y1 : ground;
  if (b.y0 >= p.y + h * 0.75) { if (b.y0 < collision.ceil) collision.ceil = b.y0; return ground; }
  let nx = lx, nz = lz;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2), push = r - d;
    nx += ex / d * push;
    nz += ez / d * push;
  } else {
    const pl = lx + o.hx, pr = o.hx - lx, pb = lz + o.hz, pf = o.hz - lz;
    const m = Math.min(pl, pr, pb, pf);
    if (m === pl) nx = -o.hx - r; else if (m === pr) nx = o.hx + r; else if (m === pb) nz = -o.hz - r; else nz = o.hz + r;
  }
  p.x = o.cx + nx * o.c + nz * o.s;
  p.z = o.cz - nx * o.s + nz * o.c;
  return ground;
}

// Resolve um cilindro (raio r, altura h, pés em p.y). Retorna a altura do chão sob ele.
export function collideCylinder(p, r, h, step = 0.4, filter) {
  let ground = 0;
  collision.ceil = Infinity;
  for (let iter = 0; iter < 2; iter++) {
    const boxes = query(p.x - r, p.z - r, p.x + r, p.z + r, tmp);
    for (const b of boxes) {
      if (filter && !filter(b)) continue;
      if (b.obb) { ground = collideObb(b, p, r, h, step, ground); continue; }
      const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (b.y1 <= p.y + step) { if (b.y1 > ground) ground = b.y1; continue; }
      // começa acima da cintura: é teto, segura a cabeça em vez de empurrar para o lado
      if (b.y0 >= p.y + h * 0.75) { if (b.y0 < collision.ceil) collision.ceil = b.y0; continue; }
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = r - d;
        p.x += dx / d * push;
        p.z += dz / d * push;
      } else {
        const pl = p.x - b.x0, pr = b.x1 - p.x, pb = p.z - b.z0, pf = b.z1 - p.z;
        const m = Math.min(pl, pr, pb, pf);
        if (m === pl) p.x = b.x0 - r; else if (m === pr) p.x = b.x1 + r; else if (m === pb) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    }
  }
  return ground;
}

// Altura do chão num ponto (para colocar objetos, pessoas etc.)
export function groundAt(x, z, maxY = 99) {
  let g = 0;
  for (const b of query(x, z, x, z, tmp)) {
    if (b.roof || !(x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && b.y1 <= maxY && b.y1 > g)) continue;
    if (b.obb && !inRect(b.obb, x, z)) continue;
    g = b.y1;
  }
  return g;
}

// Converte AABB local de um grupo girado em 0/90/180/270 graus para o mundo
export function toWorld(lx0, ly0, lz0, lx1, ly1, lz1, ox, oz, rot) {
  const q = Math.round(((rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 2)) % 4;
  let a, b, c, d;
  switch (q) {
    case 0: a = lx0; b = lx1; c = lz0; d = lz1; break;
    case 1: a = lz0; b = lz1; c = -lx1; d = -lx0; break;
    case 2: a = -lx1; b = -lx0; c = -lz1; d = -lz0; break;
    default: a = -lz1; b = -lz0; c = lx0; d = lx1;
  }
  return { x0: ox + a, x1: ox + b, y0: ly0, y1: ly1, z0: oz + c, z1: oz + d };
}
