// Tiro Certo: HUD desenhado em 2D a partir do estado. Quem assiste à live vê o mesmo HUD do jogador.
import { tiroMap } from '/shared/tiromaps.js';
import { TEAM_COLORS, TEAM_NAMES, WEAPONS } from '/shared/tirosim.js';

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
function big(x, s, px, py, size, color, stroke = 5) {
  x.font = `900 ${size}px "Segoe UI", Arial, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = stroke;
  x.strokeStyle = 'rgba(0,0,0,0.72)';
  x.strokeText(s, px, py);
  x.fillStyle = color;
  x.fillText(s, px, py);
}
const mmss = t => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

// minimapa: mapa, companheiros e inimigos que atiraram agora há pouco
function minimap(x, s, map, px, py, sz) {
  panel(x, px, py, sz, sz, 8, 'rgba(14,15,18,0.66)');
  const k = sz / (map.half * 2 + 4), cx = px + sz / 2, cz = py + sz / 2;
  // o seu lado do mapa fica sempre embaixo
  const flip = s.tm === 1 ? 1 : -1;
  const X = v => cx + flip * v * k;
  const Z = v => cz + flip * v * k;
  x.fillStyle = 'rgba(190,195,205,0.5)';
  for (const b of map.boxes) {
    if (b.kind === 'edge' || b.kind === 'step' || b.kind === 'court' || b.kind === 'fence' || b.kind === 'rail') continue;
    if (b.y0 > 2.2 && b.kind !== 'deck') continue;
    const ax = X(b.x0), bx = X(b.x1), az = Z(b.z0), bz = Z(b.z1);
    x.fillStyle = b.kind === 'deck' ? 'rgba(150,155,170,0.22)' : 'rgba(190,195,205,0.5)';
    x.fillRect(Math.min(ax, bx), Math.min(az, bz), Math.max(1, Math.abs(bx - ax)), Math.max(1, Math.abs(bz - az)));
  }
  for (const b of s.b || []) {
    if (!b[5]) continue;
    const mate = !!b[12];
    if (!mate && !b[6]) continue;
    x.fillStyle = mate ? '#7fc2ff' : '#ff5a4a';
    x.beginPath(); x.arc(X(b[0]), Z(b[2]), Math.max(2, sz * 0.024), 0, 7); x.fill();
  }
  if (s.m) {
    const mx = X(s.m[0]), mz = Z(s.m[2]), r = sz * 0.05;
    const a = s.m[3];
    const ang = Math.atan2(flip * Math.sin(a), flip * Math.cos(a));
    x.fillStyle = '#6dff9d';
    x.beginPath();
    x.moveTo(mx + Math.sin(ang) * r * 1.4, mz + Math.cos(ang) * r * 1.4);
    x.lineTo(mx + Math.sin(ang + 2.5) * r, mz + Math.cos(ang + 2.5) * r);
    x.lineTo(mx + Math.sin(ang - 2.5) * r, mz + Math.cos(ang - 2.5) * r);
    x.fill();
  }
}

// placar com os dois times, lado a lado
function scoreboard(x, s, w, h, u) {
  const rows = s.tb || [];
  const teams = [0, 1].map(t => rows.filter(r => r[2] === t).sort((a, b) => b[6] - a[6]));
  const n = Math.max(1, teams[0].length, teams[1].length);
  const bw = Math.min(w * 0.94, 880 * u), rh = 28 * u, bh = 96 * u + n * rh;
  const px = (w - bw) / 2, py = (h - bh) / 2;
  panel(x, px, py, bw, bh, 10 * u, 'rgba(10,11,14,0.9)');
  txt(x, 'PLACAR', w / 2, py + 22 * u, 18 * u, '#fff', 'center', 800);
  const colW = (bw - 30 * u) / 2;
  teams.forEach((list, t) => {
    const cx = px + 10 * u + t * (colW + 10 * u);
    x.fillStyle = TEAM_COLORS[t];
    x.fillRect(cx, py + 42 * u, colW, 3 * u);
    txt(x, `TIME ${TEAM_NAMES[t]}  ${s.sc ? s.sc[t] : 0}`, cx + 6 * u, py + 56 * u, 13 * u, TEAM_COLORS[t], 'left', 800);
    const c = k => cx + colW - k * u;
    for (const [k, n2] of [[112, 'A'], [78, 'M'], [44, 'AS'], [6, 'PTS']]) txt(x, n2, c(k), py + 56 * u, 10.5 * u, '#9aa0ac', 'right', 700);
    list.forEach((r, i) => {
      const y = py + 70 * u + i * rh;
      const mine = r[0] === s.mi;
      if (mine) { x.fillStyle = 'rgba(109,255,157,0.13)'; x.fillRect(cx, y, colW, rh - 2 * u); }
      const cy = y + rh / 2 - 1;
      const nm = r[1].length > 15 ? r[1].slice(0, 14) + '…' : r[1];
      txt(x, nm, cx + 6 * u, cy, 13 * u, mine ? '#8affb2' : r[7] ? '#aab0ba' : '#eceef2', 'left', mine ? 800 : 600);
      txt(x, String(r[3]), c(112), cy, 13 * u, '#fff', 'right', 800);
      txt(x, String(r[4]), c(78), cy, 13 * u, '#c4c8d0', 'right', 600);
      txt(x, String(r[5]), c(44), cy, 13 * u, '#c4c8d0', 'right', 600);
      txt(x, String(r[6]), c(6), cy, 13 * u, '#ffd166', 'right', 700);
    });
  });
}

// fim da partida: quem venceu, o MVP e a ranqueada
function endScreen(x, s, w, h, u) {
  const r = s.rs2;
  x.fillStyle = 'rgba(6,7,10,0.72)'; x.fillRect(0, 0, w, h);
  if (!r) return;
  const win = r.winner === s.tm, tie = r.winner < 0;
  const title = tie ? 'EMPATE' : win ? 'VITÓRIA!' : 'DERROTA';
  big(x, title, w / 2, h * 0.13, 54 * u, tie ? '#fff' : win ? '#ffd166' : '#ff7a6a', 6 * u);
  const why = r.reason === 'ouro' ? 'decidido no abate de ouro' : r.reason === 'wo' ? 'por W.O.' : r.reason === 'pontos' ? 'decidido nos pontos' : '';
  txt(x, `${r.score[0]}  ×  ${r.score[1]}${why ? `  •  ${why}` : ''}`, w / 2, h * 0.13 + 42 * u, 17 * u, '#dfe3ea', 'center', 700);
  // cartão do MVP
  if (r.mvp) {
    const cw = Math.min(w * 0.72, 420 * u), ch = 86 * u, cx = (w - cw) / 2, cy = h * 0.13 + 60 * u;
    const g = x.createLinearGradient(cx, cy, cx + cw, cy);
    g.addColorStop(0, 'rgba(255,190,70,0.9)'); g.addColorStop(1, 'rgba(255,120,60,0.9)');
    x.fillStyle = g;
    x.beginPath(); x.roundRect(cx, cy, cw, ch, 10 * u); x.fill();
    txt(x, '★ MVP DA PARTIDA', cx + 16 * u, cy + 20 * u, 12 * u, '#3a1a00', 'left', 900);
    txt(x, r.mvp.name, cx + 16 * u, cy + 46 * u, 24 * u, '#1a0e00', 'left', 900);
    txt(x, `${r.mvp.k} abates • ${r.mvp.d} mortes • ${r.mvp.a} assistências • ${r.mvp.hs} na cabeça`, cx + 16 * u, cy + 70 * u, 11.5 * u, '#3a1a00', 'left', 700);
    txt(x, String(r.mvp.score), cx + cw - 16 * u, cy + 42 * u, 26 * u, '#1a0e00', 'right', 900);
    txt(x, 'pontos', cx + cw - 16 * u, cy + 64 * u, 10.5 * u, '#3a1a00', 'right', 700);
  }
  // tabela final
  const rows = r.rows || [];
  const teams = [0, 1].map(t => rows.filter(o => o.team === t).sort((a, b) => b.score - a.score));
  const n = Math.max(1, teams[0].length, teams[1].length);
  const bw = Math.min(w * 0.94, 840 * u), rh = 22 * u, top = h * 0.13 + 156 * u;
  const px = (w - bw) / 2, colW = (bw - 14 * u) / 2;
  teams.forEach((list, t) => {
    const cx = px + t * (colW + 14 * u);
    panel(x, cx, top, colW, 26 * u + n * rh, 6 * u, 'rgba(14,15,20,0.85)');
    x.fillStyle = TEAM_COLORS[t]; x.fillRect(cx, top, colW, 3 * u);
    txt(x, `TIME ${TEAM_NAMES[t]}`, cx + 8 * u, top + 14 * u, 11.5 * u, TEAM_COLORS[t], 'left', 800);
    list.forEach((o, i) => {
      const y = top + 26 * u + i * rh + rh / 2;
      const nm = o.name.length > 15 ? o.name.slice(0, 14) + '…' : o.name;
      const isMvp = r.mvp && o.id === r.mvp.id;
      txt(x, (isMvp ? '★ ' : '') + nm, cx + 8 * u, y, 12 * u, isMvp ? '#ffd166' : '#eceef2', 'left', isMvp ? 800 : 600);
      txt(x, `${o.k}/${o.d}/${o.a}`, cx + colW - 58 * u, y, 12 * u, '#c4c8d0', 'right', 600);
      txt(x, String(o.score), cx + colW - 8 * u, y, 12 * u, '#ffd166', 'right', 700);
    });
  });
  if (s.rk) {
    const d = s.rk.d;
    txt(x, `Ranqueada: ${d >= 0 ? '+' : ''}${d} pontos  •  ${s.rk.mmr} (${s.rk.rank})`, w / 2, top + 36 * u + n * rh, 15 * u, d >= 0 ? '#8affb2' : '#ff9d8a', 'center', 800);
  }
  txt(x, `Voltando em ${Math.ceil(s.et || 0)}s`, w / 2, h - 18 * u, 11.5 * u, '#9aa0ac', 'center', 600);
}

export function drawTiroHud(x, w, h, s) {
  if (!s || !s.m || s.idle) return;
  const u = clamp(h / 640, 0.62, 1.6);
  const map = tiroMap(s.mp);

  // luneta da arma de precisão
  if (s.w === 2 && s.ad > 0.75 && s.al) {
    const R = Math.min(w, h) * 0.42;
    x.fillStyle = 'rgba(0,0,0,0.96)';
    x.beginPath();
    x.rect(0, 0, w, h);
    x.arc(w / 2, h / 2, R, 0, Math.PI * 2, true);
    x.fill('evenodd');
    x.strokeStyle = 'rgba(0,0,0,0.85)'; x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(w / 2 - R, h / 2); x.lineTo(w / 2 + R, h / 2); x.moveTo(w / 2, h / 2 - R); x.lineTo(w / 2, h / 2 + R); x.stroke();
    x.fillStyle = '#ff4040'; x.beginPath(); x.arc(w / 2, h / 2, 1.8 * u, 0, 7); x.fill();
  }

  // dano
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
  if (s.al && s.st === 1 && (s.ad || 0) < 0.6 && !s.sr) {
    const gap = (s.sp || 0.012) * h * 1.2 + 4 * u, L = 8 * u;
    const cross = () => {
      x.beginPath();
      x.moveTo(w / 2 - gap - L, h / 2); x.lineTo(w / 2 - gap, h / 2);
      x.moveTo(w / 2 + gap, h / 2); x.lineTo(w / 2 + gap + L, h / 2);
      x.moveTo(w / 2, h / 2 - gap - L); x.lineTo(w / 2, h / 2 - gap);
      x.moveTo(w / 2, h / 2 + gap); x.lineTo(w / 2, h / 2 + gap + L);
      x.stroke();
    };
    x.strokeStyle = 'rgba(0,0,0,0.7)'; x.lineWidth = 3.2 * u;
    cross();
    x.strokeStyle = '#7dffa8'; x.lineWidth = 1.5 * u;
    cross();
  }
  if (s.hi > 0) {
    x.strokeStyle = s.hk ? '#ff4040' : s.hh ? '#ffd166' : '#fff';
    x.lineWidth = 2.2 * u;
    const a = 7 * u, b = 15 * u;
    x.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.moveTo(w / 2 + sx * a, h / 2 + sy * a); x.lineTo(w / 2 + sx * b, h / 2 + sy * b); }
    x.stroke();
  }

  minimap(x, s, map, 12 * u, 12 * u, 140 * u);

  // placar do topo: os dois times e o tempo
  const sc = s.sc || [0, 0];
  const cw = 280 * u, top = 10 * u, ch = 46 * u;
  panel(x, w / 2 - cw / 2, top, cw, ch, 9 * u);
  x.fillStyle = TEAM_COLORS[0]; x.beginPath(); x.roundRect(w / 2 - cw / 2, top, 84 * u, ch, [9 * u, 0, 0, 9 * u]); x.fill();
  x.fillStyle = TEAM_COLORS[1]; x.beginPath(); x.roundRect(w / 2 + cw / 2 - 84 * u, top, 84 * u, ch, [0, 9 * u, 9 * u, 0]); x.fill();
  txt(x, String(sc[0]), w / 2 - cw / 2 + 42 * u, top + ch / 2 + 1, 28 * u, '#061220', 'center', 900);
  txt(x, String(sc[1]), w / 2 + cw / 2 - 42 * u, top + ch / 2 + 1, 28 * u, '#201006', 'center', 900);
  const t = s.tl || 0;
  txt(x, mmss(t), w / 2, top + ch / 2 - 4 * u, 20 * u, t <= 30 ? '#ff9d8a' : '#fff', 'center', 900);
  txt(x, s.ot ? 'ABATE DE OURO' : 'TEMPO', w / 2, top + ch - 8 * u, 8.5 * u, s.ot ? '#ffd166' : '#aab0ba', 'center', 700);
  txt(x, s.tm === 0 ? '▲ SEU TIME' : '', w / 2 - cw / 2 + 42 * u, top + ch + 9 * u, 9.5 * u, TEAM_COLORS[0], 'center', 800);
  txt(x, s.tm === 1 ? '▲ SEU TIME' : '', w / 2 + cw / 2 - 42 * u, top + ch + 9 * u, 9.5 * u, TEAM_COLORS[1], 'center', 800);

  // abates
  (s.fd || []).forEach((f, i) => {
    const y = 42 * u + i * 24 * u;
    const a = f[0], b = f[2];
    x.font = `700 ${12 * u}px "Segoe UI", Arial, sans-serif`;
    const wa = x.measureText(a).width, wb = x.measureText(b).width;
    const wn = (WEAPONS[f[5]] || {}).name || '';
    const mid = `  ${wn}${f[4] ? ' ◎' : ''}  `;
    const wm = x.measureText(mid).width;
    const extra = f[6] ? x.measureText(`  ${f[6]}`).width : 0;
    const tw = wa + wb + wm + extra + 16 * u;
    panel(x, w - tw - 12 * u, y - 10 * u, tw, 20 * u, 5 * u);
    let px = w - tw - 12 * u + 8 * u;
    txt(x, a, px, y, 12 * u, TEAM_COLORS[f[1]]); px += wa;
    txt(x, mid, px, y, 12 * u, '#c4c8d0', 'left', 600); px += wm;
    txt(x, b, px, y, 12 * u, TEAM_COLORS[f[3]]); px += wb;
    if (f[6]) txt(x, `  ${f[6]}`, px, y, 12 * u, '#ffd166', 'left', 800);
  });
  if (s.fq) {
    const fs = Math.max(11, 12 * u);
    x.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`;
    const label = s.pg !== undefined ? `${s.fq} • ${s.pg} ms` : s.fq;
    const fw = x.measureText(label).width + 14;
    x.fillStyle = 'rgba(8,10,16,0.66)';
    x.fillRect(w - fw - 8, 8, fw, fs + 9);
    txt(x, label, w - 15, 8 + (fs + 9) / 2 + 1, fs, s.fc || '#c8ccd4', 'right', 800);
  }

  // vida e fôlego
  panel(x, 14 * u, h - 74 * u, 236 * u, 60 * u, 8 * u);
  const hp = Math.max(0, Math.ceil(s.hp || 0));
  txt(x, '✚', 30 * u, h - 54 * u, 18 * u, hp < 30 ? '#ff6b5a' : '#8affb2', 'center', 800);
  txt(x, String(hp), 46 * u, h - 54 * u, 25 * u, '#fff', 'left', 800);
  const bx = 96 * u, bw = 142 * u;
  x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(bx, h - 58 * u, bw, 7 * u);
  x.fillStyle = hp < 30 ? '#ff5a4a' : '#6dffa0'; x.fillRect(bx, h - 58 * u, bw * clamp(hp / 100, 0, 1), 7 * u);
  const sm = s.sm ?? 100;
  txt(x, s.ex ? 'SEM FÔLEGO' : 'FÔLEGO', 24 * u, h - 28 * u, 9.5 * u, s.ex ? '#ff9d8a' : '#b4b8c0', 'left', 800);
  x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(bx, h - 31 * u, bw, 6 * u);
  x.fillStyle = s.ex ? '#ff7a5a' : s.sr ? '#ffd166' : '#7fc2ff'; x.fillRect(bx, h - 31 * u, bw * clamp(sm / 100, 0, 1), 6 * u);

  // munição
  panel(x, w - 232 * u, h - 74 * u, 218 * u, 60 * u, 8 * u);
  txt(x, String(s.am ?? 0), w - 142 * u, h - 44 * u, 30 * u, (s.am || 0) === 0 ? '#ff6b5a' : '#fff', 'right', 800);
  txt(x, `/ ${s.re ?? 0}`, w - 136 * u, h - 40 * u, 15 * u, '#b4b8c0', 'left', 700);
  txt(x, `${s.wn2 || ''} • ${s.wk || ''}`, w - 24 * u, h - 62 * u, 10.5 * u, '#b4b8c0', 'right', 700);
  txt(x, s.w === 3 ? `Q: ${(WEAPONS[s.pw] || {}).name || ''}` : 'Q: Cobra', w - 24 * u, h - 24 * u, 9.5 * u, '#8f949e', 'right', 700);
  if (s.rl > 0) {
    txt(x, 'RECARREGANDO', w - 226 * u, h - 24 * u, 9.5 * u, '#ffd166', 'left', 800);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(w - 226 * u, h - 18 * u, 98 * u, 3 * u);
    x.fillStyle = '#ffd166'; x.fillRect(w - 226 * u, h - 18 * u, 98 * u * (1 - s.rl), 3 * u);
  }

  // contagem antes de começar
  if (s.st === 0) {
    const n = Math.ceil(s.ct || 0);
    txt(x, 'A PARTIDA COMEÇA EM', w / 2, h * 0.3, 15 * u, '#dfe3ea', 'center', 800);
    if (n > 0) big(x, String(n), w / 2, h * 0.3 + 62 * u, 92 * u, '#ffd166', 7 * u);
  }

  // double, triple, quadra e ace
  if (s.bt > 0 && s.bn) {
    x.globalAlpha = clamp(s.bt * 2, 0, 1);
    const pop = 1 + clamp((s.bt - 1.9) * 0.6, 0, 0.3);
    const sz = (s.bn === 'ACE' ? 76 : 46) * u * pop;
    x.font = `900 ${sz}px "Segoe UI", Arial, sans-serif`;
    const fit = Math.min(1, (w * 0.9) / Math.max(1, x.measureText(s.bn).width));
    big(x, s.bn, w / 2, h * 0.24, sz * fit, s.bc || '#ffd166', 6 * u);
    x.globalAlpha = 1;
  }
  if (s.mt > 0 && s.ms) {
    x.globalAlpha = clamp(s.mt * 2, 0, 1);
    big(x, s.ms, w / 2, h * 0.34, 22 * u, s.mc || '#fff', 4 * u);
    x.globalAlpha = 1;
  }

  // morto: volta em 5 segundos, e dá para escolher a arma
  if (!s.al && s.st === 1) {
    x.fillStyle = 'rgba(30,6,6,0.5)'; x.fillRect(0, 0, w, h);
    txt(x, `Abatido por ${s.ki || '...'}${(WEAPONS[s.kw] || {}).name ? ` com ${WEAPONS[s.kw].name}` : ''}`, w / 2, h * 0.32, 22 * u, '#ffb4a8', 'center', 800);
    big(x, String(Math.max(1, Math.ceil(s.rs || 0))), w / 2, h * 0.32 + 54 * u, 58 * u, '#fff', 5 * u);
    txt(x, 'Próxima vida com:', w / 2, h * 0.32 + 104 * u, 13 * u, '#dfe3ea', 'center', 700);
    const cw2 = 132 * u, gap = 8 * u, x0 = w / 2 - (cw2 * 3 + gap * 2) / 2, y0 = h * 0.32 + 118 * u;
    [0, 1, 2].forEach(i => {
      const W = WEAPONS[i], on = s.pw === i;
      panel(x, x0 + i * (cw2 + gap), y0, cw2, 50 * u, 7 * u, on ? 'rgba(255,209,102,0.9)' : 'rgba(12,13,17,0.78)');
      txt(x, `${i + 1}  ${W.name}`, x0 + i * (cw2 + gap) + cw2 / 2, y0 + 19 * u, 14 * u, on ? '#1a1200' : '#fff', 'center', 800);
      txt(x, W.kind, x0 + i * (cw2 + gap) + cw2 / 2, y0 + 36 * u, 10.5 * u, on ? '#3a2a00' : '#aab0ba', 'center', 600);
    });
  }

  if (s.st === 2) endScreen(x, s, w, h, u);
  else if (s.bd) scoreboard(x, s, w, h, u);
}
