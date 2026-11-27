// Tropeço: posição, tempo, o caminho com os pontos de controle e quem já chegou.
import { courseOf, KIND_NAME } from '/shared/tropeco.js';
import { hudScale, hudText, fmtTime } from './kit.js';

const tenths = s => `${fmtTime(s)}.${Math.floor(s * 10 % 10)}`;

export function drawTropecoHud(x, w, h, s) {
  if (!s || s.menu || !s.p) return;
  const u = hudScale(w, h);
  const C = courseOf(s.sd);
  x.textBaseline = 'alphabetic';
  const alive = s.p.filter(p => !(p[4] & 8)).length;
  // posição e tempo
  x.fillStyle = 'rgba(61,64,91,.72)';
  x.fillRect(10 * u, 12 * u, 150 * u, 92 * u);
  hudText(x, `${s.pos || '-'}º`, 22 * u, 62 * u, 46 * u, '#ffd166', 'left', '900');
  hudText(x, `de ${alive}`, 100 * u, 62 * u, 15 * u, '#fff', 'left', '700');
  hudText(x, tenths(s.ft || s.t || 0), 22 * u, 92 * u, 18 * u, '#fff', 'left', '800');

  // caminho: cada corredor é uma bolinha andando da largada até a chegada
  const bw = Math.min(520 * u, w * 0.5), bx = w / 2 - bw / 2, by = 34 * u;
  x.fillStyle = 'rgba(61,64,91,.72)';
  x.fillRect(bx - 10 * u, by - 12 * u, bw + 20 * u, 30 * u);
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.fillRect(bx, by, bw, 5 * u);
  const X = z => bx + bw * Math.max(0, Math.min(1, z / C.finishZ));
  C.cps.forEach((c, i) => { if (!i) return; x.fillStyle = i <= s.cp ? '#9ff0e1' : '#fff'; x.fillRect(X(c.z) - 1.5 * u, by - 5 * u, 3 * u, 15 * u); });
  s.p.forEach((p, i) => {
    if (p[4] & 8 || i === s.me) return;
    x.fillStyle = '#ff8fab';
    x.beginPath(); x.arc(X(p[2]), by + 2.5 * u, 4 * u, 0, 7); x.fill();
  });
  x.fillStyle = '#ffd166'; x.strokeStyle = '#3d405b'; x.lineWidth = 2 * u;
  x.beginPath(); x.arc(X(s.z), by + 2.5 * u, 6.5 * u, 0, 7); x.fill(); x.stroke();
  const seg = C.segs.find(g => s.z >= g.z0 - 3 && s.z < g.z0 + 33);
  if (seg && s.st === 1 && !s.fin) hudText(x, KIND_NAME[seg.kind], w / 2, by + 34 * u, 13 * u, '#fff', 'center', '700');

  x.textAlign = 'center';
  if (s.st === 0) {
    const n = Math.ceil(s.ct || 0);
    hudText(x, n > 3 ? 'PREPARAR' : String(n || 'VAI!'), w / 2, h * 0.42, 100 * u, n <= 1 ? '#9ff0e1' : '#fff', 'center', '900');
  } else if (s.fin) {
    hudText(x, s.pos === 1 ? 'COROA SUA!' : 'CHEGOU!', w / 2, h * 0.3, 54 * u, '#ffd166', 'center', '900');
    hudText(x, `${s.pos}º lugar • ${tenths(s.ft || s.t)}`, w / 2, h * 0.3 + 36 * u, 20 * u, '#fff', 'center', '800');
  } else if (s.msg) hudText(x, s.msg, w / 2, h * 0.28, 26 * u, '#fff', 'center', '900');

  // quem já chegou (e a classificação inteira com Tab)
  const rows = s.p.map((p, i) => ({ p, i })).filter(r => !(r.p[4] & 8)).sort((a, b) => a.p[6] - b.p[6]);
  const show = s.board || s.fin ? rows : rows.filter(r => r.p[4] & 4).slice(0, 4);
  if (show.length) {
    const rw = 236 * u, rx = w - rw - 10 * u, rh = 21 * u;
    x.fillStyle = 'rgba(61,64,91,.72)';
    x.fillRect(rx, 12 * u, rw, show.length * rh + 14 * u);
    show.forEach((r, k) => {
      const inf = (s.i || [])[r.i] || ['?'], me = r.i === s.me, y = 32 * u + k * rh;
      hudText(x, `${r.p[6]}º ${inf[0]}`.slice(0, 20), rx + 10 * u, y, 12.5 * u, me ? '#ffd166' : '#fff', 'left', me ? '800' : '600');
      hudText(x, r.p[7] ? tenths(r.p[7]) : `trecho ${Math.min(6, r.p[5] + 1)}`, rx + rw - 10 * u, y, 12 * u, r.p[7] ? '#9ff0e1' : '#d9dbe8', 'right', '700');
    });
  }
  if (s.falls > 0 && !s.fin) hudText(x, `quedas: ${s.falls}`, 22 * u, 122 * u, 12 * u, '#fff', 'left', '600');
  if (s.fq) hudText(x, s.fq, w / 2, 14 * u, 10.5 * u, s.fc || '#c8ccd4', 'center', '600');
}
