// Mapa da cidade (compacto). Coordenadas do mundo em metros; y para cima.
import { PLOT_W, PLOT_D } from './houses.js';

// Lotes residenciais: 5 de cada lado da Rua das Palmeiras e 5 de cada lado da Rua dos Ipês.
// Cada servidor tem 20 lotes, um para cada jogador que couber nele.
export const PLOTS = [];
for (let i = 0; i < 5; i++) PLOTS.push({ id: i, ox: -65 + 26 * i, oz: 86, rot: 0, edge: i === 4 });
for (let i = 0; i < 5; i++) PLOTS.push({ id: 5 + i, ox: -39 + 26 * i, oz: 68, rot: Math.PI, edge: i === 0 });
for (let i = 0; i < 5; i++) PLOTS.push({ id: 10 + i, ox: -39 + 26 * i, oz: 138, rot: Math.PI, edge: i === 0 });
for (let i = 0; i < 5; i++) PLOTS.push({ id: 15 + i, ox: -65 + 26 * i, oz: 156, rot: 0, edge: i === 4 });

export function plotToWorld(pl, lx, lz) {
  return pl.rot === 0 ? [pl.ox + lx, pl.oz + lz] : [pl.ox - lx, pl.oz - lz];
}
export function worldToPlot(pl, wx, wz) {
  return pl.rot === 0 ? [wx - pl.ox, wz - pl.oz] : [pl.ox - wx, pl.oz - wz];
}
export function plotAt(wx, wz) {
  for (const pl of PLOTS) {
    const [lx, lz] = worldToPlot(pl, wx, wz);
    if (lx >= 0 && lx <= PLOT_W && lz >= 0 && lz <= PLOT_D) return pl;
  }
  return null;
}

export const BOUNDS = { x0: -128, x1: 128, z0: -50, z1: 188 };

// Ruas (asfalto)
export const ROADS = [
  { x0: -140, z0: -5, x1: 140, z1: 5, dir: 'x', name: 'Avenida Central' },
  { x0: -100, z0: 5, x1: -90, z1: 72, dir: 'z', name: 'Rua Oeste' },
  { x0: 90, z0: 5, x1: 100, z1: 72, dir: 'z', name: 'Rua Leste' },
  { x0: -100, z0: 72, x1: 100, z1: 82, dir: 'x', name: 'Rua das Palmeiras' },
  { x0: -100, z0: 82, x1: -90, z1: 142, dir: 'z', name: 'Rua Oeste' },
  { x0: 90, z0: 82, x1: 100, z1: 142, dir: 'z', name: 'Rua Leste' },
  { x0: -100, z0: 142, x1: 100, z1: 152, dir: 'x', name: 'Rua dos Ipês' },
];

// Calçadas
export const SIDEWALKS = [
  [-140, -9, 140, -5],
  [-140, 5, -100, 9], [-90, 5, 90, 9], [100, 5, 140, 9],
  [-104, 9, -100, 156], [-90, 9, -86, 68],
  [86, 9, 90, 68], [100, 9, 104, 156],
  [-90, 68, 90, 72],
  [-90, 82, 90, 86],
  [-90, 86, -86, 138], [86, 86, 90, 138],
  [-90, 138, 90, 142],
  [-100, 152, 100, 156],
];

// Prédios comerciais. front = lado da entrada ('s' = virado para +z, 'n' = virado para -z)
export const BUILDINGS = [
  { id: 'tech', shop: 'tech', name: 'TechMania', sub: 'INFORMÁTICA', x0: -84, z0: -36, x1: -56, z1: -12, h: 7, front: 's', color: '#2f6fd1', wall: '#d9dde3', kind: 'tech' },
  { id: 'market', shop: 'market', name: 'BomPreço', sub: 'SUPERMERCADO', x0: -50, z0: -36, x1: -20, z1: -12, h: 6, front: 's', color: '#e0442b', wall: '#efe6d8', kind: 'market' },
  { id: 'snack', shop: 'snack', name: 'Lanchonete do Zé', sub: 'LANCHES • AÇAÍ • PF', x0: -14, z0: -26, x1: 2, z1: -12, h: 5.4, front: 's', color: '#f7a400', wall: '#f3e2c4', kind: 'snack' },
  { id: 'games', shop: 'games', name: 'Games & Cia', sub: 'JOGOS • CONSOLES', x0: 6, z0: -30, x1: 24, z1: -12, h: 5.6, front: 's', color: '#8e3bd6', wall: '#2b2a35', kind: 'games' },
  { id: 'bank', shop: 'bank', name: 'Banco Nacional', sub: 'AGÊNCIA 0001', x0: 30, z0: -34, x1: 52, z1: -12, h: 8, front: 's', color: '#1f8a4c', wall: '#e6e3dc', kind: 'bank' },
  { id: 'realty', shop: 'realty', name: 'Lar Doce Lar', sub: 'IMOBILIÁRIA & REFORMAS', x0: -84, z0: 12, x1: -62, z1: 30, h: 5.6, front: 'n', color: '#00a08a', wall: '#f1efe9', kind: 'office' },
  { id: 'decor', shop: 'decor', name: 'CasaDecor', sub: 'MÓVEIS & DECORAÇÃO', x0: -56, z0: 12, x1: -24, z1: 36, h: 7, front: 'n', color: '#a0643a', wall: '#ece4d9', kind: 'decor' },
  { id: 'cars', shop: 'cars', name: 'AutoShow', sub: 'VEÍCULOS NOVOS', x0: -16, z0: 22, x1: 14, z1: 38, h: 6.5, front: 'n', color: '#d32f2f', wall: '#4d525c', kind: 'cars' },
  { id: 'tower', shop: null, name: 'StreamHub', sub: 'SEDE', x0: 60, z0: 14, x1: 82, z1: 36, h: 34, front: 'n', color: '#9146ff', wall: '#c9d3df', kind: 'tower' },
];

// Áreas abertas
export const PARKS = [
  { id: 'praca', x0: 58, z0: -42, x1: 88, z1: -12, billboard: true, fountain: true },
  { id: 'parque', x0: 20, z0: 12, x1: 54, z1: 40, playground: true },
];
export const CAR_LOT = { x0: -16, z0: 11, x1: 14, z1: 21 };

// Caminhos dos carros da cidade (mão direita, um em cada sentido)
export const TRAFFIC_LOOPS = [
  [[-92.5, 2.5], [92.5, 2.5], [92.5, 74.5], [-92.5, 74.5]],
  [[97.5, -2.5], [-97.5, -2.5], [-97.5, 79.5], [97.5, 79.5]],
];
