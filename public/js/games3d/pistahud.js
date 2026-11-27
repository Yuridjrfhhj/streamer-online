// Pista Quente: velocímetro, posição, voltas, turbo, mapa e classificação.
import { trackOf } from '/shared/pista.js';

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function miniMap(x, s, cx, cy, size) {
  const tr = trackOf(s.tk);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of tr.S) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  const k = size / Math.max(x1 - x0, z1 - z0);
  const X = v => cx + (v - (x0 + x1) / 2) * k, Y = v => cy + (v - (z0 + z1) / 2) * k;
  x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,.55)';
  const path = () => { x.beginPath(); tr.S.forEach((p, i) => (i ? x.lineTo(X(p.x), Y(p.z)) : x.moveTo(X(p.x), Y(p.z)))); x.closePath(); x.stroke(); };
  path();
  x.lineWidth = 3; x.strokeStyle = 'rgba(255,255,255,.75)';
  path();
  (s.c || []).forEach((c, i) => {
    if (c[4] & 8) return;
    const mine = i === s.me;
    const inf = (s.info || [])[i];
    x.fillStyle = mine ? '#fff' : inf ? inf[2] : '#aaa';
    x.beginPath(); x.arc(X(mine ? s.x : c[0]), Y(mine ? s.z : c[1]), mine ? 4.5 : 3, 0, 7); x.fill();
  });
}

export function drawPistaHud(x, w, h, s) {
  if (!s || !s.tk || s.menu) return;
  const u = Math.max(0.8, Math.min(w / 1100, h / 620));
  x.textBaseline = 'alphabetic';
  // posição e volta
  x.fillStyle = 'rgba(10,6,24,.55)';
  x.fillRect(10 * u, 12 * u, 158 * u, 136 * u);
  x.textAlign = 'left';
  x.font = `italic 900 ${54 * u}px Arial`;
  x.fillStyle = '#fff';
  x.shadowColor = '#ff2f92'; x.shadowBlur = 12 * u;
  x.fillText(`${s.pos || '-'}º`, 22 * u, 66 * u);
  x.shadowBlur = 0;
  x.font = `700 ${14 * u}px Segoe UI`;
  x.fillStyle = '#d6d0ee';
  x.fillText(`de ${(s.c || []).filter(c => !(c[4] & 8)).length} carros`, 24 * u, 86 * u);
  x.font = `italic 800 ${22 * u}px Arial`;
  x.fillStyle = '#3df2ff';
  x.fillText(`VOLTA ${Math.min(s.lap + 1, s.lp)}/${s.lp}`, 22 * u, 116 * u);
  x.font = `600 ${15 * u}px Segoe UI`;
  x.fillStyle = '#fff';
  x.fillText(fmt(s.tl || 0), 22 * u, 138 * u);

  miniMap(x, s, w - 92 * u, 92 * u, 150 * u);

  // velocímetro
  const kmh = Math.round((s.spd || 0) * 3.6);
  x.textAlign = 'right';
  x.font = `italic 900 ${58 * u}px Arial`;
  x.fillStyle = '#fff';
  x.fillText(kmh, w - 76 * u, h - 44 * u);
  x.font = `700 ${14 * u}px Segoe UI`;
  x.fillStyle = '#d6d0ee';
  x.fillText('km/h', w - 26 * u, h - 44 * u);
  // turbo
  const bw = 230 * u, bx = w - bw - 24 * u, by = h - 32 * u;
  x.fillStyle = 'rgba(0,0,0,.55)';
  x.fillRect(bx, by, bw, 12 * u);
  const g = x.createLinearGradient(bx, 0, bx + bw, 0);
  g.addColorStop(0, '#3df2ff'); g.addColorStop(1, '#ff2f92');
  x.fillStyle = g;
  x.fillRect(bx, by, bw * (s.nit || 0) / 100, 12 * u);
  x.font = `800 ${11 * u}px Segoe UI`;
  x.fillStyle = '#fff';
  x.textAlign = 'left';
  x.fillText('TURBO', bx, by - 4 * u);
  if (s.cut) { x.textAlign = 'center'; x.font = `italic 800 ${14 * u}px Arial`; x.fillStyle = '#ffb02e'; x.fillText('ATALHO: chão ruim, menos velocidade', w / 2, 44 * u); }

  // contagem e avisos
  x.textAlign = 'center';
  if (s.st === 0) {
    const n = Math.ceil(s.ct || 0);
    x.font = `italic 900 ${120 * u}px Arial`;
    x.fillStyle = n <= 1 ? '#8cff4d' : '#fff';
    x.shadowColor = '#000'; x.shadowBlur = 18 * u;
    x.fillText(n > 3 ? 'PREPARE-SE' : n, w / 2, h * 0.42);
    x.shadowBlur = 0;
  } else if (s.msg) {
    x.font = `italic 900 ${40 * u}px Arial`;
    x.fillStyle = '#3df2ff';
    x.fillText(s.msg, w / 2, h * 0.26);
  } else if (s.fin) {
    x.font = `italic 900 ${48 * u}px Arial`;
    x.fillStyle = '#ffb02e';
    x.fillText('CHEGADA!', w / 2, h * 0.26);
  }
  // classificação
  if (s.board || s.fin) {
    const rows = (s.c || []).map((c, i) => ({ c, i })).filter(r => !(r.c[4] & 8)).sort((a, b) => a.c[6] - b.c[6]);
    const bwd = 300 * u, rh = 24 * u, top = h * 0.32;
    x.fillStyle = 'rgba(8,4,24,.82)';
    x.fillRect(w / 2 - bwd / 2, top - 22 * u, bwd, rows.length * rh + 30 * u);
    x.font = `700 ${14 * u}px Segoe UI`;
    rows.forEach((r, k) => {
      const inf = (s.info || [])[r.i] || ['?'];
      x.textAlign = 'left';
      x.fillStyle = r.i === s.me ? '#3df2ff' : '#fff';
      x.fillText(`${k + 1}º  ${inf[0]}`, w / 2 - bwd / 2 + 14 * u, top + k * rh);
      x.textAlign = 'right';
      x.fillStyle = '#b8b0d8';
      x.fillText(r.c[4] & 4 ? 'chegou' : `volta ${Math.min(r.c[5] + 1, s.lp)}`, w / 2 + bwd / 2 - 14 * u, top + k * rh);
    });
  }
  if (s.fq) { x.textAlign = 'center'; x.font = `600 ${11 * u}px Segoe UI`; x.fillStyle = s.fc || '#c8ccd4'; x.fillText(s.fq, w / 2, 18 * u); }
}
