// Utilitários do servidor compartilhados pelos sistemas.
export class GameError extends Error {}
export function fail(msg) { throw new GameError(msg); }
export const round2 = v => Math.round(v * 100) / 100;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];
export function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function num(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) fail('Valor inválido.');
  return Math.max(min, Math.min(max, n));
}
export function normAngle(r) {
  const T = Math.PI * 2;
  r = Number(r) || 0;
  return ((r % T) + T) % T;
}

// IP de quem fez a requisição. Túneis (Cloudflare, ngrok...) conectam pelo próprio PC,
// então nesse caso o IP verdadeiro vem nos cabeçalhos do túnel.
function socketIp(req) {
  let ip = (req.socket && req.socket.remoteAddress) || '';
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  return ip;
}
const isLoop = ip => ip === '127.0.0.1' || ip === '::1';
function forwardedIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (cf) return String(cf).trim();
  const xf = req.headers['x-forwarded-for'];
  if (xf) return String(xf).split(',')[0].trim();
  const xr = req.headers['x-real-ip'];
  return xr ? String(xr).trim() : '';
}
export function realIp(req) {
  const ip = socketIp(req);
  if (isLoop(ip)) return forwardedIp(req) || ip;
  return ip;
}
// pedido feito no próprio computador do servidor (e não por um túnel)
export function isLocalReq(req) { return isLoop(socketIp(req)) && !forwardedIp(req); }
