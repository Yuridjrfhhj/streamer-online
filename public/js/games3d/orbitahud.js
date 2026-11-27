// Órbita Zero: mira, alavanca do mouse, marcas nas naves (com ponto de mira adiantado), radar, escudo/casco/impulso/calor,
// placar, abates e avisos. As marcas usam a mesma câmera que a cena (vem em s.cm).
import { BOLT_V, SHIELD, HULL, v3, fwdOf, qrot } from '/shared/orbita.js';
import { hudScale, hudText, hudBar, fmtTime } from './kit.js';

function projector(s, w, h) {
  const c = s.cm, eye = [c[0], c[1], c[2]], f = v3.norm(v3.sub([c[3], c[4], c[5]], eye)), r = v3.norm(v3.cross(f, [c[6], c[7], c[8]])), u = v3.cross(r, f);
  const th = Math.tan((s.fov || 68) * Math.PI / 360), asp = w / h;
  return p => {
    const d = v3.sub(p, eye), z = v3.dot(d, f);
    const x = v3.dot(d, r) / (z * th * asp), y = v3.dot(d, u) / (z * th);
    return { x: (x + 1) / 2 * w, y: (1 - y) / 2 * h, z, front: z > 0.5, dx: v3.dot(d, r), dy: v3.dot(d, u) };
  };
}

export function drawOrbitaHud(x, w, h, s) {
  if (!s || s.menu || !s.s || !s.cm) return;
  const u = hudScale(w, h), cx = w / 2, cy = h / 2;
  x.textBaseline = 'alphabetic';
  const P = projector(s, w, h), me = s.s[s.me];
  if (!me) return;
  const alive = !(me[9] & 1);
  // marcas nas outras naves
  (s.s || []).forEach((e, i) => {
    if (i === s.me || e[9] & 9) return;
    const inf = (s.i || [])[i] || ['?', 0, '#fff'], col = inf[2], p = [e[0], e[1], e[2]], q = P(p);
    const dist = Math.round(v3.len(v3.sub(p, [me[0], me[1], me[2]])));
    if (q.front && q.x > -40 && q.x < w + 40 && q.y > -40 && q.y < h + 40) {
      const sz = Math.max(10, Math.min(34, 900 / Math.max(1, q.z))) * u;
      x.strokeStyle = col; x.lineWidth = 2 * u;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.beginPath(); x.moveTo(q.x + sx * sz, q.y + sy * sz * 0.5); x.lineTo(q.x + sx * sz, q.y + sy * sz); x.lineTo(q.x + sx * sz * 0.5, q.y + sy * sz); x.stroke(); }
      hudText(x, `${inf[0]}  ${dist} m`, q.x, q.y - sz - 6 * u, 11 * u, col, 'center', '700');
      hudBar(x, q.x - sz, q.y + sz + 4 * u, sz * 2, 3 * u, e[8] / SHIELD, '#6fd3ff');
      hudBar(x, q.x - sz, q.y + sz + 8 * u, sz * 2, 3 * u, e[7] / HULL, '#8ce99a');
      // onde atirar: a posição dele quando o laser chegar
      if (dist < 300 && alive) {
        const lead = v3.add(p, v3.mul(fwdOf([e[3], e[4], e[5], e[6]]), e[12] * dist / (BOLT_V + (s.spd || 0))));
        const L = P(lead);
        if (L.front) { x.strokeStyle = col; x.lineWidth = 1.5 * u; x.beginPath(); x.moveTo(L.x, L.y - 6 * u); x.lineTo(L.x + 6 * u, L.y); x.lineTo(L.x, L.y + 6 * u); x.lineTo(L.x - 6 * u, L.y); x.closePath(); x.stroke(); }
      }
    } else if (alive) {
      // fora da tela: uma seta na borda apontando para ele
      let ax = q.dx, ay = -q.dy;
      if (!q.front && Math.hypot(ax, ay) < 1e-3) ay = 1;
      const a = Math.atan2(ay, ax), R = Math.min(w, h) * 0.42, px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
      x.save(); x.translate(px, py); x.rotate(a);
      x.fillStyle = col; x.beginPath(); x.moveTo(10 * u, 0); x.lineTo(-6 * u, -7 * u); x.lineTo(-6 * u, 7 * u); x.closePath(); x.fill();
      x.restore();
    }
  });
  if (alive && s.st >= 1) {
    // mira e a alavanca do mouse
    x.strokeStyle = s.hit ? '#ffee58' : 'rgba(180,240,255,.85)'; x.lineWidth = 2 * u;
    for (const a of [0, 1, 2, 3]) { const dx = Math.cos(a * Math.PI / 2), dy = Math.sin(a * Math.PI / 2); x.beginPath(); x.moveTo(cx + dx * 7 * u, cy + dy * 7 * u); x.lineTo(cx + dx * 15 * u, cy + dy * 15 * u); x.stroke(); }
    x.strokeStyle = 'rgba(180,240,255,.25)'; x.lineWidth = 1; x.beginPath(); x.arc(cx, cy, 70 * u, 0, 7); x.stroke();
    x.fillStyle = 'rgba(180,240,255,.8)'; x.beginPath(); x.arc(cx + s.sx * 70 * u, cy + s.sy * 70 * u, 4 * u, 0, 7); x.fill();
  }
  // radar: o que está à frente fica para cima
  const rr = 62 * u, rx = cx, ry = h - rr - 14 * u;
  x.fillStyle = 'rgba(6,10,30,.62)'; x.beginPath(); x.arc(rx, ry, rr, 0, 7); x.fill();
  x.strokeStyle = 'rgba(120,200,255,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(rx, ry, rr * 0.5, 0, 7); x.stroke();
  const q0 = [me[3], me[4], me[5], me[6]], inv = [-q0[0], -q0[1], -q0[2], q0[3]];
  (s.s || []).forEach((e, i) => {
    if (i === s.me || e[9] & 9) return;
    const l = qrot(inv, v3.sub([e[0], e[1], e[2]], [me[0], me[1], me[2]])), k = Math.min(1, Math.hypot(l[0], l[2]) / 350), a = Math.atan2(-l[0], l[2]);
    x.fillStyle = ((s.i || [])[i] || [0, 0, '#fff'])[2];
    x.beginPath(); x.arc(rx + Math.sin(a) * k * rr, ry - Math.cos(a) * k * rr, (l[1] > 20 ? 4 : l[1] < -20 ? 2.2 : 3) * u, 0, 7); x.fill();
  });
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(rx, ry - 5 * u); x.lineTo(rx + 4 * u, ry + 4 * u); x.lineTo(rx - 4 * u, ry + 4 * u); x.closePath(); x.fill();
  // barras
  const bw = 180 * u, bx = 16 * u;
  const bar = (y, label, v, col) => { hudBar(x, bx, y, bw, 9 * u, v, col); hudText(x, label, bx, y - 4 * u, 10.5 * u, '#dfe8ff', 'left', '700'); };
  bar(h - 96 * u, `ESCUDO ${Math.round(s.sh)}`, s.sh / SHIELD, '#6fd3ff');
  bar(h - 70 * u, `CASCO ${Math.round(s.hp)}`, s.hp / HULL, s.hp > 35 ? '#8ce99a' : '#ff6b6b');
  bar(h - 44 * u, 'IMPULSO (Shift)', s.en, '#ffd166');
  bar(h - 18 * u, s.ov ? 'LASER QUENTE!' : 'CALOR DO LASER', s.ht, s.ov ? '#ff4d4d' : '#ff9f43');
  hudText(x, `${s.spd} m/s`, w - 16 * u, h - 40 * u, 26 * u, '#fff', 'right', '900');
  hudText(x, `potência ${Math.round((s.thr - 12) / 44 * 100)}%  (W/S)`, w - 16 * u, h - 18 * u, 11 * u, '#dfe8ff', 'right', '600');
  // placar
  const rows = (s.s || []).map((e, i) => ({ e, i })).filter(r => !(r.e[9] & 8)).sort((a, b) => b.e[10] - a.e[10] || a.e[11] - b.e[11]);
  const lead = rows[0];
  hudText(x, fmtTime(s.tl), cx, 32 * u, 22 * u, s.tl < 30 ? '#ff8a65' : '#fff', 'center', '900');
  hudText(x, `você ${me[10]}  •  líder ${lead ? lead.e[10] : 0}  •  ${s.kl} vencem`, cx, 52 * u, 12 * u, '#cfe0ff', 'center', '700');
  (s.feed || []).forEach((f, k) => {
    const y = (28 + k * 19) * u, rxx = w - 14 * u;
    hudText(x, f[1], rxx, y, 12 * u, f[3], 'right', f[4] ? '900' : '600');
    const wb = x.measureText(f[1]).width;
    hudText(x, '✦', rxx - wb - 6 * u, y, 12 * u, '#ffd166', 'right');
    hudText(x, f[0], rxx - wb - 22 * u, y, 12 * u, f[2], 'right', f[4] ? '900' : '600');
  });
  if (s.hurt) { const g = x.createRadialGradient(cx, cy, h * 0.3, cx, cy, h * 0.8); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,40,40,.4)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  if (s.st === 0) hudText(x, Math.ceil(s.ct) > 3 ? 'TODOS CONTRA TODOS' : String(Math.ceil(s.ct) || 'LANÇAR!'), cx, h * 0.36, (Math.ceil(s.ct) > 3 ? 40 : 90) * u, '#fff', 'center', '900');
  else if (s.st === 2) hudText(x, me[10] >= (lead ? lead.e[10] : 0) ? 'VITÓRIA' : 'FIM DA PARTIDA', cx, h * 0.33, 54 * u, '#7ff6ff', 'center', '900');
  else if (!alive) { hudText(x, 'NAVE DESTRUÍDA', cx, h * 0.36, 40 * u, '#ff6b6b', 'center', '900'); hudText(x, `nova nave em ${Math.ceil(s.dead)}`, cx, h * 0.36 + 30 * u, 16 * u, '#fff', 'center', '700'); }
  else if (s.out) hudText(x, 'VOLTE PARA A ÁREA DE COMBATE', cx, h * 0.3, 22 * u, '#ff6b6b', 'center', '900');
  if (s.msg && alive) hudText(x, s.msg, cx, h * 0.24, 22 * u, '#ffd166', 'center', '900');
  if (s.board || s.st === 2) {
    const tw = 300 * u, ty = h * 0.42, rh = 22 * u;
    x.fillStyle = 'rgba(6,10,30,.86)'; x.fillRect(cx - tw / 2, ty - 26 * u, tw, rows.length * rh + 36 * u);
    hudText(x, 'ABATES / QUEDAS', cx + tw / 2 - 12 * u, ty - 8 * u, 10 * u, '#9fb4ff', 'right', '700');
    rows.forEach((r, k) => {
      const inf = (s.i || [])[r.i] || ['?', 0, '#fff'], y = ty + 14 * u + k * rh;
      hudText(x, `${k + 1}º ${inf[0]}`, cx - tw / 2 + 12 * u, y, 13 * u, r.i === s.me ? '#fff' : inf[2], 'left', r.i === s.me ? '900' : '600');
      hudText(x, `${r.e[10]} / ${r.e[11]}`, cx + tw / 2 - 12 * u, y, 13 * u, '#fff', 'right', '700');
    });
  }
  if (s.fq) hudText(x, s.fq, 14 * u, 16 * u, 10.5 * u, s.fc || '#c8ccd4', 'left', '600');
}
