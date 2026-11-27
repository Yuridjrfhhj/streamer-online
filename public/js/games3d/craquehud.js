// Craque 26: placar de TV, radar do campo, cartão do jogador e mensagens, desenhados a partir do estado.
import { TEAMS, kitsFor, HL, HW, ST, BOX_L, BOX_HW } from '/shared/craque.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function txt(x, s, px, py, size, color = '#fff', align = 'left', weight = 800) {
  x.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(s, px, py);
}
function panel(x, px, py, w, h, r, c = 'rgba(8,10,16,0.74)') {
  x.fillStyle = c;
  x.beginPath();
  x.roundRect(px, py, w, h, r);
  x.fill();
}
const clockStr = s => {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};
const SET_NAME = { kickoff: 'SAÍDA DE BOLA', throw: 'LATERAL', corner: 'ESCANTEIO', goalkick: 'TIRO DE META', freekick: 'FALTA', penalty: 'PÊNALTI' };

function radar(x, s, kits, px, py, w, h) {
  panel(x, px - 4, py - 4, w + 8, h + 8, 6, 'rgba(8,14,10,0.62)');
  const flip = s.mi === 1 ? -1 : 1;
  const kx = flip * w / (HL * 2), kz = flip * h / (HW * 2);
  const cx = px + w / 2, cz = py + h / 2;
  x.fillStyle = 'rgba(46,120,58,0.72)'; x.fillRect(px, py, w, h);
  x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 1;
  x.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
  x.beginPath(); x.moveTo(cx, py); x.lineTo(cx, py + h); x.stroke();
  x.beginPath(); x.arc(cx, cz, h * 0.135, 0, 7); x.stroke();
  const bw = BOX_L * Math.abs(kx), bh = BOX_HW * Math.abs(kz);
  x.strokeRect(px, cz - bh, bw, bh * 2);
  x.strokeRect(px + w - bw, cz - bh, bw, bh * 2);
  s.ca.forEach((a, i) => {
    const t = i < 11 ? 0 : 1;
    const c = i % 11 === 0 ? kits[t].gk[0] : kits[t].line[0];
    const px2 = cx + a[0] * kx, py2 = cz + a[1] * kz;
    x.fillStyle = c;
    x.beginPath(); x.arc(px2, py2, 2.7, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.65)'; x.lineWidth = 0.8; x.stroke();
    if (s.ct && s.ct[s.mi] === i) { x.strokeStyle = '#ffe066'; x.lineWidth = 1.6; x.beginPath(); x.arc(px2, py2, 4.6, 0, 7); x.stroke(); }
  });
  x.fillStyle = '#fff';
  x.beginPath(); x.arc(cx + s.ba[0] * kx, cz + s.ba[2] * kz, 2.3, 0, 7); x.fill();
}

// largura de uma tecla com o texto ao lado
function capWidth(x, k, label, u) {
  x.font = `800 ${11 * u}px "Segoe UI", Arial, sans-serif`;
  const w = Math.max(20 * u, x.measureText(k).width + 10 * u);
  x.font = `700 ${11.5 * u}px "Segoe UI", Arial, sans-serif`;
  return w + 5 * u + x.measureText(label).width + 12 * u;
}

function keyCap(x, k, label, px, py, u, on = false) {
  x.font = `800 ${11 * u}px "Segoe UI", Arial, sans-serif`;
  const w = Math.max(20 * u, x.measureText(k).width + 10 * u);
  panel(x, px, py, w, 20 * u, 4 * u, on ? '#ffe066' : 'rgba(255,255,255,0.9)');
  txt(x, k, px + w / 2, py + 10.5 * u, 11 * u, '#111', 'center', 900);
  txt(x, label, px + w + 5 * u, py + 10.5 * u, 11.5 * u, '#eef1f5', 'left', 700);
  x.font = `700 ${11.5 * u}px "Segoe UI", Arial, sans-serif`;
  return w + 5 * u + x.measureText(label).width + 12 * u;
}

function board(x, s, w, h, u, kits) {
  const bw = Math.min(w * 0.82, 560 * u), bh = 300 * u;
  const px = (w - bw) / 2, py = (h - bh) / 2;
  panel(x, px, py, bw, bh, 12 * u, 'rgba(7,9,14,0.92)');
  const end = s.st === ST.END;
  const mine = s.mi;
  let title = 'ESTATÍSTICAS';
  if (end) title = s.wn === -1 ? 'EMPATE' : s.wn === mine ? '🏆 VOCÊ VENCEU!' : 'FIM DE JOGO';
  txt(x, title, w / 2, py + 26 * u, 21 * u, end && s.wn === mine ? '#ffd166' : '#fff', 'center', 900);
  const A = TEAMS[s.tm[0]], B = TEAMS[s.tm[1]];
  const my = py + 62 * u;
  x.fillStyle = kits[0].line[0]; x.fillRect(px + 22 * u, my - 11 * u, 7 * u, 22 * u);
  x.fillStyle = kits[1].line[0]; x.fillRect(px + bw - 29 * u, my - 11 * u, 7 * u, 22 * u);
  txt(x, A.name, px + 36 * u, my, 15 * u, '#fff', 'left', 800);
  txt(x, B.name, px + bw - 36 * u, my, 15 * u, '#fff', 'right', 800);
  txt(x, `${s.sc[0]} × ${s.sc[1]}`, w / 2, my, 26 * u, '#fff', 'center', 900);
  const T = s.tb || [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]];
  const tot = (T[0][5] + T[1][5]) || 1;
  const rows = [
    ['Posse de bola', `${Math.round(T[0][5] / tot * 100)}%`, `${Math.round(T[1][5] / tot * 100)}%`],
    ['Finalizações', T[0][0], T[1][0]],
    ['Passes certos', `${T[0][2]}/${T[0][1]}`, `${T[1][2]}/${T[1][1]}`],
    ['Desarmes', T[0][6], T[1][6]],
    ['Defesas', T[0][4], T[1][4]],
    ['Faltas', T[0][3], T[1][3]],
  ];
  rows.forEach((r, i) => {
    const y = py + 96 * u + i * 26 * u;
    if (i % 2 === 0) { x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(px + 14 * u, y - 12 * u, bw - 28 * u, 25 * u); }
    txt(x, String(r[1]), px + 42 * u, y + 1, 14 * u, '#fff', 'left', 800);
    txt(x, r[0], w / 2, y + 1, 12.5 * u, '#b9bec8', 'center', 600);
    txt(x, String(r[2]), px + bw - 42 * u, y + 1, 14 * u, '#fff', 'right', 800);
  });
  if (end) txt(x, s.on ? 'Voltando ao menu...' : `Nova partida em ${Math.ceil(s.et || 0)}s`, w / 2, py + bh - 16 * u, 12 * u, '#9aa0ac', 'center', 600);
}

export function drawCraqueHud(x, w, h, s) {
  if (!s || !s.ca || !s.tm) return;
  const u = clamp(h / 640, 0.62, 1.6);
  const kits = kitsFor(s.tm[0], s.tm[1]);
  const mi = s.mi || 0;
  const A = TEAMS[s.tm[0]], B = TEAMS[s.tm[1]];

  // placar: como na TV, no canto
  const px = 14 * u, py = 12 * u, rh = 30 * u;
  panel(x, px, py, 66 * u, rh, [6 * u, 0, 0, 6 * u], '#10131b');
  const half = s.st === ST.HALF ? 'INT' : s.st === ST.END ? 'FIM' : clockStr(s.ck);
  txt(x, half, px + 33 * u, py + rh / 2 + 1, 15 * u, '#fff', 'center', 800);
  const bx = px + 66 * u, nameW = 50 * u, numW = 28 * u;
  x.fillStyle = 'rgba(245,247,250,0.96)'; x.fillRect(bx, py, nameW * 2 + numW * 2, rh);
  x.fillStyle = kits[0].line[0]; x.fillRect(bx, py, 6 * u, rh);
  txt(x, A.abbr, bx + 11 * u, py + rh / 2 + 1, 14.5 * u, '#14171f', 'left', 900);
  x.fillStyle = '#14171f'; x.fillRect(bx + nameW, py, numW * 2, rh);
  txt(x, String(s.sc[0]), bx + nameW + numW / 2, py + rh / 2 + 1, 17 * u, '#fff', 'center', 900);
  txt(x, String(s.sc[1]), bx + nameW + numW * 1.5, py + rh / 2 + 1, 17 * u, '#fff', 'center', 900);
  txt(x, B.abbr, bx + nameW + numW * 2 + nameW - 11 * u, py + rh / 2 + 1, 14.5 * u, '#14171f', 'right', 900);
  x.fillStyle = kits[1].line[0]; x.fillRect(bx + nameW * 2 + numW * 2 - 6 * u, py, 6 * u, rh);
  // quem é você
  txt(x, `Você: ${TEAMS[s.tm[mi]].name}`, px, py + rh + 11 * u, 11 * u, '#f4f6fa', 'left', 700);

  if (s.fq) {
    const fs = Math.max(11, 12 * u);
    x.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`;
    const fw = x.measureText(s.fq).width + 14;
    panel(x, w - fw - 8, 8, fw, fs + 9, 5);
    txt(x, s.fq, w - 15, 8 + (fs + 9) / 2 + 1, fs, s.fc || '#c8ccd4', 'right', 800);
  }

  // radar: você ataca sempre para a direita
  const rw = Math.min(216 * u, w * 0.3), rhh = rw * (HW / HL);
  radar(x, s, kits, (w - rw) / 2, h - rhh - 12 * u, rw, rhh);

  // cartão do jogador controlado, com fôlego e força
  const cw = 190 * u, cy = h - 66 * u, cx = 14 * u;
  panel(x, cx, cy, cw, 54 * u, 7 * u);
  x.fillStyle = kits[mi].line[0];
  x.beginPath(); x.roundRect(cx + 7 * u, cy + 8 * u, 26 * u, 26 * u, 4 * u); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 2 * u;
  txt(x, String(s.cu || ''), cx + 20 * u, cy + 22 * u, 14 * u, '#fff', 'center', 900);
  txt(x, s.cn || '', cx + 40 * u, cy + 15 * u, 14 * u, '#fff', 'left', 800);
  txt(x, s.cp || '', cx + cw - 9 * u, cy + 15 * u, 10.5 * u, '#ffe066', 'right', 800);
  // fôlego
  x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(cx + 40 * u, cy + 26 * u, cw - 50 * u, 7 * u);
  const sa = clamp((s.sa || 0) / 100, 0, 1);
  x.fillStyle = sa > 0.5 ? '#5ee37f' : sa > 0.25 ? '#ffd166' : '#ff6b5e';
  x.fillRect(cx + 40 * u, cy + 26 * u, (cw - 50 * u) * sa, 7 * u);
  // força do passe ou chute
  if (s.pw > 0 || s.pk) {
    x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(cx + 7 * u, cy + 40 * u, cw - 14 * u, 8 * u);
    const lofted = s.pk === 'J' && s.pw >= 0.28;
    const over = s.pk === 'K' && s.pw > 0.93;
    x.fillStyle = over ? '#ff5a4a' : s.pk === 'K' ? '#ffb347' : lofted ? '#6cc7ff' : '#b8f1c4';
    x.fillRect(cx + 7 * u, cy + 40 * u, (cw - 14 * u) * clamp(s.pw, 0, 1), 8 * u);
    if (s.pk === 'J') { x.fillStyle = '#fff'; x.fillRect(cx + 7 * u + (cw - 14 * u) * 0.28, cy + 39 * u, 1.5 * u, 10 * u); }
  } else {
    txt(x, 'FÔLEGO', cx + 7 * u, cy + 44 * u, 8.5 * u, '#aab0ba', 'left', 700);
  }

  // teclas do momento
  if (s.st === ST.PLAY || s.of) {
    const long = s.of
      ? [['J', s.sp === 'throw' ? 'Lançar' : 'Passe'], ['K', s.sp === 'penalty' || s.sp === 'freekick' ? 'Chute' : 'Bola longa']]
      : s.hb ? [['J', 'Passe (segure: lançamento)'], ['K', 'Chute (segure: força)'], ['⇧', 'Correr']]
        : [['J', 'Trocar jogador'], ['K', 'Carrinho'], ['⇧', 'Correr']];
    const short = long.map(([k, l]) => [k, l.split(' (')[0]]);
    const ky = h - 34 * u;
    const room = w - (w + rw) / 2 - 24 * u;
    const width = list => list.reduce((a, [k, l]) => a + capWidth(x, k, l, u), 0);
    // numa janela pequena fica só o nome de cada ação; sem espaço nem para isso, não desenha
    const items = width(long) <= room ? long : width(short) <= room ? short : null;
    if (items) {
      const total = width(items);
      let kxp = w - total - 10 * u;
      panel(x, kxp - 6 * u, ky - 5 * u, total + 4 * u, 30 * u, 6 * u, 'rgba(8,10,16,0.55)');
      for (const [k, l] of items) kxp += keyCap(x, k, l, kxp, ky, u, s.pk === k);
    }
  }

  // bola parada
  if (s.st === ST.SET && s.sp && SET_NAME[s.sp]) {
    panel(x, w / 2 - 92 * u, 12 * u, 184 * u, 28 * u, 6 * u);
    txt(x, SET_NAME[s.sp], w / 2, 26.5 * u, 14 * u, s.sp === 'penalty' ? '#ffd166' : '#fff', 'center', 900);
    if (s.of && s.sp === 'penalty') txt(x, 'W ou S escolhe o canto • K chuta', w / 2, 52 * u, 13 * u, '#fff', 'center', 800);
  }

  // gol
  if (s.st === ST.GOAL) {
    const last = s.gl && s.gl[s.gl.length - 1];
    if (last) {
      const by = last[1], min = last[2], t = last[0];
      const lw = Math.min(w * 0.7, 420 * u), ly = h * 0.74;
      panel(x, (w - lw) / 2, ly, lw, 42 * u, 6 * u, 'rgba(8,10,16,0.82)');
      x.fillStyle = kits[t].line[0]; x.fillRect((w - lw) / 2, ly, 8 * u, 42 * u);
      txt(x, `⚽ ${by}  ${min}'`, w / 2, ly + 14 * u, 17 * u, '#fff', 'center', 900);
      txt(x, TEAMS[s.tm[t]].name, w / 2, ly + 31 * u, 11 * u, '#c6ccd6', 'center', 700);
    }
    if (s.rp) {
      if (Math.floor(performance.now() / 500) % 2 === 0) { x.fillStyle = '#ff3b3b'; x.beginPath(); x.arc(w - 96 * u, 52 * u, 6 * u, 0, 7); x.fill(); }
      txt(x, 'REPLAY', w - 84 * u, 52.5 * u, 15 * u, '#fff', 'left', 900);
      if (!s.on) txt(x, 'J ou K pula', w - 84 * u, 70 * u, 10.5 * u, '#d7dbe2', 'left', 600);
    }
  }

  // mensagem grande
  if (s.mt > 0 && s.ms && !s.bd && s.st !== ST.END && !s.rp && !(s.st === ST.SET && s.sp !== 'penalty' && SET_NAME[s.sp])) {
    const big = s.st === ST.GOAL;
    x.globalAlpha = clamp(s.mt * 2.2, 0, 1);
    const sz = (big ? 62 : 32) * u;
    x.font = `900 ${sz}px "Segoe UI", Arial, sans-serif`;
    const fit = Math.min(1, (w * 0.92) / Math.max(1, x.measureText(s.ms).width));
    x.font = `900 ${sz * fit}px "Segoe UI", Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6 * u; x.strokeStyle = 'rgba(0,0,0,0.7)';
    x.strokeText(s.ms, w / 2, h * (big ? 0.3 : 0.24));
    x.fillStyle = s.mc || '#fff';
    x.fillText(s.ms, w / 2, h * (big ? 0.3 : 0.24));
    x.globalAlpha = 1;
  }

  if (s.bd || s.st === ST.END || s.st === ST.HALF) board(x, s, w, h, u, kits);
}
