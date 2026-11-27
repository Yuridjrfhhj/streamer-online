// Casco Duro: placar dos times, o ponto, mira com recarga, blindagem, mapa, abates e placar completo.
import { mapOf, ARENA, POINT_R, GOAL, RELOAD, TEAM_NAME, TEAM_COLOR } from '/shared/casco.js';
import { hudScale, hudText, hudBar, fmtTime } from './kit.js';

function miniMap(x, s, px, py, size) {
  // norte do mapa é +Z; o +X fica à esquerda, como o jogador vê olhando para o norte
  const M = mapOf(s.mp), k = size / (ARENA * 2), X = v => px + (ARENA - v) * k, Y = v => py + (ARENA - v) * k;
  x.fillStyle = 'rgba(40,28,14,.72)'; x.fillRect(px, py, size, size);
  x.fillStyle = 'rgba(210,180,130,.5)';
  for (const o of M.rocks) { x.beginPath(); x.arc(X(o.x), Y(o.z), Math.max(1.5, o.r * k), 0, 7); x.fill(); }
  for (const o of M.walls) x.fillRect(X(o.x + o.w / 2), Y(o.z + o.d / 2), Math.max(1.5, o.w * k), Math.max(1.5, o.d * k));
  x.strokeStyle = s.own >= 0 ? TEAM_COLOR[s.own] : '#fff'; x.lineWidth = 2;
  x.beginPath(); x.arc(X(0), Y(0), POINT_R * k, 0, 7); x.stroke();
  (s.t || []).forEach((e, i) => {
    if (e[5] & 9) return;
    const mine = i === s.me, tx = mine ? s.x : e[0], tz = mine ? s.z : e[1];
    x.fillStyle = mine ? '#fff' : TEAM_COLOR[(e[5] >> 1) & 1];
    x.beginPath(); x.arc(X(tx), Y(tz), mine ? 4 : 3, 0, 7); x.fill();
    if (mine) { x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X(tx), Y(tz)); x.lineTo(X(tx + Math.sin(s.aim) * 16), Y(tz + Math.cos(s.aim) * 16)); x.stroke(); }
  });
}

export function drawCascoHud(x, w, h, s) {
  if (!s || s.menu || !s.t) return;
  const u = hudScale(w, h);
  x.textBaseline = 'alphabetic';
  const cx = w / 2;
  // placar: quem chegar a GOAL primeiro ganha
  const bw = 210 * u, top = 26 * u;
  hudBar(x, cx - bw - 44 * u, top, bw, 12 * u, s.sc[0] / GOAL, TEAM_COLOR[0]);
  x.save(); x.translate(cx + bw + 44 * u, top); x.scale(-1, 1); hudBar(x, 0, 0, bw, 12 * u, s.sc[1] / GOAL, TEAM_COLOR[1]); x.restore();
  hudText(x, String(s.sc[0]), cx - 52 * u, top + 14 * u, 24 * u, TEAM_COLOR[0], 'right', '900');
  hudText(x, String(s.sc[1]), cx + 52 * u, top + 14 * u, 24 * u, TEAM_COLOR[1], 'left', '900');
  hudText(x, fmtTime(s.tl), cx, top + 12 * u, 17 * u, s.tl < 30 ? '#ff8a65' : '#fff', 'center', '800');
  hudText(x, TEAM_NAME[0].toUpperCase() + (s.team === 0 ? ' (você)' : ''), cx - bw - 44 * u, top - 5 * u, 11 * u, '#fff', 'left', '700');
  hudText(x, TEAM_NAME[1].toUpperCase() + (s.team === 1 ? ' (você)' : ''), cx + bw + 44 * u, top - 5 * u, 11 * u, '#fff', 'right', '700');
  // o ponto
  const pw = 150 * u, py = top + 30 * u;
  x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(cx - pw / 2, py, pw, 7 * u);
  x.fillStyle = s.cap < 0 ? TEAM_COLOR[0] : TEAM_COLOR[1];
  x.fillRect(cx, py, pw / 2 * s.cap, 7 * u);
  x.fillStyle = '#fff'; x.fillRect(cx - 1, py - 2 * u, 2, 11 * u);
  const inside = Math.hypot(s.x, s.z) < POINT_R;
  hudText(x, s.ctd ? 'PONTO DISPUTADO' : s.own >= 0 ? `PONTO DO TIME ${TEAM_NAME[s.own].toUpperCase()}` : 'PONTO LIVRE', cx, py + 22 * u, 11.5 * u, s.ctd ? '#ffee58' : s.own >= 0 ? TEAM_COLOR[s.own] : '#fff', 'center', '800');
  if (inside && s.st === 1 && !s.dead) hudText(x, s.own === s.team ? 'segurando o ponto' : s.ctd ? 'tire o inimigo daqui' : 'dominando...', cx, py + 38 * u, 11 * u, '#fff', 'center', '600');

  if (s.st === 1 && !s.dead) {
    // mira: o círculo é para onde você olha, o ponto é para onde o canhão aponta de verdade
    const cy = h / 2 - (s.zoom ? 0 : h * 0.06);
    let d = s.tur - s.aim; d = Math.atan2(Math.sin(d), Math.cos(d));
    const half = Math.tan((s.zoom ? 26 : 60) * Math.PI / 360) * (w / h);
    const gx = cx - Math.tan(Math.max(-1.2, Math.min(1.2, d))) / half * (w / 2);
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.5 * u;
    x.beginPath(); x.arc(cx, cy, 15 * u, 0, 7); x.stroke();
    const ready = s.rl <= 0;
    x.strokeStyle = ready ? '#9ccc65' : '#ffab40'; x.lineWidth = 3 * u;
    x.beginPath(); x.arc(gx, cy, 9 * u, -Math.PI / 2, -Math.PI / 2 + (1 - Math.max(0, s.rl) / RELOAD) * Math.PI * 2); x.stroke();
    x.fillStyle = ready ? '#9ccc65' : '#ffab40';
    x.beginPath(); x.arc(gx, cy, 2.5 * u, 0, 7); x.fill();
    if (!ready) hudText(x, 'recarregando', cx, cy + 40 * u, 11.5 * u, '#ffab40', 'center', '700');
    if (s.hit) hudText(x, `ACERTOU  -${s.hit}`, cx, cy - 34 * u, 17 * u, '#ffee58', 'center', '900');
  }
  // blindagem
  const hx = 16 * u, hy = h - 34 * u;
  hudBar(x, hx, hy, 220 * u, 16 * u, s.hp / 100, s.hp > 50 ? '#9ccc65' : s.hp > 25 ? '#ffab40' : '#ff5252');
  hudText(x, `BLINDAGEM ${Math.max(0, Math.round(s.hp))}`, hx, hy - 7 * u, 12 * u, '#fff', 'left', '800');
  hudText(x, `${Math.round(Math.abs(s.spd) * 3.6)} km/h`, hx + 220 * u, hy - 7 * u, 12 * u, '#fff', 'right', '600');
  if (s.hurt) { const g = x.createRadialGradient(cx, h / 2, h * 0.3, cx, h / 2, h * 0.75); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,30,10,.45)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const ms = Math.min(150 * u, h * 0.3);
  miniMap(x, s, w - ms - 12 * u, h - ms - 12 * u, ms);
  // abates
  (s.feed || []).forEach((f, k) => {
    const y = (60 + k * 20) * u, rx = w - 14 * u;
    hudText(x, f[1], rx, y, 12.5 * u, TEAM_COLOR[f[3]], 'right', f[4] ? '800' : '600');
    const wb = x.measureText(f[1]).width;
    hudText(x, '💥', rx - wb - 8 * u, y, 12 * u, '#fff', 'right');
    hudText(x, f[0], rx - wb - 30 * u, y, 12.5 * u, TEAM_COLOR[f[2]], 'right', f[4] ? '800' : '600');
  });

  if (s.st === 0) {
    hudText(x, Math.ceil(s.ct) > 3 ? 'DOMINE O PONTO' : String(Math.ceil(s.ct) || 'FOGO!'), cx, h * 0.4, (Math.ceil(s.ct) > 3 ? 46 : 96) * u, '#fff', 'center', '900');
    hudText(x, `Você é do time ${TEAM_NAME[s.team]}`, cx, h * 0.4 + 40 * u, 18 * u, TEAM_COLOR[s.team], 'center', '800');
  } else if (s.st === 2) {
    const win = s.sc[s.team] > s.sc[1 - s.team], draw = s.sc[0] === s.sc[1];
    hudText(x, draw ? 'EMPATE' : win ? 'VITÓRIA' : 'DERROTA', cx, h * 0.34, 60 * u, draw ? '#fff' : win ? '#9ccc65' : '#ff7043', 'center', '900');
  } else if (s.dead > 0) {
    hudText(x, 'TANQUE DESTRUÍDO', cx, h * 0.38, 38 * u, '#ff7043', 'center', '900');
    hudText(x, `volta para a base em ${Math.ceil(s.dead)}`, cx, h * 0.38 + 30 * u, 16 * u, '#fff', 'center', '700');
  }
  if (s.board || s.st === 2) {
    const rows = (s.t || []).map((e, i) => ({ e, i })).filter(r => !(r.e[5] & 8)).sort((a, b) => ((a.e[5] >> 1) & 1) - ((b.e[5] >> 1) & 1) || b.e[6] - a.e[6]);
    const tw = 330 * u, rh = 22 * u, ty = h * 0.44;
    x.fillStyle = 'rgba(30,20,10,.86)'; x.fillRect(cx - tw / 2, ty - 26 * u, tw, rows.length * rh + 38 * u);
    hudText(x, 'ABATES / PERDAS', cx + tw / 2 - 12 * u, ty - 8 * u, 10.5 * u, '#cdbf9f', 'right', '700');
    rows.forEach((r, k) => {
      const inf = (s.i || [])[r.i] || ['?'], team = (r.e[5] >> 1) & 1, me = r.i === s.me, y = ty + 14 * u + k * rh;
      hudText(x, inf[0], cx - tw / 2 + 12 * u, y, 13 * u, me ? '#fff' : TEAM_COLOR[team], 'left', me ? '900' : '600');
      hudText(x, `${r.e[6]} / ${r.e[7]}`, cx + tw / 2 - 12 * u, y, 13 * u, '#fff', 'right', '700');
    });
  }
  if (s.fq) hudText(x, s.fq, 14 * u, 16 * u, 10.5 * u, s.fc || '#c8ccd4', 'left', '600');
}
