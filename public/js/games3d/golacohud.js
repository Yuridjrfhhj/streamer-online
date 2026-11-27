// Golaço Turbo: placar, turbo, minimapa e mensagens, desenhados a partir do estado.
import { W, L, GW, TEAM_COLORS, TEAM_NAMES, PADS } from './golaco.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function txt(x, s, px, py, size, color = '#fff', align = 'left', weight = 800) {
  x.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(s, px, py);
}
function panel(x, px, py, w, h, r, c = 'rgba(8,10,16,0.66)') {
  x.fillStyle = c;
  x.beginPath();
  x.roundRect(px, py, w, h, r);
  x.fill();
}
const mmss = t => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

function minimap(x, s, px, py, h) {
  const w = h * (W / L);
  panel(x, px, py, w, h, 6, 'rgba(14,40,24,0.72)');
  const mi = s.mi || 0;
  // o gol que você ataca fica sempre no alto
  const flip = mi === 1 ? -1 : 1;
  const kx = flip * w / (W * 2), kz = flip * h / (L * 2);
  const cx = px + w / 2, cz = py + h / 2;
  x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 1;
  x.strokeRect(px + 2, py + 2, w - 4, h - 4);
  x.beginPath(); x.moveTo(px + 2, cz); x.lineTo(px + w - 2, cz); x.stroke();
  const gw = Math.abs(GW * kx);
  x.fillStyle = TEAM_COLORS[1 - mi]; x.fillRect(cx - gw, py, gw * 2, 3);
  x.fillStyle = TEAM_COLORS[mi]; x.fillRect(cx - gw, py + h - 3, gw * 2, 3);
  const pk = s.pk || '';
  PADS.forEach((p, i) => {
    if (!p[2] || pk[i] === '0') return;
    x.fillStyle = '#ffb347';
    x.fillRect(cx + p[0] * kx - 1.5, cz - p[1] * kz - 1.5, 3, 3);
  });
  s.ca.forEach((c, i) => {
    x.fillStyle = TEAM_COLORS[c[7]];
    const r = i === mi ? 4.2 : 3.4;
    x.beginPath(); x.arc(cx + c[0] * kx, cz - c[2] * kz, r, 0, 7); x.fill();
    if (i === mi) { x.strokeStyle = '#ffd166'; x.lineWidth = 1.5; x.stroke(); }
  });
  x.fillStyle = '#fff';
  x.beginPath(); x.arc(cx + s.ba[0] * kx, cz - s.ba[2] * kz, 4.6, 0, 7); x.fill();
}

function board(x, s, w, h, u) {
  const list = [...(s.tb || [])].sort((a, b) => a[1] - b[1]);
  const bw = Math.min(w * 0.76, 620 * u), rh = 32 * u, bh = 118 * u + list.length * rh;
  const px = (w - bw) / 2, py = (h - bh) / 2;
  panel(x, px, py, bw, bh, 10 * u, 'rgba(7,9,14,0.88)');
  let title = 'PLACAR';
  const mine = s.mi || 0;
  if (s.st === 3) title = s.wn === mine ? '🏆 VOCÊ VENCEU!' : `Vitória de ${(s.tb && s.tb[s.wn] && s.tb[s.wn][0]) || TEAM_NAMES[s.wn] || ''}`;
  txt(x, title, w / 2, py + 25 * u, 22 * u, s.st === 3 && s.wn === mine ? '#ffd166' : '#fff', 'center', 900);
  txt(x, `${s.sc[0]}  ×  ${s.sc[1]}`, w / 2, py + 54 * u, 20 * u, '#dfe3ea', 'center', 800);
  const col = k => bw - k * u;
  const cols = [[col(190), 'GOLS'], [col(136), 'TOQUES'], [col(78), 'DEF.'], [col(20), 'PONTOS']];
  for (const [cx, n] of cols) txt(x, n, px + cx, py + 80 * u, 10.5 * u, '#9aa0ac', 'right', 700);
  list.forEach((r, i) => {
    const y = py + 94 * u + i * rh;
    if (r[6]) { x.fillStyle = 'rgba(255,209,102,0.12)'; x.fillRect(px + 8 * u, y - 2 * u, bw - 16 * u, rh - 2 * u); }
    x.fillStyle = TEAM_COLORS[r[1]];
    x.fillRect(px + 14 * u, y + 3 * u, 6 * u, rh - 12 * u);
    const cy = y + rh / 2 - 2 * u;
    txt(x, r[0], px + 30 * u, cy, 14.5 * u, r[6] ? '#ffe39a' : '#eceef2', 'left', r[6] ? 800 : 600);
    txt(x, String(r[2]), px + col(190), cy, 14 * u, '#fff', 'right', 700);
    txt(x, String(r[3]), px + col(136), cy, 14 * u, '#c9cdd5', 'right', 600);
    txt(x, String(r[4]), px + col(78), cy, 14 * u, '#c9cdd5', 'right', 600);
    txt(x, String(r[5]), px + col(20), cy, 14 * u, '#fff', 'right', 800);
  });
  if (s.st === 3 && !s.on) txt(x, `Nova partida em ${Math.ceil(s.et || 0)}s`, w / 2, py + bh - 11 * u, 11.5 * u, '#9aa0ac', 'center', 600);
}

export function drawGolacoHud(x, w, h, s) {
  if (!s || !s.ca) return;
  const u = clamp(h / 640, 0.62, 1.6);

  // placar do topo
  const cw = 330 * u, ch = 54 * u, top = 10 * u;
  panel(x, w / 2 - cw / 2, top, cw, ch, 10 * u);
  x.fillStyle = TEAM_COLORS[0]; x.beginPath(); x.roundRect(w / 2 - cw / 2, top, 96 * u, ch, [10 * u, 0, 0, 10 * u]); x.fill();
  x.fillStyle = TEAM_COLORS[1]; x.beginPath(); x.roundRect(w / 2 + cw / 2 - 96 * u, top, 96 * u, ch, [0, 10 * u, 10 * u, 0]); x.fill();
  txt(x, String(s.sc[0]), w / 2 - cw / 2 + 48 * u, top + ch / 2 + 1, 34 * u, '#071209', 'center', 900);
  txt(x, String(s.sc[1]), w / 2 + cw / 2 - 48 * u, top + ch / 2 + 1, 34 * u, '#140622', 'center', 900);
  txt(x, s.ot && s.tl <= 0 ? 'GOL DE OURO' : mmss(s.tl), w / 2, top + ch / 2 - 3 * u, (s.ot && s.tl <= 0 ? 12.5 : 24) * u, s.tl <= 30 ? '#ff9d8a' : '#fff', 'center', 900);
  txt(x, s.ot && s.tl <= 0 ? 'PRORROGAÇÃO' : 'TEMPO', w / 2, top + ch - 9 * u, 8.5 * u, '#aab0ba', 'center', 700);
  // nome de cada um embaixo do placar
  if (s.tb) {
    const nm = t => (t.length > 13 ? t.slice(0, 12) + '…' : t);
    txt(x, nm(s.tb[0][0]), w / 2 - cw / 2 + 48 * u, top + ch + 10 * u, 11 * u, TEAM_COLORS[0], 'center', 800);
    txt(x, nm(s.tb[1][0]), w / 2 + cw / 2 - 48 * u, top + ch + 10 * u, 11 * u, TEAM_COLORS[1], 'center', 800);
  }
  if (s.fq) {
    const fs = Math.max(11, 12 * u);
    x.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`;
    const fw = x.measureText(s.fq).width + 14;
    panel(x, w - fw - 8, 8, fw, fs + 9, 5);
    txt(x, s.fq, w - 15, 8 + (fs + 9) / 2 + 1, fs, s.fc || '#c8ccd4', 'right', 800);
  }

  // minimapa
  minimap(x, s, 14 * u, 14 * u, 170 * u);

  // turbo
  const R = 62 * u, cx = w - R - 24 * u, cy = h - R - 22 * u;
  x.fillStyle = 'rgba(8,10,16,0.66)'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
  const bo = clamp((s.bo || 0) / 100, 0, 1);
  x.lineCap = 'round';
  x.lineWidth = 9 * u; x.strokeStyle = 'rgba(255,255,255,0.12)';
  x.beginPath(); x.arc(cx, cy, R - 9 * u, Math.PI * 0.75, Math.PI * 2.25); x.stroke();
  if (bo > 0) {
    x.strokeStyle = bo > 0.5 ? '#ffb347' : bo > 0.2 ? '#ff8a3c' : '#ff5a4a';
    x.beginPath(); x.arc(cx, cy, R - 9 * u, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * bo); x.stroke();
  }
  x.lineCap = 'butt';
  txt(x, String(s.bo || 0), cx, cy - 4 * u, 32 * u, '#fff', 'center', 900);
  txt(x, 'TURBO', cx, cy + 20 * u, 10 * u, '#c5c9d1', 'center', 800);
  // velocidade
  panel(x, cx - R * 2 - 96 * u, h - 54 * u, 96 * u, 34 * u, 7 * u);
  txt(x, `${s.sp || 0}`, cx - R * 2 - 16 * u - 30 * u, h - 37 * u, 20 * u, '#fff', 'right', 800);
  txt(x, 'km/h', cx - R * 2 - 40 * u, h - 36 * u, 10 * u, '#b4b8c0', 'left', 700);
  // câmera
  panel(x, 14 * u, h - 44 * u, 170 * u, 30 * u, 7 * u);
  txt(x, `R  Câmera: ${s.bc ? 'na bola' : 'no carro'}`, 26 * u, h - 29 * u, 12 * u, '#d7dbe2', 'left', 700);

  // contagem da saída de bola
  if (s.st === 0) {
    const n = Math.ceil(s.ct || 0);
    const pop = 1 + ((s.ct || 0) % 1) * 0.45;
    if (n > 0 && n <= 3) {
      x.lineWidth = 7 * u; x.strokeStyle = 'rgba(0,0,0,0.6)';
      x.font = `900 ${118 * u * pop}px "Segoe UI", Arial, sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.strokeText(String(n), w / 2, h * 0.36);
      x.fillStyle = '#ffd166';
      x.fillText(String(n), w / 2, h * 0.36);
    }
  }

  // mensagem grande
  if (s.mt > 0 && s.ms && !s.bd && s.st !== 3) {
    const big = s.st === 2;
    x.globalAlpha = clamp(s.mt * 2.2, 0, 1);
    const sz = (big ? 56 : 34) * u;
    x.font = `900 ${sz}px "Segoe UI", Arial, sans-serif`;
    const tw = x.measureText(s.ms).width;
    const fit = Math.min(1, (w * 0.92) / Math.max(1, tw));
    x.font = `900 ${sz * fit}px "Segoe UI", Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6 * u; x.strokeStyle = 'rgba(0,0,0,0.7)';
    x.strokeText(s.ms, w / 2, h * (big ? 0.34 : 0.26));
    x.fillStyle = s.mc || '#fff';
    x.fillText(s.ms, w / 2, h * (big ? 0.34 : 0.26));
    x.globalAlpha = 1;
  }

  if (s.bd || s.st === 3) board(x, s, w, h, u);
}
