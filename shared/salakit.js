// Peças que os jogos de sala mais novos têm em comum (servidor e navegador).
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const r2 = v => Math.round(v * 100) / 100;
export const r1 = v => Math.round(v * 10) / 10;
export const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
export const lerp = (a, b, k) => a + (b - a) * k;

// sorteio que se repete: a mesma semente dá sempre a mesma sequência
export function seeded(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// diferença entre dois ângulos, de -PI a PI
export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
  return d;
}

export const BOT_NAMES = ['Faísca', 'Pipoca', 'Tubarão', 'Jabuti', 'Coruja', 'Relâmpago', 'Biscoito', 'Trovão', 'Mamute', 'Pimenta', 'Cometa', 'Gralha'];
export const botName = i => `${BOT_NAMES[i % BOT_NAMES.length]} [BOT]`;

// aparência dos bots que usam o boneco dos jogadores
const SKINS = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e'];
const SHIRTS = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9', '#8ac926', '#ffca3a', '#6a4c93'];
const HAIRS = ['#2b1d14', '#5a3825', '#b5651d', '#d9b36c', '#1b1b1b', '#7a2b1c'];
export function botLook(i) {
  return { skin: SKINS[i % SKINS.length], hair: HAIRS[(i * 3 + 1) % HAIRS.length], hairStyle: i % 4, shirt: SHIRTS[(i * 7 + 2) % SHIRTS.length], pants: ['#2d3142', '#3a3a3a', '#4a5a7a', '#5b4636'][i % 4], shoes: i % 2 ? '#f1f1f1' : '#222' };
}
