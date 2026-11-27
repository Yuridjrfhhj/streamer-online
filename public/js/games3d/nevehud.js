// Neve Solta: tempo com penalidades, posição, velocidade, portões, progresso da descida e manobras.
import { courseOf, PEN } from '/shared/neve.js';
import { hudScale, hudText, fmtTime } from './kit.js';

const tenths = s => `${fmtTime(s)}.${Math.floor(s * 10 % 10)}`;

export function drawNeveHud(x, w, h, s) {
  if (!s || s.menu || !s.p) return;
  const u = hudScale(w, h), C = courseOf(s.mt), cx = w / 2;
  x.textBaseline = 'alphabetic';
  // tempo: o da descida mais 3 s por portão perdido
  const pen = (s.gm || 0) * PEN, total = (s.ft || s.t || 0) + (s.ft ? 0 : pen);
  x.fillStyle = 'rgba(16,32,58,.7)';
  x.fillRect(10 * u, 12 * u, 172 * u, 108 * u);
  hudText(x, `${s.pos || '-'}º`, 22 * u, 58 * u, 40 * u, '#ffffff', 'left', '900');
  hudText(x, `de ${s.p.filter(p => !(p[4] & 8)).length}`, 86 * u, 58 * u, 14 * u, '#cfe3ff', 'left', '700');
  hudText(x, tenths(total), 22 * u, 86 * u, 20 * u, '#ffffff', 'left', '800');
  hudText(x, pen ? `inclui +${pen} s de portões` : 'sem penalidade', 22 * u, 106 * u, 11 * u, pen ? '#ffb4a2' : '#9fd3a8', 'left', '600');
  // portões
  const gw = 16 * u, gx = cx - (C.gates.length * gw) / 2, gy = 20 * u;
  x.fillStyle = 'rgba(16,32,58,.6)'; x.fillRect(gx - 8 * u, gy - 8 * u, C.gates.length * gw + 16 * u, 22 * u);
  C.gates.forEach((g, i) => {
    const st = +((s.gs || '')[i] || 0);
    x.fillStyle = st === 1 ? '#52b788' : st === 2 ? '#e76f51' : i === s.nx ? '#ffffff' : 'rgba(255,255,255,.3)';
    x.fillRect(gx + i * gw + 2 * u, gy, gw - 4 * u, 6 * u);
  });
  hudText(x, `PORTÕES ${s.gp || 0}/${C.gates.length}${s.gm ? `  •  ${s.gm} perdidos` : ''}`, cx, gy + 28 * u, 12 * u, '#fff', 'center', '800');
  // progresso: todos na descida
  const bx = w - 30 * u, top = 70 * u, bh = Math.min(h - 200 * u, 300 * u);
  x.fillStyle = 'rgba(16,32,58,.6)'; x.fillRect(bx - 4 * u, top - 6 * u, 8 * u, bh + 12 * u);
  const Y = z => top + bh * Math.max(0, Math.min(1, z / C.L));
  s.p.forEach((p, i) => { if (p[4] & 8 || i === s.me) return; x.fillStyle = '#9ec5ff'; x.beginPath(); x.arc(bx, Y(p[2]), 4 * u, 0, 7); x.fill(); });
  x.fillStyle = '#ffd166'; x.beginPath(); x.arc(bx, Y(s.z), 6.5 * u, 0, 7); x.fill();
  hudText(x, 'CHEGADA', bx, top + bh + 22 * u, 10 * u, '#fff', 'center', '800');
  // velocidade
  hudText(x, String(Math.round((s.sp || 0) * 3.6)), w - 90 * u, h - 30 * u, 50 * u, '#fff', 'right', '900');
  hudText(x, 'km/h', w - 44 * u, h - 30 * u, 13 * u, '#cfe3ff', 'left', '700');

  if (s.st === 0) {
    const n = Math.ceil(s.ct || 0);
    hudText(x, n > 3 ? 'PREPARE-SE' : String(n || 'VAI!'), cx, h * 0.42, (n > 3 ? 54 : 104) * u, '#fff', 'center', '900');
    hudText(x, 'A e D viram  •  W agacha e acelera  •  S freia  •  no ar, A e D giram', cx, h * 0.42 + 36 * u, 14 * u, '#e5efff', 'center', '600');
  } else if (s.fin) {
    hudText(x, s.pos === 1 ? 'MELHOR TEMPO!' : 'CHEGOU!', cx, h * 0.3, 52 * u, '#ffd166', 'center', '900');
    if (s.ft) hudText(x, `${s.pos}º lugar • ${tenths(s.ft)}`, cx, h * 0.3 + 34 * u, 20 * u, '#fff', 'center', '800');
  } else if (s.tr) hudText(x, s.tr, cx, h * 0.3, 60 * u, '#ffd166', 'center', '900');
  else if (s.msg) hudText(x, s.msg, cx, h * 0.3, 26 * u, '#fff', 'center', '900');
  if (s.fl & 1 && !s.tr) hudText(x, 'no ar: A ou D para girar', cx, h * 0.72, 14 * u, '#fff', 'center', '700');
  if (s.board || s.fin) {
    const rows = s.p.map((p, i) => ({ p, i })).filter(r => !(r.p[4] & 8)).sort((a, b) => a.p[9] - b.p[9]);
    const rw = 260 * u, rx = cx - rw / 2, ry = h * 0.42, rh = 22 * u;
    x.fillStyle = 'rgba(16,32,58,.85)'; x.fillRect(rx, ry - 20 * u, rw, rows.length * rh + 28 * u);
    rows.forEach((r, k) => {
      const inf = (s.i || [])[r.i] || ['?'], me = r.i === s.me, y = ry + k * rh;
      hudText(x, `${r.p[9]}º ${inf[0]}`.slice(0, 22), rx + 12 * u, y, 13 * u, me ? '#ffd166' : '#fff', 'left', me ? '800' : '600');
      hudText(x, r.p[8] ? tenths(r.p[8]) : `${Math.round(r.p[2] / C.L * 100)}%`, rx + rw - 12 * u, y, 13 * u, r.p[8] ? '#9fd3a8' : '#cfe3ff', 'right', '700');
    });
  }
  if (s.fq) hudText(x, s.fq, 14 * u, h - 12 * u, 10.5 * u, s.fc || '#c8ccd4', 'left', '600');
}
