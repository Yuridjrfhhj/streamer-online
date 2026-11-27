// Ferro-Velho: HUD desenhado em 2D a partir do estado. Quem assiste à live vê o mesmo HUD do jogador.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function panel(x, px, py, w, h, r = 6, c = 'rgba(12,13,17,0.62)') {
  x.fillStyle = c;
  x.beginPath();
  x.roundRect(px, py, w, h, r);
  x.fill();
}
function txt(x, s, px, py, size, color = '#fff', align = 'left', weight = 700) {
  x.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(s, px, py);
}
const mmss = t => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// minimapa: mostra o mapa e os inimigos que atiraram agora há pouco
function minimap(x, s, layout, px, py, sz) {
  panel(x, px, py, sz, sz, 8, 'rgba(14,15,18,0.66)');
  const k = sz / 68, cx = px + sz / 2, cz = py + sz / 2;
  x.fillStyle = 'rgba(190,195,205,0.5)';
  for (const b of layout.boxes) {
    if (b.kind === 'wall') continue;
    x.fillRect(cx + b.x0 * k, cz + b.z0 * k, Math.max(1, (b.x1 - b.x0) * k), Math.max(1, (b.z1 - b.z0) * k));
  }
  for (const b of s.b || []) {
    if (!b[5] || !b[6]) continue;
    x.fillStyle = '#ff5a4a';
    x.beginPath(); x.arc(cx + b[0] * k, cz + b[2] * k, Math.max(2, sz * 0.024), 0, 7); x.fill();
  }
  if (s.m) {
    const mx = cx + s.m[0] * k, mz = cz + s.m[2] * k, a = s.m[3], r = sz * 0.05;
    x.fillStyle = '#6dff9d';
    x.beginPath();
    x.moveTo(mx + Math.sin(a) * r * 1.4, mz + Math.cos(a) * r * 1.4);
    x.lineTo(mx + Math.sin(a + 2.5) * r, mz + Math.cos(a + 2.5) * r);
    x.lineTo(mx + Math.sin(a - 2.5) * r, mz + Math.cos(a - 2.5) * r);
    x.fill();
  }
}

function scoreboard(x, s, w, h, u) {
  const list = s.sc || [];
  const bw = Math.min(w * 0.72, 620 * u), rh = 34 * u, bh = 112 * u + list.length * rh;
  const px = (w - bw) / 2, py = (h - bh) / 2;
  panel(x, px, py, bw, bh, 10 * u, 'rgba(10,11,14,0.86)');
  const title = s.st === 1 ? (s.wn === s.me ? '🏆 VOCÊ VENCEU A PARTIDA!' : `Fim de partida: ${list[0] ? list[0][0] : ''} venceu`) : 'PLACAR';
  txt(x, title, w / 2, py + 26 * u, 22 * u, s.st === 1 && s.wn === s.me ? '#ffd166' : '#fff', 'center', 800);
  txt(x, 'JOGADOR', px + 22 * u, py + 62 * u, 12 * u, '#9aa0ac');
  txt(x, 'ABATES', px + bw - 110 * u, py + 62 * u, 12 * u, '#9aa0ac', 'right');
  txt(x, 'MORTES', px + bw - 24 * u, py + 62 * u, 12 * u, '#9aa0ac', 'right');
  list.forEach((r, i) => {
    const y = py + 84 * u + i * rh;
    const mine = r[3] === 1;
    if (mine) { x.fillStyle = 'rgba(109,255,157,0.13)'; x.fillRect(px + 8 * u, y - 2 * u, bw - 16 * u, rh - 2 * u); }
    txt(x, `${i + 1}. ${r[0]}`, px + 22 * u, y + rh / 2 - 2 * u, 15 * u, mine ? '#8affb2' : '#eceef2', 'left', mine ? 800 : 600);
    txt(x, String(r[1]), px + bw - 110 * u, y + rh / 2 - 2 * u, 15 * u, '#fff', 'right', 800);
    txt(x, String(r[2]), px + bw - 24 * u, y + rh / 2 - 2 * u, 15 * u, '#c4c8d0', 'right', 600);
  });
  if (s.st === 1) txt(x, `Próxima partida em ${Math.ceil(s.et || 0)}s`, w / 2, py + bh - 14 * u, 12 * u, '#9aa0ac', 'center', 600);
}

export function drawHud(x, w, h, s, layout) {
  if (!s || !s.m) return;
  const u = clamp(h / 640, 0.62, 1.6);

  // dano: bordas vermelhas e indicador de direção
  if (s.dm > 0) {
    const g = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.85);
    g.addColorStop(0, 'rgba(180,10,10,0)');
    g.addColorStop(1, `rgba(190,10,10,${clamp(s.dm, 0, 0.75)})`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (s.dd !== undefined && s.dd !== null) {
      const R = 110 * u;
      x.save();
      x.translate(w / 2, h / 2);
      x.rotate(s.dd);
      x.fillStyle = `rgba(255,70,50,${clamp(s.dm * 1.5, 0, 0.9)})`;
      x.beginPath(); x.moveTo(0, -R - 26 * u); x.lineTo(-16 * u, -R); x.lineTo(16 * u, -R); x.fill();
      x.restore();
    }
  }
  if (s.hp > 0 && s.hp < 30 && s.al) {
    const g = x.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.9);
    g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, 'rgba(120,0,0,0.45)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }

  // mira
  if (s.al && s.st !== 1 && (s.ad || 0) < 0.6) {
    const gap = (s.sp || 0.012) * h * 1.2 + 4 * u, L = 8 * u;
    x.strokeStyle = 'rgba(0,0,0,0.7)'; x.lineWidth = 3.2 * u;
    const cross = () => {
      x.beginPath();
      x.moveTo(w / 2 - gap - L, h / 2); x.lineTo(w / 2 - gap, h / 2);
      x.moveTo(w / 2 + gap, h / 2); x.lineTo(w / 2 + gap + L, h / 2);
      x.moveTo(w / 2, h / 2 - gap - L); x.lineTo(w / 2, h / 2 - gap);
      x.moveTo(w / 2, h / 2 + gap); x.lineTo(w / 2, h / 2 + gap + L);
      x.stroke();
    };
    cross();
    x.strokeStyle = '#7dffa8'; x.lineWidth = 1.5 * u;
    cross();
  }
  // marcador de acerto
  if (s.hi > 0) {
    x.strokeStyle = s.hk ? '#ff4040' : s.hh ? '#ffd166' : '#fff';
    x.lineWidth = 2.2 * u;
    const a = 7 * u, b = 15 * u;
    x.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(w / 2 + sx * a, h / 2 + sy * a); x.lineTo(w / 2 + sx * b, h / 2 + sy * b); }
    x.stroke();
  }

  // minimapa
  if (layout) minimap(x, s, layout, 14 * u, 14 * u, 150 * u);

  // placar do topo
  const list = s.sc || [];
  const mine = list.find(r => r[3] === 1);
  const lead = list[0];
  const cw = 250 * u;
  panel(x, w / 2 - cw / 2, 12 * u, cw, 44 * u, 8 * u);
  txt(x, String(mine ? mine[1] : 0), w / 2 - 92 * u, 34 * u, 24 * u, '#8affb2', 'center', 800);
  txt(x, 'VOCÊ', w / 2 - 92 * u, 50 * u, 8.5 * u, '#9aa0ac', 'center', 700);
  txt(x, mmss(s.tl || 0), w / 2, 30 * u, 17 * u, (s.tl || 0) < 30 ? '#ff8a7a' : '#fff', 'center', 800);
  txt(x, `meta: ${s.tg || 15}`, w / 2, 47 * u, 9.5 * u, '#9aa0ac', 'center', 600);
  const best = lead && lead[3] === 1 ? list[1] : lead;
  txt(x, String(best ? best[1] : 0), w / 2 + 92 * u, 34 * u, 24 * u, '#ff9d8a', 'center', 800);
  txt(x, 'LÍDER', w / 2 + 92 * u, 50 * u, 8.5 * u, '#9aa0ac', 'center', 700);

  // abates (canto superior direito)
  (s.fd || []).forEach((f, i) => {
    const y = 40 * u + i * 26 * u;
    const t = `${f[0]}  ${f[2] ? '🎯' : '✖'}  ${f[1]}`;
    x.font = `700 ${13 * u}px "Segoe UI", Arial, sans-serif`;
    const tw = x.measureText(t).width + 18 * u;
    panel(x, w - tw - 14 * u, y - 11 * u, tw, 22 * u, 5 * u, f[3] ? 'rgba(40,120,70,0.75)' : 'rgba(12,13,17,0.6)');
    txt(x, t, w - 23 * u, y, 13 * u, '#fff', 'right');
  });
  if (s.fq) {
    const fs = Math.max(11, 12 * u);
    x.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`;
    const fw = x.measureText(s.fq).width + 14;
    x.fillStyle = 'rgba(8,10,16,0.66)';
    x.fillRect(w - fw - 8, 8, fw, fs + 9);
    txt(x, s.fq, w - 15, 8 + (fs + 9) / 2 + 1, fs, s.fc || '#c8ccd4', 'right', 800);
  }

  // vida
  panel(x, 16 * u, h - 66 * u, 230 * u, 50 * u, 8 * u);
  const hp = Math.max(0, Math.ceil(s.hp || 0));
  txt(x, '✚', 34 * u, h - 41 * u, 20 * u, hp < 30 ? '#ff6b5a' : '#8affb2', 'center', 800);
  txt(x, String(hp), 54 * u, h - 41 * u, 28 * u, '#fff', 'left', 800);
  const bx = 108 * u, bw = 126 * u;
  x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(bx, h - 44 * u, bw, 7 * u);
  x.fillStyle = hp < 30 ? '#ff5a4a' : '#6dffa0'; x.fillRect(bx, h - 44 * u, bw * clamp(hp / 100, 0, 1), 7 * u);

  // munição
  panel(x, w - 230 * u, h - 66 * u, 214 * u, 50 * u, 8 * u);
  txt(x, String(s.am ?? 0), w - 142 * u, h - 41 * u, 30 * u, (s.am || 0) === 0 ? '#ff6b5a' : '#fff', 'right', 800);
  txt(x, `/ ${s.re ?? 0}`, w - 136 * u, h - 37 * u, 15 * u, '#b4b8c0', 'left', 700);
  txt(x, s.wn2 || '', w - 26 * u, h - 49 * u, 11 * u, '#b4b8c0', 'right', 700);
  if (s.rl > 0) {
    txt(x, 'RECARREGANDO', w - 26 * u, h - 32 * u, 9.5 * u, '#ffd166', 'right', 800);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(w - 110 * u, h - 24 * u, 84 * u, 3 * u);
    x.fillStyle = '#ffd166'; x.fillRect(w - 110 * u, h - 24 * u, 84 * u * (1 - s.rl), 3 * u);
  }

  // mensagem central
  if (s.mt > 0 && s.ms && !s.bd && s.st !== 1) {
    x.globalAlpha = clamp(s.mt * 2, 0, 1);
    x.lineWidth = 4 * u;
    x.strokeStyle = 'rgba(0,0,0,0.65)';
    x.font = `900 ${34 * u}px "Segoe UI", Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeText(s.ms, w / 2, h * 0.3);
    x.fillStyle = s.mc || '#fff';
    x.fillText(s.ms, w / 2, h * 0.3);
    x.globalAlpha = 1;
  }

  // morto
  if (!s.al && s.st !== 1) {
    x.fillStyle = 'rgba(30,6,6,0.5)'; x.fillRect(0, 0, w, h);
    txt(x, `Abatido por ${s.ki || '...'}`, w / 2, h * 0.42, 26 * u, '#ffb4a8', 'center', 800);
    txt(x, `Renascendo em ${Math.ceil(s.rs || 0)}...`, w / 2, h * 0.42 + 34 * u, 17 * u, '#fff', 'center', 600);
  }

  if (s.bd || s.st === 1) scoreboard(x, s, w, h, u);
}
