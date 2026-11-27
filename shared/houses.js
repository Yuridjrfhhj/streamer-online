// Planta das casas por nível. Coordenadas locais do lote (metros):
// x ao longo da rua (0..26), z a partir da calçada para o fundo (0..26).
// Cada nível contém os cômodos do nível anterior, então os móveis continuam no lugar após reformar.

export const PLOT_W = 26, PLOT_D = 26;
export const WALL_H = 2.8, WALL_T = 0.2, FLOOR_Y = 0.15;

const door = (at, w = 1.0, main = false) => ({ at, w, type: 'door', top: 2.15, main });
const arch = (at, w = 1.1) => ({ at, w, type: 'arch', top: 2.2 });
const win = (at, w = 1.4, sill = 0.9, top = 2.2) => ({ at, w, type: 'win', sill, top });
const garage = (at, w = 4) => ({ at, w, type: 'garage', top: 2.5 });

const cache = {};

export function houseLayout(tier) {
  if (cache[tier]) return cache[tier];
  const walls = [], rooms = [], fixtures = [], roofs = [];
  // out: lado de fora da parede ('nx','px','nz','pz') ou null se interna
  const W = (x1, z1, x2, z2, out, openings = []) => walls.push({ x1, z1, x2, z2, out, openings });
  const R = (x0, z0, x1, z1, type) => rooms.push({ x0, z0, x1, z1, type });

  // ---- Kitnet (base de todos os níveis)
  W(3, 4, 12, 4, 'nz', [door(5, 1.0, true), win(9.2, 1.8)]);
  W(3, 4, 3, 11, 'nx', [win(7, 1.4)]);
  if (tier === 0) {
    W(12, 4, 12, 11, 'px', [win(6.3, 1.4), win(9.38, 0.5, 1.65, 2.2)]);
    W(3, 11, 12, 11, 'pz', [win(6.5, 1.6)]);
  } else {
    W(12, 4, 12, 11, null, [arch(6.3, 1.2)]);
    W(3, 11, 12, 11, null, [door(6.5, 0.9)]);
  }
  W(9.4, 8.6, 9.4, 11, null, [door(9.7, 0.8)]);
  W(9.4, 8.6, 12, 8.6, null, []);
  R(3, 4, 12, 8.6, 'main'); R(3, 8.6, 9.4, 11, 'main'); R(9.4, 8.6, 12, 11, 'bath');
  fixtures.push({ type: 'counter', x0: 3.1, z0: 10.3, x1: 5.6, z1: 10.9, h: 0.9, surf: true, label: 'Pia da cozinha' });
  fixtures.push({ type: 'shower', x0: 10.7, z0: 9.7, x1: 11.9, z1: 10.9, h: 2.1 });
  fixtures.push({ type: 'toilet', x0: 9.62, z0: 10.25, x1: 10.12, z1: 10.9, h: 0.75, face: 'nz' });
  fixtures.push({ type: 'sink', x0: 10.95, z0: 8.7, x1: 11.65, z1: 9.2, h: 0.85, face: 'pz' });
  roofs.push([3, 4, 12, 11]);

  // ---- Casa Pequena
  if (tier >= 1) {
    W(12, 4, 18, 4, 'nz', [win(15, 2.4)]);
    W(3, 11, 3, 16, 'nx', [win(13.5, 1.2)]);
    if (tier === 1) {
      W(18, 4, 18, 11, 'px', [win(7.5, 1.6)]);
      W(12, 11, 18, 11, 'pz', [win(15, 1.6)]);
      W(12, 11, 12, 16, 'px', [win(13.5, 1.2)]);
      W(3, 16, 12, 16, 'pz', [win(7.5, 1.6)]);
    }
    R(12, 4, 18, 11, 'living'); R(3, 11, 12, 16, 'bedroom');
    roofs.length = 0;
    roofs.push([3, 4, 18, 11], [3, 11, 12, 16]);
  }

  // ---- Casa Grande
  if (tier >= 2) {
    W(18, 4, 18, 11, null, [door(9.5, 0.9)]);
    W(12, 11, 18, 11, null, [arch(15, 1.2)]);
    W(12, 11, 12, 16, null, [door(13.5, 0.9)]);
    W(18, 4, 24, 4, 'nz', [garage(21, 4)]);
    W(24, 4, 24, 11, 'px', []);
    if (tier === 2) {
      W(18, 11, 24, 11, 'pz', []);
      W(18, 11, 18, 16, 'px', [win(13.5, 1.6)]);
      W(3, 16, 18, 16, 'pz', [win(7.5, 1.6), win(15, 2.0)]);
    }
    R(18, 4, 24, 11, 'garage'); R(12, 11, 18, 16, 'office');
    roofs.length = 0;
    roofs.push([3, 4, 24, 11], [3, 11, 18, 16]);
  }

  // ---- Mansão
  let pool = null;
  if (tier >= 3) {
    W(18, 11, 24, 11, null, []);
    W(18, 11, 18, 16, null, [door(13.5, 0.9)]);
    W(24, 11, 24, 16, 'px', [win(12.3, 1.4), win(14.35, 0.5, 1.65, 2.2)]);
    W(22, 13.5, 22, 16, null, [door(14.75, 0.8)]);
    W(22, 13.5, 24, 13.5, null, []);
    W(3, 16, 24, 16, null, [door(7.5, 0.9), arch(15, 1.4), door(20, 0.9)]);
    W(3, 16, 3, 21, 'nx', [win(18.5, 1.4)]);
    W(24, 16, 24, 21, 'px', [win(18.5, 1.4)]);
    W(3, 21, 24, 21, 'pz', [win(7, 2.0), arch(13.5, 1.6), win(20, 2.0)]);
    R(18, 11, 24, 13.5, 'suite'); R(18, 13.5, 22, 16, 'suite'); R(22, 13.5, 24, 16, 'bath'); R(3, 16, 24, 21, 'hall');
    fixtures.push({ type: 'shower', x0: 22.7, z0: 14.7, x1: 23.9, z1: 15.9, h: 2.1 });
    fixtures.push({ type: 'toilet', x0: 22.15, z0: 15.3, x1: 22.6, z1: 15.9, h: 0.75, face: 'nz' });
    fixtures.push({ type: 'sink', x0: 23.2, z0: 13.6, x1: 23.85, z1: 14.1, h: 0.85, face: 'pz' });
    roofs.length = 0;
    roofs.push([3, 4, 24, 21]);
    pool = { x0: 7, z0: 22.3, x1: 19, z1: 25.2, deck: [5, 21.1, 21, 25.9] };
  }

  const L = {
    tier, walls, rooms, fixtures, roofs, pool,
    mainDoor: { x: 5, z: 4, w: 1.0 },
    doorOutside: { x: 5, z: 1.0 },
    doorInside: { x: 5, z: 5.2 },
    packageSpot: { x: 7.3, z: 2.4 },
    mailbox: { x: 1.6, z: 0.9 },
    driveway: { x0: 19, z0: 0, x1: 23, z1: 4 },
    garageDoor: tier >= 2 ? { x0: 19, x1: 23, z: 4, top: 2.5 } : null,
    carSpot: tier >= 2 ? { x: 21, z: 7.4, r: Math.PI } : { x: 21, z: 2.2, r: Math.PI },
  };
  cache[tier] = L;
  return L;
}

// Retorna o cômodo que contém o ponto (ou null)
export function roomAt(tier, x, z) {
  for (const r of houseLayout(tier).rooms) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r;
  return null;
}

// Layout inicial da kitnet de um jogador novo
export function starterPlacement() {
  const R90 = Math.PI / 2, R270 = Math.PI * 1.5;
  const y = FLOOR_Y, top = FLOOR_Y + 0.75;
  return [
    { id: 'bed_single', x: 3.65, y, z: 7.55, r: 0 },
    { id: 'fridge_small', x: 8.9, y, z: 10.55, r: Math.PI },
    { id: 'desk_basic', key: 'desk', x: 11.6, y, z: 7.6, r: R270 },
    { id: 'chair_plastic', x: 10.75, y, z: 7.6, r: R90 },
    { id: 'case_basic', key: 'pc', x: 11.6, y, z: 6.62, r: R270 },
    { id: 'mon_17', x: 11.72, y: top, z: 7.6, r: R270, on: 'desk' },
    { id: 'kb_basic', x: 11.38, y: top, z: 7.6, r: R270, on: 'desk' },
    { id: 'mouse_basic', x: 11.38, y: top, z: 8.0, r: R270, on: 'desk' },
    { id: 'hs_basic', x: 11.72, y: top, z: 8.08, r: R270, on: 'desk' },
    { id: 'rug_basic', x: 6.6, y, z: 6.6, r: 0 },
    { id: 'plant_small', x: 11.6, y, z: 4.45, r: 0 },
    { id: 'poster_game', x: 6.3, y: FLOOR_Y + 1.55, z: 4.12, r: 0, wall: true },
  ];
}
